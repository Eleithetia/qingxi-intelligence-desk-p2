# 晴汐情报台 P2 本地九门禁验收矩阵

- 审计轮次：round1-20261128
- 审计性质：只读代码/产物审计；本轮未修改 `src/`，未重新执行会写入 `data/` 的 `run`。
- 审计根目录：`/root/workspace/pw/情报台/`
- 冻结材料：`reviews/round1-20261128/freeze.txt`，`file_count=59`，`material_sha256=6a88fbd39b8b6a8d3f340e6d6b6f0182b96317bef2c629275f8b2b2c1e715239`。
- 规格事实源：`gpt-任务书-P2实现-20261126.md`；旧立项方案与其冲突处按该任务书执行。
- 本地命令证据：`npm test` 结果为 13 passed / 0 failed；`node src/index.js status` 返回 Node `v24.22.1`、`llm_state=missing`、预算 `0/40`、当前发布 2 条；`node src/index.js brief` 能读出当前快照，但两条均为“未评分”。

## 1. 总结裁决

**总裁决：BLOCKED（不能宣称 P2 验收通过）。**

离线固定夹具的基本链路和 13 个单测均通过，配置哈希、原始落盘、确定性合并、审批后发布等骨架可见；但 G6 完全没有实现，G2/G3/G4/G5/G7/G8/G9 仍有明确缺口，且当前运行是 `mode=fixture`、无 LLM key，不能替代真实公开信源流程。特别是：

1. CLI `status` 只有 `missing/configured` 两态，未实现任务书要求的 `missing/misconfigured/available` 三态。
2. 适配器派生条目的 `source_provenance`/`provenance` 可能继承 feed/API 父记录，而不是重建为条目 URL；冻结发布物还显示 legacy `provenance.raw_ref/text_ref` 为 `null`。
3. 事实可信度、新闻重要性、兴趣/研究解释字段被分开保存，但人工审批并不填写或校验这些轴；产物可以同时出现 `evidence_status=reviewed`、`fact_confidence=unknown`、`fact_credibility=provisional`、`news_importance=unknown`。
4. 没有防偏见实测（带/不带来源名的绝对分差）、预算触顶实测、DNS rebinding/压缩炸弹/批次总时限测试，也没有倒数第二步日志。

## 2. 九门禁矩阵

状态含义：PASS = 代码与冻结证据已满足当前门禁的主体要求；PARTIAL = 有可运行骨架/局部证据，但存在未覆盖的硬缺口；BLOCKED = 当前没有实现或无法完成门禁。

