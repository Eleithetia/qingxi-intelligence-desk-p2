AUDIT_VERDICT: `BLOCKED`

CONFIDENCE: `medium`。已逐文件静态审阅全部冻结材料；未执行 `npm test`、CLI 或网络请求，未独立重放所附 fixture，也未把实现方提供的运行产物当作独立验证。对 XML 在解析前被剥离、审批跨运行复用、真实适配器 provenance 继承错误等可由代码直接确定的结论置信度高；对真实网络、并发写入、DNS 和压缩行为的运行时影响仍需按 TEST_PLAN 验证。

EXECUTIVE_SUMMARY:
1. **真实 arXiv/RSS 主路径存在阻断性错误**：`fetchPublic()` 在适配器解析前删除全部 XML/HTML 标签，而 `parseAtomLike()` 随后仍按 `<entry>`/`<item>` 切分，真实 Atom/RSS 通常只能退化成整条 feed 的一个候选，无法得到逐条论文或官方动态。
2. **真实适配器的逐条 provenance 不可靠**：biorXiv、GitHub 以及恢复解析后的 arXiv/RSS 都通过展开父 signal 继承旧的 `source_provenance`；条目 URL、DOI、arXiv 版本、GitHub repo/tag/commit、publisher 等可能留在父抓取记录或 `metadata`，没有进入条目级 provenance。
3. **人工核读隔离可被绕过**：`--approve all` 没有限制为 fixture；审批只按 `candidate_id` 全局复用，未绑定 run、内容哈希或配置；发布快照还会原样包含完整 `events`，其中可含未审批成员及正文。
4. **失败抓取仍进入后续评分和发布管线**：失败 signal 会写 raw、构造候选，并在 LLM 可用时消耗预算；评分结果还会覆盖原 `skip_reason`。`--approve all` 可进一步把失败或截断记录发布。
5. **SSRF 只有部分保障**：有逐跳检查、字面私网地址拦截、凭据 URL 拒绝和无 cookie 请求，但没有 DNS A/AAAA 检查；`localhost.`、部分 IPv4-mapped IPv6 形式按现有判断存在绕过路径。正文读取和整个批次也没有完整总时限。
6. **合并是零 LLM 的，但独立性结论过强**：时间窗口外的相似标题仍可合并；只要组内有 identifier，就可能把实际标题合并标成 `stable_identifier_or_canonical_url` 和 `high`。`source_count` 只是 source_type 数量，不是独立证据数，也没有明确的 independence `unknown` 状态。
7. **三轴字段分离和盲化评分的基本设计成立**：未看到 `source_rating` 进入盲评输入或直接提升 `fact_confidence`；S-tier 使用加权前分数，双采样先预留两次预算且失败不退款。但 `news_importance`、兴趣后置结算没有真正实现，G6 没有按需检查触发路径。
8. **预算与状态仍有验收缺口**：账本只校验 JSON 可解析，不校验语义结构，多进程预留下可能超约；`status` 在配置 key 后输出非契约值 `configured`，不能证明 `available/misconfigured` 三态。
9. **append-only 方向正确但工程闭环不足**：raw 文件名带随机部分且默认拒绝覆盖，但没有可靠保存可复核的完整原始响应；`overwrite:false` 是“先检查再 rename”的竞态。相同 fixture 或相同真实条目再次运行还会因固定 candidate/event 文件名发生冲突。
10. 冻结材料没有独立 `npm test` 输出。所附 fixture 产物可以说明演示数据结构，**不能证明真实四路适配器、失败路径、九门禁或 13 个测试均已通过**。

GATE_TABLE:

