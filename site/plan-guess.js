"use strict";
// Reads a date idea out of a post's words on the phone, with no service. It is the fallback when the link reader can't help,
// so it only takes what is plainly written: a day, a time, a price, a pinned place and timed steps. Nothing is guessed from what a place is.
const guessMonths = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const guessMoney = [
  [/^(₱|php|p)$/i, "PHP"], [/^(us\$|\$|usd)$/i, "USD"], [/^(€|eur)$/i, "EUR"], [/^(£|gbp)$/i, "GBP"], [/^(¥|jpy|yen)$/i, "JPY"],
  [/^(₩|krw|won)$/i, "KRW"], [/^(s\$|sgd)$/i, "SGD"], [/^(hk\$|hkd)$/i, "HKD"], [/^(฿|thb|baht)$/i, "THB"], [/^(pesos?)$/i, "PHP"],
];

function guessPlan(text, today) {
  const words = String(text ?? "").slice(0, 6000).replace(/\r/g, "");
  if (!words.trim() || !/^\d{4}-\d\d-\d\d$/.test(today)) return null;
  const lines = words.split("\n").map((line) => line.replace(/https?:\/\/\S+/g, "").replace(/(^|\s)[#@][\p{L}\p{N}_.]+/gu, " ").replace(/\s+/g, " ").trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line));
  const flat = lines.join("\n");
  const two = (number) => String(number).padStart(2, "0");
  const twelve = (value) => { const [hour, minute] = value.split(":").map(Number); return (hour % 12 || 12) + ":" + two(minute) + " " + (hour < 12 ? "am" : "pm"); };
  const iso = (year, month, date) => year + "-" + two(month) + "-" + two(date);
  const real = (year, month, date) => { const day = new Date(Date.UTC(year, month - 1, date)); return day.getUTCMonth() === month - 1 && day.getUTCDate() === date; };
  const [thisYear] = today.split("-").map(Number);
  // A day without a year is the next time it comes.
  const next = (month, date, year) => {
    if (year) return real(year, month, date) ? iso(year, month, date) : "";
    for (const candidate of [thisYear, thisYear + 1]) if (real(candidate, month, date) && iso(candidate, month, date) >= today) return iso(candidate, month, date);
    return "";
  };
  const month = (name) => guessMonths.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  const days = new Set();
  const named = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
  for (const found of flat.matchAll(new RegExp("\\b" + named + "\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–]\\s*\\d{1,2})?(?:,?\\s+(20\\d\\d))?\\b", "gi"))) days.add(next(month(found[1]), Number(found[2]), Number(found[3]) || 0));
  for (const found of flat.matchAll(new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?" + named + "(?:,?\\s+(20\\d\\d))?\\b", "gi"))) days.add(next(month(found[2]), Number(found[1]), Number(found[3]) || 0));
  for (const found of flat.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) days.add(next(Number(found[2]), Number(found[3]), Number(found[1])));
  // 12/28 is month first, as written around here. 28/12 can only be day first.
  for (const found of flat.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(20\d\d|\d\d))?(?![\d/])/g)) {
    const [one, two_, year] = [Number(found[1]), Number(found[2]), found[3] ? Number(found[3].length === 2 ? "20" + found[3] : found[3]) : 0];
    days.add(one <= 12 ? next(one, two_, year) : next(two_, one, year));
  }
  const shift = (count) => { const day = new Date(today + "T12:00:00Z"); day.setUTCDate(day.getUTCDate() + count); return day.toISOString().slice(0, 10); };
  if (/\b(today|tonight|later today)\b/i.test(flat)) days.add(today);
  if (/\btomorrow\b/i.test(flat)) days.add(shift(1));
  days.delete("");
  const ahead = [...days].filter((day) => day >= today).sort();
  const day = ahead.length === 1 ? ahead[0] : "";

  const clock = (hour, minute, half) => {
    let h = Number(hour) % 24;
    const m = Number(minute ?? 0), part = half?.toLowerCase().replace(/\./g, "");
    if (m > 59 || (part && (h < 1 || h > 12))) return "";
    if (part === "pm" && h < 12) h += 12;
    if (part === "am" && h === 12) h = 0;
    return two(h) + ":" + two(m);
  };
  const timed = /^(\d{1,2})(?::(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)\s*[-–:|]?\s*(.+)$|^(\d{1,2}):(\d{2})\s*[-–:|]?\s*(.+)$/i;
  const steps = [];
  for (const line of lines) {
    const found = line.replace(/^[\s•\-–*·▪︎►✔️✅]+/u, "").match(timed);
    if (!found) continue;
    const at = found[1] ? clock(found[1], found[2], found[3]) : clock(found[5], found[6]);
    const what = (found[4] ?? found[7]).replace(/^[\s\-–:|]+/, "").trim();
    if (at && what && !/^\d/.test(what)) steps.push(twelve(at) + " " + what.slice(0, 180));
  }
  const times = [...flat.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)(?![a-z])|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi)]
    .map((found) => found[1] ? clock(found[1], found[2], found[3]) : clock(found[4], found[5])).filter(Boolean);
  const starts = day && times.length ? times[0] : "";

  // A price needs its money sign or word, so a year or a phone number is never read as one.
  let low = null, high = null, currency = "";
  const amount = (number, thousand) => { const value = parseFloat(number.replace(/,/g, "")) * (thousand ? 1000 : 1); return Number.isFinite(value) && value < 1e9 ? value : null; };
  const before = /(?<![A-Za-z])(₱|PHP|Php|php|P(?=\s?\d)|US\$|S\$|HK\$|\$|USD|€|EUR|£|GBP|¥|JPY|₩|KRW|SGD|HKD|฿|THB)\s?(\d[\d,]*(?:\.\d+)?)(k)?(?:\s*(?:-|–|to)\s*(?:₱|PHP|P|\$|€|£|¥|₩|฿)?\s?(\d[\d,]*(?:\.\d+)?)(k)?)?/;
  const after = /(\d[\d,]*(?:\.\d+)?)(k)?\s?(?:-|–|to)?\s?(\d[\d,]*(?:\.\d+)?)?(k)?\s?(pesos?|php|usd|eur|gbp|jpy|yen|krw|won|sgd|hkd|thb|baht)\b/i;
  const priced = flat.match(before), worded = !priced && flat.match(after);
  if (priced) {
    currency = guessMoney.find(([sign]) => sign.test(priced[1]))?.[1] ?? "";
    low = amount(priced[2], priced[3]);
    high = priced[4] ? amount(priced[4], priced[5]) : null;
  } else if (worded) {
    currency = guessMoney.find(([sign]) => sign.test(worded[5]))?.[1] ?? "";
    low = amount(worded[1], worded[2]);
    high = worded[3] ? amount(worded[3], worded[4]) : null;
  } else if (/\b(free entrance|free entry|free admission|admission is free|libre)\b/i.test(flat)) low = 0;
  if (low != null && high != null && high < low) [low, high] = [high, low];
  if (high === low) high = null;
  const each = /(per\s+(person|pax|head)|\/\s?(pax|person|head)|each)\b/i.test(flat), total = /\b(total|for\s+(two|2)|per\s+(couple|pair|table|group))\b/i.test(flat);

  // A place is what follows a pin or an address word. Nothing else is taken as a place.
  let place = "";
  for (const line of words.split("\n")) {
    const found = line.match(/(?:📍|📌|🗺️?)\s*(.+)/u) ?? line.match(/\b(?:location|address|venue|where)\s*[:\-–]\s*(.+)/i);
    if (found) { place = found[1].replace(/(^|\s)[#@][\p{L}\p{N}_.]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120); if (place) break; }
  }

  const notes = lines.filter((line) => /\b(open(s|ing)?|hours|book(ing)?|reserv(e|ation)|bring|wear|limited|until|daily)\b/i.test(line) && !steps.some((step) => step.endsWith(line))).slice(0, 2);
  if (ahead.length > 1) notes.unshift("Days in the post: " + ahead.slice(0, 4).join(", ") + ".");
  // Without one plain fact it isn't a plan, and the first line would only be a guess at a title.
  if (!day && !place && low == null && !steps.length && !starts) return null;
  const titleLine = lines.find((line) => !/^[\d\s:.,\-–ampAMP₱$]+$/.test(line) && line.length >= 3) ?? "";
  const title = titleLine.replace(/^[\p{P}\p{S}\s]+/u, "").split(/(?<=[.!?])\s|\s[|•–-]\s/)[0].slice(0, 60).replace(/[\s\p{S}\u200d\ufe0f]+$/u, "").trim();
  const draft = {
    title, place, day, starts, steps: steps.slice(0, 20).join("\n"),
    price_low: low, price_high: low == null ? null : high, currency: low != null ? currency : "", price_for: total && !each ? "total" : "person",
    note: notes.join("\n").slice(0, 500),
  };
  const missing = [!draft.place && "place", low == null && "price", low != null && !currency && "currency", !draft.steps && "itinerary"].filter(Boolean);
  return { draft, missing, several: false };
}
