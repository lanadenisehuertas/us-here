"use strict";

const $ = (id) => document.getElementById(id);
const settings = window.US_HERE;
const gallery = $("gallery");
const memoryDialog = $("memory-dialog");
const editor = $("editor");
const editorForm = $("editor-form");
const details = $("details-fields");
const pins = { main: null, layers: null, picker: null, marker: null };
const center = [14.5995, 120.9842];
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
const imageTypes = {
  jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", heic: "image/heic", heif: "image/heif",
};

let client;
let bucket;
let user;
let memories = [];
let activeAlbum;
let editorMode;
let editorId;
let selectedPin;
let saving = false;
let heicLoader;
let imageObserver;
let promiseBook;
let authCheck = 0;

const palettes = {
  duo:["#8544e9","#ff862e"], rose:["#be416c","#ffad83"], olive:["#557141","#f1bf4c"],
  blue:["#295aca","#5bd2ca"],red:["#d13736","#fcaf58"]
};
function preference(key, fallback){
  try {return localStorage.getItem("us-here-"+key) ?? fallback;} catch {return fallback;}
}
function remember(key,value){
  try {localStorage.setItem("us-here-"+key,value);}
  catch {$("app-message").textContent="This browser couldn't remember your style.";}
}
function applyStyle(){
  const root=document.documentElement;
  const dark=$("theme").value==="nothing";
  const [first,second]=palettes[$("accent").value] || [$("one").value,$("two").value];
  $("one").value=first;
  $("two").value=second;
  root.dataset.theme=$("theme").value;
  root.dataset.accent=$("accent").value;
  root.style.setProperty("--one",first);
  root.style.setProperty("--two",second);
  const luminance=first.slice(1).match(/../g).reduce((sum,hex,i)=>{
    const s=parseInt(hex,16)/255;
    return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
  },0);
  root.style.setProperty("--accent",first);
  root.style.setProperty("--on",luminance>.179?"#000":"#fff");
  document.querySelector('meta[name="theme-color"]').content=dark?"#080808":"#faf6f2";
}
$("theme").value=preference("theme","paper");
$("accent").value=preference("accent","duo");
for(const id of ["one","two"]){
  $(id).value=preference(id,$(id).value);
  $(id).oninput=()=>{
    $("accent").value="custom";
    remember("accent","custom");
    remember("one",$("one").value);
    remember("two",$("two").value);
    applyStyle();
  };
}
for(const id of ["theme","accent"]) $(id).onchange=()=>{
  remember(id,$(id).value);
  applyStyle();
};
applyStyle();
$("help").onclick=$("install").onclick=()=>$("about").showModal();
for(const id of ["about","viewer"]) $(id).querySelector(".close").onclick=()=>$(id).close();
$("viewer").onclose=()=>$("full").removeAttribute("src");
function viewPhoto(image){
  if(!image?.src)return;
  $("full").src=image.src;
  $("full").alt=image.alt;
  $("viewer").showModal();
}
let galleryRequest=0, archiveBusy=false, retryPhoto, retrySong;
const downloads=new Set();
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function localToday() { return coupleDay(); }

function dateLine(memory) {
  const date = formatDate.format(new Date(memory.date + "T00:00:00Z"));
  return [date, memory.place].filter(Boolean).join(" · ");
}

function pinFor(memory) {
  return memory?.latitude == null ? null : [memory.latitude, memory.longitude];
}

function makeCover(photo) {
  const cover = element("div", photo ? "Photo" : "No photos yet", "photo-cover");
  if (!photo?.preview_path) return cover;
  const image = element("img");
  image.alt = "";
  image.onerror = () => image.remove();
  image.dataset.path = photo.preview_path;
  cover.append(image);
  imageObserver.observe(image);
  return cover;
}

function orderedPhotos(memory) {
  return [...(memory.photos ?? [])].sort((first, second) => first.created_at.localeCompare(second.created_at));
}

