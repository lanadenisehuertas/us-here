"use strict";
// Any https link can start a plan. Known apps get a name, and share tracking is dropped from the address.
const planSites = [
  ["tiktok", "TikTok", /(^|\.)tiktok\.com$/], ["instagram", "Instagram", /(^|\.)instagram\.com$/],
  ["facebook", "Facebook", /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/], ["youtube", "YouTube", /(^|\.)(youtube\.com|youtu\.be)$/],
  ["maps", "Google Maps", /^(maps\.app\.goo\.gl|maps\.google\.com)$/], ["maps", "Apple Maps", /^maps\.apple(\.com)?$/]
];
const planTracking = /^(utm_.+|igsh|igshid|img_index|fbclid|gclid|mibextid|rdid|share_url|_t|_r|is_from_webapp|sender_device|web_id|si|feature|g_st)$/;

function readPlanLink(text) {
  for (const candidate of String(text ?? "").match(/https:\/\/[^\s<>"']+/gi) ?? []) {
    let url;
    try { url = new URL(candidate.replace(/[),.!;\]]+$/, "")); } catch { continue; }
    if (url.username || url.password || url.port !== "" || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname)) continue;
    for (const key of [...url.searchParams.keys()]) if (planTracking.test(key)) url.searchParams.delete(key);
    url.hash = "";
    if (url.href.length > 1024) continue;
    const site = /^(www\.)?google\.[a-z.]{2,6}$/.test(url.hostname) && /^\/maps(\/|$)/.test(url.pathname) ? planSites.find(([kind]) => kind === "maps") : planSites.find(([, , host]) => host.test(url.hostname));
    return { url: url.href, kind: site?.[0] ?? "web", service: site?.[1] ?? url.hostname.replace(/^www\./, "") };
  }
  return null;
}
// The long address of a map page often carries the name and the spot itself. Short ones don't, those have to be opened first.
function readMapSpot(text) {
  const link = readPlanLink(text);
  if (link?.kind !== "maps") return null;
  const url = new URL(link.url), inside = (value) => {
    const found = String(value ?? "").match(/^\s*(?:loc:)?(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/), spot = found && [Number(found[1]), Number(found[2])];
    return spot && Math.abs(spot[0]) <= 90 && Math.abs(spot[1]) <= 180 ? spot : null;
  };
  const asked = ["q", "query", "ll", "coordinate", "destination", "daddr", "name", "address"].map((key) => url.searchParams.get(key)).filter(Boolean);
  const exact = url.href.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/), page = url.pathname.match(/\/place\/([^/@]+)/), middle = page && url.pathname.match(/\/@(-?\d+\.\d+,-?\d+\.\d+)/);
  let name = page?.[1].replaceAll("+", " ") ?? "";
  try { name = decodeURIComponent(name); } catch {}
  if (!name || inside(name)) name = asked.find((value) => !inside(value)) ?? "";
  return { name: name.trim(), coords: inside(exact && exact[1] + "," + exact[2]) ?? asked.map(inside).find(Boolean) ?? inside(page?.[1]) ?? inside(middle?.[1]) };
}
if (typeof module !== "undefined") module.exports = { readPlanLink, readMapSpot };
