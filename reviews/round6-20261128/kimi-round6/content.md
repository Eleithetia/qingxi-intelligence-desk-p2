AUDIT_VERDICT: BLOCKED

CONFIDENCE: medium  
对下列发布门禁缺陷的静态控制流判断置信度较高；但本复审未执行测试，冻结材料也不包含 `data/`、本轮原始测试输出及崩溃现场，因此真实网络、真实 LLM、人工 G6、多进程时序和 kill/recovery 结论仍受限。

FINAL_DECISION: **不允许 P2 正式交付。**  
Round5 的多数定向问题已有明确代码修复，但当前仍存在两条可直接穿过人工发布门禁的路径：**审批后摘要替换不改变 canonical hash**，以及**非终态 G6 check result 可以关闭人工检查**。此外，DNS 传输级 rebinding 缺口尚未关闭。现阶段只能表述为“Round6 修复版等待继续整改和独立验收”，不能表述为审计通过。

本复审不把 Lead 的 `52/52` 声明当作独立测试事实。

---

## 一、G1–G9 逐项结论

### G1 发布门禁与 review binding：PARTIAL

**证据**

- `src/snapshot.js::completeReviewBinding`
- `src/snapshot.js::assertPublishOptions/publishSnapshot`
- `src/reviews.js::latestReviews`
- `src/hashing.js::assertEntryHash`
- `test/review-publication.test.js` 中 binding schema、非空字段、未知 option 等测试源码

**已修复部分**

- `completeReviewBinding()` 现在要求精确的 `p2.review-binding.v1`，四个版本字段必须是 binding 与 manifest 中的非空字符串且完全相等，并要求两个 `require_*_hash === true`。
- `publishSnapshot()` 固定使用 `strict=true`，未知 option 会抛 `UNKNOWN_PUBLISH_OPTION`；冻结源码中未见 `strict=false` 或 `forceApprovedIds` 一类预置审批旁路。
- `latestReviews(..., {strict:true})` 只让满足 run/config/prompt/template 和 candidate hash 绑定的 review 进入授权 map。

**剩余缺口**

1. `assertEntryHash()` 对预置 hash 使用 `.filter(Boolean)`，因此候选缺失 `entry_hash`/`candidate_hash` 或将其置空，不会被视为错误。
2. `latestReviews()` 强制要求的是 **review 上的** `candidate_hash`，没有强制候选本身同时携带非空 entry/candidate hash。有效 review 可以为无任何 hash 的候选授权，发布时再补写两个 hash。
3. G4 的摘要替换问题也意味着“重算一致”目前不等于“与审批内容一致”。

因此 binding 本身已基本闭合，但“所有发布路径均要求 entry/candidate hash 存在且与当前发布内容重算一致”尚未满足。

---

### G2 事件成员与 G6 closure：FAIL

**证据**

- `src/snapshot.js::publishSnapshot` 的 `reviewed` 过滤、`byId`、事件成员数量检查
- `src/reviews.js::hasUsableCheckResult/hasPendingChecks/hasClosedChecks/resolvedChecks`
- `test/review-publication.test.js`：
  - `partial event approval does not publish...`
  - `completed review check results close candidate pending checks`
  - `pending or empty check results cannot be approved`

**已修复部分**

- 发布过滤已使用 review-aware `hasClosedChecks(candidate, review?.check_results)`，不再只查看候选原始 pending 状态。
- 对调用方提供的完整事件，只有全部成员都进入 `reviewed` 且有对应 review 时才发布；独立候选仍单独处理。
- `null`、空字符串、空白字符串、空数组、空对象均被 `hasUsableCheckResult()` 拒绝。

**仍存在的 fail-open**