| 门禁 | 状态 | 当前证据 | 缺口 | 应补测试/验收动作 |
|---|---|---|---|---|
| G1 配置版本锁定 | **PASS** | `src/config.js:4-29` 一次性读取 profile/rules/sources/methodology/rubric 并计算 `configHash`；`src/config.js:32-49` 将 config/rules/methodology/rubric/profile/source 版本写入 run manifest；`src/index.js:16-20,34-52` 同一轮只使用已加载配置。冻结 manifest `data/candidates/run-20261128050632_d4d79651.manifest.json:2-33` 与发布物 `data/publications/20261128050632_d4d79651.json:2-11` 的 run/config/methodology/prompt/profile/rules 元数据一致。 | 没有中途修改配置、相同 run_id 冲突、并发运行的负测；candidate 本身只带 prompt_version，不带完整 config_hash。 | 增加 `config-lock.test.js`：抓取/评分中途改写 config，断言本轮不混新规则；相同 run_id 不得覆盖旧 manifest；发布物和每个候选的版本元数据必须可追溯到同一 run。 |
| G2 抓取失败隔离 | **PARTIAL** | `src/sources/fetch.js:6-24` 定义失败码和单项失败记录；`src/sources/fetch.js:48-80` 对 URL、超时、HTTP/认证/限流/重定向/空响应/截断进行单项返回；`src/sources/adapters.js:15-16,25-27,35-40,48-51` 会把失败 SignalItem 放回批次；`src/index.js:26-28` 对配置/写入/安全异常保持上抛。 | 没有批次总时限；`manifest.limits` 的 `max_urls=8`、`concurrency=3` 没有在全局调度器中实施，适配器多路循环可超出全局请求上限且实际串行；没有 CANCELLED、DECODE_FAILED 等完整失败矩阵；只对响应头阶段设置 timeout，正文读取可继续悬挂（见 G3）。冻结 run 是 fixture，不证明真实失败隔离。 | 混合 timeout/HTTP/auth/429/decode/empty/truncated/blocked/cancelled 与一个成功项，断言批次继续；加入批次 deadline、全局 8 URL/并发 3 负测；配置损坏、路径逃逸、安全错误、写入失败、预算损坏必须非零上抛。 |
| G3 安全 URL 控制 | **PARTIAL** | `src/security/url.js:30-43` 仅允许 HTTP(S)、拒凭据、localhost/local/internal、字面量私网/特殊 IPv4/IPv6；`src/security/url.js:53-77` 去跟踪参数并对 redirect chain 逐跳重查/限跳；`src/sources/fetch.js:47-64` 初始 URL 和每次重定向均调用 `assertSafeUrl`；`test/url.test.js:11-20` 覆盖本地、私网、file、凭据和 redirect hop。 | DNS 主机名不解析、不检查解析结果，无法防 DNS rebinding/域名解析到私网；README 已明确该限制（`README.md:68-74`）。`src/sources/fetch.js:52-60` 在收到响应头后清除 timer，`readLimitedBody` 的正文读取没有独立总时限；没有显式响应压缩/压缩炸弹测试。 | mock DNS 解析到 loopback/私网及 rebinding；覆盖 IPv4 十进制/十六进制、IPv6 mapped/special、重定向到私网；模拟 body 永不结束、gzip/超大解压体，断言在总时限和字节上限内终止且不落盘。 |
| G4 正文完整性 | **PARTIAL** | `src/sources/fetch.js:8-18` 实现 header→前 2048 字节 meta→UTF-8、gb2312→gbk/gb18030；`src/sources/normalize.js:4-8,19-32` 保留任务书列出的 19 个 SignalItem 字段并记录 `truncated/original_chars/skip_reason`；`test/fetch.test.js:5-20` 覆盖 GBK header 和截断；`src/sources/adapters.js:67-89` 保留论文标识/版本或 GitHub release metadata。 | 抓取后 `fetchPublic` 已将 HTML 去标签/去 script/style（`src/sources/fetch.js:76-78`），`runOnce` 再以清洗后的 `signal.body` 写 raw（`src/index.js:29-30`），因此 raw 不一定是原始响应，且 `content_hash` 是清洗前 body 的 hash，可能与 raw 文本内容不一致；没有 meta charset、脚注、code block、富文本边界回归。 | 增加 header/meta/default 三路 charset、GBK、脚注/code block、HTML 原文 hash 对齐测试；断言 raw bytes/hash/text_ref 一致；验证 DOI/arXiv ID/version、GitHub commit/tag 在每个派生条目上均可追溯。 |
| G5 来源独立性 | **PARTIAL** | `src/merge.js:4-15,23-42` 用 DOI/arXiv/GitHub identity、规范 URL、标题 token/date 的确定性规则合并；不调用 LLM；`src/merge.js:44-56` 生成 event/independence_group、保留 source ratings；`test/merge.test.js:5-23` 与冻结 evidence `data/evidence/event_5a14e60d49a05031.json:600-898` 证明 arXiv+GitHub 合为一个事件、两个来源保留。 | `relation` 在 `src/merge.js:52` 永远写 `context_only`，没有 supports/contradicts 的生成或输入契约；无法确认独立性时没有显式 `unknown` 独立性状态，所有 group 都生成哈希 ID；没有同源转载、标题相似误合并、型号冲突和不相关跨源负测。 | 增加 supports/contradicts/context_only 三分关系测试；同源转载、相同标题不同事件、日期窗口边界、型号冲突、无法判定独立性必须标 unknown；验证 arXiv/GitHub/官方/B站（若夹具存在）只计一份事件证据。 |
| G6 检查项按需触发 | **BLOCKED** | `src/` 中没有 `concept_history`、`counterfactual`、`setting_audit` 的实现、触发器、结果 schema 或持久化路径；grep 仅找到 review 的 `method_tags`/`alternative_explanations`，不构成按需检查。 | 三类检查完全缺失，不能证明命中时触发、非命中时不触发、结果留痕。 | 实现并增加 `checks.test.js`：概念史仅对相关术语/政策/社科/AI触发，反事实仅对因果研究触发，设定审计仅对历史推演/创作设定触发；记录触发理由、模板版本、结果、失败状态，非命中不得全量调用。 |
| G7 预算严守 | **PARTIAL** | `src/scoring/budget.js:4-11,17-27` 有进程内队列、每日状态和预算上限；`src/scoring/budget.js:30-57` 调用前预留、原子写、settle 不退款；`src/scoring/score.js:49-68` 双采样一次性预留 2 次、任一失败记 `score_failed`，缺 key 不预留；`test/scoring.test.js:27-42` 覆盖 missing 不扣预算和双采样 2 次；`config/rules.md:7` 声明 40 次上限。 | 队列是进程内 `Map`，多进程/多 worker 共享 `budget.json` 时没有文件锁或 CAS，可能超卖；没有触顶第 41 次、账本损坏、跨日、并发多进程实测；触顶后的“纯列表”仅由候选未评分实现，未有专门验收证据。`status` 也不能反映上次 transport 失败的 misconfigured。 | 并发进程预留 40/41 次，断言最多 40；损坏 JSON 必须 fatal；跨日重置；transport 失败仍计费；触顶后零网络调用且只保留列表；增加 status/LLM 三态测试。 |
| G8 人工核读隔离 | **PARTIAL** | `src/reviews.js:5-21` 只允许 approve/reject/stale 且要求 candidate_id/reviewer；`src/snapshot.js:10-13` 只把 approved candidate 纳入 items；`src/snapshot.js:17-43` 合并事件时保留 review 字段；`test/snapshot.test.js:10-26` 证明未核读 candidate 不进入 items、合并事件只出一条；冻结 publication `data/publications/20261128050632_d4d79651.json:129-140` 有 approve review。 | `run --approve all` 会由 CLI 直接批量写 `reviewed_by=cli`（`src/index.js:46-47`），未区分 fixture 模式与真实人工审批；snapshot 的 `events` 字段仍写入完整未审批 events，即使 `items` 已过滤；没有 schema/字段一致性校验，审批可标 reviewed 但事实仍 unverified；发布流程没有显式“tmp→校验→提交”的校验阶段。 | 真实模式禁止 `--approve all`；混合已审/未审事件时断言快照任何可供 brief 的部分均不泄露未审候选；审批必须校验 reviewer/evidence/三层判断字段；注入 JSON 校验失败、写入中断、指针切换失败，确认旧 current 保持可读。 |
| G9 原始资料不可变 | **PARTIAL** | `src/store.js:18-37` 对存储 ID 做路径安全检查，raw 文本/元数据均 `overwrite:false`；`src/util.js:39-60` 使用同目录临时文件、fsync、rename；`test/store.test.js:9-18` 证明同 URL 重抓生成两个 raw ID/四个文件；`README.md:39-43` 声明 raw 只增不改。 | raw 的输入来自清洗后的 `signal.body`（见 G4），不是原始响应字节；相应 `content_hash` 可能与实际 raw 不匹配。没有模拟 text 已写、meta 未写、重复 ID、崩溃恢复和跨进程同时写入。 | 加入原始 HTML/二进制 hash 对齐、重抓同 URL 内容不可覆盖、写入中断恢复、重复 raw_id 拒绝、路径逃逸和并发写入测试；断言 orphan/partial 文件不会被 current/publication 引用。 |

