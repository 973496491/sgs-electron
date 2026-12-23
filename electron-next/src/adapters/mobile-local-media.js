// Keep existing imports across append-only catalog revisions. A gallery file
// uses its manifest digest as key, never a potentially reused display name.
module.exports = function createMobileLocalMedia({window,catalog,md5,log}) {
  const media=new Map(), urls=new Map(), allowed=new Map(), waiting=new Map();
  const name=path=>{
    const gallery=/^gallery(?:-audio)?\/([a-f0-9]{32})\/[\w-]+\.(png|jpg|mp3|wav|ogg)$/.exec(path);
    return gallery ? gallery[1]+'.'+gallery[2] : path.split('/').pop();
  };
  let indexed=0;
  function sync() {
    while(indexed<catalog.assets.length) {
      const [path,size]=catalog.assets[indexed++];
      const key=name(path);
      allowed.set(key,size);
      const cached=waiting.get(key);
      if(cached && cached.size===size) {
        media.set(key,cached);
        waiting.delete(key);
      }
    }
  }
  sync();
  let generation=0, pending, chooser;
  function store(mode,action) {
    return new Promise((resolve,reject)=>{
      const request=window.indexedDB.open('xcMobileMedia.v1',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('assets');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        try {
          const tx=db.transaction('assets',mode);
          const result=action(tx.objectStore('assets'));
          tx.oncomplete=()=>{ db.close(); resolve(result?.result); };
          tx.onabort=()=>{ db.close(); reject(tx.error); };
        }catch(error){ db.close(); reject(error); }
      };
    });
  }
  function attach() {
    if (pending) return pending;
    const token=generation;
    return pending=store('readonly',s=>s.getAll()).then(records=>{
      if (token!==generation) return;
      // The previous online catalog may have contained files that the
      // embedded table will not know until the worker has restored its cache.
      for (const {file,blob} of records) {
        if (allowed.get(file)===blob.size) media.set(file,blob);
        else if(!allowed.has(file))waiting.set(file,blob);
      }
    }).catch(()=>log('本地素材缓存暂不可用'));
  }
  async function importFiles(files) {
    const token=generation;
    await attach();
    sync();
    const verified=new Map();
    for(const file of files) {
      if (token!==generation) return 0;
      if (file.size>64*1048576 || allowed.get(file.name)!==file.size || verified.has(file.name)) continue;
      if (md5(new Uint8Array(await file.arrayBuffer()))!==file.name.split('.')[0]) continue;
      const type={jpg:'image/jpeg',png:'image/png',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',zip:'application/zip'}[file.name.split('.').pop()];
      verified.set(file.name,file.slice(0,file.size,type));
    }
    if (token!==generation || !verified.size) return 0;
    await store('readwrite',s=>{ for(const [file,blob] of verified) s.put({file,blob},file); })
      .catch(()=>log('浏览器存储不足，导入仅在本次启用期间有效'));
    if(token!==generation) return 0;
    for(const [file,blob] of verified) media.set(file,blob);
    return verified.size;
  }
  function url(path) {
    const file=name(path);
    if(!media.has(file)) throw Error('尚未导入 '+file);
    if(!urls.has(file)) urls.set(file,window.URL.createObjectURL(media.get(file)));
    return urls.get(file)+'#'+file;
  }
  function bytes(path) {
    const blob=media.get(name(path));
    if(!blob) throw Error('缺少本地素材');
    return blob.arrayBuffer();
  }
  function has(index) { return media.has(name(catalog.assets[index][0])); }
  function choose(done) {
    const input=chooser=window.document.createElement('input');
    input.type='file'; input.multiple=true; input.webkitdirectory=true;
    input.onchange=async()=>{
      const count=await importFiles(input.files).catch(()=>0);
      if(chooser!==input) return;
      chooser=null;
      const message=count?'已导入 '+count+' 个手杀文件':'未找到匹配素材，请选择手杀素材目录';
      log(message);
      window.XC?.addTooltip?.(message,'acTooltip',3500);
      done();
    };
    input.click();
  }
  function clear() {
    generation++; pending=null; chooser=null;
    for(const src of urls.values()) window.URL.revokeObjectURL(src);
    urls.clear(); media.clear(); waiting.clear();
  }
  return {attach,importFiles,choose,has,url,bytes,sync,clear};
};