- `hasPendingChecks()` 只把 `pending_human_review` 和 `pending` 明确识别为未完成。`in_progress`、`draft`、`failed`、甚至缺失 `status` 的结果，只要有非空 `result`，就可通过 `recordReview()`、`hasClosedChecks()` 和最终发布。
- `resolvedChecks()` 还会把缺失状态的结果默认标为 `completed`；若状态为 `in_progress`，则可能直接以 `in_progress` 状态出现在已发布快照中。
- 另一个库级边界是：`publishSnapshot()` 信任调用方提供的 `events`。正常 enriched candidate 已带 `event_id`，但调用方若省略对应事件并传 `events: []`，该候选会落入 `individualItems`，从而绕开不完整事件隔离。

---

### G3 日级 publication cap：PARTIAL

**证据**

- `src/snapshot.js::MAX_PUBLISH_ITEMS`
- `src/snapshot.js::withPublicationLock`
- `src/snapshot.js::readPublicationLedger/ledgerDay`
- `publishSnapshot()` 中 `otherRunCount`、`remaining`、`existingRun`
- `test/review-publication.test.js` 的单快照 cap、跨 run cap、两个子进程并发 cap 测试源码

**机制判断**

- 单快照和 UTC 日级上限均为 5。
- ledger 按 run 记录 `item_count/item_ids/published_at`，其他 run 的计数会从当日额度中扣除。
- 已完成发布的同 run 正常重试，会通过 `existingRun` 限制为原 item 数并复用 `published_at`。
- 跨进程锁、owner token/PID、stale quarantine 均有代码实现。

**剩余问题**

- **崩溃后的同 run 重试不总是幂等**：若进程在 JSON 已写入、ledger 尚未写入时被 kill，重试读不到 `existingRun`，会生成新的 `published_at`；随后完整 payload 比较会因已有 JSON 的 `published_at` 不同而抛 `IMMUTABLE_CONTENT_MISMATCH`，无法自动恢复。
- 日级 cap 耗尽时抛出的仍是 `NoPublishedSnapshotError` 实例，只把 code 改为 `DAILY_PUBLISH_CAP`；`runOnce()` 会把它当普通无快照情况吞掉，可能将 run 记为 completed，而不明确记录 cap 失败原因。
- 多进程测试只有测试源码，本复审未独立执行，也不覆盖上述 kill 窗口。

---

### G4 entry/candidate hash chain：FAIL

**证据**

- `src/hashing.js::computeEntryHash/assertEntryHash`
- `src/sources/normalize.js::normalizeSignal`
- `src/index.js::entryHashFor/withEntryHash/runOnce`
- `src/scoring/score.js::scoreCandidate`
- `src/reviews.js::candidateHash/latestReviews`
- `src/snapshot.js::publishSnapshot`
- `src/sources/adapters.js::entryBase`

**已修复部分**

- normalize、index、score、review 授权和 publication 已接入共享 hash 函数。
- `entryBase()` 会清除父 feed 的 entry/candidate hash；父响应 `content_hash` 不再作为 review 授权回退。
- 修改被 canonical projection 实际覆盖的 `page_title`、`source_url`、`final_url` 等字段，通常会导致重算不一致或 review hash 不匹配。

**核心缺陷**

`computeEntryHash()` 的文本字段是：

`text_body ?? body ?? summary ?? ''`

正常 run 的候选同时具有 `text_body`、`body` 和 `summary`。因此：

1. 候选完成有效审批；
2. 保留 candidate id、entry/candidate hash、`text_body` 和 `body`；
3. 只修改 `summary`；
4. hash 重算结果不变，旧 review 仍匹配；
5. `renderSnapshot()` 却优先输出 `item.summary`，所以修改后的摘要可以进入发布快照。

这直接推翻了“修改 summary 后旧 hash 必然拒绝”。同理，`text_body` 存在时，单独替换 `body` 也不会改变 hash。当前机制不是对完整审批发布内容的绑定。

---

### G5 merge independence：PASS

**证据**

- `src/merge.js::DisjointSet`
- `mergeSignals()` 的 stable DSU 与 event DSU
- `stableLabels`、`stableRoots`、`eventIndependenceGroup`
- `titleCompatible()` 的 GitHub release 防护
- `test/kimi-followup.test.js`：
  - title-only 成员不继承 stable group
  - title bridge 不合并两个 stable components