## 3. 三项特别复核

### 3.1 `status` 的 LLM 三态：PARTIAL

实现层的评分器三态基本存在：

- `src/scoring/score.js:17-24`：无 key 为 `missing`，非法 endpoint 为 `misconfigured`，否则为 `available`。
- `src/scoring/score.js:26-45`：transport 异常标记 `LLM_TRANSPORT_FAILED`；HTTP 非 2xx 也按 transport failure 处理。
- `src/scoring/score.js:53-65`：缺 key/非法配置分别写 skip reason；传输失败返回 `llm_state=misconfigured` 并记录 `score_failed`。

但健康检查不满足任务书三态：`src/index.js:59-60` 只按环境变量是否存在输出 `llm_state: configured` 或 `missing`，从不校验 endpoint，也不会显示最近一次 transport 失败后的 `misconfigured`。本地 `status.json:1-12` 只能证明 `missing` 分支。应增加可注入 transport 探测/持久化状态，并让 status 严格只输出 `missing/misconfigured/available` 三值。

### 3.2 适配器 provenance：PARTIAL

- `src/sources/normalize.js:35-50` 同时建立 `source_provenance` 和 legacy `provenance`。
- `src/sources/adapters.js:67-72` 的 Atom parser、`75-81` 的 biorXiv parser、`84-89` 的 GitHub parser 都先 `...signal` 再覆盖条目 URL。父级 `signal` 已带 `source_provenance`/`provenance` 时，这两个嵌套对象不会随条目 URL 自动重建，可能仍指向 feed/API URL。
- GitHub parser只把 `repo/tag/commit` 放到 `metadata`（`src/sources/adapters.js:88`），没有明确写入每个条目的 provenance `identifier/version`。
- 冻结 publication 中 `source_provenance` 的 raw/text refs 已有值（`data/publications/20261128050632_d4d79651.json:38-50`），但同一条目的 legacy `provenance.raw_ref/text_ref` 仍是 null（`:52-59`），说明两套 provenance 已发生不一致。

