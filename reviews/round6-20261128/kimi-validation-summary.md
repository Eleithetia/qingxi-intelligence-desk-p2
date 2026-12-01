# 情报台 P2 Round6 Kimi 独立复审摘要

## 审计元数据

- 原文：`/root/workspace/pw/情报台/reviews/round6-20261128/kimi-round6/content.md`
- 元数据：`/root/workspace/pw/情报台/reviews/round6-20261128/kimi-round6/meta.json`
- 模型：`kimi-k3.1-pro-highspeed`
- HTTP：200，`finish=stop`
- 审计内容长度：14402 chars；reasoning：105153 chars
- `startedAt=2026-11-28T12:20:02.321Z`
- `finishedAt=2026-11-28T12:28:03.773Z`
- 冻结材料：51 files，237919 bytes
- `material_sha256=4b7a51d409330277b8dc7a093bbdd013c406aa52295694cfc32c5ecbac251c1f`

## 结论

- `AUDIT_VERDICT: BLOCKED`
- `CONFIDENCE: medium`
- `FINAL_DECISION: 不允许 P2 正式交付`

Kimi 认为 Round5 的多数定向问题已有明确代码修复，G5 stable-component merge 核心修复已闭合；但当前仍存在两条可直接穿过人工发布门禁的路径：审批后替换 `summary`/`body` 不一定改变 canonical hash，非终态或缺失状态的 G6 check result 可能关闭人工检查。此外 DNS preflight 与实际 transport 之间仍有 rebinding/TOCTOU 缺口。

## G1–G9

- **G1 发布门禁与 binding：PARTIAL**。`completeReviewBinding` 的 schema、非空版本和 manifest 匹配已较严格，未见 `strict=false`/`forceApprovedIds` 旁路；但 `assertEntryHash` 用 `.filter(Boolean)`，候选缺失 hash 可被静默接受，`latestReviews` 只强制 review hash，不强制候选自身带非空 hash。
- **G2 事件成员与 G6：FAIL**。`hasPendingChecks` 只识别 pending/pending_human_review；`in_progress`、`draft`、`failed` 或缺失 status 的非空 result 可能被当作关闭。`resolvedChecks` 还会把缺失 status 默认成 completed；调用方传 `events:[]` 时带 event_id 的已审批候选可能被当作独立候选发布。
- **G3 日级 cap：PARTIAL**。单快照/UTC 日级 cap、ledger、跨进程锁和同 run 正常重试存在；但 JSON 已写入、ledger 未写入时 kill，重试可能生成新 `published_at` 并因 immutable mismatch 无法恢复；`DAILY_PUBLISH_CAP` 可能被 `runOnce` 当作普通无快照吞掉。
- **G4 hash chain：FAIL**。共享 hash 已接入，但 `computeEntryHash` 使用 `text_body ?? body ?? summary`；正常候选同时有三者时，审批后只改 `summary`，hash 不变而 `renderSnapshot` 优先输出新 summary，旧 review 仍可发布。必须为实际发布内容定义唯一 canonical projection。
- **G5 merge independence：PASS**。stable identity/canonical URL 形成 stable component，title edge 只连接 event；跨 stable roots 的 event 为 unknown；GitHub 不同 release 的保护仍在。Kimi指出一个低严重度 evidence relation 字段接线问题：读取 `member.identity_key/member.canonical_url/member.identity_family`，而 prepared member 使用 `identity.key/canonicalUrl/identity.family`，导致稳定证据可能被标成 `context_only`，不会高估独立性。
- **G6 cancellation/DNS：PARTIAL**。batch abort、allSettled、DNS signal/deadline 和 cancellation/timeout 映射已有；但 validated DNS addresses 未用于实际连接，transport 可重新解析 hostname，仍有 DNS rebinding/TOCTOU；IPv4 special ranges 和 NAT64 覆盖仍不完整；README 口径需避免声称防 rebinding。
- **G7 budget lock：PARTIAL**。owner/PID/heartbeat/stale quarantine、跨午夜 reservation 和 rejection 处理已在；但 budget heartbeat 仍可能每次 interval 直接启动异步写，`heartbeatPending` 只等待最后一次，早期延迟写可能在释放后完成并回写新 owner 的锁目录。
- **G8 immutable/heartbeat：PARTIAL**。JSON/Markdown 完整 payload 校验、link(2)、publication heartbeat 串行链已有；但没有真实延迟 heartbeat、跨进程恢复和各阶段 kill 的冻结证据，JSON→Markdown→ledger→pointer 仍有崩溃窗口。
- **G9 provenance/operations：PARTIAL**。成功路径 started→completed、status_history、版本/hash和中间物追踪已在；失败路径可能永久停在 started，缺统一 failed/finished_at/error code；真实 data、原始 replay JSON、完整测试 stdout 未冻结，Kimi不能独立确认 Lead 的 52/52 和 replay 数字。

## 必须优先修复

### HIGH

1. **审批后摘要/body 替换仍可使用旧 review**（`src/hashing.js::computeEntryHash`、`src/reviews.js::candidateHash`、`src/snapshot.js::renderSnapshot/publishSnapshot`）。定义覆盖真实发布 title/summary/body/URL/identifier/version/provenance 的唯一 canonical review-content projection；审批后修改任一发布字段必须使旧 review 失效，并补矩阵测试。
2. **非终态/缺失状态 G6 result 可关闭检查**（`src/reviews.js::hasPendingChecks/hasClosedChecks/resolvedChecks`）。只允许明确终态 `completed/resolved/closed`；缺失、`draft`、`in_progress`、`failed`、pending 状态均不得关闭；发布必须走同一 closure predicate。
3. **DNS transport rebinding/TOCTOU**（`src/security/url.js::resolveSafeUrl`、`src/sources/fetch.js::fetchPublic`）。若不能实现 transport pinning 或受控 egress，必须继续把它标为未解决的安全边界，不能宣称完整 SSRF 防护。

### MEDIUM

- publication 前强制候选自身 `entry_hash`、`candidate_hash` 为非空字符串且二者/review hash 均等于重算值。
- 不允许通过省略/伪造 `events` 把不完整事件成员 flatten 成独立候选；发布层应从持久化 evidence 校验事件成员。
- 设计 JSON→Markdown→ledger→pointer 的可恢复 publication journal，处理中途 kill 后同 run 幂等恢复。
- budget heartbeat 使用完整串行写队列，释放前等待所有在途写并校验 owner token/锁代际。
- `runOnce` 统一记录失败 manifest；`DAILY_PUBLISH_CAP` 不应降级成普通无快照。

## 不可由当前 fixture 替代

真实四路网络、真实 DNS rebinding/最终 peer、真实 LLM 和预算对账、真实人工 G6、publication/budget kill recovery、多进程延迟 I/O/immutable 竞态均未完成受控验收。当前本地 52/52 与两次 replay 只能作为 Lead 本地证据，不构成独立 PASS。

## 当前状态

P2 Round6 仍为 **BLOCKED**；P3 来源扩展保持设计-only。修复 H1/H2、hash 必填和事件完整性边界后，仍需重新运行本地回归并再次进行独立定向复审；在此之前不得宣称正式交付。
