# 十周年冥赵云卡面与 OL 特效迁移分析

核验日期：2026-12-12（北京时间）。第1～9节保存前期官方配置、客户端明文、素材与接入设计依据；当时仅分析。后续已按第10节完成M01～M11的实现、验证与实际环境同步，版本保持1.0.23；用户已确认红边游戏内可见，M12完整组合验收待完成，追加面板调整见10.7。最新状态以第10节为准。

## 1. 结论与证据等级

**能检索到冥赵云，也能取得其特殊卡面相关资源。冥将的手牌红色流光效果有迁移到 OL 卡面的可行路径，其中序列帧路线已经通过 OL 原生切图方法的离线验证。** 尚未接入 OL 游戏，不能把素材下载、切帧或骨骼解析通过表述为游戏内效果已验收。

“卡面”在此涉及三个不同的显示对象，后续应按目标选择资源：

| 显示对象 | 已核实的链路 | 对 OL 的意义 |
|---|---|---|
| 冥赵云武将牌、立绘 | 武将 `2561` → 经典形象或镇狱冥王 → `SkinColorful` 四形态 → 静态图/动态目录 | 是武将皮肤资源，可以读取；不会因此自动改变杀、闪等游戏牌 |
| 冥将手牌、出牌区的红色流光边框 | `CardUIContainer/出牌区 → NormalCardUi.PlayDomainEffect` | 适合作为 OL 原始、猫猫、塔罗卡面上方的独立视觉层 |
| 镇狱冥王的炫彩受伤、阵亡效果 | 专用通知 → 目标座位 `TableSeatUI` → `shoushang/zhenwang` | 原生挂在座位层，迁移到 OL 卡牌时需要重新设计触发和挂载位置 |

格式核验分为三档：14 张 PNG 已完整解码检查；OL 原生方法对真实帧图像素切出 50 帧并通过循环/清理检查；官方 OL Spine 4.0 内核对领域、受伤、阵亡及一份待机骨骼完成解析与动画状态更新。上述后两档使用隔离依赖，没有执行 GPU 绘制、真实页面挂载或账号协议。

同日后续按现有工程代码补充的接入准备见第9节：包含单订阅适配器、Flat绘制、手牌排序重绘、素材桥和打包校验的实际缺口，以及拟议接口、文件变更和分阶段验收。第9节为实施前设计，相关新模块、接口及开关尚未创建。

**执行入口：第10节“迁移任务列表与执行记录”**。该节统一维护任务顺序、依赖、状态、验收证据和下一项；第1～9节的“未实施”“未来”等表述均是前期调查/设计时点，不替代当前已实现并同步、待真实游戏验收的状态。

## 2. 冥赵云的配置身份与检索方法

