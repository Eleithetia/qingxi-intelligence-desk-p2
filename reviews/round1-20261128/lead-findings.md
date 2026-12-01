# Lead pre-audit findings (not a final verdict)

冻结材料 ID：`6a88fbd39b8b6a8d3f340e6d6b6f0182b96317bef2c629275f8b2b2c1e715239`

1. `npm test`：13/13 通过；固定夹具首次 `run`：3 signals → 3 candidates → 2 events → 2 publication items。
2. 已复现重复运行阻断：第二次执行 `node src/index.js run --fixture test/fixtures/signals.json --approve all` 退出 1，报 `IMMUTABLE_EXISTS`，路径为 `/root/workspace/pw/情报台/data/candidates/candidate_fixture-arxiv-1.json`。raw 按设计追加，但 candidate 文件名不是 run-scoped，导致重跑无法完成。
3. 已复现 status 三态缺口：无 key 返回 `missing`；`QX_LLM_API_KEY=probe QX_LLM_ENDPOINT=not-a-url node src/index.js status` 和有效 endpoint 都返回 `configured`，而任务要求 `missing/misconfigured/available`。`src/scoring/score.js:17-24` 已有 `llmConfig()` 三态，但 `src/index.js:59-60` 没有复用。
4. 适配器待独立审计：GitHub 解析把 repo/tag/target_commitish 放进 `metadata`，但未显式把 `identifier/version` 传入 normalize，source_provenance 可能缺仓库/版本；arXiv/biorXiv 字段路径需核对；RSS publisher 当前可能为空。
5. 安全待独立审计：URL 门禁检查字面量主机，README 已声明未做 DNS 解析/出站代理；IPv4-mapped IPv6 的十六进制表示及压缩响应边界需核对。

以上是实现方之外的 Lead 预检记录；Kimi 与 Opus 必须对同一冻结材料独立作出结论。