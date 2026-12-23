"use strict";
// For days without a photo in you: a drawn picture of you in one of a few moods, sent as that day's photo.
const moods = [
  { id: "miss", words: "Miss you", ground: "#ff9fbf", hill: "#e4577f", look: { eyes: "heart", mouth: "smile" } },
  { id: "good", words: "Good day", ground: "#fbcb55", hill: "#f0913f", look: { eyes: "happy", mouth: "grin" } },
  { id: "hungry", words: "Feed me", ground: "#a9dcc6", hill: "#3f9c86", look: { eyes: "star", mouth: "tongue" } },
  { id: "sleepy", words: "So sleepy", ground: "#3a2c7d", hill: "#241a55", look: { eyes: "sleepy", mouth: "small" }, night: true },
  { id: "busy", words: "Swamped", ground: "#9cc7f2", hill: "#3f7be8", look: { eyes: "uneven", mouth: "flat" } },
  { id: "rough", words: "Rough day", ground: "#aab3cc", hill: "#66708f", look: { eyes: "sad", mouth: "sad" } }
];

// Each mood has its own cut-paper sky, a hill in front of the feet. Same layers as the app's own backgrounds.
const moodSky = {
  miss: '<g fill="#fff" opacity=".32"><path d="M160 356C52 286 18 236 18 172c0-78 104-104 142-24 38-80 142-54 142 24 0 64-34 114-142 184Z"/></g><g fill="#e4577f" opacity=".5"><path d="M46 78c-15-10-20-17-20-26 0-11 15-14 20-4 5-10 20-7 20 4 0 9-5 16-20 26ZM284 70c-12-8-16-13-16-20 0-9 12-11 16-3 4-8 16-6 16 3 0 7-4 12-16 20Z"/></g>',
  good: '<g fill="#fff" opacity=".34">' + Array.from({ length: 12 }, (_, index) => '<path d="M160 200 134-120h52Z" transform="rotate(' + index * 30 + ' 160 200)"/>').join("") + '</g>',
  hungry: '<g fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round" opacity=".42"><path d="M40 330q-26-50 0-96t0-96 0-90M108 330q-26-50 0-96t0-96 0-90M212 330q-26-50 0-96t0-96 0-90M280 330q-26-50 0-96t0-96 0-90"/></g>',
  sleepy: '<path d="M282 214A104 104 0 1 1 190 34a82 82 0 1 0 92 180Z" fill="#fbcb55"/>',
  busy: '<g fill="#fff" opacity=".5"><path d="M22 60h120v150H22Z" transform="rotate(-9 82 135)"/><path d="M186 44h120v150H186Z" transform="rotate(8 246 119)"/></g><g stroke="#3f7be8" stroke-width="8" stroke-linecap="round" opacity=".45"><path d="M34 104l80-13M38 128l80-13M208 86l80 11M204 110l80 11"/></g>',
  rough: '<path d="M52 176a44 44 0 0 1 8-87 66 66 0 0 1 124-18 52 52 0 0 1 82 36 36 36 0 0 1-4 69Z" fill="#fff" opacity=".5"/><g stroke="#4c5a86" stroke-width="7" stroke-linecap="round" opacity=".55"><path d="M40 206l-9 26M84 206l-9 26M250 206l-9 26M292 206l-9 26M28 262l-9 26M296 262l-9 26"/></g>'
};
function moodPicture(person, mood, size = 'viewBox="0 0 320 400"') {
  const stars = mood.night ? [[44, 52, 4], [276, 78, 5], [250, 36, 3], [70, 120, 3], [292, 170, 3]].map(([x, y, r]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#ffeadd"/>').join("") : "";
  return '<svg xmlns="http://www.w3.org/2000/svg" ' + size + ' aria-hidden="true"><rect width="320" height="400" fill="' + mood.ground + '"/>' + moodSky[mood.id] + stars +
    '<path d="M0 318Q90 262 190 300T320 290V400H0Z" fill="' + mood.hill + '"/><g transform="translate(160 204) scale(1.42)">' +
    avatarMarkup({ ...(person.look ?? starterLook), ...mood.look }, person.color, { body: "bust", y: .15 }) + '</g><path d="M0 352Q110 318 210 346T320 336V400H0Z" fill="' + mixColor(mood.hill, "#1b0b29", .22) + '"/></svg>';
}

async function moodFile(person, mood) {
  const url = URL.createObjectURL(new Blob([moodPicture(person, mood, 'width="960" height="1200" viewBox="0 0 320 400"')], { type: "image/svg+xml" }));
  try {
    const image = new Image(), canvas = document.createElement("canvas");
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
    canvas.width = 960;
    canvas.height = 1200;
    const paint = canvas.getContext("2d");
    paint.drawImage(image, 0, 0, 960, 1200);
    paint.font = "900 108px Gabarito, sans-serif";
    paint.fillStyle = "#fffaf4";
    paint.textAlign = "center";
    paint.fillText(mood.words, 480, 246);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", .9));
    return new File([blob], "mood-" + mood.id + ".jpg", { type: "image/jpeg" });
  } finally { URL.revokeObjectURL(url); }
}
