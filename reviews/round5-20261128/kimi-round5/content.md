AUDIT_VERDICT: **BLOCKED**

CONFIDENCE: **medium**。对下列阻断项的静态控制流判断置信度较高，冻结源码足以给出确定性复现路径；但未独立执行测试，材料不含 `data/`、原始测试输出或崩溃现场，因此真实网络、真实 LLM、多进程时序和崩溃恢复均为 `PARTIAL/UNKNOWN`。

## EXECUTIVE_SUMMARY

1. Round4 逐项结论：**R4-1、R4-4、R4-5、R4-6 尚未完全闭合；R4-2 已在代码层闭合；R4-3、R4-7、R4-8、R4-9 为部分闭合**。因此不能仅因 Lead 声明本地回归通过而放行。
2. **R4-5 仍可复现**：`src/merge.js` 会把多个“各自内部稳定、彼此之间仅靠标题连接”的稳定分量合并成同一个 independence group，并错误给出 `merge_confidence: high`，而不是 event-level `unknown`。
3. **R4-6 存在双向缺陷**：有效的 completed check result 虽能通过 `approvedCandidateIds()`，却仍被 `publishSnapshot()` 的原始 pending 检查拦截，完整 G6→发布路径走不通；同时空字符串、空对象、空数组又可被 `hasClosedChecks()` 当作非空结果。
4. **R4-4 只修复了父 feed `content_hash` 回退**：normal run 已不再走该回退，但 score/review/publication 仍信任候选携带的 hash，没有统一重算。审批后保留旧 `entry_hash`、替换标题或正文，仍可通过发布绑定。
5. **R4-1 仍有库级边界缺口**：未知 option 和 `strict=false` 发布旁路已移除，但 `completeReviewBinding()` 只比较相等性，不拒绝 `null`/缺失的 config/prompt/template 值，也不校验 binding schema；正常 CLI manifest 不受影响，直接库调用仍可接受“不完整但同值”的 binding。
6. partial event fail-closed、独立候选单独发布、UTC 日级 cap 账本、预算跨午夜 reservation 保留、owner token/PID/stale quarantine，以及 `link(2)` 不可变创建，均有明确代码修复；但同 run 重试、锁主存活、崩溃恢复和多进程不可变写入证据仍不完整。
7. DNS 代码注释已正确承认 preflight 不是 pinning，但实际传输仍重新解析域名，rebinding/TOCTOU 风险未消除。另有批次外部取消不上抛、DNS preflight 不受单 URL/batch deadline 取消约束的问题。
8. Lead 验收记录只能视为声明：文内同时出现 `47/47`、`46/46`、`11/11`、`10/10`，且引用的 `/tmp/qx-round5-validation.json` 未冻结。真实四路公网、真实 LLM、真实人工 G6 和崩溃恢复均不能标记为已验收。

## GATE_TABLE

