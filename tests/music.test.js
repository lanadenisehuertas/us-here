const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const ctx = vm.createContext({ URL });
vm.runInContext(fs.readFileSync("site/music-links.js","utf8"),ctx);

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
test("an Android share opens a draft redirect and never posts music",async()=>{
  let receiver;
  Object.assign(ctx,{importScripts(){},self:{registration:{scope:"https://pair.test/"},
    addEventListener(name,fn){if(name==="fetch")receiver=fn;}},URLSearchParams,Response});
  vm.runInContext(fs.readFileSync("site/share-worker.js","utf8"),ctx);
  for(const [text,expected] of [["https://open.spotify.com/track/1?si=abc","song=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F1"],["no url","share=unsupported"]]){
    let result;
    const request=new Request("https://pair.test/share-music",{method:"POST",body:new URLSearchParams({text})});
    receiver({request,respondWith(response){result=response;}});
    const response=await result;
    assert.equal(response.status,303);
    assert.equal(response.headers.get("location"),"https://pair.test/#"+expected);
  }
});