应统一一个 provenance 事实结构，或在每次 adapter 派生条目后重新生成两套兼容字段；增加每路适配器的 feed/API response fixture，逐条断言 source_id/source_type/publisher/source_url/final_url/fetched_at/raw_ref/text_ref/content_hash/identifier/version/source_rating。

### 3.3 事实置信度三轴/三层分离：PARTIAL

方法论要求见 `config/methodology.md:3-12`：事实可信度、新闻重要性、研究解释分开，发布保留 method_tags/perspective_note/alternative_explanations/evidence_status/reviewed_by/reviewed_at。代码结构上也有分离：

- `src/sources/normalize.js:50-62` 分别保留 `fact_confidence`、`fact_credibility`、`news_importance`、`interest_score/interest_relevance`、解释和核读字段。
- `src/scoring/prompt.js:5-22` 的盲化输入不含 source rating/旧分数/tags；`src/scoring/score.js:53-68` 不把评分结果写成事实可信度。
- `src/snapshot.js:29-39` 保留 independence_group 和 review 的解释字段。

但这只是字段层分离，没有轴值的生成/核验/升级流程：

- `src/reviews.js:5-10` 的 `recordReview` 只校验 decision/reviewer，未要求事实证据、新闻重要性、研究框架或替代解释。
- `src/snapshot.js:33-43` 直接复制 review 字段，不校验三个判断轴之间的独立性和完整性。
- 冻结发布物 `data/publications/20261128050632_d4d79651.json:60-98` 同时显示 `fact_confidence.level=unknown`、`verification_level=unverified`、`fact_credibility.status=provisional`、`news_importance.level=unknown`、`interest_relevance.status=unassessed`，却已 `evidence_status=reviewed`、`reviewed_by=cli`；这可以作为“结构未合并”的证据，但不能作为事实已核验的证据。

应增加轴值/状态契约：source_rating 只能说明来源属性，不能自动提升 fact_confidence；review 必须分别记录事实证据、新闻重要性依据、研究解释框架/替代解释；publication/brief 不得把 blind score 或 source rating 渲染成事实可信度。

## 4. 四条自查矩阵

| 自查 | 状态 | 已有证据 | 缺口与补做 |
|---|---|---|---|
| A. 看硬数（行数/测试数/日志） | **PARTIAL** | `npm test` 实测 13 pass / 0 fail；冻结 manifest `:30-33` 为 3 signals / 3 candidates / 2 events；`status` 显示 Node v24.22.1 与预算 0/40。 | 没有持久化 source/test LOC 汇总、每阶段日志、失败码/耗时、预算调用事件；应保存一份不含 secret 的硬数报告及 run log。 |
| B. 翻倒数第二步日志 | **BLOCKED** | 当前只有 manifest、candidate/evidence/review/publication 文件，没有抓取→评分→合并→审批→快照指针切换的阶段日志。 | 必须记录并检查 pointer switch 前最后一条日志，至少包含 review gate、budget settle、hash 校验、snapshot 临时文件/原子 rename；不能只看最终 `status=completed`。 |
| C. 已知答案小样本回放 | **PARTIAL** | `test/fixtures/signals.json:1-70` 有 3 条固定信号；`test/merge.test.js`、`test/normalize.test.js`、`test/scoring.test.js` 覆盖规范化、合并、盲化和评分 JSON 契约；冻结 run 产出 2 个 event。 | LLM key 缺失，只有 `score_failed/未评分`，没有五轴分数或防偏见实测；没有固定 expected artifact/hash 清单。应补一份可重复回放断言（规范 URL、事件数、失败码、review 状态、snapshot ID）以及带/不带来源名的绝对分差口径，任务书要求偏差先定义再测。 |
| D. 中间物落盘 | **PARTIAL** | 冻结目录有 `data/raw`、`candidates`、`evidence`、`reviews`、`publications`；候选带 raw/text refs，publication 带 run/config/prompt/rules 元数据；`data/publications/current.json:1-7` 有 current 指针。 | 当前冻结目录没有 `budget.json` 和阶段日志；raw/provenance 双字段 refs 不一致；未证明崩溃后旧 current 保持可读。应把 budget、run log、校验报告和每阶段 refs/hash 纳入审计包，并做 crash injection。 |

