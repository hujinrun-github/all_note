# FlowSpace 方案 3 视觉与交互验收

## 对照依据

选用用户确认的第三张概念稿。下列证据位于本机项目目录 `.codex-run/project-design/`，不参与生产构建。

| 证据 | 内容 |
| --- | --- |
| [原稿](.codex-run/project-design/reference.png) | 方案 3 原始画面，1487 × 1058 像素 |
| [桌面实现](.codex-run/project-design/project.jpg) | 内置浏览器中的项目概览，1487 × 1058 CSS 像素，最终截图 1487 × 1058 像素，DPR 1 |
| [全屏与局部对照](.codex-run/project-design/compare.html) | 原稿与最终截图使用同一个容器和裁切线，拖动或使用方向键检查顶栏、目录、山峰、任务行和笔记基线。两张图在原尺寸下按 1∶1 核对，无需独立缩放或拼接 |
| [手机实现](.codex-run/project-design/mobile.jpg) | 390 × 844 CSS 像素，DPR 1 |
| [窄桌面](.codex-run/project-design/tablet-project.jpg) | 880 × 850 CSS 像素，DPR 1 |

页面以本地 v2 示例数据打开 `/projects/learning`。示例账号为管理员，选中“日语学习”的概览，12 月 13 日有三项待办和两篇关联笔记。首页 `/` 保留跨项目的今日清单。项目详情按实际 URL 高亮“项目”，保留原有的历史、日程计数、项目操作、目录折叠和快速捕获。项目标题、时间、完成情况和笔记均来自应用数据，示例文案不写入前端。

## 视觉检查与修正

| 级别与位置 | 初版问题及影响 | 处理与复查证据 |
| --- | --- | --- |
| P2 · 项目今日清单 | [首版](.codex-run/project-design/initial.jpg)每项重复任务都显示了同一天的日期，手机上会挤压标题 | 日期集中在“今天”标题旁。行内显示重复标识与右对齐时间，保留全天、门槛及阻塞提示。复查[桌面](.codex-run/project-design/project.jpg)与[手机](.codex-run/project-design/mobile.jpg) |
| P2 · 工作台封面 | [首版工作台](.codex-run/project-design/home-initial.jpg)操作组压住山峰，且按钮与背景对比不足 | 新增日程、语音计划和添加任务移到行动清单标题旁。手机将操作另排一行，见[桌面工作台](.codex-run/project-design/new-home.jpg)和[手机工作台](.codex-run/project-design/home-mobile.jpg) |
| P2 · 极窄屏快捷入口 | 320 像素宽度下“任务工作台”最后一字换行，破坏四个入口的对齐 | 加宽首项，调整最小字号与换行规则。复查[小屏工作台](.codex-run/project-design/home-small.jpg) |
| P2 · 登录与账号 | 旧登录画面有模拟按钮和固定日期，手机标题与图案重叠。“忘记密码？”未响应 | 保留真实登录控件，沿用山景与宋体标题，并增加管理员重置说明。复查[登录页](.codex-run/project-design/login.jpg)和[手机登录](.codex-run/project-design/login-mobile.jpg) |

- **布局和字体**　桌面顶栏约 75px，项目栏约 375px。主区横幅高约 236px，任务行高约 69px。标题优先使用宋体，正文使用系统字体。长标题允许换行，笔记摘要单行截断，详情可读全文。
- **色彩和插图**　暖白目录、白色内容区、深色正文与蓝色选中态。山景横幅、学习项目缩略图、标准项目拱门和个人事务绿叶使用独立 WebP，合计约 245 KiB。图标使用 Lucide。插图纹理与参考稿略有差异。
- **数据与状态**　首页计数来自工作区聚合，目录的有限进度读取服务端摘要，无限期显示“持续进行”。项目概览按本地日期的重叠范围展示未结束执行。关联笔记按任务关联顺序去重，概览最多读取两篇，全部笔记在分区内查看。

## 已检查的页面和操作

- [工作台](.codex-run/project-design/new-home.jpg)、[任务](.codex-run/project-design/new-tasks.jpg)、[项目列表](.codex-run/project-design/projects.jpg)、[日历](.codex-run/project-design/new-calendar.jpg)、[笔记库](.codex-run/project-design/new-notes.jpg)、[收件箱](.codex-run/project-design/inbox.jpg)、[搜索](.codex-run/project-design/search.jpg)和[每日总结](.codex-run/project-design/summary.jpg)均检查页面渲染。登录、[用户设置](.codex-run/project-design/settings.jpg)和[账号管理](.codex-run/project-design/admin.jpg)单独检查。
- 实际切换学习、[个人事务](.codex-run/project-design/tablet-personal.jpg)和[标准项目](.codex-run/project-design/tablet-product.jpg)。在手机上进入[笔记分区](.codex-run/project-design/mobile-notes.jpg)，打开[添加任务](.codex-run/project-design/mobile-create.jpg)，取消并回到工作台。检查项目及上述导航页面时，浏览器控制台没有记录应用错误或警告。
- 自动化另覆盖普通账号的管理入口不可见、管理员菜单与 Esc 焦点恢复、目录新建、详情深链刷新、完成门槛、失败重试、精确执行版本、重复任务折叠、跨项目计数同步、关联笔记去重和全部列表。

## 12 月 14 日 · 三个页面的第二轮设计

此次以工作台和项目概览的方案 3 为参照，沿用宋体标题、暖白目录、蓝色选中态和插画。任务、日历和笔记均为实际路由截图，内容来自隔离的 v2 示例接口。改版前后使用的样例数量不同，不能据此推断数据库记录变化。

