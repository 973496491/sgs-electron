// A page owns its updater. IPC and this class never share a session or a cache.
module.exports = function createBrowserSkinCatalog({window, workerCode, download, getBase, getLive, apply, log}) {
  let current=null, enabled=false, changed=false;
  const labels={ten:'十周年',mobile:'手杀'};
  const statuses={current:'无变化',offline:'保留离线导入',fallback:'沿用旧目录',
    'cache-read':'读取缓存失败','cache-invalid':'忽略不兼容或损坏的缓存','no-storage':'存储不可用，本次仅在页面更新'};
  function closeWorker(job){
    window.clearTimeout(job.timer);
    job.network.abort();
    job.worker?.terminate();
    job.worker=null;
    if(job.url)window.URL.revokeObjectURL(job.url);
    job.url=null;
  }
  function cancel() {
    const job=current;
    if(!job)return;
    current=null;
    job.life.abort();
    closeWorker(job);
  }
  function start(){
    if(!enabled){
      enabled=true;
      window.addEventListener('pagehide',cancel);
      window.addEventListener('pageshow',resume);
    }
    if(current || window.electron || /Electron\//i.test(window.navigator.userAgent) ||
       window.location.origin!=='https://web.sanguosha.com' || !window.location.pathname.startsWith('/220/h5_2/'))return;
    const job=current={life:new window.AbortController(),network:new window.AbortController()};
    const started=Date.now(),chains={},blocked=new Set();
    const active=()=>current===job && !job.life.signal.aborted;
    function finish(reason){
      if(!active() || job.ended)return;
      job.ended=true;
      closeWorker(job);
      if(reason)log('浏览器目录检查中止，保留已有数据 '+String(reason).slice(0,120));
    }
    async function request({id,url,max,head}){
      try {
        if(!download)throw Error('手杀未授权');
        const result=await download(url,max,head,job.network.signal);
        if(active() && job.worker) job.worker.postMessage({type:'response',id,result},head?[]:[result]);
      }catch(e){
        if(active())job.worker?.postMessage({type:'response',id,reason:e.message});
      }
    }
    async function receive({name,status,patch,version,count,reason}){
      if(!active() || blocked.has(name))return;
      const prefix=labels[name]+' ';
      if(patch){
        const staged=apply({[name]:patch},job.life.signal);
        if(staged.queued)log(prefix+'目录已接收，等待关窗');
        const result=await staged[name];
        if(!result?.ok)throw Error(result?.reason || '没有应用结果');
        changed=true;
        if(active())log(prefix+(status==='cache'?'缓存已应用':'更新已应用')+' 版本='+version+' 条目='+count);
      }else log(prefix+(statuses[status]||status)+(version?' 版本='+version:'')+
        (reason?' 原因='+String(reason).slice(0,90):''));
    }
    try {
      job.url=window.URL.createObjectURL(new window.Blob(['('+workerCode.toString()+')()'],{type:'text/javascript'}));
      const worker=job.worker=new window.Worker(job.url);
      job.timer=window.setTimeout(()=>finish('timeout'),60000);
      worker.onerror=e=>{e.preventDefault();finish(e.message || 'Worker 不可用')};
      worker.onmessageerror=()=>finish('Worker 数据异常');
      worker.onmessage=({data})=>{
        if(!active() || job.ended)return;
        if(data.type==='done' || data.type==='failure')return finish(data.reason);
        if(data.type==='request')return void request(data);
        if(data.type!=='status' || !labels[data.name])return;
        const name=data.name;
        chains[name]=(chains[name] || Promise.resolve()).then(()=>receive(data)).catch(e=>{
          blocked.add(name);
          if(active())log(labels[name]+' 应用失败，保留旧目录 '+e.message);
        });
      };
      worker.postMessage({type:'start',base:getBase(),live:changed?getLive():null,mobile:!!download,started});
      log('浏览器目录检查启动'+(download?'（十周年、手杀）':'（十周年，手杀保留离线导入）'));
    }catch(e){finish(e.message);}
  }
  function resume(e){if(enabled && e.persisted)start();}
  function stop(){
    enabled=false;
    window.removeEventListener('pagehide',cancel);
    window.removeEventListener('pageshow',resume);
    cancel();
  }
  return {start,stop};
};
