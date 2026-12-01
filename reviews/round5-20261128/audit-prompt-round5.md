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