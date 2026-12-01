# 情报台 P2 Round7 实施交接任务（Opus）

你是实现负责人，不是审计员。请依据同一份冻结材料完成可落地修订，并把完整修订文件交回本地 handoff 目录的中转协议。不要调用外网，不要编造测试结果；实现后由 Lead 在本地独立回归。

## 用户当前要求

Kimi Round6 把当前修复版打回，正式状态仍是 BLOCKED。必须先关闭可复现的发布门禁缺陷，再把原 P3“主题 + 模糊范围 + 启发式向心搜集”的要求纳入实现。旧 P3 文档中的“只设计不实现”已被本次用户请求 supersede；但仍不做 UI、定时推送、周报、B站主体或 IMPORT HTTP。

## Kimi Round6 结论（必须逐项闭合）

`AUDIT_VERDICT: BLOCKED`，confidence medium；不允许 P2 正式交付。

### H1：审批后摘要/正文替换可沿用旧 hash（HIGH）
`src/hashing.js::computeEntryHash` 使用 `text_body ?? body ?? summary`；正常候选同时有这些字段时，审批后只改 `summary`，hash 可不变，而 `src/snapshot.js::renderSnapshot` 可能输出新 summary。请定义唯一的、覆盖实际发布字段的 canonical review-content projection；normalize→score→review→snapshot 必须使用同一投影重算；任一发布字段变化必须使旧 review 失效。补矩阵测试（title/summary/body/text_body/source_url/identifier/version）。

### H2：非终态或缺失状态 G6 result 可能关闭检查（HIGH）
`src/reviews.js::hasPendingChecks/hasClosedChecks/resolvedChecks` 只允许明确终态 `completed/resolved/closed`；`in_progress`、`draft`、`failed`、`pending`、`pending_human_review`、缺失 status、空值都不能关闭检查。publish 必须使用同一 review-aware closure predicate；completed check 不能绕过 event member completeness。

### 其他必须闭合
- **候选 hash 必填**：review 与 candidate 本体的 entry_hash/candidate_hash 都必须是非空字符串，且等于当前 canonical projection 重算值；不能靠 `.filter(Boolean)` 静默放过缺失 hash。
- **events 完整性**：不能通过省略/伪造 `events` 将不完整事件成员 flatten 为独立候选；发布层从持久化 evidence/事件成员关系校验，独立候选只能是确实不属于任何事件的候选。
- **G3/G7/G8/G9**：publication ledger kill/recovery、budget heartbeat 串行队列、immutable JSON/Markdown 完整 payload、失败 manifest/DAILY_PUBLISH_CAP 原因仍需按 Kimi 建议处理；若无法在本轮完全证明，必须留下 fail-closed 实现和明确测试。
- **DNS 边界**：不能声称 DNS preflight 等于 transport pinning。若不实现 transport pinning/受控 egress，README 和审计记录必须保留未解决边界。

## P3 要求（本次纳入实现）

实现一个可持久化、可测试、不会削弱 P2 安全边界的 query-plan/向心式搜集层：

1. `seed_topic → ambiguity_candidates → canonical_terms → rings[] → required_evidence_roles → source_quota → stop_conditions`。
2. Ring 0 消歧：缩写/别名/领域/时间范围；DMN 可候选 Default Mode Network，AMN 必须保留多个候选直到证据消歧；不同 concept_id 不得因标题相似合并。
3. Ring 1 机制与理论；Ring 2 方法与公开数据；Ring 3 应用映射；Ring 4 反证/替代解释/失败复现/方法学批评。缺 Ring 4 只能输出证据不足。
4. 来源角色与配额：至少定义/官方、独立原始研究或综述、方法/公开数据、反证/替代解释；同 publisher/同数据集/同论文派生页不得计多个独立来源。
5. 停止条件：无新实体、角色配额满足且新增重复、URL/并发/LLM/深度预算到达、无法消歧需人工澄清、只支持类比无法工程映射。
6. 来源角色注册表至少能表达 PubMed/Europe PMC、Crossref/OpenAlex、NIH/NIMH/BRAIN、HCP、Allen Brain Atlas、OpenNeuro/NeuroVault、DOI 数据存档和反证检索；未经 URL/稳定性/权限/评级/交叉验证核验的候选不能标成已批准信源。
7. 最终判断必须分离：概念可借用、机制有证据、工程映射可行、只是类比；禁止把神经相关活动改写为“精神同步已证明”。
8. P3 query plan 必须复用 P2 URL/并发/LLM/扩展深度预算、source provenance、independence_group、hash、review/publish 门禁；不新增登录 cookie、定时推送、周报、B站主体或 IMPORT HTTP。

如果当前工程不适合一次加入真实网络 adapters，至少实现 query-plan 数据结构、纯函数编排/验证、source-role registry 和离线 DMN/AMN 回放测试；不要留下半接线的假 adapter 或无证据的“已接入来源”声明。

## 交接协议（中转平台）

本地共享 handoff 目录是：`/root/workspace/pw/情报台/reviews/opus-round7-20261128/opus-drop/`。你不能直接写宿主文件，因此请在回复末尾严格输出：

```text
HANDOFF_COMPLETE
MANIFEST_JSON_BEGIN
{"files":[{"path":"src/...","sha256":"...","bytes":123}]}
MANIFEST_JSON_END
```

随后对每个修改/新增文件输出完整内容，使用：

```text
FILE_BEGIN path=src/example.js
...完整 UTF-8 文件内容...
FILE_END
```

不要只给伪代码。若完整文件总量超过输出限制，改为对每个文件输出可应用的 unified diff，并明确 `PATCH_BEGIN`/`PATCH_END`；Lead 会在本地重建并测试。最后必须输出 `HANDOFF_COMPLETE`，不要把未完成的草稿标成完成。

实现交付中必须附：变更摘要、测试命令（只写实际运行过的）、剩余边界和需要 Lead 独立验收的项目。