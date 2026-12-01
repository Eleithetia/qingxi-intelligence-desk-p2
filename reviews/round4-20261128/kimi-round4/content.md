AUDIT_VERDICT: **BLOCKED**

CONFIDENCE: **medium**。审阅基线为 `material_sha256=bedc6ed09e74094cc5e7c7f9329ee88ddbaff3b821bf7287d48277f41cebced6`。对下述发布控制流缺陷的静态判断置信度较高；但本材料不含当前 `data/`、本轮原始测试输出、真实网络/真实 LLM/多进程日志，且我未执行代码，因此运行验收置信度低。Round2 的真实运行属于历史版本，Round4 的“35/35 通过”仅是 Lead 侧声明；冻结测试源码可静态数出 35 个 `test()`，不能据此声称它们已通过。

EXECUTIVE_SUMMARY:

1. **Round3 第 1 项未彻底关闭**：`forceApprovedIds` 已从实现接口消失，未知发布选项也会被拒绝；但 `review_binding` 缺失或为假时，仍可使用未绑定 run/config/prompt/hash 的 review 发布，且 `test/snapshot.test.js` 正在固化这条旧路径。
2. **Round3 第 5 项存在直接门禁失效**：当没有任何“全体成员均已审批”的事件时，`publishSnapshot()` 回退到全部 `reviewed` 候选，部分审批事件的已审批成员仍可单独发布，违反 event-member 门禁。
3. **“每日最多 5 条”没有实现**：当前仅为单次快照 `slice(0, 5)`；同一天多次 run 可以各生成 5 条。现有测试源码只覆盖单快照 6 截 5。
4. **Round3 第 2 项主体代码基本对应当前修复方向**：批次 abort 会传至 adapter/fetch，URL 预算包含 redirect，网络并发由 `acquire()` 限制，deadline 触发后 abort 并等待 `Promise.allSettled`。但缺少 `collectWithDeadline` 级测试，外部取消不一定会作为批次取消上抛，DNS 等待也不受 abort 控制。
5. **派生 entry 主路径已改用独立 `entry_hash`**，raw/text ref 也在落盘时重新生成；但 `content_hash` 仍明确表示父 feed/API 原始响应哈希，且 review 授权仍保留回退到该哈希的库级路径。独立 entry hash 的针对性回归测试不足。
6. **版本绑定只部分闭环**：candidate/review/publication 具有 `prompt_template_version` 和哈希绑定字段；独立 score 返回值只有 `candidate_id` 与两个 prompt 版本，没有 entry/candidate hash。当前 `runOnce()` 中未看到 `score_failed` 被后续合并覆盖，落盘 candidate 还会得到显式 `score_skip_reason=score_failed`。
7. **SSRF 仍不能宣称已防 DNS rebinding**：DNS 预检与实际 `fetch()` 是两次独立解析，未把已验证地址绑定到传输连接。特殊地址表也不完整，现有测试甚至明确允许 `2001:db8::1` 通过 DNS 预检。
8. **预算跨午夜 token 保留有代码和测试源码，stale lock 却不安全**：锁超过 5 秒即可被其他进程删除，没有所有者令牌或心跳，可能与仍存活持锁者并发写账本，进而破坏跨进程预算上限。
9. **不可变写入的 TOCTOU 修复方向正确**：`overwrite:false` 使用临时文件加 `link(2)`，而非检查后 rename；但只有同进程双写测试源码，没有多进程、崩溃恢复证据。当前版本也没有独立真实网络或真实 LLM 验收。

ROUND3_RECHECK:

| Round3 项 | 结论 | 定向复审结果 |
|---|---|---|
| 1. 发布旁路 | **FAIL** | 直接 `forceApprovedIds` 旁路已消失；非 strict review binding 仍是库级旁路。 |
| 2. deadline/abort/limits | **PARTIAL** | 主体代码符合“到底层、实际限流、先取消再等待”；缺集成测试，外部取消和 DNS 等待仍有缺口。 |
| 3. entry 独立溯源 | **PARTIAL** | 主路径使用独立 `entry_hash`；父响应 `content_hash` 仍保留且可回退用于授权，针对性测试不足。 |
| 4. score/candidate/review/publication 绑定 | **PARTIAL** | candidate/review/publication 基本具备；score 自身缺哈希，strict 库路径仍可回退父哈希。`score_failed` 在主流程未被覆盖。 |
| 5. 发布门禁 | **FAIL** | 日上限仅按快照；event-member 门禁存在明确 fail-open；pending/failed/partial 等局部过滤虽然存在，不能弥补上述问题。 |
| 6. 安全与并发证据 | **PARTIAL** | redirect、跨午夜、immutable link 有代码/测试源码；DNS  pinning、stale lock、多进程和崩溃恢复未闭环。 |

