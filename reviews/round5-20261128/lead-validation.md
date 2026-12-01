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