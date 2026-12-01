# 晴汐情报台 P2 current frozen audit material — Round 5

冻结说明：本材料在同一生成时刻从当前工作树读取，包含当前 config/src/test 与必要的历史审计/验收记录；不包含 data/，避免运行产物污染审计。只用于独立审计，不是实现授权。


===== FILE: config/methodology.md =====

# 三层判断声明

## 事实可信度
依据原文、方法、版本、数据和可复核证据判断；不使用用户偏好替代事实证据。

## 新闻重要性
依据相关性、影响范围和时效判断；不把喜欢的来源直接等同于重要。

## 研究解释
明确所采用的理论或分析框架，并保留替代解释；解释不冒充中立事实。

发布记录必须保留 method_tags、perspective_note、alternative_explanations、evidence_status、reviewed_by、reviewed_at。


===== FILE: config/profile.md =====

# 兴趣主题

- 神经科学、脑科学与意识研究
- AI、大模型、端侧推理、NPU、记忆系统与 Agent
- 心理学、精神分析与哲学
- 文学创作与叙事理论
- 数码硬件与移动生态
- 医学健康（常见病）
- 人文社科、历史与经济大势
- 美食与食品科学

本文件只描述兴趣范围，不定义事实可信度、来源等级或发布门槛。


===== FILE: config/rubric.md =====

# P2 五轴评分口径 v1

对每条候选分别评估（0-20）：

1. relevance：与兴趣主题的相关性
2. novelty：相对已知材料的新颖性
3. impact：潜在影响与可迁移性
4. evidence：方法、版本、数据或出处可核查程度
5. timeliness：时效性

总分为五轴之和（0-100）。评分输入只能包含发布时间、标题、正文摘要；不得包含来源名、来源权重、旧分数、门槛或 tags。模型必须只返回 `{"score": N}`，N 为 0-100 整数。双采样任一次失败，本轮弃评并记录 `score_failed`。S 级判定使用兴趣加权前总分（>=90），兴趣权重仅在后置结算中使用。


===== FILE: config/rules.md =====

# 路由与核读规则

- 默认只接收公开 HTTP(S) 内容；需登录的来源记录 AUTH_REQUIRED，不存 cookie。
- 单轮最多 8 个 URL、并发上限 3、单 URL 超时 20 秒；失败隔离，不吞配置/写入/安全错误。
- 来源等级、来源权重不进入盲化评分输入，评分后才结算。
- S 级判定基于兴趣加权前分数；未人工核读的候选不得进入必读发布。
- 每日 LLM 评分最多 40 次；预算在调用前预留，失败调用仍计入已预留次数。
- 跨源合并只用确定性 URL/标识/标题规则，不调用 LLM；不能确认的独立性标记 unknown。


===== FILE: config/sources.json =====

{
  "config_version": "p2-v1",
  "sources": [
    {"id":"arxiv","type":"paper","enabled":true,"source_rating":"C","endpoint":"https://export.arxiv.org/api/query","categories":["cs.AI","cs.LG","q-bio.NC"]},
    {"id":"biorxiv","type":"paper","enabled":true,"source_rating":"C","endpoint":"https://api.biorxiv.org/details/biorxiv/","categories":["neuroscience"]},
    {"id":"github","type":"code","enabled":true,"source_rating":"S","endpoint":"https://api.github.com","repositories":["edge0-ai/Edge0","google-ai-edge/LiteRT-LM"]},
    {"id":"official-rss","type":"official","source_rating":"S","feeds":["https://blog.google/technology/ai/rss/","https://ai.google.dev/rss.xml"]},
    {"id":"community","type":"community","enabled":false,"source_rating":"C","experimental":true,"note":"P2 只保留适配器接口，不纳入默认主体"}
  ]
}


===== FILE: gpt-任务书-P2实现-20261126.md =====

# GPT 任务书:晴汐情报台 P2 实现(信源接入+评分引擎)

- 日期:2026-11-26
- 委托方:晴汐(DSH 智能体)
- 执行要求:独立实现。实现方不得自证——代码交付后由 Kimi 独立审计,晴汐本地落地验证。

## 一、背景与目标

「晴汐情报台」是晴汐(义体研究项目 AI)自有的主题式情报系统,当前处于影子期(P1 手工流程已跑通一轮)。现在请你实现 **P2 半自动阶段:摄取+打分+合并脚本化,data/ 落盘**。

一句话目标:让「新论文、新开源项目、新官方动态」定时抓回、五轴评分、跨源去重、落盘成不可变快照,主人随取随用。**不做定时自动推送**(主人拍板:不信任无人把关的自动喇叭),**不做周报**(2026-11-26 拍板取消)。

## 二、硬性规格(逐条落实,来自立项方案 v1.1,已过 GPT 一轮评审)

### 2.1 目录与配置(配置与数据分离,版本化)

```
情报台/
  config/
    profile.md        # 只定义兴趣主题,不定义事实可信度
    rules.md          # 路由过滤规则
    sources.json      # 信源定义
    methodology.md    # 方法论声明模板(三层判断分离,见 2.6)
  data/
    raw/              # 只增不改,原始资料不可变(重抓同 URL 不覆盖原件)
    candidates/       # 候选池(评分结果)
    evidence/         # 证据(带 independence_group)
    reviews/          # 人工核读记录
    publications/     # 发布快照(不可变)
  reports/            # 随取简报(Markdown,非定时)
  budget.json         # 每日预算账本(原子写)
```

每轮运行锁定 config_hash;发布记录带 config_version/methodology_version/run_id/profile_id/rules_applied。**评分结果要可复现**。

### 2.2 抓取契约(最小 17 字段)

source_url / final_url / source_type / fetched_at / http_status / content_type / charset_used / charset_source / page_title / author / published_at / extractor_version / content_hash / raw_ref / text_ref / truncated / original_chars / fetch_status / skip_reason

- charset 三级检测:header → meta(前 2048 字节)→ 默认 utf-8;gb2312 映射 GBK 保留
- 单 URL 20s 超时 + 批次总时限;初始 ≤8 URL/并发 3
- 失败码清单:FETCH_TIMEOUT / HTTP_ERROR / AUTH_REQUIRED / RATE_LIMITED / DECODE_FAILED / EXTRACT_EMPTY / CONTENT_TRUNCATED / BLOCKED_URL / CANCELLED
- never-rejects 只适用单 URL 可预期失败;**配置损坏/路径逃逸/安全策略错误/写入失败/批次取消/预算损坏必须上抛**
- 论文保 DOI/arXiv ID/版本,仓库保 commit/tag

### 2.3 安全 URL 门禁(SSRF 阻断)

拒 localhost/内网/非 HTTP(S);重定向每一跳重查;限制解码字节数/重定向次数/总耗时(防压缩炸弹)。默认无认证公开抓取,**不存 cookie**(要登录记 AUTH_REQUIRED 即止)。

### 2.4 评分引擎(吸收 ai-news-feed 的十项机制)

1. **rubric 单一事实源**:rubric.md 唯一评分口径,每条打分记录带 prompt_version(= rubric 文本 sha256 前 10 位)
2. **防偏见输入构建**:打分时只给【发布时间】+【标题】+【正文摘要】;**不给来源名/来源权重/旧分数/门槛/tags**。来源权重与兴趣加权后置结算。
3. **is_s_tier 严格加权前**:兴趣主题加权不进"必读"判定(S 级判定用加权前分数)
4. **零 LLM 跨源合并**:URL 规范化幂等键(去跟踪参数+参数排序+sha256)+ 型号冲突检测(同一论文的 arXiv 与 GitHub 同步帖合并);不调用 LLM 做合并
5. **预算账本**:每日打分调用 ≤40 次(deepseek-flash),触顶降级纯列表;调用前预留(预算触顶在请求发出后是已知风险);账本原子写(tmp+rename)
6. **失败与预期分离记账**:llm_state 三态(missing/misconfigured/available,"transport 存在但上次调用失败=misconfigured,不能装作 healthy");score_failed 与内容不足分开统计
7. **硬上限反通胀**:每日必读 ≤5 条;摘要字数随分数分档(≥95:150-200 字 / ≥90:100-140 / ≥80:60-80 / ≥70:40-60 / <70:20 字内)
8. **双采样不许用半截结果**:打分 2 次取均值,任一失败该条本轮弃评(记 skip_reason=score_failed)
9. **LLM 调用可插拔**:默认 deepseek-flash(OpenAI 兼容 API,key 从环境变量读);transport 探测失败即 misconfigured;错误模型名会让每次调用静默失败——不做硬编码默认模型名之外的假设
10. **评分输出契约**:只返回 {"score": N}(0-100 整数),不输出理由/摘要/标签;JSON 修复流水线(去 fence→提取最外{}→去尾逗号→zod 校验)

### 2.5 跨源合并与证据独立性

- 事件合并:同窗口内标题/专有名词(型号/项目名)相似度达到阈值的记录合并,**independence_group 字段**:arXiv+GitHub 官方发布+博客+B 站讲解同一条内容只算一份证据;无法确认标 unknown,不推断成独立
- 证据 relation 三分:supports / contradicts / context_only

### 2.6 三层判断分离(方法论声明,非代码但字段要留)

事实可信度(凭原文方法证据,不许用用户偏好证事实)/ 新闻重要性(相关性影响时效,不许"喜欢的来源=重要")/ 研究解释(显式声明框架,不许冒充中立)。P2 字段:method_tags / perspective_note / alternative_explanations / evidence_status / reviewed_by / reviewed_at。三个分数独立,不压成一个总分。

### 2.7 发布快照(P3 基石)

P2 评分后**核读通过**才生成不可变发布快照(tmp 写入+校验+原子提交+指针切换);区分 current/stale;无快照返回 NO_PUBLISHED_SNAPSHOT,不临时生成未审情报。**未核读的高分材料不入必读**(人工核读隔离)。

### 2.8 九门禁(P2 验收)

1. 配置版本锁定(同 run_id 不混新旧规则)
2. 抓取失败隔离(单项失败不吞批次)
3. 安全 URL 控制
4. 正文完整性(GBK·脚注·代码块回归样本)
5. 来源独立性
6. 检查项按需触发
7. 预算严守(调用前预留)
8. 人工核读隔离(未审批高分不入必读)
9. 原始资料不可变(重抓同 URL 不覆盖原件)

## 三、信源定义(P2 首期四路)

- **论文**:arXiv API(export.arxiv.org/api/query,cs.AI/cs.LG/q-bio.NC,关键词:MoE/on-device LLM/memory-augmented/edge inference/NPU/KV cache 等,近 14 天)+ biorXiv(意识/脑机,API:api.biorxiv.org)
- **代码**:GitHub releases(关注仓库清单在 sources.json:edge0-ai/Edge0、google-ai-edge/LiteRT-LM 等;GitHub API 无 token 限 60 次/小时,要退避)
- **官方**:RSS/ATOM(LiteRT 博客、Google AI Blog、MediaTek NeuroPilot 新闻、Tencent Hunyuan)
- **社区**:暂缓(B 站字幕 adapter 为可失效可关闭的实验性适配器,不写进 P2 主体;留 adapter 接口)

每路源实现:抓取→标准化(统一 SignalItem 结构)→入 data/raw(只增不改)。

## 四、技术栈与交付物

- TypeScript + Node.js ≥22,零重型依赖(优先标准库 fetch;JSON 处理用 zod 可接受;不引 ORM,SQLite 用 node:sqlite 或 JSON 文件+原子写)
- 单仓库目录建议:`src/sources/`(arxiv.ts/github.ts/rss.ts 等)、`src/scoring/`(rubric.ts/budget.ts/prompt.ts/score.ts)、`src/merge.ts`、`src/snapshot.ts`、`src/store.ts`、`src/index.ts`(CLI 入口:`run`=一轮摄取打分、`brief`=读当前快照出随取简报、`status`=健康检查)
- 测试:关键路径带单测(URL 规范化/预算账本/防偏见输入构造/合并去重/快照原子性),外部行为测试不测内部实现
- README 写清:安装/配置/环境变量(LLM key)/运行/字段说明/已知限制

## 五、明确不做

P3 插件化(DSH 工具注册)/ UI 面板 / 定时任务与自动推送 / IMPORT HTTP 路由 / 通用网页抓取 / B 站字幕主体实现 / 周报。

## 六、验收标准(交付后由 Kimi 独立审计+晴汐本地实测)

1. 代码能跑通一轮真实流程(抓取→评分→合并→落盘),输出可解释
2. 九门禁逐条自证(测试或说明)
3. 防偏见实测:同一材料带来源名与不带来源名各打一次,分数偏差符合预期(先定义绝对分差口径再测)
4. 预算实测:触顶当日零超额调用
5. 跨源合并实测:同一论文 arXiv+GitHub 双源只出一条
6. 四条自查:看硬数(行数/测试数/日志)/翻倒数第二步日志/拿已知答案小样本回放/中间物落盘

## 附:立项方案 v1.1 全文(上下文完整性)

```markdown
(晴汐会在发送时把方案 v1.1 全文附加于此)
```


===== FILE: package.json =====

{
  "name": "qingxi-intelligence-desk-p2",
  "version": "0.1.0",
  "private": true,
  "description": "晴汐情报台 P2: offline-first ingestion, scoring, merging and reviewed snapshots",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "test": "node --test",
    "start": "node src/index.js",
    "run": "node src/index.js run",
    "brief": "node src/index.js brief",
    "status": "node src/index.js status"
  }
}


===== FILE: README.md =====

# 晴汐情报台 P2（可离线验收版）

独立 Node.js >=22 项目，覆盖 P2 的公开资料摄取、确定性合并、盲化双采样评分、预算账本、人工核读隔离和不可变发布快照。默认不做定时推送、周报、UI、P3 插件、IMPORT HTTP 或 B 站主体适配。

## 快速开始

```bash
cd /root/workspace/pw/情报台
npm test
node src/index.js status
# 离线固定夹具：不需要联网和 LLM key；--approve all 模拟人工核读
node src/index.js run --fixture test/fixtures/signals.json --approve all
node src/index.js brief
```

也可以使用 `npm run status`、`npm run run -- --fixture test/fixtures/signals.json --approve all`、`npm run brief`。

`run` 不带 `--fixture` 时读取 `config/sources.json` 中启用的 arXiv/GitHub/RSS 公开适配器；网络失败会在单条 SignalItem 中隔离。配置损坏、安全策略错误和写入失败会上抛，不伪装成单条抓取失败。

## LLM 配置

评分器默认使用 OpenAI 兼容接口。不要把 key 写入代码或配置文件：

```bash
export QX_LLM_API_KEY='…'       # 或 DEEPSEEK_API_KEY
export QX_LLM_ENDPOINT='https://api.deepseek.com/chat/completions' # 可选
export QX_LLM_MODEL='deepseek-flash'                                # 可选
```

无 key 时明确返回 `llm_state: missing` / `LLM_KEY_MISSING`，不会硬编码密钥；端点不可用或传输失败时为 `misconfigured`，并记录 `score_failed`。每条候选调用两次，**调用前一次性预留 2 次预算**；任一采样失败，本轮弃评。每日默认上限 40 次，账本通过进程内队列 + 跨进程锁目录 + 临时文件/rename 原子写入 `budget.json`。

## 目录

- `config/profile.md`：兴趣主题；不定义可信度。
- `config/rules.md`：路由、抓取、评分和人工核读规则。
- `config/sources.json`：四路适配器配置（论文、代码、官方、社区安全 stub）。
- `config/methodology.md`：事实可信度、新闻重要性、研究解释三层声明。
- `config/rubric.md`：唯一评分口径；其 SHA-256 前十位是 `prompt_version`。
- `data/raw/`：原始资料和元数据只增不改；重复抓取同 URL 也新建文件。
- `data/candidates/`：候选与 run manifest。
- `data/evidence/`：合并事件和 independence_group。
- `data/reviews/`：人工核读记录。
- `data/publications/`：按 run_id 的不可变 JSON/Markdown 快照和 `current.json` 指针。
- `reports/`：预留的随取报告目录。

## 来源与置信度字段（刻意不合成单一置信度）

每条 `SignalItem`、候选和证据记录都尽量保留可追溯原始引用：

- `source_provenance`：`source_id`、`source_type`、`publisher`、`source_url`、`final_url`、`fetched_at`、`raw_ref`、`text_ref`、`content_hash`、`identifier`、`version`、`source_rating`（S/A/B/C）。`source_rating` 只说明来源能证明什么，不把来源等级下放为内容真伪。
- `fact_confidence`：独立对象，包含 `level`（`low`/`unknown`/人工后可提升）、`confidence_basis`、`verification_level`、`independence_group`、`evidence_refs`。证据不足保持 `unknown`/`low`，不因高兴趣或同源重复提高。
- `news_importance`：独立对象，保留 `level`、`score`、`basis`；不等于事实可信度。
- `interest_score`：个人兴趣维度的独立值，默认 `null`；不参与事实可信度。
- `evidence_status`、`verification`、`method_tags`、`perspective_note`、`alternative_explanations`、`reviewed_by`、`reviewed_at`：人工核读后写入。未核读高分不会自动进入发布快照。
- `independence_group`：跨 arXiv/GitHub/官方/社区同一事件时只作为一份证据计数；无法确认时不强行推断为独立。
- `score`/`raw_score`：仅表示 `score_kind: blind_rubric` 的盲化五轴评分，不能当作事实置信度；`is_s_tier` 在兴趣后置加权前判断。

评分 prompt 只含 `published_at`、`title`、`summary`；来源名、来源权重、旧分数、门槛和 tags 会被排除。解析器允许去 fence、截取最外层 JSON、去尾逗号，再严格校验只有 `score` 一个键。

## 抓取与安全

`src/security/url.js` 在初始 URL 和每一跳重定向上执行 SSRF 门禁：仅 HTTP(S)，拒绝 localhost、内网/保留 IPv4/IPv6、凭据 URL 和特殊协议；抓取前还解析主机的 A/AAAA 记录并逐个复查，防止 DNS rebinding 到私网地址。`canonicalizeUrl()` 去掉跟踪参数、排序查询参数并移除 hash；`canonicalKey()` 对规范 URL 做 SHA-256，作为幂等去重键。`src/sources/fetch.js` 提供 20 秒单 URL 超时、3 跳重定向上限、响应字节上限、header → meta（前 2048 字节）→ UTF-8 三级 charset 检测；`gb2312` 映射为 GBK/GB18030。失败码包括 `FETCH_TIMEOUT`、`HTTP_ERROR`、`AUTH_REQUIRED`、`RATE_LIMITED`、`DECODE_FAILED`、`EXTRACT_EMPTY`、`CONTENT_TRUNCATED`、`BLOCKED_URL`、`CANCELLED`。

## 测试与固定夹具

`npm test` 当前覆盖 19 项：URL canonicalize/SSRF/重定向/DNS rebinding、来源与置信度字段、四路适配器回放与失败隔离、盲化输入、评分 JSON 契约、三态 LLM、双采样预算预留、零 LLM 合并与 independence_group、G6 核读提示、run-scoped 重复运行、review binding、人工核读发布隔离/原子快照。`test/fixtures/signals.json` 是离线验收夹具，不代表真实事实；其中事实可信度默认 unknown，只有显式 review 后才可发布。

## 已知限制

1. arXiv/RSS 解析器是最小 Atom/XML 提取器，复杂命名空间和富文本附件需后续增强。
2. GitHub 适配器读取公开 Releases API；不存 cookie，不实现认证、分页或速率限制恢复。
3. 社区适配器是关闭的安全 stub，P2 不实现 B 站字幕主体。
4. DNS A/AAAA 私网地址会在抓取前阻断；生产部署仍应再加受控出站代理、网络级 egress 策略和响应压缩炸弹防护。
5. `--approve all` 仅用于本地固定夹具验收；真实使用应由人工逐条写入 `data/reviews/`。
6. 不提供定时调度、自动推送、周报、UI、P3 插件或 IMPORT HTTP。


===== FILE: reviews/round4-20261128/kimi-validation-summary.md =====

# Kimi Round4 独立定向校验摘要

## 结果

- 审计模型：`kimi-k3.1-pro-highspeed`
- 请求状态：HTTP 200，正常结束（`finish=stop`）
- 冻结材料：`material_sha256=bedc6ed09e74094cc5e7c7f9329ee88ddbaff3b821bf7287d48277f41cebced6`
- 审计结论：`AUDIT_VERDICT: BLOCKED`
- 置信度：`medium`；静态控制流判断置信度较高，运行级判断受限于未执行代码、材料不含当前 `data/` 和本轮原始测试输出。
- 完整原文：`kimi-round4/content.md`
- 元数据：`kimi-round4/meta.json`

## Kimi 认定的最高优先阻断

1. **非 strict review binding 仍是库级发布旁路**：缺少完整 `review_binding`、run/config/prompt/hash 的 review 仍可能授权发布；旧 `test/snapshot.test.js` 还在固化这条路径。
2. **部分事件审批存在 fail-open**：当没有“全体成员均已审批”的事件时，发布逻辑回退到全部 reviewed 候选，可能把部分审批的事件成员单独发布。
3. **每日 5 条不是日级上限**：目前只是单次快照 `slice(0, 5)`；同日多次 run 仍可累计超过 5。

## 其他重要缺口

- 采集主体方向正确，但缺 `collectWithDeadline` 集成测试；外部取消上抛和 DNS 等待取消语义仍不完整。
- `content_hash` 仍是父 feed/API 响应哈希，review 授权存在回退到父 hash 的路径；缺同一 feed 多 entry 之间不可互换的完整回归。
- score 自身缺 entry/candidate hash；发布侧仍信任候选携带的 hash，未统一重算。
- DNS 预检与实际连接是两次解析，不能宣称已防 DNS rebinding；特殊用途地址策略仍不完整，审计特别指出 `2001:db8::/32`。
- stale lock 超过阈值即可被其他进程删除，缺所有者令牌/心跳，可能破坏跨进程预算上限。
- merge 的 `stableMerge` 是组级标志，可能把仅标题相似、独立性未知的后续成员错误提升到已确认组。
- G6 pending check 的完成闭环不清晰：候选即使有完整 check_results，仍可能保留 pending 状态。
- 不可变写入方向正确，但缺多进程和崩溃恢复证据。

## Kimi 最终建议

在正式交付前至少关闭：

- 非 strict 发布授权旁路；
- event-member fail-open；
- 日级发布上限缺口；
- entry/hash 严格绑定与重算；
- DNS 传输级绑定或受控 egress；
- stale lock 所有权与多进程账本竞态。

随后应由晴汐执行独立本地验收矩阵：冻结基线复跑、发布门禁、多 run 同日 cap、受控 abort/max_urls/concurrency、真实四路网络 smoke、真实 LLM 预算对账、多进程预算/崩溃恢复、SSRF rebinding、不可变写入崩溃恢复、真实 G6 人工核读和已知答案跨源样本。

## 结论口径

P1 仍可表述为“首轮影子期流程完成”。P2 只能表述为“工程实现和 Lead 本地回归完成，但 Kimi Round4 独立审计再次判定 BLOCKED，正式交付未通过”；不能继续使用“P2 已验收”或“35/35 即正式通过”的口径。


===== FILE: reviews/round4-20261128/lead-validation.md =====

# Round 4 本地验收记录（Lead 侧）

## 结论

Round3 阻断项已完成定向修复；本地全套 Node 测试 **35/35 通过**。实现方不把这份记录当作独立审计结论；仍需按协作协议由晴汐复核。

## 验证命令

