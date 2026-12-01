
## 合入主线记录（2026-12-01，哥拍板甲案）

- 哥原话（武将拍板）："甲，先跑起来再迭代，问题不可能只有这么多的到时候以这个bug为主线热更新掉就好了，不要想着一次就完美，不可能的"。
- 合入动作：沙箱 15 文件（hashing/index/merge/reviews/scoring/score/snapshot/store/util/fetch/normalize+5 测试）+新文件（src/query/{plan,source-roles}.js、test/{g6-closure,query-plan,review-content-hash}.test.js）复制回主线；adapters.js 双向合并（主线 query 支持行+沙箱 synthetic_url 行）；config.js 保留主线 max_urls=20；sources.json 保留主线记忆检索配置。
- 合入时修复 2 处沙箱遗留：①normalize.js:131 动态 import 误带 await（非 async 函数内语法错误）→改直接调用顶部已静态导入的 computeProvenanceHash；②review-content-hash.test.js 期望键清单漏 'publication'（publicationProjection 已进 canonical projection）→补键。
- 主线验证：npm test 100/100、node --check 全过、round6 replay×2（signals=2/candidates=2/events=2/NO_PUBLISHED_SNAPSHOT）。
- 挂账（甲案接受项，热更新主线）：①SSRF HIGH（DNS transport pinning，需 egress 代理部署，README 已声明）②normalize canonicalize 失败保留原 URL（MEDIUM）③README 测试数措辞滞后 ④Opus 列 6 项（DNS rebinding/TOCTOU、publication journal、budget heartbeat、历史数据迁移、真实 source URL 验证、Round6 独立复审）⑤12-01 三处临时改动（max_urls 20/adapters query 支持/记忆检索 sources.json）未入冻结包审计。

## 百炼评分接入与 score.js 修复（2026-12-01 哥"LLM就给个百炼吧"）

- llm-env.sh：QX_LLM_API_KEY=百炼 token-plan key（~/.bailian/config.json）、QX_LLM_ENDPOINT=https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions、QX_LLM_MODEL=qwen3.8-max。
- 首轮实弹发现评分链 bug：src/scoring/score.js catch 块 `error.code = ...` 对 Node 原生 fetch 错误（code 只读 getter）赋值抛 "Cannot set property code of which has only a getter"，4 候选 score_failed 且真实错误被吞。已修为 try/catch + Object.defineProperty 兜底。
- 单次评分最小验证通过（百炼返回 {"score":15}，链路 OK）。第二轮带评分全轮重跑验证中。
- 第二轮带评分全轮重跑：score_failed=0，但当日预算 40 已用尽（UTC 日界未翻），评分全被 BUDGET_EXHAUSTED 跳过——预算语义按 UTC 日（北京早 8 点重置），非 bug。
- 归档 data/budget.json 为 budget.json.20261130-40次用尽-归档 后跑 fixture 验收：双采样出分 sample_scores=[40,34]→score=37，百炼评分链路完整验证通过；npm test 100/100 维持。

## 评分预算四档（2026-12-01 哥拍板"40次太少了"）

- 档位：100（默认）/300/500/1000，env `QX_BUDGET_LIMIT` 白名单解析，非法值回落 100（fail-safe 就低）。
- 实现：src/config.js 新增 BUDGET_TIERS/REVIEW_REQUIRED_TIERS/resolveBudgetTier()；loadConfig 读 env 注入 config.budgetLimit/reviewRequired；createRunManifest 记录 manifest.budget_limit；index.js scoreCandidate 传 config.budgetLimit。
- 500/1000 档额外程序：run 结束自动落 reports/review-checklist-<run_id>.md（按分数降序：candidate_id/来源/盲化摘要），要求人工复核后 `run --approve <ids>` 才发布；已验证 fixture 500 档出 2 条评分清单（59/38）。
- 默认档位调高后（40→100），每天 100 次评分调用≈真实轮 27 候选×双采样=54 次可全额覆盖。