| 门禁 | 结论 | 证据路径/函数 | 理由 | 最小修复建议 |
|---|---|---|---|---|
| G1 配置版本/run_id/hash | **PASS** | `src/config.js:loadConfig/createRunManifest`；`src/snapshot.js:publishSnapshot` | 单次 run 只加载一次配置；manifest 和 publication 均带 config hash、版本、profile/rules/rubric 等标识，未见单 run 内主动混用新旧配置。 | 候选、事件、review 也增加 `run_id/config_hash/content_hash`；保存配置快照或明确其归档位置，避免旧 hash 无法重建输入。 |
| G2 单 URL 隔离与 fatal 上抛 | **PARTIAL** | `src/sources/fetch.js:fetchPublic/failure`；`src/index.js:runOnce` | 预期网络错误能转为单条失败，配置读取、路径逃逸和多数写入错误会上抛；但失败 signal 仍继续评分、合并和审批，API/XML 解析失败还会退化成普通候选，原始失败原因可能被覆盖。 | 失败记录只进入 raw/审计清单，不进入正常评分；解析失败使用明确失败码；保留 `fetch_skip_reason` 与 `score_skip_reason`，并记录每源失败计数。 |
| G3 SSRF/redirect/limits/no-cookie | **PARTIAL** | `src/security/url.js:assertSafeUrl`；`src/sources/fetch.js:fetchPublic/readLimitedBody` | 有逐跳重查、流式字节上限、重定向上限及无 cookie 请求；但无 DNS 解析防护，主机规范化不完整，body/批次无完整 deadline，manifest limits 与 fetch 参数名不一致。 | 每跳验证并固定解析结果或经 controlled egress；补齐 IP/主机规范化；让同一 abort/deadline 覆盖 header、body、redirect 和批次，并显式映射所有 limits。 |
| G4 抓取字段/GBK/正文 | **BLOCKED** | `src/sources/normalize.js:SIGNAL_FIELDS`；`src/sources/fetch.js:fetchPublic`；`src/sources/adapters.js:parseAtomLike` | 19 个字段和 GBK 映射存在，但 XML 在解析前被剥离，真实 arXiv/RSS 逐条正文路径不成立；现有测试没有覆盖 Atom/RSS、多 entry、脚注、代码块及 meta charset。 | 保留解码后的原始文本供解析器使用，HTML 正文提取与 XML 解析分离；增加四路适配器及 GBK/脚注/代码块固定样本。 |
| G5 merge identity/independence/relation | **PARTIAL** | `src/merge.js:mergeSignals/identityFor` | 合并确定且零 LLM，relation 默认 `context_only` 较保守；但窗口判断可被绕过，合并理由/置信度可能虚高，GitHub repo 被当过宽的事件身份，独立性和 unknown 没有完整表达。 | 只有稳定标识或窗口内规则才合并；GitHub release 至少区分 repo/tag；记录实际 merge reason；把 source_type_count 与 independent_evidence_count 分开。 |
| G6 checks 按需触发 | **BLOCKED** | `src/sources/normalize.js` 的 `verification` 默认值；`src/merge.js` 的 evidence 构造；`src/reviews.js:recordReview` | 只有 `unverified/checks:[]` 的静态结构，没有截断、内容冲突、来源不一致等触发器，也没有执行检查后回写 verification 的路径。 | 实现少量确定性触发规则及检查结果 schema；干净样本保持空 checks，截断/冲突样本必须产生可追溯检查记录。 |
| G7 budget/double sample/limit/corrupt fatal | **PARTIAL** | `src/scoring/score.js:scoreCandidate`；`src/scoring/budget.js`；`src/index.js:status` | 调用前预留 2 次、任一采样失败弃评、失败不退额度、JSON 损坏上抛均正确；但语义损坏未校验，多进程预留可能竞争，LLM 无完整超时，status 三态不合格。 | 校验账本 schema 和整数边界；明确单写者或增加跨进程原子预留；补 LLM 超时及共享健康状态；增加 40 次边界和多进程测试。 |
| G8 review→publication | **BLOCKED** | `src/index.js:runOnce`；`src/reviews.js:latestReviews/approvedCandidateIds`；`src/snapshot.js:publishSnapshot` | 有“无审批则无快照”的基本隔离，但真实 run 也能 `--approve all`，旧审批可授权新内容，发布 events 未按审批过滤，失败记录也没有发布门禁。 | 审批绑定 run/content/config/event；`approve all` 仅限 fixture；发布前重新验证 candidate/fetch/review，并过滤或重建公开 events。 |
| G9 raw append-only/不可变快照 | **PARTIAL** | `src/store.js:appendRaw`；`src/util.js:atomicWrite`；`src/snapshot.js` | raw 重抓会生成新文件，快照采用临时文件和 rename，pointer 有 current/stale；但完整原始响应与 hash 闭环不足，拒绝覆盖存在竞态，重复运行还会被固定 candidate/event ID 阻断。 | 原始响应单独只增保存并记录派生文本 hash；用真正的排他创建/提交机制；candidate/event 文件按 run 定位，发布前校验 content hash 后再切换指针。 |