GATE_TABLE:

> 下表“PASS（静态）”只表示所列代码路径满足设计，不表示本轮独立运行通过。

| Gate | Verdict | 当前证据路径/函数 | 理由 | 最小补强 |
|---|---|---|---|---|
| G1 配置版本锁定 | **PASS（静态）** | `src/config.js:loadConfig/createRunManifest`；`src/index.js:runOnce` | config hash、rubric/profile/rules 快照、两个 prompt 版本进入 manifest；started manifest 先落盘，候选带 run/config 绑定。 | 当前版本干净运行核验 manifest；增加运行中改配置不得混入同 run 的测试。 |
| G2 抓取失败隔离 | **PASS（静态），运行 PARTIAL** | `src/sources/fetch.js:failure/fetchPublic`；`adapters.js:collectMany`；`index.js:collectWithDeadline` | 可预期单 URL 失败形成失败 SignalItem；安全、配置和写入错误继续上抛。 | 当前四路真实运行；增加跨 adapter deadline、max_urls、redirect 消耗预算的集成测试。 |
| G3 安全 URL 控制 | **PARTIAL** | `src/security/url.js`；`fetch.js:fetchPublic`；`test/url.test.js`、`fetch.test.js` | 每跳 URL 检查和 DNS 预检存在，但验证地址未绑定到实际连接，特殊地址表不完整。 | 传输地址 pinning 或强制受控 egress；补特殊地址表及真实 rebinding 回归。 |
| G4 正文与规范化 | **PASS（静态/测试源码）** | `normalize.js`、`fetch.js:charsetFrom/readLimitedBody`；GBK/HTML 测试 | GB2312→GBK、raw/text 分离、截断和基础 HTML 清理路径存在。 | 独立执行复杂 Atom 命名空间、附件、GBK meta、截断和多 entry 样本。 |
| G5 来源独立性 | **PARTIAL** | `src/merge.js:mergeSignals` | 合并不调用 LLM；但只要组内曾发生稳定合并，整组包括后续 title-only 成员都会得到同一 `ind_*`，可能把未知独立性标成已确认。 | 按成员/证据关系计算 independence；title-only 成员保持 unknown，并加传递合并反例。 |
| G6 按需人工核读 | **PARTIAL** | `src/checks.js`；`reviews.js:hasPendingChecks/latestReviews`；`snapshot.js` | pending 审批会被阻断；但正常记录中缺少可清除候选 pending 状态的闭环，触发检查的候选可能永远无法发布。 | 定义严格绑定的检查结果完成/候选新版本流程，并做人工完成、缺项、错模板版本测试。 |
| G7 预算与评分 | **PARTIAL** | `score.js:scoreCandidate`；`budget.js`；`prompt.js` | 盲化、双采样、预留 2 次、失败不退款及跨午夜 token 代码存在；stale lock 有竞态，真实 LLM 和多进程未验收。 | 修复锁所有权/互斥；执行多进程压力、kill 恢复和真实供应商 usage 对账。 |
| G8 人工核读发布隔离 | **FAIL** | `reviews.js:latestReviews`；`snapshot.js:publishSnapshot` | 非 strict 未绑定 review 可授权；部分审批事件可回退发布；日上限也不是日级。 | 修复 BUG-1/2/3 后，重跑 strict、多事件、多 run/同日及 unscored 全矩阵。 |
| G9 原始与快照不可变 | **PASS（静态），并发 PARTIAL** | `util.js:atomicWrite`；`store.js:appendRaw/appendJson`；`snapshot.js` | 不可变文件用 `link(2)` 防覆盖，raw 随机新 ID，publication JSON/MD 禁止覆盖。 | 多进程同目标写入、崩溃点注入、文件系统兼容性和指针恢复验证。 |

PROVENANCE_FINDINGS:

