# 晴汐情报台 P2：round2 本地验收记录

> 这是实现修正后的本地验收，不是 Kimi/Claude Opus 的独立审计替代品。round1 的 Kimi 结论为 BLOCKED；Opus 输出因 `stopReason=max_tokens` 截断在 SEC-6，结论只能作为部分独立意见。

## 运行与静态检查

- 工作目录：`/root/workspace/pw/情报台/`
- Node：`v24.22.1`
- `npm test`：19 tests，19 pass，0 fail
- `node --check`：`src/*.js`、`src/security/*.js`、`src/sources/*.js`、`src/scoring/*.js` 全部通过
- 主项目未写入真实 public 流程数据；真实流程使用干净副本 `/tmp/qx-real-clean-final-Fy8yqM/project/`。

## 九门禁证据

| 门禁 | round2 判断 | 证据/边界 |
|---|---|---|
| G1 配置锁 | PASS | clean public run `20261128061325_6e8c0ca1` 的 manifest 固化 `config_hash=e40faf1ffeaa8dda5ef551209c95e4c5527c5df70c3c71a324b7c2948a483e80`、config/methodology/profile/rules/rubric snapshot hashes、`run_id`、`prompt_version=8beec130ae`；`prompt_template_version=d856403cbd` 单独记录。 |
| G2 失败隔离 | PASS（本地覆盖） | 四路 mock 与 clean public run 均证明单条失败不拖垮批次；clean run 31 条中 1 条 official-rss `HTTP_ERROR`，整批退出 0。配置损坏/写入失败路径仍按 fatal 上抛。 |
| G3 抓取安全 | PASS（带部署边界） | 初始 URL、每跳 redirect、DNS A/AAAA 解析结果均复查；测试覆盖 loopback/private/mapped IPv6/trailing-dot/redirect hop。单 URL deadline、body bytes、批次 deadline、无 cookie；生产仍应配置 egress/代理及压缩炸弹防护。 |
| G4 字段与正文 | PASS（夹具/回放覆盖） | 19 项测试覆盖 GB2312→GBK、截断、Atom/RSS/JSON、HTML 脚注、`<pre>` 代码文本、脚本清除；raw 与 text 分离并分别 hash，保留 `raw_ref/text_ref`。 |
| G5 跨源合并 | PASS（本地覆盖） | URL/标识/标题合并、`independence_group`、事件证据保留均有测试；同论文/arXiv 与 GitHub release 合并为一事件且保留独立证据。关系仍是确定性规则，不使用 LLM。 |
| G6 按需核读 | PASS（实现/夹具覆盖） | `p2-checks-v1` 提供 `concept_history`、`counterfactual`、`setting_audit` 三模板；命中为 `pending_human_review`，clean run 触发 15 条，fixture 覆盖多模板；不创建新 Agent。 |
| G7 预算与评分 | PARTIAL | 缺 key、坏配置、预算不足不调用 LLM；双采样在调用前一次性 reserve 2；预算有进程内队列、跨进程 lock、atomic write。19 项测试覆盖 reserve/平均/不退款，但本轮没有真实 LLM 调用，也未做多进程压力/崩溃恢复测试。 |
| G8 人工发布 | PASS（本地覆盖） | review 严格绑定 `run_id/config_hash/prompt_version/candidate_hash`；failed/partial 不评分或发布；merged event 要求本轮全体成员通过；无 review 的 clean public run 返回 `NO_PUBLISHED_SNAPSHOT`。 |
| G9 原始不可变 | PASS（本地覆盖） | raw append-only、atomic tmp/rename、raw/text hash/ref 闭环；run-scoped candidate/evidence/review/publication 文件名；fixture 首次与重复 run 均能完成，不再出现 `IMMUTABLE_EXISTS`。 |

## 主项目固定夹具最终回放

- Run：`20261128061631_72214e3b`，`signals=3`、`candidates=3`、`events=2`、`fetch_failed=0`、`score_skipped=3`、`score_failed=0`。
- `--approve all` 仅在 fixture 模式使用；生成 2 个 publication items，当前 status 为 `evidence_status=reviewed`、`llm_state=missing`、预算 `reserved=0/consumed=0/limit=40`。
- 原始输出、brief、status 分别落在同目录的 `fixture-run.json`、`fixture-brief.md`、`fixture-status.json`；这是本地夹具验收，不代表真实 public 内容已人工核读。

## 四条自查

- A 硬数：PASS。`npm test`=19/19；clean public run=`31 signals → 31 candidates → 19 events`，`fetch_failed=1`、`score_skipped=31`、`score_failed=0`、`checks_triggered=15`。
- B 倒数第二步日志：PASS（见同目录 `self-check-B.log`）。记录了静态检查、测试、clean public run、status 的末步输出摘要；没有用最终 publication 结果反推摄取成功。
- C 固定已知答案回放：PASS。fixture 在隔离副本首次与重复 run 均成功；无 key 时不调用 LLM；失败 signal 不评分/合并/发布；G6 检查稳定出现。
- D 中间物落盘：PASS。clean run 生成 manifest、raw、text、candidate、evidence 中间物，并输出 `NO_PUBLISHED_SNAPSHOT`；主项目 data 未被真实 public run 污染。

## 独立审计记录（沿用 round1，不被本轮本地测试覆盖）

- Kimi：`kimi-k3.1-pro-highspeed`，HTTP 200；`prompt_tokens=46546`、`completion_tokens=32961`、`total_tokens=79507`、`reasoning_tokens=24924`、`cache_write_tokens=46336`；结果 `AUDIT_VERDICT: BLOCKED`。
- Claude Opus：`claude-opus-5-5`，HTTP 200；`stopReason=max_tokens`，内容截断在 SEC-6，故是部分审计；usage 台账 `input_tokens=71015`、`output_tokens=40000`、`est_usd=4.0652`，账务命令已执行。
- 两者均审阅同一 frozen material，不写代码；其 BLOCKED/截断限制仍有效。

## 当前仍未闭环的事项

1. 没有真实 LLM 调用/供应商 usage，因此不能声称“预算≤40 的真实调用链”已验收；本轮只验收 missing-key、双采样和锁逻辑。
2. budget lock 尚未做多进程并发与 kill/crash 恢复压力测试。
3. 真实 RSS/论文/代码源内容会随网络变化；clean run 证明了当次抓取链路和失败隔离，不等于源站永久可用。
4. round1 Kimi `BLOCKED` 和 Opus 截断审计仍有效；本文件不把本地回归结果写成独立审计通过。