| Gate | Verdict | 当前证据路径/函数 | 理由 | 最小补强 |
|---|---|---|---|---|
| G1 配置/run 锁定 | PARTIAL | `src/config.js:loadConfig/createRunManifest`；`src/index.js:runOnce` | 正常 run 具有 config/rubric/template/profile/rules hash，started manifest 先落盘；但真实 run manifest 未冻结，库级 null binding 缺口见 G8 | 校验 binding schema 及所有版本字段为非空字符串；独立检查真实 run manifest |
| G2 失败隔离/批次取消 | **FAIL** | `src/index.js:collectWithDeadline`；`src/sources/fetch.js:fetchPublic` | 单源 HTTP 失败隔离方向正确；但外部 abort 可只返回 CANCELLED signal 而不上抛批次取消，DNS 等待也不可被 deadline/abort 中断 | 外部取消在所有 adapter settle 后抛 `CANCELLED`；给 DNS preflight 加 deadline/abort，并增加慢 DNS 测试 |
| G3 安全 URL | PARTIAL | `src/security/url.js`；`src/sources/fetch.js` 每跳 manual redirect | 逐跳复查、私网/特殊 IPv6、混合 DNS 答案 fail-closed 有代码和测试源码；传输级 rebinding 未解决，IPv4 documentation 等边界仍不完整 | 使用validated-address transport pinning 或受控 egress；补齐特殊地址矩阵和真实 rebinding 测试 |
| G4 正文完整性/GBK | PARTIAL | `fetch.js:readLimitedBody/charsetFrom/decode`；`test/fetch.test.js`、`test/p2-regression.test.js` | GBK→GB18030、raw/text hash 分离、脚注/代码文本有夹具覆盖；均属 stub/fixture，公网编码与复杂 XML 尚未验收 | 使用已知字节答案的独立样本及真实四路 smoke；保留截断不得发布的回归 |
| G5 来源独立性 | **FAIL** | `src/merge.js:stablePeer/stableGroup/eventIndependenceGroup` | 单一 title-only 成员场景已修复，但多个稳定分量经标题传递连接时仍被合并为一个 stable group | 按稳定边计算连通分量；标题边不得传递 stable group，混合事件必须为 `unknown` |
| G6 按需检查/人工闭合 | **FAIL** | `src/reviews.js:hasClosedChecks/resolvedChecks`；`src/snapshot.js:reviewed` 过滤器 | check_id/template 匹配已加入；但有效闭合不能完整发布，空结果又可被授权层接受 | 统一 review-aware pending 判定；定义非空 result schema，并做完整 review→publish 测试 |
| G7 预算严守 | PARTIAL | `src/scoring/budget.js`；`src/scoring/score.js`；`test/scoring.test.js` | 双调用前预留 2 次、失败不退款、跨午夜保留 token、多进程锁及活 owner 检查均有代码；真实模型对账、owner 崩溃和长操作 heartbeat 未验收 | 真实 LLM 调用数对账；kill-owner、跨午夜并发 reserve/settle、长心跳延迟故障注入 |
| G8 人工核读隔离/发布 cap | **FAIL** | `src/reviews.js`；`src/snapshot.js:publishSnapshot` | partial event 与独立候选处理正确，日级 cap 设计基本闭合；但 hash 可不重算、binding 可接受 null 同值，G6 完整路径亦受阻 | 关闭 B1–B5；补同 run 幂等、活锁、重复写和真实人工发布验证 |
| G9 raw/publication 不可变 | PARTIAL | `src/util.js:atomicWrite`；`src/store.js:appendRaw`；`src/snapshot.js:writeImmutableJson/Text` | hard-link 创建消除了目的地检查后再写入的典型 TOCTOU；raw 只增不改方向正确。JSON 重试只核对 run_id/content_hash，多进程同文件及崩溃恢复无证据 | 校验完整不可变有效载荷；补同文件多进程、JSON 篡改及各写入阶段 kill 测试 |

## PROVENANCE_FINDINGS

- `appendRaw()` 使用随机 raw id 和不可变写入，重复抓取不会覆盖旧 raw/text/meta；这部分代码修复明确。
- feed/API entry 的 `content_hash` 仍可表示父响应哈希，但 `candidateHash()`、score 和 fixture/CLI review 已不再回退到它；entry 派生 hash 的方向正确。
- `entryHashFor()` 会优先信任输入已有的 `entry_hash`，score/review/publication 又继续信任该值。当前机制证明的是“review 与调用方传入的 hash 字符串相同”，不是“review 与当前发布内容重新计算出的 hash 相同”。
- 四路适配器测试均为本地响应回放，不能证明公网可用、默认查询窗口正确、限流退避有效或真实 provenance 字段完整。
- 当前 publication、raw manifest 和 Lead 所称临时 root 均未包含在冻结材料中，其状态为 `UNKNOWN`。
- Lead 的测试数量表述不一致；没有原始 stdout/stderr 和退出码证据，本复审不采信“全部测试通过”为独立运行事实。

## CONFIDENCE_FINDINGS

- `fact_confidence`、`news_importance`、`interest_score` 和盲化分数保持分离，未发现的代码路径会仅因 `source_rating=S` 或高兴趣分提升事实可信度。
- `src/merge.js` 的多稳定分量缺陷会错误提升事件为稳定、高置信合并，直接影响证据独立性，属于交付阻断。
- `score_failed`、failed/partial fetch、无分数且无显式 `unscored_reason` 的候选，在发布过滤器中仍被排除；未发现这些状态借 pure-list 路径直接绕过。
- G6 当前主要表现为**过度阻断真实闭合路径**，同时授权函数又存在空结果判定过宽；两者必须一起修复，不能只放开 pending 过滤器。

## SECURITY_FINDINGS

