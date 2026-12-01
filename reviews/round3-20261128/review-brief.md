# Round 3 Opus 复审说明

## 当前实现状态

目标：`/root/workspace/pw/情报台/` 的 P2 半自动情报流。范围仍严格限定为：Node >=22、四路公开摄取（arXiv/bioRxiv/GitHub Releases/官方 RSS/ATOM）、配置/run manifest 锁定、SSRF/redirect/限时限字节/无 cookie、规范化与 GBK、零 LLM 合并、盲化双采样与预算、G6 人工核读、append-only raw、不可变 publication。

不做：P3 手机插件/UI、定时推送、周报、B站主体、IMPORT HTTP、新 Agent。

## Round 1 审计结论

- Kimi：`AUDIT_VERDICT: BLOCKED`。主要问题：真实 XML 先 strip 导致 feed 退化；派生条目继承 parent provenance；failed signal 仍可能进入评分/发布；review 未绑定 run/config/content；DNS rebinding、mapped IPv6、body/batch deadline；G6 缺失；重复 run 文件冲突。
- Opus：HTTP 200，但 `stopReason=max_tokens`，输出截断在 SEC-6。主要问题：冻结材料与源码不一致、provenance hash/ref 不闭环、status 三态不足、IPv4-mapped IPv6、预算跨进程互斥、LLM endpoint 安全与 timeout、非 2xx body cancel。

## 修订与本地证据

当前修订包含：

1. `src/sources/fetch.js` 保存 decoded raw；HTML 只生成 `text_body`；保留 `redirect_chain`、安全响应 headers、fetch/parser error；body deadline、max bytes、非 2xx/redirect cancel。
2. `src/sources/adapters.js` 从 raw Atom/RSS/XML/JSON 逐 entry/item 解析；逐条重建 provenance；arXiv/bioRxiv/GitHub identifier/version/tag/commit；RSS publisher。
3. `src/security/url.js` 加入 DNS A/AAAA resolved-address SSRF 检查与 mapped/trailing-dot 处理。
4. `src/scoring/budget.js` 加入跨进程 lock directory、陈旧锁处理与 atomic budget write。
5. `src/reviews.js`、`src/snapshot.js` 严格绑定 run/config/candidate hash，failed/partial 不发布，事件要求全部成员本轮通过。
6. `src/checks.js` 加入 `concept_history`、`counterfactual`、`setting_audit` 三类按需提示。
7. `src/config.js` 把 rubric hash 的 `prompt_version` 与模板 hash 的 `prompt_template_version` 分离。
8. `test/p2-regression.test.js` 加入三态 LLM、四路回放、DNS rebinding、G4 脚注/代码块、失败隔离、run-scoped/review binding 等覆盖。

固定结果：`npm test` 为 19/19；所有 src 语法检查通过。干净副本 public run `20261128061325_6e8c0ca1` 为 31 signals、31 candidates、19 events、1 条 fetch failure、31 score skipped、15 checks，返回 `NO_PUBLISHED_SNAPSHOT`；主项目 fixture run `20261128061631_72214e3b` 生成 2 个已 review publication items。

## 请 Opus 重点给出闭环判断

- 哪些 Round 1 缺陷已被当前代码真正修复？
- 哪些仍是 BLOCKER/HIGH？请给最小修复和回归测试，不要泛化要求。
- `collectWithDeadline` 是否真正取消底层网络任务？
- `forceApprovedIds` 是否是可被外部调用的 publication 旁路？
- budget lock、DNS resolved checks、raw/text/hash/ref、review binding 是否足以进入下一阶段？
- 是否允许 P2 交付，或者需要 Lead 再修一轮？