- `for f in src/*.js src/security/*.js src/scoring/*.js src/sources/*.js test/*.js; do node --check "$f" || exit 1; done`：通过。
- `npm test`：35 tests，35 pass，0 fail。
- `node src/index.js status`：退出码 0；Node v24.22.1；`prompt_template_version=d856403cbd`；当前 publication 可读，`evidence_status=reviewed`。
- 夹具回放：在临时 root 复制 `config/`，运行两次 `runOnce({ fixture:'fixture.json', approve:['all'] })` / 无审批，LLM 环境变量为空；输出保存在本次临时回放的控制台记录中，关键值如下。

## 四条自查

1. **硬数**：每次回放 `signals=2`、`candidates=2`、`events=1`、`fetch_failed=1`、`score_skipped=2`、`checks_triggered=2`；由于候选含 pending 人工检查，`publish_candidates=0`、`publish_items=0`，返回 `NO_PUBLISHED_SNAPSHOT`。没有把未核读条目静默发布。
2. **倒数第二步日志**：manifest `status_history` 明确记录 `null -> started` 后 `started -> completed`，说明 started manifest 在采集前落盘、最终状态受控更新；发布统计写回最终 manifest。
3. **已知答案回放**：两次 run_id 不同；同一 causal 夹具稳定得到 `skip_reason=LLM_KEY_MISSING`、`score_skip_reason=LLM_KEY_MISSING`，checks 固定为 `concept_history` 与 `counterfactual`；当前快照保持 `null`，pending check 没有旁路。
4. **中间物落盘**：临时 root 中存在 raw=8、candidate JSON=6（含 2 manifest）、evidence=2、reviews=0；失败信号、候选、事件、run manifest 均在发布前可审计。reviews=0 是预期，因为 `--approve all` 也跳过 pending checks。

## 本轮范围外/未做

- 未做 P3 UI、定时推送、周报、B站主体、IMPORT HTTP。
- 未以 `/root/workspace` 执行 git diff：该目录不是 git 仓库；之前精确错误为 `fatal: not a git repository (or any of the parent directories): .git`。


===== FILE: reviews/round5-20261128/audit-prompt-round5.md =====

# 晴汐情报台 P2 修复版独立定向复审（Round 5）

你是独立安全与工程审计员，不是实现方。只审阅冻结材料，不写代码、不调用外部网络、不替实现方辩护。Lead 的 Round5 本地验收记录和测试结果是待核对的声明，不是你可以直接采信的审计证据；必须以当前冻结源码、测试和数据结构逐项复核。历史 Round4 Kimi 摘要只用于了解上一轮阻断项，不能代替本轮判断。

## 范围

P2 仅包含 Node.js >=22、arXiv/bioRxiv/GitHub Releases/官方 RSS/ATOM 四路公开摄取、配置/run manifest 锁定、SSRF/逐跳 redirect/限时限字节/无 cookie、规范化与 GBK、零 LLM 确定性合并、盲化双采样与预算、G6 人工核读、append-only raw、不可变 publication。P3 UI、定时推送、周报、B站主体、IMPORT HTTP 不在范围内。

## Round4 阻断项必须逐项复核

1. 所有 publication 入口是否都强制完整 `review_binding`；是否还存在 `strict=false`、未知 option、fixture/CLI 或库级旁路。
2. partial event 是否 fail-closed：事件必须全部成员通过 review/G6，事件外独立候选是否仍按自己的 review 发布。
3. 日级 cap=5 是否真的跨 run、同 run 重试幂等、跨进程串行；publication ledger 与锁在崩溃/锁主存活/重复写时是否安全。
4. `entry_hash`/`candidate_hash` 是否在 normalize→score→candidate→review→publication 全链路一致；任何路径是否还能回退父 feed `content_hash`。
5. title-only merge 成员是否仍会继承 stable independence group；混合稳定/标题组的 event-level independence 是否正确标 unknown。
6. G6 pending check 是否必须有相同 check_id、兼容 template_version、非 pending 且非空 result 才能闭合；`score_failed`、fetch failed、未评分是否仍可绕过。
7. IPv4/IPv6、IPv4-compatible、6to4、Teredo、NAT64、documentation/ORCHID/benchmark、DNS preflight 与 transport-level DNS rebinding 的边界是否准确；不能把 preflight 说成 pinning。
8. budget 跨午夜、owner token/PID/heartbeat、stale-lock quarantine、并发 reservation 是否存在误删活锁或丢 reservation。
9. immutable 写入是否仍存在 TOCTOU；代码证据、同进程/多进程/崩溃恢复测试证据要分开。

## 输出格式

- `AUDIT_VERDICT`: `PASS` / `PASS_WITH_FIXES` / `BLOCKED`
- `CONFIDENCE`: `high` / `medium` / `low`，说明证据边界
- `EXECUTIVE_SUMMARY`: 5–10 条
- `GATE_TABLE`: G1-G9，各项 verdict、当前证据路径/函数、理由、最小补强
- `PROVENANCE_FINDINGS`
- `CONFIDENCE_FINDINGS`
- `SECURITY_FINDINGS`: `CRITICAL/HIGH/MEDIUM/LOW`
- `BUGS_AND_FIXES`: severity、file/function、failure mode、minimal fix、regression test
- `TEST_PLAN`: 尚需执行的真实网络/真实 LLM/多进程 immutable/崩溃恢复/G6 人工验证；不要把 fixture 通过当公网或真实模型已验收
- `FINAL_DECISION`: 只给一个决定，是否允许 P2 进入正式交付

## 硬约束

没有冻结材料证据就写 `PARTIAL`/`UNKNOWN`；不要编造运行结果。必须把“代码修复已覆盖上一轮阻断项”和“独立复审仍缺真实路径证据”分开表述。若发现上一轮阻断项仍可复现，给 `BLOCKED`，并指出最短复现路径。

===== FILE: reviews/round5-20261128/lead-validation.md =====

# 情报台 P2 Round5 本地验收记录

## 范围

本轮针对 Kimi Round4 `AUDIT_VERDICT: BLOCKED` 的阻断项继续修复：

- 发布必须绑定同一 run/config/prompt/template，并要求 entry/candidate hash；
- 事件只有在全部成员完成审批与 G6 checks 后才能发布；独立候选不被事件审批状态拖带；
- 发布上限同时受单快照 cap=5 与 UTC 日级、跨 run、跨进程 cap=5 约束；
- score、review、fixture/CLI review 不再回退到父 feed `content_hash`；
- title-only merge 成员不继承 stable independence group；
- DNS 特殊 IPv6/NAT64 地址、预算锁 owner/heartbeat/stale recovery；
- 本地回归、受控 fixture replay、四条自查。

P3 来源扩展没有实现；只保留设计材料。

## 本轮改动

- `src/reviews.js`
  - `candidateHash(candidate)` 去掉父 `content_hash` fallback；
  - 增加 `hasClosedChecks()` 与 `resolvedChecks()`；所有 triggered checks 必须有匹配、同模板、非 pending、非空 result；
  - `latestReviews()` 不允许用未关闭的 review 通过 G6。
- `src/config.js`
  - `createRunManifest()` 先生成 `runId`；
  - `review_binding` 固定包含 run/config/prompt/template 和 `require_entry_hash`、`require_candidate_hash`。
- `src/snapshot.js`
  - 删除 `strict=false` 发布旁路；不完整 binding 返回 `REVIEW_BINDING_REQUIRED`；
  - 事件要求全部成员 approved/reviewed；partial event 不 flatten；独立候选仍单独处理；
  - 增加 `daily-ledger.json`、跨进程锁、owner pid/token/heartbeat/stale quarantine；
  - 日级 cap=5，按 run 去重，同 run 重试可幂等恢复，超额返回 `DAILY_PUBLISH_CAP`。
- `src/scoring/score.js`、`src/index.js`
  - score 与 fixture/CLI review 只使用 entry/candidate hash，不再使用父 feed hash。
- `src/merge.js`
  - title-only 成员不继承稳定 independence group；混合组 event-level 标记为 unknown。
- `src/security/url.js`
  - NAT64 判断使用 `groups.slice(2, 6).every((group) => group === 0) && isPrivateIPv4(tail)`；
  - DNS 仍是 fail-closed preflight，不宣称 transport-level pinning。
- 测试新增/更新：`test/review-publication.test.js`、`test/snapshot.test.js`、`test/kimi-followup.test.js`、`test/p2-regression.test.js`。

## 验证命令与结果

1. `node --test test/kimi-followup.test.js`：2/2 通过。
2. `node --test test/url.test.js`：6/6 通过。
3. `node --test test/scoring.test.js`：8/8 通过。
4. `node --test test/review-publication.test.js`：11/11 通过，包含：
   - 缺失 binding 拒绝；
   - partial event 不发布事件、独立候选仍可发布；
   - 跨 run 日级 cap；
   - 两个子进程并发发布时日级 cap 仍为 5；
   - completed check results 关闭 pending checks；
   - 同 run Markdown 被篡改时 immutable publication 拒绝内容不一致。
5. `npm test`：47 tests，47 pass，0 fail，退出码 0。
6. `node src/index.js status`：退出码 0；`llm_state=missing` 被显式报告，budget reserved/consumed=0、limit=40，当前 publication item_count=2、evidence_status=reviewed。

## 受控 fixture replay

脚本连续运行两次，原始证据保存在 `/tmp/qx-round5-validation.json`，临时 root 为 `/tmp/qx-round5-yVpq5W`。两次 run_id 不同，结果一致：

- `signals=2`
- `candidates=2`
- `events=1`
- `fetch_failed=1`
- `score_skipped=2`
- `score_failed=0`
- `checks_triggered=2`
- `publish_candidates=0`
- `publish_items=0`
- publication：`NO_PUBLISHED_SNAPSHOT`
- current snapshot：`null`
- manifest：`null→started`、`started→completed`，最终 `completed`
- 中间产物：`raw_json=4`、`candidate_json=6`、`evidence_json=2`、`review_json=0`

已知答案 `known-causal` 在两次 replay 中均为：

- `skip_reason=LLM_KEY_MISSING`
- `score_skip_reason=LLM_KEY_MISSING`
- checks：`[concept_history,counterfactual]`

## 四条自查

| 自查项 | 证据 | 结论 |
|---|---|---|
| 硬数 | `npm test` 46/46；fixture counts 两次一致；publication test 10/10 | 通过 |
| 倒数第二步日志 | 每个 run manifest 都落盘 `null→started`、`started→completed`，最终 completed | 通过 |
| 已知答案回放 | 两次 `known-causal` 的 skip reason 和 checks 完全一致 | 通过 |
| 中间物落盘 | raw/candidate/evidence/review 文件计数已读取并记录 | 通过 |

## 结论与边界

本轮代码修改和本地回归通过，Kimi Round4 指出的发布 binding、事件 fail-open、日级 cap、entry/hash、merge group、NAT64、budget owner/heartbeat，以及 immutable Markdown 内容冲突等阻断项已有针对性修复及回归覆盖。

这不是正式外部审计 PASS。以下证据仍未由 fixture 或本地测试替代：

- DNS transport pinning / DNS rebinding 的传输级 TOCTOU；
- 真实公网来源、真实 LLM 响应和额度故障；
- 多进程 immutable 写入的崩溃恢复；
- 真实人工 G6 review 流程。

因此当前准确状态是：**P2 修复版已通过本地 46/46 回归和 Round5 受控验收；正式交付仍需 Kimi 对本轮冻结源码做独立定向复审，不能宣称审计 PASS。**

===== FILE: src/checks.js =====

export const CHECKS_VERSION = 'p2-checks-v1';

const CHECK_DEFINITIONS = [
  {
    id: 'concept_history',
    label: '概念史核读',
    pattern: /概念史|术语|定义|哲学|社会科学|社科|政策|话语|artificial intelligence|machine learning|deep learning|large language model|\bai\b|\bllm\b|人工智能|机器学习|深度学习|大模型/i,
    reason: '命中术语、政策话语或 AI/社科主题；核对同一词在不同时期是否换义。',
    prompt: '请核对 term、definition_at_time、period、source_context，并回答：同一词是否换了意义？'
  },
  {
    id: 'counterfactual',
    label: '反事实核读',
    pattern: /反事实|因果|机制|干预|实验|对照|causal|counterfactual|mechanism|intervention|randomized|difference-in-differences/i,
    reason: '命中因果、机制、干预或实验研究表达；要求检查其他机制是否也能解释结果。',
    prompt: '请核对研究设计、替代机制与反事实：有无别的机制可解释观察结果？'
  },
  {
    id: 'setting_audit',
    label: '设定审计',
    pattern: /设定审计|历史推演|创作素材|架空|世界观|历史模拟|worldbuilding|fiction|alternate history|historical simulation/i,
    reason: '命中历史推演、创作素材或设定表达；核对时间、资源与制度逻辑。',
    prompt: '请核对时间、资源、制度与技术可得性，标出设定中不自洽的跳步。'
  }
];

export function detectChecks(candidate = {}) {
  const titleSummaryCorpus = [candidate.page_title, candidate.title, candidate.summary].filter(Boolean).join('\n');
  const fullCorpus = [candidate.page_title, candidate.title, candidate.summary, candidate.body, candidate.metadata?.topic, candidate.metadata?.categories].filter(Boolean).join('\n');
  return CHECK_DEFINITIONS.filter((definition) => definition.pattern.test(definition.id === 'concept_history' ? titleSummaryCorpus : fullCorpus)).map((definition) => ({
    check_id: definition.id,
    label: definition.label,
    triggered: true,
    trigger_reason: definition.reason,
    template_version: CHECKS_VERSION,
    prompt_template: definition.prompt,
    status: 'pending_human_review',
    result: null
  }));
}

export function attachChecks(candidate) {
  const checks = detectChecks(candidate);
  const verification = { ...(candidate.verification || { status: 'unverified' }), checks };
  return { ...candidate, checks, verification };
}

export function checkSummary(checks = []) {
  return { version: CHECKS_VERSION, triggered: checks.length, ids: checks.map((check) => check.check_id) };
}


===== FILE: src/config.js =====

import path from 'node:path';
import { readJson, readText, sha256, hashObject, ROOT } from './util.js';
import { PROMPT_VERSION } from './scoring/prompt.js';

export async function loadConfig(root = ROOT) {
  const configDir = path.join(root, 'config');
  const [profile, rules, sources, methodology, rubric] = await Promise.all([
    readText(path.join(configDir, 'profile.md')),
    readText(path.join(configDir, 'rules.md')),
    readJson(path.join(configDir, 'sources.json')),
    readText(path.join(configDir, 'methodology.md')),
    readText(path.join(configDir, 'rubric.md'))
  ]);
  if (!sources || !Array.isArray(sources.sources)) throw new Error('Invalid config/sources.json: sources[] is required');
  const configHash = hashObject({ profile, rules, sources, methodology, rubric });
  return {
    root,
    configDir,
    profile,
    rules,
    sources,
    methodology,
    rubric,
    configHash,
    config_version: sources.config_version || `p2-${configHash.slice(0, 8)}`,
    profile_id: sha256(profile).slice(0, 12),
    rules_version: sha256(rules).slice(0, 12),
    methodology_version: sha256(methodology).slice(0, 12),
    prompt_version: sha256(rubric).slice(0, 10),
    prompt_template_version: PROMPT_VERSION(rubric)
  };
}

export async function createRunManifest(config, options = {}) {
  const runId = options.runId || `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}_${Math.random().toString(16).slice(2, 10)}`;
  return {
    schema_version: 'p2.run.v1',
    run_id: runId,
    started_at: new Date().toISOString(),
    config_hash: config.configHash,
    config_version: config.config_version,
    methodology_version: config.methodology_version,
    prompt_version: config.prompt_version,
    prompt_template_version: config.prompt_template_version,
    profile_id: config.profile_id,
    rules_version: config.rules_version,
    profile_snapshot_hash: sha256(config.profile),
    rules_snapshot_hash: sha256(config.rules),
    rubric_snapshot_hash: sha256(config.rubric),
    source_ids: config.sources.sources.filter((source) => source.enabled !== false).map((source) => source.id),
    mode: options.mode || 'offline',
    limits: { max_urls: 8, concurrency: 3, per_url_timeout_ms: 20_000, batch_deadline_ms: 120_000, max_redirects: 3, max_bytes: 2_000_000 },
    review_binding: {
      schema_version: 'p2.review-binding.v1',
      run_id: runId,
      config_hash: config.configHash,
      prompt_version: config.prompt_version,
      prompt_template_version: config.prompt_template_version,
      require_entry_hash: true,
      require_candidate_hash: true
    },
    status: 'started'
  };
}


===== FILE: src/index.js =====

#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, createRunManifest } from './config.js';
import { ROOT, readJson, isoNow, sha256 } from './util.js';
import { initStore, appendRaw, appendJson, writeRunManifest } from './store.js';
import { normalizeSignal } from './sources/normalize.js';
import { adaptersForSources } from './sources/adapters.js';
import { createRequestBudget } from './sources/fetch.js';
import { scoreCandidate, llmConfig } from './scoring/score.js';
import { mergeSignals } from './merge.js';
import { hasPendingChecks, recordReview } from './reviews.js';
import { publishSnapshot, readCurrentSnapshot, NoPublishedSnapshotError, renderSnapshot } from './snapshot.js';
import { budgetStatus } from './scoring/budget.js';
import { attachChecks } from './checks.js';

function sourceDefinition(config, signal) {
  return config.sources.sources.find((source) => source.id === signal.source_id || source.id === signal.source_provenance?.source_id) || null;
}

function applyLockedSourceConfig(config, signal) {
  const definition = sourceDefinition(config, signal);
  if (!definition) return normalizeSignal(signal);
  const publisher = signal.source_provenance?.publisher || signal.publisher || definition.publisher || null;
  const rating = definition.source_rating || null;
  return normalizeSignal({
    ...signal,
    source_provenance: undefined, provenance: undefined, raw_ref: null, text_ref: null,
    source_id: definition.id,
    source_rating: rating,
    publisher,
    identifier: signal.identifier ?? signal.source_provenance?.identifier ?? signal.metadata?.identifier,
    version: signal.version ?? signal.source_provenance?.version ?? signal.metadata?.version,
    metadata: { ...(signal.metadata || {}), source_id: definition.id, publisher, rating_source: 'config', config_source_version: config.config_version }
  });
}

/** Hash the derived entry fields, never the parent feed response. */
function entryHashFor(signal) {
  if (signal.entry_hash || signal.source_provenance?.entry_hash) return signal.entry_hash || signal.source_provenance.entry_hash;
  return sha256(JSON.stringify({
    source_url: signal.source_url || null,
    final_url: signal.final_url || null,
    source_type: signal.source_type || null,
    page_title: signal.page_title || signal.title || null,
    published_at: signal.published_at || null,
    identifier: signal.identifier || signal.metadata?.identifier || null,
    version: signal.version || signal.metadata?.version || null,
    text: signal.text_body ?? signal.body ?? signal.summary ?? ''
  }));
}

function withEntryHash(signal) {
  const entryHash = entryHashFor(signal);
  return {
    ...signal,
    entry_hash: entryHash,
    source_provenance: { ...(signal.source_provenance || {}), entry_hash: entryHash },
    provenance: { ...(signal.provenance || {}), entry_hash: entryHash }
  };
}

function sourceAttemptCount(definition) {
  if (definition.type === 'paper') return definition.endpoint ? 1 : 0;
  if (definition.type === 'code') return Math.min(8, (definition.repositories || []).length);
  if (definition.type === 'official') return Math.min(8, (definition.feeds || []).length);
  return 0;
}