- `test/hardening-lead.test.js` 的不同 GitHub release 测试

**机制判断**

- stable component 只由稳定 identity/canonical URL key 形成。
- title edge 只连接 event，不再传递重标 stable member group。
- 一个 event 跨多个 stable roots 时，`allStable=false`，event-level `independence_group='unknown'`、`merge_confidence='low'`。
- 同一 GitHub repository 的不同 release key 不会仅因标题相似被重新折叠成一个 event。

就本轮 G5 的核心要求，代码和对应测试源码已闭合。另有一个低严重度的 evidence relation 字段接线问题，见后文，不会造成独立证据被高估。

---

### G6 cancellation/deadline/URL safety：PARTIAL

**证据**

- `src/index.js::collectWithDeadline`
- `src/sources/fetch.js::fetchPublic/readLimitedBody`
- `src/security/url.js::lookupWithDeadline/resolveSafeUrl`
- `test/p2-regression.test.js` 的 batch abort/transport abort 测试源码
- `test/url.test.js` 的 DNS cancellation/timeout、特殊 IPv6 测试源码

**已修复部分**

- 外部 abort 会设置 `externalAborted` 并 abort 批次 controller；`Promise.allSettled` 等待 adapter 后才抛批次 `CANCELLED`，不会返回 partial signals。
- 内部 deadline 保持映射为 `BATCH_DEADLINE`。
- `fetchPublic()` 把 abort 传到每跳 transport controller，DNS preflight 也接收 signal 和剩余 timeout。
- DNS 外部取消与 deadline 分别映射 `CANCELLED`、`FETCH_TIMEOUT`；慢/永不返回的 lookup 可通过 race 结束等待。
- 源码注释明确说明 preflight **不是 transport pinning**。
- `2001:db8::/32`、ORCHID、benchmark、discard-only、IPv4-mapped/compatible、6to4、Teredo 和 well-known NAT64 私网嵌入形式均有处理。

**剩余风险**

- `resolveSafeUrl()` 验证过的 addresses 没有用于实际连接；之后仍执行 `fetch(current)`，transport 可以重新解析 hostname。DNS rebinding/TOCTOU 因而仍是源码可确认的架构缺口，本复审未宣称已做真实网络复现。
- IPv4 特殊地址矩阵仍不完整，例如 `198.51.100.0/24`、`203.0.113.0/24` 未明确阻断；NAT64 也不是全前缀覆盖。
- README 的“防止 DNS rebinding”表述仍强于实际保证，应统一改成 preflight 加剩余风险说明。

---

### G7 budget lock：PARTIAL

**证据**

- `src/scoring/budget.js::withBudgetFileLock`
- `publishLockOwner/reclaimStaleLock/releaseBudgetFileLock`
- `readBudget/reserveBudget/settleBudget`
- `test/scoring.test.js` 的跨午夜 reservation、多进程 reservation、活/死 owner 测试源码

**已修复部分**

- owner token/PID/heartbeat、活 PID 不回收、orphan grace 和 stale quarantine 均已实现。
- 跨午夜保留 open reservation token，旧 reservation 在新日 settle 时不会错误消耗新日额度。
- 进程内 queue 对 rejection 做了处理，未见原先进队列 bookkeeping 导致的同类 unhandled rejection。
- 双采样调用前预留 2 次、失败不退款的机制保持不变。

**剩余竞态风险**

预算 heartbeat 与 publication heartbeat 不同，**没有串链**：

- 每次 interval 都直接启动新的 `publishLockOwner()`；
- `heartbeatPending` 只指向最后一次写入；
- finally 只 await 最后一次，较早的延迟写可能仍在途。

在注入“第一次 heartbeat 长时间延迟、后续 heartbeat 先完成”的 I/O 时序下，旧写可能在锁释放后才完成，甚至写入后续 owner 已取得的同路径锁目录。这是代码风险，未宣称已运行复现。

---

### G8 immutable artifacts/publication heartbeat：PARTIAL

**证据**