async function loadMemories() {
  const request=++galleryRequest;
  const { data, error } = await client.from("memories").select("*, photos(*)")
    .order("date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw new Error("Couldn’t load our dates. Refresh to try again.");
  if (!user || request!==galleryRequest) return;
  memories = data;
  updateArchive();
  renderGallery();
  if (!$("map-view").hidden) renderMap();
}

function renderGallery() {
  imageObserver.disconnect();
  gallery.replaceChildren();
  if (!memories.length) {
    gallery.append(element("p", "Add your first date to get started.", "quiet"));
    return;
  }
  for (const memory of memories) {
    const photos = orderedPhotos(memory);
    const album = element("button", "", "album");
    album.type = "button";
    album.addEventListener("click", () => openAlbum(memory.id));
    const info = element("div", "", "album-info");
    info.append(element("strong", memory.title), element("span", dateLine(memory)));
    const covers=photos.filter(photo=>photo.preview_path);
    const pocket=element("div","","pocket");
    if(covers[1])pocket.append(makeCover(covers[1]));
    pocket.append(makeCover(covers[0]??photos[0]));
    const count=element("small",photos.length+(photos.length===1?" photo":" photos"));
    info.append(count);
    album.append(pocket,info);
    gallery.append(album);
  }
}

function openAlbum(id) {
  const memory = memories.find((item) => item.id === id);
  if (!memory) return;
  if(activeAlbum!==id) $("failed-files").replaceChildren();
  activeAlbum = id;
  const track=readMusicLink(memory.song_link || "");
  $("memory-song").hidden=!track;
  if(track){
    $("memory-song").href=track.url;
    $("memory-song").textContent="♫  "+(memory.song_label || track.service);
  }
  $("memory-title").textContent = memory.title;
  $("memory-meta").textContent = dateLine(memory);
  $("memory-note").textContent = memory.note;
  $("memory-message").textContent = "";
  const grid = $("memory-photos");
  for (const image of grid.querySelectorAll("img")) imageObserver.unobserve(image);
  grid.replaceChildren();
  for (const photo of orderedPhotos(memory)) {
    const item = element("div", "", "photo");
    const label = {clean:"Save JPEG",daily:"Save daily copy"}[photo.rendition] || "Save original";
    const download = element("button", label);
    download.type = "button";
    download.setAttribute("aria-label", label + " " + photo.filename);
    download.addEventListener("click", async () => {
      const owner=user;
      download.disabled = true;
      try {
        const { data, error } = await bucket.download(photo.original_path);
        if(user!==owner) return;
        if (error) throw error;
        const url = URL.createObjectURL(data);
        const link = element("a");
        link.href = url;
        link.download = photo.filename;
        document.body.append(link);
        link.click();
        link.remove();
        downloads.add(url);
        setTimeout(() => { URL.revokeObjectURL(url); downloads.delete(url); }, 60000);
        $("memory-message").textContent = "";
      } catch {
        $("memory-message").textContent = "Couldn’t download this photo. Try again.";
      } finally {
        download.disabled = false;
      }
    });
    const cover=makeCover(photo);
    if(photo.preview_path){
      cover.tabIndex=0;
      cover.setAttribute("role","button");
      cover.setAttribute("aria-label","View "+photo.filename);
      cover.onclick=()=>viewPhoto(cover.querySelector("img"));
      cover.onkeydown=e=>{if(e.key==="Enter" || e.key===" ") cover.click();};
    }
    item.append(cover, download);
    grid.append(item);
  }
  if (!memoryDialog.open) memoryDialog.showModal();
}

function baseMap(id) {
  const map = L.map(id, { maxZoom: 19 }).setView(center, 10);
  L.tileLayer(settings.tileUrl || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: settings.tileAttribution || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  return map;
}

function mapPin(coords, title, photo) {
  const face = element("span", "●");
  if (photo) {
    const cover = makeCover(photo);
    cover.style.width = "100%";
    cover.style.height = "100%";
    cover.style.borderRadius = "50%";
    cover.style.overflow = "hidden";
    face.replaceChildren(cover);
    face.style.width = "100%";
    face.style.height = "100%";
  }
  return L.marker(coords, {
    title, alt: title,
    icon: L.divIcon({ className: "pin-icon", html: face, iconSize: [33, 33], iconAnchor: [16, 16] }),
  });
}

function renderMap() {
  const pinned = memories.filter((memory) => pinFor(memory));
  $("map-summary").textContent = pinned.length
    ? pinned.length + (pinned.length === 1 ? " date on the map" : " dates on the map")
    : "Add a pin when you save a date to see it here.";
  $("places").replaceChildren();
  for(const item of pinned){
    const button=element("button",item.title+" · "+dateLine(item));
    button.onclick=()=>openAlbum(item.id);
    $("places").append(button);
  }
  if(!window.L){
    $("map").textContent="Map tiles unavailable. Browse pinned dates below.";
    return;
  }
  if (!pins.main) {
    pins.main = baseMap("map");
    pins.layers = L.layerGroup().addTo(pins.main);
  }
  for (const image of $("map").querySelectorAll("img[data-path]")) imageObserver.unobserve(image);
  pins.layers.clearLayers();
  const locations = new Map();
  for (const memory of pinned) {
    const coords = pinFor(memory);
    const key = coords.map((coordinate) => coordinate.toFixed(5)).join(",");
    if (!locations.has(key)) locations.set(key, []);
    locations.get(key).push(memory);
  }
  for (const dates of locations.values()) {
    const coords = pinFor(dates[0]);
    const photo = orderedPhotos(dates[0]).find((item) => item.preview_path);
    const label = dates.length === 1 ? dates[0].title : dates.length + " dates here";
    const marker = mapPin(coords, label, photo).addTo(pins.layers);
    if (dates.length === 1) {
      marker.on("click", () => openAlbum(dates[0].id));
      continue;
    }
    const choices = element("div");
    for (const date of dates) {
      const button = element("button", date.title);
      button.type = "button";
      button.addEventListener("click", () => openAlbum(date.id));
      choices.append(button);
    }
    marker.bindPopup(choices);
  }
  pins.main.invalidateSize();
  if (locations.size === 1) pins.main.setView(pinFor(pinned[0]), 13);
  if (locations.size > 1) pins.main.fitBounds(pinned.map(pinFor), { maxZoom: 14, padding: [28, 28] });
}

function switchView(view) {
  const previous=document.querySelector("nav [aria-pressed=true]")?.dataset.view;
  document.body.dataset.view=view;
  if(view==="today")void peekPromise();
  if(previous!==view)enterView($(view+"-view"),previous,view);
  window.scrollTo(0,0);
  for (const button of document.querySelectorAll("nav [data-view]")) {
    const isCurrent = button.dataset.view === view;
    button.setAttribute("aria-pressed", String(isCurrent));
    $(button.dataset.view + "-view").hidden = !isCurrent;
  }
  if (view === "map") renderMap();
  if (view === "gallery" || view==="map") syncGallery();
  if (view === "today" || view === "style") void refreshToday();
  if (view === "promises") void promiseBook?.refresh();
}

function choosePin(coords) {
  selectedPin = coords;
  if (pins.marker) pins.marker.remove();
  pins.marker = null;
  if (coords && pins.picker) pins.marker = mapPin(coords, "Selected pin").addTo(pins.picker);
  $("pin-status").textContent = coords ? "Pin set. Tap the map to move it." : "";
  $("clear-pin").hidden = !coords;
}

function beginEditor(mode) {
  editorMode = mode;
  editorId = mode === "new" ? null : activeAlbum;
  editorForm.reset();
  details.disabled = mode === "photos";
  details.hidden = mode === "photos";
  $("files").closest("label").hidden = mode === "edit";
  $("quality-label").hidden = mode==="edit";
  $("files").required = mode === "photos";
  $("editor-title").textContent = { new: "Add a date", edit: "Edit date", photos: "Add photos" }[mode];
  $("save-memory").textContent = mode === "photos" ? "Upload photos" : "Save date";
  $("editor-message").textContent = "";
  $("picker-panel").hidden = true;
  $("show-picker").setAttribute("aria-expanded", "false");
  const memory = mode === "edit" ? memories.find((item) => item.id === activeAlbum) : null;
  for (const key of ["title", "place", "note", "date"]) {
    editorForm.elements[key].value = memory?.[key] ?? (key === "date" ? localToday() : "");
  }
  choosePin(pinFor(memory));
  if (memoryDialog.open) memoryDialog.close();
  if (!editor.open) editor.showModal();
}

function readType(file) {
  const type = imageTypes[file.name.split(".").pop().toLowerCase()];
  const declaredType = file.type.toLowerCase();
  return Object.values(imageTypes).includes(declaredType) ? declaredType : type;
}

function loadHeicDecoder() {
  if (!heicLoader) {
    heicLoader = new Promise((resolve, reject) => {
      const script = element("script");
      script.src = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";
      script.onload = () => resolve(window.heic2any);
      script.onerror = () => reject(new Error("HEIC preview decoder unavailable"));
      document.head.append(script);
    }).catch((error) => {
      heicLoader = null;
      throw error;
    });
  }
  return heicLoader;
}

async function jpegPreview(blob,full=false) {
  const source = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = source;
    try {
      await image.decode();
    } catch {
      // Some WebKit file providers cannot decode a local blob URL directly.
      const data = await new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onerror=()=>reject(reader.error);
        reader.onload=()=>resolve(reader.result);
        reader.readAsDataURL(blob);
      });
      await new Promise((resolve,reject)=>{
        image.onload=resolve;
        image.onerror=reject;
        image.src=data;
      });
    }
    const scale = full ? 1 : Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = element("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fffdf9";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", full ? .96 : .83));
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function makePreview(file, type) {
  try {
    return await jpegPreview(file);
  } catch {
    if (type !== "image/heic" && type !== "image/heif") return null;
    try {
      const convert = await loadHeicDecoder();
      const converted = await convert({ blob: file, toType: "image/jpeg", quality: 0.85 });
      return await jpegPreview(Array.isArray(converted) ? converted[0] : converted);
    } catch {
      return null;
    }
  }
}

const pairCalendar = new Intl.DateTimeFormat("en", {
  timeZone: settings?.pairTimeZone || "Asia/Manila",
  year: "numeric", month: "2-digit", day: "2-digit",
});
let todayChannel;
let todayRequest = 0;
let renderedDay;
let postingPhoto = false;
let postingMusic = false;
let pendingShare = new URLSearchParams(window.location.hash.slice(1));
if (pendingShare.has("song") || pendingShare.has("share")) {
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
}
const recentMusic = $("music-list");

function coupleDay(when=new Date()) {
  const parts = Object.fromEntries(pairCalendar.formatToParts(when).map(({ type, value }) => [type, value]));
  return parts.year + "-" + parts.month + "-" + parts.day;
}

function renderDailyTile(tile, photo, placeholder, description) {
  const mine=tile.id==="daily-mine";
  tile.disabled=!photo&&!mine;
  tile.setAttribute("aria-label",photo?"View "+description:placeholder);
  tile.onclick=()=>photo ? viewPhoto(tile.querySelector("img")) : !postingPhoto && $("daily-camera").click();
  tile.classList.toggle("empty",!photo);
  if (!photo) {
    tile.replaceChildren(element("span",mine?"Add a photo":"Waiting for them"));
    tile.prepend(element("span","","toy "+(mine?"camera":"bear")));
    delete tile.dataset.path;
    return;
  }
  if (tile.dataset.path === photo.photo_path) return;
  tile.dataset.path = photo.photo_path;
  const image = element("img");
  image.alt = description;
  const fallback = element("span", "Loading photo…");
  tile.replaceChildren(fallback, image);
  function unavailable() {
    if (tile.dataset.path !== photo.photo_path) return;
    delete tile.dataset.path;
    tile.replaceChildren(element("span", "Photo unavailable"));
  }
  image.onerror = unavailable;
  image.onload = () => {fallback.remove();updateWidget();};
  bucket.createSignedUrl(photo.photo_path, 300).then(({ data, error }) => {
    if (tile.dataset.path !== photo.photo_path || !user) return;
    if (error || !data) unavailable();
    else image.src = data.signedUrl;
  }).catch(unavailable);
}

function renderMusic(shares, viewer) {
  recentMusic.replaceChildren();
  for (const share of shares) {
    const link = readMusicLink(share.link);
    if (!link) continue;
    const sender = share.user_id === viewer ? "You" : "Partner";
    const anchor = element("a", "", "music-link");
    anchor.href = link.url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.innerHTML='<div class="sleeve" aria-hidden="true"><div class="disc"></div><div class="cover-art"><i class="toy radio"></i></div></div>';
    anchor.append(
      element("strong", share.label || link.service + " " + link.kind),
      element("span", sender + " · Open in " + link.service),
    );
    anchor.insertAdjacentHTML("beforeend",icon("external"));
    const item = element("li");
    item.append(anchor);
    recentMusic.append(item);
  }
  $("history").hidden=recentMusic.children.length<2;
  if (!recentMusic.children.length){
    const empty=element("li","Send a song to start your soundtrack.","empty-song");
    empty.prepend(element("i","","toy radio"));
    recentMusic.append(empty);
  }
}

async function refreshToday() {
  if (!user || ($("today-view").hidden && $("style-view").hidden)) return;
  const viewer = user.id;
  const date = coupleDay();
  const request = ++todayRequest;
  if (renderedDay !== date) {
    renderedDay = date;
    $("archive-message").textContent="";
    $("archive").hidden=true;
    $("archive-song").replaceChildren();
    $("pair-count").textContent="0 of 2";
    $("pair-count").dataset.count=0;
    $("daily-date").textContent = new Date(date+"T00:00:00Z").toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric",timeZone:"UTC"});
    renderDailyTile($("daily-mine"), null, "Take your photo");
    renderDailyTile($("daily-theirs"), null, "Waiting for their photo");
    $("take-label").textContent = "Take my photo";
    $("daily-message").textContent = "";
  }
  const [daily, music] = await Promise.allSettled([
    client.from("daily_photos").select("user_id, photo_path").eq("day", date),
    client.from("music_shares").select("id, user_id, link, label, created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  if (request !== todayRequest || user?.id !== viewer) return;
  if (daily.status === "fulfilled" && !daily.value.error) {
    const mine = daily.value.data.find((photo) => photo.user_id === viewer);
    const theirs = daily.value.data.find((photo) => photo.user_id !== viewer);
    renderDailyTile($("daily-mine"), mine, "Take your photo", "Your photo today");
    renderDailyTile($("daily-theirs"), theirs, "Waiting for their photo", "Your partner’s photo today");
    if(mine && theirs && $("pair-count").textContent==="1 of 2")celebrate(document.querySelector(".charm"));
    $("pair-count").textContent=Number(!!mine)+Number(!!theirs)+" of 2";
    $("pair-count").dataset.first=mine?"mine":"theirs";
    $("pair-count").dataset.count=Number(!!mine)+Number(!!theirs);
    $("archive").hidden=!(mine&&theirs);
    updateArchive();
    $("synced").textContent="Photos synced "+new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
    $("take-label").textContent = mine ? "Retake my photo" : "Take my photo";
  } else if (!$("daily-message").textContent) {
    $("daily-message").textContent = "Couldn’t load today’s photos. Reopen Today to retry.";
  }
  if (music.status === "fulfilled" && !music.value.error) {
    renderMusic(music.value.data, viewer);
    const choice=$("archive-song"), current=choice.value;
    choice.replaceChildren(new Option("No song",""));
    for(const song of music.value.data){
      const link=readMusicLink(song.link);
      if(link && coupleDay(new Date(song.created_at))===date)
        choice.add(new Option((song.label || link.service)+" · "+(song.user_id===viewer?"You":"Partner"),song.id));
    }
    if([...choice.options].some(o=>o.value===current)) choice.value=current;
    updateArchive();
  } else if (!$("music-message").textContent) {
    $("music-message").textContent = "Couldn’t load shared songs. Reopen Today to retry.";
  }
  updateWidget();
}

function updateArchive(){
  const saved=renderedDay && memories.find(m=>m.pair_day===renderedDay);
  $("save-day").textContent=saved?"Open saved day":"Save this day";
  $("song-choice").hidden=!!saved || $("archive-song").length<2;
}
$("save-day").onclick=async()=>{
  if(!user || archiveBusy)return;
  const owner=user,day=renderedDay;
  const saved=memories.find(m=>m.pair_day===day);
  if(saved) return openAlbum(saved.id);
  archiveBusy=true;
  $("save-day").disabled=true;
  $("archive-message").textContent="Saving both photos…";
  try{
    const {data,error}=await client.rpc("save_pair",{p_day:day,p_song:$("archive-song").value||null});
    if(owner!==user)return;
    if(error)throw error;
    await loadMemories();
    if(owner!==user)return;
    $("archive-message").textContent="Saved in Gallery.";
    openAlbum(data);
    celebrate($("memory-title"));
  }catch{
    if(owner===user)$("archive-message").textContent="Couldn’t confirm the save. Tap again to retry.";
  }finally{archiveBusy=false;$("save-day").disabled=false;}
};
$("hide-photos").checked=preference("hidden","yes")!=="no";
$("hide-photos").onchange=()=>{
  remember("hidden",$("hide-photos").checked?"yes":"no"); updateWidget();
};
function updateWidget(){
  if(!user)return;
  $("widget-date").textContent=$("daily-date").textContent;
  for(const key of ["mine","theirs"]){
    const slot=$("w-"+key),tile=$("daily-"+key);
    const image=tile.querySelector("img");
    slot.textContent=key==="mine"?"You":"Partner";
    if(!$("hide-photos").checked && image?.naturalWidth)slot.replaceChildren(image.cloneNode());
    slot.onclick=()=>{switchView("today");tile.click();};
  }
  const track=recentMusic.querySelector("a");
  $("w-title").textContent=track?.querySelector("strong").textContent || "No song yet";
  if(track)$("w-song").href=track.href;else $("w-song").removeAttribute("href");
}
$("retry-daily").onclick=()=>{if(retryPhoto)void postDailyPhoto(retryPhoto.file,retryPhoto);};
async function postDailyPhoto(file,draft) {
  if (!file || !user || postingPhoto) return;
  const viewer = user.id;
  const date = draft?.date || coupleDay();
  retryPhoto=null;
  $("retry-daily").hidden=true;
  const type = readType(file);
  if (!type || file.size < 1 || file.size > 50000000) {
    $("daily-message").textContent = "Choose a supported photo under 50 MB.";
    return;
  }
  const path=draft?.path || viewer + "/daily/" + date + "/" + crypto.randomUUID() + ".jpg";
  postingPhoto = true;
  $("take-daily").disabled = true;
  $("pick-daily").disabled = true;
  $("daily-message").textContent = "Preparing your photo…";
  try {
    const photo = await makePreview(file, type);
    if (!photo) throw new Error("Couldn’t read that photo. Try the camera or a JPEG.");
    if (user?.id !== viewer) return;
    const preview = URL.createObjectURL(photo);
    $("upload-preview").src=preview;
    $("upload-preview").hidden=false;
    $("daily-message").textContent="Sending your photo…";
    const upload = await bucket.upload(path, photo, { contentType: "image/jpeg" });
    if (upload.error && !(draft && (String(upload.error.statusCode)==="409" || upload.error.error==="Duplicate")))
      throw new Error("Couldn’t upload the photo. Try again.");
    if (user?.id !== viewer) return;
    const saved = await client.rpc("set_daily_photo", { p_day: date, p_path: path });
    if (saved.error) {
      const current = await client.from("daily_photos").select("photo_path")
        .eq("day", date).eq("user_id", viewer).maybeSingle();
      if (current.data?.photo_path !== path) throw new Error("Couldn’t confirm that the photo was posted. Reopen Today to check.");
    }
    if (user?.id !== viewer) return;
    await refreshToday();
    if(user?.id===viewer)$("daily-message").textContent = "Photo sent for "+date+".";
  } catch (error) {
    if (user?.id === viewer) {
      retryPhoto={file,date,path};
      $("retry-daily").hidden=false;
      $("daily-message").textContent=error.message;
    }
  } finally {
    clearUploadPreview();
    postingPhoto = false;
    $("take-daily").disabled = false;
    $("pick-daily").disabled = false;
  }
}

for (const [button, input] of [["take-daily", "daily-camera"], ["pick-daily", "daily-file"]]) {
  $(button).onclick = () => $(input).click();
  $(input).onchange = () => {
    const file = $(input).files[0];
    $(input).value = "";
    void postDailyPhoto(file);
  };
}

$("paste-music").onclick = async () => {
  try {
    const music = readMusicLink(await navigator.clipboard.readText());
    if (!music) throw new Error("No supported link");
    $("music-link").value = music.url;
    $("music-message").textContent = "";
  } catch {
    $("music-message").textContent = "Copy the link in your music app, then paste it into the Music link field.";
    $("music-link").focus();
  }
};

$("music-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!user || postingMusic) return;
  const viewer = user.id;
  const music = readMusicLink($("music-link").value);
  if (!music || music.url.length > 1024) {
    $("music-message").textContent = "Use a Spotify, Apple Music or YouTube Music share link.";
    return;
  }
  const label = $("music-label").value.trim();
  const signature=JSON.stringify([viewer,music.url,label]);
  const id=retrySong?.signature===signature?retrySong.id:crypto.randomUUID();
  retrySong={signature,id};
  postingMusic = true;
  $("send-music").disabled = true;
  $("music-message").textContent = "Sending…";
  try {
    const saved = await client.from("music_shares").insert({ id, user_id: viewer, link: music.url, label });
    if (saved.error) {
      const check = await client.from("music_shares").select("id").eq("id", id).maybeSingle();
      if (!check.data) throw new Error("Couldn’t confirm that the song was sent. Check Recently shared before retrying.");
    }
    if (user?.id !== viewer) return;
    retrySong=null;
    $("music-form").reset();
    await refreshToday();
    if(user?.id===viewer){$("composer").close();$("music-message").textContent = "Song sent.";celebrate($("music-list"));}
  } catch (error) {
    if (user?.id === viewer) $("music-message").textContent = error.message;
  } finally {
    postingMusic = false;
    $("send-music").disabled = false;
  }
});

function setupToday() {
  todayChannel = client.channel("couple-today")
    .on("postgres_changes", { event: "*", schema: "public", table: "daily_photos" }, refreshToday)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "music_shares" }, refreshToday)
    .on("postgres_changes",{event:"*",schema:"public",table:"promises"},peekPromise)
    .on("postgres_changes",{event:"*",schema:"public",table:"memories"},syncGallery)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"photos"},syncGallery)
    .subscribe();
  receiveShare();
}
function syncGallery(){
  if(user)loadMemories().catch(()=>{if(user)$("app-message").textContent="Reopen the app to refresh the gallery.";});
}
window.addEventListener("hashchange",()=>{
  const hash=new URLSearchParams(location.hash.slice(1));
  if(!hash.has("song")&&!hash.has("share"))return;
  history.replaceState(history.state,"",location.pathname+location.search);
  pendingShare=hash;
  if(user){switchView("today");receiveShare();}
});
function receiveShare(){
  if(pendingShare.has("song")||pendingShare.has("share")) openComposer();
  const music = readMusicLink(pendingShare.get("song") ?? "");
  if (music && music.url.length <= 1024) {
    $("music-link").value = music.url;
    $("music-message").textContent = "Link ready. Tap Send when you’re ready to share it.";
    $("music-link").focus();
  } else if (pendingShare.has("share")) {
    $("music-message").textContent = "That share didn’t include a supported music link. Try Copy link and paste it here.";
  }
  pendingShare = new URLSearchParams();
}