PROVENANCE_FINDINGS:

1. **HIGH — 真实条目级 `source_provenance` 被父抓取记录覆盖或未重建。**  
   `src/sources/adapters.js` 的 `parseBiorxiv`、`parseGithub`、`parseAtomLike` 都使用 `{ ...signal, ... }`，而 `normalizeSignal()` 优先采用已有的 `input.source_provenance`。因此：
   - biorXiv 顶层可能设置 `identifier=entry.doi`、`version`、`published_at`，但 provenance 仍可保留 API URL、父 content hash 及 `identifier/version:null`。
   - GitHub 的 `repo/tag/commit` 只进入 `metadata`；`source_ref` 和旧 `provenance` 仍可指向 Releases API，provenance 不含可靠的 repo/tag/commit。
   - arXiv/RSS 当前首先受 XML 剥离问题阻断；恢复逐条解析后，也会遇到同样的父 provenance 继承问题，RSS publisher 没有可靠填充路径。
   - 条目级 `evidence_refs` 在真实规范化默认值中为空，fixture 中的完整值不能证明真实适配器会生成。

2. **HIGH — 原始响应、派生文本和 `content_hash` 没有形成可复核闭环。**  
   `fetchPublic()` 对解码后的完整响应计算 hash，却返回剥离标签后的 body；适配器再把摘要、abstract 或 release body 交给 `appendRaw()`。对多 entry 响应，完整 feed/API JSON 没有作为独立 raw 对象保存，条目 raw 的 hash 仍可能属于父响应。审计者无法仅凭落盘文本重新计算该 hash 并复核原始内容。

3. **HIGH — fetch 失败的 provenance 只够定位“哪个配置源、哪个初始 URL”，不足以复核实际 HTTP 过程。**  
   `failure()` 不保留当前 redirect hop、最终 URL、HTTP status、响应头或错误详情；401/429/500 等记录的 `http_status` 仍可能为 null。`appendRaw()` 会补 raw/text ref，但文本为空、hash 为空内容 hash。进入 candidate 后，原 `skip_reason` 又可能被 `LLM_KEY_MISSING` 或 `score_failed` 覆盖；raw JSON 中才保留较可靠的初始失败码。

4. **MEDIUM — 冻结 fixture 的字段较完整，但不是四路真实适配器证据。**
   - arXiv fixture：所需 12 个 `source_provenance` 字段均存在，`identifier=arXiv:2501.12345`、`version=v1` 可追溯；但它是手工 fixture，且 rating 为 A，与 `sources.json` 的 arXiv C 不同。
   - GitHub fixture：repo/tag 分别在 identifier/version；commit 只体现在 `source_ref` URL，没有结构化 commit 字段，不能证明真实 API 的 `target_commitish` 是实际 commit SHA。
   - RSS fixture：条目 link、publisher、raw/text ref 均存在，但 example.org 并非配置中的真实 feed。
   - biorXiv：没有对应 candidate/event/publication 产物，DOI、日期和版本只能从解析代码静态检查，不能视为已验证。
   - 旧 `provenance.raw_ref/text_ref` 在 fixture 的 candidate、event、publication 中持续为 null；只有新 `source_provenance` 被 `appendRaw()` 补齐。arXiv 顶层与 provenance 的 `fetched_at` 还存在 1ms 差异，说明时间值不是统一传递。

5. **MEDIUM — 同源重复与独立性不能由当前计数安全表达。**  
   相同 identity 的记录通常会进入同一 independence group，这是正面控制；但未成功合并的同事件会各得一个确定组 ID，没有 `unknown` 状态。`source_count` 统计 source_type，不是 publisher、抓取源或独立证据数；evidence 数组也未按 content hash/identifier 去重。当前材料中 `fact_confidence` 保持 unknown，尚未看到同源重复实际提升事实置信度，但后续不能使用 `source_count` 作为独立证据数。

6. **LOW/正面结论 — 未发现 `source_rating` 被直接当成事实真伪。**  
   盲化输入不含 rating，合并不以 rating 为依据，fixture 的 S/A 来源仍为 `fact_confidence.level=unknown`。但 `fact_credibility` 与 `fact_confidence` 并行存在，前者可因“commit addressable”而为 provisional，建议明确废弃或限定其含义，避免双模型漂移。