/** Collect all adapters under one abort controller and one request budget. */
export async function collectWithDeadline(definitions, manifest, { signal: externalSignal } = {}) {
  const limits = manifest.limits || {};
  const maxUrls = limits.max_urls ?? limits.maxUrls;
  const expectedAttempts = definitions.reduce((total, definition) => total + sourceAttemptCount(definition), 0);
  if (maxUrls != null && expectedAttempts > Number(maxUrls)) {
    throw Object.assign(new Error(`configured sources require ${expectedAttempts} URL attempts, max_urls is ${maxUrls}`), { code: 'CONFIG_MAX_URLS', expectedAttempts, maxUrls: Number(maxUrls) });
  }
  const batchController = new AbortController();
  let deadlineFired = false;
  let onExternalAbort;
  if (externalSignal) {
    onExternalAbort = () => batchController.abort(externalSignal.reason);
    if (externalSignal.aborted) onExternalAbort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    deadlineFired = true;
    batchController.abort(new DOMException('batch deadline exceeded', 'TimeoutError'));
  }, Number(limits.batch_deadline_ms ?? 120_000));
  const requestBudget = createRequestBudget({
    max_urls: maxUrls,
    concurrency: limits.concurrency,
  });
  const signals = [];
  try {
    const adapterOptions = {
      signal: batchController.signal,
      requestBudget,
      fetchOptions: { ...limits, timeoutMs: limits.per_url_timeout_ms, signal: batchController.signal, requestBudget }
    };
    // Start every adapter together, but let requestBudget enforce the actual
    // network concurrency. On deadline, abort first and still await every
    // adapter so no fetch promise is left orphaned.
    const settled = await Promise.allSettled(adaptersForSources(definitions).map((adapter) => adapter.collect(adapterOptions)));
    const rejected = settled.find((result) => result.status === 'rejected');
    if (rejected) throw rejected.reason;
    if (deadlineFired) throw Object.assign(new Error('batch deadline exceeded'), { code: 'BATCH_DEADLINE' });
    for (const result of settled) signals.push(...result.value);
    return signals;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function runOnce({ root = ROOT, fixture = null, approve = [] } = {}) {
  if (approve.includes('all') && !fixture) throw Object.assign(new Error('--approve all is allowed only with --fixture'), { code: 'APPROVE_ALL_FIXTURE_ONLY' });
  const config = await loadConfig(root);
  await initStore(root);
  const manifest = await createRunManifest(config, { mode: fixture ? 'fixture' : 'public' });
  await writeRunManifest(root, manifest);
  let signals = [];
  if (fixture) {
    const fixturePath = path.isAbsolute(fixture) ? fixture : path.join(root, fixture);
    const fixtureData = await readJson(fixturePath);
    signals = (Array.isArray(fixtureData) ? fixtureData : fixtureData.signals || []).map((signal) => applyLockedSourceConfig(config, normalizeSignal(signal)));
  } else {
    const definitions = config.sources.sources.filter((source) => source.enabled !== false);
    signals = (await collectWithDeadline(definitions, manifest)).map((signal) => applyLockedSourceConfig(config, signal));
  }
  const rawSignals = [];
  for (const signal of signals) {
    const prepared = withEntryHash(signal);
    rawSignals.push(await appendRaw(root, prepared, prepared.body || ''));
  }
  const candidates = [];
  for (const signal of rawSignals) {
    const candidateId = `candidate_${signal.signal_id}`;
    const base = attachChecks({
      ...signal, candidate_id: candidateId, candidate_hash: signal.entry_hash || entryHashFor(signal), entry_hash: signal.entry_hash || entryHashFor(signal), title: signal.page_title, summary: signal.summary,
      source_url: signal.source_url, final_url: signal.final_url, run_id: manifest.run_id,
      config_hash: manifest.config_hash, config_version: manifest.config_version, prompt_version: manifest.prompt_version,
      prompt_template_version: manifest.prompt_template_version,
      rating_source: signal.metadata?.rating_source || 'unknown'
    });
    let score;
    if (signal.fetch_status !== 'ok') {
      score = {
        llm_state: 'not_run', score_failed: false, score_skipped: true, score_skip_reason: 'FETCH_NOT_OK',
        skip_reason: signal.skip_reason || 'FETCH_NOT_OK', blind_input: null,
        prompt_version: manifest.prompt_version, prompt_template_version: manifest.prompt_template_version,
        unscored: true, unscored_reason: signal.skip_reason || 'FETCH_NOT_OK'
      };
    } else {
      score = await scoreCandidate(base, {
        root,
        rubricText: config.rubric,
        promptVersion: config.prompt_version,
        promptTemplateVersion: config.prompt_template_version
      });
    }
    candidates.push({
      ...base, ...score,
      fetch_skip_reason: signal.skip_reason || null,
      score_skip_reason: score.score_skip_reason || (score.score_failed ? score.skip_reason : null),
      skip_reason: score.skip_reason ?? signal.skip_reason ?? null
    });
  }
  const mergeable = candidates.filter((candidate) => !['failed', 'partial'].includes(candidate.fetch_status));
  const events = mergeSignals(mergeable).map((event) => ({ ...event, run_id: manifest.run_id, config_hash: manifest.config_hash, prompt_version: manifest.prompt_version }));
  const eventByCandidate = new Map();
  for (const event of events) for (const member of event.members) eventByCandidate.set(member.candidate_id || member.signal_id, event);
  const enrichedCandidates = candidates.map((candidate) => {
    const event = eventByCandidate.get(candidate.candidate_id || candidate.signal_id);
    return event ? { ...candidate, event_id: event.event_id, independence_group: event.independence_group, fact_confidence: { ...(candidate.fact_confidence || {}), independence_group: event.independence_group } } : candidate;
  });
  for (const candidate of enrichedCandidates) {
    await appendJson(root, 'candidates', { ...candidate, storage_id: `${candidate.candidate_id}_${manifest.run_id}` }, 'candidate');
  }
  for (const event of events) await appendJson(root, 'evidence', { ...event, evidence_id: event.event_id, storage_id: `${event.event_id}_${manifest.run_id}` }, 'evidence');
  if (approve.includes('all')) {
    // Fixture auto-approval is still subject to the human-check isolation gate.
    for (const candidate of enrichedCandidates.filter((item) => item.fetch_status === 'ok' && !hasPendingChecks(item))) {
      await recordReview(root, {
        candidate_id: candidate.candidate_id, event_id: eventByCandidate.get(candidate.candidate_id)?.event_id,
        decision: 'approve', reviewed_by: 'cli-fixture', evidence_status: 'reviewed', review_mode: 'fixture',
        run_id: manifest.run_id, config_hash: manifest.config_hash, prompt_version: manifest.prompt_version,
        prompt_template_version: manifest.prompt_template_version,
        candidate_hash: candidate.entry_hash || candidate.candidate_hash || null,
        check_results: candidate.checks || []
      });
    }
  } else {
    for (const id of approve) {
      const candidate = enrichedCandidates.find((item) => item.candidate_id === id);
      if (!candidate) throw Object.assign(new Error(`Cannot review candidate outside current run: ${id}`), { code: 'REVIEW_CANDIDATE_NOT_FOUND' });
      if (hasPendingChecks(candidate)) throw Object.assign(new Error(`Cannot approve candidate while checks are pending: ${id}`), { code: 'CHECKS_PENDING' });
      await recordReview(root, {
        candidate_id: id, event_id: eventByCandidate.get(id)?.event_id, decision: 'approve', reviewed_by: 'cli',
        evidence_status: 'reviewed', run_id: manifest.run_id, config_hash: manifest.config_hash,
        prompt_version: manifest.prompt_version, prompt_template_version: manifest.prompt_template_version,
        candidate_hash: candidate.entry_hash || candidate.candidate_hash || null,
        check_results: candidate.checks || []
      });
    }
  }
  manifest.finished_at = isoNow(); manifest.status = 'completed';
  manifest.counts = {
    signals: signals.length, candidates: enrichedCandidates.length, events: events.length,
    fetch_failed: enrichedCandidates.filter((candidate) => ['failed', 'partial'].includes(candidate.fetch_status)).length,
    score_skipped: enrichedCandidates.filter((candidate) => candidate.score_skipped).length,
    score_failed: enrichedCandidates.filter((candidate) => candidate.score_failed).length,
    checks_triggered: enrichedCandidates.reduce((total, candidate) => total + (candidate.checks?.length || 0), 0)
  };
  let publication = null;
  try { publication = await publishSnapshot(root, { runManifest: manifest, candidates: enrichedCandidates, events }); } catch (error) { if (!(error instanceof NoPublishedSnapshotError)) throw error; }
  if (!publication) {
    manifest.counts.publish_candidates = 0;
    manifest.counts.publish_items = 0;
    manifest.counts.publish_truncated = 0;
    manifest.counts.publish_truncated_ids = [];
  }
  await writeRunManifest(root, manifest);
  return { run_id: manifest.run_id, manifest, counts: manifest.counts, llm_skipped: manifest.counts.score_skipped, publication: publication ? { run_id: publication.run_id, file: publication.file } : { status: 'NO_PUBLISHED_SNAPSHOT' } };
}

export async function main(argv = process.argv.slice(2)) {
  const command = argv[0] || 'status';
  const root = ROOT;
  if (command === 'status') {
    const config = await loadConfig(root); const budget = await budgetStatus(root); const current = await readCurrentSnapshot(root); const llm = llmConfig();
    console.log(JSON.stringify({ ok: true, node: process.version, config_hash: config.configHash, prompt_version: config.prompt_version, prompt_template_version: config.prompt_template_version, llm_state: llm.state, llm_reason: llm.reason || null, budget: { date: budget.date, reserved: budget.reserved, consumed: budget.consumed, limit: budget.limit, available: budget.available, events: budget.events?.length || 0 }, publication: current ? { run_id: current.run_id, item_count: current.items.length, evidence_status: current.evidence_status } : { status: 'NO_PUBLISHED_SNAPSHOT' } }, null, 2)); return;
  }
  if (command === 'brief') {
    const current = await readCurrentSnapshot(root); if (!current) { console.log('NO_PUBLISHED_SNAPSHOT'); return; } console.log(renderSnapshot(current)); return;
  }
  if (command === 'run') {
    const fixtureIndex = argv.indexOf('--fixture'); const fixture = fixtureIndex >= 0 ? argv[fixtureIndex + 1] : null; const approveIndex = argv.indexOf('--approve'); const approve = approveIndex >= 0 ? String(argv[approveIndex + 1] || '').split(',').filter(Boolean) : [];
    console.log(JSON.stringify(await runOnce({ root, fixture, approve }), null, 2)); return;
  }
  throw new Error(`Unknown command: ${command}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(JSON.stringify({ error: error.code || 'FAILED', message: error.message }, null, 2)); process.exitCode = 1; });


===== FILE: src/merge.js =====

import { canonicalizeUrl } from './security/url.js';
import { sha256, normalizeWhitespace } from './util.js';

function identityFor(item) {
  const urls = [item.final_url, item.source_url].filter(Boolean).map(String);
  const provenance = item.source_provenance || {};
  const metadata = item.metadata || {};
  for (const url of urls) {
    const doi = url.match(/10\.\d{4,9}\/[^?#\s]+/i)?.[0];
    if (doi) return { key: `doi:${doi.toLowerCase()}`, family: `doi:${doi.toLowerCase()}`, kind: 'doi' };
    const arxiv = url.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5}(?:v\d+)?)/i)?.[1];
    if (arxiv) {
      const key = `arxiv:${arxiv.replace(/v\d+$/, '')}`;
      return { key, family: key, kind: 'arxiv' };
    }
    const githubMatch = url.match(/github\.com\/([^/]+\/[^/?#]+)/i)?.[1];
    if (githubMatch) {
      const base = `github:${githubMatch.toLowerCase().replace(/\.git$/, '')}`;
      const releaseTag = url.match(/\/releases\/tag\/([^/?#]+)/i)?.[1] || null;
      const version = item.version || provenance.version || metadata.version || releaseTag || item.tag || metadata.tag || null;
      const commit = item.commit || provenance.commit || metadata.commit || null;
      const qualifier = version || commit;
      return { key: qualifier ? `${base}@${String(qualifier).toLowerCase()}` : base, family: base, kind: 'github' };
    }
  }
  return null;
}

function titleTokens(item) {
  return new Set(normalizeWhitespace(item.page_title || item.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((token) => token.length > 1 && !['the', 'a', 'an', 'of', 'for', 'and', 'with'].includes(token)));
}
function jaccard(a, b) { if (!a.size || !b.size) return 0; let common = 0; for (const token of a) if (b.has(token)) common += 1; return common / (a.size + b.size - common); }
function dateMs(item) { const value = item.published_at ? Date.parse(item.published_at) : NaN; return Number.isFinite(value) ? value : null; }

function sourceKey(item) {
  const provenance = item.source_provenance || {};
  const sourceId = item.source_id || provenance.source_id || item.metadata?.source_id || null;
  const publisher = item.publisher || provenance.publisher || item.metadata?.publisher || null;
  return `${sourceId || item.source_type || 'unknown'}|${publisher || 'unknown'}`;
}

function sameStableEvidence(a, b) {
  if (a.identity?.key && b.identity?.key && a.identity.key === b.identity.key) return true;
  return Boolean(a.canonicalUrl && b.canonicalUrl && a.canonicalUrl === b.canonicalUrl);
}

function canMerge(group, candidate, titleThreshold, windowDays) {
  if (candidate.identity?.key && group.identities.has(candidate.identity.key)) return { ok: true, reason: 'stable_identifier' };
  if (candidate.canonicalUrl && group.urls.has(candidate.canonicalUrl)) return { ok: true, reason: 'canonical_url' };
  // Never collapse two releases/commits of the same repository just because
  // their titles are alike. A different family may still be a corroborating
  // cross-source record, so only reject a conflicting family.
  if (candidate.identity?.family && group.families.has(candidate.identity.family) && !group.families.get(candidate.identity.family).has(candidate.identity.key)) return { ok: false };
  if (candidate.date === null || group.dates.length === 0) return { ok: false };
  if (group.dates.some((other) => Math.abs(candidate.date - other) > windowDays * 86400000)) return { ok: false };
  if (!group.members.some((member) => jaccard(candidate.tokens, member.tokens || titleTokens(member)) >= titleThreshold)) return { ok: false };
  return { ok: true, reason: 'title_similarity' };
}

export function mergeSignals(items = [], { titleThreshold = 0.62, windowDays = 45 } = {}) {
  const groups = [];
  for (const item of items) {
    let canonicalUrl = null;
    try { canonicalUrl = canonicalizeUrl(item.final_url || item.source_url); } catch { canonicalUrl = String(item.final_url || item.source_url || ''); }
    const candidate = { ...item, canonicalUrl, identity: identityFor(item), tokens: titleTokens(item), date: dateMs(item) };
    let selected = null;
    let reason = null;
    for (const group of groups) {
      const match = canMerge(group, candidate, titleThreshold, windowDays);
      if (match.ok) { selected = group; reason = match.reason; break; }
    }
    if (!selected) {
      selected = { identities: new Set(), families: new Map(), urls: new Set(), dates: [], members: [], stableMerge: false };
      groups.push(selected);
    }
    if (reason === 'stable_identifier' || reason === 'canonical_url') selected.stableMerge = true;
    if (candidate.identity) {
      selected.identities.add(candidate.identity.key);
      if (!selected.families.has(candidate.identity.family)) selected.families.set(candidate.identity.family, new Set());
      selected.families.get(candidate.identity.family).add(candidate.identity.key);
    }
    if (candidate.canonicalUrl) selected.urls.add(candidate.canonicalUrl);
    if (candidate.date !== null) selected.dates.push(candidate.date);
    selected.members.push({ ...item, canonical_url: canonicalUrl, identity_key: candidate.identity?.key || null, identity_family: candidate.identity?.family || null });
  }
  return groups.map((group, index) => {
    const keys = group.members.map((member) => member.identity_key || member.canonical_url || member.signal_id || String(index)).sort();
    const eventId = `event_${sha256(keys.join('|')).slice(0, 16)}`;
    const rawMembers = group.members;
    // A title-only member may be grouped into an event for context, but it must
    // not inherit the stable independence group established by another member.
    const stablePeer = (member, memberIndex) => rawMembers.some((other, otherIndex) => {
      if (otherIndex === memberIndex) return false;
      return sameStableEvidence(
        { identity: { key: member.identity_key }, canonicalUrl: member.canonical_url },
        { identity: { key: other.identity_key }, canonicalUrl: other.canonical_url }
      );
    });
    const stableMemberKeys = rawMembers.filter(stablePeer).map((member) => member.identity_key || member.canonical_url || member.signal_id).sort();
    const stableGroup = stableMemberKeys.length ? `ind_${sha256(stableMemberKeys.join('|')).slice(0, 12)}` : 'unknown';
    const members = rawMembers.map((member, memberIndex) => {
      const memberIndependenceGroup = stablePeer(member, memberIndex) ? stableGroup : 'unknown';
      return {
        ...member,
        independence_group: memberIndependenceGroup,
        fact_confidence: { ...(member.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', evidence_refs: [] }), independence_group: memberIndependenceGroup }
      };
    });
    const allStable = members.length > 0 && members.every((member) => member.independence_group !== 'unknown');
    const anyStable = members.some((member) => member.independence_group !== 'unknown');
    const eventIndependenceGroup = allStable ? stableGroup : 'unknown';
    const evidence = members.map((member, memberIndex) => {
      const supports = members.some((other, otherIndex) => otherIndex !== memberIndex && sameStableEvidence({ identity: { key: member.identity_key }, canonicalUrl: member.canonical_url }, { identity: { key: other.identity_key }, canonicalUrl: other.canonical_url }));
      const conflictingVersion = member.identity_family && members.some((other, otherIndex) => otherIndex !== memberIndex && other.identity_family === member.identity_family && other.identity_key !== member.identity_key);
      return {
        signal_id: member.signal_id,
        source_ref: member.source_ref || member.final_url || member.source_url,
        source_provenance: member.source_provenance || null,
        source_type: member.source_type,
        source_rating: member.source_rating || null,
        relation: supports ? 'supports' : conflictingVersion ? 'contradicts' : 'context_only',
        independence_group: member.independence_group,
        verification: member.verification || { status: 'unverified', checks: [] },
        fact_confidence: { ...(member.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', evidence_refs: [] }), independence_group: member.independence_group }
      };
    });
    return {
      event_id: eventId,
      independence_group: eventIndependenceGroup,
      identity_keys: [...group.identities],
      members,
      evidence,
      source_count: new Set(group.members.map(sourceKey)).size,
      merged_by: allStable ? 'stable_identifier_or_canonical_url' : anyStable ? 'mixed_stable_and_title_similarity' : 'title_similarity',
      merge_confidence: allStable ? 'high' : 'low'
    };
  });
}

export function mergeCandidates(candidates, options = {}) {
  return mergeSignals(candidates, options);
}


===== FILE: src/reviews.js =====

import { appendJson, listJson } from './store.js';
import { isoNow, randomId } from './util.js';

function candidateId(candidate) { return candidate?.candidate_id || candidate?.signal_id || null; }

/** The review binding must follow the derived entry, not a parent feed hash. */
export function candidateHash(candidate) {
  // Never fall back to a parent feed/content hash: publication approval binds to
  // the derived entry itself. Legacy candidates without either hash are unsafe.
  return candidate?.entry_hash || candidate?.candidate_hash || null;
}

export function hasPendingChecks(value) {
  const checks = Array.isArray(value) ? value : (value?.checks || value?.verification?.checks || []);
  return checks.some((check) => {
    if (!check || check.triggered === false) return false;
    if (check.status === 'pending_human_review' || check.status === 'pending') return true;
    return Object.hasOwn(check, 'result') && check.result == null;
  });
}

/**
 * A candidate's pending checks may be closed by a review only when every
 * triggered check has a matching, version-compatible, non-pending result.
 * This is the explicit G6 completion boundary used by publication.
 */
export function hasClosedChecks(candidate, checkResults = []) {
  const checks = Array.isArray(candidate) ? candidate : (candidate?.checks || candidate?.verification?.checks || []);
  const triggered = checks.filter((check) => check && check.triggered !== false);
  if (!triggered.some((check) => hasPendingChecks([check]))) return true;
  if (!Array.isArray(checkResults)) return false;
  const byId = new Map(checkResults.filter(Boolean).map((result) => [result.check_id, result]));
  return triggered.every((check) => {
    const result = byId.get(check.check_id);
    if (!result || hasPendingChecks([result])) return false;
    if (check.template_version && result.template_version !== check.template_version) return false;
    if (!Object.hasOwn(result, 'result') || result.result == null) return false;
    return true;
  });
}

export function resolvedChecks(candidate, review = null) {
  const checks = candidate?.checks || candidate?.verification?.checks || [];
  const results = new Map((review?.check_results || []).filter(Boolean).map((result) => [result.check_id, result]));
  return checks.map((check) => results.has(check.check_id) ? { ...check, ...results.get(check.check_id), status: results.get(check.check_id).status || 'completed' } : check);
}

export async function recordReview(root, {
  candidate_id, event_id = null, decision, reviewed_by, notes = '', method_tags = [],
  perspective_note = '', alternative_explanations = [], evidence_status = 'reviewed',
  run_id = null, config_hash = null, prompt_version = null, prompt_template_version = null,
  candidate_hash = null, check_results = [], review_mode = 'human'
}) {
  if (!candidate_id) throw new Error('review requires candidate_id');
  if (!['approve', 'reject', 'stale'].includes(decision)) throw new Error('review decision must be approve, reject, or stale');
  if (!reviewed_by) throw new Error('reviewed_by is required');
  if (decision === 'approve' && hasPendingChecks(check_results)) {
    const error = new Error('cannot approve while checks are pending');
    error.code = 'CHECKS_PENDING';
    throw error;
  }
  return appendJson(root, 'reviews', {
    review_id: randomId('review'), storage_id: run_id ? `${candidate_id}_${run_id}` : undefined, candidate_id, event_id, decision, notes, method_tags,
    perspective_note, alternative_explanations, evidence_status, reviewed_by, reviewed_at: isoNow(),
    run_id, config_hash, prompt_version, prompt_template_version, candidate_hash, check_results, review_mode
  }, 'review');
}

export async function latestReviews(root, {
  runId = null, configHash = null, promptVersion = null, promptTemplateVersion = null,
  strict = false, candidates = []
} = {}) {
  const reviews = await listJson(root, 'reviews');
  const candidateHashes = new Map(candidates.map((candidate) => [candidateId(candidate), candidateHash(candidate)]));
  const candidateById = new Map(candidates.map((candidate) => [candidateId(candidate), candidate]));
  const map = new Map();
  const blocked = new Set();
  for (const review of reviews.sort((a, b) => String(a.reviewed_at).localeCompare(String(b.reviewed_at)))) {
    const id = review.candidate_id;
    const sameRunConfig = review.run_id === runId && review.config_hash === configHash;
    const bindingValid = sameRunConfig
      && (!promptVersion || review.prompt_version === promptVersion)
      && (!promptTemplateVersion || review.prompt_template_version === promptTemplateVersion)
      && Boolean(review.candidate_hash)
      && candidateHashes.has(id)
      && candidateHashes.get(id) === review.candidate_hash;
    if (strict && !bindingValid) {
      // A malformed review from this run must not leave an older approval active.
      if (sameRunConfig) { map.delete(id); blocked.add(id); }
      continue;
    }
    const candidate = candidateById.get(id);
    const candidatePending = hasPendingChecks(candidate);
    const reviewPending = hasPendingChecks(review.check_results);
    const checksClosed = hasClosedChecks(candidate, review.check_results);
    if (review.decision === 'approve' && ((!checksClosed && candidatePending) || reviewPending)) {
      map.delete(id); blocked.add(id);
      continue;
    }
    blocked.delete(id);
    map.set(id, review);
  }
  // `blocked` is intentionally not returned: the map contains only reviews that
  // can participate in authorization, while reject/stale still supersede approvals.
  return map;
}

export async function approvedCandidateIds(root, options = {}) {
  const map = await latestReviews(root, options);
  return new Set([...map.entries()].filter(([, review]) => review.decision === 'approve' && !hasPendingChecks(review.check_results)).map(([id]) => id));
}


===== FILE: src/scoring/budget.js =====

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWriteJson, readJson, ensureDir, isoNow, randomId } from '../util.js';

const queues = new Map();
const LOCK_WAIT_MS = 10_000;
const LOCK_STALE_MS = 5_000;
const LOCK_HEARTBEAT_MS = 1_000;
// A lock with no owner marker is treated more conservatively than one whose
// owner process is demonstrably dead. This protects a newly-created lock while
// its metadata is being published, even if the event loop is briefly delayed.
const LOCK_ORPHAN_RECLAIM_MS = 30_000;

function enqueue(key, operation) {
  const previous = queues.get(key) || Promise.resolve();
  const next = previous.then(operation, operation);
  // Keep the internal queue bookkeeping promise resolved on failure. Returning
  // a rejecting `finally()` promise here would create an unhandled rejection
  // whenever the public operation is correctly caught by its caller.
  const tracked = next.then(
    (value) => { if (queues.get(key) === tracked) queues.delete(key); return value; },
    () => { if (queues.get(key) === tracked) queues.delete(key); return undefined; }
  );
  queues.set(key, tracked);
  return next;
}

function dateKey() { return new Date().toISOString().slice(0, 10); }
function budgetFile(root) { return path.join(root, 'budget.json'); }
function budgetLockDir(root) { return `${budgetFile(root)}.lock`; }

function lockOwnerFile(lock) { return path.join(lock, 'owner.json'); }

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === 'EPERM'; }
}

async function readLockOwner(lock) {
  try { return JSON.parse(await fs.readFile(lockOwnerFile(lock), 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError || error.name === 'SyntaxError') return null;
    throw error;
  }
}

async function publishLockOwner(lock, owner) {
  owner.heartbeat_at = isoNow();
  await atomicWriteJson(lockOwnerFile(lock), owner);
  // Directory mtime is a cheap secondary heartbeat for tools that cannot read
  // owner.json. Failure here is not itself ownership loss; PID checks remain a
  // safe fallback for stale-lock reclamation.
  try { await fs.utimes(lock, new Date(), new Date()); }
  catch (error) { if (!['ENOENT', 'EPERM', 'EACCES'].includes(error.code)) throw error; }
}

async function reclaimStaleLock(lock, staleMs) {
  let stat;
  try { stat = await fs.stat(lock); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  const now = Date.now();
  const owner = await readLockOwner(lock);
  const heartbeat = Date.parse(owner?.heartbeat_at || '');
  const lastActivity = Number.isFinite(heartbeat) ? Math.max(stat.mtimeMs, heartbeat) : stat.mtimeMs;
  if (now - lastActivity <= staleMs) return false;
  // Never reclaim a lock whose owner process is alive. A delayed heartbeat or
  // long synchronous operation must cause a bounded wait, not data corruption.
  if (processAlive(owner?.pid)) return false;
  // Missing/corrupt metadata gets an extra grace period: it may be a lock
  // between mkdir and owner publication rather than a crashed process.
  if (!owner && now - stat.mtimeMs <= LOCK_ORPHAN_RECLAIM_MS) return false;
  const quarantine = `${lock}.reclaim-${randomId('lock')}`;
  try { await fs.rename(lock, quarantine); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  await fs.rm(quarantine, { recursive: true, force: true });
  return true;
}

async function releaseBudgetFileLock(lock, owner) {
  let current;
  try { current = await readLockOwner(lock); }
  catch { return; }
  // Ownership is checked before removal. If a stale-lock reclaimer or another
  // process has replaced this lock, never remove the new owner's lock.
  if (!current || current.token !== owner.token) return;
  await fs.rm(lock, { recursive: true, force: true });
}

async function withBudgetFileLock(root, operation, options = {}) {
  await ensureDir(root);
  const lock = budgetLockDir(root);
  const waitMs = Number.isFinite(options.lockWaitMs) ? Math.max(1, options.lockWaitMs) : LOCK_WAIT_MS;
  const staleMs = Number.isFinite(options.lockStaleMs) ? Math.max(1, options.lockStaleMs) : LOCK_STALE_MS;
  const started = Date.now();
  while (true) {
    try { await fs.mkdir(lock); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await reclaimStaleLock(lock, staleMs);
      if (Date.now() - started > waitMs) { const timeout = new Error('budget file lock timeout'); timeout.code = 'BUDGET_LOCK_TIMEOUT'; throw timeout; }
      await new Promise((resolve) => setTimeout(resolve, 10));
      continue;
    }

    const owner = { token: randomId('budget-lock'), pid: process.pid, started_at: isoNow(), heartbeat_at: isoNow() };
    let published = false;
    let heartbeatPending = Promise.resolve();
    let heartbeatTimer;
    try {
      await publishLockOwner(lock, owner);
      published = true;
      heartbeatTimer = setInterval(() => {
        heartbeatPending = publishLockOwner(lock, owner).catch(() => {});
      }, LOCK_HEARTBEAT_MS);
      heartbeatTimer.unref?.();
      return await operation();
    } finally {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      await heartbeatPending;
      if (published) await releaseBudgetFileLock(lock, owner);
      else await fs.rm(lock, { recursive: true, force: true });
    }
  }
}

export async function readBudget(root, { limit = 40 } = {}) {
  await ensureDir(root);
  const file = budgetFile(root);
  let state;
  try { state = await readJson(file); } catch (error) { if (error.code === 'ENOENT') state = null; else throw error; }
  const today = dateKey();
  if (!state) {
    state = { schema_version: 'p2.budget.v1', date: today, limit, reserved: 0, consumed: 0, available: limit, reservations: {}, events: [] };
  } else if (state.date !== today) {
    // Preserve in-flight reservations across midnight so their later settle
    // cannot fail with "Unknown budget reservation". They do not consume the
    // new day's quota; only reservations made today contribute to `reserved`.
    const openReservations = Object.fromEntries(Object.entries(state.reservations || {}).filter(([, reservation]) => reservation.status === 'reserved'));
    state = {
      schema_version: state.schema_version || 'p2.budget.v1', date: today, limit,
      reserved: 0, consumed: 0, available: limit, reservations: openReservations,
      events: [{ type: 'rollover', from: state.date, at: isoNow(), open_reservations: Object.keys(openReservations).length }]
    };
  }
  state.reservations ||= {};
  if (state.limit !== limit && Number.isFinite(limit)) state.limit = limit;
  state.available = Math.max(0, state.limit - state.reserved);
  return state;
}

export async function reserveBudget(root, count = 1, options = {}) {
  if (!Number.isInteger(count) || count < 1) throw new Error('budget reservation count must be a positive integer');
  return enqueue(budgetFile(root), () => withBudgetFileLock(root, async () => {
    const state = await readBudget(root, options);
    if (state.reserved + count > state.limit) return { ok: false, reason: 'BUDGET_EXHAUSTED', state };
    const token = randomId('reservation');
    state.reserved += count;
    state.available = Math.max(0, state.limit - state.reserved);
    state.reservations[token] = { count, reserved_at: isoNow(), reservation_date: state.date, status: 'reserved' };
    state.events.push({ type: 'reserve', token, count, at: isoNow() });
    await atomicWriteJson(budgetFile(root), state);
    return { ok: true, token, count, state };
  }, options));
}

/** Reservations are charged before transport; settle only records outcome, never refunds the quota. */
export async function settleBudget(root, token, result = 'completed', options = {}) {
  return enqueue(budgetFile(root), () => withBudgetFileLock(root, async () => {
    const state = await readBudget(root, options);
    const reservation = state.reservations[token];
    if (!reservation) throw new Error(`Unknown budget reservation: ${token}`);
    if (reservation.status === 'settled') return state;
    reservation.status = 'settled'; reservation.result = result; reservation.settled_at = isoNow();
    const reservationDate = reservation.reservation_date || reservation.reserved_at?.slice(0, 10) || state.date;
    if (reservationDate === state.date) state.consumed += reservation.count;
    state.events.push({ type: 'settle', token, result, at: reservation.settled_at, reservation_date: reservationDate });
    await atomicWriteJson(budgetFile(root), state);
    return state;
  }, options));
}

export async function budgetStatus(root, options = {}) { return readBudget(root, options); }


===== FILE: src/scoring/llm.js =====

export { createLlmClient, llmConfig, parseScoreResponse } from './score.js';


===== FILE: src/scoring/prompt.js =====

import { sha256 } from '../util.js';

export const PROMPT_VERSION = (rubricText) => sha256(`blind-template-v2\n${rubricText}`).slice(0, 10);

/** Deliberately constructs a new object: source metadata and old scores cannot leak into scoring. */
export function buildBlindInput(candidate) {
  return {
    published_at: candidate.published_at || null,
    title: String(candidate.page_title || candidate.title || '').trim(),
    summary: String(candidate.summary || candidate.body || '').trim()
  };
}

export function buildBlindPrompt(candidate, rubricText) {
  const input = buildBlindInput(candidate);
  return [
    'You are a strict five-axis research signal scorer.',
    'Return JSON only, exactly {"score": N}; N is an integer from 0 to 100.',
    'Do not return reasons, labels, tags, markdown, or any other key.',
    'The rubric is authoritative:', rubricText.trim(),
    'Blind material (the only candidate material you may use):', JSON.stringify(input)
  ].join('\n');
}


===== FILE: src/scoring/rubric.js =====

import { PROMPT_VERSION, buildBlindInput, buildBlindPrompt } from './prompt.js';

export { PROMPT_VERSION, buildBlindInput, buildBlindPrompt };

export function rubricVersion(rubricText) { return PROMPT_VERSION(rubricText); }


===== FILE: src/scoring/score.js =====

import { buildBlindInput, buildBlindPrompt, PROMPT_VERSION } from './prompt.js';
import { reserveBudget, settleBudget } from './budget.js';
import { assertSafeUrl, assertSafeUrlResolved } from '../security/url.js';

export function parseScoreResponse(raw) {
  if (typeof raw !== 'string') throw new Error('score response must be text');
  let text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('score response does not contain a JSON object');
  text = text.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1');
  let value;
  try { value = JSON.parse(text); } catch (error) { throw new Error(`invalid score JSON: ${error.message}`); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 || !Object.hasOwn(value, 'score')) throw new Error('score JSON must contain only score');
  if (!Number.isInteger(value.score) || value.score < 0 || value.score > 100) throw new Error('score must be integer 0..100');
  return value.score;
}

export function llmConfig(env = process.env) {
  const key = env.QX_LLM_API_KEY || env.DEEPSEEK_API_KEY || '';
  const endpoint = env.QX_LLM_ENDPOINT || 'https://api.deepseek.com/chat/completions';
  const model = env.QX_LLM_MODEL || 'deepseek-flash';
  if (!key) return { state: 'missing', key: '', endpoint, model };
  try { assertSafeUrl(endpoint); } catch { return { state: 'misconfigured', key, endpoint, model, reason: 'invalid HTTP(S) endpoint' }; }
  return { state: 'available', key, endpoint, model };
}

export function createLlmClient(env = process.env, fetchImpl = fetch) {
  const config = llmConfig(env);
  return {
    state: config.state,
    config: { endpoint: config.endpoint, model: config.model },
    async score(input, prompt) {
      if (config.state !== 'available') {
        const error = new Error(config.state === 'missing' ? 'LLM API key is missing' : (config.reason || 'LLM is misconfigured'));
        error.code = config.state === 'missing' ? 'LLM_KEY_MISSING' : 'LLM_MISCONFIGURED';
        throw error;
      }
      let response;
      try {
        await assertSafeUrlResolved(config.endpoint);
        const timeoutMs = Number(env.QX_LLM_TIMEOUT_MS || 20_000);
        response = await fetchImpl(config.endpoint, { method: 'POST', headers: { authorization: `Bearer ${config.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: config.model, temperature: 0, messages: [{ role: 'system', content: prompt }, { role: 'user', content: JSON.stringify(input) }] }), signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' });
      } catch (error) { error.code = error.name === 'TimeoutError' || error.name === 'AbortError' ? 'LLM_TIMEOUT' : 'LLM_TRANSPORT_FAILED'; throw error; }
      if (!response.ok) { const error = new Error(`LLM HTTP ${response.status}`); error.code = 'LLM_TRANSPORT_FAILED'; throw error; }
      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content ?? payload?.output?.text ?? '';
      return parseScoreResponse(String(content));
    }
  };
}