function clearUploadPreview(){
  const image=$("upload-preview");
  if(image.src)URL.revokeObjectURL(image.src);
  image.removeAttribute("src");
  image.hidden=true;
}
function clearToday() {
  clearUploadPreview();
  todayRequest += 1;
  renderedDay = null;
  if (todayChannel) {
    void client.removeChannel(todayChannel);
    todayChannel = null;
  }
  renderDailyTile($("daily-mine"), null, "");
  renderDailyTile($("daily-theirs"), null, "");
  $("daily-message").textContent = "";
  $("music-message").textContent = "";
  recentMusic.replaceChildren();
  $("music-form").reset();
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./share-worker.js").catch(() => {});
}

async function addPhoto(file, memoryId, quality, owner, id) {
  if(user!==owner)throw new Error("Session changed");
  let type = readType(file);
  if (!type) throw new Error("Unsupported format");
  if (file.size < 1 || file.size > 50000000) throw new Error("Choose a file under 50 MB");
  if(quality==="clean"){
    let cleaned;
    try {cleaned=await jpegPreview(file,true);}catch{}
    if(!cleaned || cleaned.size>50000000)throw new Error("Cannot make a full-size JPEG. Try a smaller file or choose exact file.");
    file=new File([cleaned],file.name.replace(/\.[^.]+$/,"").slice(0,240)+".jpg",{type:"image/jpeg"});
    type=file.type;
  }
  const preview = await makePreview(file, type);
  if(user!==owner)throw new Error("Session changed");
  const prefix = owner.id + "/" + memoryId + "/" + id;
  const original = prefix + "-original";
  let thumbnail = null;
  const upload = await bucket.upload(original, file, { contentType: type });
  if (upload.error && String(upload.error.statusCode)!=="409") throw new Error("Upload failed");
  if (preview) {
    const path = prefix + "-preview.jpg";
    const result = await bucket.upload(path, preview, { contentType: "image/jpeg" });
    if (!result.error || String(result.error.statusCode)==="409") thumbnail = path;
  }
  const { error } = await client.from("photos").insert({
    id, memory_id: memoryId, uploaded_by: owner.id, rendition:quality,
    original_path: original, preview_path: thumbnail, filename: file.name.slice(0, 255),
  });
  if (error) {
    const check = await client.from("photos").select("id").eq("id", id).maybeSingle();
    if (check.data) return Boolean(thumbnail);

    throw new Error("Couldn’t confirm that this photo was saved");
  }
  return Boolean(thumbnail);
}

editorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving || !user) return;
  const owner=user;
  const quality=$("quality").value;
  const mode = editorMode;
  const files = Array.from($("files").files);
  let id = editorId;
  let noPreview = 0;
  const failures = [];
  saving = true;
  $("save-memory").disabled = true;
  $("editor-message").textContent = "Saving…";
  try {
    if (mode !== "photos") {
      const data = {
        title: editorForm.elements.title.value.trim(),
        date: editorForm.elements.date.value,
        place: editorForm.elements.place.value.trim(),
        note: editorForm.elements.note.value.trim(),
        latitude: selectedPin?.[0] ?? null,
        longitude: selectedPin?.[1] ?? null,
      };
      if (!data.title) throw new Error("Enter a title for this date.");
      if (mode === "new") {
        const { data: saved, error } = await client.from("memories")
          .insert({ ...data, created_by: user.id }).select("id").single();
        if (error) throw new Error("Couldn’t save the date. Try again.");
        id = saved.id;
        editorId = id;
        editorMode = "photos";
      } else {
        const { error } = await client.from("memories").update(data).eq("id", id);
        if (error) throw new Error("Couldn’t update the date. Try again.");
      }
    }
    if(owner!==user)return;
    for (const [index, file] of files.entries()) {
      if(owner!==user)return;
      const uploadId=crypto.randomUUID();
      $("editor-message").textContent = "Uploading photo " + (index + 1) + " of " + files.length + "…";
      try {
        if (!await addPhoto(file,id,quality,owner,uploadId)) noPreview += 1;
      } catch (error) {
        const retry=element("button","Retry "+file.name+" · "+error.message);
        retry.onclick=async()=>{
          retry.disabled=true;
          try{
            await addPhoto(file,id,quality,owner,uploadId);
            if(user!==owner)return;
            await loadMemories();
            if(user===owner&&activeAlbum===id&&memoryDialog.open)openAlbum(id);
            retry.remove();
            if(!$("failed-files").children.length)$("memory-message").textContent="";
          }catch{retry.disabled=false;}
        };
        failures.push(retry);
      }
    }
    if(user!==owner)return;
    editor.close();
    try {
      await loadMemories();
      if(user!==owner)return;
      openAlbum(id);
    } catch {
      $("app-message").textContent = "Refresh to see your changes.";
    }
    const message = [];
    if (noPreview) message.push(noPreview + " saved without a preview. You can still download the originals.");
    $("failed-files").replaceChildren(...failures);
    if (failures.length) message.push("Some files failed. Retry them above the photos.");
    if (memoryDialog.open) $("memory-message").textContent = message.join(" ");
    else if (message.length) $("app-message").textContent = message.join(" ");
  } catch (error) {
    $("editor-message").textContent = error.message;
  } finally {
    saving = false;
    $("save-memory").disabled = false;
  }
});