CONFIDENCE_FINDINGS:

1. **HIGH — review 记录不能证明其审批的是本次发布内容。**  
   `recordReview()` 没有 run_id、candidate content hash 或 config hash；`latestReviews()` 跨所有运行按 candidate_id 取最新记录。相同 URL、标题和发布时间的更新内容可复用 candidate_id，从而复用旧审批。review 中保存的 event_id 也没有在发布时强制核对，CLI 指定单个 ID 审批时甚至不传 event_id。

2. **HIGH — `human_reviewed` 与事实核验状态在发布物中不一致。**  
   冻结 publication 的 item 已标记 reviewed，但其 `fact_confidence` 仍 unknown、`verification.status` 仍 unverified；嵌套 events 仍显示 `evidence_status=unreviewed`、`reviewed_by=null`。这不等于事实必然错误，但 Markdown 只展示 `human_reviewed/reviewed_by`，没有同步展示 unknown/unverified，容易把“CLI 审批”误读成“事实已核验”。

3. **MEDIUM — 三轴分离结构合格，但两条轴没有实际计算闭环。**  
   `fact_confidence`、`news_importance`、`interest_score` 是独立字段；blind rubric 的 `score/raw_score` 没有写入事实置信度，`is_s_tier` 使用原始均分，符合加权前要求。与此同时，news importance 一直 unknown，profile 只参与 hash，兴趣后置加权、每日必读最多 5 条及摘要分档均未实现。

4. **MEDIUM — 证据不足时保持 unknown/low 的保守路径成立，但没有合法的核验提升路径。**  
   review 不能提交新的 `verification/checks`、事实 basis 或 evidence refs；G6 也无触发器。真实适配器生成的 evidence_refs 通常为空。应避免通过 source rating、rubric score 或审批动作自动提升事实等级，同时提供显式、可追溯的人工核验更新机制。

5. **MEDIUM — LLM 状态和评分复现信息不足。**  
   `status` 只按 key 是否存在输出 `missing/configured`；`llmConfig()` 的 available 只表示 key 存在和 URL 可解析，不代表 transport 健康。候选没有记录模型、endpoint 标识、评分器版本或完整 prompt 配置，只有 rubric hash，难以复现外部模型评分。

6. **LOW — `fact_credibility` 是冗余且可能漂移的第四套表述。**  
   当前未发现它驱动发布或评分，但建议与三轴模型合并或明确仅为 legacy 字段，禁止写入发布门禁。

SECURITY_FINDINGS:

- **HIGH — SSRF DNS 与主机字面量绕过。**  
  检查范围为初始 URL 和每跳 redirect。代码未解析域名 A/AAAA，公共域名解析到私网、DNS rebinding 不在防护内。按现有字符串逻辑，`http://localhost./` 不会被现有 localhost 规则命中；`[::ffff:7f00:1]` 进入 IPv4-mapped 分支后不能把 `7f00:1` 解析为 IPv4，存在放行路径。上述为静态可复现用例，本次未执行。README 第 4 条已知限制对 DNS/压缩问题是诚实的，但前文“拒绝内网 IPv4/IPv6”的表述应收窄为字面地址过滤。

- **HIGH — 人工核读这一审计安全边界可由 CLI 和跨 run 状态绕过。**  
  非 fixture run 同样接受 `--approve all`，并自动审批失败/截断记录；旧审批可授权新内容。该问题不需要外部攻击者，只需误用命令或重抓同一候选即可影响发布完整性。

- **MEDIUM — 超时未覆盖响应体，存在慢响应占用和批次无法结束的风险。**  
  `fetch()` 返回 headers 后即清除 timer，`readLimitedBody()` 没有 AbortSignal/deadline；重定向每跳分别计时，也没有批次总时限。字节上限能限制已读取数据，但不能限制读取耗时。

- **MEDIUM — 凭据 URL 虽被拒绝抓取，凭据仍可能落盘。**  
  `failure()`/`normalizeSignal()` 保留原始 `source_url`，因此含 `user:pass@` 的配置 URL 可进入 raw/candidate provenance；`blocked()` 的错误消息也包含完整 URL。所附材料未发现实际 key/cookie 泄露，但应在拒绝前安全脱敏，日志和落盘只保留 redacted URL。

