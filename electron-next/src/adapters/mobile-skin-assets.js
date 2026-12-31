// Resolve only validated paths from the mobile manifest or official gallery.
module.exports = function createMobileSkinAssets({window, assets, md5, offline = null, download: remote = null}) {
  const root = 'https://mres.sanguosha.cn/update_cloud/public/';
  const jobs = new Map(), cache = new Map(), prepared = new Map();
  const bridge = !offline && window.electron;
  const native = !!(bridge?.ipcRenderer?.invoke && bridge.remote?.require && bridge.remote.app);
  const online = native || !!(offline && remote);
  let installed=false, serial=0;
  async function nativeBytes(path,size,signal) {
    if (!installed) {
      const host=bridge.remote, paths=host.require('path');
      host.require(paths.join(host.app.getPath('userData'),'modules/runtime/mobile-media.js')).install();
      installed=true;
    }
    if(signal.aborted) throw cancelled();
    const channel='xc:mobile-media:v1', id=++serial;
    const abort=()=>bridge.ipcRenderer.invoke(channel,id,null).catch(()=>{});
    signal.addEventListener('abort',abort,{once:true});
    try {
      const bytes=await bridge.ipcRenderer.invoke(channel,id,path,size);
      return new Uint8Array(bytes).buffer;
    } finally { signal.removeEventListener('abort',abort); }
  }
  let total = 0;
  const cancelled = () => Error('读取已取消');
  function describe(id) {
    const [path,size] = assets[id] || [];
    const sound=/^gallery-audio\/([a-f0-9]{32})\/([\w-]+\.(wav|mp3|ogg))$/.exec(path);
    if(sound && Number.isSafeInteger(size) && size>0 && size<=4*1048576) {
      return {path,size,hash:sound[1],type:sound[3],galleryUrl:'https://sjwx-oss.sanguosha.cn/skins/skins/'+sound[2]};
    }
    const gallery=/^gallery\/([a-f0-9]{32})\/([\w-]+\.(png|jpg))$/.exec(path);
    if (gallery && Number.isSafeInteger(size) && size>0 && size<=12*1048576) {
      return {path,size,hash:gallery[1],type:gallery[3],galleryUrl:'https://sjwx-oss.sanguosha.cn/skins/image/'+gallery[2]};
    }
    const match = /^(?:ui|audio)(?:\/\w+)+\/([a-f0-9]{32})\.(png|jpg|mp3|zip)$/.exec(path);
    if (!match || !Number.isSafeInteger(size) || size <= 0 ||
        size > ({png:12,jpg:12,mp3:4,zip:64})[match[2]] * 1048576) throw Error('无效的手杀资源');
    return {path,size,hash:match[1],type:match[2]};
  }
  function url(id) {
    const {path,galleryUrl}=describe(id);
    if(online && !offline?.has(id))return prepared.get(path) || '';
    return offline ? offline.url(path) : galleryUrl || root+path;
  }
  function ready(id) {
    return (!offline && !native) || offline?.has(id) || prepared.has(assets[id]?.[0]);
  }
  async function download(id,info,signal) {
    const {path,size,hash}=info;
    let data;
    if (native) data = await nativeBytes(path,size,signal);
    else if (online && !offline.has(id))
      data = await remote(info.galleryUrl || root+path,size,false,signal,info.type==='zip'?45000:15000);
    else if (offline) data = await offline.bytes(path);
    else {
      const response=await window.fetch(info.galleryUrl || root+path,{signal,credentials:'omit',redirect:'error'});
      const length=response.headers.get('content-length');
      if (!response.ok || (length!=null && Number(length)!==size)) {
        await response.body?.cancel();
        throw Error('资源响应异常 '+response.status);
      }
      const reader=response.body?.getReader();
      if (!reader) throw Error('缺少流式读取能力');
      const bytes=new Uint8Array(size);
      let offset=0;
      for (;;) {
        const {done,value}=await reader.read();
        if (done) break;
        if (offset+value.length>size) { await reader.cancel(); throw Error('资源超过清单长度'); }
        bytes.set(value,offset); offset+=value.length;
      }
      if (offset!==size) throw Error('资源长度不符');
      data=bytes.buffer;
    }
    if (signal.aborted) throw cancelled();
    if (data.byteLength!==size || md5(new Uint8Array(data))!==hash) throw Error('手杀资源摘要不符');
    if (size<=12*1048576) {
      while (total+size>24*1048576 || cache.size>=40) {
        const first=cache.keys().next().value;
        total-=cache.get(first).byteLength; cache.delete(first);
      }
      cache.set(path,data); total+=size;
    }
    return data;
  }
  async function read(id,signal) {
    if (signal?.aborted) throw cancelled();
    const info=describe(id), key=info.path;
    if (cache.has(key)) return cache.get(key).slice(0);
    let job=jobs.get(key);
    if (!job || job.controller.signal.aborted) {
      const controller=new window.AbortController();
      job={controller,users:0};
      jobs.set(key,job);
      const timer=window.setTimeout(()=>controller.abort(),info.type==='zip'?45000:15000);
      job.promise=download(id,info,controller.signal).finally(()=>{
        window.clearTimeout(timer);
        if (jobs.get(key)===job) jobs.delete(key);
      });
    }
    job.users++;
    return new Promise((resolve,reject)=>{
      let done=false;
      const abort=()=>finish(reject,cancelled());
      function finish(callback,value) {
        if (done) return;
        done=true;
        signal?.removeEventListener('abort',abort);
        if (--job.users===0 && jobs.get(key)===job) job.controller.abort();
        callback(value);
      }
      signal?.addEventListener('abort',abort,{once:true});
      job.promise.then(data=>{ if(!done) finish(resolve,data.slice(0)); },err=>finish(reject,err));
    });
  }
  function remember(id,blob,signal) {
    const {path,type}=describe(id);
    if (!online || signal.aborted || type==='zip' || ready(id))return;
    prepared.set(path,window.URL.createObjectURL(blob)+'#'+path.split('/').pop());
  }
  async function audio(id,signal) {
    const bytes=await read(id,signal);
    if(online) {
      const type={mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav'}[describe(id).type];
      if(!type || signal.aborted)throw cancelled();
      remember(id,new window.Blob([bytes],{type}),signal);
    }
    return bytes;
  }
  async function image(id,signal) {
    const data=await read(id,signal);
    const blob=new window.Blob([data],{type:describe(id).type==='png'?'image/png':'image/jpeg'});
    const src=window.URL.createObjectURL(blob);
    try {
      const im=new window.Image();
      im.src=src;
      await im.decode();
      if (signal.aborted) throw cancelled();
      if (!im.naturalWidth || !im.naturalHeight || Math.max(im.naturalWidth,im.naturalHeight)>8192)
        throw Error('立绘尺寸无效');
      remember(id,blob,signal);
      return {width:im.naturalWidth,height:im.naturalHeight};
    } finally { window.URL.revokeObjectURL(src); }
  }
  function clear() {
    for (const job of jobs.values()) job.controller.abort();
    for (const src of prepared.values()) window.URL.revokeObjectURL(src.split('#')[0]);
    prepared.clear();
    jobs.clear(); cache.clear(); total=0;
  }
  return {read,url,image,audio,ready,online,clear};
};