$("new-memory").onclick = () => beginEditor("new");
$("add-photos").onclick = () => beginEditor("photos");
$("edit-memory").onclick = () => beginEditor("edit");
$("show-picker").onclick = () => {
  const panel = $("picker-panel");
  panel.hidden = !panel.hidden;
  $("show-picker").setAttribute("aria-expanded", String(!panel.hidden));
  if (panel.hidden) return;
  if(!window.L){$("pin-status").textContent="Map unavailable. Reconnect to place a pin.";return;}
  if (!pins.picker) {
    pins.picker = baseMap("picker");
    pins.picker.on("click", ({ latlng }) => {
      const wrapped = latlng.wrap();
      choosePin([wrapped.lat, wrapped.lng]);
    });
  }
  pins.picker.invalidateSize();
  pins.picker.setView(selectedPin ?? pinFor(memories.find((memory) => pinFor(memory))) ?? center,
    selectedPin ? 15 : 11);
  choosePin(selectedPin);
};
$("clear-pin").onclick = () => choosePin(null);
$("locate").onclick = () => {
  if (!navigator.geolocation) {
    $("pin-status").textContent = "Location is unavailable. You can still tap the map.";
    return;
  }
  const locationButton = $("locate");
  locationButton.disabled = true;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    locationButton.disabled = false;
    if (!editor.open || $("picker-panel").hidden || saving) return;
    choosePin([coords.latitude, coords.longitude]);
    pins.picker?.setView(selectedPin, 16);
  }, () => {
    locationButton.disabled = false;
    $("pin-status").textContent = "Couldn’t get your location. You can still tap the map.";
  }, { timeout: 8000, maximumAge: 0 });
};