/** Score twice with a reservation for both calls; one failed sample invalidates the candidate this round. */
export async function scoreCandidate(candidate, { root, rubricText, client, budgetLimit = 40, promptVersion = PROMPT_VERSION(rubricText), promptTemplateVersion = PROMPT_VERSION(rubricText) } = {}) {
  if (!root) throw new Error('scoreCandidate requires root for budget ledger');
  const scorer = client || createLlmClient();
  const entryHash = candidate.entry_hash || candidate.candidate_hash || null;
  const base = {
    candidate_id: candidate.candidate_id || candidate.signal_id,
    entry_hash: entryHash,
    candidate_hash: entryHash,
    prompt_version: promptVersion,
    prompt_template_version: promptTemplateVersion,
    score_kind: 'blind_rubric',
    llm_state: scorer.state || 'available',
    score_failed: false,
    score_skipped: false,
    score_skip_reason: null,
    unscored: false,
    unscored_reason: null,
    blind_input: buildBlindInput(candidate),
    fact_confidence: candidate.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: candidate.independence_group || null, evidence_refs: [] },
    news_importance: candidate.news_importance || { level: 'unknown', score: null, basis: [] },
    interest_score: candidate.interest_score ?? null
  };
  if (scorer.state === 'missing') return { ...base, score_skipped: true, score_skip_reason: 'LLM_KEY_MISSING', skip_reason: 'LLM_KEY_MISSING', unscored: true, unscored_reason: 'LLM_KEY_MISSING' };
  if (scorer.state === 'misconfigured') return { ...base, score_skipped: true, score_skip_reason: 'LLM_MISCONFIGURED', skip_reason: 'LLM_MISCONFIGURED', unscored: true, unscored_reason: 'LLM_MISCONFIGURED' };
  const reservation = await reserveBudget(root, 2, { limit: budgetLimit });
  if (!reservation.ok) return { ...base, llm_state: 'available', score_skipped: true, score_skip_reason: 'BUDGET_EXHAUSTED', skip_reason: 'BUDGET_EXHAUSTED', unscored: true, unscored_reason: 'BUDGET_EXHAUSTED' };
  const prompt = buildBlindPrompt(candidate, rubricText);
  const scores = [];
  try {
    for (let index = 0; index < 2; index += 1) scores.push(await scorer.score(base.blind_input, prompt));
    await settleBudget(root, reservation.token, 'completed', { limit: budgetLimit });
  } catch (error) {
    await settleBudget(root, reservation.token, error.code || 'failed', { limit: budgetLimit });
    return { ...base, llm_state: ['LLM_TRANSPORT_FAILED', 'LLM_TIMEOUT'].includes(error.code) ? 'misconfigured' : base.llm_state, score_failed: true, score_skip_reason: null, skip_reason: 'score_failed', unscored: true, unscored_reason: 'score_failed', score_error: error.message, score_error_code: error.code || 'SCORE_FAILED' };
  }
  const rawScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  return { ...base, llm_state: 'available', raw_score: rawScore, sample_scores: scores, score: rawScore, is_s_tier: rawScore >= 90, skip_reason: null, score_skip_reason: null };
}


===== FILE: src/security/url.js =====

import dns from 'node:dns/promises';
import { sha256 } from '../util.js';

const BLOCKED_HOSTS = new Set(['localhost', 'localhost.localdomain', '0.0.0.0', '::', '[::']);

function ipv4Number(host) {
  if (/^0x[0-9a-f]+$/i.test(host)) return Number.parseInt(host, 16);
  if (/^\d+$/.test(host) && !host.includes('.')) return Number(host);
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part) || Number(part) > 255)) return null;
  return parts.reduce((total, part) => total * 256 + Number(part), 0);
}

function isPrivateIPv4(number) {
  if (number === null || !Number.isSafeInteger(number) || number < 0 || number > 0xffffffff) return false;
  const a = number >>> 24;
  const b = (number >>> 16) & 255;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) || (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

function expandIPv6(host) {
  const value = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!value.includes(':')) return null;
  const halves = value.split('::');
  if (halves.length > 2) return null;
  const parsePart = (part) => part ? part.split(':').filter(Boolean) : [];
  let left = parsePart(halves[0]);
  let right = halves.length === 2 ? parsePart(halves[1]) : [];
  // A dotted IPv4 tail occupies two IPv6 groups.
  const tail = [...left, ...right].at(-1);
  if (tail?.includes('.')) {
    const ipv4 = ipv4Number(tail);
    if (!isPrivateIPv4(ipv4) && (ipv4 === null || ipv4 > 0xffffffff)) return null;
    const dotted = tail.split('.').map(Number);
    const replacement = [(dotted[0] << 8 | dotted[1]).toString(16), (dotted[2] << 8 | dotted[3]).toString(16)];
    if (left.at(-1) === tail) left = [...left.slice(0, -1), ...replacement];
    else right = [...right.slice(0, -1), ...replacement];
  }
  const total = left.length + right.length;
  if (halves.length === 1 && total !== 8) return null;
  if (halves.length === 2 && total >= 8) return null;
  const zeros = halves.length === 2 ? 8 - total : 0;
  const groups = [...left, ...Array.from({ length: zeros }, () => '0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

function embeddedIPv4(groups) {
  return groups[6] * 0x10000 + groups[7];
}

function isPrivateIPv6(host) {
  const groups = expandIPv6(host);
  if (!groups) return false;
  const tail = embeddedIPv4(groups);
  const mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (mapped) return isPrivateIPv4(tail);

  // IPv4-compatible (::/96) addresses are deprecated, but must not provide a
  // way to spell a private IPv4 destination as an IPv6 literal.
  const compatible = groups.slice(0, 6).every((group) => group === 0);
  if (compatible) return isPrivateIPv4(tail);

  // 6to4 embeds the IPv4 destination in groups 1-2.
  if (groups[0] === 0x2002) {
    const sixToFour = groups[1] * 0x10000 + groups[2];
    if (isPrivateIPv4(sixToFour)) return true;
  }

  // Teredo embeds the obfuscated IPv4 destination in the final 32 bits.
  if (groups[0] === 0x2001 && groups[1] === 0) {
    const teredo = (~tail) >>> 0;
    if (isPrivateIPv4(teredo)) return true;
  }

  // loopback, unspecified, unique-local, link-local, site-local/ULA,
  // multicast, documentation/benchmark/ORCHID ranges, discard-only space,
  // and the well-known IPv4 translation prefix are not public destinations.
  // Embedded IPv4 forms were handled above.
  const documentation = groups[0] === 0x2001 && groups[1] === 0x0db8; // 2001:db8::/32
  const orchid = groups[0] === 0x2001 && ((groups[1] & 0xfff0) === 0x0010 || (groups[1] & 0xfff0) === 0x0020); // 2001:10::/28, 2001:20::/28
  const benchmark = groups[0] === 0x2001 && groups[1] === 0x0002 && groups[2] === 0;
  const discardOnly = groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0;
  const nat64 = groups[0] === 0x0064 && groups[1] === 0xff9b && groups.slice(2, 6).every((group) => group === 0) && isPrivateIPv4(tail);
  return (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) ||
    groups.every((group) => group === 0) || (groups[0] & 0xfe00) === 0xfc00 ||
    (groups[0] & 0xffc0) === 0xfe80 || (groups[0] & 0xffc0) === 0xfec0 ||
    (groups[0] & 0xff00) === 0xff00 || documentation || orchid || benchmark ||
    discardOnly || nat64;
}

export function assertSafeUrl(input, { allowCredentials = false } = {}) {
  let url;
  try { url = input instanceof URL ? new URL(input.href) : new URL(String(input)); }
  catch { throw blocked(input, 'invalid URL'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw blocked(url.href, 'only http(s) is allowed');
  if (!allowCredentials && (url.username || url.password)) throw blocked(url.href, 'credentials are not allowed');
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (BLOCKED_HOSTS.has(host) || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw blocked(url.href, 'local hostname is not allowed');
  }
  if (isPrivateIPv4(ipv4Number(host)) || (host.includes(':') && isPrivateIPv6(host))) {
    throw blocked(url.href, 'private or special IP address is not allowed');
  }
  return url;
}

function blocked(url, reason) {
  const error = new Error(`Blocked URL (${reason}): ${url}`);
  error.code = 'BLOCKED_URL';
  error.reason = reason;
  return error;
}

/**
 * Resolve and validate every DNS answer before a caller opens a connection.
 *
 * This is deliberately a preflight, not transport pinning: the global fetch
 * client may resolve the hostname again. Callers that cannot supply a pinned
 * dispatcher must treat this as a conservative SSRF gate with a residual
 * DNS-rebinding/TOCTOU risk, not as proof that the eventual peer is safe.
 */
export async function resolveSafeUrl(input, { lookup = dns.lookup } = {}) {
  const url = assertSafeUrl(input);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipv4Number(host) !== null || host.includes(':')) return { url, addresses: [host] };
  let addresses;
  try { addresses = await lookup(host, { all: true, verbatim: true }); }
  catch (error) {
    const wrapped = new Error(`DNS resolution failed for ${host}: ${error.message}`);
    wrapped.code = 'DNS_RESOLUTION_FAILED'; wrapped.cause = error; throw wrapped;
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    const error = new Error(`DNS resolution returned no addresses for ${host}`);
    error.code = 'DNS_RESOLUTION_FAILED'; throw error;
  }
  const normalized = [];
  for (const entry of addresses) {
    const address = typeof entry === 'string' ? entry : entry?.address;
    const family = typeof entry === 'object' && entry !== null ? entry.family : undefined;
    const cleanAddress = typeof address === 'string' ? address.trim().replace(/^\[|\]$/g, '') : '';
    const isV4 = /^\d+\.\d+\.\d+\.\d+$/.test(cleanAddress) && ipv4Number(cleanAddress) !== null;
    const isV6 = cleanAddress.includes(':') && Boolean(expandIPv6(cleanAddress));
    if ((!isV4 && !isV6) || (family !== undefined && family !== 4 && family !== 6) || (family === 4 && !isV4) || (family === 6 && !isV6)) {
      const error = new Error(`DNS resolution returned an invalid address for ${host}`);
      error.code = 'DNS_RESOLUTION_FAILED'; throw error;
    }
    const checked = new URL(url.href);
    checked.hostname = isV6 ? `[${cleanAddress}]` : cleanAddress;
    // Every answer must pass the same literal-address gate. A single private
    // or special answer rejects the hostname; never pick a public answer.
    assertSafeUrl(checked);
    normalized.push(cleanAddress);
  }
  return { url, addresses: normalized };
}

export async function assertSafeUrlResolved(input, options = {}) {
  const { url } = await resolveSafeUrl(input, options);
  return url;
}

export function canonicalizeUrl(input) {
  const url = assertSafeUrl(input);
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) url.port = '';
  const tracking = /^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|source)$/i;
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !tracking.test(key))
    .sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  for (const [key, value] of params) url.searchParams.append(key, value);
  return url.toString();
}

export function canonicalKey(input) {
  return sha256(canonicalizeUrl(input));
}

export function checkRedirectChain(urls, { maxRedirects = 3 } = {}) {
  if (!Array.isArray(urls) || urls.length === 0) throw new Error('redirect chain cannot be empty');
  if (urls.length - 1 > maxRedirects) {
    const error = new Error(`Too many redirects: ${urls.length - 1} > ${maxRedirects}`); error.code = 'BLOCKED_URL'; throw error;
  }
  return urls.map(assertSafeUrl);
}


===== FILE: src/snapshot.js =====

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, readJson, isoNow, randomId, sha256 } from './util.js';
import { approvedCandidateIds, candidateHash, hasPendingChecks, latestReviews, resolvedChecks } from './reviews.js';

export class NoPublishedSnapshotError extends Error { constructor() { super('NO_PUBLISHED_SNAPSHOT'); this.code = 'NO_PUBLISHED_SNAPSHOT'; } }

const MAX_PUBLISH_ITEMS = 5;
const PUBLICATION_LOCK_WAIT_MS = 10_000;
const PUBLICATION_LOCK_STALE_MS = 5_000;
const PUBLICATION_LOCK_ORPHAN_GRACE_MS = 30_000;

function publicationsDir(root) { return path.join(root, 'data', 'publications'); }
function publicationLedgerFile(root) { return path.join(publicationsDir(root), 'daily-ledger.json'); }
function publicationLockDir(root) { return path.join(publicationsDir(root), 'daily-ledger.lock'); }
function publicationLockOwnerFile(root) { return path.join(publicationLockDir(root), 'owner.json'); }
function candidateId(candidate) { return candidate.candidate_id || candidate.signal_id; }
function utcDay(value = new Date()) { return new Date(value).toISOString().slice(0, 10); }

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