- **MEDIUM — 不可变写入存在本地竞态。**  
  `atomicWrite(...,{overwrite:false})` 先 `access()` 后 `rename()`；两个进程可同时通过检查，后一次 rename 在支持覆盖的平台上可能替换前者。raw 随机 ID 降低碰撞概率，但同 run publication 或显式同名写入仍需回归测试。

- **LOW/保障缺口 — 压缩与解码防护未被充分证明。**  
  有流式响应上限和 GB18030 解码，这是正面控制；但没有 content-encoding、压缩比、慢流及畸形字符集测试。不能仅凭当前材料宣称完整防压缩炸弹，也不应在未复现前断言其必然可利用。

- **已检查未发现越权接入：** 默认 community 为 disabled，stub 不发起 B 站请求；公开 fetch 未设置 Cookie 或持久 cookie jar；LLM key 从环境读取且 status 不输出 key；未见定时推送、周报、IMPORT HTTP 或 P3 UI 越界实现。

BUGS_AND_FIXES:

- **B01**
  - `severity`: HIGH
  - `file:line`: `src/sources/fetch.js:fetchPublic`；`src/sources/adapters.js:parseAtomLike`
  - `failure mode`: XML 标签在 Atom/RSS 解析前被删除，真实 arXiv/RSS 退化为整 feed 单候选。
  - `minimal fix`: 保留 decoded raw text 供适配器解析；仅对 HTML 类型执行正文提取，不改动 XML/JSON 解析输入。
  - `regression test`: 新增含 2 个 entry 的 Atom 和含 2 个 item 的 RSS fake-fetch 测试，必须各生成 2 条 signal，并保留各自 link/title/date/summary。

- **B02**
  - `severity`: HIGH
  - `file:line`: `src/sources/adapters.js:parseBiorxiv/parseGithub/parseAtomLike`；`src/sources/normalize.js:normalizeSignal`
  - `failure mode`: 子条目继承父 `source_provenance/provenance/source_ref`，identifier/version/link/publisher 缺失或指向 API/feed。
  - `minimal fix`: 每条 entry 重建条目 provenance，同时另存 fetch-level provenance；显式传递 DOI/date/version、arXiv ID/version、repo/tag/commit、RSS link/publisher。
  - `regression test`: 四路适配器各用一个父响应生成至少一个子条目，逐字段断言条目 URL、identifier、version、source_ref、publisher、content/raw 引用。

- **B03**
  - `severity`: HIGH
  - `file:line`: `src/index.js:runOnce`；`src/scoring/score.js:scoreCandidate`
  - `failure mode`: failed/partial signal 仍可评分、合并和发布；评分 skip_reason 覆盖抓取失败原因。
  - `minimal fix`: fetch failed 不进入评分；partial 必须显式标记并受发布校验；分离 fetch 与 score 的失败字段。
  - `regression test`: HTTP 500、timeout、invalid JSON、truncated 四类记录均不得消耗 LLM 调用或经 `approve all` 发布，raw 中失败码仍完整。

- **B04**
  - `severity`: HIGH
  - `file:line`: `src/reviews.js:recordReview/latestReviews`；`src/snapshot.js:publishSnapshot`
  - `failure mode`: 旧 candidate_id 审批可授权另一 run、另一 config 或内容已变化的候选。
  - `minimal fix`: review 绑定 run_id、candidate content hash、event identity 和 config hash；发布时逐项核对。
  - `regression test`: run1 审批后，run2 保持 candidate_id 但修改 body/config，必须返回 `NO_PUBLISHED_SNAPSHOT`，且旧快照不变。

- **B05**
  - `severity`: HIGH
  - `file:line`: `src/index.js:runOnce`；`src/snapshot.js:publishSnapshot`
  - `failure mode`: 真实 run 可自动审批全部；公开 snapshot 的 events 可携带未审批成员和正文。
  - `minimal fix`: 非 fixture 模式拒绝 `approve all`；发布 events 只包含获准公开成员，或仅存内部 evidence 引用；移除生产路径的任意 force approval。
  - `regression test`: 同一 event 一个成员 approve、另一个 unreviewed/reject，序列化 publication 不得出现后者正文；非 fixture 自动审批应在网络请求前失败。