for (const dialog of [memoryDialog, editor]) {
  dialog.querySelector(".close").onclick = () => {
    if (!saving) dialog.close();
  };
  dialog.addEventListener("cancel", (event) => {
    if (saving) event.preventDefault();
  });
}
for (const button of document.querySelectorAll("nav [data-view]")) {
  button.addEventListener("click", () => switchView(button.dataset.view));
}
$("home-link").onclick = (event) => {
  event.preventDefault();
  if (user) switchView("today");
};

function showGate(message, allowLogin = true) {
  user = null;
  galleryRequest++;
  retryPhoto=retrySong=activeAlbum=null;
  $("retry-daily").hidden=true;
  $("archive").hidden=true;
  $("viewer").close();
  $("full").removeAttribute("src");
  $("login").reset();
  $("archive-song").disabled=false;
  for(const id of ["places","archive-song","memory-song","w-mine","w-theirs","w-title","synced","failed-files","archive-message","editor-message","memory-message"])$(id).replaceChildren();
  $("memory-song").removeAttribute("href");
  $("w-song").removeAttribute("href");
  downloads.forEach(url=>URL.revokeObjectURL(url));downloads.clear();
  clearToday();
  promiseBook?.clear();
  memories = [];
  imageObserver?.disconnect();
  gallery.replaceChildren();
  if (pins.main) pins.layers.clearLayers();
  $("memory-photos").replaceChildren();
  $("memory-title").textContent = "";
  $("memory-note").textContent = "";
  $("memory-meta").textContent = "";
  $("map-summary").textContent = "";
  $("app-message").textContent = "";
  editorForm.reset();
  if (pins.picker) {
    choosePin(null);
    pins.picker.setView(center, 10);
  }
  if (pins.main) pins.main.setView(center, 10);
  if (memoryDialog.open) memoryDialog.close();
  if (editor.open) editor.close();
  $("navigation").hidden=true;
  $("composer").close();
  $("promise-copy").textContent="";
  $("composer-message").textContent="";
  $("workspace").hidden = true;
  $("gate").hidden = false;
  $("login").hidden = !allowLogin;
  $("gate-message").textContent = message;
}

