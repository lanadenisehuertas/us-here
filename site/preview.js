"use strict";
// An isolated in-memory workspace for the unconfigured build. Never reads an auth session.
function createPreview(day, member = "a", state = null) {
  const stamp = () => new Date().toISOString();
  const partnerArt = new Blob([meadow().replaceAll("var(--one)", "#8544e9").replaceAll("var(--two)", "#ff862e")
    .replace('viewBox="0 0 360 170"', 'viewBox="0 0 360 170" width="720" height="340" style="background:#ffdfcd"')],{type:"image/svg+xml"});
  const portrait=new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="360" height="300" viewBox="0 0 150 125"><rect width="150" height="125" fill="#ffdfc2"/><g transform="translate(19 6) rotate(10 55 55)">'+friend(true).replaceAll("var(--two)","#ff862e")+'</g><g transform="translate(24 25) rotate(-16)" fill="#fa5571">'+heart+'</g></svg>'],{type:"image/svg+xml"});
  const {db,files} = state || {
    files:new Map([["sunset",partnerArt],["portrait",portrait]]),
    db:{
      memories:[{id:"m",title:"Sunset picnic",date:day,place:"Manila",latitude:14.5822,longitude:120.9765,created_at:stamp()}],
      photos:[{id:"p",memory_id:"m",original_path:"sunset",preview_path:"sunset",filename:"picnic.svg",created_at:stamp()}],
      promises:[{id:"pr",body:"Watch the first sunrise of the year together.",made_by:"both",created_by:"b",kept_at:null,created_at:stamp()}],
      daily_photos:[{user_id:"b",day,photo_path:"portrait"}],
      music_shares:[]
    }
  };
  const urls = new Map();
  const bucket = {
    async upload(path,file){ files.set(path,file);return {}; },
    async download(path){return {data:files.get(path)};},
    async createSignedUrl(path){
      if(!urls.has(path)) urls.set(path, URL.createObjectURL(files.get(path)));
      return {data:{signedUrl:urls.get(path)}};
    }
  };
  function insert(table,row){
    const saved={id:crypto.randomUUID(),created_at:stamp(),...row};
    if(table==="promises") saved.kept_at=null;
    db[table].unshift(saved);
    return saved;
  }
  function from(table){
    const filters=[], sort=[];
    let patch,added,one=false,start=0,end;
    return {
      select(){return this;},
      insert(row){added=row;return this;},
      update(row){patch=row;return this;},
      eq(field,value){filters.push(row=>row[field]===value);return this;},
      is(field,value){return this.eq(field,value);},
      not(field,op,value){filters.push(row=>row[field]!==value);return this;},
      order(key){sort.push(key);return this;},
      limit(n){end=n;return this;},
      range(a,b){start=a;end=b+1;return this;},
      single(){one=true;return this;},
      maybeSingle(){return this.single();},
      then(resolve){
        let rows=added?[insert(table,added)]:db[table].filter(row=>filters.every(f=>f(row)));
        if(patch) rows.forEach(row=>Object.assign(row,patch));
        for (const key of sort.reverse()) rows.sort((a,b)=>String(b[key]).localeCompare(String(a[key])));
        rows=rows.slice(start,end);
        if(table==="memories") rows=rows.map(m=>({...m,photos:db.photos.filter(p=>p.memory_id===m.id)}));
        resolve({data:structuredClone(one?rows[0]:rows)});
      }
    };
  }
  return {
    state:{db,files}, from,storage:{from:()=>bucket},
    channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){},
    auth:{onAuthStateChange(){},async getSession(){return {data:{session:{user:{id:member}}}};},
      async signOut(){urls.forEach(url=>URL.revokeObjectURL(url));location.reload();return {};}},
    async rpc(name,params){
      if(name==="is_gallery_member") return {data:true};
      const {p_day,p_song,p_path}=params;
      if(name==="set_daily_photo"){
        db.daily_photos=db.daily_photos.filter(p=>p.user_id!==member || p.day!==p_day);
        insert("daily_photos",{day:p_day,user_id:member,photo_path:p_path});
        return {};
      }
      if(name==="save_pair"){
        const exists=db.memories.find(m=>m.pair_day===p_day);
        if(exists) return {data:exists.id};
        const pair=db.daily_photos.filter(p=>p.day===p_day);
        if(pair.length!==2) return {error:true};
        const song=db.music_shares.find(s=>s.id===p_song);
        const m=insert("memories",{title:p_day,date:p_day,pair_day:p_day,song_label:song?.label,song_link:song?.link});
        for(const p of pair) insert("photos",{memory_id:m.id,original_path:p.photo_path,preview_path:p.photo_path,
          filename:p.photo_path==="portrait"?"pair.svg":"pair.jpg",rendition:"daily"});
        return {data:m.id};
      }
      return {error:true};
    }
  };
}
