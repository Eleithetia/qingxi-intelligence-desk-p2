# Kimi Round4 独立定向校验摘要

## 结果

- 审计模型：`kimi-k3.1-pro-highspeed`
- 请求状态：HTTP 200，正常结束（`finish=stop`）
- 冻结材料：`material_sha256=bedc6ed09e74094cc5e7c7f9329ee88ddbaff3b821bf7287d48277f41cebced6`
- 审计结论：`AUDIT_VERDICT: BLOCKED`
- 置信度：`medium`；静态控制流判断置信度较高，运行级判断受限于未执行代码、材料不含当前 `data/` 和本轮原始测试输出。
- 完整原文：`kimi-round4/content.md`
- 元数据：`kimi-round4/meta.json`

## Kimi 认定的最高优先阻断

1. **非 strict review binding 仍是库级发布旁路**：缺少完整 `review_binding`、run/config/prompt/hash 的 review 仍可能授权发布；旧 `test/snapshot.test.js` 还在固化这条路径。
2. **部分事件审批存在 fail-open**：当没有“全体成员均已审批”的事件时，发布逻辑回退到全部 reviewed 候选，可能把部分审批的事件成员单独发布。
3. **每日 5 条不是日级上限**：目前只是单次快照 `slice(0, 5)`；同日多次 run 仍可累计超过 5。

## 其他重要缺口

- 采集主体方向正确，但缺 `collectWithDeadline` 集成测试；外部取消上抛和 DNS 等待取消语义仍不完整。
- `content_hash` 仍是父 feed/API 响应哈希，review 授权存在回退到父 hash 的路径；缺同一 feed 多 entry 之间不可互换的完整回归。
- score 自身缺 entry/candidate hash；发布侧仍信任候选携带的 hash，未统一重算。
- DNS 预检与实际连接是两次解析，不能宣称已防 DNS rebinding；特殊用途地址策略仍不完整，审计特别指出 `2001:db8::/32`。
- stale lock 超过阈值即可被其他进程删除，缺所有者令牌/心跳，可能破坏跨进程预算上限。
- merge 的 `stableMerge` 是组级标志，可能把仅标题相似、独立性未知的后续成员错误提升到已确认组。
- G6 pending check 的完成闭环不清晰：候选即使有完整 check_results，仍可能保留 pending 状态。
- 不可变写入方向正确，但缺多进程和崩溃恢复证据。

## Kimi 最终建议

在正式交付前至少关闭：

- 非 strict 发布授权旁路；
- event-member fail-open；
- 日级发布上限缺口；
- entry/hash 严格绑定与重算；
- DNS 传输级绑定或受控 egress；
- stale lock 所有权与多进程账本竞态。

随后应由晴汐执行独立本地验收矩阵：冻结基线复跑、发布门禁、多 run 同日 cap、受控 abort/max_urls/concurrency、真实四路网络 smoke、真实 LLM 预算对账、多进程预算/崩溃恢复、SSRF rebinding、不可变写入崩溃恢复、真实 G6 人工核读和已知答案跨源样本。

## 结论口径

P1 仍可表述为“首轮影子期流程完成”。P2 只能表述为“工程实现和 Lead 本地回归完成，但 Kimi Round4 独立审计再次判定 BLOCKED，正式交付未通过”；不能继续使用“P2 已验收”或“35/35 即正式通过”的口径。