async function useSession(session) {
  const check = ++authCheck;
  if(user && user.id!==session?.user?.id)showGate("Checking access…",false);
  if (!session) {
    showGate("Sign in to your private gallery.");
    return;
  }
  const { data: isMember, error } = await client.rpc("is_gallery_member");
  if (check !== authCheck) return;
  if (error) {
    showGate("Couldn’t verify gallery access. Refresh when you’re back online.");
    return;
  }
  if (!isMember) {
    await client.auth.signOut({ scope: "local" });
    showGate("This account hasn’t been invited to the gallery.");
    return;
  }
  if(user?.id===session.user.id) return;
  user = session.user;
  $("gate").hidden = true;
  $("navigation").hidden=false;
  $("workspace").hidden = false;
  switchView("today");
  setupToday();
  promiseBook.start(user.id);
  try {
    await loadMemories();
  } catch (error) {
    $("app-message").textContent = error.message;
  }
}

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  button.disabled = true;
  $("gate-message").textContent = "Signing in…";
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: form.elements.email.value.trim(), password: form.elements.password.value,
    });
    if (error) throw error;
    form.elements.password.value = "";
    await useSession(data.session);
  } catch {
    $("gate-message").textContent = "Couldn’t sign in. Check your email and password, then try again.";
  } finally {
    button.disabled = false;
  }
});
$("logout").onclick = async () => {
  try {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
    await useSession(null);
  } catch {
    $("app-message").textContent = "Sign-out failed. Try again.";
  }
};

