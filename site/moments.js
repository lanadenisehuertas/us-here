"use strict";

// A single responsive nav serves both the tab bar and desktop header.
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
function enterView(section,from,to){
  if(reduced.matches || !section.animate)return;
  const order=["today","promises","gallery","map","style"];
  const offset=order.indexOf(to)>order.indexOf(from)?16:-16;
  section.getAnimations().forEach(a=>a.cancel());
  section.animate([{opacity:.12,transform:"translateX("+offset+"px)"},{opacity:1,transform:"none"}],
    {duration:320,easing:"cubic-bezier(.2,.8,.2,1)"});
}

function celebrate(target){
  if(reduced.matches || !target.isConnected || !target.animate)return;
  const rect=target.getBoundingClientRect();
  if(!rect.width)return;
  const parent=target.closest("dialog")||document.body;
  for(let i=0;i<10;i++){
    const fleck=element("i","","confetti");
    fleck.setAttribute("aria-hidden","true");
    fleck.style.left=rect.x+rect.width/2+"px";
    fleck.style.top=rect.y+rect.height/2+"px";
    fleck.style.background=["var(--one)","var(--two)","#ff768d","#ffcf49"][i%4];
    parent.append(fleck);
    const x=(i-4.5)*18;
    const y=36+Math.sin(i*2)*22;
    const motion=fleck.animate([
      {opacity:0,transform:"scale(.2)"},
      {opacity:1,offset:.25},
      {opacity:1,transform:"translate("+x+"px,-"+y+"px) rotate("+i*67+"deg)",offset:.63},
      {opacity:0,transform:"translate("+x*1.25+"px,"+(36-y)+"px) rotate("+i*95+"deg) scale(.4)"}
    ],{duration:740+i*17,easing:"cubic-bezier(.15,.6,.35,1)"});
    motion.onfinish=motion.oncancel=()=>fleck.remove();
  }
}
let peekRequest=0;
async function peekPromise(){
  if(!user)return;
  const owner=user,request=++peekRequest;
  try{
    const {data,error}=await client.from("promises").select("body").is("kept_at",null)
      .order("created_at",{ascending:false}).limit(1);
    if(owner!==user||request!==peekRequest)return;
    if(error)throw error;
    $("promise-copy").textContent=data[0]?.body||"Write down a promise together.";
  }catch{
    if(owner===user && request===peekRequest)$("promise-copy").textContent="Open our shared notebook.";
  }
}
function openComposer(){
  if(!$("composer").open){
    $("composer-message").textContent="";
    $("music-message").textContent="";
    $("composer").showModal();
  }
}
$("demo-note").onclick=()=>$("about").showModal();
$("compose").onclick=openComposer;
$("composer").querySelector(".close").onclick=()=>$("composer").close();
$("promise-sneak").onclick=()=>switchView("promises");
$("history").onclick=()=>{
  const open=$("music-list").classList.toggle("expanded");
  $("history").textContent=open?"Show latest only":"Show recent songs";
  $("history").setAttribute("aria-expanded",String(open));
};
$("swap").onclick=()=>{
  [$("one").value,$("two").value]=[$("two").value,$("one").value];
  $("one").oninput();
};
$("reset").onclick=()=>{
  $("accent").value="duo";
  $("accent").onchange();
};
const observe=(id,fn)=>new MutationObserver(fn).observe($(id),{childList:true});
observe("music-message",()=>{
  if($("composer").open)$("composer-message").textContent=$("music-message").textContent;
});
observe("promise-message",()=>{
  if($("promise-message").textContent==="Promise kept.")celebrate($("kept-promises"));
});
window.addEventListener("online",peekPromise);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void peekPromise();});
launch();
