# Opus 防御性数据完整性与 P3 编排修订任务

这是一个防御性数据完整性、审核状态机和研究检索计划实现任务。不要调用外部网络，不要讨论或修改网络传输、地址解析、凭据、锁竞争或其他网络安全控制；这些边界由 Lead 另行处理。本次只处理冻结材料中的数据一致性和研究编排代码。

## 必须修复

1. **审批后摘要/正文替换必须失效旧审核**：定义唯一 canonical review-content projection，覆盖实际发布的 title、summary/body/text、URL、identifier、version、published_at 和 provenance。normalize、score、review、snapshot 必须使用同一 projection；任何可发布字段变化都应使旧 review 的 hash 失效。补 title/summary/body/text/source_url/identifier/version 变更矩阵测试。
2. **G6 状态机必须 fail-closed**：只有明确终态 `completed`/`resolved`/`closed` 才能关闭 check；`pending`、`pending_human_review`、`in_progress`、`draft`、`failed`、缺失 status 和所有空值不能关闭。publish 的 review-aware closure 与 `resolvedChecks` 必须完全一致，不能被原 candidate 的旧 pending 判断挡住，也不能绕过事件完整成员。
3. **hash 必填且重算一致**：candidate 自身必须有非空 `entry_hash` 和 `candidate_hash`；review hash、candidate hash、provenance hash 都必须等于 canonical projection 重算值。禁止 `.filter(Boolean)` 静默接受缺失。
4. **事件关系不可伪造**：发布层不能通过省略或伪造 events 把事件成员当作独立候选；独立候选必须确实不属于任何持久化事件。保留 stable-component 与 title-only 事件的现有独立性语义。

## 纳入原 P3 要求

实现可持久化、可测试的 `query_plan`/向心式研究编排纯函数和 source-role registry：

- `seed_topic → ambiguity_candidates → canonical_terms → rings[] → required_evidence_roles → source_quota → stop_conditions`；
- Ring 0 缩写/别名/领域/时间消歧（DMN 可保留 Default Mode Network 候选，AMN 不得默认单一展开）；
- Ring 1 机制理论、Ring 2 方法与公开数据、Ring 3 应用映射、Ring 4 反证/替代解释/失败复现；缺 Ring 4 只能 evidence-insufficient；
- 角色配额至少包含定义/官方、独立原始研究或综述、方法/公开数据、反证/替代解释；同 publisher/数据集/论文派生页不得算多个独立来源；
- 停止条件包含无新实体、配额满足、预算达到、无法消歧需人工澄清、只支持类比无法工程映射；
- registry 表达 PubMed/Europe PMC、Crossref/OpenAlex、NIH/NIMH/BRAIN、HCP、Allen、OpenNeuro/NeuroVault、DOI 存档和反证检索，但未验证的候选只能是 proposed；
- 最终判断分开 concept/机制/工程映射/类比，禁止把相关活动写成精神同步已证明。

不做 UI、定时推送、周报、B站主体、IMPORT HTTP，也不添加外部网络调用。

## 文件交接

回复末尾严格输出 `HANDOFF_COMPLETE`，并提供完整文件内容或 unified diff。每个完整文件使用 `FILE_BEGIN path=...` / `FILE_END`；每个 patch 使用 `PATCH_BEGIN` / `PATCH_END`。同时给出 manifest JSON、变更摘要、实际运行过的测试（没有运行就写未运行）。不要声称未经 Lead 本地回归的 PASS。
