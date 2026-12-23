const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const ctx = vm.createContext({ URL });
vm.runInContext(fs.readFileSync("site/music-links.js","utf8"),ctx);
vm.runInContext(fs.readFileSync("site/plan-links.js","utf8"),ctx);

test("share text preserves playable IDs and strips campaign parameters",()=>{
  for (const [input,expected] of [
    ["Listen! https://open.spotify.com/intl-ph/track/Ab9?si=tracking","https://open.spotify.com/track/Ab9"],
    ["https://music.apple.com/ph/album/example/954?i=444&at=123","https://music.apple.com/ph/album/example/954?i=444"],
    ["https://music.youtube.com/watch?v=ab_C&si=tracking","https://music.youtube.com/watch?v=ab_C"],
  ]) assert.equal(ctx.readMusicLink(input).url,expected);
});
test("invalid and lookalike links never become music",()=>{
  for(const value of ["",null,"http://open.spotify.com/track/1","https://open.spotify.com.example.com/track/1",
    "https://a@open.spotify.com/track/1","https://music.youtube.com/watch?feature=share","javascript:alert(1)"])
    assert.equal(ctx.readMusicLink(value),null);
});
test("plan links keep the post and drop share tracking",()=>{
  for (const [input,kind,expected] of [
    ["Check this https://www.instagram.com/reel/Cx_1-a/?igsh=abc&utm_source=qr","instagram","https://www.instagram.com/reel/Cx_1-a/"],
    ["https://vt.tiktok.com/ZS123/","tiktok","https://vt.tiktok.com/ZS123/"],
    ["https://www.facebook.com/share/r/1Ab/?mibextid=wwXIfr","facebook","https://www.facebook.com/share/r/1Ab/"],
    ["https://www.facebook.com/permalink.php?story_fbid=1&id=2&fbclid=z","facebook","https://www.facebook.com/permalink.php?story_fbid=1&id=2"],
    ["https://example.com/menu.","web","https://example.com/menu"],
    ["https://tiktok.com.example.org/x","web","https://tiktok.com.example.org/x"],
  ]) { const link=ctx.readPlanLink(input); assert.equal(link.url,expected); assert.equal(link.kind,kind); }
  for(const value of ["",null,"http://a.com/x","https://u:p@a.com/","https://a.com:8080/","https://127.0.0.1/x","https://localhost/x","javascript:alert(1)"])
    assert.equal(ctx.readPlanLink(value),null);
});
test("an Android share opens a draft redirect and never posts music",async()=>{
  let receiver;
  Object.assign(ctx,{importScripts(){},self:{registration:{scope:"https://pair.test/"},
    addEventListener(name,fn){if(name==="fetch")receiver=fn;}},URLSearchParams,Response});
  vm.runInContext(fs.readFileSync("site/share-worker.js","utf8"),ctx);
  for(const [text,expected] of [["https://open.spotify.com/track/1?si=abc","song=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F1"],["Look https://vt.tiktok.com/ZSab1/?_t=x","plan=https%3A%2F%2Fvt.tiktok.com%2FZSab1%2F"],["no url","share=unsupported"]]){
    let result;
    const request=new Request("https://pair.test/share-music",{method:"POST",body:new URLSearchParams({text})});
    receiver({request,respondWith(response){result=response;}});
    const response=await result;
    assert.equal(response.status,303);
    assert.equal(response.headers.get("location"),"https://pair.test/#"+expected);
  }
});
test("a shared photo waits in memory and is handed over once",async()=>{
  const heard={},given=[];
  const worker=vm.createContext({URL,URLSearchParams,Response,importScripts(){},self:{registration:{scope:"https://pair.test/"},addEventListener(name,fn){heard[name]=fn;}},
    readMusicLink:()=>null,readPlanLink:()=>null});
  vm.runInContext(fs.readFileSync("site/share-worker.js","utf8"),worker);
  const body=new FormData();
  body.set("text","");
  body.set("photo",new File(["x"],"a.jpg",{type:"image/jpeg"}));
  let result;
  heard.fetch({request:new Request("https://pair.test/share-music",{method:"POST",body}),respondWith(response){result=response;}});
  assert.equal((await result).headers.get("location"),"https://pair.test/#share=photo");
  const ask=()=>heard.message({data:{give:"photo"},ports:[{postMessage:(value)=>given.push(value)}]});
  ask();ask();
  assert.equal(given[0].size,1);
  assert.equal(given[1],null);
});