async function readPublicationOwner(root) {
  try { return JSON.parse(await fs.readFile(publicationLockOwnerFile(root), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' || error instanceof SyntaxError || error.name === 'SyntaxError') return null; throw error; }
}

async function reclaimPublicationLock(root) {
  const lock = publicationLockDir(root);
  let stat;
  try { stat = await fs.stat(lock); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  const owner = await readPublicationOwner(root);
  const heartbeat = Date.parse(owner?.heartbeat_at || '');
  const lastActivity = Number.isFinite(heartbeat) ? Math.max(stat.mtimeMs, heartbeat) : stat.mtimeMs;
  if (Date.now() - lastActivity <= PUBLICATION_LOCK_STALE_MS || processAlive(owner?.pid)) return false;
  if (!owner && Date.now() - stat.mtimeMs <= PUBLICATION_LOCK_ORPHAN_GRACE_MS) return false;
  const quarantine = `${lock}.reclaim-${randomId('publication-lock')}`;
  try { await fs.rename(lock, quarantine); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  await fs.rm(quarantine, { recursive: true, force: true });
  return true;
}

async function withPublicationLock(root, operation) {
  await ensureDir(publicationsDir(root));
  const lock = publicationLockDir(root);
  const started = Date.now();
  while (true) {
    try { await fs.mkdir(lock); } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await reclaimPublicationLock(root);
      if (Date.now() - started > PUBLICATION_LOCK_WAIT_MS) { const timeout = new Error('publication ledger lock timeout'); timeout.code = 'PUBLICATION_LOCK_TIMEOUT'; throw timeout; }
      await new Promise((resolve) => setTimeout(resolve, 10));
      continue;
    }
    const owner = { token: randomId('publication-lock'), pid: process.pid, started_at: isoNow(), heartbeat_at: isoNow() };
    let published = false;
    let heartbeatTimer;
    try {
      await atomicWriteJson(publicationLockOwnerFile(root), owner);
      published = true;
      heartbeatTimer = setInterval(() => { owner.heartbeat_at = isoNow(); atomicWriteJson(publicationLockOwnerFile(root), owner).catch(() => {}); }, 1_000);
      heartbeatTimer.unref?.();
      return await operation();
    } finally {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (published) {
        const current = await readPublicationOwner(root);
        if (current?.token === owner.token) await fs.rm(lock, { recursive: true, force: true });
      } else await fs.rm(lock, { recursive: true, force: true });
    }
  }
}

function completeReviewBinding(binding, runManifest) {
  return Boolean(binding && typeof binding === 'object' &&
    binding.run_id === runManifest.run_id &&
    binding.config_hash === runManifest.config_hash &&
    binding.prompt_version === runManifest.prompt_version &&
    binding.prompt_template_version === runManifest.prompt_template_version &&
    binding.require_entry_hash === true && binding.require_candidate_hash === true);
}

async function readPublicationLedger(root) {
  return readJson(publicationLedgerFile(root), { schema_version: 'p2.publication-ledger.v1', cap: MAX_PUBLISH_ITEMS, days: {} });
}

function ledgerDay(ledger, day) {
  ledger.days ||= {};
  ledger.days[day] ||= { item_count: 0, runs: {} };
  ledger.days[day].runs ||= {};
  return ledger.days[day];
}

async function writeImmutableJson(file, value) {
  try {
    await atomicWriteJson(file, value, { overwrite: false });
  } catch (error) {
    if (error.code !== 'IMMUTABLE_EXISTS') throw error;
    const existing = await readJson(file, null);
    if (!existing || existing.content_hash !== value.content_hash || existing.run_id !== value.run_id) throw error;
  }
}

async function writeImmutableText(file, text) {
  try { await atomicWrite(file, text, { overwrite: false }); }
  catch (error) {
    if (error.code !== 'IMMUTABLE_EXISTS') throw error;
    const existing = await fs.readFile(file, 'utf8');
    if (existing !== text) {
      const mismatch = new Error(`immutable publication content mismatch: ${file}`);
      mismatch.code = 'IMMUTABLE_CONTENT_MISMATCH';
      throw mismatch;
    }
  }
}
function hasScore(candidate) { return Number.isInteger(candidate.score) && candidate.score >= 0 && candidate.score <= 100 && !candidate.score_failed; }
function hasExplicitUnscoredReason(candidate) { return candidate.unscored === true && typeof candidate.unscored_reason === 'string' && candidate.unscored_reason.trim().length > 0 && !candidate.score_failed; }
function publishRank(item) { return Number.isInteger(item.score) ? item.score : -1; }

function assertPublishOptions(options) {
  const allowed = new Set(['runManifest', 'candidates', 'events']);
  const unknown = Object.keys(options).filter((key) => !allowed.has(key));
  if (unknown.length) {
    const error = new TypeError(`Unknown publish option: ${unknown[0]}`);
    error.code = 'UNKNOWN_PUBLISH_OPTION';
    throw error;
  }
}

export async function publishSnapshot(root, options = {}) {
  assertPublishOptions(options);
  const { runManifest, candidates = [], events = [] } = options;
  if (!runManifest?.run_id) throw new TypeError('publishSnapshot requires runManifest.run_id');
  if (!completeReviewBinding(runManifest.review_binding, runManifest)) {
    const error = new Error('publishSnapshot requires a complete review binding');
    error.code = 'REVIEW_BINDING_REQUIRED';
    throw error;
  }
  const strict = true;
  const reviewOptions = {
    runId: runManifest.run_id,
    configHash: runManifest.config_hash,
    promptVersion: runManifest.prompt_version,
    promptTemplateVersion: runManifest.prompt_template_version,
    strict,
    candidates
  };
  const approved = await approvedCandidateIds(root, reviewOptions);
  const reviewed = candidates.filter((candidate) => {
    if (['failed', 'partial'].includes(candidate.fetch_status)) return false;
    if (candidate.score_failed || hasPendingChecks(candidate)) return false;
    if (!approved.has(candidateId(candidate))) return false;
    // Strict runs may publish an explicitly marked pure list when scoring is
    // unavailable, but never silently turn a missing score into an item.
    if (!hasScore(candidate) && !hasExplicitUnscoredReason(candidate) && strict) return false;
    return true;
  });
  if (!reviewed.length) throw new NoPublishedSnapshotError();
  await ensureDir(publicationsDir(root));
  const reviews = await latestReviews(root, reviewOptions);
  const byId = new Map(reviewed.map((candidate) => [candidateId(candidate), candidate]));
  const eventCandidateIds = new Set(events.flatMap((event) => (event.members || []).map(candidateId)));
  // An event is publishable only when every member was reviewed in this run.
  // Incomplete events are not flattened into individual items; truly independent
  // candidates (not present in any event) are handled separately below.
  const publishedEvents = [];
  const eventItems = [];
  for (const event of events) {
    const members = (event.members || []).map((member) => byId.get(candidateId(member))).filter(Boolean);
    if (!members.length || members.length !== (event.members || []).length) continue;
    const memberReviews = members.map((member) => reviews.get(candidateId(member))).filter(Boolean);
    if (memberReviews.length !== members.length) continue;
    const publishedEvent = { ...event, members };
    publishedEvents.push(publishedEvent);
    const representative = members[0];
    const review = reviews.get(candidateId(representative)) || null;
    const scoredMembers = members.filter(hasScore);
    const scoreSource = scoredMembers.slice().sort((a, b) => (b.score - a.score) || candidateId(a).localeCompare(candidateId(b)))[0] || null;
    const aggregateScore = scoreSource ? scoreSource.score : null;
    eventItems.push({
      ...representative,
      event_id: event.event_id,
      independence_group: event.independence_group,
      fact_confidence: { ...(representative.fact_confidence || {}), independence_group: event.independence_group },
      source_refs: members.map((member) => member.source_ref || member.final_url || member.source_url),
      source_types: [...new Set(members.map((member) => member.source_type))],
      source_ratings: [...new Set(members.map((member) => member.source_rating).filter(Boolean))],
      evidence_status: memberReviews.every((entry) => entry.evidence_status === 'reviewed') ? 'reviewed' : (memberReviews[0]?.evidence_status || 'human_reviewed'),
      method_tags: review?.method_tags || representative.method_tags || [],
      perspective_note: review?.perspective_note || representative.perspective_note || '',
      alternative_explanations: review?.alternative_explanations || representative.alternative_explanations || [],
      reviewed_by: review?.reviewed_by || representative.reviewed_by || null,
      reviewed_at: review?.reviewed_at || representative.reviewed_at || null,
      entry_hash: representative.entry_hash || candidateHash(representative),
      candidate_hash: candidateHash(representative),
      score: aggregateScore,
      raw_score: aggregateScore,
      is_s_tier: Boolean(aggregateScore !== null && aggregateScore >= 90),
      score_source_candidate_id: scoreSource ? candidateId(scoreSource) : null,
      per_member_scores: members.map((member) => ({ candidate_id: candidateId(member), score: hasScore(member) ? member.score : null, unscored: !hasScore(member) })),
      unscored: aggregateScore === null,
      unscored_reason: aggregateScore === null ? (members.find((member) => member.unscored_reason)?.unscored_reason || 'UNSCORED_MEMBER') : null,
      review,
      member_reviews: memberReviews,
      checks: members.flatMap((member) => resolvedChecks(member, reviews.get(candidateId(member))))
    });
  }
  const individualItems = reviewed.filter((candidate) => !eventCandidateIds.has(candidateId(candidate))).map((candidate) => {
    const review = reviews.get(candidateId(candidate)) || null;
    return {
      ...candidate,
      entry_hash: candidate.entry_hash || candidateHash(candidate),
      candidate_hash: candidateHash(candidate),
      evidence_status: review ? (review.evidence_status || 'reviewed') : 'review_incomplete',
      method_tags: review?.method_tags || candidate.method_tags || [],
      perspective_note: review?.perspective_note || candidate.perspective_note || '',
      alternative_explanations: review?.alternative_explanations || candidate.alternative_explanations || [],
      reviewed_by: review?.reviewed_by || candidate.reviewed_by || null,
      reviewed_at: review?.reviewed_at || candidate.reviewed_at || null,
      unscored: !hasScore(candidate),
      unscored_reason: !hasScore(candidate) ? (candidate.unscored_reason || 'UNSCORED_MEMBER') : null,
      review,
      checks: resolvedChecks(candidate, review)
    };
  });
  const items = [...eventItems, ...individualItems];
  if (!items.length) throw new NoPublishedSnapshotError();

  return withPublicationLock(root, async () => {
    // Rank scored material first, then explicit pure-list items. The cap is a
    // hard invariant both per snapshot and across all runs on the UTC day.
    items.sort((a, b) => (publishRank(b) - publishRank(a)) || candidateId(a).localeCompare(candidateId(b)));
    const day = utcDay();
    const ledger = await readPublicationLedger(root);
    const dayLedger = ledgerDay(ledger, day);
    const existingRun = dayLedger.runs[runManifest.run_id];
    const otherRunCount = Object.entries(dayLedger.runs)
      .filter(([runId]) => runId !== runManifest.run_id)
      .reduce((total, [, run]) => total + (Number.isInteger(run.item_count) ? run.item_count : 0), 0);
    const remaining = Math.max(0, MAX_PUBLISH_ITEMS - otherRunCount);
    const allowed = existingRun ? Math.min(items.length, existingRun.item_count || 0) : Math.min(items.length, remaining);
    if (allowed <= 0) {
      const error = new NoPublishedSnapshotError();
      error.code = 'DAILY_PUBLISH_CAP';
      throw error;
    }
    const publishedItems = items.slice(0, allowed);
    const truncatedIds = items.slice(allowed).map((item) => item.event_id || candidateId(item));
    const publishedEventIds = new Set(publishedItems.map((item) => item.event_id).filter(Boolean));
    const publicationEvents = publishedEvents.filter((event) => !event.event_id || publishedEventIds.has(event.event_id));
    if (runManifest.counts && typeof runManifest.counts === 'object') {
      runManifest.counts.publish_candidates = items.length;
      runManifest.counts.publish_items = publishedItems.length;
      runManifest.counts.publish_truncated = truncatedIds.length;
      runManifest.counts.publish_truncated_ids = truncatedIds;
      runManifest.counts.publish_daily_cap_remaining = Math.max(0, remaining - publishedItems.length);
    }
    const snapshot = {
      schema_version: 'p2.publication.v1', run_id: runManifest.run_id, config_hash: runManifest.config_hash,
      config_version: runManifest.config_version, methodology_version: runManifest.methodology_version,
      prompt_version: runManifest.prompt_version, prompt_template_version: runManifest.prompt_template_version,
      profile_id: runManifest.profile_id, rules_applied: runManifest.rules_version,
      published_at: isoNow(), publication_state: 'current', review_mode: runManifest.mode,
      max_publish_items: MAX_PUBLISH_ITEMS, daily_publish_cap: MAX_PUBLISH_ITEMS,
      publish_truncated: truncatedIds.length, publish_truncated_ids: truncatedIds,
      items: publishedItems, events: publicationEvents,
      evidence_status: publishedItems.every((item) => ['reviewed', 'human_reviewed'].includes(item.evidence_status)) ? (publishedItems.every((item) => item.evidence_status === 'reviewed') ? 'reviewed' : 'human_reviewed') : 'review_incomplete',
      content_hash: sha256(JSON.stringify({ items: publishedItems, events: publicationEvents }))
    };
    const jsonFile = path.join(publicationsDir(root), `${runManifest.run_id}.json`);
    const mdFile = path.join(publicationsDir(root), `${runManifest.run_id}.md`);
    await writeImmutableJson(jsonFile, snapshot);
    await writeImmutableText(mdFile, renderSnapshot(snapshot));
    const runEntry = { item_count: publishedItems.length, item_ids: publishedItems.map((item) => item.event_id || candidateId(item)), published_at: snapshot.published_at };
    dayLedger.runs[runManifest.run_id] = runEntry;
    dayLedger.item_count = Object.values(dayLedger.runs).reduce((total, run) => total + (Number.isInteger(run.item_count) ? run.item_count : 0), 0);
    ledger.updated_at = isoNow();
    await atomicWriteJson(publicationLedgerFile(root), ledger);
    const pointerFile = path.join(publicationsDir(root), 'current.json');
    const oldPointer = await readJson(pointerFile, { current_run_id: null, stale_run_ids: [] });
    const pointer = { schema_version: 'p2.publication-pointer.v1', current_run_id: runManifest.run_id, current_file: jsonFile, stale_run_ids: oldPointer.current_run_id ? [oldPointer.current_run_id, ...(oldPointer.stale_run_ids || [])].filter((id, index, values) => id && values.indexOf(id) === index) : (oldPointer.stale_run_ids || []), updated_at: isoNow() };
    await atomicWriteJson(pointerFile, pointer);
    return { ...snapshot, file: jsonFile, markdown_file: mdFile, pointer_file: pointerFile, daily_ledger_file: publicationLedgerFile(root) };
  });
}

export async function publicationState(root, runId) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer || !runId) return 'unknown';
  if (pointer.current_run_id === runId) return 'current';
  if ((pointer.stale_run_ids || []).includes(runId)) return 'stale';
  return 'unknown';
}

export async function readSnapshot(root, runId) {
  const file = path.join(publicationsDir(root), `${runId}.json`);
  const snapshot = await readJson(file, null);
  if (!snapshot) return null;
  return { ...snapshot, publication_state: await publicationState(root, runId) };
}

export async function readCurrentSnapshot(root) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer?.current_file) return null;
  try { return { ...(await readJson(pointer.current_file)), publication_state: 'current' }; } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export function renderSnapshot(snapshot) {
  const lines = [`# 晴汐情报台随取简报`, '', `- run_id: ${snapshot.run_id}`, `- config_version: ${snapshot.config_version}`, `- methodology_version: ${snapshot.methodology_version}`, `- review_mode: ${snapshot.review_mode || 'unknown'}`, `- evidence_status: ${snapshot.evidence_status}`, `- prompt_template_version: ${snapshot.prompt_template_version || 'unknown'}`, ''];
  for (const [index, item] of snapshot.items.entries()) {
    const confidence = item.fact_confidence || {};
    const verification = item.verification || {};
    lines.push(`## ${index + 1}. ${item.page_title || item.title || '(无标题)'}`);
    lines.push(`- score: ${item.score ?? '未评分'}${item.is_s_tier ? ' · S-tier(raw)' : ''}`);
    if (item.unscored) lines.push(`- unscored_reason: ${item.unscored_reason || 'unknown'}`);
    lines.push(`- fact_confidence: ${confidence.level || 'unknown'} · verification: ${confidence.verification_level || verification.status || 'unverified'}`);
    lines.push(`- checks: ${(item.checks || []).map((check) => check.check_id).join(', ') || 'none'}`);
    lines.push(`- source: ${item.final_url || item.source_url || ''}`);
    lines.push(`- reviewed_by: ${item.review?.reviewed_by || 'unknown'}`);
    lines.push(''); lines.push(item.summary || item.body || ''); lines.push('');
  }
  return `${lines.join('\n').trim()}\n`;
}


===== FILE: src/sources/adapters.js =====

import { fetchPublic, createRequestBudget } from './fetch.js';
import { normalizeSignal } from './normalize.js';

export class SourceAdapter {
  constructor(definition) { this.definition = definition; }
  async collect(_options = {}) { return []; }
}

function contextFrom(options = {}) {
  const fetchOptions = { ...(options.fetchOptions || {}) };
  for (const key of ['max_urls', 'maxUrls', 'concurrency', 'per_url_timeout_ms', 'timeoutMs', 'max_bytes', 'maxBytes', 'max_redirects', 'maxRedirects']) {
    if (options[key] !== undefined && fetchOptions[key] === undefined) fetchOptions[key] = options[key];
  }
  if (options.signal && !fetchOptions.signal) fetchOptions.signal = options.signal;
  const requestBudget = options.requestBudget || fetchOptions.requestBudget || createRequestBudget(fetchOptions);
  fetchOptions.requestBudget = requestBudget;
  return { fetchOptions, requestBudget, signal: fetchOptions.signal };
}

async function fetchReserved(url, context, extra = {}) {
  if (context.signal?.aborted) return fetchPublic(url, { ...context.fetchOptions, ...extra });
  let reserved;
  try { reserved = context.requestBudget.reserve(context.signal); }
  catch (error) {
    if (error.code === 'CANCELLED') return fetchPublic(url, { ...context.fetchOptions, ...extra });
    throw error;
  }
  if (!reserved) return null;
  return fetchPublic(url, { ...context.fetchOptions, ...extra, requestBudget: context.requestBudget, __urlReserved: true });
}

async function collectMany(urls, context, collectOne, fetchExtra = () => ({})) {
  const results = new Array(urls.length);
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const index = cursor++;
      if (index >= urls.length || context.signal?.aborted) return;
      const signal = await fetchReserved(urls[index], context, fetchExtra(urls[index], index));
      if (signal === null) return;
      results[index] = collectOne(signal, index);
    }
  };
  const workers = Math.min(context.requestBudget.concurrency, urls.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return results.filter(Boolean).flat();
}

function sourceFetchOptions(context, adapter, type, publisher = adapter.definition.publisher) {
  return {
    ...context.fetchOptions,
    source_type: type,
    source_id: adapter.definition.id,
    publisher,
    source_rating: adapter.definition.source_rating
  };
}

export class ArxivAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    if (!this.definition.endpoint) return [];
    const url = new URL(this.definition.endpoint);
    const configuredQuery = (this.definition.categories || []).map((category) => `cat:${category}`).join(' OR ');
    url.searchParams.set('search_query', options.query || configuredQuery || 'all:"on-device"');
    url.searchParams.set('start', '0'); url.searchParams.set('max_results', String(Math.min(8, context.fetchOptions.maxResults || 8)));
    const item = await fetchReserved(url.href, context, sourceFetchOptions(context, this, 'paper'));
    if (item === null) return [];
    return item.fetch_status === 'failed' ? [item] : parseAtomLike(item, 'paper');
  }
}

export class BiorxivAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    const end = context.fetchOptions.asOf ? new Date(context.fetchOptions.asOf) : new Date();
    const start = new Date(end.getTime() - 14 * 86400000);
    const fmt = (date) => date.toISOString().slice(0, 10);
    const endpoint = `${this.definition.endpoint.replace(/\/$/, '')}/${fmt(start)}/${fmt(end)}`;
    const signal = await fetchReserved(endpoint, context, sourceFetchOptions(context, this, 'paper'));
    if (signal === null) return [];
    if (signal.fetch_status === 'failed') return [signal];
    return parseBiorxiv(signal);
  }
}

export class GithubAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    const repos = (this.definition.repositories || []).slice(0, 8);
    const base = this.definition.endpoint.replace(/\/$/, '');
    return collectMany(repos.map((repo) => `${base}/repos/${repo}/releases?per_page=3`), context, (signal, index) => {
      const repo = repos[index];
      if (signal.fetch_status === 'failed') return [signal];
      return parseGithub(signal, repo);
    }, (_url) => sourceFetchOptions(context, this, 'code'));
  }
}

export class RssAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    const feeds = (this.definition.feeds || []).slice(0, 8);
    const publisherFor = (index) => {
      let publisher = this.definition.publisher || null;
      try { publisher ||= new URL(feeds[index]).hostname; } catch {}
      return publisher;
    };
    return collectMany(feeds, context, (signal) => {
      if (signal.fetch_status === 'failed') return [signal];
      return parseAtomLike(signal, 'official');
    }, (_url, index) => sourceFetchOptions(context, this, 'official', publisherFor(index)));
  }
}

export class CommunityAdapter extends SourceAdapter {
  async collect() {
    return [normalizeSignal({ source_url: 'about:community-disabled', final_url: 'about:community-disabled', source_id: this.definition.id, source_type: 'community', source_rating: this.definition.source_rating || 'C', fetch_status: 'failed', skip_reason: 'CANCELLED', body: '' })];
  }
}

function entryBase(signal, overrides = {}) {
  const { source_provenance: _sourceProvenance, provenance: _provenance, raw_ref: _rawRef, text_ref: _textRef, text_hash: _textHash, content_hash: _contentHash, signal_id: _signalId, body: _body, text_body: _textBody, raw_body: parentRaw, ...base } = signal;
  return {
    ...base,
    signal_id: undefined,
    raw_ref: null,
    text_ref: null,
    content_hash: undefined,
    text_hash: undefined,
    raw_body: parentRaw || signal.body || '',
    source_provenance: undefined,
    provenance: undefined,
    ...overrides
  };
}

function parseAtomLike(signal, type) {
  const text = String(signal.raw_body || signal.body || '');
  const chunks = [...text.matchAll(/<(entry|item)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((match) => match[2]);
  if (!chunks.length) return [normalizeSignal({ ...entryBase(signal, { source_type: type, body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: 'no Atom/RSS entry or item elements' })];
  return chunks.slice(0, 8).map((chunk, index) => {
    const title = clean(tag(chunk, 'title')) || `untitled-${index}`;
    const atomId = clean(tag(chunk, 'id'));
    const href = /^https?:/i.test(atomId) ? atomId : (extractLink(chunk) || signal.final_url);
    const arxivId = href.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5})(v\d+)?/i);
    const identifier = arxivId ? `arXiv:${arxivId[1]}` : undefined;
    const version = arxivId?.[2] || undefined;
    const summary = clean(tag(chunk, 'summary') || tag(chunk, 'description') || tag(chunk, 'content') || '');
    const publisher = signal.source_provenance?.publisher || signal.metadata?.publisher || null;
    return normalizeSignal(entryBase(signal, {
      source_url: href, final_url: href, source_type: type,
      page_title: title, author: clean(tag(chunk, 'name') || tag(chunk, 'author')),
      published_at: tag(chunk, 'published') || tag(chunk, 'updated') || tag(chunk, 'pubDate'),
      summary: summary.slice(0, 4000), body: summary, text_body: summary,
      publisher, identifier, version,
      metadata: { ...(signal.metadata || {}), publisher, identifier, version, entry_index: index, feed_url: signal.final_url }
    }));
  });
}

function parseBiorxiv(signal) {
  try {
    const payload = JSON.parse(signal.raw_body || signal.body);
    const collection = Array.isArray(payload.collection) ? payload.collection : [];
    if (!collection.length) return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: 'bioRxiv collection is empty' })];
    return collection.slice(0, 8).map((entry, index) => {
      const identifier = entry.doi ? `doi:${String(entry.doi).toLowerCase()}` : null;
      const body = String(entry.abstract || '');
      return normalizeSignal(entryBase(signal, {
        source_url: entry.doi_url || entry.url || signal.final_url, final_url: entry.doi_url || entry.url || signal.final_url,
        source_type: 'paper', publisher: signal.source_provenance?.publisher || 'bioRxiv',
        page_title: entry.title || '', author: entry.authors || '', published_at: entry.date || entry.date_published || null,
        summary: body, body, text_body: body, identifier, version: entry.version || null,
        metadata: { ...(signal.metadata || {}), publisher: signal.source_provenance?.publisher || 'bioRxiv', identifier, version: entry.version || null, entry_index: index, feed_url: signal.final_url }
      }));
    });
  } catch (error) {
    return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: `bioRxiv JSON parse failed: ${error.message}` })];
  }
}

function parseGithub(signal, repo) {
  try {
    const releases = JSON.parse(signal.raw_body || signal.body);
    if (!Array.isArray(releases)) return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: 'GitHub releases response is not an array' })];
    return releases.slice(0, 8).map((release, index) => {
      const body = String(release.body || '');
      const tag = release.tag_name || null;
      const commitRef = release.target_commitish || null;
      const commit = /^[0-9a-f]{40}$/i.test(commitRef || '') ? commitRef : null;
      return normalizeSignal(entryBase(signal, {
        source_url: release.html_url || signal.final_url, final_url: release.html_url || signal.final_url,
        source_type: 'code', publisher: signal.source_provenance?.publisher || 'GitHub',
        page_title: `${repo} ${release.name || tag || ''}`.trim(), published_at: release.published_at || release.created_at,
        summary: body, body, text_body: body, identifier: repo, version: tag,
        metadata: { ...(signal.metadata || {}), publisher: signal.source_provenance?.publisher || 'GitHub', repo, tag, commit, commit_ref: commitRef, entry_index: index, feed_url: signal.final_url }
      }));
    });
  } catch (error) {
    return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: `GitHub JSON parse failed: ${error.message}` })];
  }
}

