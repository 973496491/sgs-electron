const assert = require('node:assert/strict');
const { harness } = require('./native-skin-tabs.cjs');
const create = require(process.argv[2] || '../src/features/native-skin-tabs.js');
const fixture = require('./fixtures/native-skin-tabs-20261118.json');
// Synthetic IDs and dates, not a claim about the live catalog.
for (const name of Object.keys(fixture.pickers)) {
  const extension = {attach(){},detach(){},bindView(){},label:()=> '裴秀',
    pages:()=>[{label:'裴秀',ids:[606,6030]}],entries:()=>[]};
  const h = harness({skins:{},createTabs: opts => create({...opts,extension})});
  const m = h.manager;
  const rows = [60601,60602,60603,603001].map((skinID,i)=>({skinID,
    generalID:i===3?6030:606,IsSkinShow:false,IsInComposeTime:i===0||i===3,IsInPresaleTime:i===1}));
  m.GetSkinListBySkinID=()=>[];
  m.GetGeneralSkinIncludeHide=new Function('G8t','Zni','return ({'+fixture.manager.GetGeneralSkinIncludeHide+'}).GetGeneralSkinIncludeHide')(
    {I:()=>({GetGeneralSkin:(gid,hidden,collect,presale)=>rows.filter(row=>row.generalID===gid &&
      (row.IsInComposeTime || presale && row.IsInPresaleTime))})},{ChecHasShareSkin:()=>false});
  m.HaveOnlineByGeneralId=function(id){return !!this.GetOnlineSKinList(id)};
  h.tabs.attach();
  assert.equal(m.HaveOnlineByGeneralId(606),true);
  const {view,win}=h.open(606,true,name);
  assert.deepEqual(view.list.map(x=>x.skinID).sort(),[603001,60601,60602]);
  assert.equal(h.tabs.canUseNativeSkin(606,60602)===true,false);
  assert.equal(m.GetOnlineSKinList(606),null);
  assert(!m.GetOnlineSKinList(606,true).some(x=>x.skinID===60602));
  const shared = [];
  m.SendReqShareItem = ids => shared.push(...ids);
  view.isShareSkin = true;
  view.initSkinListData();
  assert.deepEqual(shared.sort(), [603001,60601], 'only original share candidates');
  win.Close();
  h.tabs.detach();
  assert.equal(m.HaveOnlineByGeneralId(606),false);
}
const h0 = harness({skins:{90001:[{generalID:90001,skinID:9000101}]},
  createTabs: opts => create({...opts,extension:{attach(){},detach(){},bindView(){},pages:()=>[],entries:()=>[],label:()=>undefined}})});
h0.tabs.attach();
h0.open(90001);
assert.equal(h0.tabs.status().bar,false,'ordinary single-page picker keeps native layout');
h0.tabs.detach();