| 页面 | 改版前 | 桌面 1440 × 980 | 窄屏 880 × 850 | 手机 390 × 844 |
| --- | --- | --- | --- | --- |
| 工作台 | 沿用上一轮布局 | [工作台](.codex-run/project-design/new-home.jpg) | — | [手机工作台](.codex-run/project-design/new-mobile-home.jpg) |
| 任务 | [原布局](.codex-run/project-design/current-tasks.jpg) | [任务清单](.codex-run/project-design/new-tasks.jpg) | [项目目录](.codex-run/project-design/tablet-tasks.jpg) | [项目下拉框](.codex-run/project-design/new-mobile-tasks.jpg) |
| 日历 | [原布局](.codex-run/project-design/current-calendar.jpg) | [周历](.codex-run/project-design/new-calendar.jpg) | [整周](.codex-run/project-design/tablet-calendar.jpg) | [日程清单](.codex-run/project-design/new-mobile-calendar.jpg) |
| 笔记 | [原布局](.codex-run/project-design/current-notes.jpg) | [资料库](.codex-run/project-design/new-notes.jpg) · [专注阅读](.codex-run/project-design/new-reading.jpg) | [三栏](.codex-run/project-design/tablet-notes.jpg) | [笔记列表](.codex-run/project-design/new-mobile-notes.jpg) |

| 位置 | 实测问题 | 修正与复查 |
| --- | --- | --- |
| P2 · 任务清单 | [初版窄屏](.codex-run/project-design/initial-tablet-tasks.jpg)的创建按钮换行，日期与分组重复，时间段断行 | 窄屏把结果数量另排一行，单项仅保留时间或“全天”。同一任务的多次执行归在首条可见执行所在的组内，展开后仍逐次显示日期、完成和改期操作 |
| P1 · 手机日历 | [初版清单](.codex-run/project-design/initial-mobile-calendar.jpg)漏掉了只有起止时间、没有计划日期的日程 | 按显示时区从开始时间计算日期。清单、月、年和周共用筛选结果，待安排也随项目切换。新增日程预选当前可用项目。手机复查首日显示 5 个时间块，与周历一致 |
| P2 · 日历窄屏 | [初版](.codex-run/project-design/initial-tablet-calendar.jpg)周日超出可视宽度，时区说明叠在树上 | 日期与统计分行显示，减淡文字后方的插画，收紧窄屏日列宽度。手机默认清单，切换到周视图可在表格内部左右滑动 |
| P2 · 笔记 | [初版阅读区](.codex-run/project-design/initial-reading.jpg)把原文段落合并在一起 | 阅读区保留段落，列表保留两行摘要。桌面点展开图标隐藏目录和列表，按 Esc 回到同一笔记，焦点回到阅读按钮。手机使用原有的详情弹窗 |

## 验证范围

浏览器使用隔离的 v2 样例接口。手工预览仅允许读取，自动化在独立夹具中模拟写入。当前工作区缺少标准测试机的两个 SQLite 数据库和密钥文件，没有启动真实后端、进行数据迁移、访问生产数据库或部署。真实登录、对象存储、原生 iPhone 同步及发布后验证未覆盖。

## 第一轮回归记录

- 在 `frontend/` 执行 `npm run test:regression`，退出码 0。lint 和生产构建通过。62 个 Vitest 文件全部通过，共 439 项测试。Playwright 在桌面 Chrome、Android Chrome、iPhone WebKit 通过 97 项，8 项按设备条件跳过，0 项失败。[本地运行记录](.codex-run/project-design/regression.log)
- 初次窄屏回归使用已移除的顶部样式类，改为定位语义顶栏，保留 320px 下的按钮位置检查。首次通过时 WebKit 在详情懒加载期间刷新会记录模块导入错误。测试改为先确认详情任务已呈现，再刷新并复核同一内容，同时检查导航控制台。最后一轮三端均通过，日志未出现该错误。
- 已核对[离线单文件对照](.codex-run/project-design/FlowSpace.html)的两张 1487 × 1058 对照图、滑块键盘操作和 390 × 844 手机截图切换。该文件内嵌原稿及 17 张浏览器截图，无需运行服务。320px 检查时浏览器 DPR 为 2，截图接口按 CSS 尺寸输出 320 × 568 像素。

## 第二轮回归结果

- 在 `frontend/` 运行 `npm run test:regression`，退出码 0。ESLint、TypeScript、生产构建及 62 个 Vitest 文件全部通过，共 443 项单元测试。Playwright 桌面 Chrome 36 项、Android Chrome 32 项、iPhone WebKit 32 项通过。另有 8 项按设备条件跳过，0 项失败。详见[本轮运行记录](.codex-run/project-design/sections-regression.log)。
- 三端都通过新增的跨页面用例。实际操作覆盖任务切换项目及清除筛选，日历筛选并验证新增日程项目，桌面选日和退出专注阅读，手机筛选及打开笔记。测试覆盖 320 像素小屏的导航和表单。手工复查中，桌面与手机截图的浏览器控制台未发现错误或警告。
- [更新后的单文件预览](.codex-run/project-design/FlowSpace.html)内嵌原稿及 27 张浏览器截图。校验了 28 张图片与本地原文件一致，并在内置浏览器中确认可切换改版前、桌面、窄屏、手机、专注阅读和项目详情拖动对照。此预览仅展示截图。

final result: passed
