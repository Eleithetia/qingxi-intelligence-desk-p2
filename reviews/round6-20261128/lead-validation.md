# 情报台 P2 Round6 本地验收记录

## 范围

本轮针对 Kimi Round5 `AUDIT_VERDICT: BLOCKED` 继续修复可在本地验证的 B1–B8：

- B1：稳定 identity/canonical URL 形成独立连通分量；标题边只能连接 event，不能把不同 stable components 合成一个 stable independence group。
- B2/B4/B5：发布使用 review-aware G6 closure；review binding 必须是精确 `p2.review-binding.v1`，版本字段非空且完全匹配；check result 不得为空字符串、空数组或空对象。
- B3：entry/candidate/provenance hash 使用共享 canonical hash 全链重算，拒绝预置旧 hash。
- B6：外部 batch abort 传播到底层传输，等待所有 adapter settle 后抛 `CANCELLED`；DNS lookup 接收 signal，并区分 cancellation/deadline。
- B7/B8：immutable JSON 比对完整 payload；publication heartbeat 串行写入，释放前等待在途写入。

P3 来源扩展没有实现，只保留已落盘的向心式来源扩展设计。

## 本轮改动

- `src/merge.js`
  - 稳定 identity/canonical URL 使用 disjoint-set 形成 stable components；
  - title edges 仅形成 event components，不重标 stable member group；
  - 跨 stable components 的 event 使用 `independence_group='unknown'`；
  - 保留 `mergeSignals(items = [], { titleThreshold = 0.62, windowDays = 45 } = {})` 与 `mergeCandidates(candidates, options = {})`。
- `src/hashing.js`
  - 新增 `computeEntryHash(entry = {})` 与 `assertEntryHash(entry = {})`；
  - canonicalize source/final URL、source type、title、published date、identifier、version、text；
  - entry/candidate/source provenance hash 与规范值不一致时抛 `ENTRY_HASH_MISMATCH`。
- `src/sources/normalize.js`、`src/sources/adapters.js`、`src/index.js`、`src/scoring/score.js`、`src/reviews.js`、`src/snapshot.js`
  - 接入共享 hash 计算；派生 entry 清除父 hash；review、score、publication 不再信任预置旧 hash。
- `src/security/url.js`、`src/sources/fetch.js`
  - DNS lookup 支持 AbortSignal 和剩余 deadline；取消映射 `CANCELLED`，超时映射 `FETCH_TIMEOUT`；保留 DNS preflight 不是 transport pinning 的边界说明。
- `src/index.js`
  - `collectWithDeadline()` 对外部 abort 设置 `externalAborted`，等待 `Promise.allSettled` 后再抛 batch `CANCELLED`，不返回 partial signals；内部 deadline 仍映射 `BATCH_DEADLINE`。
- `test/kimi-followup.test.js`、`test/url.test.js`、`test/p2-regression.test.js`
  - 新增 stable-component、DNS cancellation/timeout、batch abort/底层 transport abort 回归。

`src/snapshot.js`、`src/reviews.js` 的 review-aware G6、严格 binding、完整 immutable JSON、heartbeat 串行化及对应测试由 snapshot-hardening 已完成并合入共享工作区。

## 验证命令与结果

1. `node --test test/url.test.js`：**7/7 通过**，包含 DNS 外部取消与 deadline timeout。
2. `node --test test/p2-regression.test.js`：**7/7 通过**，包含 batch abort 等待所有 adapter settle、底层 transport 收到 abort。
3. 关键源文件 `node --check`：**全部通过**。
4. `npm test`：**52 tests，52 pass，0 fail，退出码 0**。
5. `node src/index.js status`：退出码 0；Node `v24.22.1`；`llm_state=missing`；budget reserved/consumed=`0/0`、limit=`40`；当前 publication `item_count=2`、`evidence_status=reviewed`。

## Round6 受控 fixture replay

脚本：`reviews/round6-20261128-replay.mjs`。

原始证据：`/tmp/qx-round6-validation.json`；本轮使用临时已知答案 fixture，包含两个会触发 `concept_history` 与 `counterfactual` 的候选；同一临时 root 连续运行两次。两次 run_id 不同，硬数完全一致：

- `signals=2`
- `candidates=2`
- `events=2`
- `fetch_failed=0`
- `score_skipped=2`
- `score_failed=0`
- `checks_triggered=4`
- `publish_candidates=0`
- `publish_items=0`
- 两次均为 `NO_PUBLISHED_SNAPSHOT`
- current snapshot 为 `null`
- 每个 manifest 都是 `null→started→completed`，最终 `completed`
- 中间物：`raw_json=8`、`candidate_json=6`（其中 2 个 manifest）、`evidence_json=4`、`review_json=0`、`publication_json=0`

已知答案回放两次均得到：

- `skip_reason=LLM_KEY_MISSING`
- `score_skip_reason=LLM_KEY_MISSING`
- checks：`[concept_history,counterfactual]`

## 四条自查

| 自查项 | 证据 | 结论 |
|---|---|---|
| 硬数 | `npm test` 52/52；URL 7/7；P2 regression 7/7；两次 replay counts 完全一致 | 通过 |
| 倒数第二步日志 | 两个 run manifest 均落盘 `null→started`、`started→completed`，最终 completed | 通过 |
| 已知答案回放 | 两次候选的 skip reason 与 checks 均为同一结果 | 通过 |
| 中间物落盘 | raw/candidate/evidence/review/publication 文件计数已读取并写入证据 | 通过 |

## 结论与边界

本轮 B1–B8 的本地可验证修复均已加入回归，当前本地回归为 **52/52 通过**，Round6 受控 replay 两次结果一致。

这不是 Kimi 正式审计 PASS，也不能宣称 P2 已进入正式交付。以下边界仍需独立受控验证：

- DNS preflight 不是 transport-level pinning，DNS rebinding 的传输级 TOCTOU 仍存在；
- 真实公网四路来源、真实 LLM 响应与预算故障；
- 多进程 immutable 写入的 kill/crash 恢复；
- 真实人工 G6 review 闭环；
- publication heartbeat 在真实延迟 I/O 下的跨进程恢复。

准确状态：**P2 Round6 修复版已通过本地 52/52 回归和两次受控四条自查；正式交付仍需对最新冻结源码进行独立定向复审。**

## Kimi Round6 独立复审结果

Kimi Round6 冻结材料：51 files，`material_sha256=4b7a51d409330277b8dc7a093bbdd013c406aa52295694cfc32c5ecbac251c1f`。结果见 `reviews/round6-20261128/kimi-validation-summary.md` 与原文 `reviews/round6-20261128/kimi-round6/content.md`。

`AUDIT_VERDICT: BLOCKED`，`CONFIDENCE: medium`，`FINAL_DECISION: 不允许 P2 正式交付`。Kimi 确认 G5 stable-component merge 核心修复，但发现仍可直接穿过发布门禁的 H1 摘要替换旧 hash、H2 非终态 G6 result 关闭检查，以及候选 hash 必填/事件完整性边界；DNS transport-level rebinding 仍未关闭。结论不得升级为 PASS。
