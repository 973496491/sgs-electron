// P08: locally imported publisher-signed packages. No remote fetch, page-supplied key or unsigned path.
module.exports = function createExternalPlugins({ window, document, coreVersion, host, makeDefinition, log, claims }) {
  const publisherKey = "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA1XjjQJLB68ZHEQDUWZisa/IR0ja09i/GC0PXf+M4299Strfc1N2fv4ALMAfvPtMwTBC0WVA5ClzHVwlujNCN4+Fj+a5yVhxgTwTrYjIHldPhPsp7D+riGQyb5BuBoN17f5UwjeZwuY1VaQ+pevHG5eFkRCzzV8fOraC0DoOI0GAxw35AfTB0oZ6rAmZ6Ca7riPUqnFrAxDAW6tOGZTSgphG39DT18dm7zooHC4AWaAEXtBi1hOdWzExLAQjGwO7njYXpjOkxr3+YWe5wowVA3zSU9+OrMeT3ByY6EXo733P5vpuAfyphmfcSd1kS/rJpTwnfRYg/+mXbX2kttIHR9eclghNodIeDsmnB64kou6uQ8WQMwkMtgPLtyOE8ggnFz5cE0uhwuSKxL3Dk1J3BVh8vjVJtIi/PwkRQml1YwQV0w0CARR1Lbt6zH5ClVmxeEOweJdpiAS6mINt92NeRpcPSalYZD/ZpECdj5Y/I7bBzUKj8U9tb4ujkEXlIEiBdAgMBAAE=";
  const cacheKey = 'xcExternalPlugins.v1';
  const idPattern = /^[a-z][a-z0-9-]{0,47}$/;
  const versionPattern = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
  const maxFile = 512 * 1024, maxCache = 2 * 1024 * 1024;
  const installed = new Map();
  let active = false, epoch = 0, busy = false, view = null, message = '', snapshot = null;
  function requireValid(ok, reason) { if (!ok) throw Error(reason); }
  function compare(a, b) {
    const left = a.split('.').map(Number), right = b.split('.').map(Number);
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
  }
  function parse(text) {
    try { return JSON.parse(text); } catch (_) { throw Error('插件文件格式错误'); }
  }
  function decode(text) {
    try { return Uint8Array.from(window.atob(text), c => c.charCodeAt(0)); }
    catch (_) { throw Error('签名编码错误'); }
  }
  async function verify(text) {
    const crypto = window.crypto?.subtle;
    requireValid(crypto && window.TextEncoder, '当前页面无法验签，请在安全环境中加载');
    const encoder = new window.TextEncoder();
    requireValid(typeof text === 'string' && text.length <= maxFile &&
      encoder.encode(text).length <= maxFile, '插件包超过 512 KiB');
    const bundle = parse(text);
    requireValid(bundle?.format === 1 && typeof bundle.payload === 'string' &&
      typeof bundle.catalog === 'string' && bundle.catalog.length <= 4096, '不支持的插件包格式');
    const algorithm = 'RSASSA-PKCS1-v1_5';
    const key = await crypto.importKey('spki',decode(publisherKey),{name:algorithm, hash:'SHA-256'},false,['verify']);
    const signed = (kind, body, signature) => crypto.verify(algorithm,key,decode(signature),
      encoder.encode('xc-plugin/v1/' + kind + '\n' + body));
    requireValid(await signed('catalog',bundle.catalog,bundle.catalogSignature), '插件目录签名无效');
    const meta = parse(bundle.catalog);
    requireValid(meta && typeof meta.id === 'string' && idPattern.test(meta.id) &&
      typeof meta.version === 'string' && versionPattern.test(meta.version) &&
      typeof meta.minCore === 'string' && versionPattern.test(meta.minCore) &&
      [meta.name,meta.summary,meta.description].every(s => typeof s === 'string' && s.trim() && s.length <= 240) &&
      meta.name.length <= 32, '插件信息无效');
    requireValid(meta.api === 1, '插件接口版本不兼容');
    requireValid(versionPattern.test(coreVersion) && compare(coreVersion,meta.minCore) >= 0,
      '需要小抄 ' + meta.minCore + ' 或更高版本');
    const deps = meta.dependencies;
    requireValid(Array.isArray(deps) && deps.length <= 16 && new Set(deps).size === deps.length &&
      deps.every(id => typeof id === 'string' && idPattern.test(id) && id !== meta.id),'插件依赖无效');
    const bytes = encoder.encode(bundle.payload);
    const digest = Array.from(new Uint8Array(await crypto.digest('SHA-256',bytes)),
      byte => byte.toString(16).padStart(2,'0')).join('');
    requireValid(bytes.length === meta.bytes && digest === meta.sha256, '插件与目录摘要不符');
    requireValid(await signed('package',bundle.payload,bundle.signature), '插件包签名无效');
    const body = parse(bundle.payload);
    requireValid(body?.id === meta.id && body.version === meta.version && typeof body.source === 'string',
      '插件标识或版本不匹配');
    return { text, meta, source:body.source };
  }
  // Dependencies are installed plugin IDs. Do not execute any source while resolving the graph.
  function order(packages, onInvalid) {
    const stack = new Set(), done = new Set(), result = [];
    function visit(id) {
      if (done.has(id)) return;
      requireValid(!stack.has(id), '插件循环依赖：' + id);
      const entry = packages.get(id);
      if (!entry) { requireValid(host.hasBuiltin(id), '缺少依赖：' + id); return; }
      stack.add(id);
      try { entry.meta.dependencies.forEach(visit); }
      finally { stack.delete(id); }
      done.add(id); result.push(entry);
    }
    for (const id of packages.keys()) {
      if (!onInvalid) visit(id);
      else try { visit(id); } catch (error) { onInvalid(error); }
    }
    return result;
  }
  function definition(entry) {
    // Loaded code is trusted publisher code, not sandboxed. CSP refusal leaves the current instance intact.
    let factory;
    try { factory = new Function('"use strict"; return (' + entry.source + '\n);')(); }
    catch (_) { throw Error('无法编译插件，请检查包格式或页面脚本限制'); }
    requireValid(typeof factory === 'function', '插件缺少工厂函数');
    return makeDefinition(entry.meta, factory);
  }
  function render() {
    if (!view) return;
    view.button.disabled = busy;
    view.notice.textContent = message;
    view.notice.hidden = !message;
  }
  function report(reason) {
    message = String(reason?.message || reason).slice(0,160);
    render();
    try { log(message); } catch (_) {}
  }
  function current(token) { return active && epoch === token; }
  async function task(action) {
    if (!active || busy) return;
    const token = epoch;
    busy = true; render();
    try { await action(token); }
    catch (error) { if (current(token)) report(error); }
    finally { if (current(token)) { busy = false; render(); } }
  }
  function commit(id, entry) {
    requireValid(id !== "auto-claims" || !claims?.busy(), "正在领取，请在本轮结束后再更换插件");
    const next = new Map(installed);
    if (entry) next.set(id,entry); else next.delete(id);
    order(next);
    const saved = next.size ? JSON.stringify(Array.from(next.values(), item => item.text)) : null;
    requireValid(next.size <= 32 && (!saved || saved.length <= maxCache), '插件缓存已满');
    const storage = window.localStorage;
    requireValid(storage.getItem(cacheKey) === snapshot, '其他页面已修改插件，请重新加载');
    const spec = entry ? definition(entry) : null;
    host.replace(id, spec, () => {
      try {
        if (saved === null) storage.removeItem(cacheKey);
        else storage.setItem(cacheKey,saved);
      } catch (_) { throw Error('本地保存失败，已保留原插件'); }
    });
    snapshot = saved;
    if (entry) installed.set(id,entry); else installed.delete(id);
  }
  function install(file) {
    return task(async token => {
      requireValid(file && file.size <= maxFile, '插件包超过 512 KiB');
      message = '正在验证签名…'; render();
      const entry = await verify(await file.text());
      if (!current(token)) return;
      const {id,name,version} = entry.meta, old = installed.get(id);
      if (old) {
        const diff = compare(version,old.meta.version);
        requireValid(diff > 0, diff < 0 ? '已有更高版本' : '该版本已安装');
      }
      commit(id,entry);
      report(name+' '+version+' 已加载');
    });
  }
  function remove(id) {
    return task(() => {
      const old = installed.get(id);
      if (!old) return;
      const dependent = Array.from(installed.values()).find(item => item.meta.dependencies.includes(id));
      requireValid(!dependent, '请先移除依赖此插件的 ' + (dependent?.meta.name || ''));
      commit(id,null);
      report(old.meta.name + (host.hasBuiltin(id) ? ' 已恢复内置版' : ' 已移除'));
    });
  }
  async function restore(token) {
    snapshot = window.localStorage.getItem(cacheKey);
    if (snapshot === null) return;
    claims?.restore(true);
    requireValid(snapshot.length <= maxCache, '插件缓存过大，已跳过');
    const records = parse(snapshot);
    requireValid(Array.isArray(records) && records.length <= 32, '插件缓存格式无效');
    const entries = new Map(), conflicts = new Set(), errors = [];
    for (const record of records) {
      let entry;
      try { entry = await verify(record); }
      catch (error) { errors.push(error.message); }
      if (!current(token)) return;
      if (!entry) continue;
      if (entries.has(entry.meta.id)) conflicts.add(entry.meta.id);
      entries.set(entry.meta.id,entry);
    }
    for (const id of conflicts) {
      entries.delete(id);
      errors.push('重复 ID：'+id);
    }
    for (const entry of order(entries, error => errors.push(error.message))) {
      const {id,dependencies} = entry.meta;
      try {
        requireValid(dependencies.every(dep => installed.has(dep) || host.hasBuiltin(dep)), '插件依赖未启动');
        host.replace(id, definition(entry));
        installed.set(id,entry);
      } catch (error) { errors.push(id+'：'+error.message); }
    }
    if (errors.length) report('跳过 '+errors.length+' 个插件，'+errors[0]);
  }
  function start() {
    host.start();
    if (active) return;
    active = true; ++epoch;
    const token = epoch;
    void task(restore).finally(() => { if (current(token)) claims?.restore(false); });
  }
  function detach() {
    if (!view) return;
    view.input.onchange = view.button.onclick = null;
    view.bar.remove(); view = null;
  }
  function mount(list) {
    if (!active || !list?.isConnected) return;
    host.mount(list);
    if (view?.bar.parentNode === list) return;
    detach();
    const bar = document.createElement('div');
    bar.id = 'xcPluginImport';
    bar.innerHTML = '<button type="button">导入插件包</button><input type="file" accept=".json" hidden><div role="status" hidden></div>';
    const input = bar.querySelector('input'), button = bar.querySelector('button');
    view = {bar,button,input,notice:bar.querySelector('div')};
    button.onclick = () => { if (bar.isConnected && !busy) input.click(); };
    input.onchange = event => {
      event.stopImmediatePropagation();
      const file = input.files?.[0]; input.value = '';
      if (file && bar.isConnected && view?.bar === bar) void install(file);
    };
    list.appendChild(bar); render();
  }
  function dispose() {
    active = false; ++epoch; busy = false;
    detach(); host.dispose(); installed.clear(); snapshot = null; message = '';
  }
  return Object.freeze({start,mount,dispose,remove});
};