- **P1 — 主流程已不再直接拿父 feed hash 当 candidate hash。** `src/index.js:entryHashFor/withEntryHash` 从 entry URL、标题、发布时间、identifier/version 和派生文本计算 `entry_hash`；candidate 的 `candidate_hash` 也取自该值。
- **P2 — `content_hash` 仍是父响应哈希，且测试源码明确如此期待。** `adapters.js:entryBase` 将父响应放入派生 entry 的 `raw_body`；`test/p2-regression.test.js` 断言 arXiv entry 的 `content_hash === sha256(atom)`。这可以作为“原始响应哈希”保留，但不能继续充当 entry 授权哈希。
- **P3 — 授权回退仍未彻底消除。** `reviews.js:candidateHash()` 使用 `entry_hash || candidate_hash || content_hash`；strict 发布只比较所给哈希字段，并不从当前 entry 内容重新计算。缺少 entry hash 的库调用，或内容被改但保留旧 entry hash 的调用，不能由现有比较可靠识别。
- **P4 — raw/text ref 会在每次 `appendRaw()` 重新生成并写回 provenance。** 这是独立 entry 落盘证据的代码基础；但测试没有直接构造“同一 feed 两个 entry、相同父 content_hash、不同 entry_hash/raw_ref，并验证审批不能互换”的完整案例。
- **P5 — arXiv ID/version、bioRxiv DOI/version、GitHub repo/tag/40 位 commit 的提取路径存在。** 当前四路测试均为 mock 回放，不等于本轮真实源站响应已验收。
- **P6 — `stableMerge` 是组级标志，粒度过粗。** 稳定标识合并与后续标题相似传递合并可能共用同一 independence group，需在交付前修正或证明不会错误提升证据独立性。

CONFIDENCE_FINDINGS:

- `fact_confidence`、`news_importance`、`interest_score` 和盲化评分保持为不同对象；未看到来源评分进入盲化输入。
- `is_s_tier` 使用未兴趣加权的 aggregate raw score，未发现以高兴趣分替代事实可信度的路径。
- `score` 本身不提升 `fact_confidence`；默认未核实状态通常为 `unknown/unverified`，这一方向正确。
- `evidence_status=reviewed` 只证明系统读到符合当前规则的 review 记录，不证明核读质量或真实人工操作；fixture review 另有 `review_mode` 标识。
- 标题相似但未确认独立性的简单场景可保持 `unknown`，但 P6 所述组级 `stableMerge` 会削弱这一保守性。
- 当前没有真实模型评分分布、双采样一致性、真实内容核读或供应商 usage 证据，不能对评分质量和事实可信度作运行级结论。

SECURITY_FINDINGS:

**CRITICAL**

- 暂无足够冻结证据认定 CRITICAL。

**HIGH**

- **SEC-1：非 strict 库级发布授权旁路。** 缺少 `review_binding` 的 manifest 配合无 run/config/hash 的 review 即可发布；现有 `test/snapshot.test.js` 正是该模式。默认 CLI 会创建 `review_binding:true`，只能降低默认路径暴露，不能满足“库级旁路彻底消失”。
- **SEC-2：部分审批事件可 fail-open 发布。** 破坏人工核读和事件成员完整性，见 BUG-2。
- **SEC-3：DNS rebinding 检查与连接之间存在 TOCTOU。** 攻击者控制的 DNS 可在预检返回公网地址、传输解析返回私网地址；内容抓取和 LLM endpoint 都使用类似的“预检后重新 fetch”模式。

**MEDIUM**

- **SEC-4：预算 stale lock 可误删活锁。** 可能造成并发账本写入、预订丢失和真实调用超过硬上限。
- **SEC-5：特殊用途地址策略不完整。** 例如文档网段及 `2001:db8::/32` 等非公共目的地址未按“特殊地址拒绝”处理。
- **SEC-6：严格 review 授权仍允许父 `content_hash` 回退，且不校验哈希与当前内容的对应关系。** 属于库级完整性缺口，当前标准 `runOnce()` 主路径通常会提供 entry hash。

**LOW**

- 外部批次取消和 DNS 等待可能造成取消语义或 deadline 延迟；未看到其直接导致 SSRF 或发布旁路的证据。

BUGS_AND_FIXES:

1. **severity: HIGH**  
   **file/function:** `src/snapshot.js:publishSnapshot`；`src/reviews.js:latestReviews`；`test/snapshot.test.js`  
   **failure mode:** `strict=false` 时不使用 `bindingValid` 过滤 review，未绑定 run/config/prompt/hash 的 approve 仍可授权；strict 模式之外还免除了显式 unscored reason。  
   **minimal fix:** 所有可生成发布快照的路径都强制完整 review binding；非 strict 查询结果不得用于授权。重写旧 snapshot 测试，不再保留无绑定 review 的发布方式。  
   **regression test:** manifest 缺失/为假 `review_binding`，以及缺 run、config、prompt template、entry hash 的 review 均必须得到 `NO_PUBLISHED_SNAPSHOT` 或明确配置错误。

