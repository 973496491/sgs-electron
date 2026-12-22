# 三国杀 OL 小抄开发与客户端资料使用规则

适用范围：本仓库的三国杀 OL 小抄维护、官方客户端配置/协议/窗口排查与解包。由根目录 [AGENTS.md](AGENTS.md) 引入；以下路径均相对仓库根目录。

## 按任务查找资料

| 当前任务 | 资料入口与处理方式 |
|---|---|
| 小抄新增功能、修复、UI/配置与模块拆分 | 先读下方“小抄架构与 AI 开发约束”，再检索架构表中对应功能的真实入口、状态和生命周期；按任务范围增量修改。 |
| 油猴脚本打包、Tampermonkey 单文件导出 | 先读架构表“油猴单文件交付”，按 `daxiaochao-doc-rainbow` 校验装配。以当前工程版本为准，从 `electron-next/version.json` 读取版本号，导出到根目录 `三国杀打小抄-油猴-v{版本号}.user.js`。同版本直接覆盖，不备份旧油猴脚本。核对文件名版号与 `@version`、`XIAOCHAO_VERSION` 一致，文件内容与工程主脚本逐字节一致。该浏览器快照不走 Electron `pack.cmd` 或 Roaming 安装。 |
| 发布文件新增、删除、改名、移动或打包安装 | 遵守“发布映射与文件增删”；同步唯一发布映射，覆盖 Roaming 中相关加载文件，不能只修改源码或脚本内文件列表。 |
| 已有小抄功能、混淆代码 | 先检索 [代码架构表](doc/代码架构表.md) 和 [彩虹表](doc/彩虹表.js) 的 `manualLookupNotes`，再查具体 decoder 的 `all/used` 和源码。 |
| 牌上标记、牌面标记、卡牌标记、族荀攸百出 | 先读 [牌面标记链路](doc/牌面标记链路.md) 和 `manualLookupNotes.cardFaceMarks`。区别 `Card.TagArr1` 技能标签与 `ui.tempCardTag` 临时标签，沿已有 `AddShunJiCardTags` 核对刷新后补回，保留原生及小抄已有挂钩。 |
| 官方客户端解包或资料完整性 | 先读 [OL 解包指南](doc/sanguosha.md) 的核验记录和缺项清单，再检查本地实际有哪些原包、明文、工具和索引。 |
| 协议与消息字段 | 有 `protocol_map.tsv` 时先查映射，再到同一快照主程序核对注册、字段读写与 `Deal*` 处理；最后对照小抄 `SGSMODULE -> main -> logic` 和调试窗口中的实际消息。 |
| 窗口、类与挂钩方法 | 有 `window_class_registry.tsv` 时先定位注册，再核对类实现、实例获取和生命周期；本仓库类解析为 `laya.class`，指南示例 `QI.class/handleRuntimeEvent` 不能直接当作现有入口。 |
| 原生事件 | 有 `event_names.tsv` 时先检索，再核对派发点与监听条件；脚本自己定义的事件可能不在原生事件表中，缺项本身不能证明事件无效。 |
| 活动、武将、皮肤、卡牌配置 | 先定位解密 JSON 和主程序中的使用位置；活动时间结合客户端服务器时间与实际判断实现，配置存在不等于当前账号可领取、持有或可见。 |
| 原始卡面、图集拆分与合并 | 先查 OL 指南的“卡牌拆分与原位合并”，离线卡牌素材统一在 `卡牌归档/`；使用 `tools/card_atlas.py` 与匹配的 atlas/图片；核对哈希、物理像素、scale、共享坐标和RGBA往返。不以UI预览常量或已加载的 `baseCardTexMap` 项数证明完整图集。 |

三张 TSV 是从主程序生成的辅助索引，不是官方包内默认附带文件；缺少索引时可直接查主程序注册与调用点。资料搜索应围绕当前功能进行，完整解包清单不自动扩大当前任务范围。

## Git 提交范围与精简信息

- 用户明确要求提交时，提交本次任务的代码、必要测试和文档；先核对工作区与暂存区，保留其它任务及用户既有未提交改动。同一文件混有不同任务时按差异分段暂存，不因文件被本次修改就整份加入提交。
- 标题用一句简短中文概括主要效果；功能、行为或多项修改须在正文按主题分点说明具体改了什么，交代主要功能范围、关键行为变化和必要的验证结果，让未读对话的人也能理解本次提交。新增、合并、删除的功能或开关写清名称；“优化流程”“修复问题”等泛称不能代替实质说明。仅简单文案等单一微小修改可只写标题。
- 精简是去掉重复和过程信息，不是省略主要改动；正文条数按实际范围决定，不机械限制为1～3点。避免复述对话、排查过程、逐文件清单、日志、哈希或完整测试记录，深入实现和部署细节保留在相关文档。
- 提交前检查暂存差异和相关验证结果，确保提交内容与说明一致；完成后告知短提交号和标题。用户只要求本地commit时，不推送远端、不改写既有历史，也不据此修改版本号。
- 本节规范已获授权的Git提交，不把普通开发、验证或同步任务解释为自动提交授权。

检索词：Git提交、git commit、提交范围、分段暂存、精简提交信息、主要修改、保留未提交改动。

## 脚本版本由用户决定

