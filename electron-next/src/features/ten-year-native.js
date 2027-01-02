// Shared external entries in native OL picker pages. Source IDs never become protocol skin IDs.
module.exports = function createTenYearNative({ window, storage, catalog, getContext, getAvatars,
  getSkin = () => null, onPortraitChange = () => {},
  includeEmbeddedForms = false, installVoiceCatalog, beforeLocalRefresh = () => {}, loadImage, mobile = null, dynamicCatalog = [], dynamic = null, canSendNative = () => false, notify = () => {}, log = () => {} }) {
  const STORAGE = 'xcTenYearMergedSkins.v1', BASE = 'https://web.sanguosha.com/10/pc/res/assets/runtime/general/';
  const SCALE_STORAGE = 'xcTenYearDisplayScale.v1';
  const percent = value => typeof value === 'number' && Number.isFinite(value) ?
    Math.max(50, Math.min(200, Math.round(value / 5) * 5)) : 100;
  const offset = value => typeof value === 'number' && Number.isFinite(value) ? Math.max(-200, Math.min(200, Math.round(value))) : 0;
  const DISPLAY_STORAGE = 'xcTenYearDisplayBySkin.v1';
  const MOTION_STORAGE = 'xcTenYearMotionMode.v1';
  const ENTRANCE_STORAGE = 'xcTenYearEntrance.v1';
  const defaults = { static: 100, dynamic: 100, staticX: 0, staticY: 0, dynamicX: 0, dynamicY: 0, staticRotation: 0, dynamicRotation: 0 };
  let settings = null, hover = null;
  function readTable(key) {
    const value = JSON.parse(storage.getItem(key) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  function normalize(values, fallback) {
    const result = { ...fallback };
    for (const key of Object.keys(defaults)) {
      if (Number.isFinite(values?.[key]))
        result[key] = key === 'static' || key === 'dynamic' ? percent(values[key]) :
          key.endsWith('Rotation') ? Math.max(-180, Math.min(180, Math.round(values[key]))) : offset(values[key]);
    }
    return result;
  }
  let inherited = defaults, displays = {}, motionModes = {}, entranceModes = {};
  try { inherited = normalize(readTable(SCALE_STORAGE), defaults); } catch (_) {}
  try { displays = readTable(DISPLAY_STORAGE); } catch (_) {}
  try { motionModes = readTable(MOTION_STORAGE); } catch (_) {}
  try { entranceModes = readTable(ENTRANCE_STORAGE); } catch (_) {}
  // Placement is shared by skin ID. Playback is a per-account choice on the full source key.
  const motionKey = (owner, row) => JSON.stringify([owner, row[0]]);
  function tenYearMoving(row, owner = account()) {
    return !!row[9] && motionModes[motionKey(owner, row)] !== false;
  }
  function moving(target) {
    return target.row[10] ? mobile.profile(target).mode !== 'off' : tenYearMoving(target.row, target.owner);
  }
  function canSwitchMotion(row) {
    return row[10] ? mobile.hasMotion(row) : !!row[9] && !!dynamic?.show;
  }
  function saveMotion(target, enabled) {
    if (target.row[10]) return mobile.setMotion(target, enabled);
    const next = readTable(MOTION_STORAGE);
    const key = motionKey(target.owner, target.row);
    if (enabled) delete next[key];
    else next[key] = false;
    storage.setItem(MOTION_STORAGE, JSON.stringify(next));
    motionModes = next;
  }
  function introMode(target) {
    const mode = target.row[10] ? mobile.profile(target).mode :
      entranceModes[motionKey(target.owner,target.row)];
    return mode === 'idle' ? 'idle' : 'enter';
  }
  function saveTenYearIntro(target, mode) {
    const next = readTable(ENTRANCE_STORAGE), key = motionKey(target.owner,target.row);
    if (mode === 'idle') next[key] = 'idle';
    else delete next[key];
    storage.setItem(ENTRANCE_STORAGE, JSON.stringify(next));
    entranceModes = next;
  }
  function displayFor(target) {
    return normalize(target && displays[target.id], target?.ol ? defaults : inherited);
  }
  const generals = new Map(catalog.generals.map(row => [row[0], { family: row[1], label: row[2] }]));
  const officialRows = new Map([...catalog.skins, ...dynamicCatalog].map(row => [String(row[0]), row]));
  // Offline projection of SkinColorful / ClientAwakeSkin and their parents (2026-12-21).
  // Live snapshots replace it as a unit, including removals. Never feed these keys to the patch diff.
  const embeddedForms = includeEmbeddedForms ? [[null,[620702,"620702","百战金甲",6,"凡果_Make",1,"","",[["赵云","神赵云"]]]],[null,[650002,"650002","龙战玄黄",6,"六道目",1,"","",[["关索","关索"]]]],[null,[650101,"650101","月痕芳影",6,"疾速K",1,"8c126bc0","f45893fa",[["赵襄","赵襄"]]]],[null,[651503,"651503","凤舞龙翔",6,"木美人",1,"","",[["鲍三娘","鲍三娘"]]]],[null,[651602,"651602","怒燎横空",6,"凡果_Make",1,"6aa903a4","908ffe79",[["徐荣","徐荣"]]]],[null,[651802,"651802","长夜临曦",6,"木美人",1,"","",[["曹婴","曹婴"]]]],[null,[652001,"652001","虎啸龙渊",6,"凡果_Make",1,"41d6cf66","492a9344",[["曹纯","曹纯"]]]],[null,[670402,"670402","九州春回",6,"匠人绘_蛋蛋",1,"4fb3d6f6","5c3e08d",[["张琪瑛","张琪瑛"]]]],[null,[1163001,"1163001","经典形象",1,"鬼画府",1,"80245979","e41932a5",[["周瑜","谋周瑜"]]]],[null,[1163101,"1163101","经典形象",1,"鬼画府",1,"b1def54","f232f101",[["鲁肃","谋鲁肃"]]]],[null,[1163201,"1163201","经典形象",1,"鬼画府",1,"","",[["司马懿","谋司马懿"]]]],[null,[1163401,"1163401","经典形象",1,"鬼画府",1,"bcf0584a","e45dcd7a",[["贾诩","谋贾诩"]]]],[null,[1163501,"1163501","经典形象",1,"鬼画府",1,"","",[["郭嘉","谋郭嘉"]]]],[null,[1163601,"1163601","经典形象",1,"鬼画府",1,"7a81022b","a85f263f",[["荀彧","谋荀彧"]]]],[null,[1163701,"1163701","经典形象",1,"鬼画府",1,"96a7e5e6","204fddbd",[["姜维","谋姜维"]]]],[null,[1163801,"1163801","经典形象",1,"白",1,"23fba57b","81982227",[["陆逊","谋陆逊"]]]],[null,[1163901,"1163901","经典形象",1,"",1,"ae7cae86","a75ecd08",[["庞统","谋庞统"]]]],[null,[1223601,"1223601","经典形象",1,"黯荧岛",1,"143ef6d1","4939bb9d",[["孙尚香","威孙尚香"]]]],[null,[1223701,"1223701","经典形象",1,"",1,"138f9ed5","c0e5c550",[["关银屏","威关银屏"]]]],[null,[1223801,"1223801","经典形象",1,"",1,"774a93fa","ba478a02",[["张星彩","威张星彩"]]]],[null,[1252101,"1252101","经典形象",1,"",1,"7045a451","4070c7a0",[["诸葛亮","谋诸葛亮"]]]],[null,[5163001,"5163001","江山如画",6,"小新",1,"f57f0df3","5566e747",[["周瑜","谋周瑜"]]]],[null,[6101702,"6101702","青鸾霓凰",6,"黯荧岛_三个小火枪",1,"","",[["张嫙","张嫙"]]]],[null,[6114101,"6114101","焚焰天征",6,"黯荧岛_小黑",1,"","",[["刘晔","刘晔"]]]],[null,[6163101,"6163101","铁马金戈",6,"黯荧岛-小董",1,"","8448b206",[["鲁肃","谋鲁肃"]]]],[null,[6163201,"6163201","隐龙如晦",6,"徐子晖",1,"","",[["司马懿","谋司马懿"]]]],[null,[6163401,"6163401","权倾龙廷",6,"徐子晖",1,"","",[["贾诩","谋贾诩"]]]],[null,[6163501,"6163501","陌雪初晴",6,"黯荧岛_小黑",1,"","",[["郭嘉","谋郭嘉"]]]],[null,[6163801,"6163801","竭雨焚天",6,"六爻",1,"","",[["陆逊","谋陆逊"]]]],[null,[6256101,"6256101","镇狱冥王",6,"Make",1,"cfd2a609","35f0b72c",[["赵云","冥赵云"]]]],[null,["dynamic:820702","620702","动态·百战金甲",6,"凡果_Make",1,"","",[["赵云","神赵云"]],{"id":820702,"resource":"820702","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":620702,"mode":"seat","enter":{"file":"chuchang.sk","version":"","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.8,0.9]}}]],[null,["dynamic:850002","650002","动态·龙战玄黄",6,"六道目",1,"","",[["关索","关索"]],{"id":850002,"resource":"850002","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":650002,"mode":"seat","enter":{"file":"chuchang.sk","version":"","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:850101","650101","动态·月痕芳影",6,"疾速K",1,"8c126bc0","f45893fa",[["赵襄","赵襄"]],{"id":850101,"resource":"850101","layers":[{"file":"daiji2.sk","version":"f9ba8d0a","animationIndex":0}],"staticId":650101,"mode":"seat","enter":{"file":"chuchang.sk","version":"829d80f1","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:851503","651503","动态·凤舞龙翔",6,"木美人",1,"","",[["鲍三娘","鲍三娘"]],{"id":851503,"resource":"851503","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":651503,"mode":"seat","enter":{"file":"chuchang.sk","version":"","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:851602","651602","动态·怒燎横空",6,"凡果_Make",1,"6aa903a4","908ffe79",[["徐荣","徐荣"]],{"id":851602,"resource":"851602","layers":[{"file":"daiji2.sk","version":"11130317","animationIndex":0}],"staticId":651602,"mode":"seat","enter":{"file":"chuchang.sk","version":"ac6293f8","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:851802","651802","动态·长夜临曦",6,"木美人",1,"","",[["曹婴","曹婴"]],{"id":851802,"resource":"851802","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":651802,"mode":"seat","enter":{"file":"chuchang.sk","version":"","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:852001","652001","动态·虎啸龙渊",6,"凡果_Make",1,"41d6cf66","492a9344",[["曹纯","曹纯"]],{"id":852001,"resource":"852001","layers":[{"file":"daiji2.sk","version":"8156ced6","animationIndex":0}],"staticId":652001,"mode":"seat","enter":{"file":"chuchang.sk","version":"ecbd29f8","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:870402","670402","动态·九州春回",6,"匠人绘_蛋蛋",1,"4fb3d6f6","5c3e08d",[["张琪瑛","张琪瑛"]],{"id":870402,"resource":"870402","layers":[{"file":"daiji2.sk","version":"173f10dd","animationIndex":0}],"staticId":670402,"mode":"seat","enter":{"file":"chuchang.sk","version":"197de946","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:8101702","6101702","动态·青鸾霓凰",6,"黯荧岛_三个小火枪",1,"","",[["张嫙","张嫙"]],{"id":8101702,"resource":"8101702","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6101702,"mode":"seat","enter":{"file":"chuchang.sk","version":"","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:8114101","6114101","动态·焚焰天征",6,"黯荧岛_小黑",1,"","",[["刘晔","刘晔"]],{"id":8114101,"resource":"8114101","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6114101,"mode":"seat","enter":{"file":"chuchang.sk","version":"","placement":"near","x":[120,-120],"y":[100,-100],"scale":[0.7,0.9]}}]],[null,["dynamic:8163001","5163001","动态·江山如画",6,"小新",1,"f57f0df3","5566e747",[["周瑜","谋周瑜"]],{"id":8163001,"resource":"8163001","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":5163001,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[null,["dynamic:8163101","6163101","动态·铁马金戈",6,"黯荧岛-小董",1,"","8448b206",[["鲁肃","谋鲁肃"]],{"id":8163101,"resource":"8163101","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6163101,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[null,["dynamic:8163201","6163201","动态·隐龙如晦",6,"徐子晖",1,"","",[["司马懿","谋司马懿"]],{"id":8163201,"resource":"8163201","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6163201,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[null,["dynamic:8163401","6163401","动态·权倾龙廷",6,"徐子晖",1,"","",[["贾诩","谋贾诩"]],{"id":8163401,"resource":"8163401","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6163401,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[null,["dynamic:8163501","6163501","动态·陌雪初晴",6,"黯荧岛_小黑",1,"","",[["郭嘉","谋郭嘉"]],{"id":8163501,"resource":"8163501","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6163501,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[null,["dynamic:8163801","6163801","动态·竭雨焚天",6,"六爻",1,"","",[["陆逊","谋陆逊"]],{"id":8163801,"resource":"8163801","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}],"staticId":6163801,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[null,["dynamic:8256101","6256101","动态·镇狱冥王",6,"Make",1,"cfd2a609","35f0b72c",[["赵云","冥赵云"]],{"id":8256101,"resource":"8256101","layers":[{"file":"daiji2.sk","version":"df1c6ba4","animationIndex":0}],"staticId":6256101,"mode":"seat","enter":{"file":"daiji6.sk","version":"","placement":"frame"}}]],[6256101,[6256102,"6256102","镇狱冥王·雷",6,"Make",1,"361ad1e9","c2ae401a",[["赵云","冥赵云"]]]],[6256101,[6256103,"6256103","镇狱冥王·火",6,"Make",1,"d8bc37ae","bb6b210e",[["赵云","冥赵云"]]]],[6256101,[6256104,"6256104","镇狱冥王·冰",6,"Make",1,"bdf6867b","57879cd4",[["赵云","冥赵云"]]]],[652001,[652002,"652002","虎啸龙渊·觉醒",6,"凡果_Make",1,"a5d11339","3c62b3ae",[["曹纯","曹纯"]]]],[670402,[670403,"670403","九州春回·觉醒",6,"匠人绘_蛋蛋",1,"ef652785","1354599e",[["张琪瑛","张琪瑛"]]]],[651602,[651603,"651603","怒燎横空·觉醒",6,"凡果_Make",1,"6dc21f15","b52de4a8",[["徐荣","徐荣"]]]],[650101,[650102,"650102","月痕芳影·觉醒",6,"疾速K",1,"eeff88bd","37aa48c4",[["赵襄","赵襄"]]]],[651802,[651803,"651803","长夜临曦·觉醒",6,"木美人",1,"","",[["曹婴","曹婴"]]]],[651503,[651504,"651504","凤舞龙翔·觉醒",6,"木美人",1,"","",[["鲍三娘","鲍三娘"]]]],[650002,[650003,"650003","龙战玄黄·觉醒",6,"六道目",1,"","",[["关索","关索"]]]],[6114101,[6114102,"6114102","焚焰天征·觉醒",6,"黯荧岛_小黑",1,"","",[["刘晔","刘晔"]]]],[6101702,[6101703,"6101703","青鸾霓凰·觉醒",6,"黯荧岛_三个小火枪",1,"","825e34f9",[["张嫙","张嫙"]]]],[620702,[620703,"620703","百战金甲·觉醒",6,"凡果_Make",1,"","",[["赵云","神赵云"]]]],[6163201,[6163202,"6163202","隐龙如晦·觉醒",6,"徐子晖",1,"","",[["司马懿","谋司马懿"]]]],[5163001,[5163002,"5163002","江山如画·觉醒",6,"小新",1,"","",[["周瑜","谋周瑜"]]]],[6163501,[6163502,"6163502","陌雪初晴·觉醒",6,"黯荧岛_小黑",1,"","c1152b86",[["郭嘉","谋郭嘉"]]]],[6163101,[6163102,"6163102","铁马金戈·觉醒",6,"黯荧岛-小董",1,"","78b82f5f",[["鲁肃","谋鲁肃"]]]],[6163401,[6163402,"6163402","权倾龙廷·觉醒",6,"徐子晖",1,"","",[["贾诩","谋贾诩"]]]],[6163801,[6163802,"6163802","竭雨焚天·觉醒",6,"六爻",1,"","",[["陆逊","谋陆逊"]]]],[1163201,[1163202,"1163202","经典形象·觉醒",1,"鬼画府",1,"","",[["司马懿","谋司马懿"]]]],[1163001,[1163002,"1163002","经典形象·觉醒",1,"鬼画府",1,"","a0b58fcc",[["周瑜","谋周瑜"]]]],[1163101,[1163102,"1163102","经典形象·觉醒",1,"鬼画府",1,"","",[["鲁肃","谋鲁肃"]]]],[1163401,[1163402,"1163402","经典形象·觉醒",1,"鬼画府",1,"","",[["贾诩","谋贾诩"]]]],[1163501,[1163502,"1163502","经典形象·觉醒",1,"鬼画府",1,"","",[["郭嘉","谋郭嘉"]]]],[1163601,[1163602,"1163602","经典形象·觉醒",1,"鬼画府",1,"17c65a6","ac17228d",[["荀彧","谋荀彧"]]]],[1163701,[1163702,"1163702","经典形象·觉醒",1,"鬼画府",1,"501d0d42","ffe27190",[["姜维","谋姜维"]]]],[1163801,[1163802,"1163802","经典形象·觉醒",1,"白",1,"1e7db3bf","e80acee7",[["陆逊","谋陆逊"]]]],[1163901,[1163902,"1163902","经典形象·觉醒",1,"",1,"1751c6c5","4bac0a6",[["庞统","谋庞统"]]]],[1252101,[1252102,"1252102","经典形象·觉醒",1,"",1,"e1d8c5ff","3bd958fc",[["诸葛亮","谋诸葛亮"]]]],[1223601,[1223602,"1223602","经典形象·觉醒",1,"黯荧岛",1,"d9cdfea5","391d5e25",[["孙尚香","威孙尚香"]]]],[1223801,[1223802,"1223802","经典形象·觉醒",1,"",1,"c3cefc2","39ddcda",[["张星彩","威张星彩"]]]],[1223701,[1223702,"1223702","经典形象·觉醒",1,"",1,"1b3b154c","98b47203",[["关银屏","威关银屏"]]]],["dynamic:8256101",["dynamic:8256102","6256102","动态·镇狱冥王·雷",6,"Make",1,"361ad1e9","c2ae401a",[["赵云","冥赵云"]],{"id":8256102,"resource":"8256102","staticId":6256102,"mode":"seat","layers":[{"file":"daiji2.sk","version":"650257db","animationIndex":0}]}]],["dynamic:8256101",["dynamic:8256103","6256103","动态·镇狱冥王·火",6,"Make",1,"d8bc37ae","bb6b210e",[["赵云","冥赵云"]],{"id":8256103,"resource":"8256103","staticId":6256103,"mode":"seat","layers":[{"file":"daiji2.sk","version":"c5d98e24","animationIndex":0}]}]],["dynamic:8256101",["dynamic:8256104","6256104","动态·镇狱冥王·冰",6,"Make",1,"bdf6867b","57879cd4",[["赵云","冥赵云"]],{"id":8256104,"resource":"8256104","staticId":6256104,"mode":"seat","layers":[{"file":"daiji2.sk","version":"36b4ad21","animationIndex":0}]}]],["dynamic:852001",["dynamic:852002","652002","动态·虎啸龙渊·觉醒",6,"凡果_Make",1,"a5d11339","3c62b3ae",[["曹纯","曹纯"]],{"id":852002,"resource":"852002","staticId":652002,"mode":"seat","layers":[{"file":"daiji2.sk","version":"fdb2cd65","animationIndex":0}]}]],["dynamic:870402",["dynamic:870403","670403","动态·九州春回·觉醒",6,"匠人绘_蛋蛋",1,"ef652785","1354599e",[["张琪瑛","张琪瑛"]],{"id":870403,"resource":"870403","staticId":670403,"mode":"seat","layers":[{"file":"daiji2.sk","version":"4a265fe3","animationIndex":0}]}]],["dynamic:851602",["dynamic:851603","651603","动态·怒燎横空·觉醒",6,"凡果_Make",1,"6dc21f15","b52de4a8",[["徐荣","徐荣"]],{"id":851603,"resource":"851603","staticId":651603,"mode":"seat","layers":[{"file":"daiji2.sk","version":"5b7a7630","animationIndex":0}]}]],["dynamic:850101",["dynamic:850102","650102","动态·月痕芳影·觉醒",6,"疾速K",1,"eeff88bd","37aa48c4",[["赵襄","赵襄"]],{"id":850102,"resource":"850102","staticId":650102,"mode":"seat","layers":[{"file":"daiji2.sk","version":"f4558903","animationIndex":0}]}]],["dynamic:851802",["dynamic:851803","651803","动态·长夜临曦·觉醒",6,"木美人",1,"","",[["曹婴","曹婴"]],{"id":851803,"resource":"851803","staticId":651803,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:851503",["dynamic:851504","651504","动态·凤舞龙翔·觉醒",6,"木美人",1,"","",[["鲍三娘","鲍三娘"]],{"id":851504,"resource":"851504","staticId":651504,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:850002",["dynamic:850003","650003","动态·龙战玄黄·觉醒",6,"六道目",1,"","",[["关索","关索"]],{"id":850003,"resource":"850003","staticId":650003,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8114101",["dynamic:8114102","6114102","动态·焚焰天征·觉醒",6,"黯荧岛_小黑",1,"","",[["刘晔","刘晔"]],{"id":8114102,"resource":"8114102","staticId":6114102,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8101702",["dynamic:8101703","6101703","动态·青鸾霓凰·觉醒",6,"黯荧岛_三个小火枪",1,"","825e34f9",[["张嫙","张嫙"]],{"id":8101703,"resource":"8101703","staticId":6101703,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:820702",["dynamic:820703","620703","动态·百战金甲·觉醒",6,"凡果_Make",1,"","",[["赵云","神赵云"]],{"id":820703,"resource":"820703","staticId":620703,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8163201",["dynamic:8163202","6163202","动态·隐龙如晦·觉醒",6,"徐子晖",1,"","",[["司马懿","谋司马懿"]],{"id":8163202,"resource":"8163202","staticId":6163202,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8163001",["dynamic:8163002","5163002","动态·江山如画·觉醒",6,"小新",1,"","",[["周瑜","谋周瑜"]],{"id":8163002,"resource":"8163002","staticId":5163002,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8163501",["dynamic:8163502","6163502","动态·陌雪初晴·觉醒",6,"黯荧岛_小黑",1,"","c1152b86",[["郭嘉","谋郭嘉"]],{"id":8163502,"resource":"8163502","staticId":6163502,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8163101",["dynamic:8163102","6163102","动态·铁马金戈·觉醒",6,"黯荧岛-小董",1,"","78b82f5f",[["鲁肃","谋鲁肃"]],{"id":8163102,"resource":"8163102","staticId":6163102,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8163401",["dynamic:8163402","6163402","动态·权倾龙廷·觉醒",6,"徐子晖",1,"","",[["贾诩","谋贾诩"]],{"id":8163402,"resource":"8163402","staticId":6163402,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]],["dynamic:8163801",["dynamic:8163802","6163802","动态·竭雨焚天·觉醒",6,"六爻",1,"","",[["陆逊","谋陆逊"]],{"id":8163802,"resource":"8163802","staticId":6163802,"mode":"seat","layers":[{"file":"daiji2.sk","version":"","animationIndex":0}]}]]] : [];
  const formParents = new Map();
  function mergeForms(forms) {
    const result = new Map(officialRows);
    formParents.clear();
    for (const [parent,row] of forms) {
      const key = String(row[0]);
      if (result.has(key) || !row[8].some(pair => families.has(pair[0]))) continue;
      result.set(key,row);
      if (parent != null) formParents.set(key,String(parent));
    }
    return result;
  }
  const families = new Set(catalog.generals.map(r => r[1]));
  let rows = mergeForms(embeddedForms);
  // Optional OL goods-only illustrations. Keep these out of the ten-year patch snapshot.
  const previewGenerals = new Set();
  let source, previews = new Map(), byFamily = new Map();
  function upcoming() {
    const data = window.XC?.initMap?.upcomingSkinData;
    if (source === data) return previews;
    source = data;
    for (const id of previewGenerals) generals.delete(id);
    previewGenerals.clear();
    previews = new Map(); byFamily = new Map();
    const {goods, skins, characters} = data || {};
    const items = goods?.goodslist?.goods, manu = skins?.root?.manu?.item, display = skins?.generalskin?.items?.item;
    if (!Array.isArray(items) || !Array.isArray(characters) || !Array.isArray(manu) || !manu.length ||
        !Array.isArray(display) || !display.length) return previews;
    const fields = new Map((goods.abbreviation?.field || []).map(x => [x.Long,x.Short]));
    const field = (r,k) => r[k] ?? r[fields.get(k)];
    const known = new Set(manu.map(r => Number(r.skinID)));
    for (const r of display) known.add(Number(r.skinID ?? r.a));
    const names = new Map();
    for (const r of characters) {
      const family = r?.name ?? r?.b;
      if (family) names.set(Number(r.id ?? r.a), {family, label:(r.name_prefix ?? r.ai ?? '') + family});
    }
    for (const r of items) if (r && Number(field(r,'TypeID')) === 36 && field(r,'SellTime'))
      known.add(Number(field(r,'PicID')));
    for (const r of items) {
      if (!r || Number(field(r,'TypeID')) !== 36) continue;
      const id = Number(field(r,'PicID')), gid = Math.floor(id/100), general = generals.get(gid) || names.get(gid);
      if (!general || !Number.isSafeInteger(id) || id<=100 || !(id%100) || known.has(id) ||
          Number(field(r,'usedeffect')) !== id || Number(field(r,'period')) !== 315360000 ||
          Number(field(r,'PropPosID')) !== 4 || ['clientControl','shoppresent','shopvisual','usingType'].some(k=>Number(field(r,k)))) continue;
      const parts = String(field(r,'name') || '').split('*').map(x=>x.trim());
      if (parts.length!==2 || !parts[0] || parts[1]!==names.get(gid)?.label ||
          /体验卡|试用|敬请期待|未配置|预留|经典形象|测试|占位|待定|即将上线|暂未开放/.test(parts[0])) continue;
      if (!generals.has(gid)) { generals.set(gid,general); previewGenerals.add(gid); }
      const key = 'upcoming:'+id;
      if (previews.has(key)) continue;
      const row = [key,key,parts[0],1,0,false,0,0,[[general.family,general.label]],null,null,id];
      previews.set(key,row);
      if (!byFamily.has(general.family)) byFamily.set(general.family,[]);
      byFamily.get(general.family).push(row);
    }
    return previews;
  }
  function rowFor(id) {
    if (String(id).startsWith('upcoming:')) return upcoming().get(String(id));
    const row=rows.get(String(id)) || mobile?.byId.get(String(id));
    return row?.[10] && !mobile.ready(row) ? null : row;
  }
  const entryId = item => item?.__xcMobileEntry || item?.__xcTenYearEntry;
  const artKey = row => row[10] ? 'mobile:' + row[1] : row[9] ? 'dynamic:' + row[9].resource : 'static:' + row[1];
  const views = new WeakMap(), boundViews = new Set(), avatarHooks = new Map(), checked = new Map(), renderedAvatars = new Set();
  const pendingImages = new Set();
  const fitMasks = new Map();
  const requests = new WeakMap();
  // Keep a committed texture independent of a pending selection, the open tab and voice bindings.
  let portrait = null, loadingPortrait = null;
  let active = false, saved = {}, avatarScene, avatarAccount;
  let voiceObserver = null, mediaRevision = 0, lifecycle = 0;
  function observeVoice(listener) {
    voiceObserver = listener;
    return () => { if (voiceObserver === listener) voiceObserver = null; };
  }
  try { saved = JSON.parse(storage.getItem(STORAGE)) || {}; } catch (_) {}
  function context() { try { return getContext() || {}; } catch (_) { return {}; } }
  function account(c = context()) { return String(c.account || c.selfClientID || ''); }
  const failed = new Set(), formChoices = new Map(), formJobs = new Map();
  // Only retain rows currently rendered on our own seat. An update changes
  // the next picker, never the texture or pending callback already on screen.
  const worn = new Map();
  let versions = catalog.versions, tenVoiceRevision = 0, seatCatalogRevision = 0;
  let dynamicCount = [...rows.values()].filter(row=>row[9]).length, staticCount = rows.size - dynamicCount;
  // Only include live keys and asset slots. On a new browser session reproject
  // complete rows against these slots without reusing an old append offset.
  function catalogSnapshot() {
    return {ten:{catalog:{skins:[...officialRows.values()].map(row=>[row[0]])},dynamicCatalog:[]},
      mobile:mobile?.snapshot?.() || {assets:[],entries:[]}};
  }
  function updateCatalog({ten, mobile: hand}) {
    const c = context();
    const missing = active ? renderAvatars(c).filter(avatar=>!targetFor(avatar)) : [];
    for (const avatar of renderedAvatars) {
      const target = requests.get(avatar);
      if (target && sameTarget(target,targetFor(avatar)) && target.scene===c.scene)
        worn.set(target.gid,target);
    }
    if (ten?.voice) {
      installVoiceCatalog(ten.voice);
      tenVoiceRevision++;
    }
    if (hand) {
      if (!mobile?.updateCatalog) throw Error('手杀目录未加载');
      mobile.updateCatalog(hand);
      mediaRevision++;
    }
    if (ten) {
      seatCatalogRevision++;
      for (const key of ten.remove) officialRows.delete(String(key));
      for (const row of ten.rows) officialRows.set(String(row[0]),row);
      rows = mergeForms(ten.forms || embeddedForms);
      versions=ten.versions;
      dynamicCount=0;
      for (const row of rows.values()) if (row[9]) dynamicCount++;
      staticCount=rows.size-dynamicCount;
      checked.clear();
    }
    // Existing bindings observe the same revision as both picker and library.
    // Do not redraw a still-valid worn portrait or send a skin request.
    if (missing.some(avatar=>targetFor(avatar)) || hand && mobile?.online && active) onSeatReady();
    else if (active && (ten?.voice || hand)) voiceObserver?.();
  }
  function clearForms() {
    for (const job of formJobs.values()) job.abort();
    formJobs.clear(); formChoices.clear();
  }
  async function changeForm(target,id,manual=false) {
    const row=mobile?.byId.get(id), gid=target.gid;
    if (!row || (!mobile.online && !mobile.ready(row)) || row[10].root!==target.row[10].root || !sameTarget(target,targetFor(target.avatar))) return false;
    formJobs.get(gid)?.abort();
    const job=new window.AbortController();
    formJobs.set(gid,job);
    try {
      await mobile.validate(row,job.signal);
      if (job.signal.aborted || !sameTarget(target,targetFor(target.avatar))) return false;
      const label = sourceLabel(gid,row,voiceSource(gid)?.label);
      if (manual) setChoice(gid,row,label);
      else formChoices.set(gid,{row,label,scene:target.scene,seat:target.seat,owner:target.owner});
      refresh(gid); onSeatReady();
      return true;
    } catch(error) { if(!job.signal.aborted) log('手杀形态切换失败 '+error.message); return false; }
    finally { if(formJobs.get(gid)===job) formJobs.delete(gid); }
  }
  function choice(gid, c = context()) {
    const form=formChoices.get(gid);
    if (active && form && c.scene===form.scene && c.selfSeat===form.seat && account(c)===form.owner) return form.row;
    const id = saved[account(c)]?.[String(gid)];
    const pin = worn.get(gid);
    if (active && pin && pin.scene===c.scene && pin.seat===c.selfSeat && pin.owner===account(c) &&
        !pin.avatar.destroyed && requests.get(pin.avatar)===pin && String(pin.row[0])===String(id)) return pin.row;
    if (failed.size && failed.has(JSON.stringify([account(c),gid,id]))) return null;
    return active && id != null ? rowFor(id) || null : null;
  }
  function sourceLabel(gid,row,preferred) {
    const general = generals.get(Number(gid));
    if (!general || !row) return '';
    const pages = new Set(row[8].filter(p=>p[0]===general.family).map(p=>p[1]));
    if (pages.has(preferred)) return preferred;
    if (pages.has(general.label)) return general.label;
    return pages.size === 1 ? pages.values().next().value : '';
  }
  let olSelections = new WeakMap();
  function olVoice(gid) {
    const c=context(), seat=c.selfSeat;
    const card=[seat?.General,seat?.General2].find(g=>Number(g?.CardId)===gid);
    const selected=olSelections.get(card);
    if (!active || !selected || selected.gid!==gid || selected.scene!==c.scene ||
        selected.seat!==seat || selected.user!==account(c) || choice(gid,c) ||
        Number(card.SkinId)!==selected.id) return;
    return {ol:true,id:selected.id,form:card.JueXingState || 1};
  }
  function voiceSource(gid) {
    const c=context(), row=choice(gid,c);
    if (!row || row[11]) return null;
    const key=String(row[0]), page=saved[account(c)]?.__voicePages?.[gid], form=formChoices.get(gid);
    const preferred=form?.row===row && form.scene===c.scene && form.seat===c.selfSeat && form.owner===account(c)
      ? form.label : page?.key===key ? page.label : '';
    return {key,label:sourceLabel(gid,row,preferred),revision:row[10] ? mediaRevision : tenVoiceRevision};
  }
  // Keep legacy [account][gid] strings readable. Commit the associated page in the same write.
  function setChoice(gid, row, label, restoreForm) {
    const owner = account();
    if (!owner) throw Error('当前账号身份未就绪');
    const next = { ...saved, [owner]: { ...saved[owner] } };
    const pages = {...next[owner].__voicePages};
    if (row) next[owner][gid] = String(row[0]); else delete next[owner][gid];
    if (row && label) pages[gid]={key:String(row[0]),label};
    else delete pages[gid];
    if (Object.keys(pages).length) next[owner].__voicePages=pages;
    else delete next[owner].__voicePages;
    storage.setItem(STORAGE, JSON.stringify(next));
    if (!row || saved[owner]?.[gid] !== next[owner][gid])
      for (const [slot, record] of entrances) if (record.gid === gid) entrances.delete(slot);
    saved = next;
    if (row) for (const g of [context().selfSeat?.General,context().selfSeat?.General2])
      if (Number(g?.CardId)===gid) olSelections.delete(g);
    worn.delete(gid);
    if (restoreForm) formChoices.set(gid,restoreForm);
    else formChoices.delete(gid);
    formJobs.get(gid)?.abort();
    if(row?.[10]) failed.delete(JSON.stringify([owner,gid,row[0]]));
    refreshGear();
    voiceObserver?.();
  }
  function urls(row) {
    if (row[11]) {
      const base = 'https://web.sanguosha.com/220/h5_2/res/runtime/pc/general/';
      return {big:base+'big/static/'+row[11]+'.png', seat:base+'seat/static/'+row[11]+'.png'};
    }
    if (row[10]) return mobile.urls(row);
    const version = (path, value) => BASE + path + row[1] + '.png' + (value ? '?v=' + value : '');
    return { big: version('big/static/', row[6]), seat: version('seat/static/', row[7]) };
  }
  const imageLoader = loadImage || (url => new Promise((resolve, reject) => {
    const image = new window.Image();
    const timer = window.setTimeout(() => done(false), 15000);
    let settled = false;
    const cancel = () => done(false);
    function done(ok) {
      if (settled) return;
      settled = true; pendingImages.delete(cancel);
      window.clearTimeout(timer); image.onload = image.onerror = null;
      if (!ok) image.src = '';
      ok ? resolve({ width: image.naturalWidth, height: image.naturalHeight }) : reject(Error('静态图片加载失败'));
    }
    pendingImages.add(cancel);
    image.onload = () => done(image.naturalWidth > 0); image.onerror = () => done(false); image.src = url;
  }));
  async function validate(row, signal, deferMotion = false) {
    if (row[10]) return mobile.validate(row,signal || new window.AbortController().signal);
    const key = String(row[0]);
    let pending = checked.get(key);
    if (!pending) {
      const pair = urls(row);
      pending = Promise.all([imageLoader(pair.big), imageLoader(pair.seat)]).then(([info]) => {
        if (!(info?.width > 0 && info?.height > 0)) throw Error('无法读取静态图尺寸');
        return info;
      });
      checked.set(key, pending);
    }
    // Image results may survive a scene change; SK templates are released by their
    // owner and must be prepared again before committing a new dynamic selection.
    try { return (await Promise.all([pending, !deferMotion && tenYearMoving(row) ?
      dynamic?.prepare(row[9]) || Promise.reject(Error('动态播放器不可用')) : null]))[0]; }
    catch (error) { if (checked.get(key) === pending) checked.delete(key); throw error; }
  }
  function pages(gid) {
    upcoming();
    const general = generals.get(Number(gid));
    if (!general) return [];
    const labels = new Set((versions || []).filter(p => p[0] === general.family).map(p => p[1]));
    for (const row of rows.values()) for (const [family, label] of row[8]) if (family === general.family) labels.add(label);
    for (const label of mobile?.pages.get(general.family)?.keys() || []) labels.add(label);
    // Same-name OL members are also candidates when this family has no ten-year art.
    // The picker checks actual entries; names alone do not claim an image is available.
    for (const g of generals.values()) if (g.family === general.family) labels.add(g.label);
    return [...labels].map(label => ({ label, ids: [...generals].filter(([, g]) => g.family === general.family && g.label === label).map(([id]) => id) }));
  }
  function entries(gid, label, nativeEntries = []) {
    upcoming();
    const general = generals.get(Number(gid));
    if (!active || !general) return [];
    // Only the display marker is removed; compare complete titles within this page.
    const nameKey = name => String(name || '').trim().replace(/^动态·/, '').trim();
    const seen = new Set(), seenNames = new Set(nativeEntries.map(item => nameKey(item.skinname)).filter(Boolean));
    const candidates = [...rows.values()].filter(row => row[8].some(p => p[0] === general.family && p[1] === label) &&
      (!row[9] || typeof dynamic?.prepare === 'function'));
    // OL wins by title, then ten-year dynamic wins over static even with different art.
    // Keep official row[1] pairing as well, including differently named static aliases.
    // Source rows remain intact for saved choices and the player's static fallback.
    const dynamicStatics = new Set(candidates.filter(row => row[9]).map(row => String(row[1])));
    const dynamicNames = new Set(candidates.filter(row => row[9]).map(row => nameKey(row[2])).filter(Boolean));
    const early = (byFamily.get(general.family) || []).filter(row => row[8][0][1] === label &&
      !nativeEntries.some(item => Number(item.skinID) === row[11]));
    return early.concat(candidates.filter(row => row[9] || !dynamicStatics.has(String(row[1])) && !dynamicNames.has(nameKey(row[2])))
      .sort((a, b) => Number(!!a[9]) - Number(!!b[9]) || Number(a[0] !== Number(a[1])) - Number(b[0] !== Number(b[1])) || Number(a[0]) - Number(b[0])))
      .concat((mobile?.pages.get(general.family)?.get(label) || []).filter(mobile?.listable || mobile?.ready || Boolean))
      .filter(row => {
        const key = artKey(row), name = nameKey(row[2]);
        if (seen.has(key) || name && seenNames.has(name)) return false;
        seen.add(key); if (name) seenNames.add(name); return true;
      }).map(row => {
      const pair = urls(row);
      // Native InitBaseData ignores an empty URL. Keep the card selectable
      // while its verified seat image is being acquired by fixItems.
      const seatUrl=pair.seat || 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
      const preview=()=>row[10] && mobile.online ? urls(row).preview || seatUrl : pair.preview || pair.big;
      // Native item.InitData consumes these static display fields. 0 is a real OL default,
      // while the separate entry key distinguishes every source row and its using marker.
      const identity = row[10] ? { __xcMobileEntry: row[0], __xcSkinKey:'mobile:'+row[0] } :
        { __xcTenYearEntry:String(row[0]), __xcSkinKey:'ten:'+row[0] };
      return { skinID:0, generalID:Number(gid), skinname:row[11] ? "预告本地·"+row[2] : row[2], ...identity, __xcVoicePage:label,
        SkinSeatUrl:seatUrl, SkinUrlInWindow:seatUrl,
        SkinUrlInTip:seatUrl, SkinBigUrl:preview, SkinMaxUrl:preview,
        BaseInfo: null, CanUpdate: false, CanCompose: false, IsManyStateDyskin: false, IsSkillEffect: false,
        canUpdateDynamic: () => false, skinlevel1: () => Math.min(4, Math.max(0, row[3] - 1)),
        IsBanner: !!row[5], SkinsizeType: row[5] ? 1 : 2 };
    });
  }
  function wrap(object, name, handler, keepCallbackGuard = false) {
    if (!object || typeof object[name] !== 'function') return null;
    const own = Object.getOwnPropertyDescriptor(object, name), original = object[name];
    let enabled = true;
    const replacement = function (...args) { return enabled || keepCallbackGuard ? handler.call(this, original, args) : original.apply(this, args); };
    try {
      Object.defineProperty(object, name, own && !own.configurable ? { value: replacement } :
        { value: replacement, configurable: true, writable: true, enumerable: own?.enumerable || false });
    } catch (error) { log('挂钩不可用：' + name + ' ' + error.message); return null; }
    return () => {
      enabled = false;
      if (object[name] !== replacement) return;
      if (own) Object.defineProperty(object, name, own); else delete object[name];
    };
  }
  function fitMobileThumbnail(image) {
    const texture = image.texture;
    // KU/zF assigns defalutTex (native spelling) while the requested image loads.
    if (!texture || texture === image.defalutTex || !(texture.width > 0 && texture.height > 0)) return false;
    // The 154x182 native card contains a 146x172 image slot at (4, 5).
    const scale = Math.min(146 / texture.width, 172 / texture.height);
    const w = texture.width * scale, h = texture.height * scale;
    image.size(w, h);
    image.posInteger(Math.round(4 + (146 - w) / 2), Math.round(5 + (172 - h) / 2));
    return true;
  }
  function prepareMobilePreview(view, item, row) {
    const state = views.get(view), data = item.skinData, image = item.skinImg;
    if (!state || state.disposed || !row || !image) return;
    const previous = state.previews.get(item);
    if (previous?.data === data && previous.image === image) return;
    previous?.cancel();
    const events = (window.Laya || window.laya)?.Event;
    const job = { data, image, cancel() { job.request?.abort(); release(); } };
    state.previews.set(item, job);
    function current() {
      return active && state.previews.get(item) === job && !state.disposed && !view.destroyed && !item.destroyed &&
        state.scene === context().scene && state.account === account() && item.skinData === data &&
        item.skinImg === image && view.itemList?.includes(item) && mobile.byId.get(row[0]) === row;
    }
    function release() {
      if (state.previews.get(item) !== job) return;
      state.previews.delete(item);
      if (job.listening) {
        image.off(events.COMPLETE, job, complete);
        image.off(events.ERROR, job, release);
      }
    }
    function complete() {
      if (current() && image.skin === data.SkinSeatUrl) fitMobileThumbnail(image);
      release();
    }
    function display(url) {
      if (!current() || !url) return release();
      // InitBaseData may have received a cached texture synchronously.
      if (image.skin === url && fitMobileThumbnail(image)) return release();
      if (events?.COMPLETE && events.ERROR && image.once && image.off) {
        job.listening = true;
        image.once(events.COMPLETE, job, complete);
        image.once(events.ERROR, job, release);
      }
      if (image.skin !== url) {
        data.SkinSeatUrl = data.SkinUrlInWindow = data.SkinUrlInTip = item.skinUrl = url;
        image.skin = url;
      }
      if (!job.listening) release();
    }
    if (!mobile.needsSeat(row)) return display(mobile.online ? mobile.urls(row).seat : data.SkinSeatUrl);
    // Do not fit the temporary 1x1 browser placeholder. Subscribe before assigning the real URL.
    job.request = new window.AbortController();
    mobile.prepareSeat(row, job.request.signal).then(() => {
      if (current()) display(mobile.urls(row).seat);
      else release();
    }).catch(error => {
      if (current()) log('手杀预览不可用 ' + row[0] + ' ' + error.message);
      release();
    });
  }
  function cancelPreviews(state) {
    for (const job of state.previews.values()) job.cancel();
  }
  // The seat selector needs card previews but must never install the account click handler.
  function bindSeatPreview(view) {
    cancelView(view);
    if (views.has(view)) return () => cancelView(view);
    const state = { token:0, disposed:false, scene:context().scene, account:account(), previews:new Map(), undo:[] };
    views.set(view, state);
    return () => {
      if (views.get(view) !== state) return;
      state.disposed = true;
      cancelView(view);
      views.delete(view);
    };
  }
  async function seatSource(gid, data, signal) {
    const key = entryId(data);
    const row = rowFor(key) || (mobile?.online && mobile.byId.get(key));
    if (!active || !row || !data.__xcVoicePage || sourceLabel(gid, row, data.__xcVoicePage) !== data.__xcVoicePage)
      throw Error('皮肤来源页已变化');
    await validate(row, signal, true);
    if (!active || signal.aborted || rowFor(key) !== row) throw Error('皮肤目录已变化');
    return { row, label:data.__xcVoicePage, url:urls(row).big };
  }
  // Failed automatic restores can retry once the catalog or offline media arrives.
  function seatSourceRevision() {
    return active ? lifecycle + '/' + seatCatalogRevision + '/' + mediaRevision : '';
  }
  // Other players use their own Laya layer as the player key. Never route them
  // through targetFor(), setChoice(), self voice, gear or the self entrance map.
  function seatMotion(layer, target, row, current, change) {
    const profile = { owner:account(), gid:target.id, row, id:String(row[9]?.id ?? row[0]) };
    const player = row[10] ? mobile?.motion : dynamic;
    // Keep placement and playback local to this mounted layer between edits.
    let playing = false, entered = false, display = displayFor(profile), enabled = moving(profile);
    const editor = { ...profile, avatar:layer, scene:target.scene, seat:target.seat, ui:target.ui,
      other:() => active && !layer.destroyed && current(), change,
      apply:() => update(true),
      restart:() => { entered=false; update(true); } };
    let releaseSkill;
    if (row[10]) {
      try { releaseSkill = mobile?.watchOther?.(editor, target.general); }
      catch (error) { log('其他座位技能监听失败 '+error.message); }
    }
    const live = () => enabled && current() && !target.seat.IsDead;
    const allowed = () => live() && !effectsBlocked();
    function ready(available = true) {
      if (entered || !playing || !live()) return;
      entered = true;
      if (!available || !allowed() || introMode(profile) !== 'enter') return;
      if (row[10]) player.play?.(layer,'enter');
      else if (row[9]?.enter) player.playEnter?.(layer,target.scene,allowed)?.catch?.(error => log('他人出场失败 '+error.message));
    }
    function stop() {
      playing = false;
      player?.stop(layer);
    }
    function update(resized) {
      if (playing && effectsBlocked()) player?.stopEnter?.(layer);
      if (resized) enabled = moving(profile);
      const next = !!player && canSwitchMotion(row) && live();
      if (playing === next && !resized) return;
      if (resized) display = displayFor(profile);
      if (!next) { if (playing) stop(); return; }
      playing = true;
      try { player.show(layer, row[10] ? row : row[9], live, () => ({scale:display.dynamic,x:display.dynamicX,y:display.dynamicY,rotation:display.dynamicRotation}), ready); }
      catch (error) { stop(); log('他人动态回退静态 '+error.message); }
    }
    return { update, get display() { return display; },
      open(redraw) {
        if (!editor.other()) return;
        editor.redraw = redraw;
        // Reopening the editor reads the shared values, including edits made elsewhere.
        update(true);
        redraw();
        openSettings(editor);
      },
      stop() {
        if (settings?.target === editor) closeSettings();
        try { releaseSkill?.(); } finally { stop(); }
      }
    };
  }
  function fixItems(view, selected = choice(view.realGeneralID)) {
    if (!active) return;
    const id = selected && String(selected[0]);
    for (const item of view.itemList || []) {
      const entry = entryId(item.skinData);
      if (!entry && !id) continue;
      // Alternate IDs can reference identical artwork. Retain old preferences while
      // showing just one card for that resource in a merged page.
      const using = entry ? !!selected && rowFor(entry) && artKey(rowFor(entry)) === artKey(selected) : false;
      item.isUsing = using;
      // Some host test/adaptation builds expose writable public state instead of native getters.
      const publicUsing = Object.getOwnPropertyDescriptor(item, 'IsUsing');
      if (publicUsing?.writable) item.IsUsing = using;
      if (item.useTex) item.useTex.visible = using;
      if (!entry) continue;
      if (item.skinData.__xcMobileEntry) prepareMobilePreview(view, item, mobile.byId.get(entry));
      else item.skinImg?.size?.(146, 172); // Ten-year seat art already matches the native slot.
      item.dynamicState = 0;
      const publicDynamic = Object.getOwnPropertyDescriptor(item, 'DynamicState');
      if (publicDynamic?.writable) item.DynamicState = 0;
      item.hasSkin = true; item.isForver = true; item.skinStatus = 0;
      if (item.bg) item.bg.mouseEnabled = true;
      if (item.blackbg) item.blackbg.visible = false;
      for (const key of ['composeBg', 'composeIcon', 'composeTxt1', 'composeTxt2', 'composeTxt', 'timeBg', 'timeLimiteTxt'])
        if (item[key]) item[key].visible = false;
    }
  }
  function refresh(gid, skinID = 0, dynamic = 0) {
    sync();
    const c = context(), seat = c.selfSeat;
    if (active && seat && typeof seat.SetGeneralSkin === 'function' && [Number(seat.GeneralId), Number(seat.General2Id)].includes(Number(gid))) {
      beforeLocalRefresh(Number(gid));
      seat.SetGeneralSkin(Number(gid), skinID, !!dynamic);
    }
  }
  function cancelView(view) {
    const state=views.get(view);
    if (!state) return;
    cancelPreviews(state);
    state.token++; state.loading?.abort(); state.loading=null;
  }
  function bindView(view) {
    if (!view) return;
    if (views.has(view)) {
      cancelView(view);
      const state=views.get(view);
      state.scene=context().scene; state.account=account();
      return;
    }
    const state = { token: 0, disposed: false, scene: context().scene, account: account(), previews: new Map(), undo: [] };
    views.set(view, state); boundViews.add(view);
    for (const name of ['updateContent', 'RefreshShareSkin']) {
      const undo = wrap(view, name, function (original, args) {
        if (name === 'updateContent') cancelPreviews(state); // Native clearItems replaces the entire list.
        const result = original.apply(this, args); fixItems(this); return result;
      });
      if (undo) state.undo.push(undo);
    }
    const clickUndo = wrap(view, 'itemClick', function (original, args) {
      const item = args[0]?.currentTarget, source = entryId(item?.skinData);
      const gid = Number(this.realGeneralID), c = { ...context() }, token = ++state.token;
      if (!active || !item) return original.apply(this, args);
      if (state.scene !== c.scene || state.account !== account(c)) { log('跳过旧场景选肤窗口'); return; }
      state.loading?.abort();
      state.loading = null;
      const oldForm=formChoices.get(gid), previous=choice(gid,c);
      const previousKey=saved[account(c)]?.[gid], previousPage=saved[account(c)]?.__voicePages?.[gid];
      const rollback=()=>{
        const oldRow=String(previousKey).startsWith('upcoming:') ? rowFor(previousKey) :
          rows.get(String(previousKey)) || mobile?.byId.get(String(previousKey));
        setChoice(gid,oldRow,previousPage && previousPage.key===previousKey ? previousPage.label : '',oldForm);
        refresh(gid);
      };
      if (!source) {
        const olId=Number(item.SkinID);
        const server = canSendNative(gid, item.SkinID, item.DynamicState, this.clientID);
        if (previous || String(saved[account(c)]?.[gid] || '').startsWith('cloud-')) {
          try { setChoice(gid, null); } catch (error) { log('切回OL失败：' + error.message); return; }
          item.isUsing = false;
          if (Object.getOwnPropertyDescriptor(item, 'IsUsing')?.writable) item.IsUsing = false;
        }
        try {
          // Native itemClick skips copying fields when the tile still says IsUsing.
          // Preserve the explicit owned target even after a prior local override.
          if (server) { this.closeSelectSkinId = Number(item.SkinID); this.closeSelectDynamicState = item.DynamicState ? 1 : 0; }
          const result = original.apply(this, args);
          // A server-routed OL choice is rendered by the real response, including rejection.
          if (!server) refresh(gid, Number(this.closeSelectSkinId) || 0, this.closeSelectDynamicState);
          const seat=c.selfSeat, card=[seat?.General,seat?.General2].find(g=>Number(g?.CardId)===gid);
          if (card && active && context().scene===c.scene && account(c)===account() &&
              (!this.clientID || Number(this.clientID)===Number(c.selfClientID))) {
            olSelections.set(card,{gid,seat,scene:c.scene,user:account(c),id:olId});
            voiceObserver?.();
          }
          return result;
        } catch (error) {
          if (active && server && previous && !choice(gid) && (state.token === token || state.disposed && state.token === token + 1) &&
              state.scene === context().scene && state.account === account()) {
            try { rollback(); } catch (restoreError) { log('恢复十周年选择失败：' + restoreError.message); }
          }
          throw error;
        }
      }
      const row = rowFor(source) || (mobile?.online && mobile.byId.get(source));
      if (!row) return;
      const seat = c.selfSeat, page=item.skinData.__xcVoicePage;
      const primary = portraitOwner(c.scene?.SelfSeatUi?.seatAvatar || getAvatars()?.[0]);
      const label=sourceLabel(gid,row,page);
      if (!label || (page && page!==label)) { log('皮肤来源页无法确认，请重新选择'); return; }
      const canApply=()=>c.scene && !c.scene.destroyed && !c.scene.IsViewer && !c.scene.IsReplay &&
        !c.scene.replayBar && !c.scene.SelfSeatUi?.viewer && seat && !seat.destroyed &&
        seat.IsSelf!==false && (!this.clientID || !c.selfClientID || Number(this.clientID)===Number(c.selfClientID));
      const seated = () => [Number(seat?.GeneralId),Number(seat?.General2Id)].includes(gid);
      if (row[10] && (!canApply() || !seated())) return;
      const loading = row[10] ? state.loading = new window.AbortController() : null;
      const deferMotion = !!dynamic?.prepareSwap && canApply() && seated();
      log('检查' + (row[10] ? '手杀' : '') + (!deferMotion && tenYearMoving(row) ? '动态与静态回退' : '静态图片') + '：' + row[2]);
      return validate(row,loading?.signal,deferMotion).then(() => {
        const now = context();
        if (!active || state.disposed || state.token !== token || now.scene !== c.scene || account(now) !== account(c)) return;
        if (Number(this.realGeneralID)!==gid || entryId(item.skinData)!==source ||
            item.skinData.__xcVoicePage!==page || !this.itemList?.includes(item)) return;
        if (primary?.gid === gid && !samePortrait(primary, portraitOwner(primary.avatar))) return;
        if (row[10] && (now.selfSeat!==seat || !canApply() || !seated())) return;
        setChoice(gid, row, label);
        // The native close/destroy/send chain receives only the OL default ID and static state.
        this.closeSelectSkinId = 0; this.closeSelectDynamicState = 0;
        item.isUsing = false; item.dynamicState = 0;
        if (Object.getOwnPropertyDescriptor(item, 'IsUsing')?.writable) item.IsUsing = false;
        if (Object.getOwnPropertyDescriptor(item, 'DynamicState')?.writable) item.DynamicState = 0;
        const animated = row[10] ? mobile.hasMotion(row) && moving({owner:account(c),gid,row}) : tenYearMoving(row);
        log('选择' + (animated ? '动态' : '静态') + '皮肤：gid=' + gid + ' ' + row[2] + '（' + (row[11] ? '预告本地' : row[10] ? '手杀' : '十周年') + row[0] + '）');
        const alternate = !row[9] && dynamicCatalog.find(candidate => candidate[9].staticId === row[0]);
        if (alternate) log('同页动态项：' + alternate[2] + '（需单独选择）');
        try {
          const result = original.apply(this, args); refresh(gid); return result;
        } catch (error) {
          if (active && context().scene===c.scene && account()===account(c) && choice(gid)===row) {
            rollback();
          }
          throw error;
        }
      }).catch(error => {
        if (loading?.signal.aborted || state.token!==token || state.disposed) return;
        log('选择失败：' + row[2] + ' ' + error.message);
        if (active && !state.disposed && state.token === token && state.scene === context().scene && state.account === account()) {
          try { notify((row[10] ? '手杀' : '十周年')+'皮肤加载失败：' + row[2] + '，保留原选择，请重新选择'); } catch (_) {}
        }
      });
    });
    if (clickUndo) state.undo.push(clickUndo);
    const destroyUndo = wrap(view, 'destroy', function (original, args) {
      state.disposed = true; cancelView(this);
      try { return original.apply(this, args); }
      finally { for (const undo of state.undo.reverse()) undo(); views.delete(this); boundViews.delete(this); }
    });
    if (destroyUndo) state.undo.push(destroyUndo);
  }
  // Only the primary portrait exposes the editor. Guozhan Ne owns a separate
  // portrait for rendering, with its own card, native container and transforms.
  function renderAvatars(c = context()) {
    const avatars = getAvatars() || [], fu = c.scene?.SelfSeatUi?.fuSeatUI;
    const deputy = !fu?.destroyed && fu?.seatAvatar;
    return deputy && !deputy.destroyed && !avatars.includes(deputy) ? [...avatars, deputy] : avatars;
  }
  function targetFor(avatar = getAvatars()?.[0]) {
    const c = context(), owner = account(c), seat = c.selfSeat, ui = c.scene?.SelfSeatUi;
    if (!active || !c.scene || !owner || !seat || seat.IsSelf === false || !avatar || avatar.destroyed ||
        ui?.destroyed || avatar.seat !== seat) return null;
    if (!ui && !getAvatars()?.includes(avatar)) return null;
    const deputy = ui && ui.seatAvatar !== avatar;
    if (deputy && (ui.fuSeatUI?.destroyed || ui.fuSeatUI?.seatAvatar !== avatar)) return null;
    const container = deputy ? ui.fuSeatUI.operateContainer : ui?.stateContainer;
    if (container?.destroyed) return null;
    const gid = Number(avatar.generalCard?.CardId), row = choice(gid, c);
    const id = row?.[9]?.id ?? row?.[0];
    if (row?.[10] && (c.scene.IsViewer || c.scene.IsReplay || c.scene.replayBar || ui?.viewer)) return null;
    if (!row?.[10] && (!Number.isSafeInteger(id) || id <= 0)) return null;
    return { scene: c.scene, owner, seat, ui, container, avatar, card: avatar.generalCard, gid, row, id: String(id) };
  }
  function avatarChoice(avatar) { return targetFor(avatar)?.row || null; }
  function sameTarget(a, b) {
    return !!a && !!b && a.scene === b.scene && a.owner === b.owner && a.seat === b.seat &&
      a.ui === b.ui && a.container === b.container && a.card === b.card && a.avatar === b.avatar && a.gid === b.gid && a.row === b.row;
  }
  function portraitOwner(avatar) {
    const c = context(), ui = c.scene?.SelfSeatUi, seat = c.selfSeat, owner = account(c);
    const card = avatar?.generalCard, gid = Number(card?.CardId);
    if (!active || !owner || !c.scene || c.scene.destroyed || ui?.destroyed || !seat || seat.destroyed ||
        seat.IsSelf === false || !avatar || avatar.destroyed || avatar.seat !== seat ||
        (ui ? ui.seatAvatar : getAvatars()?.[0]) !== avatar || !gid || gid !== Number(seat.GeneralId)) return null;
    return { scene: c.scene, owner, seat, ui, avatar, card, gid };
  }
  function samePortrait(a, b) {
    return !!a && !!b && a.card === b.card && a.gid === b.gid && a.avatar === b.avatar &&
      a.owner === b.owner && a.seat === b.seat && a.ui === b.ui && a.scene === b.scene;
  }
  function olSource(owner, skinID, vo) {
    if (!(skinID > 0) || !vo || Number(vo.skinID) !== skinID || getSkin(skinID) !== vo) return null;
    const source = generals.get(Number(vo.generalID));
    return source?.label && source.family === generals.get(owner.gid)?.family ? { ...source } : null;
  }
  function portraitSource(avatar) {
    const owner = portraitOwner(avatar), texture = avatar?.skinTex?.texture;
    if (!owner || !texture || texture.destroyed || owner.scene.IsReplay || owner.scene.replayBar ||
        owner.scene.IsViewer || owner.ui?.viewer || owner.card.IsShibing) return null;
    const swap = swaps.get(avatar);
    if (swap && !swap.committing && samePortrait(swap.target,owner) && texture === swap.previousTexture)
      return swap.previousSource;
    if (portrait?.texture === texture) {
      if (!samePortrait(portrait, owner)) return null;
      if (portrait.row) return portrait.label ? { label: portrait.label, family: portrait.family } : null;
      if (portrait.skinID !== Number(avatar.skinItemID) || portrait.vo !== avatar.skinBaseVO) return null;
      return olSource(owner, portrait.skinID, portrait.vo);
    }
    // Already worn before attach. A surviving config alone does not identify the displayed image.
    if (loadingPortrait || avatar.__xcTenYearFitted || !texture.url) return null;
    const vo = avatar.skinBaseVO, source = olSource(owner, Number(avatar.skinItemID), vo);
    if (!source) return null;
    const url = vo.IsManyStateDyskin ? vo.SkinSeatUrlJueXing(owner.card.JueXingState) : vo.SkinSeatUrl;
    return url && texture.url === url ? source : null;
  }
  function notifyPortrait() {
    try { onPortraitChange(); } catch (error) { log('刷新姓名失败 ' + error.message); }
  }
  function resetPortrait() {
    for (const avatar of olEditors.keys()) releaseOl(avatar);
    for (const avatar of swaps.keys()) cancelSwap(avatar);
    portrait = loadingPortrait = null;
    clearForms();
    worn.clear();
    for (const avatar of renderedAvatars) {
      requests.delete(avatar);
      dynamic?.stop(avatar); mobile?.motion?.stop(avatar);
    }
    for (const view of boundViews) cancelView(view);
  }
  function beginPortrait(avatar, target, args) {
    const owner = portraitOwner(avatar);
    if (!owner) return null;
    const job = { ...owner, row: target?.row, skinID: Number(avatar.skinItemID), vo: avatar.skinBaseVO };
    if (target) {
      job.label = voiceSource(owner.gid)?.label;
      job.family = generals.get(owner.gid)?.family;
    } else if (!job.vo || args[1] !== job.vo) {
      // A default or unrelated load may leave skinBaseVO populated.
      job.vo = null;
    }
    loadingPortrait = job;
    if (!samePortrait(portrait, owner) || (!target && !job.skinID)) {
      portrait = null;
      notifyPortrait();
    }
    return job;
  }
  function finishPortrait(job, texture) {
    if (!job || loadingPortrait !== job || !samePortrait(job, portraitOwner(job.avatar))) return;
    loadingPortrait = null;
    portrait = texture && texture === job.avatar.skinTex?.texture ? { ...job, texture } : null;
    notifyPortrait();
  }
  function dynamicTransform(target) {
    const value = displayFor(target);
    return { scale: value.dynamic, x: value.dynamicX, y: value.dynamicY, rotation: value.dynamicRotation };
  }
  function applyDynamicSettings(target) {
    if (swaps.has(target.avatar)) return;
    if (target.row[10]) showDynamic(target.avatar,target.row);
    else if (moving(target)) dynamic?.setTransform?.(target.avatar, dynamicTransform(target));
  }
  // A portrait can be rebuilt several times per deal, even on a cache hit.
  // Remember the appearance independently of the current avatar/player.
  const entrances = new Map();
  let entranceMatch;
  function endMatch() {
    entrances.clear();
    entranceMatch = null;
  }
  function currentMatch(c) {
    const id = c.gameId || window.__xcLayaFacade?.('GameContext')?.LastGameID;
    if (id && String(id) !== '0') return String(id);
  }
  function syncMatch(c) {
    const owner = account(c), id = currentMatch(c), prior = entranceMatch;
    if (!owner || !c.scene) return;
    if (!prior || prior.owner !== owner || (id && prior.id ? id !== prior.id : prior.scene !== c.scene))
      entrances.clear();
    const sameScene = prior?.owner === owner && prior.scene === c.scene;
    entranceMatch = { owner, scene:c.scene, id:id || (sameScene ? prior.id : undefined) };
  }
  function slotOf(target) {
    const primary = target.ui?.seatAvatar || getAvatars()?.[0];
    return target.avatar === primary ? 'main' : 'deputy';
  }
  function effectsBlocked() {
    return !!window.__xcIsSkinEffectsBlocked?.() ||
      window.__xcLayaFacade?.('GameContext')?.ShowGameSkinEffects === false;
  }
  function stopEntrance(avatar) {
    dynamic?.stopEnter?.(avatar);
    mobile?.motion?.stopEnter?.(avatar);
  }
  function effectsChanged() {
    if (!effectsBlocked()) return;
    for (const swap of swaps.values()) swap.entry.abort();
    for (const record of entrances.values()) record.done = true;
    for (const avatar of renderAvatars()) stopEntrance(avatar);
  }
  function allowed(target) {
    const scene = target.scene;
    return !scene.destroyed && !scene.IsViewer && !scene.IsReplay && !scene.replayBar &&
      !target.ui?.viewer && !target.seat.IsDead && !target.seat.destroyed && !effectsBlocked() &&
      (target.other ? target.other() : sameTarget(target,targetFor(target.avatar))) && moving(target);
  }
  async function playEntrance(target) {
    try {
      if (!allowed(target)) return false;
      if (target.row[10]) return !!mobile.motion.play(target.avatar,'enter');
      return !!(await dynamic?.playEnter?.(target.avatar,target.scene,()=>allowed(target)));
    } catch (error) {
      log('出场失败，保留待机 ' + error.message);
      return false;
    }
  }
  function entranceReady(target) {
    syncMatch(context());
    const slot = slotOf(target), id = target.row[0];
    let record = entrances.get(slot);
    if (record?.gid !== target.gid || record.id !== id) {
      record = { gid:target.gid, id, done:effectsBlocked() };
      entrances.set(slot,record);
    }
    return (available = true) => {
      if (record.done || entrances.get(slot) !== record || !sameTarget(target,targetFor(target.avatar))) return;
      record.done = true;
      if (available && introMode(target) === 'enter' && (target.row[10] || target.row[9]?.enter)) void playEntrance(target);
    };
  }
  // Selection and native submission are immediate. Only the display waits for
  // the native texture callback and the off-stage player, in either order.
  const swaps = new Map(), displayed = new WeakMap();
  // Keeping a live layer is only safe when the same general still occupies
  // this slot. A recycled avatar must not show its former owner's fallback.
  function checkDisplayed(avatar) {
    const old = displayed.get(avatar);
    if (!old) return;
    const c = context(), t = old.target;
    if (!avatar.destroyed && t.owner === account(c) && t.scene === c.scene &&
        t.seat === c.selfSeat && avatar.seat === t.seat && t.card === avatar.generalCard &&
        Number(t.card?.CardId) === t.gid && t.ui === c.scene?.SelfSeatUi) return;
    displayed.delete(avatar);
    dynamic?.stop(avatar); mobile?.motion?.stop(avatar);
    if (!avatar.destroyed && old.texture && avatar.skinTex?.texture === old.texture) {
      avatar.skinTex.texture = null;
      if (avatar.oldTexture === old.texture) avatar.oldTexture = null;
    }
  }
  function swapPlayer(target) {
    if (!target || target.seat.IsDead || !moving(target)) return;
    const player = target.row[10] ? mobile.hasMotion(target.row) && mobile.motion : dynamic;
    return player?.prepareSwap ? player : null;
  }
  function cancelSwap(avatar) {
    const job = swaps.get(avatar);
    if (!job) return;
    swaps.delete(avatar);
    window.clearTimeout?.(job.timer);
    job.entry.abort();
    job.controller.abort();
    job.prepared?.dispose();
    job.complete = null;
  }
  function finishSwap(job) {
    const {target} = job, {avatar} = target;
    if (swaps.get(avatar) !== job || job.committing) return;
    if (requests.get(avatar) !== target || !sameTarget(target,targetFor(avatar))) {
      cancelSwap(avatar); return;
    }
    if (!job.complete || ((!job.loaded || !job.shown) && moving(target) && !target.seat.IsDead)) return;
    job.committing = true;
    try {
      // Run the captured native callback and activate the prepared player in
      // this same turn. Never let the native change mask animate the new still.
      const animate = avatar.needShowChangeAni;
      try {
        if (animate) avatar.needShowChangeAni = false;
        avatar.clearMaskTween?.(); avatar.clearTempStaticSkin?.(); avatar.clearEffect?.();
        avatar.removeSkeleton?.();
        job.complete();
      } finally { if (animate) avatar.needShowChangeAni = animate; }
    } finally {
      if (swaps.get(avatar) === job) {
        if (job.mounted) {
          swaps.delete(avatar);
          window.clearTimeout?.(job.timer);
        } else cancelSwap(avatar);
      }
    }
  }
  function startSwap(target,player,previousSource) {
    const {avatar,row} = target;
    const controller = new window.AbortController(), entry = new window.AbortController();
    const ready = entranceReady(target);
    if (entrances.get(slotOf(target))?.done || introMode(target) !== 'enter' || !allowed(target)) entry.abort();
    const job = {target,controller,entry,ready,shown:true,previousTexture:avatar.skinTex?.texture,previousSource};
    swaps.set(avatar,job);
    stopEntrance(avatar);
    job.timer = window.setTimeout?.(()=>{
      if (swaps.get(avatar) !== job) return;
      log('换肤准备超时 '+row[0]);
      if (!job.complete || !job.shown) {
        cancelSwap(avatar); requests.delete(avatar);
        if (loadingPortrait?.avatar === avatar) loadingPortrait = null;
        return;
      }
      job.loaded = true; finishSwap(job);
    },50000);
    async function prepare() {
      try {
        const prepared = await player.prepareSwap({avatar,row,controller,entrySignal:entry.signal,
          transform:()=>dynamicTransform(target)});
        if (swaps.get(avatar) !== job) { prepared?.dispose(); return; }
        job.prepared = prepared;
      } catch (error) {
        if (controller.signal.aborted) return;
        log('动态准备失败，使用静态图 '+row[0]+' '+error.message);
      }
      job.loaded = true;
      finishSwap(job);
    }
    prepare().catch(error=>log('换肤显示失败 '+error.message));
    return job;
  }
  // Enabling motion on a worn still needs no second native load or request.
  function enableMotion(target) {
    const {avatar,row} = target, player = swapPlayer(target), current = requests.get(avatar);
    entrances.delete(slotOf(target));
    const pending = swaps.get(avatar);
    if (pending) {
      pending.ready = entranceReady(target);
      return;
    }
    if (player && sameTarget(current,target) && avatar.__xcTenYearFitted) {
      const job = startSwap(current,player,portraitSource(avatar));
      job.complete = () => mountSwap(job);
    } else showDynamic(avatar,row);
  }
  function mountSwap(job) {
    const {target,prepared,ready} = job, {avatar} = target;
    if (!prepared || !moving(target) || target.seat.IsDead) return;
    const live = () => sameTarget(target,targetFor(avatar)) && moving(target);
    try {
      prepared.mount(live,ready,job.shown);
      job.mounted = true;
      log('换肤衔接完成 '+target.row[0]);
    } catch (error) {
      log('动态挂载失败，使用静态图 '+target.row[0]+' '+error.message);
    }
  }
  function showDynamic(avatar, row) {
    const swap = swaps.get(avatar);
    if (swap) { finishSwap(swap); return; }
    const target = targetFor(avatar);
    if (row?.[10] && target?.row===row && avatar.__xcTenYearFitted) {
      dynamic?.stop(avatar);
      const mode=mobile.profile(target).mode;
      if(mode==='off' || !mobile.hasMotion(row)) mobile.motion?.stop(avatar);
      else mobile.motion.show(avatar,row,()=>sameTarget(target,targetFor(avatar)) && moving(target),()=>dynamicTransform(target),entranceReady(target));
      return;
    }
    mobile?.motion?.stop(avatar);
    if (!row?.[9] || target?.row !== row || !moving(target)) { dynamic?.stop(avatar); return; }
    dynamic?.show(avatar, row[9], () => sameTarget(target, targetFor(avatar)) && moving(target),
      () => dynamicTransform(target), entranceReady(target));
  }
  function fit(avatar) {
    if (swaps.has(avatar) && !swaps.get(avatar).committing) return;
    const target = targetFor(avatar);
    if (!target) return;
    const display = displayFor(target);
    const texture = avatar.skinTex, image = texture?.texture || texture?.source;
    if (!texture || !(image?.width > 0 && image?.height > 0)) return;
    const width = avatar.width || 146, height = avatar.height || 172;
    // Native yP.ShowType owns the visible rectangle (including the half-card viewport).
    // Portrait-shaped mobile art keeps its upper subject visible. Existing Ten-year crops stay centered.
    const owned = fitMasks.get(avatar);
    if (owned && avatar.scrollRect === owned.rect) { owned.rect.width = width; owned.rect.height = height; }
    let clip = avatar.scrollRect;
    if (!(clip?.width > 0 && clip?.height > 0)) {
      const Rectangle = (window.Laya || window.laya)?.Rectangle;
      if (typeof Rectangle === 'function') {
        const rect = new Rectangle(0, 0, width, height);
        fitMasks.set(avatar, { original: clip, rect }); avatar.scrollRect = clip = rect;
      }
    }
    const clipped = clip?.width > 0 && clip?.height > 0;
    const wBox = clipped ? clip.width : width, hBox = clipped ? clip.height : height;
    const base = clipped ? Math.max(wBox / image.width, hBox / image.height) : Math.min(width / image.width, height / image.height);
    const scale = base * display.static / 100;
    const w = image.width * scale, h = image.height * scale;
    texture.size?.(w, h);
    // Rotate around the translated viewport center, retaining the mobile portrait crop.
    const dx = -w / 2, dy = (hBox - h) * (target.row[10] && h>hBox ? 0.16 : 0.5) - hBox / 2;
    const radians = display.staticRotation * Math.PI / 180, cos = Math.cos(radians), sin = Math.sin(radians);
    texture.rotation = display.staticRotation;
    texture.pos?.((clipped ? clip.x || 0 : 0) + wBox / 2 + display.staticX + dx*cos - dy*sin,
      (clipped ? clip.y || 0 : 0) + hBox / 2 + display.staticY + dx*sin + dy*cos);
    texture.scaleX = texture.scaleY = 1;
    if (!clipped && !avatar.__xcTenYearFitWarned) {
      avatar.__xcTenYearFitWarned = true; log('裁切区域不可用，暂按完整图显示');
    }
  }
  function resetFit(avatar) {
    releaseFitMask(avatar);
    avatar.__xcTenYearFitted = false;
    if (avatar.destroyed) return;
    if (avatar.skinTex) avatar.skinTex.rotation = 0;
    avatar.skinTex?.size?.(avatar.width || 146, avatar.height || 172);
    avatar.skinTex?.pos?.(0, 0);
  }
  function releaseFitMask(avatar) {
    const record = fitMasks.get(avatar);
    if (!record) return;
    if (!avatar.destroyed && avatar.scrollRect === record.rect) avatar.scrollRect = record.original;
    fitMasks.delete(avatar);
  }
  function ownerOf(object, name) {
    for (let p = object; p; p = Object.getPrototypeOf(p)) if (Object.prototype.hasOwnProperty.call(p, name)) return p;
  }
  function sync() {
    if (!active) return;
    const current = context();
    syncMatch(current);
    for (const [avatar,job] of swaps) {
      if (!sameTarget(job.target,targetFor(avatar))) cancelSwap(avatar);
    }
    for (const [avatar,job] of restoringMedia) {
      if(avatar.destroyed || avatar.generalCard!==job.card || avatar.seat!==current.selfSeat ||
         current.scene!==job.scene || account(current)!==job.owner) {
        job.request.abort(); restoringMedia.delete(avatar);
      }
    }
    if (avatarScene!==current.scene || avatarAccount!==account(current)) {
      resetPortrait(); failed.clear();
    }
    if (loadingPortrait && !samePortrait(loadingPortrait, portraitOwner(loadingPortrait.avatar))) loadingPortrait = null;
    if (portrait && !samePortrait(portrait, portraitOwner(portrait.avatar))) {
      portrait = null;
      notifyPortrait();
    }
    for (const [gid,pin] of worn) {
      if (pin.avatar.destroyed || pin.seat!==current.selfSeat || requests.get(pin.avatar)!==pin ||
          Number(pin.avatar.generalCard?.CardId)!==gid) worn.delete(gid);
    }
    for (const [gid,form] of formChoices) {
      if (form.seat!==current.selfSeat || ![Number(form.seat.GeneralId),Number(form.seat.General2Id)].includes(gid)) formChoices.delete(gid);
    }
    voiceObserver?.();
    mobile?.watch(current.selfSeat,()=>renderAvatars().map(a=>targetFor(a)),changeForm);
    const avatars = renderAvatars(current);
    syncGear(current);
    for (const avatar of renderedAvatars) {
      checkDisplayed(avatar);
      if (!avatar.destroyed && avatar.seat === current.selfSeat && avatars.includes(avatar)) continue;
      dynamic?.stop(avatar); mobile?.motion?.stop(avatar);
      if (avatar.__xcTenYearFitted) resetFit(avatar);
      renderedAvatars.delete(avatar); requests.delete(avatar);
    }
    if (avatarScene !== current.scene || avatarAccount !== account(current)) {
      dynamic?.reset(); mobile?.motion?.reset();
      for (const records of avatarHooks.values()) for (const release of [...records.values()].reverse()) release();
      avatarHooks.clear(); avatarScene = current.scene; avatarAccount = account(current);
    }
    for (const avatar of avatars) {
      // The class prototype also covers avatars created later in this scene. Each call checks
      // the exact current self seat/CardId; other players never receive this resource override.
      const add = (name, handler, guard = false) => {
        const holder = ownerOf(avatar, name);
        if (!holder) return;
        const records = avatarHooks.get(holder) || new Map();
        if (records.has(name)) return;
        const release = wrap(holder, name, handler, guard);
        if (release) { records.set(name, release); avatarHooks.set(holder, records); }
      };
      add('loadSkin', function (original, args) {
        const target = targetFor(this);
        if (this === hover?.avatar) refreshGear();
        checkDisplayed(this);
        // Seat setup may run before the general exists. Wake voices even on a cached portrait.
        if ((target && !target.row[11]) || olSelections.has(this.generalCard)) voiceObserver?.();
        const player = swapPlayer(target);
        if (player && sameTarget(swaps.get(this)?.target,target)) return;
        const previousSource = player && portraitSource(this);
        cancelSwap(this);
        const shown = displayed.get(this);
        if (player && sameTarget(shown?.target,target) && shown.texture === this.skinTex?.texture &&
            player.mounted(this,target.row)) {
          requests.set(this,target);
          return;
        }
        if (!target) displayed.delete(this);
        if (!player) { dynamic?.stop(this); mobile?.motion?.stop(this); }
        requests.delete(this);
        if (!target && this.__xcTenYearFitted) resetFit(this);
        if (target) {
          renderedAvatars.add(this);
          const url = urls(target.row).big;
          args[0] = url;
          this.__xcTenYearIssuedURLs ||= new Set(); this.__xcTenYearIssuedURLs.add(url);
          requests.set(this, target);
        }
        const swap = player && startSwap(target,player,previousSource);
        const job = beginPortrait(this, target, args);
        if (!job && !target) return original.apply(this, args);
        // UP.loadSkin passes the callback by reference, including for synchronous cache hits.
        const restore = wrap(this, 'loadSkinComplete', function (complete, result) {
          if (job && (loadingPortrait !== job || !samePortrait(job, portraitOwner(this)))) return;
          if (target && (requests.get(this) !== target || !sameTarget(target, targetFor(this)))) return;
          const deliver = () => {
            const value = complete.apply(this, result);
            finishPortrait(job, result[0]);
            return value;
          };
          if (!swap) return deliver();
          if (swaps.get(this) !== swap) return;
          if (!result[0]) { cancelSwap(this); return deliver(); }
          swap.complete = deliver;
          finishSwap(swap);
        }, true);
        try { return original.apply(this, args); }
        catch (error) {
          if (swap && swaps.get(this) === swap) cancelSwap(this);
          if (requests.get(this) === target) requests.delete(this);
          finishPortrait(job, null);
          throw error;
        } finally { restore?.(); }
      });
      add('SetSkin', function (original, args) {
        const target = targetFor(this), row = target?.row;
        if (this===context().scene?.SelfSeatUi?.seatAvatar) releaseOl(this);
        if (!row) {
          cancelSwap(this);
          const result = original.apply(this, args);
          if (this===context().scene?.SelfSeatUi?.seatAvatar) refreshGear();
          return result;
        }
        if (swapPlayer(target)) {
          const value = this.loadSkin(urls(row).big);
          this.skinItemID = Number(args[0]) || 0; this.skinBaseVO = null; this.skinVO = null;
          return value;
        }
        this.skinItemID = Number(args[0]) || 0; this.skinBaseVO = null; this.skinVO = null;
        for (const name of ['clearMaskTween', 'clearTempStaticSkin', 'clearEffect', 'removeSkeleton']) this[name]?.();
        return this.loadSkin(urls(row).big);
      });
      add('loadSkinComplete', function (original, args) {
        const target = targetFor(this), row = target?.row, url = typeof args[1] === 'string' ? args[1] : args[0]?.url;
        const pending = swaps.get(this);
        if (pending && !pending.committing) return;
        if (url && this.__xcTenYearIssuedURLs?.has(url) &&
            !sameTarget(requests.get(this), target)) return;
        if (url && row && url !== urls(row).big) return;
        if (row && !args[0]) {
          requests.delete(this);
          if (row[10]) {
            formChoices.delete(target.gid);
            failed.add(JSON.stringify([account(),target.gid,row[0]]));
            this.__xcTenYearFitted && resetFit(this);
            voiceObserver?.();
          }
          else try { setChoice(Number(this.generalCard?.CardId), null); } catch (_) {}
          log('原生纹理加载失败，恢复OL默认图：' + row[2]);
        }
        if (row?.[10] && !args[0] && this.skinTex?.texture && typeof this.loadDefaultSkin==='function') {
          return this.loadDefaultSkin();
        }
        const result = original.apply(this, args);
        if (!row && this===context().scene?.SelfSeatUi?.seatAvatar) refreshGear();
        if (row && args[0] && sameTarget(target, targetFor(this))) {
          const swap = swaps.get(this);
          if (!swap?.committing) this.removeSkeleton?.();
          fit(this); this.__xcTenYearFitted = true;
          // The seat model can become available during the texture request.
          if (!row[11]) voiceObserver?.();
          displayed.set(this,{target,texture:this.skinTex?.texture});
          if (swap?.committing) mountSwap(swap);
          else showDynamic(this,row);
        }
        return result;
      }, true);
      for (const name of ['removeSkeleton', 'clearSkin', 'Reset', 'destroy', 'SetGray']) add(name, function (original, args) {
        if (name !== 'removeSkeleton') {
          if (swaps.has(this)) requests.delete(this);
          cancelSwap(this);
        }
        if (name === 'clearSkin' || name === 'Reset' || name === 'destroy') {
          releaseOl(this);
          displayed.delete(this);
          if (loadingPortrait?.avatar === this) loadingPortrait = null;
          if (portrait?.avatar === this) portrait = null;
          requests.delete(this);
          renderedAvatars.delete(this);
          if (this.__xcTenYearFitted) resetFit(this);
          if (this === hover?.avatar) {
            if (name === 'destroy') unmountSettings();
            else { hover.pressed = null; hover.gear.visible = false; closeSettings(); }
          }
        }
        if (!swaps.has(this) || swaps.get(this).committing) {
          dynamic?.stop(this); mobile?.motion?.stop(this);
        }
        const result = original.apply(this, args);
        if (name === 'clearSkin' || name === 'Reset' || name === 'destroy') {
          if (context().scene?.SelfSeatUi?.seatAvatar === this) notifyPortrait();
        }
        return result;
      });
      add('ShowSkeleton', function (original, args) {
        const job = swaps.get(this);
        if (job) job.shown = !!args[0];
        const result = original.apply(this, args);
        dynamic?.visible(this, args[0]); mobile?.motion?.visible(this,args[0]);
        if (job?.shown) finishSwap(job);
        return result;
      });
      for (const name of ['ShowType', 'ClearFilter']) add(name, function (original, args) {
        const result = original.apply(this, args), row = avatarChoice(this);
        if (row && this.__xcTenYearFitted) fit(this);
        if (this === hover?.avatar) refreshGear();
        showDynamic(this, row); return result;
      });
    }
  }
  function attach() {
    if (active) return;
    const token=++lifecycle;
    active = true;
    window.addEventListener?.('xc-skin-effects-change',effectsChanged);
    dynamic?.attach(); onSeatReady();
    mobile?.offline?.attach().then(()=>{
      if (active && token===lifecycle) { mediaRevision++; onSeatReady(); }
    });
    log('已启用全表同名合页：' + staticCount + '条静态/' + dynamicCount + '条SK动态候选，选择时验证');
  }
  const restoringMedia=new Map();
  function restoreMobile(avatar) {
    if(!mobile?.online || !avatar || avatar.destroyed)return;
    const c=context(), owner=account(c), seat=c.selfSeat, card=avatar.generalCard, gid=Number(card?.CardId);
    if(!owner || !c.scene || c.scene.destroyed || c.scene.IsViewer || c.scene.IsReplay || c.scene.replayBar ||
       c.scene.SelfSeatUi?.viewer || !seat || seat.IsSelf===false || avatar.seat!==seat ||
       ![Number(seat.GeneralId),Number(seat.General2Id)].includes(gid))return;
    const row=mobile.byId.get(saved[owner]?.[gid]);
    if(!row || mobile.ready(row))return;
    const previous=restoringMedia.get(avatar);
    if(previous && previous.row===row && previous.card===card && previous.scene===c.scene && previous.owner===owner)return;
    previous?.request.abort();
    const job={row,card,scene:c.scene,owner,request:new window.AbortController()};
    restoringMedia.set(avatar,job);
    mobile.validate(row,job.request.signal).then(()=>{
      if(!active || job.request.signal.aborted || avatar.generalCard!==card || avatar.seat!==seat ||
         context().scene!==c.scene || owner!==account() || targetFor(avatar)?.row!==row)return;
      onSeatReady();
    }).catch(e=>{
      if(!job.request.signal.aborted)log('手杀穿戴素材不可用 '+row[0]+' '+e.message);
    }).finally(()=>{if(restoringMedia.get(avatar)===job)restoringMedia.delete(avatar)});
  }
  function onSeatReady() {
    sync();
    for (const avatar of renderAvatars()) {
      restoreMobile(avatar);
      const target = targetFor(avatar), row = target?.row;
      if (row && !sameTarget(requests.get(avatar), target)) {
        if (!swapPlayer(target)) avatar.removeSkeleton?.();
        avatar.loadSkin(urls(row).big);
      } else if (row) {
        if (avatar.__xcTenYearFitted) fit(avatar);
        showDynamic(avatar, row);
      }
      else {dynamic?.stop(avatar); mobile?.motion?.stop(avatar);}
    }
  }
  function detach(restoring) {
    olSelections = new WeakMap();
    for (const avatar of olEditors.keys()) releaseOl(avatar);
    for (const avatar of swaps.keys()) cancelSwap(avatar);
    window.removeEventListener?.('xc-skin-effects-change',effectsChanged);
    endMatch();
    active = false; portrait = loadingPortrait = null; clearForms(); worn.clear();
    for(const job of restoringMedia.values())job.request.abort();
    restoringMedia.clear();
    unmountSettings();
    dynamic?.detach(); mobile?.motion?.reset(); mobile?.clear(); failed.clear();
    for (const cancel of [...pendingImages]) cancel();
    checked.clear();
    for (const view of boundViews) {
      const state = views.get(view); state.disposed = true; cancelView(view);
      for (const release of state.undo.reverse()) release();
      views.delete(view);
    }
    boundViews.clear();
    for (const records of avatarHooks.values()) for (const release of [...records.values()].reverse()) release();
    avatarHooks.clear();
    const c = context(), sameScene = c.scene === avatarScene && account(c) === avatarAccount;
    avatarScene = null; avatarAccount = null;
    for (const avatar of renderedAvatars) {
      const overridden = requests.has(avatar) || avatar.__xcTenYearFitted;
      displayed.delete(avatar);
      requests.delete(avatar);
      resetFit(avatar);
      if (!overridden || !sameScene || avatar.destroyed || avatar.seat !== c.selfSeat ||
          !renderAvatars(c).includes(avatar) || restoring?.(avatar.seat, avatar.generalCard?.CardId)) continue;
      const id = Number(avatar.generalCard?.SkinId ?? avatar.skinItemID) || 0;
      // SetSkin short-circuits for the same ID without the native form argument.
      try {
        if (avatar.SetSkin) avatar.SetSkin(id, c.scene?.SelfSeatUi?.seatX, "", 0, avatar.generalCard?.DySkinType || 1);
        else avatar.QuickSetSkin?.(id);
      } catch (error) { log('恢复原生头像失败 ' + error.message); }
    }
    renderedAvatars.clear();
  }
  // Native OL keeps ownership of loading, motion and the viewport. Remember only
  // the transforms we actually wrote, so a native redraw can replace any field.
  const olEditors = new Map();
  const olMotionNodes = ['skinBigSps','spineSkeleon','skeleton','skeletonBg','skeletonTop'];
  const transformKeys = ['x','y','scaleX','scaleY','rotation'];
  function restoreOlNode(node, record) {
    if (node.destroyed) return;
    for (const key of transformKeys) {
      if (node[key] === record.written[key] && node[key] !== record.base[key]) node[key] = record.base[key];
    }
  }
  function releaseOl(avatar) {
    const editor = olEditors.get(avatar);
    if (!editor) return;
    olEditors.delete(avatar);
    if (settings?.target === editor) closeSettings();
    for (const [node,record] of editor.nodes) restoreOlNode(node,record);
    if (!avatar.destroyed && editor.mask && avatar.scrollRect === editor.mask) avatar.scrollRect = editor.previous;
  }
  function layoutOl(editor) {
    const {avatar,nodes,display} = editor;
    const layers = new Map();
    if (avatar.skinTex && !avatar.skinTex.destroyed) layers.set(avatar.skinTex,'static');
    for (const name of olMotionNodes) {
      const node = avatar[name];
      if (node && !node.destroyed && node.parent === avatar) layers.set(node,'dynamic');
    }
    // Reload preferences when native replaces the artwork, not on every seat scan.
    const texture = avatar.skinTex?.texture;
    const motion = avatar.skinBigSps || avatar.spineSkeleon || avatar.skeleton;
    if (editor.texture!==texture || editor.motion!==motion) {
      editor.texture=texture;
      editor.motion=motion;
      editor.display=displayFor(editor);
    }
    const animated = [...layers.values()].includes('dynamic');
    if (editor.animated !== animated) {
      editor.animated = animated;
      if (settings?.target === editor) renderSettings();
    }
    for (const [node,record] of nodes) {
      if (!layers.has(node)) { restoreOlNode(node,record); nodes.delete(node); }
    }
    const box = avatar.scrollRect || avatar;
    const width = box.width || 146, height = box.height || 172;
    const cx = (avatar.scrollRect?.x || 0)+width/2, cy = (avatar.scrollRect?.y || 0)+height/2;
    for (const [node,kind] of layers) {
      const scale = display[kind]/100, angle = display[kind+'Rotation'];
      const dx = display[kind+'X'], dy = display[kind+'Y'];
      let record = nodes.get(node);
      if (scale===1 && !angle && !dx && !dy) {
        if (record) { restoreOlNode(node,record); nodes.delete(node); }
        continue;
      }
      if (!transformKeys.every(key=>Number.isFinite(node[key]))) continue;
      if (!record) {
        record = {base:{},written:{}};
        nodes.set(node,record);
      }
      const {base,written} = record;
      for (const key of transformKeys) if (node[key] !== written[key]) base[key] = node[key];
      const rad = angle*Math.PI/180, cos = Math.cos(rad), sin = Math.sin(rad);
      const x = base.x-cx, y = base.y-cy;
      const next = {
        x:cx+dx+scale*(x*cos-y*sin), y:cy+dy+scale*(x*sin+y*cos),
        scaleX:base.scaleX*scale, scaleY:base.scaleY*scale, rotation:base.rotation+angle
      };
      for (const key of transformKeys) {
        if (node[key] !== next[key]) node[key] = next[key];
        written[key] = node[key];
      }
    }
    if (nodes.size && !avatar.scrollRect) {
      const Rect = (window.Laya || window.laya)?.Rectangle;
      if (Rect) {
        editor.previous = avatar.scrollRect;
        avatar.scrollRect = editor.mask = new Rect(0,0,width,height);
      }
    } else if (!nodes.size && editor.mask && avatar.scrollRect === editor.mask) {
      avatar.scrollRect = editor.previous;
      editor.mask = null;
    }
  }
  function olEditor(avatar, remote, valid) {
    const c=context(), scene=c.scene, owner=account(c), ui=remote?.ui || scene?.SelfSeatUi;
    const seat=remote?.seat || c.selfSeat, card=avatar?.generalCard;
    const gid=Number(card?.CardId), skin=Number(avatar?.skinItemID);
    if (!active || !owner || !scene || scene.destroyed || scene.IsViewer || scene.IsReplay || scene.replayBar ||
        !ui || ui.viewer || ui.destroyed || !seat || seat.destroyed || !avatar || avatar.destroyed ||
        avatar.skinItemID==null || !card || card.IsShibing || !(gid>0) || gid===65535 || !Number.isSafeInteger(skin) || skin<0 ||
        (remote && (remote.scene!==scene || seat.IsSelf || seat===c.selfSeat)) ||
        (!remote && (avatar.seat!==seat || seat.IsSelf===false || ui.seatAvatar!==avatar ||
          targetFor(avatar) || avatar.__xcTenYearFitted))) return null;
    const id = skin ? 'ol:'+skin : 'ol:default:'+gid;
    let editor = olEditors.get(avatar);
    if (editor && (editor.card!==card || editor.id!==id || editor.scene!==scene || editor.ui!==ui ||
        editor.seat!==seat || editor.owner!==owner || editor.gid!==gid || editor.remote!==!!remote ||
        editor.client!==remote?.client || editor.container!==ui.stateContainer)) {
      releaseOl(avatar); editor=null;
    }
    if (!editor) {
      editor = {ol:true, remote:!!remote,client:remote?.client,avatar,seat,scene,ui,owner,card,gid,id,skin,
        container:ui.stateContainer,nodes:new Map(),display:normalize(displays[id],defaults)};
      olEditors.set(avatar,editor);
    }
    editor.valid = valid;
    layoutOl(editor);
    return editor;
  }
  function syncOtherOl(targets, valid) {
    const keep = new Set();
    for (const t of targets) {
      if (olEditor(t.avatar,t,()=>valid(t))) keep.add(t.avatar);
    }
    for (const [avatar,editor] of olEditors)
      if (editor.remote && !keep.has(avatar)) releaseOl(avatar);
  }
  function openOtherOl(t,valid) {
    const editor = olEditor(t.avatar,t,()=>valid(t));
    if (!editor || !validEditor(editor)) return false;
    openSettings(editor);
    return true;
  }
  function selfEditor() {
    const avatar = context().scene?.SelfSeatUi?.seatAvatar;
    for (const [node,editor] of olEditors)
      if (!editor.remote && node!==avatar) releaseOl(node);
    const external = targetFor();
    const editor = !external && olEditor(avatar);
    if (!editor && !olEditors.get(avatar)?.remote) releaseOl(avatar);
    return external || editor;
  }
  function renderSettings() {
    if (!settings) return;
    const { target, dialog, switchable } = settings;
    const display = displayFor(target);
    const mode = switchable && moving(target) ? 'dynamic' : 'static';
    for (const button of dialog.querySelectorAll('[data-mode]'))
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    for (const group of dialog.querySelectorAll('[data-placement]'))
      group.hidden = target.ol ? group.dataset.placement === 'dynamic' && !target.animated : group.dataset.placement !== mode;
    settings.renderActions?.();
    for (const [key, inputs] of Object.entries(settings.inputs)) {
      inputs.range.value = inputs.number.value = String(display[key]);
      const { min, max } = inputs.range;
      inputs.range.style.setProperty('--fill', (display[key] - min) * 100 / (max - min) + '%');
    }
  }
  function setScales(values) {
    if (!values || Object.keys(values).some(key => !['static', 'dynamic'].includes(key))) return false;
    return setDisplaySettings(values);
  }
  function setDisplaySettings(values, target = selfEditor()) {
    if (!values || !Object.keys(values).length || Object.keys(values).some(key =>
      !Object.prototype.hasOwnProperty.call(defaults, key) || !Number.isFinite(values[key]))) return false;
    return commitDisplay(target, values);
  }
  function validEditor(target) {
    if (target?.ol) {
      const {avatar,scene,seat,card,skin,ui} = target, c=context();
      return active && olEditors.get(avatar)===target && c.scene===scene && account(c)===target.owner &&
        !scene.destroyed && !scene.IsViewer && !scene.IsReplay && !scene.replayBar && !ui.viewer &&
        !seat.destroyed && !avatar.destroyed && !ui.destroyed && avatar.generalCard===card &&
        Number(card.CardId)===target.gid && avatar.skinItemID!=null && Number(avatar.skinItemID)===skin && (target.remote ? target.valid() :
          c.selfSeat===seat && scene.SelfSeatUi===ui && ui.seatAvatar===avatar && !targetFor(avatar));
    }
    return target?.other ? target.other() : sameTarget(target, targetFor());
  }
  function commitDisplay(target, values) {
    if (!validEditor(target)) return false;
    try {
      const next = readTable(DISPLAY_STORAGE);
      if (values) next[target.id] = normalize(values, normalize(next[target.id], target.ol ? defaults : inherited));
      else delete next[target.id];
      storage.setItem(DISPLAY_STORAGE, JSON.stringify(next));
      displays = next;
    } catch (error) {
      log('显示设置保存失败：' + error.message); notify('本地皮肤显示设置保存失败，保留原设置');
      settings?.message('保存失败，保留原设置', true); renderSettings(); return false;
    }
    if (target.ol) {
      target.display=displayFor(target);
      layoutOl(target);
    } else if (target.other) {
      target.apply();
      target.redraw();
    } else {
      if (target.avatar.__xcTenYearFitted) fit(target.avatar);
      applyDynamicSettings(target);
    }
    settings?.message('已保存'); renderSettings(); return true;
  }
  // Keep the button inside the native hover ancestry, outside both transformed art layers.
  function createGear(Laya) {
    const gear = new Laya.Sprite();
    gear.name = 'xcTenYearSeatGear'; gear.size(24, 24);
    gear.mouseEnabled = true; gear.visible = false;
    const ink = '#ffe1a3', bg = '#30251c', teeth = [];
    for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16, radius = i % 4 < 2 ? 9 : 7;
      teeth.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    gear.graphics.drawCircle(12, 12, 11, bg, ink, 1);
    gear.graphics.drawPoly(12, 12, teeth, ink);
    gear.graphics.drawCircle(12, 12, 3.5, bg);
    return gear;
  }
  function refreshGear() {
    const target = selfEditor();
    if (settings && (!validEditor(settings.target) || !settings.dialog.isConnected)) closeSettings();
    if (!hover || hover.gear.destroyed) return;
    const { container, gear, avatar, ui } = hover;
    gear.visible = false;
    if (!hover.inside || !target || target.avatar !== avatar || target.ui !== ui || target.container !== container ||
        target.scene !== hover.scene || target.owner !== hover.owner || target.seat !== hover.seat ||
        container.visible === false || avatar.visible === false || ui.otherTopManager?.playerNameTxt?.visible === false) return;
    const box = avatar.scrollRect || avatar;
    // OL scales the avatar but resizes the hit container. Laya.toParentPoint
    // subtracts scrollRect.x after scaling, so use the visible box in its parent.
    if (!avatar.parent || !container.parent) return;
    const corner = new hover.Laya.Point(avatar.x + (box.width - avatar.pivotX) * avatar.scaleX,
      avatar.y + (box.height - avatar.pivotY) * avatar.scaleY);
    const pos = container.globalToLocal(avatar.parent.localToGlobal(corner));
    if (!(pos.x >= 28 && pos.y >= 28)) return;
    gear.pos(Math.round(pos.x) - 28, Math.round(pos.y) - 28);
    gear.visible = true;
  }
  function unmountSettings() {
    closeSettings();
    if (!hover) return;
    const old = hover; hover = null;
    for (const [node, type, handler] of old.listeners) if (!node.destroyed) node.off(type, old, handler);
    old.releaseDispatch?.();
    if (!old.gear.destroyed) old.gear.destroy(true);
  }
  function syncGear(c) {
    const ui = c.scene?.SelfSeatUi, container = ui?.stateContainer, avatar = ui?.seatAvatar;
    const Laya = window.Laya || window.laya;
    if (hover && (hover.scene !== c.scene || hover.ui !== ui || hover.container !== container ||
        hover.avatar !== avatar || hover.seat !== c.selfSeat || hover.owner !== account(c) ||
        container?.destroyed || avatar?.destroyed || hover.gear.destroyed || hover.gear.parent !== container)) unmountSettings();
    if (!hover && container?.on && !container.destroyed && avatar && !avatar.destroyed && avatar.seat === c.selfSeat &&
        c.selfSeat && Laya?.Sprite && Laya.Point && Laya.Event) {
      const gear = createGear(Laya), E = Laya.Event;
      const binding = hover = { scene: c.scene, ui, container, avatar, owner: account(c), seat: c.selfSeat,
        gear, Laya, inside: ui.otherTopManager?.playerNameTxt?.visible === true, listeners: [] };
      const listen = (node, type, fn) => {
        const handler = event => { if (hover === binding) fn(event); };
        binding.listeners.push([node, type, handler]); node.on(type, binding, handler);
      };
      container.addChild(gear);
      listen(container, E.ROLL_OVER, () => { binding.inside = true; refreshGear(); });
      listen(container, E.ROLL_OUT, () => { binding.inside = false; gear.visible = false; });
      // Laya sends a cross-target click directly to the common ancestor, bypassing
      // the gear. Filter only the same release's synthetic click on this container.
      let downOnGear = false, crossed = null;
      binding.releaseDispatch = wrap(container, 'event', function (dispatch, args) {
        const [type, event] = args;
        if (type === E.MOUSE_DOWN) { downOnGear = false; crossed = null; binding.pressed = null; }
        if (type === E.MOUSE_UP) {
          crossed = downOnGear ? event : null;
          downOnGear = false; binding.pressed = null;
        }
        if (crossed && crossed === event && (type === E.CLICK || type === E.DOUBLE_CLICK)) {
          event.stopPropagation(); return false;
        }
        return dispatch.apply(this, args);
      });
      listen(gear, E.MOUSE_DOWN, event => {
        event.stopPropagation(); downOnGear = true; crossed = null; binding.pressed = selfEditor();
      });
      listen(gear, E.MOUSE_UP, event => {
        event.stopPropagation(); crossed = downOnGear ? null : event; downOnGear = false;
      });
      if (E.DOUBLE_CLICK) listen(gear, E.DOUBLE_CLICK, event => event.stopPropagation());
      listen(gear, E.CLICK, event => {
        event.stopPropagation();
        const pressed = binding.pressed; binding.pressed = null;
        refreshGear();
        if (gear.visible && validEditor(pressed)) openSettings(pressed);
      });
    }
    refreshGear();
  }
  function closeSettings() {
    const old = settings;
    settings = null;
    old?.dialog.remove();
  }
  // Keep the gear self-contained: this dialog also opens before the main settings grid exists.
  const panelCss = `
    #xcTenYearScaleDialog{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483646;pointer-events:auto;
      width:406px;max-width:calc(100vw - 24px);max-height:calc(100vh - 28px);display:flex;flex-direction:column;overflow:hidden;
      background:#201d19;color:#f3e7ce;border:1px solid #947745;border-radius:10px;box-shadow:0 12px 42px #000a;font:14px/1.5 "Microsoft YaHei",sans-serif}
    #xcTenYearScaleDialog:focus{outline:none}
    #xcTenYearScaleDialog,#xcTenYearScaleDialog *{box-sizing:border-box}
    #xcTenYearScaleDialog [hidden]{display:none!important}
    #xcTenYearScaleDialog header,#xcTenYearScaleDialog footer,#xcTenYearScaleDialog .xc-skin-line{display:flex;align-items:center;justify-content:space-between;gap:10px}
    #xcTenYearScaleDialog header,#xcTenYearScaleDialog footer{flex:none;background:#29241d;padding:12px 18px}
    #xcTenYearScaleDialog header{border-bottom:1px solid #94774566;color:#f2de9c;font-size:16px;letter-spacing:1px}
    #xcTenYearScaleDialog footer{border-top:1px solid #94774566}
    #xcTenYearScaleDialog .xc-skin-body{overflow:auto;overscroll-behavior:contain;min-height:0;padding:14px 18px 16px;scrollbar-width:thin;scrollbar-color:#79603e #201d19}
    #xcTenYearScaleDialog .xc-skin-body::-webkit-scrollbar{width:6px}
    #xcTenYearScaleDialog .xc-skin-body::-webkit-scrollbar-thumb{background:#79603e;border-radius:3px}
    #xcTenYearScaleDialog .xc-skin-source{flex:none;color:#f2de9c;font-size:12px;padding:2px 8px;background:#473922;border-radius:4px}
    #xcTenYearScaleDialog .xc-skin-name{flex:1;overflow-wrap:anywhere;font-size:13px}
    #xcTenYearScaleDialog .xc-skin-mode{margin-top:14px}
    #xcTenYearScaleDialog .xc-skin-options{display:flex;border:1px solid #947745;border-radius:6px;overflow:hidden}
    #xcTenYearScaleDialog button,#xcTenYearScaleDialog select,#xcTenYearScaleDialog input[type=number]{font:inherit;font-size:13px;color:inherit;background:#312a21;border:1px solid #947745;border-radius:5px;padding:5px 10px;cursor:pointer}
    #xcTenYearScaleDialog button{white-space:nowrap}
    #xcTenYearScaleDialog [data-close]{font:22px/26px Arial;width:28px;padding:0;background:transparent;border-color:transparent}
    #xcTenYearScaleDialog [data-mode]{border:0;border-radius:0;padding:5px 20px}
    #xcTenYearScaleDialog button:hover{background:#53412a}
    #xcTenYearScaleDialog button:focus-visible,#xcTenYearScaleDialog input:focus-visible,#xcTenYearScaleDialog select:focus-visible{outline:2px solid #e6bc78;outline-offset:-2px}
    #xcTenYearScaleDialog [aria-pressed=true]{background:#ebca88;color:#2b2116;font-weight:bold}
    #xcTenYearScaleDialog section{border-top:1px solid #94774566;padding-top:13px;margin-top:14px;display:grid;gap:10px}
    #xcTenYearScaleDialog section strong{font-size:13px;color:#f2de9c}
    #xcTenYearScaleDialog .xc-skin-field{display:grid;grid-template-columns:56px minmax(42px,1fr) 62px 17px;align-items:center;gap:8px;font-size:13px}
    #xcTenYearScaleDialog input[type=range]{appearance:none;-webkit-appearance:none;min-width:0;width:100%;height:5px;margin:0;border:0;border-radius:3px;background:linear-gradient(to right,#d9b26c var(--fill),#544a3d var(--fill));cursor:pointer}
    #xcTenYearScaleDialog input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;background:#f5d797;border-radius:50%;box-shadow:0 0 0 2px #2f281e}
    #xcTenYearScaleDialog input[type=number]{min-width:0;width:100%;padding:4px 3px;background:#191612;border-color:#706043;text-align:center;cursor:text;font-variant-numeric:tabular-nums}
    #xcTenYearScaleDialog small,#xcTenYearScaleDialog .xc-skin-field span{color:#c5bdad;font-size:12px}
    #xcTenYearScaleDialog [role=status][data-error]{color:#ffa594}
    #xcTenYearScaleDialog label.xc-skin-line{font-size:13px}
    #xcTenYearScaleDialog select{min-width:0;max-width:65%;flex:1;padding:5px 7px;text-overflow:ellipsis}
    #xcTenYearScaleDialog .xc-skin-actions{display:flex;gap:8px}
    #xcTenYearScaleDialog .xc-skin-actions button{flex:1}
    @media(max-width:360px){#xcTenYearScaleDialog .xc-skin-body,#xcTenYearScaleDialog header,#xcTenYearScaleDialog footer{padding:10px 12px}
      #xcTenYearScaleDialog .xc-skin-field{gap:5px;grid-template-columns:54px minmax(34px,1fr) 54px 16px}}
  `;
  function openSettings(target) {
    const document = window.document;
    if (!document?.body || !validEditor(target)) return;
    if (settings?.dialog.isConnected && (target.other || target.ol ? target === settings.target : sameTarget(target, settings.target))) {
      renderSettings(); settings.dialog.focus({ preventScroll: true }); return;
    }
    closeSettings();
    const dialog = document.createElement('div');
    dialog.id = 'xcTenYearScaleDialog'; dialog.tabIndex = -1;
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-labelledby', 'xcTenYearScaleTitle');
    dialog.innerHTML = `<style>${panelCss}</style>
      <header><strong id="xcTenYearScaleTitle">本地皮肤设置</strong><button type="button" data-close aria-label="关闭皮肤设置">×</button></header>
      <div class="xc-skin-body">
        <div class="xc-skin-line"><span class="xc-skin-source"></span><span class="xc-skin-name"></span></div>
        <div class="xc-skin-line xc-skin-mode">播放模式<div class="xc-skin-options" role="group" aria-label="播放模式">
          <button type="button" data-mode="static">静态</button><button type="button" data-mode="dynamic">动态</button>
        </div></div>
      </div>
      <footer><small role="status" aria-live="polite">更改自动保存</small><button type="button" data-reset>恢复默认显示</button></footer>`;
    const body = dialog.querySelector('.xc-skin-body'), status = dialog.querySelector('[role=status]');
    if (target.ol) {
      target.display=displayFor(target);
      layoutOl(target);
    }
    body.querySelector('.xc-skin-source').textContent = target.ol ? 'OL' : target.row[10] ? '手杀' : '十周年';
    body.querySelector('.xc-skin-name').textContent = target.ol ?
      (target.skin ? (target.avatar.skinBaseVO?.skinname || '原生皮肤')+' · ID '+target.skin :
        '经典形象 · '+(target.card.CardName || target.gid)) : target.row[2].replace(/^动态·/, '') + ' · ID ' + target.id;
    const switchable = !target.ol && canSwitchMotion(target.row);
    if (!switchable) body.querySelector('.xc-skin-mode').remove();
    function message(text, error = false) {
      status.textContent = text;
      status.toggleAttribute('data-error', error);
    }
    const owner = settings = { target, dialog, inputs: {}, switchable, message };
    let replayId = 0;
    const live = () => {
      if (settings !== owner) return false;
      if (dialog.isConnected && validEditor(target)) return true;
      closeSettings(); return false;
    };
    for (const button of dialog.querySelectorAll('[data-mode]')) {
      button.addEventListener('click', () => {
        if (!live()) return;
        const enabled = button.dataset.mode === 'dynamic';
        if (enabled === moving(target)) return;
        try { saveMotion(target, enabled); }
        catch (error) {
          log('播放模式保存失败 ' + error.message);
          message('保存失败，保留原模式', true); return;
        }
        replayId++;
        if (target.other) target.restart();
        else if (enabled) enableMotion(target);
        else showDynamic(target.avatar, target.row);
        renderSettings(); message('已保存');
      });
    }
    dialog.querySelector('[data-close]').addEventListener('click', () => { if (live()) closeSettings(); });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape' && live()) { event.stopPropagation(); closeSettings(); }
    });
    const placements = [['static', '静态皮肤'], ['dynamic', '动态皮肤']];
    if (target.ol) placements.reverse();
    for (const [kind, title] of placements) {
      const section = document.createElement('section');
      section.dataset.placement = kind;
      section.innerHTML = '<strong>' + title + '</strong>';
      for (const [key, text, min, max, step, unit] of [[kind, '缩放', 50, 200, 5, '%'],
        [kind + 'X', '水平平移', -200, 200, 1, 'px'], [kind + 'Y', '垂直平移', -200, 200, 1, 'px'],
        [kind + 'Rotation', '旋转', -180, 180, 1, '°']]) {
        const row = document.createElement('div'); row.className = 'xc-skin-field';
        const label = document.createElement('label'); label.textContent = text;
        label.htmlFor = 'xcTenYearScale-' + key;
        const range = document.createElement('input'), number = document.createElement('input');
        range.type = 'range'; number.type = 'number';
        range.id = label.htmlFor; number.id = range.id + '-number';
        for (const input of [range, number]) { input.min = String(min); input.max = String(max); input.step = String(step); input.setAttribute('aria-label', title + text); }
        const suffix = document.createElement('span'); suffix.textContent = unit;
        owner.inputs[key] = { range, number };
        range.addEventListener('input', () => { if (live()) setDisplaySettings({ [key]: Number(range.value) }, target); });
        number.addEventListener('change', () => {
          if (!live()) return;
          if (number.value.trim() && Number.isFinite(number.valueAsNumber)) setDisplaySettings({ [key]: number.valueAsNumber }, target);
          else renderSettings();
        });
        row.append(label, range, number, suffix); section.appendChild(row);
      }
      const hint = document.createElement('small');
      hint.textContent = '平移正值向右、向下，旋转正值为顺时针。露角时可手动放大。';
      section.appendChild(hint); body.appendChild(section);
    }
    async function replay() {
      if (!live() || !moving(target)) return;
      if (effectsBlocked()) { message('皮肤特效已屏蔽'); return; }
      if (swaps.has(target.avatar)) { message('正在准备新皮肤'); return; }
      const id = ++replayId;
      stopEntrance(target.avatar);
      message('正在准备入场');
      const ok = await playEntrance(target);
      if (id === replayId && live() && moving(target))
        message(effectsBlocked() ? '皮肤特效已屏蔽' : ok ? '已播放入场' : '当前入场动作不可用');
    }
    function introChanged(mode) {
      replayId++;
      stopEntrance(target.avatar);
      if (target.other) { if (mode === 'enter') target.restart(); return; }
      if (mode === 'enter') {
        entrances.delete(slotOf(target));
        const job = swaps.get(target.avatar);
        if (job) job.ready = entranceReady(target);
        else showDynamic(target.avatar,target.row);
      }
    }
    if (!target.ol && target.row[10]) owner.renderActions = mobile.settings(body, target, live, target.change || changeForm, patch => {
      if (patch.mode) introChanged(patch.mode);
      else if (!target.other && 'skill' in patch) sync();
    }, message, replay);
    else if (switchable && target.row[9]?.enter) {
      const section = document.createElement('section');
      section.innerHTML = `<div class="xc-skin-line"><span>十周年动态</span><select aria-label="十周年动态">
        <option value="idle">动态待机</option><option value="enter">入场后待机</option>
      </select><button type="button" data-play-enter>播放入场</button></div>`;
      body.insertBefore(section,body.querySelector('[data-placement]'));
      const select = section.querySelector('select');
      owner.renderActions = () => { section.hidden = !moving(target); select.value = introMode(target); };
      select.onchange = () => {
        if (!live() || !moving(target)) return;
        try { saveTenYearIntro(target,select.value); }
        catch (error) {
          log('入场设置保存失败 ' + error.message);
          owner.renderActions(); message('保存失败，保留原设置',true); return;
        }
        message('已保存'); introChanged(select.value);
      };
      section.querySelector('button').onclick = replay;
    }
    dialog.querySelector('[data-reset]').addEventListener('click', () => {
      if (live() && commitDisplay(target, null)) message('已恢复默认显示');
    });
    document.body.appendChild(dialog);
    renderSettings(); dialog.focus({ preventScroll: true });
  }
  // Skin owner version for a displayed OL skin, reused by self and other-seat name-follow.
  function skinSource(generalID, skinID) {
    if (!(skinID > 0)) return null;
    const vo = getSkin(skinID);
    if (!vo || Number(vo.skinID) !== skinID) return null;
    const source = generals.get(Number(vo.generalID)), owner = generals.get(Number(generalID));
    return source?.label && owner && source.family === owner.family
      ? { label: source.label, family: source.family } : null;
  }
  function familyOf(gid) { return generals.get(Number(gid))?.family || ""; }
  const importMedia=mobile?.offline ? done=>{
    const token=lifecycle;
    mobile.offline.choose(()=>{
      if (active && token===lifecycle) { mediaRevision++; onSeatReady(); done(); }
    });
  } : null;
  function seatVoiceSource(gid, row, label) {
    if (!active || !row || row[11] || !label) return null;
    const key = String(row[0]), latest = rowFor(key);
    if (!latest || sourceLabel(gid, latest, label) !== label) return null;
    return {key, label, revision:latest[10] ? mediaRevision : tenVoiceRevision};
  }
  return { syncOtherOl, openOtherOl, bindSeatPreview, seatVoiceSource, seatSourceRevision, seatSource, seatMotion, attach, detach, updateCatalog, catalogSnapshot, sync, onSeatReady, importMedia, bindView, cancelView, fixItems, entries, pages, urls, validate, observeVoice,
    unmountSettings, setScales, getScales: () => {
      const { static, dynamic } = displayFor(selfEditor()); return { static, dynamic };
    },
    setDisplaySettings, getDisplaySettings: () => displayFor(selfEditor()), resetDisplaySettings: () => commitDisplay(selfEditor(), null),
    portraitSource, resetPortrait, endMatch, label: gid => generals.get(Number(gid))?.label, skinSource, familyOf,
    voiceParent: key => formParents.get(String(key)), voiceSource, olVoice, choice: gid => choice(gid), status: () => ({ active, staticRecords: staticCount,
      dynamicRecords: dynamicCount, dynamic: dynamic?.status(), avatarOwners: avatarHooks.size }) };
};