- **B06**
  - `severity`: HIGH
  - `file:line`: `src/security/url.js:assertSafeUrl/isPrivateIPv6`；`src/sources/fetch.js:fetchPublic`
  - `failure mode`: DNS 私网解析、trailing-dot localhost、部分 mapped IPv6 可绕过字面门禁，redirect 也复用同一弱点。
  - `minimal fix`: 规范化 trailing dot，使用完整 IP 解析和非公网地址表；每跳校验所有解析地址并固定连接，或通过受控出站代理。
  - `regression test`: 增加 `localhost.`、十进制/十六进制 IPv4、`::ffff:7f00:1`、公网域名解析到 127/10/::1、重定向到上述地址的测试，并断言未发出内网请求。

- **B07**
  - `severity`: HIGH
  - `file:line`: `src/sources/fetch.js:fetchPublic/readLimitedBody`；`src/index.js:runOnce`
  - `failure mode`: body 可无限慢读；max_urls/批次时限未执行；`max_bytes/per_url_timeout_ms` 等键未映射到 fetch 的 camelCase 参数。
  - `minimal fix`: 一个 deadline 覆盖完整 URL 生命周期，另有批次 deadline；集中调度最多 8 URL、并发最多 3，并显式转换 limits。
  - `regression test`: headers 后立即返回但 body 不结束时按测试时限终止；自定义小 maxBytes 生效；9 个 URL 只接收 8 个，峰值并发不超过 3。

- **B08**
  - `severity`: MEDIUM
  - `file:line`: `src/merge.js:mergeSignals/identityFor`
  - `failure mode`: 窗口外相似标题仍合并；repo 下不同 release 可能过宽合并；merge reason/confidence 和 source_count 误导独立性。
  - `minimal fix`: 窗口外不做标题合并；无日期只能依稳定标识合并；GitHub release identity 包含 tag；记录实际匹配原因和 independence unknown。
  - `regression test`: 相隔多年的同标题不合并，同 repo v1/v2 不自动合并，标题合并不得标 stable identifier/high，同 source_type 两 publisher 不得计为一个独立来源。

- **B09**
  - `severity`: MEDIUM
  - `file:line`: `src/store.js:appendJson`；`src/index.js:runOnce`
  - `failure mode`: 相同 fixture 或真实条目再次运行，固定 candidate/event 文件名触发 `IMMUTABLE_EXISTS`，留下新 raw 但没有完成 manifest。
  - `minimal fix`: 存储对象增加 run-scoped 存储 ID，candidate_id 仍可保留为业务标识；失败时记录 run 状态。
  - `regression test`: 同一 sandbox 连续运行 fixture 两次均不发生冲突，raw 文件翻倍且旧文件 hash 不变，第二次不能复用旧审批。

- **B10**
  - `severity`: MEDIUM
  - `file:line`: `src/index.js:main(status)`；`src/scoring/score.js:llmConfig/createLlmClient`
  - `failure mode`: status 输出 `configured`，不能区分 available/misconfigured；LLM transport 也无完整超时。
  - `minimal fix`: status 与评分共用健康状态定义，记录配置错误和最近 transport 探测/调用结果，且不输出 key；增加 LLM 超时。
  - `regression test`: 无 key 为 missing，非法 endpoint/transport 失败为 misconfigured，本地 fake transport 成功才为 available，输出永不含 key。

- **B11**
  - `severity`: MEDIUM
  - `file:line`: `src/scoring/budget.js:readBudget/reserveBudget`
  - `failure mode`: 语义损坏账本可被接受；进程内 queue 不能防止多进程超额预留。
  - `minimal fix`: 校验 date/limit/reserved/consumed/reservations/events 的类型和边界；明确单写者约束或实现跨进程原子预留。
  - `regression test`: 负数、字符串、缺字段均 fatal 且不自动清零；成功路径总 transport 调用最多 40，第二采样失败仍计 2 次；两个进程竞争也不超 40。

- **B12**
  - `severity`: MEDIUM
  - `file:line`: `src/sources/normalize.js`、`src/merge.js`、`src/reviews.js`
  - `failure mode`: G6 只有空 checks 外壳，没有按需检查和核验回写。
  - `minimal fix`: 定义截断、发布时间异常、标识冲突、来源矛盾等确定性触发器及检查结果；人工核验必须引用这些结果。
  - `regression test`: 干净记录 checks 为空；截断/冲突记录生成指定 check；无证据时即使高 rubric score 或 approve，fact confidence 仍不得自动升高。

