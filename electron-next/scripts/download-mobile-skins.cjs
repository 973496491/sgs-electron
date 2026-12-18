// Download selected skin families for the browser's 手杀 import. No account data required.
const path=require('node:path'), fs=require('node:fs/promises');
const catalog=require('../src/features/mobile-skin-catalog')();
const player=require('../src/features/mobile-player')();
function collect(entries, selectors) {
  const groups=new Set();
  for (const query of selectors) {
    const rows=entries.filter(r=>r[0]===query || r[2].some(([,label])=>label===query));
    if (!rows.length) throw Error('没有对应候选 '+query);
    for(const row of rows) groups.add(row[9]);
  }
  const files=new Map();
  const list=entries.filter(r=>groups.has(r[9]));
  for(const r of list) {
    for(const i of [r[3],r[4],r[5],...r[8].flatMap(v=>v[3])]) {
      if (i>=0) files.set(path.basename(catalog.assets[i][0]),i);
    }
  }
  return {list,files};
}
const [directory,...selectors]=process.argv.slice(2);
async function main() {
  if (!directory || !selectors.length) throw Error('node scripts/download-mobile-skins.cjs <新目录> <cloud-505 或完整武将名> ...');
  const assets=require('../src/adapters/mobile-skin-assets')({window:globalThis,assets:catalog.assets,md5:player.mobileMd5});
  const {files,list}=collect(catalog.entries, selectors);
  await fs.mkdir(directory);
  const queue=[...files];
  let count=0;
  async function next() {
    while(queue.length) {
      const [file,id]=queue.shift();
      try {
        const bytes=await assets.read(id);
        await fs.writeFile(path.join(directory,file),new Uint8Array(bytes),{flag:'wx'});
        count++;
      } catch(e) { process.exitCode=1; process.stderr.write(file+' '+e.message+'\n'); }
    }
  }
  await Promise.all([next(),next(),next()]);
  process.stdout.write(list.length+' 个形态，已校验 '+count+'/'+files.size+' 个文件\n');
}
if (require.main===module) main().catch(e=>{process.stderr.write(e.message+'\n');process.exitCode=1;});
module.exports={collect};
