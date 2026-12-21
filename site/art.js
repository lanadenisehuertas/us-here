"use strict";
// Shared vector parts. Only static paths and local color tokens go into this markup.
const paths = {
  plus:"M12 5v14M5 12h14",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9c0-4 6-4 6 0 0 2-3 2-3 5m0 3h.01",
  external:"M6 18 18 6M7 6h11v11",
  star:"M12 1c1 8 3 10 11 11-8 1-10 3-11 11-1-8-3-10-11-11C9 11 11 9 12 1Z",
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
function decorate(){
  document.querySelectorAll("[data-icon]").forEach(node=>node.insertAdjacentHTML("afterbegin",icon(node.dataset.icon)));
  document.querySelectorAll("[data-view]").forEach(node=>node.insertAdjacentHTML("afterbegin",icon(node.dataset.view)));
  document.querySelectorAll(".landscape").forEach(node=>node.insertAdjacentHTML("beforeend",'<div class="scene" aria-hidden="true"><img src="./art/duet.webp" alt="" fetchpriority="high">'+[0,1,2,3,4,5].map(i=>'<i class="spark s'+i+'">'+icon("star")+'</i>').join("")+'</div>'));
  document.querySelectorAll(".pair-mark").forEach(node=>node.innerHTML='<svg viewBox="0 0 50 39" aria-hidden="true"><g transform="translate(17 17) rotate(-17) scale(1.3)" fill="var(--one)">'+heart+'</g><g transform="translate(32 22) rotate(17) scale(1.1)" fill="var(--two)">'+heart+'</g></svg>');
}
decorate();