- `src/snapshot.js::writeImmutableJson/writeImmutableText`
- `src/util.js::atomicWrite`
- `src/snapshot.js::withPublicationLock/queueHeartbeat`
- `test/review-publication.test.js` 的 JSON 全 payload 和 Markdown 篡改测试源码
- `test/hardening-lead.test.js` 的不可变并发写测试源码

**已修复部分**

- JSON 重试现在比较 `stableStringify(existing)` 与完整预期 value，不再只检查 `run_id/content_hash`。
- Markdown 比较完整文本。
- 不可变创建使用 `link(2)`，并发写不能静默替换 winner。
- publication heartbeat 已串行链式写入，finally 会 await 链上全部在途写，再按 token 释放锁；就 G8 指定的旧 owner heartbeat 回写问题，代码修复方向正确。

**仍为 PARTIAL 的原因**

- 没有冻结的延迟 heartbeat/跨进程恢复测试证据。
- G3 所述 JSON→Markdown→ledger→pointer 分阶段写入仍有崩溃恢复窗口。
- 多进程同 run 相同/不同 payload、各阶段 kill 和文件系统持久性均不能由当前测试源码替代验证。

---

### G9 provenance/operational evidence：PARTIAL

**证据**

- `src/config.js::createRunManifest`
- `src/index.js::runOnce`
- `src/store.js::writeRunManifest/appendRaw/appendJson`
- `src/sources/adapters.js` 的 entry provenance 重建

**机制判断**

- 成功路径上，started manifest 在采集前写入，最终再写 completed；`writeRunManifest()` 保留 `null→started→completed` 历史。
- manifest 包含 config、rubric、prompt template、profile、rules 等版本/hash。
- raw、candidate、evidence、review 等中间物具有独立落盘路径，失败 signal 和 score skip/failure 原因也有字段。
- 派生 entry 保留 feed URL、entry index、identifier/version 等追溯信息。

**剩余缺口**

- `runOnce()` 没有统一的失败收尾。adapter rejection、批次取消、预算锁错误、写入失败或非预期 publication 错误发生后，manifest 可能永久停留在 `started`，没有 `failed`、`finished_at` 或 run-level error code/message。
- 当前真实 `data/`、本轮 replay 原始 JSON 和完整测试 stdout 均未冻结；Lead 所述 current publication 和 replay 状态为 **UNKNOWN**，不能由本复审确认。

---

## 二、剩余 bug、最小修复与定向测试

### HIGH

#### H1：审批后替换 summary/body 可继续使用旧 review

- **位置**：`src/hashing.js::computeEntryHash`；`src/reviews.js::candidateHash`；`src/snapshot.js::renderSnapshot/publishSnapshot`
- **最短复现路径**：使用正常 run 产生的、同时有 `text_body/body/summary` 的候选完成审批；只修改 `summary`，保留其他字段和旧 hash，再调用 `publishSnapshot()`。按当前控制流，hash 与 review 均仍匹配，新摘要会被渲染。
- **最小修复**：定义唯一、明确的 canonical review-content projection，分别覆盖实际发布的 title/summary/body 语义及 URL/identifier/version，不再用会遮蔽字段的 `??` 代替完整审批内容；normalize/score/review/snapshot 共用。发布时必须重算并与 review 绑定。
- **定向测试**：审批后分别修改 `page_title`、`title`、`summary`、`body`、`text_body`、`source_url`、`final_url` 和关键 provenance 字段；任何影响发布内容的修改都必须使旧 review 失效。

#### H2：非终态或缺失状态的 check result 可完成 G6

- **位置**：`src/reviews.js::hasPendingChecks/hasClosedChecks/resolvedChecks`
- **最短复现路径**：对 pending check 提交  
  `check_id`、匹配 `template_version`、`status:'in_progress'`、非空 `result` 的 review。当前 `recordReview()` 会接受，`hasClosedChecks()` 会返回 true，发布过滤也会放行。
