"use strict";

function readMusicLink(text) {
  const candidates = String(text).match(/https:\/\/[^\s<>"']+/gi) ?? [];
  for (const candidate of candidates) {
    let url;
    try {
      url = new URL(candidate.replace(/[),.!;\]]+$/, ""));
    } catch {
      continue;
    }
    if (url.username || url.password || url.port !== "") continue;
    if (url.hostname === "open.spotify.com") {
      const match = url.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{1,40})\/?$/i);
      if (match) {
        return { url: "https://open.spotify.com/" + match[1].toLowerCase() + "/" + match[2],
          service: "Spotify", kind: match[1].toLowerCase() };
      }
    }
    if (url.hostname === "spotify.link" && /^\/[A-Za-z0-9_-]{1,80}\/?$/.test(url.pathname)) {
      return { url: url.origin + url.pathname, service: "Spotify", kind: "link" };
    }
    if (url.hostname === "music.apple.com" && /^\/[a-z]{2}\/(album|playlist|song|artist|music-video)\/.+/i.test(url.pathname)) {
      const itemId = url.searchParams.get("i");
      const suffix = /^\d+$/.test(itemId ?? "") ? "?i=" + itemId : "";
      return { url: url.origin + url.pathname + suffix, service: "Apple Music", kind: "link" };
    }
    if (url.hostname === "music.youtube.com" && /^\/(watch|playlist)$/.test(url.pathname)) {
      const key = url.pathname === "/watch" ? "v" : "list";
      const itemId = url.searchParams.get(key);
      if (/^[A-Za-z0-9_-]{1,100}$/.test(itemId ?? "")) {
        return { url: url.origin + url.pathname + "?" + key + "=" + itemId,
          service: "YouTube Music", kind: key === "v" ? "track" : "playlist" };
      }
    }
  }
  return null;
}
