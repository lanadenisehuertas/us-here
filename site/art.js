"use strict";
// Shared vector parts. Only static paths and local color tokens go into this markup.
const paths = {
  today:"M3 10 12 3l9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z M12 17c-9-5-2-9 0-6 2-3 9 1 0 6Z",
  promises:"M12 21S2 15 2 8.5C2 3 9 1 12 6c3-5 10-3 10 2.5C22 15 12 21 12 21Z M8 11l3 3 5-5",
  gallery:"M2 7V5q0-2 2-2h5l3 3h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Z M2 10h20",
  map:"M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  style:"M12 2a10 10 0 1 0 0 20c4 0-1-6 4-6h2c7 0 4-14-6-14ZM7 11h.2M11 7h.2M16 9h.2",
  camera:"M3 6h4l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 1-2 M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  image:"M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 3-3 6 6M15 8h.1",
  music:"M9 17V5l12-2v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0 M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0",
  send:"M3 10 21 3l-7 18-3-8Z M11 13 21 3",
  lock:"M6 10V8a6 6 0 0 1 12 0v2 M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 15v2",
  arrow:"M5 12h14m-6-6 6 6-6 6",
  calendar:"M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM8 3v4m8-4v4M3 11h18"
};
function icon(key) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[key]+'"/></svg>';
}
const heart = '<path d="M0 10C-24-4-7-15 0-6 7-15 24-4 0 10Z"/>';
function friend(second) {
  const color = second ? "var(--two)" : "var(--one)";
  const ears = second
    ? '<circle cx="27" cy="38" r="17"/><circle cx="83" cy="38" r="17"/><g fill="#ffd8b8"><circle cx="27" cy="38" r="10"/><circle cx="83" cy="38" r="10"/></g>'
    : '<rect x="24" y="-6" width="24" height="57" rx="13" transform="rotate(-12 36 35)"/><rect x="59" y="-11" width="24" height="60" rx="13" transform="rotate(13 71 30)"/><path d="M33 8l4 19M74 4l-5 23" stroke="#ffc4dc" stroke-width="9" stroke-linecap="round"/>';
  return '<g fill="'+color+'">'+ears+
    '<ellipse cx="55" cy="78" rx="48" ry="47"/><ellipse cx="55" cy="68" rx="52" ry="42"/>'+
    '<ellipse cx="55" cy="108" rx="28" ry="19" fill="white" opacity=".26"/>'+
    '<g transform="translate('+(second?'-6':'6')+' 0)"><g class="eyes"><g fill="#fff9ec"><ellipse cx="39" cy="60" rx="16" ry="19"/><ellipse cx="71" cy="60" rx="16" ry="19"/></g><g fill="#281737" transform="translate('+(second?'-4':'4')+' 1)"><ellipse cx="39" cy="60" rx="8" ry="12"/><ellipse cx="71" cy="60" rx="8" ry="12"/><path stroke="white" stroke-width="5" stroke-linecap="round" d="M37 55h.1M69 55h.1"/></g></g>'+
    '<g fill="#ff98a6"><ellipse cx="20" cy="77" rx="9" ry="5"/><ellipse cx="90" cy="77" rx="9" ry="5"/></g><path d="M49 80q6 9 12 0" fill="none" stroke="#291c3a" stroke-width="3.5" stroke-linecap="round"/></g>'+
    '<g stroke="#311349" stroke-opacity=".12" stroke-width="2"><ellipse cx="19" cy="102" rx="13" ry="10" transform="rotate(30 19 102)"/><ellipse cx="91" cy="102" rx="13" ry="10" transform="rotate(-30 91 102)"/></g></g>';
}
function meadow() {
  const flowers = [[23,138,1],[48,141,.55],[76,155,.8],[285,154,.7],[315,129,.66],[341,147,1.1],[167,161,.65]];
  return '<svg class="meadow" viewBox="0 0 360 170" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'+
    '<circle cx="290" cy="49" r="31" fill="#ffce72"/><path fill="white" opacity=".85" d="M0 62h67c0-11-9-16-18-15C43 24 11 22 6 43H0ZM360 83h-93q2-14 22-13c5-19 24-18 32-11 12-28 37-18 39-14Z"/>'+
    '<path d="M0 84Q43 80 110 121T360 85V170H0" fill="#af9af3"/><path d="M0 140Q70 78 197 131T360 102V170H0" fill="#8f76dc"/>'+
    '<g fill="#fff7d3">'+[[84,22],[253,64],[55,85],[333,20],[222,19]].map(([x,y])=>'<path transform="translate('+x+' '+y+')" d="M0-9Q1-1 7 0 1 1 0 9-1 1-7 0-1-1 0-9"/>').join("")+'</g>'+
    '<g transform="translate(77 26) rotate(-8 55 90)">'+friend(false)+'</g><g transform="translate(174 30) rotate(8 55 90)">'+friend(true)+'</g>'+
    '<g transform="translate(180 30)" fill="#ff5978"><g class="pulse">'+heart+'</g></g>'+
    '<path d="M0 159Q96 131 177 148T360 138V170H0" fill="#6950b0"/>'+
    flowers.map(([x,y,s],i)=>'<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0 0v36M0 22l-9-7M0 28l9-9" stroke="#a3ddaf" stroke-width="4" stroke-linecap="round"/><path d="M-6-6Q0-21 6-6Q21 0 6 6Q0 21-6 6Q-21 0-6-6" fill="'+(i%2?'#ffc5dc':'#fff7eb')+'"/><circle r="4" fill="#ffad3c"/></g>').join('')+'</svg>';
}
function decorate(){
  document.querySelectorAll("[data-icon]").forEach(node=>node.insertAdjacentHTML("afterbegin",icon(node.dataset.icon)));
  document.querySelectorAll("[data-view]").forEach(node=>node.insertAdjacentHTML("afterbegin",icon(node.dataset.view)));
  document.querySelectorAll(".landscape").forEach(node=>node.insertAdjacentHTML("beforeend",meadow()));
  document.querySelectorAll(".pair-mark").forEach(node=>node.innerHTML='<svg viewBox="0 0 50 39" aria-hidden="true"><g transform="translate(17 17) rotate(-17) scale(1.3)" fill="var(--one)">'+heart+'</g><g transform="translate(32 22) rotate(17) scale(1.1)" fill="var(--two)">'+heart+'</g></svg>');
}
decorate();