- **最小修复**：所有入口共用一个严格 closure predicate；只允许明确的终态 `completed/resolved/closed`，并要求 check_id、template version、非空结果及每类 check 的结果 schema。缺失状态、`draft/in_progress/failed/pending*` 均不得关闭。
- **定向测试**：对缺失状态、未知状态、进行中、失败、pending、空结果分别验证不能 approved 且不能 publish；合法终态结果必须完整走到 publication，不能只测 `approvedCandidateIds()`。

#### H3：DNS preflight 与实际 transport 之间仍存在 rebinding/TOCTOU

- **位置**：`src/security/url.js::resolveSafeUrl`；`src/sources/fetch.js::fetchPublic`
- **最短受控复现路径**：preflight 第一次解析返回公网地址，实际连接阶段第二次解析返回私网地址；当前 validated addresses 不进入 transport，因此 preflight 本身不能保证最终 peer 安全。
- **最小修复**：使用经过验证地址的 transport pinning，并正确保留 Host/SNI、证书校验和每跳重定向复查；或强制经过能执行同等解析与地址策略的受控 egress。若未完成，应明确不把直接公网抓取宣称完整 SSRF 防护。
- **定向测试**：两阶段 DNS、每跳 rebinding、混合 A/AAAA、慢 DNS、取消与 timeout 分离，并断言最终私网 peer 无法建立连接。fixture lookup 不能替代此测试。

### MEDIUM

#### M1：候选本身的 entry/candidate hash 并非强制存在

- **复现**：构造不带两个 hash 的候选，外部计算同一个 digest 写入 review；有效 binding 下仍可发布。
- **最小修复**：publication 授权前强制候选 `entry_hash`、`candidate_hash` 为非空字符串，二者及 review hash 均等于重算值；空字符串和缺失不得被 `.filter(Boolean)` 静默忽略。
- **测试**：缺失、null、空字符串、只有一个 hash、两个 hash 互相不一致、review hash 不一致的矩阵。

#### M2：省略 events 可绕开不完整事件隔离

- **复现**：给两个候选相同 `event_id`，只审批其中一个，调用 `publishSnapshot(..., {events:[]})`；已审批成员会作为 independent item 发布。
- **最小修复**：任何带 `event_id` 的候选都必须解析到本 run 的唯一完整事件记录；缺失、重复或成员不一致时 fail-closed。更稳妥的是由发布层读取并校验持久化 evidence，而非完全信任调用方列表。
- **测试**：省略事件、截断事件、重复事件、伪造成员、跨 run event，均不得把部分成员 flatten 成独立项。

#### M3：publication 中途崩溃后的同 run 重试不幂等

- **复现路径**：在 snapshot JSON 写完、ledger 写之前 kill；重试生成新 `published_at`，与已有 JSON 完整比较失败。
- **最小修复**：恢复时读取同 run 已有 artifact，复用其 `published_at` 并重新校验完整预期 payload，再补齐 Markdown、ledger 和 pointer；或引入可恢复的 publication attempt journal。
- **测试**：分别在 JSON、Markdown、ledger、pointer 前后 kill，重启后只能恢复出一个一致 winner，且日级计数不增加。

#### M4：budget heartbeat 未串行，旧写可能晚于释放完成

- **复现路径**：故障注入延迟第一次 heartbeat，让第二次先完成并结束 critical section；检查第一次是否仍可在释放后写入。
- **最小修复**：采用与 publication 相同的串行 heartbeat 链，释放前 await 全部在途写；写入和释放均应校验 owner token/锁代际。
- **测试**：长 critical section、延迟/乱序 heartbeat、kill-owner、新 owner 已取得锁等场景；持续断言活锁不误删、无旧 owner 回写、无 unhandled rejection、额度不丢失。

#### M5：run-level 失败不能可靠落到 manifest

- **复现**：started manifest 写入后让 adapter 或写入操作抛出；`runOnce()` 直接退出，最终 completed/failed 写入不会发生。
- **最小修复**：在 started 之后统一捕获失败，写入 `status:'failed'`、状态历史、完成时间和经过清理的 error code/message，再重新抛出原错误。
- **测试**：采集、评分、raw/candidate/evidence 写入、publication、最终 manifest 各阶段故障注入。

