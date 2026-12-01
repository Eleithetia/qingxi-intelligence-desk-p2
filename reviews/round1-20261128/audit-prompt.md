# 晴汐情报台 P2 独立审计任务（同一冻结材料）

你是独立审计员，不是实现方。请只审阅随附的 `frozen-material.md`；Kimi 与 Claude Opus 会收到完全相同的冻结材料和本问题，必须各自独立给出结论，不要假设另一位审计员的意见，也不要替实现方修改文件。

## 项目边界

目标是 `/root/workspace/pw/情报台/` 的 P2 离线可验收实现，Node.js >=22。P2 明确不做 P3 插件/UI、定时推送、周报、B站主体、IMPORT HTTP。实现应覆盖四路公开适配器（arXiv、biorXiv、GitHub Releases、官方 RSS/ATOM；社区只能是关闭的安全 stub）、CLI `run/brief/status`、配置与运行清单锁定、SSRF/逐跳重定向/限时限字节/无 cookie、规范化与 GBK、零 LLM 确定性合并、调用前预算预留与盲化双采样、人工核读隔离、append-only raw、不可变 publication current/stale 快照。

## 重点审计问题

1. **来源可追溯性**：逐字段核对 `source_provenance` 是否能从候选/事件/发布项追溯到 source_id/type/publisher/source_url/final_url/fetched_at/raw_ref/text_ref/content_hash/identifier/version/source_rating；检查四路适配器是否正确填充 arXiv identifier/version、biorXiv DOI/日期、GitHub repo/tag/commit、RSS link/publisher，且 fetch 失败仍保留可审计的 provenance。判断是否存在同源重复被误计为独立证据、或 source_rating 被错误当成事实真伪的问题。
2. **置信度模型**：核对 `fact_confidence`、`news_importance`、`interest_score` 是否真正三轴分离；`fact_confidence` 是否有 basis、verification_level、independence_group、evidence_refs；证据不足是否只能 unknown/low；盲化 rubric score 是否不会污染事实置信度；review 后字段是否可追溯且发布门禁不被绕过。
3. **九门禁 G1-G9**：分别给 PASS / PARTIAL / BLOCKED，并引用具体文件与行号/函数。尤其核对 G1 配置版本/run_id/hash，G2 单 URL 隔离与 fatal 上抛，G3 SSRF/redirect/limits/no-cookie，G4 17/19 抓取字段/GBK/正文，G5 merge identity/independence/relation，G6 checks 按需，G7 budget reservation/double sample/limit/corrupt fatal，G8 review→publication，G9 raw append-only。
4. **真实可执行性**：检查 `npm test`、CLI 固定夹具流程、status 的 LLM 三态（missing/misconfigured/available）、默认网络 run 的失败路径、路径/平台/异步/原子写入等工程问题；不要因为本地 fixture 通过就默认真实网络路径正确。
5. **安全性与审计边界**：检查 SSRF DNS/IPv4/IPv6/redirect、凭据 URL、响应压缩/解码、原始数据是否不可变、是否泄露 key/cookie、是否把社区/B站越权接入；指出已知限制是否诚实且不会伪装成保障。

## 输出格式（必须完整）

- `AUDIT_VERDICT`: `PASS` / `PASS_WITH_FIXES` / `BLOCKED`
- `CONFIDENCE`: `high` / `medium` / `low`，并说明审计证据边界
- `EXECUTIVE_SUMMARY`: 5-10 条最重要结论
- `GATE_TABLE`: G1-G9 每项 `PASS|PARTIAL|BLOCKED`、证据路径/行号、理由、修复建议
- `PROVENANCE_FINDINGS`: 按严重度列出来源追溯与独立性问题；必须说明哪些字段已经足够、哪些字段缺失/被覆盖/未传递
- `CONFIDENCE_FINDINGS`: 按严重度列出事实置信度、重要性、兴趣、rubric score、review/evidence 的问题
- `SECURITY_FINDINGS`: 按 `CRITICAL/HIGH/MEDIUM/LOW` 列出可复现风险；若没有也要说明检查范围
- `BUGS_AND_FIXES`: 每条包含 `severity`, `file:line`（或函数）、`failure mode`, `minimal fix`, `regression test`
- `TEST_PLAN`: 审计后必须运行的本地命令和应观察的固定结果；包含九门禁与四条自查的缺口
- `FINAL_DECISION`: 是否允许进入下一阶段；只给一个决定，不给互斥选项

硬约束：不要编造运行结果；不要把推断写成已验证事实；不要因“测试 13/13 通过”自动判定 PASS；不要要求 P2 范围之外的功能。对发现的缺陷优先给最小可审计修复，并指出是否需要新增测试。