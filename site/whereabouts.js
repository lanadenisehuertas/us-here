"use strict";
// Where a photo was taken, read on the phone from the file itself. Nothing is sent anywhere to find out.
// JPEG and HEIC both carry the same small block of notes, "Exif", so finding that block is enough for either.
// use() gets each block found and returns what it was looking for, or nothing.
function readNotes(buffer, use) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  const tables = [];
  for (let at = 0; at + 14 < bytes.length; at += 1) {
    if (bytes[at] === 0x45 && bytes[at + 1] === 0x78 && bytes[at + 2] === 0x69 && bytes[at + 3] === 0x66 && !bytes[at + 4] && !bytes[at + 5]) tables.push(at + 6);
  }
  for (const base of tables) {
    try {
      const order = view.getUint16(base), little = order === 0x4949;
      if (!little && order !== 0x4d4d || view.getUint16(base + 2, little) !== 42) continue;
      const short = (at) => view.getUint16(base + at, little), long = (at) => view.getUint32(base + at, little);
      // Each table is a count, then rows of twelve bytes: name, kind, how many, value.
      const rows = (at) => new Map(Array.from({ length: Math.min(short(at), 200) }, (_, n) => at + 2 + n * 12).map((row) => [short(row), row]));
      const found = use({ bytes, base, short, long, rows });
      if (found) return found;
    } catch {}
  }
  return null;
}
function readPlace(buffer) {
  return readNotes(buffer, ({ bytes, base, short, long, rows }) => {
    const pointer = rows(long(4)).get(0x8825);
    if (pointer === undefined) return null;
    const gps = rows(long(pointer + 8));
    const degrees = (name) => {
      const row = gps.get(name);
      if (row === undefined || short(row + 2) !== 5 || long(row + 4) !== 3) return NaN;
      const [whole, minutes, seconds] = [0, 8, 16].map((step) => long(long(row + 8) + step) / long(long(row + 8) + step + 4));
      return whole + (minutes || 0) / 60 + (seconds || 0) / 3600;
    };
    const letter = (name) => gps.has(name) ? String.fromCharCode(bytes[base + gps.get(name) + 8]) : "";
    const latitude = degrees(2) * (letter(1) === "S" ? -1 : 1), longitude = degrees(4) * (letter(3) === "W" ? -1 : 1);
    // Some cameras write zeros when they don't know.
    return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && (latitude || longitude) ? [latitude, longitude] : null;
  });
}
// The day it was taken, as the camera's own clock had it.
function readDay(buffer) {
  return readNotes(buffer, ({ bytes, base, long, rows }) => {
    const pointer = rows(long(4)).get(0x8769), row = pointer === undefined ? undefined : rows(long(pointer + 8)).get(0x9003);
    if (row === undefined) return null;
    const text = String.fromCharCode(...bytes.subarray(base + long(row + 8), base + long(row + 8) + 10)), day = text.replaceAll(":", "-");
    return /^(19|20)\d\d-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : null;
  });
}
// The notes sit near the start of the file, so a 40 MB photo isn't read whole.
async function placeOf(file) {
  try { return readPlace(await file.slice(0, 3e6).arrayBuffer()); } catch { return null; }
}
async function dayOf(file) {
  try { return readDay(await file.slice(0, 3e6).arrayBuffer()); } catch { return null; }
}
// About a block. Close enough for a memory, not close enough for a doorstep.
const roughly = (coords) => coords && coords.map((value) => Math.round(value * 1000) / 1000);
if (typeof module !== "undefined") module.exports = { readPlace, readDay };