- **未经用户明确要求，不修改脚本版本号**。修复、新增功能、制作验证版、检查、同步游戏环境或打包本身，不构成自动升版授权；不得为区分测试批次自行递增、补后缀、回退或覆盖用户版本。
- 保护范围包括工程`electron-next/version.json`、主脚本`@version`、`XIAOCHAO_VERSION`、实际游戏加载脚本及同目录版本记录。日常装配与同步沿用既有版本，不先改JSON再借构建器自动盖章。
- 只有用户明确指定新版本/要求调整版本，或用户本人在打包交互中输入新版本时，才按其要求更新并保持相关标记一致。工具支持`--version`和版本写回，不表示AI可以自行使用这些能力。
- 发现版本标记不一致时先核对和报告差异，不擅自选择一个版本覆盖其它位置；与版本无关的调查、实现和验证可继续。本条是用户2026-11-21明确新增的约束，优先于此前由助手自行升版的历史做法。既有版本不自动回退。

检索词：版本号、未经用户明确要求、不自动升版、不擅自回退、保留现有版本、version.json、@version、XIAOCHAO_VERSION。

## 同名武将全表纳入

- 用户明确要求：**只要是同名武将，全部纳入本地/十周年选肤候选**。扫描完整配置表，按完整显示名、官方本体名、官方父本体和已有明确同义关系归组；版本前缀从两端配置中的明确关系自动学习，不靠手写前缀列表，也不以武将ID段、模式类别或少量测试角色作为候选准入白名单。
- 同一完整武将版本名跨OL/十周年只建一个页，保留神/界/武/乐/星等完整版本名；不能按姓氏或任意包含关系把不同人物串组。只有原始数据确实名字/关联不足、无法判为同名时才列为待归属，必须记录原因，不默默过滤。
- 全部同名静态配置先收为候选，不以旧版本表缺图或尚未逐个下载作为删除条件。选择时验证真实图片，失败保留原选择并提示；无静态配置、无资源字段等写入审计，同名关系本身仍保留，不能伪造可用图。归组规则本身不授权启用动态/语音；用户2026-11-21另行要求动态后，按迁移报告第17节的格式、动作和生命周期验证范围接入，不将静态归组完整性当成全量动态兼容证明。
- 同一页中不同源ID引用同一素材只摆一项，保留所有原始引用并兼容旧偏好。**2026-11-24用户更新同名皮肤展示规则**：同一完整武将版本页按完整皮肤名去重，跨OL/十周年同名优先OL（无论静态/动态），无同名OL时十周年动态优先静态；十周年同名不同素材也只显示一项，取代此前“不同图同标题均保留”。比较时仅去首尾空白及展示前缀`动态·`，不按包含关系匹配、不跨页删除，缺名继续按素材区分；无动态播放器时保留静态。原始候选/官方动静配对/旧偏好不删不迁移，保持按选择验证与失败保留。必须生成全表覆盖/缺项审计，不让用户通过逐个换将才发现漏组。
- 这是选肤候选与显示层规则，不据此改写真实武将身份/技能、协议或持有状态；原生互通表可保持历史基线，但不得再把其排除范围作为十周年候选白名单。版本号继续遵守用户明确授权规则。

检索词：同名武将全表纳入、全部同名、全表覆盖、不手写前缀、按需验证、同素材去重、完整版本名、覆盖审计。

## 小抄架构与 AI 开发约束

适用于后续小抄功能开发、修复、重构及其加载集成。目标是在人工主要验收功能的情况下，让 AI 能限定修改范围并验证实际行为。以下是增量开发约束，不表示现有脚本已经完成模块化；用户当前明确要求优先。日常任务由 AI 根据这些边界选择实现，不要求用户逐项批准类名、文件划分或内部接口。

### 模块边界与拆分尺度

| 职责 | 边界 |
|---|---|
| 启动与生命周期 | 负责装配依赖、注册功能、通知进入/退出场景和释放资源；具体选牌、皮肤等规则留在所属功能。 |
| 客户端适配 | 集中封装本次涉及的场景、本人手牌、座位、原生调用与客户端兼容差异；复用已核实入口，避免各功能重复探测混淆字段。 |
| 公共基础 | 提供配置读写、调试日志、订阅/清理和挂钩协作能力；按已出现的共享需求提取，不提前搭建通用框架。 |
| 独立业务模块 | 整理选牌、自动手气、本地皮肤、皮肤屏蔽、牌面标记、身份显示、战绩等按实际职责划分；各自维护规则、状态与对外接口。 |

- 拆分依据是“哪些行为一起变化、由谁维护状态、能否独立验证”。同一功能的界面、操作和清理可放在一个内聚模块，复杂后再拆；不为每个按钮或函数创建类。
- 类、对象、闭包模块都可用；类适合封装状态与生命周期，纯筛选/排序规则优先普通函数。禁止将所有功能合并进万能类，也不要通过深继承、多层转发或大量碎文件增加理解成本。
- 优先复用现有明确接口；业务模块不直接修改其他模块内部状态或形成循环依赖。确有共享需求时抽取有归属的公共能力，不把全部功能对象塞入一个任意访问的全局上下文。

### 状态归属与依赖接口

- 每份可变状态由一个模块负责写入和清理。区分持久偏好、页面状态、当前对局状态和异步任务状态；退出对局应清理局内对象及任务，不误删需要保留的用户偏好。
- 跨模块明确提供输入、结果与必要失败原因，直接函数依赖或已有事件均可；只有真实解耦需求才增加事件层。跨 IIFE 复用已存在的明确桥接，不依赖局部变量穿透作用域或页面同名 `laya`，不随意扩大 `window` 导出面。
- 只读查询与会选牌、发请求、改模型的操作分开，名称和文档说明副作用。现有 `laya.card()` 无参可能执行全选，不能用作只读手牌查询；当前手牌、有效花色、原生选牌权限应沿已核实链获取。
- 客户端适配负责能力探测和兼容，业务模块负责策略与场景规则。执行副作用前重读当前场景/对象和条件，避免把初始化时取得的对象永久缓存用于后续对局。

### 初始化、清理与挂钩协作