- **B13**
  - `severity`: MEDIUM
  - `file:line`: `src/util.js:atomicWrite`；`src/snapshot.js:publishSnapshot`
  - `failure mode`: 不可变写入有 TOCTOU；JSON/MD/pointer 多文件提交中途中断可留下孤儿文件，content_hash 未在 pointer 切换前校验。
  - `minimal fix`: 使用排他创建/提交流程；先校验快照结构及 hash，pointer 最后更新，并保留可恢复日志。
  - `regression test`: 同名并发发布最多一个成功且旧字节不变；模拟 MD/pointer 写入失败时 current 不切换到半成品；旧 run 经 `readSnapshot` 为 stale。

- **B14**
  - `severity`: MEDIUM
  - `file:line`: `src/scoring/score.js:scoreCandidate`；`src/snapshot.js:publishSnapshot/renderSnapshot`
  - `failure mode`: 兴趣后置结算、news importance、每日必读不超过 5 条和摘要字数分档未实现。
  - `minimal fix`: 仅在 blind raw score 完成后进行兴趣结算；必读选择独立于事实置信度，并执行条数与摘要约束。
  - `regression test`: 兴趣权重变化不改变 raw score/is_s_tier；6 条高分已审材料最多发布 5 条必读；各分段摘要长度符合规则。

- **B15**
  - `severity`: MEDIUM
  - `file:line`: `src/sources/adapters.js:ArxivAdapter/BiorxivAdapter/GithubAdapter`
  - `failure mode`: arXiv 只用固定 `all:"on-device"`，未落实配置 categories/关键词/近 14 天；biorXiv 未应用 neuroscience 范围；GitHub 无限流退避。
  - `minimal fix`: 按 sources 配置构造查询和时间窗口，记录实际请求参数；为 GitHub 增加有界退避，仍受批次 deadline 和 URL 上限约束。
  - `regression test`: fake API 断言查询参数、日期范围和类别；连续 429 后按预定退避且最终记 RATE_LIMITED，不超时不超额。

TEST_PLAN:

以下均为**修复后验收计划，不是本次已执行结果**。

### 1. 基础命令与固定夹具

```bash
cd /root/workspace/pw/情报台
node --version
npm test
```

应观察：
- Node 为 `>=22`。
- 修复后 `npm test` 退出码 0、`fail 0`；原有 13 个测试声明及新增回归均实际执行，不得通过删除或 skip 负例取得通过。
- 当前冻结版若无独立测试 transcript，应先补留完整输出，不沿用“13/13”口述结论。

使用全新 sandbox，避免污染冻结数据：

```bash
T=$(mktemp -d)
cp -a package.json src config test "$T"/
cd "$T"
env -u QX_LLM_API_KEY -u DEEPSEEK_API_KEY \
  node src/index.js run --fixture test/fixtures/signals.json
node src/index.js brief
```

无审批运行的固定结果：
- `signals=3`、`candidates=3`、`events=2`。
- `llm_skipped=3`，预算预留为 0。
- `publication.status=NO_PUBLISHED_SNAPSHOT`。
- `brief` 只输出 `NO_PUBLISHED_SNAPSHOT`。
- raw 为 6 个文件（3 JSON + 3 TXT），candidates 为 3 个候选加 1 个 manifest，evidence 为 2 个文件，reviews 为 0。

在另一个全新 sandbox 运行：

```bash
env -u QX_LLM_API_KEY -u DEEPSEEK_API_KEY \
  node src/index.js run --fixture test/fixtures/signals.json --approve all
node src/index.js brief
node src/index.js status
```

固定结果：
- 3 条 review、2 个发布 item；arXiv+GitHub 只出一个合并 item。
- current pointer 指向本 run，JSON/MD/current 三类 publication 文件齐全。
- 无 key 时 status 严格为 `llm_state=missing`，不得出现 `configured`。
- 简报应同时显示评分失败、事实 unknown/unverified 和核读身份，不能只显示 `human_reviewed`。

在同一 sandbox 再跑一次不带 approve 的 fixture：
- 不得出现 `IMMUTABLE_EXISTS`。
- 旧 raw/publication 字节不变，新 raw 只增。
- 新 run 不得复用旧审批生成新快照；旧 current 保持有效。
- 随后若做新的显式审批并发布，旧 run 应可通过 `readSnapshot` 判为 stale。

### 2. 九门禁必须执行的回归

