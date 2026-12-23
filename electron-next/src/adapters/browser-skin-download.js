// GM stays in this closure. Only the OL frame can make fixed, anonymous
// resource requests. Neither the page nor the worker receives the GM function.
module.exports = function createBrowserSkinDownload({window, gm}) {
  if (typeof gm !== 'function' || window.electron || /Electron\//i.test(window.navigator.userAgent)) return null;
  const allowedPage=()=>window.location.origin==='https://web.sanguosha.com' &&
    window.location.pathname.startsWith('/220/h5_2/');
  if (!allowedPage()) return null;
  const MB=1048576;
  function limit(url,head) {
    if (typeof url!=='string' || url.length>320 || /[\r\n]/.test(url)) return 0;
    if (!head && url==='https://waym.sanguosha.cn/update/cloud.php') return 16384;
    if (!head && /^https:\/\/mres\.sanguosha\.cn\/update_cloud\/public\/cloud_\d{6,12}\.zip$/.test(url))return 12*MB;
    const asset=!head && /^https:\/\/mres\.sanguosha\.cn\/update_cloud\/public\/(?:ui|audio)(?:\/\w+)+\/[a-f0-9]{32}\.(png|jpg|zip|mp3)$/.exec(url);
    if (asset) return {png:12,jpg:12,zip:64,mp3:4}[asset[1]]*MB;
    if (/^https:\/\/sjwx-oss\.sanguosha\.cn\/skins\/image\/[\w-]+\.(jpg|png)$/.test(url))return 12*MB;
    if (/^https:\/\/sjwx-oss\.sanguosha\.cn\/skins\/skins\/[\w-]+\.(mp3|wav|ogg)$/.test(url))return 4*MB;
    return 0;
  }
  const queue=[];
  let active=0;
  function pump() {
    while (active<2 && queue.length) {
      const job=queue.shift();
      job.signal.removeEventListener('abort',job.cancel);
      if(job.signal.aborted){job.reject(Error('已取消'));continue;}
      active++;
      request(job).then(job.resolve,job.reject).finally(()=>{active--;pump()});
    }
  }
  function request({url,head,max,timeout,signal}) {
    return new Promise((resolve,reject)=>{
      let task,done=false;
      function finish(error,value){
        if(done)return;
        done=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);
        if(error){reject(Error(error));try{task?.abort()}catch(_){}}
        else resolve(value);
      }
      const cancel=()=>finish('已取消');
      const timer=setTimeout(()=>finish('timeout'),timeout);
      signal.addEventListener('abort',cancel,{once:true});
      if(signal.aborted || !allowedPage())return cancel();
      try {
        task=gm({method:head?'HEAD':'GET',url,anonymous:true,redirect:'error',
          responseType:'arraybuffer',timeout,
          onprogress:e=>{if(e.loaded>max || e.total>max)finish('size-limit')},
          onerror:()=>finish('手杀资源无法读取或未授权'),onabort:cancel,ontimeout:()=>finish('timeout'),
          onload:r=>{
            if(r.status!==200 || r.finalUrl && r.finalUrl!==url)return finish('http-'+r.status);
            if(head){
              const size=Number(/^content-length:\s*(\d+)/im.exec(r.responseHeaders)?.[1]);
              const digest=/^etag:\s*"?([a-f0-9]{32})"?\s*$/im.exec(r.responseHeaders)?.[1]?.toLowerCase();
              if(!digest || !Number.isSafeInteger(size) || size<=0 || size>max)return finish('gallery-headers');
              return finish(null,{size,digest});
            }
            if(!r.response?.byteLength || r.response.byteLength>max)return finish('size-limit');
            finish(null,r.response);
          }
        });
      }catch(_){finish('手杀下载权限不可用');}
    });
  }
  return (url,max,head,signal,timeout=15000)=>{
    const cap=limit(url,head);
    if(!allowedPage() || !cap || !Number.isSafeInteger(max) || max<=0 || signal.aborted)
      return Promise.reject(Error('source-rejected'));
    return new Promise((resolve,reject)=>{
      const job={url,max:Math.min(cap,max),head,signal,timeout,resolve,reject};
      job.cancel=()=>{
        const at=queue.indexOf(job);
        if(at>=0) queue.splice(at,1);
        reject(Error('已取消'));
      };
      signal.addEventListener('abort',job.cancel,{once:true});
      queue.push(job);
      pump();
    });
  };
};