- 功能必须在真实的启动、面板或事件链中接通，并明确初始化时机、启用条件、场景门槛和清理入口；不以“函数定义存在”证明已启用。名称为 `init/dispose` 等只是可选形式，不要求改名现有入口。
- 定时器、事件订阅、观察器、DOM、原生挂钩分别指定维护者；重复调用初始化不能重复注册。开关关闭时停止该功能不再需要的任务，页面/场景重建时释放旧引用并按需要补装，保留负责再次启用的必要监听。
- 异步任务与重试按任务身份或场景身份隔离；旧回调失效后不能写入新局或清理新任务。重试要有明确停止条件与合理预算，重复入口合并任务，避免每次通知都重新开启完整轮询；已有任务机制可满足需求时直接复用。
- 包装原生方法前查找已有包装器及依赖功能，保留原来的 `this`、参数、返回值和异常语义，除非当前需求明确改变对应行为。按目标对象/原型与方法保证幂等，避免后装覆盖前装。
- 卸载时只有当前方法仍属于本功能包装器才直接恢复原描述符；若后续包装器依赖本层，则通过协作注销或停用本层副作用处理，不能用旧快照覆盖整条链。牌面标记等共享入口还须保留专项文档要求的已有挂钩。
- 失败、跳过与已执行要能从既有调试窗口区分；沿 `appendLocalSkinDebugLine()` 及现有跨 IIFE 日志桥输出必要信息，不另建控制台日志通道，也不强行打开调试窗口。
- **新增日志分类规则（2026-11-19）**：必要功能诊断使用 `appendLocalSkinDebugLine('[模块名] 事件 内容', false, 'debug')`；显式 `debug` 类型和有效模块前缀缺一不可。接口原文、游戏接口检查、心跳/周期巡检使用 `api`，可选第四参响应名沿用前缀拦截。所有旧的未分类调用、未知类型、格式不合规调用默认归 api，关闭接口打印后直接丢弃，不缓存也不写隐藏 DOM；不能以 `force` 或将接口数据伪装 debug 绕过。异步块与跨 IIFE 桥同样传类型，禁止旁路输出。细节及回归入口见 [debug窗口文档](doc/debug窗口文档.md) 的“日志默认屏蔽规则”；新日志需验证接口关闭时只保留合规 debug。
- 旧日志包装器（如 `logEightIdentity`）必须固定或默认归 `api`，不能只排除少数标签后把其它旧/未知标签自动标成 `debug`。必要的新功能诊断由新调用点明确分类；测试同时覆盖真实业务入口、未知标签和 force，不能把旧请求/处理结果的刷屏日志当成正常调试区的保留项。

### 渐进迁移与实际加载

- 新功能在明确业务边界内实现；修改旧功能时，只迁移完成当前任务所需的部分，并保留无关行为、配置兼容与可回退路径。普通修复不自动扩大为全量重写、整文件反混淆、批量改名或框架替换。
- 源码组织和交付形式分别选择。可先在现有 `daxiaochao.user.js` 内用对象/闭包建立边界；需要拆文件时，核对加载顺序、作用域、运行环境和唯一维护源，接通实际注入或生成流程，不能只创建未加载模块。
- 单个 userscript 仍可作为最终交付文件。当前规则不表示仓库已有模块构建器，不要求为模块化引入构建工具；若按任务新增生成流程，说明源文件与产物关系并验证产物可加载。继续遵守 `AGENTS.md` 的 asar 限制。

### 发布映射与文件增删

- **唯一配置**：[electron-next/release-files.json](electron-next/release-files.json) 是已建立的小抄发布文件映射，打包与安装共用这一份配置。打包时随发布文件夹带上配置副本，安装直接读取包内副本，不依赖开发仓库。此配置是文件搬运映射，不是运行时自动加载清单，也不替代现有模块装配定义。
- **具体入口**：双击 [electron-next/pack.cmd](electron-next/pack.cmd)，调用 Python [scripts/package_release.py](electron-next/scripts/package_release.py)。入口优先使用工程 `.venv-release/Scripts/python.exe`，否则使用 `py -3` 或 `python`；`xcProjectRoot` 固定为 `C:\Users\97349\Downloads\electron\electron-next`，桌面副本为 `小抄打包.cmd`。工程迁移或入口变更须同步变量及桌面副本。旧 `scripts/package-release.ps1` 已由 Python 打包器替代。安装模板仍为 [scripts/install.cmd](electron-next/scripts/install.cmd)、[scripts/install.ps1](electron-next/scripts/install.ps1)，共用路径助手 [scripts/release-common.ps1](electron-next/scripts/release-common.ps1)，由 `packageFiles` 复制到包根目录；解压 ZIP 后双击 `install.cmd`，安装端不要求 Python。

当前 `files` 的业务分组如下，具体逐文件来源始终以 JSON 映射为准；素材目录按清单逐项登记，不表示打包器递归收集目录。