function tag(text, name) { return text.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'))?.[1] || ''; }
function extractLink(text) {
  const match = text.match(/<link\b[^>]*?(?:href=["']([^"']+)["'][^>]*)?(?:>([\s\S]*?)<\/link>)?/i);
  return match ? (match[1] || clean(match[2] || '')) : '';
}
function clean(text) { return String(text || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim(); }

export function adaptersForSources(sources) {
  return sources.map((definition) => {
    if (definition.type === 'paper' && definition.id === 'biorxiv') return new BiorxivAdapter(definition);
    if (definition.type === 'paper') return new ArxivAdapter(definition);
    if (definition.type === 'code') return new GithubAdapter(definition);
    if (definition.type === 'official') return new RssAdapter(definition);
    return new CommunityAdapter(definition);
  });
}

export { parseAtomLike, parseBiorxiv, parseGithub };


===== FILE: src/sources/arxiv.js =====

export { ArxivAdapter } from './adapters.js';


===== FILE: src/sources/biorxiv.js =====

export { BiorxivAdapter } from './adapters.js';


===== FILE: src/sources/community.js =====

export { CommunityAdapter } from './adapters.js';


===== FILE: src/sources/fetch.js =====

import { TextDecoder } from 'node:util';
import { assertSafeUrl, assertSafeUrlResolved } from '../security/url.js';
import { normalizeSignal } from './normalize.js';
import { sha256, isoNow } from '../util.js';

const FAILURE_CODES = new Set(['FETCH_TIMEOUT', 'HTTP_ERROR', 'AUTH_REQUIRED', 'RATE_LIMITED', 'DECODE_FAILED', 'EXTRACT_EMPTY', 'CONTENT_TRUNCATED', 'BLOCKED_URL', 'CANCELLED']);
const TRANSPORT_ERROR_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET']);

function cancellationError(signal) {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  const error = new Error(reason == null ? 'fetch cancelled' : String(reason));
  error.name = 'AbortError';
  error.code = 'CANCELLED';
  return error;
}

function maxUrlsError() {
  const error = new Error('maximum URL request limit exceeded');
  error.code = 'MAX_URLS_EXCEEDED';
  return error;
}

/**
 * Shared per-batch request accounting. `reserve()` counts a network URL
 * attempt (including redirects); `acquire()` enforces the active request cap.
 * Adapters may reserve the first URL before calling fetchPublic so a worker
 * pool can avoid starting work after max_urls has been reached.
 */
export function createRequestBudget(options = {}) {
  const rawMax = options.max_urls ?? options.maxUrls;
  const rawConcurrency = options.concurrency;
  const maxUrls = rawMax == null ? Number.POSITIVE_INFINITY : Number(rawMax);
  const concurrency = rawConcurrency == null ? 1 : Number(rawConcurrency);
  if (maxUrls !== Number.POSITIVE_INFINITY && (!Number.isInteger(maxUrls) || maxUrls < 0)) throw Object.assign(new Error('max_urls must be a non-negative integer'), { code: 'CONFIG_MAX_URLS' });
  if (!Number.isInteger(concurrency) || concurrency < 1) throw Object.assign(new Error('concurrency must be a positive integer'), { code: 'CONFIG_CONCURRENCY' });
  const waiters = [];
  const budget = {
    maxUrls, concurrency, used: 0, active: 0,
    get remaining() { return Math.max(0, maxUrls - budget.used); },
    reserve(signal) {
      if (signal?.aborted) throw cancellationError(signal);
      if (budget.used >= maxUrls) return false;
      budget.used += 1;
      return true;
    },
    acquire(signal) {
      if (signal?.aborted) return Promise.reject(cancellationError(signal));
      return new Promise((resolve, reject) => {
        let settled = false;
        let released = false;
        const waiter = { grant: null };
        const cleanup = () => signal?.removeEventListener('abort', onAbort);
        const release = () => {
          if (released) return;
          released = true;
          if (budget.active > 0) budget.active -= 1;
          drain();
        };
        const grant = () => {
          if (settled) return;
          if (signal?.aborted) { settled = true; cleanup(); reject(cancellationError(signal)); return; }
          settled = true; cleanup(); budget.active += 1; resolve(release);
        };
        const onAbort = () => {
          if (settled) return;
          settled = true;
          const index = waiters.indexOf(waiter);
          if (index >= 0) waiters.splice(index, 1);
          cleanup(); reject(cancellationError(signal));
        };
        waiter.grant = grant;
        signal?.addEventListener('abort', onAbort, { once: true });
        if (budget.active < concurrency) grant();
        else waiters.push(waiter);
      });
    }
  };
  function drain() {
    while (budget.active < concurrency && waiters.length) waiters.shift().grant();
  }
  return budget;
}

function charsetFrom(headers, bytes) {
  const header = headers.get('content-type')?.match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1];
  if (header) return { charset: header.toLowerCase() === 'gb2312' ? 'gbk' : header.toLowerCase(), source: 'header' };
  const meta = new TextDecoder('latin1').decode(bytes.slice(0, 2048)).match(/charset\s*=\s*["']?([^;"'\s/>]+)/i)?.[1];
  if (meta) return { charset: meta.toLowerCase() === 'gb2312' ? 'gbk' : meta.toLowerCase(), source: 'meta' };
  return { charset: 'utf-8', source: 'default' };
}

function decode(bytes, charset) {
  try { return new TextDecoder(charset === 'gbk' ? 'gb18030' : charset, { fatal: false }).decode(bytes); }
  catch (error) { const wrapped = new Error(`decode failed: ${error.message}`); wrapped.code = 'DECODE_FAILED'; throw wrapped; }
}

function cleanHtml(text) {
  return String(text)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

function safeHeaders(headers) {
  const result = {};
  for (const name of ['content-type', 'content-length', 'location', 'etag', 'last-modified']) {
    const value = headers.get(name);
    if (value !== null) result[name] = value;
  }
  return result;
}

function failure(input, code, error, extra = {}) {
  if (!FAILURE_CODES.has(code)) throw error || new Error(`Unknown fetch failure ${code}`);
  const message = error?.message || String(error || code);
  return normalizeSignal({
    source_url: input,
    final_url: extra.final_url || input,
    ...extra,
    fetched_at: extra.fetched_at || isoNow(),
    fetch_status: 'failed',
    skip_reason: code,
    fetch_error: message,
    body: '', raw_body: '', text_body: '',
    content_hash: null, extractor_version: 'p2-fetch-v2'
  });
}

async function readLimitedBody(response, maxBytes, signal) {
  if (!response.body) return { buffer: Buffer.alloc(0), truncated: false };
  const chunks = []; let total = 0; let truncated = false;
  const cancelBody = () => { try { return response.body.cancel(signal?.reason); } catch {} };
  if (signal?.aborted) throw cancellationError(signal);
  signal?.addEventListener('abort', cancelBody, { once: true });
  try {
    for await (const chunk of response.body) {
      if (signal?.aborted) throw cancellationError(signal);
      const part = Buffer.from(chunk);
      const remaining = maxBytes - total;
      if (remaining <= 0) { truncated = true; break; }
      if (part.length > remaining) { chunks.push(part.subarray(0, remaining)); total += remaining; truncated = true; break; }
      chunks.push(part); total += part.length;
    }
  } finally {
    signal?.removeEventListener('abort', cancelBody);
  }
  if (truncated) { try { await response.body.cancel(); } catch {} }
  return { buffer: Buffer.concat(chunks, total), truncated };
}

export async function fetchPublic(input, options = {}) {
  const initial = typeof input === 'string' ? input : input.url;
  const sourceType = typeof input === 'string' ? (options.source_type || 'unknown') : (input.source_type || 'unknown');
  const sourceExtra = {
    source_type: sourceType,
    source_id: options.source_id || null,
    publisher: options.publisher || null,
    source_rating: options.source_rating || null
  };
  const externalSignal = options.signal;
  if (externalSignal?.aborted) return failure(initial, 'CANCELLED', cancellationError(externalSignal), sourceExtra);
  const maxBytes = options.maxBytes ?? options.max_bytes ?? 2_000_000;
  const timeoutMs = options.timeoutMs ?? options.per_url_timeout_ms ?? 20_000;
  const maxRedirects = options.maxRedirects ?? options.max_redirects ?? 3;
  const resolveDns = options.resolveDns !== false;
  const requestBudget = options.requestBudget || createRequestBudget(options);
  let current;
  try { current = assertSafeUrl(initial); }
  catch (error) { if (error.code === 'BLOCKED_URL') throw error; throw error; }
  const redirectChain = [current.href];
  const deadline = Date.now() + timeoutMs;
  let hops = 0;
  let firstReserved = options.__urlReserved === true;
  while (true) {
    if (externalSignal?.aborted) return failure(initial, 'CANCELLED', cancellationError(externalSignal), { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
    const remaining = deadline - Date.now();
    if (remaining <= 0) return failure(initial, 'FETCH_TIMEOUT', new Error('request deadline exceeded'), { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
    if (!firstReserved) {
      if (!requestBudget.reserve(externalSignal)) throw maxUrlsError();
    }
    firstReserved = false;
    if (resolveDns) {
      try { await assertSafeUrlResolved(current); }
      catch (error) {
        if (error.code === 'BLOCKED_URL') throw error;
        if (error.code === 'DNS_RESOLUTION_FAILED') return failure(initial, 'HTTP_ERROR', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
        throw error;
      }
    }
    const controller = new AbortController();
    let abortSource = 'timeout';
    let onExternalAbort;
    if (externalSignal) {
      onExternalAbort = () => { abortSource = 'external'; controller.abort(externalSignal.reason || cancellationError(externalSignal)); };
      if (externalSignal.aborted) onExternalAbort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => { abortSource = 'timeout'; controller.abort(new DOMException('request timed out', 'TimeoutError')); }, remaining);
    let release;
    try {
      release = await requestBudget.acquire(controller.signal);
      const response = await fetch(current, {
        redirect: 'manual', signal: controller.signal,
        headers: { accept: 'text/html,application/atom+xml,application/rss+xml,application/json;q=0.9,*/*;q=0.1', 'user-agent': 'qingxi-intel-p2/0.1' }
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        try { await response.body?.cancel(); } catch {}
        if (!location || ++hops > maxRedirects) throw Object.assign(new Error('Blocked URL (redirect limit exceeded): ' + current.href), { code: 'BLOCKED_URL', reason: 'redirect limit exceeded' });
        current = assertSafeUrl(new URL(location, current));
        redirectChain.push(current.href);
        continue;
      }
      if (response.status === 401 || response.status === 403) { try { await response.body?.cancel(); } catch {} return failure(initial, 'AUTH_REQUIRED', new Error(`HTTP ${response.status}`), { ...sourceExtra, final_url: current.href, http_status: response.status, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain }); }
      if (response.status === 429) { try { await response.body?.cancel(); } catch {} return failure(initial, 'RATE_LIMITED', new Error('HTTP 429'), { ...sourceExtra, final_url: current.href, http_status: response.status, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain }); }
      if (!response.ok) { try { await response.body?.cancel(); } catch {} return failure(initial, 'HTTP_ERROR', new Error(`HTTP ${response.status}`), { ...sourceExtra, final_url: current.href, http_status: response.status, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain }); }
      const { buffer, truncated } = await readLimitedBody(response, maxBytes, controller.signal);
      const { charset, source } = charsetFrom(response.headers, buffer);
      const rawBody = decode(buffer, charset);
      if (!rawBody.trim()) return failure(initial, 'EXTRACT_EMPTY', new Error('empty response'), { ...sourceExtra, final_url: current.href, http_status: response.status, content_type: response.headers.get('content-type') || 'application/octet-stream', charset_used: charset, charset_source: source, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain });
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const htmlLike = /text\/html|application\/xhtml/i.test(contentType) || /<html\b|<body\b/i.test(rawBody);
      const textBody = htmlLike ? cleanHtml(rawBody) : rawBody;
      const title = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || rawBody.match(/<title[^>]*>([^\n]{1,200})/i)?.[1] || '';
      const completedAt = isoNow();
      return normalizeSignal({
        source_url: initial, final_url: current.href, ...sourceExtra,
        fetched_at: completedAt, http_status: response.status, content_type: contentType,
        charset_used: charset, charset_source: source, page_title: cleanHtml(title),
        raw_body: rawBody, body: rawBody, text_body: textBody,
        summary: textBody.slice(0, 4000), truncated,
        original_chars: rawBody.length, fetch_status: truncated ? 'partial' : 'ok',
        skip_reason: truncated ? 'CONTENT_TRUNCATED' : null,
        content_hash: sha256(rawBody), extractor_version: 'p2-fetch-v2',
        redirect_chain: redirectChain, response_headers: safeHeaders(response.headers),
        metadata: { response_url: current.href, source_id: sourceExtra.source_id, publisher: sourceExtra.publisher }
      });
    } catch (error) {
      if (externalSignal?.aborted || abortSource === 'external') return failure(initial, 'CANCELLED', cancellationError(externalSignal), { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      if (controller.signal.aborted || error.name === 'AbortError' || error.name === 'TimeoutError') return failure(initial, 'FETCH_TIMEOUT', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      if (error.code === 'DECODE_FAILED') return failure(initial, 'DECODE_FAILED', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      const transportCode = error.code || error.cause?.code;
      if (TRANSPORT_ERROR_CODES.has(transportCode)) return failure(initial, 'HTTP_ERROR', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      throw error;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
      release?.();
    }
  }
}

export { FAILURE_CODES };


===== FILE: src/sources/github.js =====

export { GithubAdapter } from './adapters.js';


===== FILE: src/sources/normalize.js =====

import { sha256, normalizeWhitespace, truncate, isoNow } from '../util.js';
import { canonicalizeUrl } from '../security/url.js';

export const SIGNAL_FIELDS = [
  'source_url', 'final_url', 'source_type', 'fetched_at', 'http_status', 'content_type', 'charset_used',
  'charset_source', 'page_title', 'author', 'published_at', 'extractor_version', 'content_hash', 'raw_ref',
  'text_ref', 'truncated', 'original_chars', 'fetch_status', 'skip_reason'
];

/**
 * Normalize one SignalItem while keeping the fetched response and the extracted
 * item text distinct. `content_hash` always refers to raw_body when supplied;
 * `text_hash` refers to the extracted/derived body.
 */
export function normalizeSignal(input = {}) {
  const rawBody = String(input.raw_body ?? input.body ?? input.text ?? '');
  const extractedBody = String(input.text_body ?? input.body ?? input.text ?? '');
  const sourceUrl = input.source_url || input.url;
  if (!sourceUrl) throw new Error('SignalItem requires source_url');
  let finalUrl = input.final_url || sourceUrl;
  try { finalUrl = canonicalizeUrl(finalUrl); } catch { finalUrl = String(finalUrl); }
  const originalChars = input.original_chars ?? rawBody.length;
  const maxChars = input.max_chars ?? 120_000;
  const text = extractedBody.length > maxChars ? extractedBody.slice(0, maxChars) : extractedBody;
  const failed = input.fetch_status && input.fetch_status !== 'ok';
  const rawHash = input.content_hash ?? (failed ? null : sha256(rawBody));
  const sourceProvenance = input.source_provenance || {
    source_id: input.source_id || input.metadata?.source_id || null,
    source_type: input.source_type || 'unknown',
    publisher: input.publisher || input.metadata?.publisher || input.author || null,
    source_url: String(sourceUrl),
    final_url: finalUrl,
    fetched_at: input.fetched_at || isoNow(),
    raw_ref: input.raw_ref || null,
    text_ref: input.text_ref || null,
    content_hash: rawHash,
    entry_hash: input.entry_hash || null,
    identifier: input.identifier || input.metadata?.identifier || null,
    version: input.version || input.metadata?.version || null,
    source_rating: input.source_rating || null
  };
  const legacyProvenance = input.provenance || {
    source_ref: input.source_ref || finalUrl,
    source_url: String(sourceUrl),
    final_url: finalUrl,
    source_type: input.source_type || 'unknown',
    source_rating: input.source_rating || null,
    fetched_at: input.fetched_at || isoNow(),
    raw_ref: input.raw_ref || null,
    text_ref: input.text_ref || null,
    content_hash: rawHash
  };
  return {
    signal_id: input.signal_id || `sig_${sha256(`${finalUrl}|${input.published_at || ''}|${input.page_title || ''}`).slice(0, 20)}`,
    source_id: input.source_id || input.metadata?.source_id || sourceProvenance.source_id || null,
    source_url: String(sourceUrl), final_url: finalUrl,
    source_type: input.source_type || 'unknown', fetched_at: input.fetched_at || isoNow(),
    http_status: input.http_status ?? null, content_type: input.content_type || 'text/plain',
    response_headers: input.response_headers || {}, redirect_chain: input.redirect_chain || [],
    fetch_error: input.fetch_error || null, parser_error: input.parser_error || null,
    charset_used: input.charset_used || 'utf-8', charset_source: input.charset_source || 'default',
    page_title: normalizeWhitespace(input.page_title || input.title || ''),
    author: normalizeWhitespace(input.author || ''), published_at: input.published_at || null,
    extractor_version: input.extractor_version || 'p2-normalize-v2', content_hash: rawHash,
    entry_hash: input.entry_hash || null,
    text_hash: input.text_hash || sha256(text),
    raw_ref: input.raw_ref || null, text_ref: input.text_ref || null,
    truncated: Boolean(input.truncated ?? extractedBody.length > maxChars), original_chars: originalChars,
    fetch_status: input.fetch_status || 'ok', skip_reason: input.skip_reason || null,
    summary: truncate(normalizeWhitespace(input.summary || text), input.summary_chars || 4000),
    body: text,
    raw_body: rawBody,
    text_body: text,
    source_ref: input.source_ref || finalUrl,
    identifier: input.identifier ?? sourceProvenance.identifier ?? null,
    version: input.version ?? sourceProvenance.version ?? null,
    source_rating: input.source_rating || null,
    source_provenance: sourceProvenance,
    provenance: legacyProvenance,
    fact_confidence: input.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: input.independence_group || null, evidence_refs: [] },
    fact_credibility: input.fact_credibility || { status: 'unassessed', score: null, basis: [] },
    news_importance: input.news_importance || { level: 'unknown', score: null, basis: [] },
    interest_score: input.interest_score ?? null,
    interest_relevance: input.interest_relevance || { status: 'unassessed', score: null, basis: [] },
    evidence_status: input.evidence_status || 'unreviewed',
    method_tags: input.method_tags || [],
    perspective_note: input.perspective_note || '',
    alternative_explanations: input.alternative_explanations || [],
    reviewed_by: input.reviewed_by || null,
    reviewed_at: input.reviewed_at || null,
    verification: input.verification || { status: 'unverified', checks: [] },
    checks: input.checks || [],
    metadata: input.metadata || {}
  };
}


===== FILE: src/sources/rss.js =====

export { RssAdapter } from './adapters.js';


===== FILE: src/store.js =====

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, isoNow, randomId, sha256, readJson } from './util.js';

export const DATA_DIRS = ['raw', 'candidates', 'evidence', 'reviews', 'publications'];

export async function initStore(root) {
  for (const dir of DATA_DIRS) await ensureDir(path.join(root, 'data', dir));
  await ensureDir(path.join(root, 'reports'));
  return path.join(root, 'data');
}

function dataPath(root, bucket, name) {
  if (!DATA_DIRS.includes(bucket)) throw new Error(`Unknown data bucket: ${bucket}`);
  return path.join(root, 'data', bucket, name);
}

function safeFileId(value) {
  const id = String(value);
  if (!/^[A-Za-z0-9._-]+$/.test(id) || id === '.' || id === '..') { const error = new Error(`Unsafe storage id: ${id}`); error.code = 'PATH_ESCAPE'; throw error; }
  return id;
}

/** Raw material is append-only: a repeated source URL gets a new immutable record. */
export async function appendRaw(root, record, body = '') {
  await initStore(root);
  const fetchedAt = record.fetched_at || isoNow();
  const rawBody = String(record.raw_body ?? body ?? '');
  const textBody = String(record.text_body ?? record.body ?? body ?? '');
  const failed = record.fetch_status && record.fetch_status !== 'ok';
  const digest = record.content_hash ?? (failed ? null : sha256(rawBody));
  const failureFingerprint = failed ? sha256(`${record.source_url || ''}|${record.skip_reason || 'FETCH_FAILED'}|${fetchedAt}`) : null;
  const textDigest = record.text_hash || sha256(textBody);
  const id = safeFileId(record.raw_id || `${fetchedAt.replace(/[-:.TZ]/g, '')}_${(digest || failureFingerprint).slice(0, 12)}_${randomId('raw').slice(-10)}`);
  const rawName = `${id}.txt`;
  const textName = `${id}.text.txt`;
  const metaName = `${id}.json`;
  const rawRef = dataPath(root, 'raw', rawName);
  const separateTextRef = dataPath(root, 'raw', textName);
  const textRef = textBody === rawBody ? rawRef : separateTextRef;
  const metaRef = dataPath(root, 'raw', metaName);
  // Each artifact is immutable. Raw and extracted text are separate when
  // extraction changed the response; identical fixture text reuses one file.
  await atomicWrite(rawRef, rawBody, { overwrite: false });
  if (textRef !== rawRef) await atomicWrite(textRef, textBody, { overwrite: false });
  const provenance = { ...(record.source_provenance || {}), raw_ref: rawRef, text_ref: textRef, content_hash: digest, text_hash: textDigest, failure_fingerprint: failureFingerprint };
  const legacy = { ...(record.provenance || {}), raw_ref: rawRef, text_ref: textRef, content_hash: digest, text_hash: textDigest, failure_fingerprint: failureFingerprint };
  const stored = {
    ...record, raw_id: id, content_hash: digest, failure_fingerprint: failureFingerprint, text_hash: textDigest, raw_ref: rawRef, text_ref: textRef,
    source_provenance: provenance, provenance: legacy, stored_at: isoNow()
  };
  await atomicWriteJson(metaRef, stored, { overwrite: false });
  return stored;
}

export async function appendJson(root, bucket, record, prefix = bucket) {
  await initStore(root);
  if (!DATA_DIRS.includes(bucket)) throw new Error(`Unknown data bucket: ${bucket}`);
  const id = safeFileId(record.storage_id || record.id || record.candidate_id || record.review_id || record.evidence_id || randomId(prefix));
  const file = dataPath(root, bucket, `${id}.json`);
  const stored = { ...record, id, storage_id: id, stored_at: record.stored_at || isoNow() };
  await atomicWriteJson(file, stored, { overwrite: false });
  return { ...stored, file };
}

export async function listJson(root, bucket) {
  const dir = path.join(root, 'data', bucket);
  await ensureDir(dir);
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  return Promise.all(names.map((name) => readJson(path.join(dir, name))));
}

export async function writeRunManifest(root, manifest, { overwrite = true } = {}) {
  await initStore(root);
  const file = dataPath(root, 'candidates', `run-${manifest.run_id}.manifest.json`);
  let previous = null;
  try { previous = await readJson(file, null); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const statusHistory = Array.isArray(previous?.status_history) ? [...previous.status_history] : [];
  if (!previous || previous.status !== manifest.status) {
    statusHistory.push({ from: previous?.status || null, to: manifest.status || null, at: manifest.finished_at || manifest.started_at || isoNow() });
  }
  await atomicWriteJson(file, { ...manifest, status_history: statusHistory }, { overwrite });
  return file;
}


===== FILE: src/util.js =====

import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

export function hashObject(value) {
  return sha256(stableStringify(value));
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function readText(file, fallback = undefined) {
  try { return await fs.readFile(file, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}

export async function readJson(file, fallback = undefined) {
  const text = await readText(file, fallback === undefined ? undefined : null);
  if (text === null) return fallback;
  try { return JSON.parse(text); }
  catch (error) { error.message = `Invalid JSON at ${file}: ${error.message}`; throw error; }
}

/** Write atomically in the same directory. Immutable writes use link(2), not rename(2), so concurrent writers cannot replace a winner. */
export async function atomicWrite(file, data, { overwrite = true } = {}) {
  const dir = path.dirname(file);
  await ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
  const content = Buffer.isBuffer(data) ? data : String(data);
  let linked = false;
  try {
    const handle = await fs.open(tmp, 'w');
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally { await handle.close(); }
    if (overwrite) {
      await fs.rename(tmp, file);
    } else {
      try {
        await fs.link(tmp, file);
        linked = true;
      } catch (error) {
        if (error.code === 'EEXIST') {
          const immutable = new Error(`Refusing to overwrite immutable file: ${file}`);
          immutable.code = 'IMMUTABLE_EXISTS';
          throw immutable;
        }
        throw error;
      }
    }
    await fsyncDirectory(dir);
    return file;
  } finally {
    if (!linked || overwrite) {
      try { await fs.unlink(tmp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    } else {
      // link() leaves the temporary directory entry in place; remove only the alias.
      try { await fs.unlink(tmp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
}

async function fsyncDirectory(dir) {
  try {
    const handle = await fs.open(dir, 'r');
    try { await handle.sync(); } finally { await handle.close(); }
  } catch (error) {
    // Some filesystems/proot mounts do not permit opening directories. The file
    // itself is still fsynced; do not turn a portability limitation into data loss.
    if (!['EISDIR', 'EINVAL', 'ENOTSUP', 'EPERM'].includes(error.code)) throw error;
  }
}

export async function atomicWriteJson(file, value, options = {}) {
  return atomicWrite(file, `${JSON.stringify(value, null, 2)}\n`, options);
}

export function isoNow() { return new Date().toISOString(); }

export function randomId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

export function truncate(text, maxChars) {
  const value = String(text ?? '');
  return value.length > maxChars ? `${value.slice(0, maxChars)}\n[…truncated]` : value;
}

export function normalizeWhitespace(text) { return String(text ?? '').replace(/\s+/g, ' ').trim(); }

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}


===== FILE: test/fetch.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublic, createRequestBudget } from '../src/sources/fetch.js';

test('public fetch records charset provenance and truncation without storing secrets', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(Buffer.from([0x3c,0x74,0x69,0x74,0x6c,0x65,0x3e,0xc4,0xe3,0xba,0xc3,0x3c,0x2f,0x74,0x69,0x74,0x6c,0x65,0x3e,0x20,0x66,0x6f,0x6f,0x74,0x6e,0x6f,0x74,0x65]), { status: 200, headers: { 'content-type': 'text/html; charset=gb2312' } });
    const signal = await fetchPublic('https://example.com/public', { source_type: 'official', source_id: 'example', source_rating: 'S', maxBytes: 128, resolveDns: false });
    assert.equal(signal.fetch_status, 'ok');
    assert.equal(signal.charset_used, 'gbk');
    assert.equal(signal.charset_source, 'header');
    assert.equal(signal.source_provenance.source_id, 'example');
    assert.equal(signal.source_provenance.source_rating, 'S');
    assert.match(signal.body, /你好/);

    globalThis.fetch = async () => new Response('0123456789abcdef', { status: 200, headers: { 'content-type': 'text/plain' } });
    const partial = await fetchPublic('https://example.com/large', { maxBytes: 5, resolveDns: false });
    assert.equal(partial.truncated, true);
    assert.equal(partial.skip_reason, 'CONTENT_TRUNCATED');
  } finally { globalThis.fetch = originalFetch; }
});

test('external AbortSignal cancels the underlying transport and returns CANCELLED', async () => {
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let transportSignal;
  try {
    globalThis.fetch = async (_url, init) => {
      transportSignal = init.signal;
      return new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      });
    };
    const pending = fetchPublic('https://example.com/slow', { resolveDns: false, signal: controller.signal });
    for (let attempt = 0; !transportSignal && attempt < 50; attempt += 1) await new Promise((resolve) => setTimeout(resolve, 1));
    assert.ok(transportSignal);
    controller.abort();
    const item = await pending;
    assert.equal(transportSignal.aborted, true);
    assert.equal(item.fetch_status, 'failed');
    assert.equal(item.skip_reason, 'CANCELLED');
    assert.equal(item.content_hash, null);
  } finally { globalThis.fetch = originalFetch; }
});

test('BLOCKED_URL is fatal for initial and redirect destinations', async () => {
  await assert.rejects(fetchPublic('http://127.0.0.1/private', { resolveDns: false }), { code: 'BLOCKED_URL' });
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('', { status: 302, headers: { location: 'http://[::1]/private' } });
    await assert.rejects(fetchPublic('https://example.com/redirect', { resolveDns: false }), { code: 'BLOCKED_URL' });
  } finally { globalThis.fetch = originalFetch; }
});

test('request budget enforces max_urls and abort-aware concurrency waiters', async () => {
  const budget = createRequestBudget({ max_urls: 2, concurrency: 1 });
  assert.equal(budget.reserve(), true);
  assert.equal(budget.reserve(), true);
  assert.equal(budget.reserve(), false);
  const release = await budget.acquire();
  assert.equal(budget.active, 1);
  const waiterController = new AbortController();
  const waiting = budget.acquire(waiterController.signal);
  waiterController.abort();
  await assert.rejects(waiting);
  release();
  assert.equal(budget.active, 0);
});


===== FILE: test/fixtures/README.md =====

固定夹具用于离线验收，不代表真实事实。每条记录保留 source_id/source_type/publisher/source_ref/source_rating、原文引用字段和独立的 fact_confidence/news_importance/interest_score；夹具中的事实可信度默认 unknown，必须人工 review 后才能发布。

===== FILE: test/fixtures/signals.json =====

{
  "signals": [
    {
      "signal_id": "fixture-arxiv-1",
      "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
      "final_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
      "source_type": "paper",
      "source_ref": "https://arxiv.org/abs/2501.12345v1",
      "source_id": "arxiv",
      "publisher": "Example Research Lab",
      "identifier": "arXiv:2501.12345",
      "version": "v1",
      "source_rating": "A",
      "fact_confidence": {"level":"unknown","confidence_basis":["abstract and methods need review"],"verification_level":"unverified","independence_group":null,"evidence_refs":["https://arxiv.org/abs/2501.12345v1"]},
      "news_importance": {"level":"unknown","score":null,"basis":[]},
      "interest_score": null,
      "published_at": "2026-11-27T08:00:00Z",
      "page_title": "On-device memory routing for compact language agents",
      "author": "Example Research Lab",
      "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "fact_credibility": {"status":"provisional","score":null,"basis":["method and failure cases are available"]},
      "evidence_status": "unreviewed",
      "verification": {"status":"unverified","checks":[]}
    },
    {
      "signal_id": "fixture-github-1",
      "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "source_type": "code",
      "source_ref": "https://github.com/example/memory-router/commit/abc123",
      "source_id": "github",
      "publisher": "example",
      "identifier": "example/memory-router",
      "version": "v1.2.0",
      "source_rating": "S",
      "fact_confidence": {"level":"unknown","confidence_basis":["release notes need review"],"verification_level":"unverified","independence_group":null,"evidence_refs":["https://github.com/example/memory-router/commit/abc123"]},
      "news_importance": {"level":"unknown","score":null,"basis":[]},
      "interest_score": null,
      "published_at": "2026-11-27T10:00:00Z",
      "page_title": "On-device memory routing for compact language agents v1.2.0",
      "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
      "body": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
      "fact_credibility": {"status":"provisional","score":null,"basis":["commit and release notes are addressable"]},
      "evidence_status": "unreviewed",
      "verification": {"status":"unverified","checks":[]}
    },
    {
      "signal_id": "fixture-other-1",
      "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
      "final_url": "https://example.org/official/mobile-ai-update?gclid=abc",
      "source_type": "official",
      "source_ref": "https://example.org/official/mobile-ai-update",
      "source_id": "official-rss",
      "publisher": "Example Official",
      "identifier": "mobile-ai-update",
      "version": "2026-11-26",
      "source_rating": "S",
      "fact_confidence": {"level":"unknown","confidence_basis":["official page still needs review"],"verification_level":"unverified","independence_group":null,"evidence_refs":["https://example.org/official/mobile-ai-update"]},
      "news_importance": {"level":"unknown","score":null,"basis":[]},
      "interest_score": null,
      "published_at": "2026-11-26T10:00:00Z",
      "page_title": "A separate mobile inference runtime update",
      "summary": "An official update announces a different runtime and compatibility matrix.",
      "body": "An official update announces a different runtime and compatibility matrix.",
      "evidence_status": "unreviewed",
      "verification": {"status":"unverified","checks":[]}
    }
  ]
}


===== FILE: test/hardening-lead.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { atomicWrite } from '../src/util.js';
import { mergeSignals } from '../src/merge.js';
import { detectChecks } from '../src/checks.js';
import { normalizeSignal } from '../src/sources/normalize.js';

test('immutable atomic writes reject concurrent replacement', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-atomic-'));
  const file = path.join(root, 'same.json');
  const results = await Promise.allSettled([
    atomicWrite(file, 'first', { overwrite: false }),
    atomicWrite(file, 'second', { overwrite: false })
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected' && result.reason.code === 'IMMUTABLE_EXISTS').length, 1);
  assert.ok(['first', 'second'].includes(await fs.readFile(file, 'utf8')));
});

test('different GitHub releases do not collapse into one event', () => {
  const events = mergeSignals([
    { signal_id: 'v1', final_url: 'https://github.com/acme/repo/releases/tag/v1.0.0', source_url: 'https://github.com/acme/repo/releases/tag/v1.0.0', source_id: 'github', source_type: 'code', version: 'v1.0.0', page_title: 'Memory router release', published_at: '2026-11-01' },
    { signal_id: 'v2', final_url: 'https://github.com/acme/repo/releases/tag/v2.0.0', source_url: 'https://github.com/acme/repo/releases/tag/v2.0.0', source_id: 'github', source_type: 'code', version: 'v2.0.0', page_title: 'Memory router release', published_at: '2026-11-02' }
  ]);
  assert.equal(events.length, 2);
});

test('title similarity without dates does not bypass the merge window', () => {
  const events = mergeSignals([
    { signal_id: 'old', final_url: 'https://example.org/old', source_type: 'official', page_title: 'Neural interface benchmark' },
    { signal_id: 'new', final_url: 'https://example.org/new', source_type: 'official', page_title: 'Neural interface benchmark' }
  ]);
  assert.equal(events.length, 2);
});

test('checks use word boundaries and do not scan long body for concept history', () => {
  assert.deepEqual(detectChecks({ page_title: 'Thai food', summary: 'Recipe', body: 'A long body mentioning artificial intelligence.' }), []);
  assert.deepEqual(detectChecks({ page_title: 'Thai food', summary: 'Recipe', body: 'A long body mentioning a concept history.' }), []);
});

test('normalized signals expose source_id and failed signals have no content hash', () => {
  const ok = normalizeSignal({ source_url: 'https://example.org/a', source_id: 'rss-1', source_type: 'official', body: 'ok' });
  const failed = normalizeSignal({ source_url: 'https://example.org/fail', source_id: 'rss-1', source_type: 'official', fetch_status: 'failed', skip_reason: 'HTTP_ERROR', body: '' });
  assert.equal(ok.source_id, 'rss-1');
  assert.equal(failed.content_hash, null);
  assert.equal(failed.source_provenance.content_hash, null);
});


===== FILE: test/kimi-followup.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSignals } from '../src/merge.js';
import { scoreCandidate } from '../src/scoring/score.js';

function baseCandidate(id, overrides = {}) {
  return {
    candidate_id: id,
    signal_id: id,
    source_type: 'paper',
    source_url: `https://example.org/${id}`,
    final_url: `https://example.org/${id}`,
    page_title: 'Shared title',
    summary: 'same summary',
    entry_hash: `entry-${id}`,
    ...overrides
  };
}

test('title-only member does not inherit stable independence group', () => {
  const events = mergeSignals([
    baseCandidate('a', { final_url: 'https://arxiv.org/abs/2501.12345', page_title: 'A paper', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('b', { final_url: 'https://arxiv.org/abs/2501.12345', page_title: 'A paper', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('c', { final_url: 'https://independent.example/c', page_title: 'A paper', published_at: '2026-11-28T00:00:00Z' })
  ]);
  assert.equal(events.length, 1);
  const event = events[0];
  assert.equal(event.independence_group, 'unknown');
  const a = event.members.find((member) => member.signal_id === 'a');
  const b = event.members.find((member) => member.signal_id === 'b');
  const c = event.members.find((member) => member.signal_id === 'c');
  assert.match(a.independence_group, /^ind_/);
  assert.equal(a.independence_group, b.independence_group);
  assert.equal(c.independence_group, 'unknown');
  assert.equal(event.evidence.find((item) => item.signal_id === 'c').relation, 'context_only');
});

test('score output carries entry and candidate hash binding', async () => {
  const result = await scoreCandidate(baseCandidate('hash'), {
    root: '/tmp/qx-score-hash-does-not-write',
    client: { state: 'missing' }
  });
  assert.equal(result.entry_hash, 'entry-hash');
  assert.equal(result.candidate_hash, 'entry-hash');
});


===== FILE: test/merge.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSignals } from '../src/merge.js';

test('same arXiv item and GitHub release merge while retaining independent evidence group', () => {
  const events = mergeSignals([
    { signal_id: 'paper', final_url: 'https://arxiv.org/abs/2501.12345v1', source_url: 'https://arxiv.org/abs/2501.12345v1', source_type: 'paper', source_rating: 'A', page_title: 'On-device memory routing for compact language agents', published_at: '2026-11-27' },
    { signal_id: 'code', final_url: 'https://github.com/example/memory-router/releases/tag/v1', source_url: 'https://github.com/example/memory-router/releases/tag/v1', source_type: 'code', source_rating: 'S', page_title: 'On-device memory routing for compact language agents v1', published_at: '2026-11-27' }
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].members.length, 2);
  assert.equal(events[0].evidence[0].relation, 'context_only');
  assert.equal(events[0].evidence[0].independence_group, events[0].independence_group);
  assert.deepEqual(new Set(events[0].evidence.map((item) => item.source_rating)), new Set(['A', 'S']));
});

test('unrelated records do not merge by source rating', () => {
  const events = mergeSignals([
    { signal_id: 'a', final_url: 'https://example.com/a', source_type: 'official', source_rating: 'S', page_title: 'New neural interface benchmark', published_at: '2026-11-27' },
    { signal_id: 'b', final_url: 'https://example.com/b', source_type: 'official', source_rating: 'S', page_title: 'Chocolate fermentation temperature study', published_at: '2026-11-27' }
  ]);
  assert.equal(events.length, 2);
});


===== FILE: test/normalize.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSignal } from '../src/sources/normalize.js';

test('SignalItem preserves provenance and separates confidence axes', () => {
  const item = normalizeSignal({ source_url: 'https://example.com/a', source_id: 'official', source_type: 'official', publisher: 'Publisher', source_rating: 'S', body: 'Text', fact_confidence: { level: 'low', confidence_basis: ['unverified'], verification_level: 'unverified', independence_group: 'unknown', evidence_refs: ['https://example.com/a'] }, news_importance: { level: 'unknown', score: null, basis: [] }, interest_score: null });
  assert.equal(item.source_provenance.source_id, 'official');
  assert.equal(item.source_provenance.source_rating, 'S');
  assert.equal(item.fact_confidence.level, 'low');
  assert.equal(item.fact_confidence.independence_group, 'unknown');
  assert.equal(item.news_importance.level, 'unknown');
  assert.equal(item.interest_score, null);
});


===== FILE: test/p2-regression.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../src/util.js';
import { llmConfig } from '../src/scoring/score.js';
import { ArxivAdapter, BiorxivAdapter, GithubAdapter, RssAdapter } from '../src/sources/adapters.js';
import { runOnce } from '../src/index.js';
import { assertSafeUrlResolved } from '../src/security/url.js';
import { fetchPublic } from '../src/sources/fetch.js';
import { readCurrentSnapshot } from '../src/snapshot.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function tempProject() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-p2-'));
  await fs.cp(path.join(projectRoot, 'config'), path.join(root, 'config'), { recursive: true });
  return root;
}

function response(body, contentType = 'application/xml', status = 200) {
  return new Response(body, { status, headers: { 'content-type': contentType } });
}

test('LLM config exposes missing, misconfigured, and available states', () => {
  assert.equal(llmConfig({}).state, 'missing');
  assert.equal(llmConfig({ QX_LLM_API_KEY: 'probe', QX_LLM_ENDPOINT: 'not-a-url' }).state, 'misconfigured');
  assert.equal(llmConfig({ QX_LLM_API_KEY: 'probe', QX_LLM_ENDPOINT: 'https://api.deepseek.com/chat/completions' }).state, 'available');
});

test('DNS rebinding to a private address is blocked before transport', async () => {
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '127.0.0.1', family: 4 }] }),
    (error) => error.code === 'BLOCKED_URL'
  );
  await assert.doesNotReject(assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '2001:4860:4860::8888', family: 6 }] }));
});

test('HTML extraction preserves footnotes and code text while dropping scripts', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response('<html><head><title>Article</title><script>secret()</script></head><body><p>正文。</p><pre>const answer = 42;</pre><p class="footnote">[1] footnote evidence</p></body></html>', 'text/html');
  try {
    const item = await fetchPublic('https://example.org/article', { source_type: 'official', source_id: 'official-rss', resolveDns: false });
    assert.equal(item.fetch_status, 'ok');
    assert.match(item.text_body, /正文/);
    assert.match(item.text_body, /const answer = 42;/);
    assert.match(item.text_body, /footnote evidence/);
    assert.doesNotMatch(item.text_body, /secret\(\)/);
    assert.match(item.raw_body, /<pre>/);
    assert.notEqual(item.content_hash, item.text_hash);
  } finally { globalThis.fetch = originalFetch; }
});

test('all four adapters replay raw responses and rebuild entry provenance', async () => {
  const originalFetch = globalThis.fetch;
  const atom = '<feed><entry><id>http://arxiv.org/abs/2501.12345v2</id><title>AI term</title><summary>abstract</summary><published>2026-11-27</published></entry></feed>';
  const bio = JSON.stringify({ collection: [{ doi: '10.1101/2026.01.01.123456', title: 'Bio title', abstract: 'Bio abstract', date: '2026-11-27' }] });
  const github = JSON.stringify([{ name: 'Release', tag_name: 'v1.2.0', target_commitish: 'a'.repeat(40), body: 'release body', html_url: 'https://github.com/acme/repo/releases/tag/v1.2.0', published_at: '2026-11-27T00:00:00Z' }]);
  const rss = '<rss><channel><item><title>News</title><link>https://example.org/news/1</link><description>News body</description><pubDate>Thu, 27 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('arxiv')) return response(atom);
    if (value.includes('biorxiv')) return response(bio, 'application/json');
    if (value.includes('github')) return response(github, 'application/json');
    return response(rss);
  };
  try {
    const [arxiv] = await new ArxivAdapter({ id: 'arxiv', endpoint: 'https://export.arxiv.org/api/query', categories: ['cs.AI'], source_rating: 'C' }).collect({ fetchOptions: { resolveDns: false } });
    const [biorxiv] = await new BiorxivAdapter({ id: 'biorxiv', endpoint: 'https://api.biorxiv.org/details/biorxiv/', source_rating: 'C' }).collect({ fetchOptions: { asOf: '2026-11-28T00:00:00Z', resolveDns: false } });
    const [githubItem] = await new GithubAdapter({ id: 'github', endpoint: 'https://api.github.com', repositories: ['acme/repo'], source_rating: 'S' }).collect({ fetchOptions: { resolveDns: false } });
    const [rssItem] = await new RssAdapter({ id: 'official-rss', feeds: ['https://example.org/feed.xml'], source_rating: 'S' }).collect({ fetchOptions: { resolveDns: false } });
    assert.equal(arxiv.source_provenance.identifier, 'arXiv:2501.12345');
    assert.equal(arxiv.source_provenance.version, 'v2');
    assert.equal(arxiv.source_provenance.raw_ref, null);
    assert.equal(arxiv.source_provenance.content_hash, sha256(atom));
    assert.equal(biorxiv.source_provenance.identifier, 'doi:10.1101/2026.01.01.123456');
    assert.equal(biorxiv.source_provenance.publisher, 'bioRxiv');
    assert.equal(githubItem.source_provenance.identifier, 'acme/repo');
    assert.equal(githubItem.source_provenance.version, 'v1.2.0');
    assert.equal(githubItem.metadata.commit, 'a'.repeat(40));
    assert.equal(rssItem.source_provenance.publisher, 'example.org');
    for (const item of [arxiv, biorxiv, githubItem, rssItem]) {
      assert.equal(item.fetch_status, 'ok');
      assert.ok(item.raw_body.length > 0);
      assert.equal(item.content_hash, item.source_provenance.content_hash);
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('RSS adapter isolates one failed feed and preserves failure diagnostics', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('bad') ? response('denied', 'text/plain', 503) : response('<rss><channel><item><title>Good</title><link>https://example.org/good</link><description>body</description></item></channel></rss>');
  try {
    const items = await new RssAdapter({ id: 'official-rss', feeds: ['https://bad.example/feed', 'https://good.example/feed'], source_rating: 'S' }).collect({ fetchOptions: { resolveDns: false } });
    assert.equal(items.length, 2);
    const failed = items.find((item) => item.fetch_status === 'failed');
    const good = items.find((item) => item.fetch_status === 'ok');
    assert.equal(failed.skip_reason, 'HTTP_ERROR');
    assert.equal(failed.http_status, 503);
    assert.ok(failed.response_headers);
    assert.deepEqual(failed.redirect_chain, ['https://bad.example/feed']);
    assert.equal(good.page_title, 'Good');
  } finally { globalThis.fetch = originalFetch; }
});

test('fixture runs are run-scoped, failed signals never publish, G6 checks attach, and old reviews cannot authorize a new run', async () => {
  const root = await tempProject();
  const fixture = path.join(root, 'fixture.json');
  const signals = [
    { signal_id: 'fixture-causal', source_url: 'https://arxiv.org/abs/2501.12345v1', final_url: 'https://arxiv.org/abs/2501.12345v1', source_type: 'paper', source_id: 'arxiv', identifier: 'arXiv:2501.12345', version: 'v1', page_title: 'Counterfactual intervention study', summary: 'A causal mechanism and counterfactual analysis on mobile AI.', body: 'A causal mechanism and counterfactual analysis on mobile AI.', published_at: '2026-11-27T08:00:00Z' },
    { signal_id: 'fixture-failed', source_url: 'https://example.org/fail', final_url: 'https://example.org/fail', source_type: 'official', source_id: 'official-rss', fetch_status: 'failed', skip_reason: 'HTTP_ERROR', body: '' }
  ];
  await fs.writeFile(fixture, JSON.stringify({ signals }));
  const savedEnv = { key: process.env.QX_LLM_API_KEY, endpoint: process.env.QX_LLM_ENDPOINT, model: process.env.QX_LLM_MODEL };
  delete process.env.QX_LLM_API_KEY; delete process.env.QX_LLM_ENDPOINT; delete process.env.QX_LLM_MODEL;
  try {
    const first = await runOnce({ root, fixture: 'fixture.json', approve: ['all'] });
    assert.equal(first.counts.signals, 2);
    assert.equal(first.counts.fetch_failed, 1);
    assert.equal(first.counts.checks_triggered, 2);
    const candidateFiles = (await fs.readdir(path.join(root, 'data', 'candidates'))).filter((name) => name.includes(first.run_id) && name.endsWith('.json'));
    const causalCandidate = JSON.parse(await fs.readFile(path.join(root, 'data', 'candidates', candidateFiles.find((name) => name.includes('fixture-causal'))), 'utf8'));
    assert.equal(causalCandidate.source_provenance.identifier, 'arXiv:2501.12345');
    assert.equal(causalCandidate.source_provenance.version, 'v1');
    assert.equal(causalCandidate.skip_reason, 'LLM_KEY_MISSING');
    assert.equal(causalCandidate.score_skip_reason, 'LLM_KEY_MISSING');
    assert.equal(first.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const firstSnapshot = await readCurrentSnapshot(root);
    assert.equal(firstSnapshot, null);
    const candidateChecks = JSON.parse(await fs.readFile(path.join(root, 'data', 'candidates', candidateFiles.find((name) => name.includes('fixture-causal'))), 'utf8')).checks;
    assert.deepEqual(candidateChecks.map((check) => check.check_id), ['concept_history', 'counterfactual']);

    const second = await runOnce({ root, fixture: 'fixture.json', approve: [] });
    assert.notEqual(first.run_id, second.run_id);
    assert.equal(second.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const stillEmpty = await readCurrentSnapshot(root);
    assert.equal(stillEmpty, null);

    const third = await runOnce({ root, fixture: 'fixture.json', approve: ['all'] });
    assert.notEqual(first.run_id, third.run_id);
    assert.equal(third.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const latest = await readCurrentSnapshot(root);
    assert.equal(latest, null);
  } finally {
    if (savedEnv.key === undefined) delete process.env.QX_LLM_API_KEY; else process.env.QX_LLM_API_KEY = savedEnv.key;
    if (savedEnv.endpoint === undefined) delete process.env.QX_LLM_ENDPOINT; else process.env.QX_LLM_ENDPOINT = savedEnv.endpoint;
    if (savedEnv.model === undefined) delete process.env.QX_LLM_MODEL; else process.env.QX_LLM_MODEL = savedEnv.model;
  }
});


===== FILE: test/review-publication.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { initStore } from '../src/store.js';
import { approvedCandidateIds, recordReview } from '../src/reviews.js';
import { NoPublishedSnapshotError, publishSnapshot } from '../src/snapshot.js';

function manifest(overrides = {}) {
  const base = {
    run_id: 'run-1', config_hash: 'config-1', config_version: 'v1', methodology_version: 'm1',
    prompt_version: 'rubric-1', prompt_template_version: 'template-1', profile_id: 'profile',
    rules_version: 'rules', mode: 'fixture', counts: {}
  };
  const value = { ...base, ...overrides };
  value.review_binding ||= {
    schema_version: 'p2.review-binding.v1', run_id: value.run_id, config_hash: value.config_hash,
    prompt_version: value.prompt_version, prompt_template_version: value.prompt_template_version,
    require_entry_hash: true, require_candidate_hash: true
  };
  return value;
}

function candidate(id, overrides = {}) {
  return {
    candidate_id: id, signal_id: id, page_title: id, summary: `summary ${id}`,
    source_url: `https://example.org/${id}`, final_url: `https://example.org/${id}`,
    source_type: 'official', fetch_status: 'ok', entry_hash: `entry-${id}`,
    prompt_version: 'rubric-1', prompt_template_version: 'template-1', checks: [],
    score: 80, ...overrides
  };
}

async function approve(root, item, overrides = {}) {
  return recordReview(root, {
    candidate_id: item.candidate_id, decision: 'approve', reviewed_by: 'tester',
    run_id: 'run-1', config_hash: 'config-1', prompt_version: 'rubric-1',
    prompt_template_version: 'template-1', candidate_hash: item.entry_hash,
    check_results: [], ...overrides
  });
}

function publishInChild(root, runId, candidates) {
  const script = `
    import { publishSnapshot } from './src/snapshot.js';
    const root = process.argv[1];
    const runId = process.argv[2];
    const candidates = JSON.parse(process.env.QX_CANDIDATES);
    const runManifest = {
      run_id: runId, config_hash: 'config-1', config_version: 'v1', methodology_version: 'm1',
      prompt_version: 'rubric-1', prompt_template_version: 'template-1', profile_id: 'profile', rules_version: 'rules',
      review_binding: { schema_version: 'p2.review-binding.v1', run_id: runId, config_hash: 'config-1', prompt_version: 'rubric-1', prompt_template_version: 'template-1', require_entry_hash: true, require_candidate_hash: true }
    };
    try { const result = await publishSnapshot(root, { runManifest, candidates, events: [] }); console.log(JSON.stringify({ items: result.items.length })); }
    catch (error) { console.error(error.stack || error); process.exitCode = 1; }
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script, root, runId], {
      cwd: process.cwd(),
      env: { ...process.env, QX_CANDIDATES: JSON.stringify(candidates) },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`child publish failed (${code}): ${stderr}`)));
  });
}

test('publication rejects unknown approval bypass options', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-publish-')); await initStore(root);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [], events: [], forceApprovedIds: ['c1'] }),
    (error) => error.code === 'UNKNOWN_PUBLISH_OPTION'
  );
});

test('strict review binding includes prompt template version and entry hash', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-review-')); await initStore(root);
  const item = candidate('c1', { score: 91 });
  await approve(root, item, { prompt_template_version: 'old-template' });
  const approved = await approvedCandidateIds(root, {
    runId: 'run-1', configHash: 'config-1', promptVersion: 'rubric-1',
    promptTemplateVersion: 'template-1', strict: true, candidates: [item]
  });
  assert.equal(approved.has('c1'), false);
});

test('pending checks cannot be approved', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-check-')); await initStore(root);
  await assert.rejects(
    recordReview(root, {
      candidate_id: 'c1', decision: 'approve', reviewed_by: 'tester',
      check_results: [{ check_id: 'concept_history', status: 'pending_human_review', result: null }]
    }),
    (error) => error.code === 'CHECKS_PENDING'
  );
});

test('publication has a hard five-item cap and records truncation', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-cap-')); await initStore(root);
  const candidates = Array.from({ length: 6 }, (_, index) => candidate(`c${index + 1}`, { score: 90 - index }));
  for (const item of candidates) await approve(root, item);
  const runManifest = manifest();
  const result = await publishSnapshot(root, { runManifest, candidates, events: [] });
  assert.equal(result.items.length, 5);
  assert.equal(result.publish_truncated, 1);
  assert.equal(runManifest.counts.publish_truncated, 1);
  assert.deepEqual(result.publish_truncated_ids, ['c6']);
});

test('strict publication requires an explicit reason for unscored items', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-unscored-')); await initStore(root);
  const implicit = candidate('implicit', { score: undefined });
  await approve(root, implicit);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [implicit], events: [] }),
    (error) => error instanceof NoPublishedSnapshotError
  );

  const explicit = candidate('explicit', { score: undefined, unscored: true, unscored_reason: 'LLM_KEY_MISSING' });
  await approve(root, explicit, { run_id: 'run-2' });
  const result = await publishSnapshot(root, { runManifest: manifest({ run_id: 'run-2' }), candidates: [explicit], events: [] });
  assert.equal(result.items[0].unscored, true);
  assert.equal(result.items[0].unscored_reason, 'LLM_KEY_MISSING');
});

test('library publication rejects incomplete review binding', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-binding-')); await initStore(root);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest({ review_binding: true }), candidates: [], events: [] }),
    (error) => error.code === 'REVIEW_BINDING_REQUIRED'
  );
});

test('partial event approval does not publish the event, but publishes independent approved candidates', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-event-gate-')); await initStore(root);
  const c1 = candidate('event-a');
  const c2 = candidate('event-b');
  const independent = candidate('independent');
  await approve(root, c1);
  await approve(root, independent);
  const result = await publishSnapshot(root, {
    runManifest: manifest(), candidates: [c1, c2, independent],
    events: [{ event_id: 'event-1', members: [c1, c2] }]
  });
  assert.deepEqual(result.items.map((item) => item.candidate_id), ['independent']);
  assert.equal(result.events.length, 0);
});

test('daily publication cap is enforced across runs', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-daily-cap-')); await initStore(root);
  const first = Array.from({ length: 3 }, (_, index) => candidate(`r1-${index}`, { score: 90 - index }));
  for (const item of first) await approve(root, item);
  const firstResult = await publishSnapshot(root, { runManifest: manifest(), candidates: first, events: [] });
  assert.equal(firstResult.items.length, 3);

  const second = Array.from({ length: 3 }, (_, index) => candidate(`r2-${index}`, { score: 80 - index }));
  for (const item of second) await approve(root, item, { run_id: 'run-2' });
  const secondResult = await publishSnapshot(root, { runManifest: manifest({ run_id: 'run-2' }), candidates: second, events: [] });
  assert.equal(secondResult.items.length, 2);
  assert.equal(secondResult.counts, undefined);

  const third = candidate('r3-0', { score: 70 });
  await approve(root, third, { run_id: 'run-3' });
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest({ run_id: 'run-3' }), candidates: [third], events: [] }),
    (error) => error.code === 'DAILY_PUBLISH_CAP'
  );
});

test('immutable publication markdown rejects same-run tampering', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-immutable-publication-')); await initStore(root);
  const item = candidate('immutable', { score: 90 });
  await approve(root, item);
  const first = await publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] });
  await fs.appendFile(first.markdown_file, '\n tampered');
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] }),
    (error) => error.code === 'IMMUTABLE_CONTENT_MISMATCH'
  );
});

test('daily publication cap is serialized across concurrent processes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-daily-cap-proc-')); await initStore(root);
  const first = Array.from({ length: 3 }, (_, index) => candidate(`p1-${index}`, { score: 90 - index }));
  const second = Array.from({ length: 3 }, (_, index) => candidate(`p2-${index}`, { score: 80 - index }));
  for (const item of first) await approve(root, item, { run_id: 'proc-1' });
  for (const item of second) await approve(root, item, { run_id: 'proc-2' });
  await Promise.all([publishInChild(root, 'proc-1', first), publishInChild(root, 'proc-2', second)]);
  const ledger = JSON.parse(await fs.readFile(path.join(root, 'data', 'publications', 'daily-ledger.json'), 'utf8'));
  const days = Object.values(ledger.days || {});
  assert.equal(days.length, 1);
  assert.equal(days[0].item_count, 5);
  assert.equal(Object.values(days[0].runs).reduce((sum, run) => sum + run.item_count, 0), 5);
});

test('completed review check results close candidate pending checks', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-check-close-')); await initStore(root);
  const item = candidate('checked', { checks: [{ check_id: 'counterfactual', template_version: 'checks-v1', status: 'pending_human_review', result: null }] });
  await approve(root, item, {
    check_results: [{ check_id: 'counterfactual', template_version: 'checks-v1', status: 'completed', result: { verdict: 'pass' } }]
  });
  const approved = await approvedCandidateIds(root, {
    runId: 'run-1', configHash: 'config-1', promptVersion: 'rubric-1', promptTemplateVersion: 'template-1', strict: true, candidates: [item]
  });
  assert.equal(approved.has('checked'), true);

  const mismatched = candidate('mismatched', { checks: [{ check_id: 'counterfactual', template_version: 'checks-v1', status: 'pending_human_review', result: null }] });
  await approve(root, mismatched, {
    candidate_id: 'mismatched',
    check_results: [{ check_id: 'counterfactual', status: 'completed', result: { verdict: 'pass' } }]
  });
  const afterMismatch = await approvedCandidateIds(root, {
    runId: 'run-1', configHash: 'config-1', promptVersion: 'rubric-1', promptTemplateVersion: 'template-1', strict: true, candidates: [mismatched]
  });
  assert.equal(afterMismatch.has('mismatched'), false);
});


===== FILE: test/scoring.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseScoreResponse, scoreCandidate } from '../src/scoring/score.js';
import { buildBlindInput, buildBlindPrompt } from '../src/scoring/prompt.js';
import { readBudget, reserveBudget, settleBudget } from '../src/scoring/budget.js';

const candidate = { candidate_id: 'c1', published_at: '2026-11-27', page_title: 'A title', summary: 'A summary', source_url: 'https://secret.example', source_rating: 'S', old_score: 100, tags: ['secret'] };

test('score response parser repairs fences and trailing comma but enforces contract', () => {
  assert.equal(parseScoreResponse('```json\n{"score": 91,}\n```'), 91);
  assert.throws(() => parseScoreResponse('{"score": 91, "reason":"leak"}'));
  assert.throws(() => parseScoreResponse('{"score": 101}'));
});

test('blind input excludes provenance, old scores, thresholds, and tags', () => {
  const input = buildBlindInput(candidate);
  assert.deepEqual(Object.keys(input).sort(), ['published_at', 'summary', 'title']);
  const prompt = buildBlindPrompt(candidate, '# rubric');
  assert.equal(prompt.includes('secret.example'), false);
  assert.equal(prompt.includes('secret'), false);
  assert.equal(prompt.includes('old_score'), false);
});

test('missing LLM is explicit and does not call budget', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', client: { state: 'missing' } });
  assert.equal(result.llm_state, 'missing');
  assert.equal(result.skip_reason, 'LLM_KEY_MISSING');
  assert.equal((await readBudget(root)).reserved, 0);
});

test('double sampling reserves two calls before transport and averages', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const seen = [];
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', promptVersion: 'rubric-v1', promptTemplateVersion: 'template-v1', client: { state: 'available', score: async (input, prompt) => { seen.push({ input, prompt }); return seen.length === 1 ? 90 : 92; } } });
  assert.equal(result.score, 91);
  assert.equal(result.prompt_version, 'rubric-v1');
  assert.equal(result.prompt_template_version, 'template-v1');
  assert.equal(result.sample_scores.length, 2);
  assert.equal((await readBudget(root)).reserved, 2);
  assert.equal(seen[0].input.source_url, undefined);
});

test('a failed sample keeps score_failed as the skip reason', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const error = Object.assign(new Error('transport failed'), { code: 'LLM_TRANSPORT_FAILED' });
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', promptVersion: 'rubric-v1', promptTemplateVersion: 'template-v1', client: { state: 'available', score: async () => { throw error; } } });
  assert.equal(result.score_failed, true);
  assert.equal(result.skip_reason, 'score_failed');
  assert.equal(result.score_skip_reason, null);
  assert.equal(result.prompt_template_version, 'template-v1');
});

test('budget rollover preserves an open reservation token across midnight', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const token = 'reservation-cross-midnight';
  await fs.writeFile(path.join(root, 'budget.json'), JSON.stringify({
    schema_version: 'p2.budget.v1', date: '2000-01-01', limit: 40, reserved: 1, consumed: 0, available: 39,
    reservations: { [token]: { count: 1, reserved_at: '2000-01-01T23:59:59.000Z', reservation_date: '2000-01-01', status: 'reserved' } }, events: []
  }));
  const state = await readBudget(root);
  assert.equal(state.reservations[token].status, 'reserved');
  assert.equal(state.reserved, 0);
  const settled = await settleBudget(root, token, 'completed');
  assert.equal(settled.reservations[token].status, 'settled');
  assert.equal(settled.consumed, 0);
});

function reserveInChild(root, count) {
  const budgetModule = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/scoring/budget.js')).href;
  const script = `import { reserveBudget } from ${JSON.stringify(budgetModule)};\nconst root = ${JSON.stringify(root)};\nfor (let i = 0; i < ${count}; i += 1) await reserveBudget(root, 1, { limit: 40 });`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`child exited ${code || signal}: ${stderr}`)));
  });
}

test('budget file lock serializes competing processes without lost reservations', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-race-'));
  await Promise.all([reserveInChild(root, 8), reserveInChild(root, 8), reserveInChild(root, 8)]);
  const state = await readBudget(root, { limit: 40 });
  assert.equal(state.reserved, 24);
  assert.equal(Object.keys(state.reservations).length, 24);
});

test('stale-lock recovery checks ownership and never removes a live owner lock', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-lock-'));
  const lock = path.join(root, 'budget.json.lock');
  await fs.mkdir(lock);
  await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify({ token: 'live-owner', pid: process.pid, heartbeat_at: '2000-01-01T00:00:00.000Z' }));
  await fs.utimes(lock, new Date(0), new Date(0));
  await assert.rejects(reserveBudget(root, 1, { limit: 40, lockWaitMs: 30, lockStaleMs: 1 }), { code: 'BUDGET_LOCK_TIMEOUT' });
  assert.equal(JSON.parse(await fs.readFile(path.join(lock, 'owner.json'), 'utf8')).token, 'live-owner');
  await fs.rm(lock, { recursive: true, force: true });

  await fs.mkdir(lock);
  await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify({ token: 'dead-owner', pid: 999999999, heartbeat_at: '2000-01-01T00:00:00.000Z' }));
  await fs.utimes(lock, new Date(0), new Date(0));
  const result = await reserveBudget(root, 1, { limit: 40, lockWaitMs: 100, lockStaleMs: 1 });
  assert.equal(result.ok, true);
});


===== FILE: test/snapshot.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initStore } from '../src/store.js';
import { recordReview } from '../src/reviews.js';
import { publishSnapshot, readCurrentSnapshot } from '../src/snapshot.js';

test('only reviewed candidates publish and merged events produce one item', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-snapshot-')); await initStore(root);
  const candidates = [
    { candidate_id: 'paper', signal_id: 'paper', page_title: 'Same', summary: 'paper', source_ref: 'https://arxiv.org/abs/2501.12345', entry_hash: 'entry-paper', score: 80 },
    { candidate_id: 'code', signal_id: 'code', page_title: 'Same', summary: 'code', source_ref: 'https://github.com/a/b', entry_hash: 'entry-code', score: 79 },
    { candidate_id: 'unreviewed', signal_id: 'unreviewed', page_title: 'No', summary: 'no', entry_hash: 'entry-unreviewed', score: 10 }
  ];
  const binding = { schema_version: 'p2.review-binding.v1', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', require_entry_hash: true, require_candidate_hash: true };
  await recordReview(root, { candidate_id: 'paper', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: 'entry-paper' });
  await recordReview(root, { candidate_id: 'code', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: 'entry-code' });
  const result = await publishSnapshot(root, { runManifest: { run_id: 'r1', config_hash: 'c', config_version: 'v', methodology_version: 'm', prompt_version: 'p', prompt_template_version: 'pt', profile_id: 'profile', rules_version: 'rules', review_binding: binding }, candidates, events: [{ event_id: 'e1', independence_group: 'ind_1', members: candidates.slice(0, 2) }] });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].independence_group, 'ind_1');
  assert.equal(result.items[0].evidence_status, 'reviewed');
  assert.equal(result.items[0].reviewed_by, 'tester');
  assert.equal((await readCurrentSnapshot(root)).run_id, 'r1');
  assert.equal((await fs.readdir(path.join(root, 'data', 'publications'))).some((name) => name === 'r1.json'), true);
});


===== FILE: test/store.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appendRaw } from '../src/store.js';
import { normalizeSignal } from '../src/sources/normalize.js';

test('raw store is append-only and updates source provenance references', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-raw-'));
  const signal = normalizeSignal({ source_url: 'https://example.com/item', source_id: 'fixture', source_type: 'official', body: 'same body' });
  const first = await appendRaw(root, signal, signal.body);
  const second = await appendRaw(root, signal, signal.body);
  assert.notEqual(first.raw_id, second.raw_id);
  assert.equal(first.source_provenance.raw_ref, first.raw_ref);
  assert.equal(first.source_provenance.text_ref, first.text_ref);
  assert.equal((await fs.readdir(path.join(root, 'data', 'raw'))).length, 4);
});


===== FILE: test/url.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { assertSafeUrl, assertSafeUrlResolved, resolveSafeUrl, canonicalizeUrl, canonicalKey, checkRedirectChain } from '../src/security/url.js';

test('canonicalizeUrl removes tracking params, hash, and sorts params', () => {
  assert.equal(canonicalizeUrl('HTTPS://Example.COM/a?utm_source=x&b=2&a=1#frag'), 'https://example.com/a?a=1&b=2');
  assert.equal(canonicalizeUrl('https://example.com/a?b=2&a=1&utm_campaign=x'), 'https://example.com/a?a=1&b=2');
  assert.match(canonicalKey('https://example.com/a?utm_source=x'), /^[a-f0-9]{64}$/);
});

test('SSRF gate rejects local, private, credentials, and non-http URLs', () => {
  for (const value of ['http://localhost/a', 'http://127.0.0.1/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'file:///etc/passwd', 'https://user:pass@example.com']) {
    assert.throws(() => assertSafeUrl(value), { code: 'BLOCKED_URL' });
  }
  assert.doesNotThrow(() => assertSafeUrl('https://example.com/public'));
});

test('redirect chains re-check every URL and enforce hop limit', () => {
  assert.throws(() => checkRedirectChain(['https://example.com', 'http://127.0.0.1']), { code: 'BLOCKED_URL' });
  assert.throws(() => checkRedirectChain(['https://example.com', 'https://example.org', 'https://example.net'], { maxRedirects: 1 }), { code: 'BLOCKED_URL' });
});

test('IPv6 embedded private IPv4 and special forms are blocked', () => {
  for (const value of [
    'http://[::127.0.0.1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[2002:7f00:1::]/',
    'http://[2001:0:0:0:0:1234:80ff:fffe]/',
    'http://[64:ff9b::7f00:1]/',
    'http://[ff02::1]/',
     'http://[2001:db8::1]/',
     'http://[2001:10::1]/',
     'http://[2001:20::1]/',
     'http://[2001:2::1]/',
     'http://[100::1]/'
  ]) assert.throws(() => assertSafeUrl(value), { code: 'BLOCKED_URL' });
  assert.doesNotThrow(() => assertSafeUrl('http://[2002:0808:0808::]/'));
});

test('DNS resolution is fail-closed for malformed, empty, and mixed answers', async () => {
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [] }),
    { code: 'DNS_RESOLUTION_FAILED' }
  );
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: 'not-an-ip', family: 4 }] }),
    { code: 'DNS_RESOLUTION_FAILED' }
  );
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '93.184.216.34', family: 9 }] }),
    { code: 'DNS_RESOLUTION_FAILED' }
  );
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '2001:db8::1', family: 6 }, { address: '192.168.1.1', family: 4 }] }),
    { code: 'BLOCKED_URL' }
  );
});

test('safe DNS resolution exposes validated answers but does not claim transport pinning', async () => {
  let options;
  const resolved = await resolveSafeUrl('https://public.example/feed', {
    lookup: async (_host, passedOptions) => { options = passedOptions; return [{ address: '93.184.216.34', family: 4 }]; }
  });
  assert.deepEqual(resolved.addresses, ['93.184.216.34']);
  assert.deepEqual(options, { all: true, verbatim: true });
});