2026-12-12 定向取得的十周年 [Config.sgs](https://web.sanguosha.com/10/pc/res/config/Config.sgs) 含 153 个成员。沿既有十周年 `resc/CtrUtil` 方法，仅解出本调查涉及的 7 份配置；没有套用 OL 普通 AES 参数。

| 来源 | 本次命中 |
|---|---|
| `GeneralCards.Character` | `CharacterId=2561, Name=冥赵云, exType=106, country=22, hp=5` |
| `GameGeneralConfig.GeneralConf` | `GeneralID=2561, GeneralName=赵云, NamePrefix=[冥], ExType=106, GeneralCountry=22, Domain=3` |
| 同行搜索字段 | `Searchkey=冥赵云*冥`，配置售卖起点 `2026-12-05 00:00:00`；不是账号拥有状态 |
| `Skills.SpellDesc` | `2883=惩魄/ChengPo`、`2884=冥袭/MingXi`、`2885=黯击/MZYAnJi` |
| `GameItemConfig.ItemConf` | 武将物品 `4025610`；皮肤物品另见下表 |

完整名优先查 `Character.Name` 或 `GeneralConf.NamePrefix + GeneralName`。只在 `GeneralConf.GeneralName` 中精确找“冥赵云”会漏掉，因为该列保存的是“赵云”。武将 `2561` 与另一个同号技能 `MiYi/2561` 不可混淆。

本次全表为 `Character=2779`、`GeneralConf=2768`、`SkinConf=5474`、`SkinSpineConf=226`、`SkinColorful=8`。旧 11 月快照中没有冥赵云的完整名记录；当前工程 `ten-year-static-catalog.js`、`ten-year-dynamic-catalog.js` 也未命中冥赵云或完整武将 ID `2561`。这些是对已保存资料的查询结果，本次没有更新目录，也没有调查当前游戏面板是否展示该项。

全表再按 `GeneralCountry=22` 或 `NamePrefix` 含“冥”筛选，只得到冥赵云这一项，结果保存在 `ming-generals.json`。下文“冥将共用效果”是从原生判断条件确认的类别链路，不表示已对未出现在本快照中的其他冥武将逐个验收。

## 3. 武将特殊卡面：镇狱冥王的四形态

### 3.1 基础条目和官方动静关系

| 名称 | SkinID / Resource | 物品 ID | 关键字段 |
|---|---:|---:|---|
| 经典形象 | `1256101` | `125610100` | `SkinGradeType=1, IsBanner=1` |
| 镇狱冥王·静态 | `6256101` | `625610100` | `SkinGradeType=6, IsBanner=1`，画师 Make |
| 镇狱冥王·动态 | `8256101` | `825610100` | `SkinGradeType=8, ShowFrame=1, DynamicStandbySkel=1` |

静态物品 `625610100.RelationSkinItemID=825610100`，并有 `IsColorfulSkin=1, ColorfulForms=[1,2,3]`。这是官方动静配对依据。动态条目的 `BigResource=6256101`；形态的大图资源还应读取下面的 `SkinColorful.BigResource`，不能只取这个基础值。

### 3.2 四形态不全在 SkinConf 主表

`GeneralSkinInfoConfig.SkinColorful` 的 8 行均属于 `BaseSkinID=6256101`：

| ShowIdx | 配置形态名 | 静态 ColorFulSkinID / BigResource | 动态 ColorFulSkinID |
|---:|---|---:|---:|
| 0 | 默认，配置未填形态名 | `6256101` | `8256101` |
| 1 | 雷 | `6256102` | `8256102` |
| 2 | 火 | `6256103` | `8256103` |
| 3 | 冰 | `6256104` | `8256104` |

本快照的 `SkinConf` 中与武将 `2561` 关联的只有上述三个基础皮肤记录，彩色子形态另存在 `SkinColorful`。只扫描 `SkinConf.RelationGeneralID` 会遗漏子形态资源。表中编号虽然连续，程序应查询配置，不把加减编号当作通用规则。

已核实的原生链：

```text
GeneralSkinInfoConfiger.ParseConfig
  → SkinColorful 按 ConfID 存入 colorfulSkinDic
  → GetColorfulSkinVOByShowIdx(BaseSkinID, ShowIdx, IsDynamic)
  → ColorFulSkinID / BigResource
  → GeneralSkinAvatar / GeneralAvatarSprite / GeneralSkinBagBigView
```

`GeneralSkinBaseVO` 维护物品侧 `IsColorfulSkin/ColorfulForms/SelectedForm/UseDynamic`；`GeneralCard.SetSkinInfo` 保存局内 `skinForm/skinFormUseDynamic`。动态物品先通过官方配对返回静态基础皮肤，再查询 `BaseSkinID=6256101`。直接用动态号 `8256101` 查这张表会返回空，已用原生查询方法核对。

选肤界面 `NSGeneralSkinInfoListViewMultiFormUI.onClickColorfulBtn → COLORFUL_CHANGE` 管形态选择；座位 `GeneralAvatarSprite.SetSkin(itemID, form, formUseDynamic)` 分别计算静态和动态形态资源。它们属于外观选择链，不是惩魄/冥袭技能每次发动时自动换色的证据。

### 3.3 已下载的卡面链接

以下链接均定向 GET 为有效 PNG，四形态大图均为 **1600×900**，对应座位图均为 **229×270**：

| 形态 | 全幅大图 | 座位武将牌 |
|---|---|---|
| 默认 | [6256101.png](https://web.sanguosha.com/10/pc/res/assets/runtime/general/maxBig/6256101.png?v=7b610448) | [座位图](https://web.sanguosha.com/10/pc/res/assets/runtime/general/seat/static/6256101.png?v=35f0b72c) |
| 雷 | [6256102.png](https://web.sanguosha.com/10/pc/res/assets/runtime/general/maxBig/6256102.png?v=16f6d431) | [座位图](https://web.sanguosha.com/10/pc/res/assets/runtime/general/seat/static/6256102.png?v=c2ae401a) |
| 火 | [6256103.png](https://web.sanguosha.com/10/pc/res/assets/runtime/general/maxBig/6256103.png?v=7208756f) | [座位图](https://web.sanguosha.com/10/pc/res/assets/runtime/general/seat/static/6256103.png?v=bb6b210e) |
| 冰 | [6256104.png](https://web.sanguosha.com/10/pc/res/assets/runtime/general/maxBig/6256104.png?v=d8d06c38) | [座位图](https://web.sanguosha.com/10/pc/res/assets/runtime/general/seat/static/6256104.png?v=57879cd4) |

另已取得 [经典形象 big/static/1256101.png](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/static/1256101.png?v=381334c4)，尺寸 876×632。不同目录用途不同，不能用 maxBig 尺寸替代座位图裁切依据。

动态路径由 `GetSkinSpineResourcePath` 拼成 `res/assets/runtime/general/big/dynamic/<ColorFulSkinID>/`。基态 `8256101/daiji.skel` 为 Spine **4.0.56**，其 atlas 实际引用 4 张贴图；资源 version 清单未列出其中的 `daiji_4.png`，本次没有抓取这组大图的全部贴图。座位 `daiji2.sk` 则为 **LAYAANIMATION:1.6.0**，匹配 PNG 为 1899×1899，两者均已下载。

`ShowFrame` 座位分支用 `SmallStandByAnimateInfos` 或默认 `daiji2.sk`；基态另配置 daiji2/daiji3 轮播和 daiji6 入场。彩色子形态不能一律套用基态全部动作：本快照 `SkinSpineConf` 只提供 `1256101/6256101/8256101` 三个相关基础项，`GetSkinSpineById` 没有自动把子形态转回基础号的通用回退。完整动作和各形态播放仍需另行核验。

## 4. 游戏牌特殊效果：冥将领域红边

### 4.1 真正的入口与触发条件

```text
GameGeneralConfig.GeneralConf[2561]
  → GeneralInfo.country=22（KITMing）、Domain=3
  → CardUIContainer.IsInDomain()
  → DrawCard / AddMuniuCard / 虚拟牌建立 / UpdateDomainCardEffect
  → NormalCardUi.PlayDomainEffect()
```

`IsInDomain()` 实际检查当前容器座位的主将配置 `country==KITMing && Domain>0`。因此本人手牌边框不是“必须先收到领域状态值大于零”的同义条件，也不按 `2561` 硬编码；其他符合条件的冥将可以共用。`UpdateDomainCardEffect` 刷新 `cardUis/muniuCardUis`，虚拟牌则在建立入口单独处理。`SeatStateDomain.Value` 变化、断线重连、本人座位牌恢复可触发刷新。

出牌区另有门槛：其 `AddCard` 检查来源座位 `DATA_DOMAIN.Opened`，并核对手牌/装备到出牌区、到技能区等移动场景；它与手牌容器的配置检查不是同一条件。迁移时不能只复刻其中一处，就宣称全部牌区和所有领域交互一致。

普通插画仍经 `Card.FaceRes → RES.GetRes → bmpFace.texture` 绘制。`PlayDomainEffect` 新增独立动画层，没有改牌名、花色、点数或 `FaceRes`。`Cards.SpecialCards` 的 5 组配置也没有武将 `2561`，不应将它当成此红边的来源。

### 4.2 资源已完整取得

| 分支 | 官方资源 | 实测 |
|---|---|---|
| Flat 绘制的序列帧 | [ming_shoupai_frames.png](https://web.sanguosha.com/10/pc/res/assets/animate/game/ming_shoupai_frames.png) | 525203 字节，1800×900，10列×5行，共50帧，每帧180×180 |
| 骨骼 | [ming_shoupai.skel](https://web.sanguosha.com/10/pc/res/assets/animate/game/ming_shoupai.skel) | 6756 字节，Spine 4.0.56 |
| 骨骼图集 | [ming_shoupai.atlas](https://web.sanguosha.com/10/pc/res/assets/animate/game/ming_shoupai.atlas) | 4228 字节，63个 region，含旋转子图 |
| 骨骼贴图 | [ming_shoupai.png](https://web.sanguosha.com/10/pc/res/assets/animate/game/ming_shoupai.png) | 878361 字节，2048×1024 |

50 张帧的 RGBA 内容均不同，中心像素 Alpha 均为 0；目视为红橙色流光边框，适合覆盖在牌面外沿。两条路线不是同一张 PNG：`ming_shoupai.png` 是骨骼碎片图集，不能直接当成50帧序列图。

Flat 分支使用 `SgsFlatFrameAnimate(50)`、180×180切帧，`Laya.timer.frameLoop(2)` 更新；位置 `(-39,-16)`，显示尺寸为当前牌宽+78、牌高+32。非 Flat 分支播放 `.skel` 的 `play` 循环，按当前尺寸相对于 `CardSize.MAX_SIZE` 缩放并居中。十周年 `NORMAL_SIZE=100×141, MAX_SIZE=110×155`，这些常量不能直接当成 OL 布局。

`ClearDomainAnimate → Stop/销毁动画`，并由 `NormalCardUi.Clear` 收尾，防止对象池复用时旧牌的边框留到新牌。

## 5. 炫彩受伤、阵亡与专属入场

动态 `SkinColorful` 行另有 `HaveHurtCardEffect=1, HurtEffSpine=shoushang, DeadEffSpine=zhenwang`。当前明文的实际处理以专用通知和后两个资源字段为准，没有找到直接读取 `HaveHurtCardEffect` 的调用，不能单凭该布尔值断定效果已触发。

```text
TableGameManager.onCXuanCaiSkinHurtCardEffectEventNotify
  → useCardSeatId / effectSeatId / useCardSkinId / useCardSkinForm / useCardSkinFormusedynamic
  → effectSeatId 对应 TableSeatUI.SetXuanCaiSkinHurtEffect
  → GetColorfulSkinVOByShowIdx → HurtEffSpine
  → general/big/dynamic/<ColorFulSkinID>/shoushang.skel
```

`useCardSkinId<=0` 清除相应来源；目标已阵亡或正在播放阵亡效果时不启动受伤循环。`playXuanCaiDeadEffect` 根据阵亡通知中的 `MurSeatID` 查击杀者皮肤/形态，再在当前座位播放 `zhenwang`。这说明资源目录跟随来源外观，不是受伤者自己的皮肤目录。

已抓取基态 `8256101` 的 `shoushang.skel/.atlas/.png` 和 `zhenwang.skel/.atlas/.png`，两张贴图均为2048×2048。原生挂到座位 `effectSprite`，位置 `(124,145)`；受伤按 `play` 循环，阵亡单次播放并在完成后销毁。`xuanCaiEffDic` 按来源座位保存效果，`clearXuanCaiHurtData` 统一清理。其他雷/火/冰目录的这组效果未逐套下载。

相关原始链接：[受伤骨骼](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/8256101/shoushang.skel)、[受伤图集](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/8256101/shoushang.atlas)、[受伤贴图](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/8256101/shoushang.png)；[阵亡骨骼](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/8256101/zhenwang.skel)、[阵亡图集](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/8256101/zhenwang.atlas)、[阵亡贴图](https://web.sanguosha.com/10/pc/res/assets/runtime/general/big/dynamic/8256101/zhenwang.png)。

经典形象也配置专属 `GameEnterAnimateInfo/GameSeatAnimateInfo/GameSkillAnimateInfo`，已取得 `1256101/dengchang.skel`、`luozuo.skel`、`jineng.skel` 三份骨骼，但未下载其完整依赖。它们分别经 `TopUILayer` 的入场、落座、技能链播放，与游戏牌红边独立。

## 6. 冥将特效应用到 OL 卡面的可行性

### 6.1 已核实的 OL 承载能力

本次另定向读取官方普通 ES6 [sgsGame_a.sgs](https://web.sanguosha.com/220/h5_2/sgsGame_a.sgs) 和 [laya_a.sgs](https://web.sanguosha.com/220/h5_2/libs/min/laya_a.sgs)，未读取 OL 账号数据或 `_w` 配置。

当前快照 `NormalCardUi=dei` 的 `SetCardFaceEffect` 保留静态 `cardFaceEffect` 和动画 `cardFaceFx`；动画类 `zP` 提供 `SpliceTexure/SetTexSize/setFrame/play/stop/clear`。这是可利用的绘制能力，**不是现成的冥将开关**：本份明文的 `SetCardFaceEffect` 字面命中只有基类、子类两处定义，没有直接调用点，不能假设换一个资源 URL 就会自动进入该方法。

现有小抄 `card-theme` 模块处理 `bmpFace/bmpNumber/bmpFlower` 及新版六个内容层；`__cardTheme.listCardUis → client.listUis` 已提供当前 UI 枚举。适配器已有 `Draw/UpdateCardFace/SetCardFace/updateNewCardFace/clear/Clear/destroy` 等生命周期入口，可在未来明确扩展给特效模块，保留当前包装器。

### 6.2 序列帧路线：可以迁移，已有离线方法证据

OL `loadCardFaceUrlComplete` 当前固定执行 `SpliceTexure(texture,140,160)`、`interval=100`、`play(0,0)`；十周年是180×180源帧，两者不能直接换链。

本次执行从当前 OL 明文抽出的真实 `zP.SpliceTexure`，输入为实际 PNG 的 RGBA 像素，纹理构造/时钟以最小依赖替代：

| 参数 | 得到的帧数 | 超出原图的裁切矩形 | 结果 |
|---|---:|---:|---|
| `180,180` | 50 | 0 | 首帧(0,0)，尾帧(1620,720)，与原图10×5布局一致 |
| 现有固定 `140,160` | 72 | 12 | 错列、错行且末行超出原图，不能直接使用 |

180×180方案还通过第50帧后回到首帧、`clear` 清空帧集合检查。这里的“超出”指离线构造的裁切请求，不宣称真实 Laya 对越界请求的具体异常/裁剪行为已测。

**建议未来优先使用独立序列帧覆盖层**：源图按180×180切，显示尺寸和位置适配 OL 当前牌宽高，保留 Alpha；动画速度单独配置，不能照搬 OL 当前100ms或把十周年 frameLoop(2)当成固定毫秒。无需先转换成 `.sk`，也无需改写每种杀/闪底图。若选择复用 OL 固定140×160的旧入口，则应另行重排/适配素材和外沿留白；本次没有进行该转换。

### 6.3 Spine 路线：格式和动画状态更新已通过，绘制待验证

OL 官方引擎包内实际含 `spine-core-4.0.min.js`、`laya.spine.min.js`，原生管理器 `QU` 构造 `Laya.SpineTemplet(Laya.SpineVersion.v4_0)`。适配器也明确支持 `.skel → SkeletonBinary`，不是只有 JSON 输入。

直接使用本次 OL 包内未修改的 Spine 内核，读取已下载骨骼/atlas，执行 `SkeletonBinary.readSkeletonData → Skeleton → AnimationState.apply → updateWorldTransform`，每份推进4个0.1秒步骤，结果如下：

| 素材 | 版本 | 骨骼/插槽 | 动作与时长 | 离线结果 |
|---|---|---|---|---|
| `ming_shoupai` | 4.0.56 | 9 / 7 | play，约3.30秒 | 解析、状态更新通过 |
| `8256101/shoushang` | 4.0.56 | 14 / 11 | play，1.00秒 | 解析、状态更新通过 |
| `8256101/zhenwang` | 4.0.56 | 2 / 1 | play，约1.43秒 | 解析、状态更新通过 |
| `8256101/daiji`，补充对照 | 4.0.56 | 276 / 189 | play/play2约6秒，play3约6.43秒 | 解析、状态更新通过；4张依赖贴图未全取 |

纹理对象在这项检查中只提供 atlas 声明的尺寸，不上传 GPU；不等于纹理加载、混合模式、裁切、层级和视觉效果验收。前三组实际贴图已下载，后续可据此做隔离 OL 渲染验证。大图待机复杂度也明显高于卡牌边框，不能把它作为每张手牌的常驻动画。

这批 Spine4.0 结果补充了先前“只验证十周年座位 SK”的范围。工程 `ten-year-dynamic.js` 当前使用 `Laya.Templet` 加载 `.sk`，不能把新的 `.skel` 直接塞进这条旧 SK 路线；应使用已核实的 Spine4分支或独立适配器。这里没有引入新播放器。

### 6.4 接入职责、兼容与触发边界（设计，未实施）

建议保留“原始/猫猫/塔罗”作为底图主题，冥将效果作为独立可关闭的叠层，这样一个效果可用于多种底图。不将四色武将皮肤额外当成四套杀/闪卡面，也不把“特效开关”混入已有底图互斥值。

| 责任 | 后续实现应满足的接口/约束 |
|---|---|
| 特效业务模块 | 维护开关、素材、共享时钟、当前UI→牌身份及自有动画；全局同素材共用纹理，不每张牌重复下载 |
| 卡牌客户端适配器 | 取得真实闭包 `laya/Laya`，通过现有 UI 枚举、Draw/刷新/清理链接入，兼容 Flat 绘制；快照类名 `zP/dei/QU` 不当成稳定运行接口 |
| 绘制协作 | 使用独立自有节点，不抢占原生 `cardFaceEffect/cardFaceFx`，不写全局 `cards/<key>.png` 纹理缓存；保留花色点数、选中边框、技能标签、范围及牌面标记 |
| 生命周期 | 重复Draw/刷新幂等，换牌及池复用检查 `ui.Card` 身份；clear/Clear/destroy、关闭开关、Exit清自有节点/时钟；晚到加载结果不得挂到下一局 |
| 素材传输 | 现有 `card-theme-assets` 只允许 manifest 或 faces/ranks/suits下PNG，不直接允许 effects目录、atlas、skel；未来本地打包须显式扩展读取契约及 `release-files.json`，不能仅复制文件 |
| 跨模块 | 复用现有装配入口和显式桥，特效状态独立归属；不另装互相覆盖的公共方法包装器，不假设另一IIFE的局部变量可见 |

在 OL 上“显示红边”可以是纯本地装饰，不需要真实冥赵云身份，也不改变牌的能力。若要求只对某座位、某技能、某张牌显示，应另行明确本地触发策略；OL 没有因加载十周年素材就自动收到十周年领域/炫彩专用通知。原生领域规则、服务端权限与外观迁移是不同验收项。

受伤/阵亡素材能解析，作为 OL **座位特效** 的映射更贴近原用途；若要求铺到游戏牌上，则需额外处理尺寸、遮挡及单次/持续策略。本次没有把十周年协议或 `Domain=3` 写入 OL，也没有证明 OL 当前账号具有同一技能。

后续最小验收应覆盖：同一效果在三种底图上显示；新版分层卡面不被遮挡；缩放、出牌区与手牌Flat绘制；换牌/变牌/扑克/空牌时的取舍；关闭恢复；换局和对象池复用；慢加载后退出；多张手牌共享素材和计时器。GPU实际绘制、性能和游戏内观感仍未完成。

## 7. 来源、哈希与本地证据

调查目录：`tmp/ten-year-mingzhaoyun-20261212/`，已核实下列文件存在。该目录是调查产物，不是发布载荷；完整原包不要求加入文档提交或发布映射。

| 原始对象 | UTC获取时间 | 字节数 | SHA-256 |
|---|---|---:|---|
| 十周年 Config.sgs | 2026-12-11 19:00:00.951 | 8628850 | `9411295dc05a99e1e4ce54de8353e0c1bedb37bc67593263ce98b7246710fae2` |
| 十周年 version.json | 2026-12-11 19:00:00.999 | 3374482 | `46c53b16545aa9df34cd8b1e19fccb10950c30522239b6a0aefebe0cfe05f072` |
| 十周年 sgsGame.sgs | 2026-12-11 19:00:01.170 | 6060521 | `9328dec11d3afc178ef79553cd8800d700c14d1db4bc6cbfe12d57ed2e11dde1` |
| 解出十周年 main.min.js | 同上原包 | 29828904 | `e5665dd8d5bb63f4e4acc3faa42d37f4cdd8c2d0499e038f3e1d01aa38256544` |
| OL sgsGame_a.sgs | 2026-12-11 19:06:54.433 | 5665543 | `d17d93aef1bda057b1f763e22767e25f02afa07ab7e44c9dcab1f749bf68b72c` |
| 解出 OL main.js | 同上原包 | 24203836 | `2f07f98afe79ad6a1b41bf73ae2ab40ecfa0591733b1ef47e5f08d0ed5938b65` |
| OL laya_a.sgs | 2026-12-11 19:06:54.172 | 453243 | `519ab80399818f2e36d10152c3792e3e92f982cbdd2231d60c5aecca1b1d63d9` |

十周年重新取得的 resc 与旧调查一致，SHA256 `af1c27938880ab5edb4c48bb2279ee7da9c263ab04b8ea62db9d751b5dbf9279`；新取得引擎包内 core 与旧 core 逐字节一致，SHA256 `164da74c50974af2f3e27fac4811b95df76038018360e6268b5e2694426beab5`，既有解密封装仍适用。OL Spine4内核 SHA256 `e6cf7606e00db666a19780bc58f8bd191e16e0fa8231a61507eac9302b54d8a0`。

证据文件：

- `sources.json / asset-sources.json / effect-sources.json / ol/sources.json`：完整 URL、UTC、响应头、HTTP状态、字节数、SHA及资源版本值。
- `encrypted/ / decoded/ / decode-result.json`：七份配置密文、gzip解码JSON、计数与哈希；`selected-config.json` 只收本武将、三基础皮肤、8形态、物品关系、技能和SpecialCards对照。
- `native-chain-evidence.json / ol/native-chain-evidence.json`：快照明文链路摘录；`*.excerpt.txt` 保存相关类。偏移单位为 **Python Unicode码点，零基**，不是UTF-8字节或JS UTF-16索引。
- `assets/ / version-matches.json`：本次素材和清单匹配项；version未列出的领域、受伤、阵亡文件仍GET成功，说明清单缺项不能直接当作资源不存在。
- `verification.json`：14张PNG完整性、50张不同帧及透明中心；`ol/method-verification.json`：真实OL切帧方法、循环/清理和8种彩色映射/2种无效查询。
- `ol/spine-verification.json`：官方OL Spine4内核解析、动作与状态更新结果；贴图以atlas尺寸对象替代，未GPU绘制。
- `baseline.json`：调查前已有脚本、版本、彩虹表及相关文档哈希。保留用户既有未提交改动。

高信号位置：十周年 `IsInDomain@17150942`、`PlayDomainEffect@17872420`、领域资源常量 `17874450`、`GetColorfulSkinVOByShowIdx@20106113`、`GeneralAvatarSprite.loadSkeleton@16390185`；OL `SetCardFaceEffect@12816247`、`loadCardFaceUrlComplete@12816708`、`SpliceTexure@2713685`、Spine4模板构造 `2798495`。这些偏移只适用于上表对应明文哈希。

## 8. 本次边界与后续复查

前期调查阶段只增加/补充 Markdown 文档及 tmp调查证据，当时没有修改小抄、模块、版本、彩虹表JS、用户配置或实际安装环境，也没有同步、热注入、重启、打包或生成asar。后续实现与部署见第10节；前期研究的是官方明文链，没有新增本仓库decoder数字映射。

HTTP成功、PNG解码、原生方法隔离执行和Spine解析已分别验证。尚未证明全部彩色动态贴图齐全、全部动作可播放、当前账号拥有这些外观或OL游戏内已显示迁移效果。未来重新获取资料时，按上述URL/时间/哈希重新确认，再核对实际模块与页面能力，不将本快照类名和计数永久硬编码。

检索词：冥赵云、2561、镇狱冥王、SkinColorful、ColorFulSkinID、ColorfulForms、6256101、8256101、KITMing、Domain、PlayDomainEffect、ming_shoupai、50帧、180×180、SpliceTexure、140×160、卡牌特效迁移OL、炫彩受伤、shoushang、zhenwang、Spine4.0.56、对象池复用、仅分析未实施。

## 9. 结合现有代码的接入准备（2026-12-12，设计，未实施）

本节保留实施前设计原貌；表中的“当前”“尚未创建”指准备时点。M01～M11的实际实现、验证和同步结果已逐项回写第10节及架构表，不再以本节的设计状态判断功能是否存在。

### 9.1 首批目标与准备状态

建议首批实现**本人普通手牌的冥将领域红边**，使用已取得的50帧PNG，作为原始/猫猫/塔罗底图之外的独立本地外观。先验收Flat绘制和完整生命周期，再扩展出牌区、其他窗口及Spine效果。这里的范围和默认值是实施建议，尚未改变产品行为。

建议偏好为独立的 `xcCardEffect`，取值 `none/ming-domain`、默认 `none`，不复用 `xcCardFaceTheme` 或修改 `miaoCardSwitch`。效果启用不自动切换底图，也不自动打开 `cardBackSwitch`；若后续决定与卡牌总开关联动，必须另行明确并覆盖回归，不能从现有塔罗逻辑默认为已获确认。

| 准备项 | 当前状态 | 进入实现前需交付的结果 |
|---|---|---|
| 领域原始素材 | 已取得、完整性与50帧布局核验通过 | 固定PNG原字节、来源和哈希，编写独立素材描述，不重新生成图片 |
| OL切帧能力 | 原生方法离线通过 | 增加保留整图物理尺寸的加载/切帧接口，不能套用单张底图加载器 |
| Flat节点挂载 | 原生源码可定位，未实绘 | 隔离OL页面证明独立节点可显示、随手牌缩放/移动且不挡点击 |
| 公共挂钩协作 | 当前仅一组callbacks | 明确一个适配器owner及多观察者订阅/释放契约 |
| 素材传输与发布 | 当前只有塔罗PNG契约 | 新效果读取链、逐文件发布映射和包内完整性校验 |
| 设置/生命周期 | 原设置和退出链可复用 | 接通构造、启动、面板、关闭、重开和退出；保证缺能力时可恢复 |
| 受伤/阵亡/四色皮肤 | 与领域手牌红边独立 | 不作为首批的隐含依赖或完成条件，后续按各自目标另行接入 |

### 9.2 当前源码对应的缺口

下表行号属于本次读取的工程状态，仅用于定位；源文件哈希在 `tmp/ten-year-mingzhaoyun-20261212/preparation/baseline.json`。

| 现有文件/入口 | 核实行为 | 需要准备的改动 |
|---|---|---|
| 主脚本 `16348` 起的 `initCardThemeFeature → installCardThemeRuntime → createCardThemeClient → createCardThemeFeature.start` | 使用核心IIFE中的真实 `laya/Laya`，客户端通过 `_0x52c243().listCardUis()` 取UI | 新效果工厂在同一宿主显式装配/注入；不能只新增文件或猜页面全局对象 |
| 主脚本 `6684` 的 `listCardUis`、`6696` 的 `seedRegistry` | 每次调用列表查询都会扫描scene、WindowLayer、PromptLayer及子节点，再登记UI | 仅初始补登或场景恢复时用；动画每帧只迭代效果模块已登记UI，不每帧扫树 |
| [card-theme-client.js](../electron-next/src/adapters/card-theme-client.js) `72` 的 `install(callbacks)` | 已安装即返回true，不替换/追加第二组callbacks；wrapper捕获首次callbacks | 增加真正的多观察者机制，或显式宿主分发；第二次install不能当成第二个订阅 |
| 同文件 `91` 的 `dispose` | 停整个适配器、取消全部pendingLoads并卸载全部自有包装器 | 将功能级退订/取消请求与适配器最终销毁分开，特效关闭不能卸载塔罗 |
| 同文件 `133` 的 `makeTexture` | 把加载结果的width/height及sourceWidth/sourceHeight改为调用者传入的逻辑尺寸 | 新建sheet加载契约保留1800×900，再切180×180；只在显示节点上设置目标大小 |
| 同文件 `25` 的 `describe` | 负责普通牌资格、花色点数和特殊牌让出，没有判断“本人手牌区域” | 新增效果目标描述，读取真实场景和手牌容器成员；不把注册到UI表等同于应该显示 |
| 同文件 `84～85` 的Draw及清理包装 | 有Draw后、clear/Clear/destroy前入口，暂未观察layout | 用于挂载/释放；补尺寸更新入口，避免只在首次Draw计算边框 |
| [card-theme.js](../electron-next/src/features/card-theme.js) `57/210/319` | apply/rendering受塔罗模式约束；dispose直接调用client.dispose | 红边不放进塔罗apply分支；退出时只释放本功能状态，由明确owner最终停公共适配器 |
| [hand-cards-client.js](../electron-next/src/adapters/hand-cards-client.js) `16` | 整理手牌会对同一批UI执行 `ui.clear(false); ui.Draw(container)` | 把clear(false)重绘列为首批验收，不能只测destroy或换局 |
| [card-theme-assets.js](../electron-next/src/electron/card-theme-assets.js) `7/49` | 仅读取tarot根下manifest、faces/ranks/suits PNG；限制8MiB并检查realpath、PNG头、安装idle | 另建效果契约，沿用这些边界和安装协调器，不把特效伪装成faces资源 |
| [package_release.py](../electron-next/scripts/package_release.py) `67` | `card-themes/<任意目录>/manifest.json`全部按faces/ranks/suits结构验证 | 特效不能随便放进card-themes/effects并使用另一种manifest；需独立路径及相应校验分支 |

额外执行了两个只读源码隔离检查，结果见 `preparation/adapter-observations.json`：①首次和第二次install都返回true，但一次原生刷新只调用首组回调，计数为1/0；原生返回值17保留。②输入1800×900图、调用现有底图接口 `makeTexture(...,[93,130])` 后，返回texture与source尺寸均变成93×130。检查使用最小UI/loader依赖，说明接口语义缺口，不是已运行新特效或已完成GPU验证。

### 9.3 公共适配器与状态归属的拟议契约

建议继续使用现有 `card-theme-client.js` 作为卡牌绘制适配边界，增量增加观察者能力，不另外给同一NormalCardUi安装一套互相覆盖的公共钩子。以下接口名称是设计草案，当前代码尚无这些方法：

| 拟议接口/归属 | 职责 |
|---|---|
| 适配器 `subscribe(observer)` | 按observer身份登记，返回幂等unsubscribe；同一个观察者重复start不重复登记 |
| 适配器 `start/isReady` | 一处负责原型定位及有界安装等待；成功后向全部观察者分发事件，不每个功能各开轮询 |
| 适配器 `describeEffectTarget(ui)` | 返回当前Card、scene、本人手牌container、尺寸及绘制能力，或明确不可用原因；不读写花色点数或选牌 |
| 适配器 `loadEffectSheet` | 返回保留物理尺寸的整图及50个共享子纹理、取消/释放句柄；不改现有makeTexture的底图语义 |
| 适配器 `create/attach/layout/detachEffectNode` | 对真实Flat/普通绘制对象适配；功能模块不直接写原生container内部集合 |
| 特效模块 | 独占偏好、素材任务、加载状态、当前scene代次、UI→Card身份、节点Map和单一共享时钟 |
| 塔罗模块 | 继续独占底图覆盖、owned.content和临时花色点数，改成退订自己的观察者/释放自己的加载任务 |
| 核心宿主 | 持有共享适配器最终生命周期：两个功能都dispose后，再执行adapter.dispose |

现有 `pendingLoads` 为整个client共用Set，未来共享时必须给任务明确请求者/取消句柄；不能由“关闭塔罗”顺手取消特效加载。适配器最终dispose才取消所有未完成任务，普通unsubscribe仅移除该功能回调和自己的任务。

分发顺序建议固定为：原生调用前完成各自必要释放；原生调用后先让塔罗恢复最终底图/内容层，再让红边布局与显示。每个观察者的异常独立隔离，保留原生this、参数、返回值及原生异常语义；卸载只恢复仍属于本层的wrapper，不用旧描述符覆盖后装包装器。特效不调用塔罗的restoreAll、不写 `__cardTheme` 内部Map。

### 9.4 Flat绘制、鼠标和对象复用准备

沿本次OL明文继续核对，普通卡UI `dei` 基类 `ZP` 在Flat模式创建 `textureContainer=mei`；`Draw` 将该容器绘制到实际render。`dei.addDrawChild/removeDrawChild` 已按isFlat分别转发到textureContainer或普通绘制父类。因此首选**与bmpFace同体系的纹理绘制节点**，而不是给每张牌直接挂普通Laya.Sprite。

该快照 `bmpFace` 来自纹理类 `Z_`，构造器接受texture，提供texture/size/Gray等接口；`q_.addDrawChild` 调用节点的draw，Flat容器 `YU` 维护parentContainer及绘制次序。可在适配器中从当前真实bmpFace的constructor取得候选并做能力校验，不硬编码 `Z_`，也不假设未验证的类名导出一定存在。构造成功仍要通过实绘，不能只凭方法名匹配视为完成。

首批隔离绘制需确认：

- 保留1800×900整图，切成50个180×180子纹理，所有牌共用这一组；不对每张牌调用SpliceTexure，也不每帧重新切纹理。
- 节点经原生绘制入口加入，随原生父容器的坐标/缩放变化；`layout/SetActualSize`触发的尺寸变化需要同步。当前OL普通底图常用93×130，外沿留白和锚点要实绘标定，不能把180×180源帧直接拉伸到93×130。
- 排序应位于牌面内容之上且保留点数花色、选中边框、技能标签、范围、锁牌和牌面标记；按实际节点锚点/原生命令排序处理，不假定最后add一次就永久正确。
- Flat的 `YU.addDrawChild` 在父容器启用鼠标时会给纹理节点启用鼠标并装分发。因此要在加入之后核验 `mouseEnabled=false/ButtonMode=false`、无ToolTip，不只在构造前关闭；真实点击、拖牌和浮窗穿透须回归。
- 新节点需要遵从Gray、可见性及父容器生命周期；不因灰牌仍保留强亮边框，隐藏UI不应继续占用无意义的动画更新。
- `hand-cards-client.sort → clear(false) → Draw` 时先移除自有节点并在重绘后幂等恢复；同UI的Card改变则废弃旧任务。Clear/destroy和换局移除节点，不留在textureContainer.Childs中等到下一张牌复用。

首批只认当前 `laya.gamescene.SelfSeatUi.cardContainer.cardUis` 中真实UI对象的成员关系，不仅看Card.Seat；同一牌模型还可能出现在提示窗或其他预览中。手牌查询复用只读容器入口，不调用无参 `laya.card()`。

时钟建议为每个特效实例一个共享Laya timer，按经过时间计算帧序号；有可见目标时才运行，目标清空/关闭/退出即停止。可暂用3300ms总循环、约66ms/帧对齐已解析领域骨骼的3.30秒，**这是拟议观感起点**，不是宣称十周年frameLoop(2)恒等于66ms。暂停后应按时间或既定恢复策略继续，不补发一串过期帧。

1800×900 RGBA展开约6.18MiB，仅是像素基数，不含GPU/缓存等额外开销。验收要确认一份整图/50个共享子纹理、一个时钟，且每帧没有 `listCardUis → seedRegistry` 扫树、图片解码或网络请求；不能把“每张牌都能动”当成性能已合格。

### 9.5 素材、宿主桥和发布路径的拟议方案

为避免依赖塔罗根目录、旧IPC handler以及主题manifest结构，建议新效果使用独立的窄接口与资源目录，沿现有旧宿主自动接线方式接入：

| 拟新增来源 | 拟安装位置/作用 |
|---|---|
| `src/features/card-effects.js` | 装配进userscript；发布映射为 `modules/features/card-effects.js` |
| `src/electron/card-effect-assets.js` | 发布为 `modules/runtime/card-effect-assets.js`，主进程拥有新素材读取handler |
| `resources/card-effects/ming-domain/manifest.json` | `card-effects/ming-domain/manifest.json`，独立schema及效果描述 |
| `resources/card-effects/ming-domain/frames.png` | `card-effects/ming-domain/frames.png`，使用已核验官方PNG原字节 |

拟议manifest记录effectId、格式sprite-sheet、文件相对名、物理尺寸1800×900、帧尺寸180×180、10列5行/50帧、循环时长、来源URL/时间、SHA及显示锚点/留白参数。显示参数尚需实绘确定；不填写未经验证的“最终坐标”。帧图SHA256为 `f5322b3526f3cf28f6d6166225b89859dc5f7ab5654eb117b1317e9ec49afcf4`。

拟议新通道 `read-card-effect-asset` 只接受明确效果ID及manifest/PNG相对名，根目录取 `app.getPath('userData')/card-effects`。保留现有realpath边界、文件大小/PNG完整性、manifest字段检查及 `release-install.whenIdle()`；不开放任意文件读取，也不把atlas/skel放入首批读取范围。

旧宿主路径可以复用既有机制：新通道缺handler时，经 `window.electron.remote` 加载已安装的 `modules/runtime/card-effect-assets.js`，由其 `bootstrapCardEffectAssets` 在主进程注册新通道，合并并发且有界尝试。只有对应的“No handler registered”才触发引导；缺文件、坏图或安装屏障错误不触发反复注册。新模块/新通道也避免了覆盖磁盘文件后，旧塔罗handler仍驻留主进程而不支持新契约的问题。此链仅为设计，当前还没有新handler。

本轮只读核实本机 `F:/Game/SGSOL/resources/app/main.js` 将scriptPath指向userData下“三国杀打小抄.js”，实际 `script/electron_renderer.js` 仍提供 `window.electron=require('electron')`。这些是磁盘入口证据，不是当前页面远程桥已实测调用成功；后续仍需隔离Electron验证。首批可据此针对现有旧宿主，不需默认改main或生成asar。

工程 `src/renderer/preload.js` 的现代窄桥当前只有readCardThemeAsset，没有readCardEffectAsset。若页面只暴露这个窄桥而没有旧electron入口，新方案不能凭空调用新IPC；需明确扩展preload/真实加载映射，或报告该环境暂不支持。纯油猴也没有本地IPC，在线图片的CORS、传输和缓存策略尚未核验，不作为首批自然支持的承诺。

`package_release.py.validate_card_theme_resources` 会把 `card-themes/effects/manifest.json` 也当成塔罗结构，因此建议资源独立放 `card-effects/ming-domain/`。同时增加对应的效果资源校验，保证manifest所引用PNG均在release-files映射，遗漏拒绝打包；不能利用原校验没扫描这个新目录而省掉完整性检查。只新增业务文件时更新files，真正废弃文件才写remove；本方案不新增包内安装工具，无需改packageFiles。

### 9.6 实际装配、设置与释放顺序

未来需要同步修改的既有文件包括：`card-theme-client.js`（共享观察/节点/图集能力）、`card-theme.js`（自身退订及请求释放）、主userscript手写宿主入口（构造、启动、设置、退出）、`build-userscript-modules.cjs`、`release-files.json`、`package_release.py` 及对应验证。上节四个新增路径目前均是计划，不应误记为已交付。

构建器按definitions查找已经存在的 `BEGIN/END GENERATED MODULE` 标记；新增工厂时必须同次加入definition、主脚本的唯一标记区以及真实构造调用。仅加definition会因缺边界断言失败，仅放文件或release映射也不会使页面运行它。工厂在模块源码维护，经装配生成副本，不手改生成内容；runtime读取模块由主进程加载，不塞入userscript生成区。

建议宿主顺序为：

```text
已有 initCardThemeFeature / installCardThemeRuntime
  → 共享card客户端（真实laya/Laya、只读UI接口）
  → 构造底图功能 + 卡牌特效功能，分别订阅
  → 客户端有界安装，底图start，特效start
addFrame → 幂等start + 现有cardThemeDialog内挂独立效果设置
关闭特效 → 停时钟/取消自己的加载/移除自己的节点，保留底图
Exit → 特效dispose → 底图dispose → 公共客户端dispose
addFrame再次进入 → 重新安装/订阅，不重复注册或遗留旧scene引用
```

当前主脚本 `Exit@33130` 中 `cardThemeFeature.dispose@33147`、`addFrame` 内 `start/mount@34504` 是需要接通的位置。它们是小抄退出/重挂入口，不等同于每次对局结束；效果模块还要单独识别实际game scene变化和清空旧对局目标。

面板可挂在现有卡牌设置弹窗的独立效果区，不增加第四个底图radio。重复mount仅绑定一次，DOM重建时释放旧处理器，未连接节点的旧点击不生效。首次无素材/能力时显示可理解的不可用原因，保留原底图；不要为了特效可用而重选猫猫或塔罗。

新增诊断必须显式调用 `appendLocalSkinDebugLine('[卡牌特效] 事件 内容', false, 'debug')`，按状态/失败原因去重。当前塔罗宿主log包装没有传第三参，不能直接复用它就声称关闭接口打印时必要诊断仍可见；也不在动画每帧输出日志。

### 9.7 分阶段工作、验证和回退

| 阶段 | 必须形成的可复核结果 | 当前状态 |
|---|---|---|
| A：只读准备 | 本节源码定位、两项现有接口隔离观察、素材/格式证据及文件变更清单 | 已完成；只有文档与tmp证据 |
| B：渲染验证 | 隔离OL页面，真实Flat/普通节点显示50帧，核对Alpha、锚点、点击、排序/缩放和clear(false)重绘 | 未执行；必须早于宣称接入完成 |
| C：接口与功能实现 | 多观察者、独立效果owner、共享时钟、UI身份/场景代次、新素材桥和设置 | 未实施 |
| D：打包与回归 | 主脚本装配、源码与生成区一致、新资源映射校验、安装后读取及缺项失败 | 未实施 |
| E：实际场景验收 | 本人手牌在三种底图上可用，关闭完全恢复，换局/变牌/断线恢复/重复初始化和大量手牌下行为稳定 | 未执行；不能用Node或DOM预览代替 |

关键新增验证应覆盖：两个观察者都收到回调，退出其中一个不影响另一个；回调异常不吞掉原生异常；同UI重复Draw唯一节点；整理手牌clear(false)后恢复；Card换绑与慢加载跨局失效；layout后大小更新；鼠标不被红边截获；关闭后时钟和自有节点为零；同时多张牌共用50帧纹理。还要验证旧塔罗handler已存在时新通道仍能引导、并发只注册一次、安装期间等待、坏图/漏映射不误报成功。

未来可新增 `tests/card-effects.cjs`、真实绘制验证脚本和新素材桥专项，当前尚不存在，不写成可运行命令。现有可复用回归文件已核实：`tests/card-theme.cjs`、`card-theme-layers.cjs`、`card-theme-browser.cjs`、`card-theme-bootstrap.cjs`、`hand-cards-build.cjs`、`settings-grid.cjs`、`debug-log-channels.cjs`、`release-package.cjs`、`release_install.py`。其中browser测试说明原生绘制以DOM层表示，bootstrap原生模式验证IPC；它们单独通过仍不能替代新效果的真实Flat/GPU验收。

以后实施时运行必要语法/模块装配检查及上述受影响回归；当前只有文档与只读分析，不重新构建userscript、不重跑全量游戏测试或部署。本轮也未执行这些既有回归并冒称新功能已通过。

回退设计：选none立即移除红边，底图及牌模型保持原状；只有特效素材/桥不可用时，仅禁用特效。撤回代码时连同观察者/宿主入口/装配定义/发布映射一起处理，不残留调用；删除已发布新文件应进入remove。工程及实际环境版本继续由用户决定，普通接入不自动升版。

本节新增证据位于 `tmp/ten-year-mingzhaoyun-20261212/preparation/`：baseline.json记录本轮前源码哈希，adapter-observations.json记录当前适配器两项隔离观察，ol-Z_/ZP/q_/YU/mei摘录用于Flat链核对。未重新抓取官方主程序、未改项目JS/JSON/打包工具、未操作账号或实际游戏文件。

检索词：接入准备、card-effects、单订阅callbacks、多观察者、seedRegistry每帧扫树、sheet物理尺寸、makeTexture、Flat纹理节点、clear(false)、整理手牌重绘、read-card-effect-asset、素材桥、validate_card_theme_resources、生成标记、共享时钟、本人手牌范围、仅分析未实施。

## 10. 迁移任务列表与执行记录

建立日期：2026-12-12。任务依据：第4节领域素材和触发链、第6节OL适配验证、第9节代码准备。**本节是迁移的唯一任务状态入口，已按用户要求开始逐项执行；最新结果以下方当前进度为准。** 不另建重复的任务清单；详细测试和素材证据可保存在本节引用的目录中。

### 10.1 首批交付与执行规则

首批交付范围按第9节方案组织：**本人普通手牌的冥将领域红边**，50帧PNG作为独立视觉层，可与原始/猫猫/塔罗底图共存；独立偏好 `xcCardEffect=none/ming-domain`，默认none。效果不修改牌模型、技能、选牌状态或服务端协议，不自动切换底图或打开cardBackSwitch。范围、接口名和3300ms循环起点是本清单的实施基线，实际验证发现不适合时先修订相应条目并记录依据，不悄悄扩大范围。

后续执行方式：

1. 先读本节“当前进度”，复查当前源码与任务涉及的文档，不以旧行号/哈希替代实际代码；保留已有未提交改动。
2. 默认按M01→M12的顺序逐项执行，同时满足依赖；一次只标记一个“进行中”任务。用户明确只执行某项时遵从该次范围，不因清单存在自动开展扩展项。
3. 开始时回写任务状态及本次要验证的行为。完成后先落盘源码/必要文档和真实验证证据，再更新状态、执行记录、完成统计及“下一项”。正常依赖已满足的相邻工作无需逐项重复征求确认。
4. 标为“完成”必须达到该任务的验收标准；静态检查、隔离模拟、真实引擎绘制、部署校验和游戏内验收分别记录。未做的项目写“未验证”，不将临时示例当成已接通功能。
5. 遇到失败记录复现、影响范围、下一步和所需条件。可继续无依赖的只读排查；不跳过失败的前置任务进入后续接入/部署。中断恢复时先核对落盘结果，避免重复安装、重复复制或覆盖已有实现。
6. 新增/删除发布文件与release-files映射同次更新；装配模块同时接通真实入口，不手改生成副本。功能文档、架构表及需要的手工索引随实现更新，规则仍以AGENTS.md/rules.md为准。
7. 不自动改版本、生成asar、重启客户端、热注入、上传云端或提交/推送Git。首批完整链和必要验证通过后，在M11按仓库既有规则同步实际环境，不逐项投放尚未接通的半成品。

状态统一使用：`待执行`、`进行中`、`待验收`、`完成`、`受阻`。受阻需有具体原因和恢复条件；待验收表示实现/前置工作已交付，但该项要求的验证尚未完成。各项状态只在下表维护，执行记录保留历史。

### 10.2 当前进度与任务总表

- 当前阶段：10.8已补齐真实共享枚举的已在场Flat牌接管回归，M09复验及M11重新同步完成；当前修补后待用户游戏内复验。
- 首批统计：13项，完成12项，待执行0项；进行中0项，待验收1项，受阻0项。
- **下一项：用户重载后验收10.8修补的三链刷新；M12保留完整组合场景。**
- 部署状态：10.8修补已同步至`C:/Users/97349/AppData/Roaming/SGSOL`，版本仍1.0.23；上轮曾确认红边可见，此后10.7面板现场出现选中但不刷新，当前不能沿用旧反馈当作修补后验收。三行布局保留，在“特效”行选“冥将”，选“无”关闭。

| 编号 | 状态 | 前置依赖 | 任务与完成判据 |
|---|---|---|---|
| M00 | 完成 | 无 | 既有调查/代码准备归档；第1～9节及其证据已落盘，未冒称功能实现 |
| M01 | 完成 | M00 | 复核当前源码、真实入口、版本及素材；形成可继续实施的基线和明确首批契约 |
| M02 | 完成 | M01 | 隔离OL真实引擎验证50帧红边及Flat节点，核定尺寸/排序/鼠标/重绘方案 |
| M03 | 完成 | M02 | 固化正式PNG/manifest，资源发布映射与专用打包校验同步建立 |
| M04 | 完成 | M02 | 改造共享卡牌适配器的多观察者和释放责任，原始/猫猫/塔罗回归通过 |
| M05 | 完成 | M03、M04 | 完成整图加载、共享子纹理、效果目标与节点适配，明确任务取消与资源释放 |
| M06 | 完成 | M03、M05 | 接通独立素材IPC和旧宿主引导，隔离真实IPC读取及失败边界通过 |
| M07 | 完成 | M04、M05、M06 | 实现独立效果模块并装配到真实启动/退出链，默认关闭且生命周期可验证 |
| M08 | 完成 | M07 | 接通独立效果设置及合规诊断，三种底图共存、DOM重建和关闭恢复通过 |
| M09 | 完成 | M08 | 现场反馈后补已在场Flat UI发现及真实共享枚举/刷新联合验证，修前失败、修后39项引擎检查通过，保留旧证据 |
| M10 | 完成 | M09 | 装配、发布完整性及隔离安装验证通过，形成可部署候选 |
| M11 | 完成 | M10 | 10.8修补载荷已重新核对入口、安装锁、备份/原子替换及部署内容，旧同步证据保留 |
| M12 | 待验收 | M11 | 用户已确认红边游戏内生效；三底图、操作及完整生命周期组合仍待真实反馈，不以单次可见替代全部验收 |

M03/M04依赖虽可分别满足，默认仍按表中顺序执行；不因此开启并行代理或批量改写公共入口。

### 10.3 各任务实施说明

#### M00：既有调查与准备归档

已完成事实：冥赵云2561及四色形态、领域/受伤/阵亡资源链、PNG完整性、50帧布局、原生切帧和Spine解析；共享适配器/Flat/手牌排序/素材桥/打包缺口已记录。证据为第7节目录及 `preparation/adapter-observations.json`、`preparation/verification.json`。完成仅表示调查交付，不表示渲染、代码接入或部署完成。

#### M01：复核当前基线与首批契约

- 工作范围：检查本任务涉及的源码、AGENTS/rules、现有未提交修改、已装配模块、release映射及实际宿主入口；只核对必要脚本/版本/资源，不读取账号或用户偏好内容。确认原始PNG仍存在、字节哈希与第9.5节一致。
- 验收标准：记录工程/实际加载版本及差异、当前接口/真实入口、需要保护的既有改动；明确首批仅本人普通手牌、独立默认关闭、底图不联动、旧宿主优先及后续验证边界。发现设计与源码不一致时修订对应任务，不能直接覆盖已有修改或自行统一版本。
- 落盘结果：本节执行记录引用本轮baseline/资源核对报告；保留来源及相关文件哈希。只完成基线任务，不提前标记后续实现。

#### M02：先完成隔离真实绘制验证

- 工作范围：复用已保存的OL主程序/引擎及官方帧图，构造隔离验证页，按第9.4节用真实Flat纹理节点显示50帧；必要时将有来源哈希的原生摘录固化为验证fixture。阶段产物为开发验证资料，不加入游戏发布载荷。
- 验收标准：实际引擎连续绘制不同帧，Alpha/锚点/留白正确，Flat及普通绘制路径可核查；移动、缩放、Gray、功能层排序、鼠标点击/拖动与clear(false)重绘符合预期。形成明确的节点工厂与布局参数，不能以DOM动画或纯方法模拟代替。
- 落盘结果：保存隔离页、输入来源、运行报告及截图/帧变化证据；回写确定参数与尚未覆盖的情况。此项失败先修正方案，不继续铺正式运行代码。

#### M03：固化资源描述、映射和打包校验

- 工作范围：建立 `resources/card-effects/ming-domain/{manifest.json,frames.png}`，保留PNG原字节；按第9.5节定义独立schema，写入物理尺寸、帧布局、循环、来源/哈希及M02确定的显示参数。同次增加这两项release映射和 `package_release.py` 的效果资源校验。
- 验收标准：PNG哈希保持 `f5322b3526f3cf28f6d6166225b89859dc5f7ab5654eb117b1317e9ec49afcf4`，1800×900/180×180/50帧一致；manifest引用均有有效映射，缺图、漏映射、非法字段或布局不匹配拒绝打包；既有塔罗manifest仍通过，不借新目录绕过校验。
- 落盘结果：资源、manifest、发布映射、校验逻辑与必要验证；记录实际循环/布局值，不能把待定设计值写成实绘结论。

#### M04：共享观察者与最终释放责任

- 工作范围：在 `src/adapters/card-theme-client.js` 增加真正的多观察者和明确的功能级释放契约；协调 `src/features/card-theme.js` 及宿主，保留现有主题行为，由明确owner最终停止公共适配器。按第9.3节处理安装等待、请求归属和后装wrapper。
- 验收标准：两组观察者都收到事件，重复订阅幂等，取消其中一组不影响另一组；回调异常隔离，原生this/参数/返回值/异常保留；关闭某功能不取消另一功能的加载；最终退出清理完整，后装包装器不被旧描述符覆盖。原主题与分层回归通过。
- 落盘结果：接口实现、主题侧迁移、宿主最终释放职责、专用验证及架构/索引更新。不要只让第二次install返回true却没有回调。

#### M05：图集、目标和节点适配

- 工作范围：实现保留整图物理尺寸的sheet加载/切帧能力及独立取消/释放句柄；本人手牌目标描述、节点创建/挂载/布局/移除按M02结果落到客户端适配边界，不让功能层写原生内部数组。
- 验收标准：整图仍为1800×900，50个子纹理共享底层图；每张牌不重复切图；显示大小与逻辑UV相符，底图makeTexture原语义保留。真实手牌UI成员关系决定范围；空牌/易牌/扑克/特殊变牌按明确策略让出，提示窗/其他座位不会因复用模型误挂。clear(false)、换Card、layout和destroy均可清理/恢复且不挡鼠标。
- 落盘结果：适配器代码、可观察的资源计数/取消检查、原生节点及手牌范围验证，回写已确认能力和不可用原因。

#### M06：独立素材通道与旧宿主引导

- 工作范围：新增 `src/electron/card-effect-assets.js`，建立 `read-card-effect-asset`、`bootstrapCardEffectAssets` 及渲染侧读取/有界引导；同次新增runtime发布映射，沿现有安装协调器和userData定位目录。
- 验收标准：隔离真实Electron能读取本效果manifest/PNG；旧塔罗handler已注册时新通道仍能独立引导，并发只注册一次。仅对应缺handler触发引导；缺文件、坏图、非法路径、安装屏障和初始化失败有明确边界。不能通过放开任意读取、修改旧驻留handler或默认重启解决。
- 落盘结果：新runtime模块、渲染适配、映射、来源/实际读取报告和失败验证；现代仅窄桥/纯油猴仍未支持的情况明确记录，不伪造兼容。

#### M07：独立功能与真实加载链

- 工作范围：新增 `src/features/card-effects.js`，维护独立偏好、素材任务、UI→Card身份、场景代次、自有节点和共享时钟；同次增加模块definition、唯一生成边界、核心IIFE构造/依赖注入、start/Exit链及feature发布映射。
- 验收标准：真实宿主链可达，默认none不加载/挂载红边；开启后只处理本人普通手牌；一个时钟和一组纹理服务多张牌，不每帧seedRegistry。关闭、换局、重复start、清理重绘、Card复用及晚到异步不污染新对象；两个功能退出后才最终dispose公共客户端。
- 落盘结果：唯一模块源码、装配结果、宿主入口、映射、行为检查及模块职责/生命周期文档。只创建工厂或生成副本不算完成。

#### M08：独立设置与可见诊断

- 工作范围：在已有cardThemeDialog增加独立效果区，沿addFrame/mount和DOM清理责任接通；按仓库分类规则输出 `[卡牌特效]` debug诊断，不复用无类型的旧包装器冒充合规日志。
- 验收标准：原始/猫猫/塔罗三种底图下效果开关独立，默认/持久偏好正确；不改变原主题radio或cardBackSwitch。重复mount/弹窗重建只有一组处理器，旧断连节点无效；关闭立刻移除节点并停时钟。缺能力/素材时保留底图并给出原因，关闭接口打印时合规debug仍可见，动画每帧不刷日志。
- 落盘结果：设置及handler实现、UI/诊断验证、配置与兼容说明；保留已有用户设置。

#### M09：集成渲染、生命周期和相邻回归

- 工作范围：完整模块在真实OL隔离引擎中联合验证，覆盖三种底图、功能层、整理手牌、临时变牌、扑克/空牌取舍、缩放/Gray/隐藏、对局切换、慢加载退出、对象池复用和重复初始化；回归第9.7节涉及的既有功能。
- 验收标准：可见节点唯一、显示与点击正常；本人手牌之外不误显示；关闭/退出后自有活动节点和时钟为零，无旧回调回挂。多张牌共用一图/50帧及单一时钟；每帧无扫树/解码/网络请求。记录测试卡数、环境和资源/帧表现，不虚构统一FPS或将原主题测试通过当成新效果实绘通过。
- 落盘结果：失败复现及修复、当前专项和相邻回归结果、真实绘制证据，按“通过/未覆盖/待游戏验收”区分。发现业务修正同步更新功能文档和必要手工索引。

#### M10：可部署候选与隔离安装验证

- 工作范围：执行实际源码语法/装配一致性检查、版本标记核对、发布映射与新manifest引用检查；在隔离目录验证打包/安装和新素材读取，不使用会上传或擅自写版本的交互路径。
- 验收标准：新feature/runtime/manifest/PNG全部包含且哈希一致，生成区与唯一源码一致；缺资源/漏映射用例确实失败；旧塔罗素材和读取仍正常；隔离安装后由实际入口读取到新模块与素材。版本保持用户原值，不生成asar。
- 落盘结果：候选文件与哈希、构建/校验命令及结果、隔离安装/读取报告和部署文件清单。候选准备不等于已经发布、同步或游戏验收。

#### M11：同步实际游戏加载环境

- 工作范围：按rules“修改后同步游戏环境”重新核对真实入口和release映射，持安装锁、备份、同目录暂存/原子替换并逐项校验；同步任务相关代码/资源，保留账号、配置和版本约束。
- 验收标准：部署路径确为真实加载路径，模块/PNG/manifest及脚本/版本记录符合候选与既有版本规则；明确更新/跳过项和备份位置。已运行旧页面/主进程缓存与磁盘部署分别记录，不因文件已覆盖就宣称效果已加载；不自动重启或热注入。
- 落盘结果：安装锁/备份/部署校验记录、实际同步范围和待重载事项，更新本节部署状态。版本存在差异时按规则核对并记录，不自行选择升降版。

#### M12：游戏内验收与首批收尾

- 工作范围：在部署候选加载后验证实际游戏本人手牌的红边、三种底图、设置开关、整理/拖动/选中、变牌与清理恢复；结合真实反馈补修，并按修改风险重跑必要验证和同步校验。
- 验收标准：有明确版本/候选、实际加载环境、验收场景、观察结果及反馈来源；关键显示和生命周期场景通过。无法取得真实游戏验证时保持“待验收”，不得用Node、PNG或隔离引擎记录替代，也不代用户开启对局来制造验收。
- 落盘结果：实际验收记录、缺陷闭环和最终行为/限制；确认后将首批统计及下一项改为“首批完成，扩展项尚未启动”。任一前置未完成时不宣布整个迁移完成。

### 10.4 后续扩展任务（独立范围，暂不计入首批）

以下是报告中已识别、但不属于本人普通手牌首批交付的后续任务。首批完成不会自动把它们标成进行中；用户后续指定范围后，再补齐该项细分依赖与验收标准。

| 编号 | 扩展方向 | 启动前必须补核的边界 |
|---|---|---|
| E01 | 出牌区及其他可见牌区的领域红边 | 原生来源座位/区域判断、移动动画和UI池、不同尺寸、非本人范围；不能直接照抄本人手牌成员过滤 |
| E02 | 领域红边Spine播放器 | 实际Laya Spine4纹理加载/GPU绘制、Flat承载、复杂度、模板共享与释放，不能仅凭解析通过替换PNG实现 |
| E03 | 炫彩受伤与阵亡效果 | 优先按座位层明确OL可观察触发和来源/目标；区分循环受伤、单次阵亡、服务端语义与纯本地外观 |
| E04 | 冥赵云四色武将皮肤/完整动作 | 更新同名全表及SkinColorful关联、补齐实际贴图/动作和本地偏好，保留源ID/OL协议隔离；与手牌红边分模块验收 |
| E05 | 现代仅窄桥宿主与纯油猴 | 前者确认preload/真实加载映射及素材通道，后者核验在线传输/CORS/缓存；不把旧Electron接线通过当成两者已支持 |

### 10.5 每项任务的回写格式

每次执行在下方记录区追加一条，至少包含：日期与任务ID、状态变化、实际改动/文件范围、可观察结果、验证命令或报告路径、未验证项/阻碍、下一步。涉及部署时另记候选、实际路径、备份和校验结果；涉及源码变化时更新当前功能链说明。

状态表、完成统计和“下一项”在同一次回写中更新；复查发现旧完成项失效时明确重开并记录原因，不删除旧证据。截图、哈希、测试报告只是证据引用，不另建与本节争夺状态的进度表。终止当前会话前必须让磁盘上的任务状态反映真实工作，而不是只在对话里报告。

### 10.6 执行记录

| 日期 | 任务/动作 | 状态与实际结果 | 验证/证据 | 下一项 |
|---|---|---|---|---|
| 2026-12-12 | M00既有调查归档；建立本节任务清单 | M00完成；M01～M12待执行。仅文档落盘，未实现新功能、未同步游戏环境 | 第1～9节及既有调查证据；`tmp/ten-year-mingzhaoyun-20261212/preparation/task-list-verification.json`：13项状态、依赖顺序、验收字段、链接及8份源码/配置哈希校验通过 | M01 |
| 2026-12-12 | M01基线复核 | 进行中→完成。工程JSON、源码两标记、实际Roaming脚本两标记及记录均为1.0.23，源码/部署字节相同；22个模块装配一致。原PNG哈希及1800×900通过。保留AGENTS/rules、主脚本、版本与四份文档/彩虹表已有修改；首批本人普通手牌、独立默认none、底图/总开关不联动、旧宿主优先；未读取账号/偏好内容 | `execution/baseline.cjs`、`execution/M01-baseline.json`：相关源码/资源哈希、dirty列表、F:/Game/SGSOL真实read-local-script/frame/renderer入口及装配校验 | M02 |
| 2026-12-12 | M02启动 | 待执行→进行中。复用本地官方OL明文/core及原始PNG，构造真实Flat纹理与普通绘制验证，先确认节点/布局、鼠标、Gray和clear(false)重绘；未通过前不创建正式feature/资源IPC | 输入沿M01报告；运行结果待本项完成回写 | M02实绘验证 |
| 2026-12-12 | M02 | 完成；50帧真实WebGL逐帧截图哈希均不同；Flat/普通原生节点、Alpha中心、移动/缩放/尺寸/Gray/隐藏、清理重绘及鼠标按下移动抬起通过。93×130参考牌布局(-36,-15)、166×160；纹理子集共用一bitmap。实际游戏选牌/技能标签组合留M09/M12 | execution/render.cjs、render-page.js、M02-render/{inputs,result,verification}.json及58张截图；Chrome158/SwiftShader。已补读官方expand，清理使用原生Sni；无生产代码/版本/部署变化 | M03资源描述、发布映射及打包校验 |
| 2026-12-12 | M03 | 进行中；开始创建独立manifest及原PNG映射；验证漏图/漏映射/布局或哈希非法会拒绝打包 | 沿M01/M02输入 | M03完成后M04 |
| 2026-12-12 | M03 | 完成；原始525203字节PNG和独立manifest已落盘，逐文件release映射两项；50帧/尺寸/哈希、M02布局及3300ms观感起点固化。打包在复制前核验schema、引用映射、原图SHA、CRC及RGBA解压长度；缺图/漏manifest或PNG映射/非法字段/坏图均拒绝，塔罗53图原校验仍通过 | python electron-next/tests/card-effect-resources.py：7组含10字段子例通过；仅资源/打包改动，未装配/部署 | M04共享观察者及释放职责 |
| 2026-12-12 | M04 | 进行中；增加多观察者/请求归属，迁移塔罗功能级退订与宿主最终dispose；验证异常/后装wrapper/相邻底图 | M02原生方法证据及现有主题专项 | M04验证通过后M05 |
| 2026-12-12 | M04 | 完成；client多观察者/统一有界安装、功能级cancelLoads及末订阅停挂钩已接通；塔罗迁移自身退订，Exit最终停client。顺序/重复/异常/后装wrapper/同URL取消验证通过；旧主题临时明文已缺失，改用本次官方真实方法固定fixture后31项通过，保留旧快照显式参数 | card-client-observers；card-theme31、layers12、browser18、bootstrap7；主脚本/彩虹表语法和装配通过；未部署 | M05图集、目标与节点适配 |
| 2026-12-12 | M05 | 进行中；实现保留物理尺寸整图、共享50帧与可取消句柄；目标按本人实际容器成员，节点遵守M02层序/鼠标/Gray/重绘 | M02真实引擎节点与布局参数 | M05通过后M06 |
| 2026-12-12 | M05 | 完成；物理sheet/50共享子纹理、幂等句柄取消释放、本人与预览对象成员隔离、普通牌取舍、节点工厂/尺寸/Gray/鼠标及公共layout入口已落盘；底图语义保留。首批虚拟牌统一让出；完整引擎组合与游戏内效果仍属M09/M12 | card-effect-client、card-client-observers、主题31及分层12；装配/语法通过 | M06独立素材通道和旧宿主引导 |
| 2026-12-12 | M06 | 进行中；创建read-card-effect-asset只读manifest/frames.png，沿安装whenIdle及realpath边界；隔离真实Electron验证与原塔罗handler共存 | 现有card-theme-assets/旧桥验证方式 | M06通过后M07 |
| 2026-12-12 | M06 | 完成；独立runtime/发布映射和client.readEffectAsset已落盘；只接受明确ID/两文件，安装idle/realpath/8MiB/schema/原图SHA检查，指定缺handler才有界引导且并发合并。旧塔罗handler存在时隔离真实Electron10.4.5新接口注册1次，清单/PNG成功且SHA相符；现代仅旧窄桥/纯油猴明确不支持 | node electron-next/tests/card-effect-assets.cjs --native；真实报告Temp/xc-effect-assets-TpvG2F/native-result.json；语法/装配通过，未部署 | M07独立功能装配及启动退出链 |
| 2026-12-12 | M07 | 进行中；新增card-effects持有偏好/代次/节点/共享时钟和加载；默认none零加载，关闭/场景/换Card/迟到异步清理，宿主最终释放公共client | M04～M06接口 | M07通过后M08 |
| 2026-12-12 | M07 | 完成；独立feature/第23模块装配/发布映射、真实闭包构造、addFrame/场景/本人座位/game.start/end/Exit均已接通。none零加载且不改底图；一图50帧/单钟、无树扫描、Draw幂等/clear(false)/换Card/隐藏唤醒/换局/结束恢复/慢加载退出通过。visible/Gray setter按原生语义通知并协作卸载 | card-effects.cjs；card-effect-client和observer、主题31、装配/语法；未部署/游戏验收 | M08独立设置及合规诊断 |
| 2026-12-12 | M08 | 进行中；沿现有cardThemeDialog挂独立效果选择/状态，不新增底图radio；DOM重建解绑，错误中文原因与合规debug去重 | 既有主面板挂载及M07状态接口 | M08通过后M09 |
| 2026-12-12 | M08 | 完成；cardThemeDialog独立选择/中文状态/重试已沿实际binder/addFrame挂载，原三底图radio及总开关不改；重建解绑/断连事件无效，关闭即时停钟清节点。宿主显式debug前缀并状态去重，API关闭仍正常日志可见 | 真实Chromium DOM11项；debug-log-channels30项含抽取实际效果宿主日志链；Temp/xc-effect-settings-ITMkRn；未部署 | M09完整渲染与生命周期回归 |
| 2026-12-12 | M09 | 进行中；接入正式adapter/feature于真实纹理节点，验证底图/功能层、清理重绘、池复用/换局/隐藏/Gray/慢加载与资源数；相关回归 | M02原生fixture与M07/M08行为专项 | M09通过后M10 |
| 2026-12-12 | M09 | 完成；正式模块+本次官方完整dei/ZP等原始类真实绘制通过：原始/官方猫猫切片/塔罗，clear(false)/变牌/特殊资源让出、Gray/隐藏/尺寸、实际鼠标事件、40牌同bitmap/50帧/单钟及无逐帧扫树请求。首轮锚点误认bmpRange复现后修正；withheld让出跨开关保持。真实服务/协议与部分拆层资源仍隔离，游戏内验收留M12 | execution/M09-render/{inputs,result}.json及8截图、M09-inputs来源、M09-regressions；16项专项/相邻脚本最终通过（主题31/分层12/浏览器18/标签51/弹幕9/版本7/调试30等），未部署 | M10候选/隔离打包安装验证 |
| 2026-12-12 | M10 | 进行中；核对装配/版本/逐文件发布映射与缺项失败；构造不上传/不改源版本候选，隔离安装后通过真实宿主读取新素材 | M09回归；发布打包/安装链 | M10通过后M11 |
| 2026-12-12 | M10 | 完成；89业务文件完整，源/候选/隔离安装逐项SHA一致；来源脚本及版本未改，23模块/1.0.23。安装后实际旧宿主read-local-script原始handler+真实Electron10.4.5读脚本SHA8103e813…及新素材成功、新通道注册1次。漏效果PNG映射实际拒绝打包；Windows解压测试切双参数内置API修复本机Expand-Archive重载问题 | M10-candidate.json、candidate.zip、M10-installed；Temp/xc-effect-assets-jEyMNq/native-result.json；发布17/事务安装16/资源7及语法装配通过；未上传/部署 | M11同步实际游戏加载环境 |
| 2026-12-12 | M11 | 进行中；准备仅同步由唯一映射选出的7项任务载荷；源与实际旧文件均重新核对，使用已有安装事务/独占锁/原子替换，锁内另留持久备份；版本记录原字节保留 | 实际目标APPDATA/SGSOL；M01基线及M10冻结候选 | M11部署核验后M12待游戏验收 |
| 2026-12-12 | M11 | 完成；实际APPDATA/SGSOL七项任务文件同步，另携原字节版本记录最后提交；锁内源/旧目标守卫、持久备份、原安装器事务/原子替换，先隔离试装再实际部署。源码/目标/候选SHA一致，23模块和语法、已部署runtime实际读原PNG/manifest及备份哈希通过，版本仍1.0.23，无残留事务 | M11-live.json、M11-verification.json；备份execution/M11-backup-live-20261212-050353；未重启/热注入/游戏内验收 | M12游戏内验收（待用户重载后的真实反馈） |
| 2026-12-12 | M12 | 待验收；实现及部署已交付；遵守任务边界，不替用户开局、不把隔离引擎/IPC当游戏验收。默认关闭；重载页面或用户自行重开客户端后在卡牌设置选择冥将红边；缺陷反馈后再回补并同步 | M11部署与M09隔离绘制均通过；实际候选主脚本SHA8103e813…/版本1.0.23，真实游戏反馈未取得 | M12：重载后启用冥将红边，记录本人手牌与三底图/整理拖动/选中/变牌/换局/关闭效果 |

### 10.7 卡牌设置三行横向列表（2026-12-12，用户追加）

- 反馈：用户明确“我看效果已经生效了”。与上一轮实际部署1.0.23基线对应，记录为红边可见的用户反馈；未据此声称三底图/拖动选中/变牌换局均已验收，M12继续待验收。
- 范围：卡面、卡背、特效三行均为横向列表，窄屏/新增格子仅横向滚动；自定义与原始/黄金卡背同排。特效从下拉框改为“无、冥将”两格，配置键/默认值/播放链不变；保留自定义上传、选择和已保存图片。
- 源码与职责：主脚本D()原始数组16项的模板/CSS，原`_0x126168`卡背组状态；`src/features/card-theme.js`面板不再设固定列数；`src/features/card-effects.js`以effectOptions维护选项，mount/updateUI/unmount独占两格及监听，状态/重试保留。模板和原生ID保留，不新增发布文件，不改version.json、账号或偏好。
- 验证：`tests/card-theme-browser.cjs`36项真实DOM/PNG通过（含实际FileReader、三行窄屏/扩展项横向滚动和组间独立）；`tests/card-effects-settings.cjs`13项通过，主题31/分层12、特效生命周期及调试30项通过，装配一致/语法通过。浏览器预览`C:/Users/97349/AppData/Local/Temp/xc-tarot-preview-Ki8nTr/`；基线与可读模板`tmp/card-settings-rows-20261212/`。这是面板/隔离验证，新面板尚未游戏内验收。
- 同步：2026-12-12 08:41按唯一发布映射将主脚本、`modules/features/card-theme.js`、`modules/features/card-effects.js`三份同步至实际`C:/Users/97349/AppData/Roaming/SGSOL`；原版本记录按原字节作为事务最后一项（实际4项事务），版本保持1.0.23。沿现有安装器独占`.xiaochao-install.lock`、恢复检查、同目录原子替换/失败回滚，锁内核对来源及旧目标哈希并保留持久备份，先隔离试装后实际部署。备份`tmp/card-settings-rows-20261212/backup-live-20261212-084119-749268/`，范围/结果见`sync-live.json`、`tests.json`；三份源码/部署SHA一致，主脚本及两模块语法通过，无残留事务。未操作账号/偏好、未重启/热注入/生成asar；新面板重载游戏后生效，本轮新增面板未游戏内验收。

### 10.8 面板选中变化但卡牌无效果（2026-12-12，现场回归）

- 用户反馈：三行面板已生效，但卡面、卡背、特效均无效果；追问确认选中框/“使用中”会切换，“冥将”状态为“等待本人普通手牌”。用户指出面板修改前均有效。本轮以该现场条件重新核查实际发现/刷新链，M09重开补回归；不把上一轮面板DOM检查当成实际绘制验收。
- 已复现：原`_0x52c243.seedRegistry`只沿`_children/childs/Childs/textureContainer`显示树，漏读座位的`cardContainer.cardUis`。Flat UI的Draw将纹理画到父render，已在场UI不一定是普通显示子节点；实际laya.class没有NormalCardUi专用出口，适配器依赖真实UI回查原型。没有新的Draw时可得到空注册表，塔罗无刷新目标、特效等不到合格目标；`_0xca70c3`卡背即时刷新也只遍历普通子节点。可稳定构造与现场相同的失败，不将其表述为已读取了用户当前进程的全部状态。
- 源码修补：主脚本的共用seedRegistry补`gamescene/SelfSeatUi/seatContainer/seatUIs/cardContainer/cardUis/muniuCardUis`只读遍历，复用已有seen Set去重和现有注册接口；卡背刷新复用注册UI补齐已在场Flat背面牌，并按对象去重。card-effects仅在进入等待状态时经现有`[卡牌特效]`显式debug日志补scene/container/handUis/adapterReady摘要，重复等待不刷屏、不把技术字段放进面板提示。三行面板、偏好、版本、原生调用及共享包装器不改，不新增轮询/协议/模型写入或发布文件。动画帧仍只访问已登记目标，不扫显示树。
- 验证完成：新增`tests/card-settings-flat-runtime.cjs`执行真实门面class方法、共享枚举和卡背刷新函数，在无NormalCardUi导出、牌仅存座位数组且无新Draw条件下，修前0/3失败，修后卡面纹理、三种卡背、红边节点/关闭和无逐帧扫描通过。完整官方OL卡UI/引擎联合验证以真实共享枚举替换旧的直接UIS桩，先绘制牌再启动模块，修前记录`registrySize=0/state=waiting/reason=等待本人普通手牌/nodes=0`，修后39项通过；卡背图使用色块纹理核对真实赋值/绘制，未冒称官方黄金资源样式或游戏内实测。证据`tmp/card-settings-runtime-fix-20261212/{before.user.js,render-before/,render/,tests.json}`；12个专项/相邻脚本均通过，含主题31、分层12、面板36、效果设置13、牌面标记51、调试30、版本7及装配8项。语法、模块一致和版本原字节检查通过；旧M10全量ZIP作为历史证据，本轮不把旧候选SHA当作当前修补版本。
- 同步完成：2026-12-12 09:14使用唯一发布映射选出的主脚本及`modules/features/card-effects.js`两项载荷，携原字节版本记录最后提交（3项事务），写入实际Roaming目录。原安装器恢复检查/独占文件锁/同目录原子替换沿用，锁内核对旧目标和来源哈希、持久备份，先隔离试装再同步；备份`tmp/card-settings-runtime-fix-20261212/backup-live-20261212-091403-927640/`，报告`sync-live.json`。没有重置用户偏好、重启/热注入、升版或生成asar；当前修补后的真实游戏效果待用户重载确认。

检索词：迁移任务列表、逐项执行、M00、M01、M12、当前进度、下一项、依赖、验收标准、执行记录、断点恢复、状态回写、首批本人手牌、待游戏验收、扩展任务E01、三行横向列表、卡面卡背特效、自定义卡背同排、cardEffectOptions、effectOptions、Flat UI补登、选中变化但无效果、等待本人普通手牌、seedRegistry、已在场卡牌。