| 仓库来源（`sourceRoot=repo`） | `%APPDATA%\SGSOL` 下的安装位置（`target`） |
|---|---|
| `electron-next/resources/daxiaochao.user.js` | `三国杀打小抄.js` |
| `electron-next/src/features/hand-cards.js` | `modules/features/hand-cards.js` |
| `electron-next/src/features/top-marquee.js` | `modules/features/top-marquee.js` |
| `electron-next/src/adapters/hand-cards-client.js` | `modules/adapters/hand-cards-client.js` |
| `electron-next/src/features/card-theme.js` | `modules/features/card-theme.js` |
| `electron-next/src/adapters/card-theme-client.js` | `modules/adapters/card-theme-client.js` |
| `electron-next/src/electron/card-theme-assets.js` | `modules/runtime/card-theme-assets.js` |
| `electron-next/resources/card-themes/tarot/manifest.json` | `card-themes/tarot/manifest.json` |
| `electron-next/resources/card-themes/tarot/faces/` 中已登记的36张PNG | `card-themes/tarot/faces/` 对应文件 |
| `electron-next/resources/card-themes/tarot/ranks/` 中A、2～10、J、Q、K共13张PNG | `card-themes/tarot/ranks/` 对应文件 |
| `electron-next/resources/card-themes/tarot/suits/` 中heart、diamond、spade、club共4张PNG | `card-themes/tarot/suits/` 对应文件 |
| `electron-next/src/electron/release-update.js` | `modules/runtime/release-update.js` |
| `electron-next/src/electron/release-bootstrap.js` | `modules/runtime/release-bootstrap.js` |
| `electron-next/src/electron/release-install.js` | `modules/runtime/release-install.js` |
| `electron-next/scripts/install.ps1` | `modules/runtime/install.ps1` |
| `electron-next/scripts/release-common.ps1` | `modules/runtime/release-common.ps1` |
| `electron-next/version.json` | `version.json` |

2026-10-17 已接入自动安装及屏蔽弹幕模块；2026-10-21塔罗第一阶段建立两个装配模块和素材读取模块，同日17:59素材批次扩展至36款底图、13个共用点数和4个花色。2026-10-22加入release-bootstrap，当前53张PNG加素材清单，共67个业务文件。手牌、屏蔽弹幕和卡面模块装配进主脚本，更新/安装/素材读取模块由宿主主进程实际 require。旧客户端已有的Electron remote桥可加载随包素材接口和更新引导；兼容链已用Electron10验证，无需覆盖宿主main或重建asar，不能省略引导、读取模块和安装协调器。自动安装只接受新协议包；安装顺序固定为其它业务文件、废弃文件、主脚本、最后版本记录。本机私有配置不打包，`remove` 当前为空。

映射采用逐文件的 `files` 条目，字段约定如下；打包文件夹内使用 `files/` 加 `target` 保存文件，安装再按同一 `target` 落到目标目录。

| 字段 | 含义 |
|---|---|
| `sourceRoot` | 来源根目录：`repo` 表示仓库根目录，`sgsol` 表示当前用户 `%APPDATA%\SGSOL`。工程中已维护的文件优先以仓库为来源；仅存在于 Roaming 的必要配套文件显式使用 `sgsol`。 |
| `source` | 相对于来源根目录的文件路径。 |
| `target` | 相对于安装根目录 `%APPDATA%\SGSOL` 的文件路径；允许与来源路径、文件名不同，不写死用户名或 C 盘绝对路径。 |

`packageFiles` 使用相同条目字段，但 `target` 相对于发布包根目录，只用于携带安装工具，不复制到 Roaming；当前为 `install.cmd`、`install.ps1`、`release-common.ps1`。映射文件自身由打包器固定复制为包根目录 `release-files.json`，安装器只消费 `files/remove`。