2. **severity: HIGH**  
   **file/function:** `src/snapshot.js:publishSnapshot`，`publishedEvents.length ? ... : reviewed.map(...)`  
   **failure mode:** 两成员事件仅一人审批时，`publishedEvents=[]`，随后回退发布该已审批成员；反之，只要存在一个完整事件，其他独立已审批候选又可能被静默丢弃。  
   **minimal fix:** 分别构造“完整事件条目”和“不属于任何事件的独立候选条目”；事件候选只能通过完整事件路径发布，不能按 `publishedEvents.length` 全局回退。  
   **regression test:** 覆盖部分事件单独存在、部分事件加独立候选、完整事件加独立候选、pending/failed/unreviewed 成员，以及最终 5 条截断。

3. **severity: HIGH**  
   **file/function:** `src/snapshot.js:MAX_PUBLISH_ITEMS/publishSnapshot`  
   **failure mode:** 上限只作用于一次快照，同一天多个 run 可累计发布超过 5 条。  
   **minimal fix:** 明确日界和重复条目口径，按 UTC 日对发布账本进行跨进程串行结算后再选取剩余额度；若产品实际只要求“当前简报最多 5 条”，须修改正式口径，不能继续声称日上限。  
   **regression test:** 同日两次/三次运行合计不超过 5，并发运行不超额，跨午夜重置；当前单快照 6 截 5 测试保留但不足以替代这些测试。

4. **severity: MEDIUM**  
   **file/function:** `src/reviews.js:latestReviews`；`src/snapshot.js:publishSnapshot`；`src/checks.js`  
   **failure mode:** candidate 内 pending checks 永远使 approve 失效；即使严格绑定的 review 带完整 `check_results`，`candidatePending` 仍为真，正常落盘流程没有完成核读后发布的闭环。  
   **minimal fix:** 由严格绑定且覆盖全部 check_id/template_version 的完成结果形成有效检查状态，或生成带新 candidate hash 的已核读候选版本并重新审批；不得简单忽略 candidate pending。  
   **regression test:** 完成全部检查可进入后续人工审批；缺一项、结果为空、模板版本不符、跨 run/hash 均继续阻断。

5. **severity: HIGH**  
   **file/function:** `src/security/url.js:assertSafeUrlResolved`；`src/sources/fetch.js:fetchPublic`；`src/scoring/score.js:createLlmClient`  
   **failure mode:** 预检 DNS 地址与 `fetch()` 实际连接地址可能不同。  
   **minimal fix:** 通过受控 egress 或自定义传输 dispatcher 将已验证地址用于实际连接，同时保留原 Host、TLS SNI 和证书校验；每个 redirect 重查并重新绑定。做不到时，必须把网络级 egress 作为强制交付边界并撤销“已防 rebinding”的声明。  
   **regression test:** 受控域名第一次解析公网、第二次解析私网，断言私网传输从未发生；覆盖 IPv4/IPv6、redirect 和 LLM endpoint。

6. **severity: MEDIUM**  
   **file/function:** `src/scoring/budget.js:withBudgetFileLock`  
   **failure mode:** 活锁持锁超过 5 秒可被删除；stat 与 rm 之间也有竞态，原持锁者最后还可能删除新持锁者的锁目录。  
   **minimal fix:** 使用有所有者身份、心跳和安全回收机制的互斥方案，释放时核验所有权；对严格预算更宜使用单写者事务账本或具备事务的存储。  
   **regression test:** 多进程同时预留、故意让临界区超过 stale 阈值、kill 持锁者后恢复；所有成功 reservation 的总次数不得超过当日限额，账本保持可解析。

7. **severity: MEDIUM**  
   **file/function:** `src/reviews.js:candidateHash`；`src/scoring/score.js:scoreCandidate`；`src/snapshot.js`  
   **failure mode:** 授权可回退父 content hash；score 返回值自身未带 entry/candidate hash；发布端信任候选携带的哈希字段而不重算。  
   **minimal fix:** strict 授权只接受非空 entry/candidate hash，使用共享规范化函数重算并比对；score 记录加入相同哈希。父 content hash 仅保留作原始响应溯源。  
   **regression test:** 同 feed 两 entry 的 review 不可互换；修改标题/正文但保留旧 hash 必须失效；score/candidate/review/publication 四方版本和哈希一致才可发布。

