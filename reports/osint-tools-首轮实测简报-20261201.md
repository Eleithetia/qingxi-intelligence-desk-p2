# 开源情报研究工具 — 情报台首轮实测简报
> run: 20261201005859_943104f6（首轮，github 匿名限流）+ 20261201011156_7224d222（次轮，GITHUB_TOKEN 认证后）
> 日期: 2026-12-01 | 引擎: qwen3.8-max 双采样五轴评分 | 配置: config/sources.json（OSINT 主题）

## 一、实测战果

- 首轮: 32 信号 → 23 出分，但 **github 源 8 仓库全部 AUTH_REQUIRED**（GitHub API 匿名 60 req/h 限流）
- 次轮: 适配器接入 GITHUB_TOKEN（src/sources/adapters.js + fetch.js headers 透传），45 信号 → 26 出分，fetch 失败归零
- 两轮合计烧完今日 LLM 预算 100 次（评分双采样），19 条候选因 BUDGET_EXHAUSTED 挂起（含 nuclei v3.11.1）

## 二、格局盘点（去重同项目多 release 后）

### 工具类（GitHub release 信号，S 级源）
| 评分 | 项目 | 定位 |
|---|---|---|
| 71 | OWASP/Amass v5.1.1 | 攻击面测绘/被动 DNS，Go |
| 63 | theHarvester 4.11.0 | 邮件/子域/情报收割，Python |
| 62 | maigret v0.6.7 | 3000+ 站用户名侦查，Python |
| 61 | GHunt v2.1.0 | Google 账号足迹侦查，Python |
| 53 | Sherlock v0.16.0 | 用户名侦查鼻祖，Python |
| 36 | SpiderFoot v4.0 | OSINT 自动化框架，Python（GPLv2） |
| — | nuclei v3.11.1 | 未评分（预算耗尽），漏洞扫描/攻击面 |

### 论文类（arXiv）
| 评分 | 论文 | 一句话 |
|---|---|---|
| 86 | Signals in the Noise (2606.20610) | 用 OSINT/CTI 方法检测失控 AI：威胁模型+可观测痕迹+机构架构 |
| 77 | CONTACT (2504.13730) | 冲突领土地理测绘（Geo-mapping） |
| 74 | OSINT or BULLSHINT (2508.03599) | 200 万推文区分真 OSINT 与误导信息（BULLSHINT） |
| 71 | COSINT-Agent (2503.03215) | 知识驱动多模态 Agent 做中文 OSINT |
| 71 | OSINT tweets 数据集 (2409.01052) | 俄乌战争 OSINT 推文数据集 |
| 63 | OSINT Research Studios (2401.00928) | 众包 OSINT 研究框架 |
| 54 | Neo4j OSINT 图库 (2301.12013) | 用图数据库做威胁追踪与漏洞分析 |
| 44 | 网络霸凌调查框架 (2307.15225) | 安全 OSINT 调查框架 |

### 情报案例（Bellingcat/Sector035，方法论示范）
- 74: LLM 辅助地理定位实测（"提升很大但人仍是关键"）
- 82/79: 加沙卫星图的时效性交叉验证（同一图片多时相取证）
- 18-5 分区: Sector035 2020 旧文（timeliness 轴正确压分，无价值）

## 三、本轮炼化建议（待哥拍板）

1. **COSINT-Agent**（★★★）— 情报台自身下一形态：多模态 agent 编排 OSINT。读全文蒸馏架构。
2. **OSINT or BULLSHINT**（★★★）— 情报台评分/合并环节的防污染方法论：真情报 vs 误导的判别特征。
3. **maigret 数据源清单**（★★）— 3000+ 站用户名侦查站点库，情报台未来加"用户名侦查"源的现成资产。
4. **Signals in the Noise**（★★）— 威胁模型化+可观测痕迹，与义体 AI 安全交叉。
5. **SpiderFoot 模块架构**（★）— OSINT 框架的模块接口/存储/可视化设计参照。

## 四、发现的自身改进点（回写情报台）

1. ✅ **github 适配器 GITHUB_TOKEN 认证**（已改+100/100 测试通过）——匿名限流修复，本次任务直接受益
2. ⏳ 预算账本与 QX_BUDGET_LIMIT 档位脱节：status 读 budget.json limit=100 正确，但"40 次"旧值在未设环境变量时仍作默认（readBudget 默认 limit=40）——哥拍板的四档默认 100 未全链路生效
3. ⏳ 同仓库多 release 被独立评分（如 Amass 71/56/29 三条）——应合并为项目级信号再评分，省预算且避免"版本通胀"
4. ⏳ 生产模式"人工审批→发布"断档：--approve 只能批本轮候选，跨轮 id 找不到；补一个 `review` 子命令（对已落盘候选 recordReview + publishSnapshot，不重跑采集）
5. ⏳ 19 条 BUDGET_EXHAUSTED 候选挂起后无续跑入口——补 `run --resume` 只评未评候选