| 门禁 | 必须增加的测试及固定判定 |
|---|---|
| G1 | 重算 profile/rules/rubric/config hash 并与 manifest/publication 比较；候选、event、review 均可定位 run。修改 config 后，旧 review 不得授权新 run。 |
| G2 | fake-fetch 让一个 URL 返回 500、另一个成功：成功项继续，失败项有完整 raw 审计记录；损坏配置、路径逃逸、预算损坏、写入失败必须非零上抛，不得转成普通抓取失败。 |
| G3 | 执行 B06/B07 的私网、redirect、credentials、慢 body、字节和 URL 上限测试；检查请求头无 Cookie，redirect 不携带凭据。压缩测试分别覆盖 gzip/deflate/br 和超限流。 |
| G4 | Atom、RSS、biorXiv JSON、GitHub Releases 各做真实适配器 fake-response 回放；GBK 分别来自 header/meta/default，另测脚注、代码块、截断和空正文。任何 XML entry 数必须与已知夹具一致。 |
| G5 | 回放 arXiv+GitHub 同事件、两个无关事件、同 repo 两 release、窗口外同标题、同 URL 重复、无日期相似标题；逐一断言 event 数、merge reason、independence unknown 和独立证据计数。 |
| G6 | 干净记录不触发 checks；截断、DOI 冲突、日期异常各触发唯一预期 check。检查失败不能静默变成 verified，rubric 高分不能改变事实等级。 |
| G7 | 20 个候选双采样成功恰好 40 次 transport；第 21 个为 BUDGET_EXHAUSTED 且不发出请求。第二次采样失败不得产生 score，已预留 2 次不退款；语义损坏账本必须 fatal。 |
| G8 | 未审批 100 分候选无快照；真实 run `--approve all` 必须在网络前被拒绝；event 部分审批、旧审批、reject/stale、fetch failed 均不得泄露未审批内容或生成新 current。 |
| G9 | 同 URL 重抓生成新 raw，旧文件 sha256 不变；并发同名写最多一个成功；中断发布不得切换 current；重复 fixture 不发生 candidate/event 存储冲突。 |

### 3. status 与默认网络失败路径

- 用本地 fake transport 分别验证 LLM `missing/misconfigured/available`，并断言 status/run 日志不包含 key。
- 默认 `run` 路径必须用适配器级 fake-fetch 覆盖：全源超时、单源 429、RSS 非法 XML、biorXiv 非法 JSON、GitHub 空 releases、redirect 到私网。
- 全部失败时，固定判定为：LLM 请求数 0、失败候选发布数 0、每源都有失败计数和 raw 审计记录，manifest 不得表现为无条件健康。
- 离线门禁全部通过后，验收方再做一次有界真实 `node src/index.js run`。外部条目数不作固定假设，但必须满足：初始 URL 不超过 8、并发不超过 3、无未审发布；arXiv/RSS 若返回 entry，不得退化为整 feed 单候选；每条真实候选都能复核条目级 provenance。fixture 结果不得替代此步骤。

### 4. 四条自查及当前缺口

1. **看硬数**：记录 Node 版本、测试 pass/fail/skip、实际 URL 数、LLM transport 数、budget reserved/consumed、raw/candidate/event/review/publication 文件数。当前缺口：材料只有运行摘要，没有独立测试统计和真实 transport 计数。
2. **翻倒数第二步日志**：发布前检查 enriched candidates、events、latest reviews、预算账本及 pointer 切换前状态。当前缺口：没有部分审批、发布失败、第二采样失败或 pointer 失败的日志。
3. **已知答案小样本回放**：除现有 3 条 fixture 外，必须回放 Atom/RSS 多 entry、四路 provenance、窗口外标题、重复 run、失败 fetch 和旧 review 样本。当前缺口：现有 fixture 全是手工规范化数据，未经过真实适配器。
4. **中间物落盘并核 hash**：对 raw、manifest、candidate、event、review、publication 在重跑前后做 sha256 对比，并核对 publication content_hash。当前缺口：没有旧文件前后 hash、完整原始响应 hash 或中断恢复证据。

FINAL_DECISION: **不允许进入下一阶段。先修复 G4、G6、G8 及上述 HIGH 风险，完成真实适配器回放、人工核读负例、SSRF/超时和重复运行验收后，再提交一次独立审计。**