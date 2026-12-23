// Electron only. Reuse one host session across reloads. A closed picker cannot
// publish an outstanding IPC result into the next lifetime.
module.exports = function createSkinCatalogClient({window, apply, log}) {
  const channel='xc:skin-catalog:v1', delivered=new Set(), receipts=new Map();
  let generation=0, active=false, port;
  function describe(event,ms) {
    const source=({ten:'十周年',mobile:'手杀',manifest:'清单',worker:'后台任务'})[event.name] || '未知';
    const status=({cache:'读取缓存',current:'无变化',updated:'更新就绪',timeout:'超时，保留旧目录',
      fallback:'沿用旧目录','cache-invalid':'缓存损坏','cache-incompatible':'缓存版本不兼容',
      'cache-index-invalid':'缓存索引异常'})[event.status] || '检查失败';
    const info=[source,status];
    if (event.priorVersion) info.push('原版本='+event.priorVersion);
    if (event.version) info.push('版本='+event.version);
    if (event.count) info.push('条目='+(event.before?event.before+'→':'')+event.count);
    if (event.bytes!=null) info.push('读取='+event.bytes+'B');
    if (ms!=null) info.push('本轮='+ms+'ms');
    if (event.audit) info.push('目录核对='+JSON.stringify(event.audit));
    if (event.reason) info.push('原因='+String(event.reason).slice(0,80));
    log(info.join(' '));
  }
  async function start() {
    const remote=window.electron?.remote, ipc=window.electron?.ipcRenderer;
    if (active || delivered.has('done')) return;
    if (!ipc?.invoke || !remote?.require || !remote.app) {
      log('微端目录服务不可用，保留内置目录');
      return;
    }
    active=true;
    const token=++generation;
    try {
      const path=remote.require('path');
      remote.require(path.join(remote.app.getPath('userData'),'modules/runtime/skin-catalog-bootstrap.js')).install();
      port=ipc;
      const blocked = new Set();
      for (const phase of ['cache','done']) {
        const result=await ipc.invoke(channel,phase);
        if (token!==generation || !active) return;
        if (!result) throw Error('目录服务已退出');
        if (delivered.has(phase)) continue;
        const outcomes = new Map();
        for (const [name,patch] of Object.entries(result.changes || {})) {
          const key=phase+'/'+name;
          if (!receipts.has(key)) {
            const next = async () => {
              if (blocked.has(name)) return {ok:false,reason:'缓存未应用，跳过依赖差异'};
              if (token!==generation || !active) return {ok:false,reason:'已取消'};
              const staged = apply({[name]:patch});
              if (staged?.queued) log((name==='ten'?'十周年':'手杀')+' 目录已接收，等待关窗');
              const receipt = staged?.[name];
              return receipt ? await receipt : {ok:true};
            };
            receipts.set(key,next().catch(error=>({ok:false,reason:error.message})));
          }
          outcomes.set(name,receipts.get(key));
        }
        const reports = await Promise.all([...outcomes].map(async ([name,promise])=>[name,await promise]));
        if (token!==generation || !active) return;
        const failed = new Map(reports.filter(([,r])=>!r.ok));
        for (const [name,r] of failed) {
          blocked.add(name);
          receipts.delete(phase+'/'+name);
          describe({name,status:'fallback',reason:'应用失败 '+r.reason},result.ms);
        }
        if (!blocked.size) delivered.add(phase);
        for (const event of result.events) if (!blocked.has(event.name)) describe(event,result.ms);
      }
    } catch (error) {
      if (active && token===generation) log('目录检查失败，保留现有数据 '+error.message);
    }
  }
  function stop() {
    active=false; generation++;
    if (port) port.invoke(channel,'stop').catch(()=>{});
    port=null;
  }
  return {start,stop};
};