- **CRITICAL**：冻结材料中未建立新的 CRITICAL  finding。
- **HIGH — DNS rebinding/TOCTOU**：`resolveSafeUrl()` 返回的地址没有用于实际连接，`fetch()` 可再次解析 hostname。代码注释已承认，但风险本身仍存在。
- **HIGH — 审批后内容替换**：见 B3。保留旧 hash 即可让修改后的内容继续使用原 review 授权。
- **MEDIUM — 库级 binding 完整性不足**：见 B4；正常 CLI 路径不直接受影响，但“所有 publication 入口强制完整 binding”的要求尚未满足。
- **MEDIUM — 批次取消与 DNS  deadline**：慢 DNS 可令批次等待超过配置 deadline，外部取消也可能被降级成普通失败项。
- **MEDIUM — publication heartbeat 竞态风险**：`withPublicationLock()` 没有序列化并等待最后一次 heartbeat；延迟 I/O 下需证明旧 heartbeat 不会在 token 检查/锁释放后写入新锁。
- **LOW — 特殊地址覆盖不完整**：IPv4 TEST-NET/documentation 段未覆盖；NAT64 检查只覆盖 well-known `/96`，不应宣称覆盖所有 NAT64 前缀。README 的“防止 DNS rebinding”措辞也应改为“抓取前 preflight，仍有传输级剩余风险”。

## BUGS_AND_FIXES

| ID / severity | file/function | failure mode 与最短复现路径 | minimal fix | regression test |
|---|---|---|---|---|
| **B1 HIGH** | `src/merge.js:stablePeer/stableGroup` | **R4-5 最短复现**：A/B 使用同一 arXiv URL，C/D 使用另一个相同 canonical URL，四条标题和日期相同。A/B 稳定合并，C 经标题入组，D 经 C 的 URL 入组；此时四个 `stablePeer` 都为真，代码把全部 key 放进一个 `stableGroup`，`allStable=true`，事件不再标 `unknown` | 以 stable identifier/canonical URL 为边计算连通分量；各分量独立成组，标题连接不得传递组成员；任何标题连接的事件标 `unknown/low` | 上述四成员用例；断言 A/B 与 C/D 不共享组、event 为 `unknown`，跨分量 relation 不为 supports |
| **B2 HIGH** | `src/snapshot.js:reviewed`；`src/reviews.js:hasClosedChecks` | **R4-6 最短复现**：复用现有 completed-check 测试中的候选和 review。`approvedCandidateIds()` 可返回该 ID，但 `publishSnapshot()` 先执行 `hasPendingChecks(candidate)`，仍将其剔除并抛 `NoPublishedSnapshotError` | 在发布过滤器中使用对应 review 的 `resolvedChecks/hasClosedChecks`，而不是只看原始 candidate；无效或缺失结果继续 fail-closed | 完整 pending→同 ID/同 template/非空 completed result→publish；另测错误结果仍不发布 |
| **B3 HIGH** | `src/index.js:entryHashFor`；`src/reviews.js:candidateHash`；`src/snapshot.js` | **R4-4 最短复现**：有效审批后保持 candidate_id 和 entry_hash 不变，修改 title/summary/source_url 再调用发布；没有任何统一重算，旧 review 仍匹配 | 将规范 entry-hash 计算放到共享模块；normalize/score/review/publication 全部重算并拒绝预置 hash 不一致，要求 entry/candidate hash 同时存在且一致 | 审批后逐项篡改标题、正文、URL；同一 feed 两 entry 的 review 不得互换；不得使用父 content_hash |
| **B4 MEDIUM** | `src/snapshot.js:completeReviewBinding` | run/config/prompt/template 全部为 `null` 时，只要 manifest 与 binding 同为 null 即可通过；配合 `recordReview()` 的 null 默认值和有效 candidate hash，可形成库级发布授权。schema_version 也未校验 | 要求精确 schema、非空 run/config/prompt/template 字符串及两个 require 标志；拒绝 null/缺失值 | null、空字符串、缺字段、错误 schema、跨 run/config/template 矩阵 |
| **B5 MEDIUM** | `src/reviews.js:hasClosedChecks` | 仅排除 `result == null`；`''`、`{}`、`[]` 均被接受。当前 B2 会挡住其完整发布，但授权函数已可错误返回 approved，修复 B2 时必须同步关闭 | 为每类 check 定义结果 schema，至少拒绝空白字符串及空数组/对象，并要求明确的完成状态 | 空值、pending 状态、错误 check_id、缺失/不兼容 template_version 均不得闭合 |
| **B6 MEDIUM** | `src/index.js:collectWithDeadline`；`src/sources/fetch.js` DNS preflight | 对已 aborted 的 external signal，arxiv 类适配器可返回 CANCELLED SignalItem，`deadlineFired` 又为 false，函数正常返回而非上抛批次取消；DNS await 也没有 signal/timeout | 显式记录外部取消并在 settle 后上抛；将 DNS 纳入每跳剩余 deadline，DNS 返回后再次检查取消和剩余时间 | 预先 abort、抓取中 abort、永不返回的 lookup、DNS 超过 batch deadline；不得遗留后续 fetch |
| **B7 MEDIUM** | `src/snapshot.js:writeImmutableJson` | 同 run JSON 被篡改但保留原 `run_id/content_hash` 时，重试会接受 existing 文件；与现有 Markdown 篡改测试不同，JSON 其他字段和 items 并未比较 | 重算 existing items/events 的 content hash，并比较全部不可变有效载荷；timestamp 等易变字段单独处理 | 篡改 items/config/evidence_status 但保留 hash；同 run 多进程相同/不同 payload |
| **B8 MEDIUM** | `src/snapshot.js:withPublicationLock` | heartbeat timer 的写操作未串链、未在 finally 等待。延迟 heartbeat 与释放/新 owner 获取之间是否存在旧 owner 回写，当前代码和测试不能证明安全；此项为代码风险，未宣称已运行复现 | 串行化 heartbeat，释放前等待全部在途写结束；迟到的写不得重建锁目录或覆盖新 owner | 注入延迟 heartbeat、长 critical section、锁主存活和 kill-owner，持续断言 cap≤5 且无活锁误删 |
| **B9 LOW** | `src/security/url.js:isPrivateIPv4/isPrivateIPv6`；README | IPv4 documentation 段等未覆盖；README 对 preflight 的表述强于实际保证 | 明确特殊地址策略并补齐清单；文档区分 preflight、pinning 和受控 egress | IPv4/IPv6 特殊用途已知答案表及每个重定向跳的同类用例 |

