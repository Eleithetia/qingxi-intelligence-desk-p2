# 情报台 P2 Round6 独立定向复审任务

你是独立的安全与工程审计员。以下材料是当前工作树的冻结副本。不要写代码、不要调用外部网络、不要把 Lead 的本地测试直接当作独立审计通过；只能依据冻结材料和源码进行复核。若某项已经修复，必须指出具体文件/函数/测试证据；若仍有风险，给出最短可复现路径和最小修复建议。

## 必须输出

1. `AUDIT_VERDICT: PASS | CONDITIONAL | BLOCKED`
2. `CONFIDENCE: high | medium | low`
3. `FINAL_DECISION`：是否允许 P2 正式交付
4. 对 G1-G9 逐项给出 `PASS | PARTIAL | FAIL | UNKNOWN`、证据路径、机制解释
5. 按 HIGH/MEDIUM/LOW 列出剩余 bug、最小修复和定向测试
6. 说明哪些结论不能由 fixture 替代真实网络、真实 LLM、人工 G6、kill/recovery 或多进程验证

## 重点复核范围

### G1 发布门禁与 review binding
- `src/snapshot.js::publishSnapshot` 是否所有路径都要求精确 `p2.review-binding.v1`、非空 run/config/prompt/template 字段、manifest 完全匹配、entry/candidate hash 必须存在且重算一致？
- 是否仍存在 strict=false、预置 approval id、库级旁路？

### G2 事件成员与 G6 closure
- 事件是否只有全部成员 approved/reviewed 且每个 triggered check 已由 review-aware closure 关闭后才能发布？
- 独立候选是否与不完整事件正确隔离？空字符串、空数组、空对象是否不能完成 check？

### G3 日级 publication cap
- 单快照 cap=5 是否同时有跨同日 run、跨进程 ledger/lock、幂等重试和完整记录？

### G4 entry/candidate hash chain
- normalize → index → score → review → snapshot 是否共享 canonical entry hash 并在每个边界重算？修改 title/summary/source_url 后旧 hash 是否必然拒绝？派生 entry 是否不继承父 feed hash？

### G5 merge independence
- 稳定 identity/canonical URL 是否形成独立连通分量？title-only edges 是否只能形成 event，不能把两个 stable components 传递成一个 stable group？跨分量事件是否 unknown？GitHub 不同 release 是否避免误合并？

### G6 cancellation/deadline/URL safety
- `collectWithDeadline` 外部 abort 是否 abort 底层 fetch，等待所有 adapter settle 后抛 batch `CANCELLED`，不返回 partial signals？内部 deadline 是否保持 `BATCH_DEADLINE`？
- DNS lookup 是否接收 signal/剩余 deadline，取消与 timeout 是否可区分？是否明确 DNS preflight 不是 transport pinning？IPv6/NAT64/special address 覆盖是否合理？

### G7 budget lock
- owner token/PID/heartbeat/stale recovery、跨午夜 reservation、并发 reservation 是否避免误删活锁、丢额度和 unhandled rejection？

### G8 immutable artifacts/publication heartbeat
- immutable JSON/Markdown 是否验证完整 payload，而不只是 content_hash/run_id？heartbeat 是否串行、释放前 await 所有在途写，避免旧 owner 回写新 owner？

### G9 provenance/operational evidence
- run manifest 是否先写 started 后写 completed，状态历史、config/prompt/template/hash、失败原因和中间物是否可追溯？

不要因为本地 `npm test` 通过就自动判 PASS；同时不要把理论可能性写成已证实缺陷。