- **收集范围**：小抄主脚本、剥离业务模块、客户端适配及实际需要的辅助脚本/资源都显式登记，尤其不得遗漏 `%APPDATA%\SGSOL` 中与小抄有关的入口和配套加载文件。不将账号配置、缓存、日志、历史 `.bak` 或整个 Roaming 目录加入映射。
- **同步义务**：新增发布文件时增加条目；删除文件时移除旧条目；改名、移动或改变安装位置时同步 `sourceRoot/source/target`。这些更新必须与对应文件变更一起完成，不能留待打包时人工补齐。纯内容修改且路径不变无需机械修改映射；与发布无关的测试、文档不登记。
- **卡面素材引用校验**：打包器在创建发布目录前校验映射内 `card-themes/*/manifest.json` 的faces/ranks/suits引用；每个非空PNG路径必须有对应 `files` 条目，缺项立即失败。null或空字符串保留原生回退语义；不会自动扫描目录或把整份卡牌归档加入包。新增图时须同时维护素材清单和发布映射。桌面 `小抄打包.cmd` 共用此校验，入口改动同步工程与桌面副本。
- **删除与旧路径**：同一配置的 `remove` 列表记录已废弃的小抄安装相对路径。删除发布文件或改变其安装目标时，移除旧映射并登记旧 `target`，供安装脚本清理旧文件；仅改变来源而安装目标不变时不登记删除。`remove` 不包含当前有效目标，不使用通配符或整目录清空；只处理明确废弃的小抄文件，保留用户数据。
- **脚本职责**：Python 打包器按映射复制文件、同步暂存版本、极限压缩，再按用户选择决定是否发布 COS。手动和自动安装共用 `install.ps1/release-common.ps1` 与包内映射；自动入口使用本机运行时安装器，不直接执行 ZIP 中的脚本。当前为 67 个业务文件、3 个包根安装工具和 1 份映射，共 71 个文件。Python/SDK/凭据仍仅在开发端，客户端安装使用系统 Windows PowerShell 5.1 和 .NET。
- **输出与使用**：每次打包生成全新的 `electron-next/release/xiaochao-年月日-时分秒-毫秒/` 及同名 `.zip`，保留文件夹，不合并旧目录或覆盖已有 ZIP。业务文件位于包内 `files/`，安装工具和映射位于包根目录，ZIP 内保留一个完整发布文件夹；压缩成功即打开资源管理器并选中 ZIP，之后才开始可选上传，双击脚本结束后保留窗口显示结果。`show_archive -> select_archive_in_explorer` 使用 Windows `SHParseDisplayName/SHOpenFolderAndSelectItems` 传 Unicode 路径，避免把 `/select,"路径"` 作为 Python 参数再次转义而打开错误位置；失败回退 `os.startfile` 打开实际 ZIP 父目录，并说明未选中文件。两个入口都失败时显示绝对路径，不把已完成的打包判为失败。手动安装仍消费解压后的业务载荷；自动安装使用独立暂存目录并保留下载 ZIP。两者都不清空用户目录。
- **极限 ZIP**：默认优先调用 PATH 或标准安装目录中的 `7z.exe`，使用 `a -tzip -mx=9 -mm=Deflate -mfb=258 -mpass=15`；UTF-8 临时列表逐项指定映射文件，完成后清理列表。保留标准 Deflate ZIP，Windows 自带解压可读取。找不到 7-Zip 时使用 Python `zipfile.ZIP_DEFLATED`、`compresslevel=9`。这是两种实现各自的最高压缩设置，不承诺不同压缩器得到完全相同体积。压缩失败返回 1，保留已生成目录，不执行上传。
- **Python 环境与依赖**：2026-10-17 已核实 `C:\Python314\python.exe` 为 Python 3.14.4，pip/TLS/zlib 正常，无须升级解释器。在工程创建 `.venv-release`，安装 [scripts/requirements-release.txt](electron-next/scripts/requirements-release.txt) 中固定版本 `cos-python-sdk-v5==1.9.44`，`pip check` 通过。重建命令（在 `electron-next`）：`python -m venv .venv-release`，然后 `.venv-release\Scripts\python.exe -m pip install -r scripts\requirements-release.txt`。SDK 导入只发生在上传时，`--no-upload` 可仅用标准库/7-Zip 打包。
- **版本来源与交付**：[version.json](electron-next/version.json) 是统一维护入口，采用三个数字分段。在 `electron-next` 执行 `npm run build:userscript`，除装配模块外还同步工作脚本头部 `@version` 与唯一业务常量 `XIAOCHAO_VERSION`；`npm run check:userscript` 同时检查模块和版本是否过期。无需打包即可同步工作脚本，默认不写实际 Roaming。客户端检测仍优先实际加载脚本头部 `@version`，缺失才回退同目录记录，因此单改工程 JSON 而未装配/同步实际文件，不会改变当前客户端。原 `_0x43f342/_0x38a6c4` 已移除，请求参数、标题、更新提示统一引用 `XIAOCHAO_VERSION`。2026-10-23起交互打包先读取工程版本，回车沿用或输入新版本，通过 `release_version.save_project_metadata` 同步写回工程记录和脚本两个版本标记；版本保存后再输入更新文案，写回主脚本 `_0x378fb5` 的字符串，回车保留，中英文分号沿原链转为换行。`--version` 也改为写回工程，`--notes` 可直接提供文案；没有终端且没显式参数时保留工程文件。`stamp_release` 继续只处理暂存副本并兼容旧包版本常量，底层 `build_release(..., version)` 的暂存盖章接口不变。
- **上传选项 / COS 自动上传**：桌面 `小抄打包.cmd` 与工程入口共用 `package_release.py:choose_upload`。版本和文案完成后，无上传参数标志时询问 `1 仅本地打包 / 2 打包并上传到云端`，回车默认1；上传问题无交互输入或EOF也仅本地，Ctrl+C取消。版本/文案问题遇EOF取消构建，已保存的前一步保留。`--upload/-Upload` 与 `--no-upload/-NoUpload` 互斥并跳过询问；`--upload-only` 是显式补传，不再询问。仅本地模式不读取 COS 配置、不请求云端。选择上传后，`upload_release` 从 ZIP 内取版本并检查与脚本一致，签名读取已有 `releases/version.json`，拒绝用旧版覆盖较新版本；随后先上传 ZIP、再上传固定路径的 JSON，只有两步都成功才报告发布完成。JSON 为 `version/packageKey/publishedAt`，使用 `application/json; charset=utf-8` 和 `Cache-Control: no-store, max-age=0`。`--upload-only` 也按该 ZIP 内记录发布，不使用后来变更的工程版本。需要所选目录的 `cos:GetObject` 和 `cos:PutObject`；ZIP 仍限单次 5 GB。2026-10-22按用户授权保留桶默认私有，以桶策略仅允许匿名 `GetObject` 读取 `releases/*`，不开放列举、写入或其它路径；后续同前缀新包自动继承该策略。上传配置 `cos-upload.local.json`、环境变量及官方 SDK 使用方式沿原规则，凭据不进入 Git 或发布包。参考 [Python SDK](https://cloud.tencent.com/document/product/436/12269) 和 [PUT Object](https://cloud.tencent.com/document/product/436/7749)。
- **本机更新配置**：公开更新目录可匿名GET，普通客户端不需要 `cos-update.local.json`。已有本机配置仍可签名GET；上传密钥只留在开发端，不下发页面或打入发布包。桶ACL不变，公开权限仅来自用户授权的 `releases/*` 只读策略。宿主注入下载目录、共享 installer 和显式 restart 回调；用户点击“下载并安装”后自动完成下载及安装，成功提示“重启客户端 / 稍后”，仅点击重启才退出当前游戏。安装失败可用已下载 ZIP 重试，不重新下载。
- **自动安装与恢复**：`release-install.js` 按目标目录合并任务，隐藏启动本机 `modules/runtime/install.ps1 -ArchivePath <ZIP> -ExpectedVersion <版本> -TargetDirectory <userData>`。PS 用单根目录暂存解压，拒绝路径越界、链接、重复路径、超过 5000 条目或 512 MiB 解压内容；核对协议、映射、包内脚本/版本和目标版本，自动模式拒绝降级。所有将修改的文件先备份并写 `.xiaochao-install-state.json`，逐文件原子替换，主脚本和版本最后写；失败按记录恢复，失败恢复资料保留。下次 `-RecoverOnly` 可继续恢复。`.xiaochao-install.lock` 用系统独占文件锁防跨进程并发，暂存和备份只清理自建 GUID 工作目录，ZIP 保留。
- **手动安装进度与成功判定**：双击 `install.cmd` 默认传 `-ShowProgress`，列出检查、备份、逐文件写入、校验和清理七步，最终显示成功/失败、版本/目录及重启提示，保留窗口。详细输出保存到目标目录 `.xiaochao-install-logs/install-<时间>-<GUID>.log`；失败列出所处步骤与恢复状态。共用安装器在删除事务记录前以 .NET SHA256 核对源/目标内容及废弃文件清理结果，校验失败执行原恢复链。无开关的自动调用继续只输出 `XC_INSTALL_RESULT`；CMD 保持 ASCII、PS1 为 UTF-8 BOM。手动成功仍消费包内业务文件，再次安装需重新解压，脚本会明确提示。仅文件内容变更，无须改发布映射。
- **加载与退出协调**：实际宿主 `read-local-script`、仓库版本地脚本协议读取均先等待 `whenIdle()`；恢复失败时阻止注入，禁止转旧远程脚本兜底。仓库版资源解析优先使用已安装的 Roaming 主脚本。用户在安装途中退出时 `before-quit` 先等安装/恢复结束再退出；关闭窗口不会杀掉正在提交的安装器。成功不热替换页面，重启才完整加载新模块。诊断沿用 `app-log.txt`，不新增控制台日志。
- **跨机器首次接入**：没有宿主启动检查的旧客户端，先手动安装一次包含 `release-bootstrap.js` 的完整包。主脚本 `bootstrapLocalReleaseUpdates` 经已有 `window.electron.remote` 将窗口ID交给主进程引导，不依赖游戏对象就绪；模块安装后续 `read-local-script` 等待/恢复屏障和退出等待，并执行更新检查。旧Electron10的 `_invokeHandlers` 能力已实测；缺失该能力则明确失败，不无保护地自动安装。首次脚本读取发生在引导之前，不能据此宣称改造了宿主最早读入时机。引导与已有宿主按同一窗口、版本记录路径及清单URL合并检查，避免重复弹窗；普通网页跳过，现代宿主保留自己的启动入口。发布包不含宿主main/frame或asar。
- **固定密钥配置**：打包端模板为 `cos-upload.example.json`，真实文件为被 Git 忽略的 `cos-upload.local.json`，字段 `bucket/region/prefix/secret_id/secret_key`；对应 `COS_BUCKET/COS_REGION/COS_PREFIX/COS_SECRET_ID/COS_SECRET_KEY` 环境变量优先，默认前缀 `releases/`。`.venv-release` 和真实配置均不进入发布包。客户端本机读取配置与打包配置分别维护，业务包只携带无凭据的检查代码。
- **上传失败与重试**：缺少配置/SDK、权限错误或上传失败返回 2，保留 ZIP，打印 `pack.cmd --upload-only "<zip路径>"` 用于不重新打包的补传。网络错误、429、5xx 最多尝试 3 次，每次重新打开文件；403 不重复重试。SDK 关闭内部重复重试及原始日志，错误输出仅含状态/错误码，不打印密钥；收到 ETag 才报告上传完成，避免把重定向响应误判成功。本地 ZIP 已在上传前定位，上传失败不重复打开目录。
- **参数与维护**：`pack.cmd --output-directory <新目录> --sgsol-directory <Roaming来源目录>` 调整路径；`--compression-tool auto|7zip|python` 选择实现；`--no-open` 禁止资源管理器定位；`--upload` 明确上传，`--no-upload` 明确仅本地打包；两者均未指定时按上述交互规则选择；`--cos-config <JSON路径>` 指定认证配置；`--version <版本>` 同步保存工程版本后打包；`--notes <更新文案>` 保存工程文案后打包；`--upload-only <ZIP路径>` 补传 ZIP 及版本清单，与 `--version/--notes` 互斥且不读写工程元数据。原长参数别名保留，旧 `Windows` 压缩选项映射到 Python level 9。打包可写回版本和文案，但不自动重建功能模块，也不部署实际 Roaming；安装仍支持 `install.ps1 -TargetDirectory <安装目录>`。
- **搬运边界**：仅接受各自根目录内的相对文件路径；拒绝越界路径、链接重定向、把有效目标列入 `remove` 或按目录删除。缺失文件/复制移动失败会返回非零退出码，不静默漏文件；自动安装还核对包协议和版本，落盘内容校验沿上述安装链；这些检查不等于游戏内验收。
- **脚本验证**：`node electron-next/tests/release-package.cjs` 在临时目录通过实际 CMD/Python 打包、Windows 自带解压和 PowerShell 安装器验证 12 项：两种 ZIP 的完整内容及顶层目录、中文/空格/方括号路径、覆盖移动、映射增删改名、废弃路径限制、已有 ZIP 和用户配置保留。`.venv-release\Scripts\python.exe tests\release_upload.py`（在 `electron-next`）通过真实 SDK + 回环 HTTP 服务验证上传文件字节、签名、路径编码、重试预算、403、重定向、配置隔离、补传及缺配置时保留 ZIP；不连接真实 COS，不安装到真实 Roaming。真实云上传结果单独记录于架构表，不把回环测试当成云端验收。
- **范围限制**：自动安装只改映射声明的 userData 业务文件，保留账号、用户配置、认证文件、缓存和日志；不更新 Electron 本体、不编译 asar、不自动中断当前对局。事务备份仅用于本次安装失败/中断恢复，不扩展成通用备份框架；主进程日志走 `app-log.txt`，userscript 仍按原规则写调试窗口。
- **版本检查验证**：`tests/release_upload.py` 当前 17 项，包含发布顺序、失败不写版本清单、旧包防倒退和暂存版本隔离。`node electron-next/tests/release-update.cjs` 默认执行离线/回环检查；显式设置 `XC_UPDATE_LIVE_DIR` 可使用指定本机配置读取真实 COS，设置 `XC_UPDATE_HOST_MAIN` 可验证实际宿主包装器。这两项测试拦截 dialog，不弹真实窗口、不安装文件；`XC_UPDATE_TEST_REPORT` 可输出运行引擎与结果。已用实际 Electron 10.4.5 的 Node 12.16.3 验证完整 11 项；真实可见弹窗与游戏场景效果仍由用户启动验收。
- **客户端下载验证**：`node electron-next/tests/release-download.cjs` 默认验证 15 项：目录/同桶限制、官方 SDK 中文签名样例、流式字节、并发及同名文件保留、403/重定向/非 ZIP/超限/中断/超时/磁盘错误、稍后不下载、完成定位、手动重试和关闭清理。设置同样的 `XC_UPDATE_LIVE_DIR/XC_UPDATE_HOST_MAIN` 后增加真实宿主下载检查，目标限定在测试临时目录，核对与已发布 ZIP 字节一致及本地脚本/版本不变；共 16 项，已在实际 Electron 10.4.5 / Node 12.16.3 通过。测试不打开真实弹窗或资源管理器。
- **自动安装验证**：`python electron-next/tests/release_install.py` 验证真实 PowerShell 安装、版本最后提交、写入失败恢复、残留事务恢复、文件锁及坏包/路径/协议/版本边界；`node electron-next/tests/release-auto-install.cjs` 验证下载后自动安装、重试复用 ZIP、窗口关闭不打断提交、读取等待和并发版本隔离。设置 `XC_INSTALL_LIVE_HOST`、`XC_INSTALL_LIVE_USERDATA` 后，实际宿主链路会从真实 COS 下载并只安装到临时副本；测试还验证 before-quit 在提交后才退出，实际 userData 不升级。`XC_UPDATE_TEST_REPORT` 保存引擎/结果。PowerShell 5.1 的 `File.Replace` 第三个参数必须用 `[NullString]::Value`，普通 `$null` 会被转换为空路径；脚本含中文路径，保留 UTF-8 BOM。

检索关键词：`发布映射`、`文件增删`、`release-files.json`、`sourceRoot`、`source`、`target`、`remove`、`Roaming加载文件`、`打包安装`、`同步映射`、`绝对定位`、`桌面打包`、`Python打包`、`极限压缩`、`7-Zip`、`compresslevel=9`、`package_release.py`、`cos_upload.py`、`cos-upload.local.json`、`COS自动上传`、`固定密钥`、`PutObject`、`upload-only`、`no-upload`、`release_upload.py`。

### 修改后同步游戏环境

- **默认执行**：用户已明确要求修改完成后同步游戏环境。后续小抄功能、UI、配置、修复和模块修改，在装配、相关验证与文档更新完成后，自动同步到实际游戏加载位置；不需要用户每次再说“同步”，不以“仅改了工程源码”作为交付完成。仅调查/文档任务无需部署；用户该次明确要求只改源码、暂不同步或指定其它环境时以该次要求为准。
- **确定目标与范围**：先核对实际客户端的 `read-local-script -> scriptPath` 及模块加载入口，结合唯一 `electron-next/release-files.json` 的 `files/remove` 定位此次涉及的文件。本机已确认实际 `F:/Game/SGSOL/resources/app/main.js` 从 `%APPDATA%/SGSOL/三国杀打小抄.js` 读取，`script/electron_frame.js` 在 `dom-ready` 注入；这些是本机事实，迁移环境时重新核对，不把开发路径写入发布映射。比较源/目标内容，只同步本次改动需要的文件；模块改动须同步装配主脚本及相关配套源，版本变化同步版本记录并最后提交。不要盲目覆盖目标中无关的用户改动、账号配置或缓存。
- **同步步骤**：使用目标目录 `.xiaochao-install.lock` 的系统独占文件锁，锁内重新检查差异及 `.xiaochao-install-state.json`；存在未恢复事务时先沿现有安装恢复链处理，不能绕过事务覆盖。写入前保留可定位的备份，以同目录临时文件和原子替换写入；失败恢复已修改文件。多文件变更遵守现有安装顺序和事务机制：其它业务文件、废弃文件、主脚本、最后版本记录。只处理明确映射文件，不清空目录。
- **部署验收与记录**：同步后核对源/目标 SHA-256，主脚本执行 `node --check`，按风险验证实际部署副本与必要相关链；记录实际目标、变更范围、备份位置及验证结果到对应功能文档。明确区分“已写入游戏环境”与“当前页面已重新加载/游戏内实测”，不要把文件同步当作当前对局已生效。
- **生效边界**：默认不重启/关闭客户端、不热注入当前页面、不发布云端、不打包或生成 asar；告诉用户重载游戏页面或退出重开客户端后加载。无法同步时如实说明具体原因与未完成部分，不能宣称已部署，也不要默认归因代码新旧或要求用户反复确认版本。

检索关键词：`修改后同步游戏环境`、`默认同步`、`无需再次要求同步`、`实际加载位置`、`安装锁`、`原子替换`、`部署验收`。

### 验收、回归与文档

- 已落地的局部装配：整理手牌的唯一源码为 `electron-next/src/features/hand-cards.js` 和 `electron-next/src/adapters/hand-cards-client.js`，屏蔽弹幕的唯一源码为 `electron-next/src/features/top-marquee.js`。修改后在 `electron-next` 执行 `npm run build:userscript`，以 `npm run check:userscript` 检查交付脚本是否同步；不要手改主脚本的三个 `GENERATED MODULE` 区块。装配只更新登记区块及上述两处版本值，不生成 asar，其余手写内容保留。版本同步验证为 `node tests/userscript-version.cjs` 和 `python tests/release_version.py`；各业务模块验证入口见架构表。

- 修改前从需求确定可观察行为及适用场景。简单任务可直接体现在验证与最终说明中，不强制另写方案文件；涉及取舍时在进度中简要说明选择及影响。
- 对关键选牌、状态写入、异步重试和共享挂钩变更，运行相关既有测试；有覆盖缺口时补能证明行为的用例。按改动风险覆盖无上下文、数量限制、重复初始化、晚到数据、切场/重建、关闭/清理及共用入口相邻功能，不要求每次完整扫描所有功能。
- 修复已有缺陷时，有可执行复现就验证修前失败、修后通过；依赖桩应依据已核实的客户端行为或实际证据。不要只断言函数存在、返回成功或某行源码匹配，也不要让模拟桩重复实现同一错误假设。
- 语法检查、单元/模拟测试、真实 DOM 验证、游戏内实测分别表述。数值写入和接口调用不能单独证明图标、选牌或动画效果正确；无法游戏内验证时明确剩余验收点。纯文案、样式和规则文档按风险检查，不为低影响改动强制新增框架或机械测试。
- 在 [代码架构表](doc/代码架构表.md) 对应功能节补充本次涉及的职责边界、状态归属、依赖接口、初始化/清理链及回归/回退要点；已存在的内容只更新变化，不复制整张清单。仅当确有混淆映射或手工核实链变化时更新彩虹表 `manualLookupNotes`。
- 架构约束统一维护在本节，`AGENTS.md` 保留核心要求，相关技能负责发现和执行；功能文档记录已实现事实，不把建议中的类名、模块文件或构建流程写成已存在。仅规则文档修改不必改动业务架构表或彩虹表。

检索关键词：`业务模块`、`状态归属`、`显式依赖`、`生命周期`、`幂等初始化`、`挂钩协作`、`跨 IIFE`、`渐进拆分`、`单文件交付`、`可观察验收`、`相邻功能回归`。

## 已验证的普通版解包方法

- OL 资源路径为 `/220/h5_2/`，不要沿用拼错的 `/220/h52/`；十周年 `/10/pc/` 独立处理。已验证复用十周年官方`laya.sgs`中`CtrUtil`封装及匹配的`resc`解密缓存配置/主程序，步骤、来源及产物见[十周年皮肤读取调查](doc/十周年皮肤读取调查.md)“外部十周年小抄线索与配置解密”；不套OL普通AES参数，也不据此扩大OL `_w`解包完成结论。
- 普通版 `Config.sgs` 是 ZIP，内部 `.sgs` 按指南 Key/IV 做 AES-128-CFB（CFB128）解密，再 gzip 解压为 JSON。Node.js 可直接处理原长度密文；每个文件重新创建解密器、重置 IV。
- 若复用客户端 `Ofb_Dec` 的补零流程，解密后须先裁回原始密文长度再解压；不要把补零产生的尾部字节交给 gzip。
- `h5_global_conf.sgs` 是独立的加密启动配置，不在 `Config.sgs` 的文件计数内。`Proto.sgs` 是 ZIP，内部 `client.sgs` 解密/解压后为 `.proto` 文本，不能一律执行 `JSON.parse`，也不能把该协议文件当成全部游戏协议。
- 主程序及引擎 `.sgs` 包是 ZIP。官方 `libs/after.js` 根据 ES6 支持选择 `sgsGame_a.sgs + libs/min/laya_a.sgs` 或普通版配对；仓库 `electron-next/resources/after.js` 是本地替换补丁，不能代替官方加载器。

密钥、下载路径、样本规模和完整步骤统一维护在 [doc/sanguosha.md](doc/sanguosha.md)。文件数、大小及接口状态均是抓取时的证据，后续快照需重新核对。

## 分支与证据边界

- `_a` 的 ES6 分支和 `_w` 的 WASM 加密分支彼此独立。`Config_w.sgs`、`h5_global_conf_w.sgs`、`Proto_w.sgs` 应沿 `IsWasmCrypt -> CtrUtil.Init/CtrUtil.Ctr` 核对；不能套用普通版 Key/IV 后宣称验证通过，当前进度以解包指南记录为准。
- `res/default.res.json` 提供资源分组，`version.json` 提供路径/版本条目；完整归档还需核对启动依赖、图集贴图、动画关联文件、动态路径及失败项。单个版本表不能证明资源已穷尽。
- 保存资料时记录 URL、抓取时间、版本参数、字节数、SHA-256 和解码结果；区分“已下载”“已解包”“已解码验证”“已保存产物”“已在游戏内验证”。查询参数中的日期不是固定历史快照的证明。
- 当前小抄兼容 `ClassName/className`，实际响应还需检查封装层与调用条件；例如 `ClientGameRecordInfoRep` 属于战绩链，不应作为邮件领取响应处理。配置或客户端代码不会提供服务端尚未下发的信息。

## 回写与验收

- 解包方法、分支和完整性进度更新到 `doc/sanguosha.md`；稳定的功能入口与调用链更新到 `doc/代码架构表.md`；用户脚本 decoder 映射只写 `doc/彩虹表.js` 的 `manualLookupNotes`，不手改生成表。
- 小抄日志、打包及源码检查沿用 `AGENTS.md`：调试写 `appendLocalSkinDebugLine()`；按用户授权范围处理 asar；改动 userscript/彩虹表后运行相应 `node --check`。
- 仅调整文档时检查本地链接、移动后的路径和 `rg` 检索；不要将旧快照的配置数或索引行数写成永久验收常量。