## TEST_PLAN

1. **独立基线复跑**：由审计方保存冻结基线的语法检查、完整测试原始输出和退出码，核对 Lead 的数量矛盾；新增 B1–B7 定向回归。现有测试源码不视为本复审已执行。
2. **真实四路网络**：分别访问 arXiv、bioRxiv、GitHub Releases、官方 RSS/ATOM，核验时间窗口、entry 数量、raw/entry hash、20 秒超时、8 URL/3 并发、逐跳 redirect、限字节、GBK 和失败隔离。fixture 回放不能替代此项。
3. **受控 SSRF/rebinding**：让 preflight 返回公网地址、实际连接阶段返回私网地址，验证最终 peer 被阻断；另测慢 DNS、每跳 rebinding、IPv4/IPv6 特殊地址。若采用受控 egress，应同时验证代理策略确实生效。
4. **真实 LLM 与预算对账**：使用配置的真实模型执行双采样、畸形 JSON、第一次成功第二次失败、超时/传输失败、21 条以上候选的 40 次上限；以提供方调用记录对账 reserved/consumed。补跨午夜 reserve/settle 和多进程竞争。
5. **publication/budget 多进程与崩溃恢复**：验证同 run 重试不重复计数、不同 run 不超过日级 5 条、活锁不被误删、死锁可 quarantine；在 owner.json、reservation、snapshot JSON、Markdown、ledger、pointer 各阶段 kill 进程并检查恢复。
6. **多进程 immutable**：多个进程同时写同一 run 的相同和不同 payload；分别篡改 JSON 与 Markdown；确认不会出现两个 winner、静默接受内容冲突或 pointer 指向半写快照。
7. **真实 G6 人工核读**：由真实核读人完成 check，验证同 check_id、兼容 template、非空结果能从候选持久化记录走到最终 publication；同时验证空结果、未评分隐式项、`score_failed`、fetch failed、partial event 均不能发布，事件外独立候选仍可发布。
8. **已知答案证据独立性**：加入 B1 四成员样本及单一 title-only 成员样本，检查 member/event independence、relation 和 merge_confidence，不只检查 event 数量。

FINAL_DECISION: **不允许 P2 进入正式交付。**