// Resolve only validated paths from the mobile manifest or official gallery.
module.exports = function createMobileSkinAssets({window, assets, md5, offline = null}) {
  const root = 'https://mres.sanguosha.cn/update_cloud/public/';
  const jobs = new Map(), cache = new Map();
  let total = 0;
  const cancelled = () => Error('读取已取消');
  function describe(id) {
    const [path,size] = assets[id] || [];
    const sound=!offline && /^gallery-audio\/([a-f0-9]{32})\/([\w-]+\.(wav|mp3|ogg))$/.exec(path);
    if(sound && Number.isSafeInteger(size) && size>0 && size<=4*1048576) {
      return {path,size,hash:sound[1],type:sound[3],galleryUrl:'https://sjwx-oss.sanguosha.cn/skins/skins/'+sound[2]};
    }
    const gallery=!offline && /^gallery\/([a-f0-9]{32})\/([\w-]+\.(png|jpg))$/.exec(path);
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
    return offline ? offline.url(path) : galleryUrl || root+path;
  }
  async function download(info,signal) {
    const {path,size,hash}=info;
    let data;
    if (offline) data = await offline.bytes(path);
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
      job.promise=download(info,controller.signal).finally(()=>{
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
      return {width:im.naturalWidth,height:im.naturalHeight};
    } finally { window.URL.revokeObjectURL(src); }
  }
  function clear() {
    for (const job of jobs.values()) job.controller.abort();
    jobs.clear(); cache.clear(); total=0;
  }
  return {read,url,image,clear};
};
