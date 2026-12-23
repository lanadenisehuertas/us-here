"use strict";
// How long the two of you have been together, and the next month or year to look forward to. Dates are plain YYYY-MM-DD in the pair's own time zone.
// Making a date formatter is slow, so each style is made once and kept.
const dateStyles = new Map();
function dateWords(when, options) {
  const key = JSON.stringify(options);
  if (!dateStyles.has(key)) dateStyles.set(key, new Intl.DateTimeFormat("en-US", options));
  return dateStyles.get(key).format(typeof when === "string" ? new Date(when + "T00:00:00Z") : when);
}
const dayWords = (day, options) => dateWords(day, { ...options, timeZone: "UTC" });
const dayGap = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
const daysTogether = (since, today) => since ? Math.max(0, dayGap(since, today)) : null;
function nextMark(since, today) {
  if (!since || since > today) return null;
  const [year, month, date] = since.split("-").map(Number), [nowYear, nowMonth] = today.split("-").map(Number);
  for (let months = Math.max(1, (nowYear - year) * 12 + nowMonth - month); ; months += 1) {
    // The 31st lands on the last day of a shorter month.
    const last = new Date(Date.UTC(year, month + months, 0)), day = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(date, last.getUTCDate()))).toISOString().slice(0, 10);
    if (day < today) continue;
    const count = months % 12 ? months : months / 12, word = months % 12 ? "month" : "year";
    return { left: dayGap(today, day), yearly: months % 12 === 0, words: count + " " + word + (count === 1 ? "" : "s") };
  }
}
if (typeof module !== "undefined") module.exports = { daysTogether, nextMark, dayWords };
