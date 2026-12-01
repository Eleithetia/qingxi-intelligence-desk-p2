# 晴汐情报台 P2 修订版独立复审（Round 3）

你是独立安全与工程审计员，不是实现方。只审阅同一份 `frozen-material.md`，不要写代码、不要调用外部网络、不要替实现方辩护，也不要把本地报告中的“PASS”直接当成事实。请针对当前修订版给出一个完整、可执行的审计结论。

## 复审背景

Round 1 的 Kimi 结论为 `BLOCKED`；Opus 上轮因 `stopReason=max_tokens` 截断在 SEC-6，只完成部分意见。实现方随后修正了：

- raw response 与 extracted text 分离，分别记录 `content_hash`/`text_hash`、`raw_ref`/`text_ref`；Atom/RSS 按 entry/item 解析，不再先 strip XML；bioRxiv JSON、GitHub release、RSS publisher/identifier/version 逐条重建 provenance。
- DNS A/AAAA 解析结果逐个执行 SSRF 检查，覆盖 trailing-dot、IPv4-mapped IPv6、loopback/ULA/link-local/translation prefix；每跳 redirect、body deadline、batch deadline、max bytes、非 2xx body cancel。
- `skip_reason`（抓取）与 `score_skip_reason`（评分）分离；failed/partial 不评分、不合并、不发布。
- review 绑定 `run_id`、`config_hash`、`prompt_version`、`candidate_hash`；候选/evidence/review/publication 按 run 隔离；`--approve all` 只允许 fixture。
- 增加 G6 三类人工核读模板；增加四路适配器、DNS rebinding、G4 HTML 脚注/代码块、重复 run、review binding 回归测试。
- 预算增加进程内队列、跨进程 lock directory 与 atomic write；但本地尚未进行真实 LLM 调用或多进程锁压力测试。
- `prompt_version` 恢复为 rubric SHA-256 前 10 位，另记录 `prompt_template_version`。

## 本次必须重点复核

1. **修复是否真实生效**：不要只看 README/报告；从 `src` 的实际数据流追踪 provenance、raw/text、failed signal、review、publication。
2. **来源追溯**：逐字段核对候选/事件/发布项能否追到 `source_id/type/publisher/source_url/final_url/fetched_at/raw_ref/text_ref/content_hash/identifier/version/source_rating`。确认配置锁重建是否仍会丢字段，entry 是否会继承 parent 的错误 hash/ref，失败是否保留 status/headers/redirect/error。
3. **置信度隔离**：检查 `fact_confidence`、`news_importance`、`interest_score` 与盲 rubric score 是否真正分离；确认 `source_rating` 不会变成事实真伪；确认 review 后 publication 字段不夸大证据。
4. **G1-G9**：每项给 `PASS` / `PARTIAL` / `BLOCKED`，引用当前材料中的具体文件与行号/函数。特别检查：
   - G1 manifest/config/prompt/template/hash/run binding；
   - G2 单 URL 失败隔离与 fatal error 是否真的上抛；
   - G3 URL 字面量 + DNS A/AAAA + redirect 逐跳、IPv4/IPv6、凭据、cookie、body/批次 deadline、max bytes、压缩/解码；
   - G4 17/19 字段、GBK、Atom/RSS/JSON、HTML 正文/脚注/代码块；
   - G5 identity/merge window/independence_group/relation；
   - G6 三类 checks 的按需触发和人工隔离；
   - G7 reserve-before-call、双采样、≤40、跨进程 lock、损坏账本 fatal、未发生真实模型调用的边界；
   - G8 review 严格绑定、failed/partial/event member 过滤、forceApprovedIds 等旁路；
   - G9 raw append-only、atomic commit、crash/重复 run。
5. **新修订可能引入的问题**：重点检查 `collectWithDeadline` 的 Promise.race 是否能真正取消底层 adapter/fetch；`fetchPublic` 的 timer 是否覆盖 response body；DNS lookup 结果/特殊保留网段是否完整；`forceApprovedIds` 是否形成 API 旁路；budget lock stale/异常退出是否安全；发布项是否丢失 `prompt_template_version` 或 source provenance。
6. **真实可执行性**：检查 `npm test`、fixture 首次/重复 run、clean public run、status 三态；不要因为 fixture 通过就默认公网长期可用。

## 必须完整输出

- `AUDIT_VERDICT`: `PASS` / `PASS_WITH_FIXES` / `BLOCKED`
- `CONFIDENCE`: `high` / `medium` / `low`，说明审计证据边界
- `EXECUTIVE_SUMMARY`: 5–10 条
- `GATE_TABLE`: G1-G9，每项 verdict、证据路径/行号、理由、最小修复
- `PROVENANCE_FINDINGS`
- `CONFIDENCE_FINDINGS`
- `SECURITY_FINDINGS`: `CRITICAL/HIGH/MEDIUM/LOW`
- `BUGS_AND_FIXES`: 每项含 severity、file:line 或函数、failure mode、minimal fix、regression test
- `TEST_PLAN`: 审计后必须运行的命令、预期固定结果、九门禁/四自查缺口
- `FINAL_DECISION`: 只给一个决定，是否允许进入下一阶段

硬约束：不编造运行结果；不把推断写成已验证事实；不要求 P2 之外的功能；若当前没有足够证据，请明确标为 PARTIAL/UNKNOWN，而不是自动 PASS。