## 5. 安全、预算、快照强制复核

### 安全

- **已具备**：scheme/credentials/字面量本地地址拦截、逐跳 redirect 检查、参数规范化、字节上限、认证不存 cookie 的代码路径。
- **未通过项**：DNS 解析私网与 rebinding 防护缺失；正文阶段 timeout 缺失；没有压缩炸弹/出站代理/真实网络负测。不得把 `README.md:73` 的已知限制当作生产安全通过。
- **必须补**：DNS mock、redirect-to-private、IPv4/IPv6 特殊地址、body hang、压缩体、外部内容提示注入不能改 rules/rubric/review/budget 的负测；所有配置/预算/审批/发布审计失败应 fatal。

### 预算

- **已具备**：每条候选预留 2 次，settle 不退款；missing 不调用预算；默认上限 40；临时文件+rename。
- **未通过项**：预算队列仅进程内，跨进程可能超卖；没有 40/41 并发实测；`status` 没有 misconfigured；冻结 run 因 missing key 未产生预算账本。
- **必须补**：多进程 reserve race、触顶零请求、transport failure 计费、ledger JSON 损坏 fatal、跨日重置、预算耗尽纯列表，以及 status 三态契约。

### 快照

- **已具备**：`src/snapshot.js:10-13` 先按 review approve 过滤；`:45-69` 写不可变 run 文件、Markdown 和 current pointer；`src/util.js:39-60` fsync+rename；冻结 current pointer 指向固定 run。
- **未通过项**：没有显式 schema/内容校验阶段，只有 atomic write；`events` 仍携带未审批成员；没有 crash injection 证明旧 current 不被污染；CLI `--approve all` 可能被误用于真实流程。
- **必须补**：校验失败/JSON 写入失败/Markdown 写入失败/pointer rename 失败的故障注入；旧 current 保持可读；publication 中任何面向 brief 的内容只来自已审批集合；无审批快照严格返回 `NO_PUBLISHED_SNAPSHOT`。

## 6. 当前不可验证或尚未满足的验收条件

1. 真实公开 arXiv/biorXiv/GitHub/RSS 流程：冻结 run 为 `mode=fixture`，没有 live network 证据。
2. LLM `available` 与 `misconfigured` 两个运行分支、双采样真实调用、错误模型名和 transport 失败后的健康状态。
3. 防偏见实测：同一材料带来源名/不带来源名的绝对分差口径和结果（任务书要求 `gpt-任务书-P2实现-20261126.md:108-115`）。
4. 每日预算触顶零超额调用，尤其是跨进程并发与账本损坏。
5. G6 三类按需检查完全没有实现/证据。
6. DNS rebinding、响应压缩炸弹、正文读取超时、批次总时限、完整失败码矩阵。
7. 适配器逐条 provenance 的 source URL/final URL/raw/text/hash/identifier/version 一致性。
8. 三层判断独立填充与人工核读后状态升级；当前仅证明字段存在，未证明判断流程。
9. 快照校验、崩溃恢复、旧 current 保持、未审 events 不泄漏。
10. 倒数第二步日志、预算账本和完整阶段中间物的审计留存。

## 7. 结论与放行条件

本地固定夹具适合证明“代码骨架可运行”：13 个单测通过、3 条 signal 形成 2 个 event、审批后生成 current snapshot，且不做定时推送/周报/B站主体/P3 UI/IMPORT HTTP。它不等于真实 P2 验收。

放行前至少必须：

- 关闭 G6 BLOCKED；
- 修复/测试 `status` 三态；
- 修复 adapter 派生条目 provenance 与 raw/text/hash 一致性；
- 明确并校验事实可信度、新闻重要性、研究解释三层字段；
- 完成真实源 smoke + 固定回放、防偏见、预算触顶、SSRF/DNS、失败隔离、snapshot crash 测试；
- 补齐四自查的日志、预算和中间物证据；
- 由 Kimi 独立审计、晴汐本地实测后再给最终通过结论。
