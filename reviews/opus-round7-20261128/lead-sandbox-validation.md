# Opus Round7 隔离副本验证记录（未完成独立验收）

- 记录对象：`/root/workspace/pw/情报台-opus-round7-sandbox`
- 原工作区：`/root/workspace/pw/情报台`（截至本记录未复制任何代码变更）
- Opus 交接来源：`opus-safe-retry-4/recovered/`；恢复结果为 12 个 FILE/PATCH、14 条测试命令、12 条 residual risks；Opus 未运行测试，`verified_locally=false`、`audit_pass_claimed=false`。

## 选择性集成范围

仅集成以下防御性完整性/P3离线内容：

- `src/hashing.js`
- `src/index.js`
- `src/merge.js`
- `src/reviews.js`
- `src/snapshot.js`
- `src/sources/normalize.js`
- `src/query/plan.js`
- `src/query/source-roles.js`
- 新增 `test/g6-closure.test.js`、`test/query-plan.test.js`、`test/review-content-hash.test.js`
- 更新旧 `test/review-publication.test.js`、`test/snapshot.test.js` fixture，使 candidate 同时携带 `entry_hash` 与 `candidate_hash`

未集成网络/DNS/凭据/锁安全实现；与原副本的差异检查未发现这些区域的新增实现。

## 已完成的本地证据

1. 语法检查：修改后的 JS 文件全部 `node --check` 通过。
2. 新增测试：26/26 通过；新增 normalize 二次幂等测试后，hash 测试 7/7 通过。
3. 既有聚焦回归：`kimi-followup`、`review-publication`、`snapshot` 共 17/17 通过。
4. P2 回归：`test/p2-regression.test.js` 7/7 通过。
5. 全套回归：sandbox `npm test` 79/79 通过。
6. Controlled replay：`node reviews/round6-20261128-replay.mjs` 两次 run 均产生：signals=2、candidates=2、events=2、fetch_failed=0、score_skipped=2、score_failed=0、checks_triggered=4、publish_candidates=0、publish_items=0；均 `NO_PUBLISHED_SNAPSHOT`；`raw_json=8`、`candidate_json=6`、`candidate_manifests=2`、`evidence_json=4`、`review_json=0`、`publication_json=0`；known causal 均为 `LLM_KEY_MISSING`，checks 为 `concept_history,counterfactual`；两个持久化 manifest 均 `null→started→completed`。输出：`/tmp/qx-opus-sandbox-replay-final2.json`。
7. 独立 invariant checker 已改为读取 `x.manifests[]` 的持久化摘要，输出 `final-replay-invariants-ok`。此前读取 `runs[].manifest.status_history` 的 TypeError 是验证脚本字段路径错误，不是产品失败。

## 重要修正

- Opus query planner 原来把 DMN/AMN写入生产 `SEED_HINTS`；已改为空默认，DMN/AMN仅在测试 `EXAMPLE_HINTS` 显式注入，避免把示例固定成研究栏目。
- 二次 normalize 首轮因旧派生 hash 被重新带入 canonical projection 而失败；`src/sources/normalize.js` 现在清除输入的派生 hash 后重算，并刷新嵌套 provenance 的 `entry_hash`；publisher 空字符串回退已修正为 null 语义；新增幂等测试。
- `src/index.js` 的 `withEntryHash()` 同时生成 `candidate_hash` 和 source/provenance `provenance_hash`；review binding 不再回退使用 `entry_hash`。

## 当前审计状态

这份记录只证明隔离副本的本地可重复证据，不是正式独立审计 PASS。仍需 `opus-sandbox-audit` 只读复核以下边界后，才决定是否选择性复制代码到主工作区：

- canonical review-content hash 是否覆盖 summary/body/text 且旧 review 不可复用；
- G6 是否对缺失/非终态/空 result fail-closed；
- persisted event provenance 是否权威，事件成员不完整时不会降级为独立发布；
- P3 query plan/source registry 是否动态、候选来源未验证前不升格；
- 是否存在超出授权范围的网络/DNS/凭据/锁改动。

Opus 交接中列出的 DNS transport rebinding/TOCTOU、publication journal、budget heartbeat、历史数据迁移、真实 source URL 验证和 Round6 独立复审仍不因本记录而关闭。