function library(src){
  return new Promise((resolve,reject)=>{
    const script=element("script");
    script.src=src;
    script.onload=resolve;
    script.onerror=reject;
    document.head.append(script);
  });
}
async function start(demo=false) {
  if(!demo)library("https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js").then(()=>{
    if(user&&!$("map-view").hidden)renderMap();
  }).catch(()=>{});
  if(!demo){
  if (!settings?.supabaseUrl || settings.supabaseUrl.includes("YOUR-PROJECT") ||
      !settings.supabaseKey || settings.supabaseKey.includes("REPLACE_ME")) {
    $("gate-title").textContent = "A little world for two";
    showGate("Try daily photos, songs and promises with sample data. Nothing is shared. Reload to reset.", false);
    $("demo").hidden=false;
    if(location.hash!=="#welcome"){
      return start(true);
    }
    history.replaceState(history.state,"",location.pathname+location.search);
    $("demo").onclick=()=>{$("demo").disabled=true;start(true).catch(()=>showGate("Reload to retry preview.",false));};
    return;
  }
  if(!window.supabase)await library("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
  client = supabase.createClient(settings.supabaseUrl, settings.supabaseKey, {
    auth: { persistSession: true, detectSessionInUrl: false },
  });
  }else{

    $("demo-note").hidden=false;
    $("sample-info").hidden=false;
    $("logout").textContent="Exit preview";
    client=createPreview(coupleDay());
  }
  bucket = client.storage.from("date-photos");
  promiseBook = createPromiseBook(client);
  imageObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const image = entry.target;
      observer.unobserve(image);
      bucket.createSignedUrl(image.dataset.path, 300).then(({ data }) => {
        if (data && image.isConnected && user) image.src = data.signedUrl;
      }).catch(() => {});
    }
  }, { rootMargin: "120px" });
  client.auth.onAuthStateChange((event,session) => {
    if(event==="SIGNED_IN" && user && user.id!==session?.user?.id){showGate("Switching accounts…",false);setTimeout(()=>useSession(session),0);}
    if (event === "SIGNED_OUT") {
      authCheck += 1;
      showGate("Sign in to your private gallery.");
    }
  });
  const { data, error } = await client.auth.getSession();
  if (error) {
    showGate("Couldn’t restore your session. Sign in again.");
    return;
  }
  await useSession(data.session);
}

window.addEventListener("online",()=>{
  if(user){syncGallery();void refreshToday();void promiseBook?.refresh();}
});
function launch(){return start().catch(() => showGate("Couldn’t connect. Check config.js and reload.", false));}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !user || editor.open || memoryDialog.open) return;
  void refreshToday();
  void promiseBook?.refresh();
  loadMemories().catch((error) => {
    $("app-message").textContent = error.message;
  });
});

setInterval(() => {
  if (document.visibilityState === "visible" && renderedDay !== coupleDay()) void refreshToday();
}, 60000);