### LOW

#### L1：特殊地址和文档口径仍需收尾

- 补齐 `198.51.100.0/24`、`203.0.113.0/24` 等明确策略，并说明 NAT64 覆盖边界。
- README 应与源码一致，区分 DNS preflight、transport pinning 和受控 egress。
- 使用 IPv4/IPv6 已知答案表逐跳测试，避免只测初始 URL。

#### L2：merge evidence 的 supports/conflictingVersion 判断使用了未填充字段

- **位置**：`src/merge.js` 构造 `evidence` 处。
- 代码读取 `member.identity_key/member.canonical_url/member.identity_family`，而正常 prepared member 持有的是 `identity.key/canonicalUrl/identity.family`。
- 结果是 `sameStableEvidence()` 通常恒为 false，稳定证据也多被标成 `context_only`。这是 fail-closed 的分类错误，不会虚增独立性。
- **最小修复**：统一字段来源，并分别测试同 stable component、跨 component、title-only 和不同 release 的 relation。

#### L3：`DAILY_PUBLISH_CAP` 在 CLI run 中被降级成普通无快照

- **位置**：`src/snapshot.js` cap 分支与 `src/index.js::runOnce` 的异常捕获。
- **最小修复**：只吞掉 `code==='NO_PUBLISHED_SNAPSHOT'` 的预期无发布情况；cap 耗尽应单独返回明确状态或上抛，并在 manifest 留下原因。
- **测试**：预填当日 ledger 后执行 `runOnce()`，断言不会把 cap 耗尽静默记录为普通成功空发布。

---

## 三、不能由 fixture 或当前测试源码替代的结论

1. **真实四路网络**
   - 当前 adapter 测试通过替换 `globalThis.fetch` 回放 Atom/JSON/RSS，不能证明 arXiv、bioRxiv、GitHub Releases、官方 RSS 的真实可用性、查询窗口、分页/限流、API 字段漂移、重定向、GBK 和公网超时行为。
   - DNS stub 也不能证明真实 rebinding、最终 peer 或 egress 策略。

2. **真实 LLM 与预算对账**
   - `state:'missing'` 和本地 stub scorer 不能证明真实模型名可用、双采样契约、畸形 JSON、第一次成功第二次失败、超时/传输失败等行为。
   - 需要以提供方调用记录对账：任意候选双采样、任一失败弃评、当日不超过 40 次，并验证 reserved/consumed 与真实请求一致。

3. **真实人工 G6**
   - 非空 `{verdict:'pass'}` 只能验证数据形状，不能证明核读人真的完成概念史或反事实核读。
   - fixture replay 最终均为 `NO_PUBLISHED_SNAPSHOT`，更不能替代“真实人工完成检查→同 run review→事件完整审批→实际 publication”的闭环。

4. **kill/recovery**
   - 当前材料没有 raw/text/meta、reservation、owner.json、publication JSON/Markdown、ledger、pointer 和 manifest 各阶段的 kill 现场。
   - 不可变写入和原子 rename 的代码方向正确，不等于崩溃恢复已验收。

5. **多进程与延迟 I/O**
   - budget 和 publication cap 虽有 spawn 子进程测试源码，但本复审未执行，且这些测试不覆盖延迟 heartbeat、同 run immutable 冲突、锁主崩溃和恢复。
   - G7 的 heartbeat 风险、G8 的旧 owner 回写防护以及日级 cap 的故障时序，都必须由独立多进程故障注入确认。

6. **Lead 的本地运行事实**
   - `/tmp/qx-round6-validation.json`、完整原始 stdout/stderr、当前 `data/` 和真实 run manifest 未冻结，因此 `52/52`、current publication、replay 文件计数只能记录为 Lead 声明，不能转为独立审计 PASS。

**重新申请正式交付前，至少应先关闭 H1、H2 和 hash 必填/事件完整性边界，并明确处理 H3；随后补做真实网络、真实 LLM、真实人工 G6、多进程及 kill/recovery 验收。**