8. **severity: MEDIUM**  
   **file/function:** `src/security/url.js:isPrivateIPv4/isPrivateIPv6`；`test/p2-regression.test.js`  
   **failure mode:** 非全球/特殊用途地址并未统一 fail-closed；现有测试明确允许 DNS 返回 `2001:db8::1`。  
   **minimal fix:** 按明确的 IANA 特殊用途策略统一判断，区分“全球可路由”与“仅非私网”；同步修正把文档地址当公网地址的测试。  
   **regression test:** 至少覆盖 `192.0.2.0/24`、`198.51.100.0/24`、`203.0.113.0/24`、`2001:db8::/32` 以及现有 mapped/6to4/Teredo/NAT64/multicast 表。

9. **severity: MEDIUM**  
   **file/function:** `src/merge.js:mergeSignals`  
   **failure mode:** 任一稳定合并会把后续 title-only 成员也纳入高置信 independence group。  
   **minimal fix:** 将事件合并与证据独立性分开计算；只有明确稳定标识/规范 URL 关系的成员共享确认组，其余保持 unknown。  
   **regression test:** A/B 同 arXiv 稳定合并，C 仅标题相似传递进入事件；C 不得自动获得 A/B 的确认独立组。

10. **severity: LOW**  
    **file/function:** `src/index.js:collectWithDeadline`；`src/security/url.js` DNS lookup  
    **failure mode:** 外部 signal 取消后，内建 adapter 可全部返回 CANCELLED SignalItem，函数因 `deadlineFired=false` 而正常返回；DNS await 也不能由批次 signal 取消。  
    **minimal fix:** 在等待所有 adapter 后，对外部批次取消显式上抛受控批次取消错误；为 DNS 阶段增加可取消/有界等待。  
    **regression test:** 外部 abort 和 deadline 分别验证底层传输先收到 abort、所有任务被等待、批次最终上抛；加入延迟 DNS 场景。

TEST_PLAN:

以下均**尚未由本审计执行**，不得以 fixture 或 Lead 声明替代：

1. **冻结基线复跑**：核对材料哈希，在 Node 22 和当前交付 Node 版本上保存 `node --check`、`npm test` 原始输出；使用全新临时 root，不加载旧 `data/`。
2. **发布定向回归**：完成 BUG-1/2/3/4/7 的测试矩阵，尤其严格 binding、部分事件、独立候选、同日多 run、pending 检查完成及 score_failed 落盘后的持久性。
3. **采集受控传输测试**：直接调用 `collectWithDeadline`，用可观测的模拟 transport 验证最大活动请求数≤3、URL 尝试≤8且 redirect 也计数、abort 到达最底层、deadline 先取消再等待，无迟到任务或写入。
4. **真实公网四路运行**：当前修复后的干净副本执行无 key public run，核对 arXiv/bioRxiv/GitHub/RSS 实际响应、429/超时/重定向隔离、raw/text/entry hash/ref、run manifest 和最终计数；网络结果只代表当次。
5. **真实 LLM 验收**：使用受控测试账号验证两次真实采样、平均分、非法 JSON、第二次采样失败、超时及预算耗尽；将供应商 usage 与 reserve/settle 对账。若要声称“当日最多 40 次”，需观察达到 40 后不再发出真实请求，而非只测 stub client。
6. **多进程与时间测试**：多进程共享同一 `budget.json` 竞争预留；覆盖临界区超过 5 秒、持锁进程崩溃、锁恢复、跨午夜在途 reservation settle。真实并发成功预留总量和实际调用量均不得超限。
7. **SSRF 安全验证**：用受控 DNS/HTTP 环境执行 rebinding、逐跳 redirect 到私网、IPv4/IPv6 特殊地址、无 cookie、解压后字节上限及总 deadline；不能用 `resolveDns:false` 的 mock 通过代替传输级结论。
8. **不可变与崩溃恢复**：多进程写同一 publication/raw 目标，在临时文件写入、link、JSON 完成而 MD 未完成、pointer 切换前后分别注入故障，确认旧内容不被替换、current 不指向半写文件。
9. **真实 G6 人工流程**：不使用 `--approve all`，由人工完成检查并逐条 review；验证未核读高分不入发布、全体成员门禁、方法字段保留，以及修改 entry/rubric/template 后旧 review 失效。
10. **已知答案跨源样本**：使用可人工确认的同论文 arXiv+GitHub、不同 GitHub release、仅标题相似但独立性未知三组样本，核对事件数量、证据 relation 和 independence group。

FINAL_DECISION: **不允许 P2 进入正式交付，维持 BLOCKED；须先关闭非 strict 发布旁路、event-member fail-open 和日级上限缺口，并完成上述安全、预算及独立真实路径验证后再复审。**