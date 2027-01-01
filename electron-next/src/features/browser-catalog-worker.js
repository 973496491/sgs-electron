// The assembler inserts the same reader, grouping, validation, voice and
// incremental asset mapping functions used in the Electron child process.
module.exports = function browserCatalogWorker() {
  'use strict';
  const check=(value,message)=>{if(!value)throw Error(message)};
  const assert={ok:check,equal:(a,b,m)=>check(a===b,m)};
  const relation=data=>JSON.stringify([data.catalog.generals,data.catalog.familyAliases]);
  const fmt={names:['ten','mobile']};
  const text=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const encode=s=>new TextEncoder().encode(s);
  const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n=>n.toString(16).padStart(2,'0')).join('');
  const fingerprint=value=>digest(encode(JSON.stringify(value)));
  async function limited(stream,max) {
    const reader=stream.getReader(), chunks=[];
    let size=0;
    try {
      for(;;) {
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.length;
        check(size<=max,'size-limit');
        chunks.push(value);
      }
    } finally {reader.cancel().catch(()=>{});}
    const bytes=new Uint8Array(size);
    let offset=0;
    for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
    return bytes;
  }
  function inflate(bytes,format){
    return limited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)),ENTRY_LIMIT);
  }
  async function pack(voice){
    const stream=new Blob([JSON.stringify(voice)]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes=await limited(stream,8*1024*1024);
    const verified=JSON.parse(text(await inflate(bytes,'gzip')));
    check(verified.version===voice.version,'voice-pack');
    let binary='';
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return {version:voice.version,packed:btoa(binary)};
  }
  /* CATALOG_DEPENDENCIES */

  // Only mobile endpoints that require extension access use this port.
  let sequence=0, active=0, deadline;
  const waiting=[], downloads=new Map();
  function privileged(url,max,head) {
    return new Promise((resolve,reject)=>{
      const id=++sequence;
      downloads.set(id,{resolve,reject});
      postMessage({type:'request',id,url,max,head});
    });
  }
  async function get(url,max,head=false) {
    check(allowed(url),'source-rejected');
    if(active>=2)await new Promise(resolve=>waiting.push(resolve));
    else active++;
    try {
      const remaining=deadline-Date.now();
      check(remaining>0,'timeout');
      if(head || /^https:\/\/(?:waym|mres)\./.test(url)) {
        const result=await privileged(url,max,head);
        if(head)return result;
        check(result.byteLength<=max,'size-limit');
        return new Uint8Array(result);
      }
      const response=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        cache:'no-store',signal:AbortSignal.timeout(Math.min(15000,remaining))});
      check(response.status===200 && Number(response.headers.get('content-length'))<=max,'http-'+response.status);
      return await limited(response.body,max);
    } finally {
      if(waiting.length)waiting.shift()();else active--;
    }
  }
  function openStore() {
    return new Promise(resolve=>{
      let done=false;
      const finish=db=>{if(done){db?.close();return;}done=true;clearTimeout(timer);resolve(db)};
      const timer=setTimeout(()=>finish(null),1500);
      try {
        const request=indexedDB.open('xcSkinCatalog.v1',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');
        request.onsuccess=()=>finish(request.result);
        request.onerror=request.onblocked=()=>finish(null);
      } catch(_){finish(null);}
    });
  }
  function transact(db,key,write) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('snapshots',write?'readwrite':'readonly');
      const store=tx.objectStore('snapshots'),request=store.get(key);
      let result;
      request.onsuccess=()=>{
        try {
          result=request.result;
          if(write) {
            const next=write(result);
            if(next)store.put(next,key);
            result=!!next;
          }
        } catch(error){tx.abort();reject(error);}
      };
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error || Error('cache-abort'));
    });
  }
  async function run({base,live,mobile,started}) {
    deadline=started+60000;
    const plan=projection(live || base);
    const db=await openStore();
    const notify=(name,status,detail={})=>postMessage({type:'status',name,status,...detail});
    async function source(name) {
      const isTen=name==='ten';
      const baseId=await fingerprint([2,base[name],base.ten.catalog.generals,base.ten.catalog.familyAliases]);
      const originals=isTen?[...base.ten.catalog.skins,...base.ten.dynamicCatalog]:base.mobile.entries;
      const verify=async record=>{
        check(record.base===baseId && typeof record.version==='string','cache-incompatible');
        const data=record.data;
        check(await fingerprint(data)===record.hash,'invalid-content');
        const keys=validate(name,data,base.ten);
        check(originals.every(row=>keys.has(row[0])),'missing-baseline');
        if(isTen)validateVoice(data,record.version);
        return keys.size;
      };
      async function prepare(record) {
        const count=await verify(record);
        const change=plan(name,record.data);
        if(isTen)change.patch.voice=await pack(record.data.voice);
        return status=>{
          change.accept();
          notify(name,status,{version:record.version,count,patch:change.patch});
        };
      }
      let initial,prior;
      if(db) {
        try {initial=await transact(db,name);}
        catch(_){notify(name,'cache-read');}
        for(const record of [initial?.current,initial?.previous]) {
          if(!record)continue;
          try {(await prepare(record))('cache');prior=record;break;}
          catch(e){notify(name,'cache-invalid',{reason:e.message});}
        }
      } else notify(name,'no-storage');
      if(!isTen && !mobile){notify(name,'offline');return;}
      await new Promise(r=>setTimeout(r,Math.max(0,started+3000-Date.now())));
      const known=isTen && !prior?.data?.voice?.awake ? undefined : prior?.version;
      let data,version;
      if(isTen) {
        const input=await loadTen(async(file,max)=>{
          const bytes=await get(tenRoot+file,max);
          if(file.startsWith('libs/min/resc'))check(await digest(bytes)===decoderHash,'reader-version-changed');
          return bytes;
        },known);
        if(input.unchanged){notify(name,'current',{version:known});return;}
        data=withVoices(input,projectTen(input,base.ten).data);
        version=input.version;
      } else {
        const result=await loadMobile(async(url,max)=>{
          const bytes=await get(url,max);
          return url.endsWith('.zip')?bytes:text(bytes);
        },base.mobile,prior?.data || base.mobile,known,base.ten,url=>get(url,12*1024*1024,true));
        if(result.unchanged){notify(name,'current',{version:known});return;}
        data=result.data;version=result.version;
      }
      check(Date.now()<deadline,'timeout');
      const current={base:baseId,version,hash:await fingerprint(data),data};
      // Ensure slot projection and voice compression both worked before
      // advancing the durable pointer. A competing tab may still win.
      const publish=await prepare(current);
      check(Date.now()<deadline,'timeout');
      if(db) {
        let accepted;
        try {
          accepted=await transact(db,name,entry=>{
            if(entry?.revision!==initial?.revision)return null;
            check(Date.now()<deadline,'timeout');
            return {revision:crypto.randomUUID(),current,previous:prior};
          });
        } catch(_){notify(name,'no-storage');}
        if(accepted===false) {
          const newer=await transact(db,name);
          (await prepare(newer.current))('cache');
          return;
        }
      }
      publish('updated');
    }
    await Promise.all(fmt.names.map(name=>source(name).catch(e=>notify(name,'fallback',{reason:e.message}))));
    db?.close();
    postMessage({type:'done'});
  }
  self.onmessage=({data})=>{
    if(data.type==='start')run(data).catch(e=>postMessage({type:'failure',reason:e.message}));
    if(data.type==='response'){
      const pending=downloads.get(data.id);
      if(!pending)return;
      downloads.delete(data.id);
      if(data.reason)pending.reject(Error(data.reason));else pending.resolve(data.result);
    }
  };
};
