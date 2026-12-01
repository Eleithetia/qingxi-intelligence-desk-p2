{
  "AUDIT_VERDICT": "BLOCKED",
  "CONFIDENCE": "medium",
  "EVIDENCE_BOUNDARY": "本审计只针对同一份 frozen-material.md（material_sha256=2d525da0…8ef0）做静态数据流追踪，未运行任何命令、未联网、未写代码，因此全部运行数字（19/19、run 20261128061325_6e8c0ca1 的 31/31/19/1/31/15、fixture run 20261128061631_72214e3b 的 2 条 publication item）均按“实现方自报、未验证”处理，不作为 PASS 依据。冻结包不含 data/、budget.json、raw/candidate/publication 实体，也不含 util.js / merge.js / scoring/prompt.js / scoring/rubric.js / scoring/llm.js 以及 7 个测试文件中的 6 个的哈希；FROZEN_MATERIAL_ID 声明 file_count=48 而 material_manifest.json 只列 19 个文件，两者不一致，因此我无法复核任何文件哈希，也无法复核 round1 Opus 指出的“冻结材料与源码不一致”是否已消除。判定只能建立在当前文本的代码逻辑上：逻辑层可验证的结论我给 high 确定性，运行层结论一律标 UNVERIFIED。为免编造，证据一律引用“文件::函数/符号”，不写行号（冻结包无行号信息）。",
  "EXECUTIVE_SUMMARY": [
    "Round 1 的四个核心缺陷在代码层面确实已修：Atom/RSS/JSON 改为从 raw 逐 entry/item 解析（adapters.js::parseAtomLike/parseBiorxiv/parseGithub 读 signal.raw_body），不再先 strip XML；failed/partial 在 index.js::runOnce、mergeable 过滤和 snapshot.js::publishSnapshot 三处被排除出评分/合并/发布；review 通过 reviews.js::latestReviews strict 模式绑定 run_id + config_hash + candidate_hash；raw/text 分离并分别落 raw_ref/text_ref/text_hash（store.js::appendRaw）。",
    "仍然存在的最高风险不是“再泛化加固”，而是五个具体可修的点：batch deadline 只放弃 Promise 不取消底层 fetch；snapshot.js::publishSnapshot 保留 forceApprovedIds 旁路并用 evidence_status=review_incomplete 的条目照样写 publication 并翻转 current.json；逐 entry 的 content_hash 仍继承父 feed 的 hash（全 feed 相同），使“逐条 provenance + review 绑内容”只在字段层成立；prompt_template_version 不进候选/评分记录、review 也不校验 prompt_version；任务书 2.4.7 的“每日必读 ≤5 条”硬上限在代码中完全不存在。",
    "collectWithDeadline 的答案是否定的：Promise.race 没有把 AbortSignal 传进 adapter.collect 或 fetchPublic，fetchPublic 内部自建 controller，因此超过批次时限后旧抓取仍在跑（每 URL 最多 20s），进程无法按时退出，所谓“批次总时限”只保证 runOnce 抛 BATCH_DEADLINE，不保证墙钟被约束。",
    "forceApprovedIds 不是 CLI 旁路（index.js::runOnce 不传该参数，--approve all 有 fixture-only 守卫），但它是 publishSnapshot 的导出参数：任何库级调用方可绕过 approvedCandidateIds，得到 evidence_status=review_incomplete 的 publication，并把 current.json 指向它——在“不可变发布 + 未核读不入必读”这条不变量所在的模块里留了一个开着的开关。",
    "来源追溯总体成立但有两处断点：SignalItem 没有顶层 source_id（只在 source_provenance.source_id / metadata.source_id，下游靠 index.js::sourceDefinition 的 provenance 回退才能工作）；RSS 条目不采集 guid/atom:id 作为 identifier，所以 RSS 侧没有稳定标识，只能退到 URL/标题。",
    "置信度三轴隔离在代码上成立：buildBlindInput 只输出 published_at/title/summary，source_rating 不进入评分，fact_confidence/news_importance/interest_score 是独立对象。但 blind prompt 把整份 rubric 原样塞进系统提示，rubric.md 里含“S 级判定…>=90”，属于 2.4.2 明令排除的“门槛”，偏盲并不彻底；另外 evidence 轴要求“方法/数据可核查”，而输入只有标题+摘要，模型无法判断方法，这是任务书自身的口径冲突，需要 Lead 裁定而非实现方自行解释。",
    "预算机制方向正确（调用前一次预留 2 次、双采样取均值、失败不退款、损坏账本 fatal、mkdir 跨进程互斥 + tmp/rename 原子写），但存在两个具体缺陷：跨零点运行时 readBudget 按日期重置导致已预留 token 消失，随后的 settleBudget 抛 Unknown budget reservation 会把整轮跑挂；stale 锁阈值 120s 大于等待上限 10s，崩溃遗留锁会让后续 110s 内的预算操作必然超时 fatal。",
    "G9 的 append-only 在并发意义上并未真正强制：util.js::atomicWrite 的 overwrite:false 是 access 后 rename 的 TOCTOU，POSIX rename 会静默覆盖已存在目标；另外目录未 fsync，manifest 只在结束时落盘（status:started 从未持久化），发布物 json 已写、current.json 未写的崩溃态没有修复路径。",
    "结论性判断：P2 不应作为“已验收”交付进入下一阶段；需要 Lead 完成一轮范围很小、无架构改动的修复（5 个 HIGH + 定向 MEDIUM），然后只对这份清单做定向复审，而不是再跑一次全量审计。"
  ],
  "ROUND1_CLOSURE": [
    {
      "round1_item": "真实 XML 先 strip 导致 feed 退化",
      "status": "FIXED（代码层）",
      "evidence": "adapters.js::parseAtomLike 用 String(signal.raw_body || signal.body) 做 entry 匹配；parseBiorxiv/parseGithub 直接 JSON.parse(signal.raw_body)。fetch.js::fetchPublic 对非 HTML 内容令 text_body=rawBody，且 raw_body 全程保留。",
      "residual": "解析器是正则 XML 提取器：不支持 atom:entry 这类带前缀标签、不处理 CDATA 包裹的 published/pubDate、tag(chunk,'title') 会命中任意深度的第一个 title。"
    },
    {
      "round1_item": "派生条目继承 parent provenance",
      "status": "PARTIAL",
      "evidence": "adapters.js::entryBase 显式清空 source_provenance / provenance / raw_ref / text_ref / content_hash / signal_id，signal_id 由 normalizeSignal 按 finalUrl|published_at|page_title 重算，identifier/version/publisher/feed_url 逐条重建——这部分真的修好了。",
      "residual": "但 entryBase 同时设 raw_body=parentRaw 且 content_hash:undefined，normalizeSignal 于是对每条 entry 重算 content_hash=sha256(整份 feed)。同一 feed 的所有条目 content_hash 相同，且 test/p2-regression.test.js 显式断言 arxiv.source_provenance.content_hash === sha256(atom)（atom 是整份文档），把缺陷写进了回归基线。"
    },
    {
      "round1_item": "failed signal 仍可能进入评分/发布",
      "status": "FIXED",
      "evidence": "index.js::runOnce 对 fetch_status!=='ok' 直接置 score_skipped + score_skip_reason=FETCH_NOT_OK；mergeable 过滤 failed/partial；publishSnapshot 的 reviewed 过滤器再次排除 failed/partial；--approve all 只审 fetch_status==='ok'。"
    },
    {
      "round1_item": "review 未绑定 run/config/content",
      "status": "PARTIAL",
      "evidence": "reviews.js::latestReviews strict 要求 review.run_id===runId、review.config_hash===configHash、存在 candidate_hash 且与本次候选取值一致；recordReview 写入 run_id/config_hash/prompt_version/candidate_hash；测试断言旧 run 的 review 不能授权新 run。",
      "residual": "strict 过滤器未校验 prompt_version（只记录不校验）；candidate_hash 取的是继承自父 feed 的 content_hash，不具内容区分度；publishSnapshot 的 forceApprovedIds 参数完全跳过该过滤器。"
    },
    {
      "round1_item": "DNS rebinding、mapped IPv6、body/batch deadline",
      "status": "PARTIAL",
      "evidence": "url.js::assertSafeUrlResolved 对 A/AAAA 逐条复查，fetchPublic 每跳都调用它；isPrivateIPv6 处理 ::ffff: 映射、::1、fc00::/7、fe80::/10、fec0::/10、64:ff9b::/96；fetchPublic 的 setTimeout(controller.abort, remaining) 在 finally 中才 clearTimeout，确实覆盖了 readLimitedBody 的 body 读取，非 2xx/redirect/超限都调用了 response.body.cancel()。body deadline 与 map/redirect 修复成立。",
      "residual": "batch deadline 无真实取消（见 SEC-2）；IPv6 特例仍缺 6to4 2002::/16、Teredo 2001::/32、NAT64 内嵌 IPv4 解码、::a.b.c.d 形式；校验用 DNS 与实际建连不是同一个解析结果（TOCTOU 未消除）。"
    },
    {
      "round1_item": "G6 缺失",
      "status": "FIXED（触发层）",
      "evidence": "checks.js::CHECK_DEFINITIONS 定义 concept_history/counterfactual/setting_audit，template_version=p2-checks-v1，输出 status=pending_human_review；runOnce 调 attachChecks 并对 checks_triggered 计数；回归测试覆盖多模板触发。",
      "residual": "审批不要求 check 已裁决（见 G6 说明）。"
    },
    {
      "round1_item": "重复 run 文件冲突",
      "status": "FIXED（跨 run）/PARTIAL（run 内）",
      "evidence": "storage_id 改为 `${candidate_id}_${run_id}` / `${event_id}_${run_id}`；回归测试连跑三次 fixture run 均成功，且第二次不带 review 时旧 current 不变。",
      "residual": "同一 run 内若两条 signal 产生相同 signal_id（同 URL+同 published_at+同标题，如 config 里重复列出同一 feed/repo），storage_id 相同，appendJson 的 overwrite:false 抛 IMMUTABLE_EXISTS，把整轮跑成 fatal；无 run 内去重。"
    },
    {
      "round1_item": "status 三态不足",
      "status": "NOT FIXED（按 2.4.6 定义）",
      "evidence": "index.js::main 的 status 只用 score.js::llmConfig 的 env 结果（missing / misconfigured[仅 endpoint 非法] / available）加 budget 读数；scoreCandidate 在候选上写 llm_state='misconfigured'，但没有任何地方把它持久化，status 永远不会因为“上次调用传输失败”而报 misconfigured。",
      "residual": "2.4.6 明确要求“transport 存在但上次调用失败 = misconfigured，不能装作 healthy”，当前实现做不到。"
    }
  ],
  "GATE_TABLE": [
    {
      "gate": "G1 配置版本锁定（manifest/config/prompt/template/hash/run binding）",
      "verdict": "PARTIAL",
      "evidence": "config.js::loadConfig 用 hashObject({profile,rules,sources,methodology,rubric}) 得 config_hash；createRunManifest 记录 config_hash、config_version、methodology_version、prompt_version、prompt_template_version、profile_id、rules_version、三个 snapshot_hash、source_ids、limits、review_binding。prompt_version=sha256(rubric)[0:10] 与 prompt_template_version=PROMPT_VERSION(rubric) 已分离（scoring/prompt.js）。",
      "reasoning": "run 级锁是真锁且字段齐；但 (1) 实际用于生成分数的模板标识 prompt_template_version 没有被传到 scoreCandidate（index.js::runOnce 只传 promptVersion=config.prompt_version），候选与 publication 记录里只有 prompt_version，模板变更在分数记录上不可追溯；(2) reviews.js::latestReviews strict 不校验 prompt_version，声称的“review 绑定 prompt_version”未实现，只记录；(3) 每日预算上限 40 不在 manifest.limits 里，run 不锁定预算配置；(4) manifest 的 limits 里 max_urls/concurrency 与实际行为不符（见 SEC-2）；(5) status:started 只存在于内存，崩溃后无法识别未完成 run。",
      "minimal_fix": "scoreCandidate 增加 promptTemplateVersion 并写入分数记录与 publication item；strict 过滤加 prompt_version 与 prompt_template_version 双校验；manifest.limits 增加 budget_limit 并在 scoreCandidate 透传；runOnce 开始即写 manifest(status=started) 并在完成时原子更新（可用 run-<id>.started.json + 最终 manifest 两步，或允许 manifest 覆盖写并保留 started_at/status 历史）。",
      "regression_test": "test：构造 prompt_template_version 与 review 记录不一致的 review，断言 approvedCandidateIds 不含该候选；test：对候选断言 prompt_template_version 存在且等于 manifest 值；test：manifest.limits.budget_limit 与 readBudget 的 limit 一致。"
    },
    {
      "gate": "G2 抓取失败隔离（单项失败不吞批次、fatal 上抛正确）",
      "verdict": "PARTIAL",
      "evidence": "fetch.js::failure 覆盖 9 个失败码并保留 http_status/response_headers/redirect_chain/fetch_error；adapters 中每个 repo/feed 独立 fetchPublic，单个失败只 push 一条失败项；index.js::runOnce、mergeable、publishSnapshot 三重排除 failed/partial；配置损坏（config.js::loadConfig 抛错）、路径逃逸（store.js::safeFileId）、预算账本损坏（readJson 抛错）都未被吞，会直接上抛。",
      "reasoning": "隔离与 fatal 的骨架是对的，但有四处偏离 2.2：(1) BLOCKED_URL 这类安全判定被 fetchPublic 降级为单项失败而不是上抛，与“安全策略错误必须上抛”冲突（初始配置 URL 被拦同理）；(2) `error instanceof TypeError` 一律映射 HTTP_ERROR，会把编程错误伪装成抓取失败；(3) collectWithDeadline 用 Promise.race 放弃而不取消，批次超时的 orphan fetch 仍在跑；(4) max_urls=8 未实现，最坏情况一次批次是 1(arXiv)+1(bioRxiv)+8(repos)+8(feeds)=18 个请求，外加每跳 redirect 不计入。",
      "minimal_fix": "fetchPublic 增加 options.fatalOnBlocked（或对 redirect/DNS 解析出的私网地址直接 throw BLOCKED_URL）；去掉 TypeError 通配，只按 err.code/err.cause.code 白名单映射；collectWithDeadline 传 AbortSignal；runOnce 前置断言 enabled source 的 endpoint/feed/repo 总数 ≤ max_urls，超出即 fatal 配置错误。",
      "regression_test": "test：redirect 指向 127.0.0.1 时 fetchPublic 抛 BLOCKED_URL（而非返回 failed 项）；test：max_urls=1 而 config 含 2 个 feed 时 runOnce 以 CONFIG_MAX_URLS 失败；test：adapter 抛出的非网络 TypeError 不被转成 HTTP_ERROR。"
    },
    {
      "gate": "G3 安全 URL 控制（字面量 + DNS A/AAAA + 逐跳 redirect + IPv4/IPv6 + 凭据/cookie + deadline/bytes/压缩）",
      "verdict": "PARTIAL",
      "evidence": "url.js::assertSafeUrl 检查协议、凭据、localhost/.local/.internal、IPv4 私网/保留/组播、IPv6 私网；assertSafeUrlResolved 解析 A/AAAA 并逐条重跑 assertSafeUrl；fetch.js::fetchPublic 每跳前调用 assertSafeUrlResolved，redirect:manual 且 hops>3 即 BLOCKED_URL，非 2xx/redirect/截断均 cancel body，readLimitedBody 以流式方式在解压后的字节上封顶（undici 透明解压，对压缩炸弹这一侧有效），全程无 cookie jar、请求头固定。",
      "reasoning": "主体控制是真的，缺的是边界完备性：(1) IPv6 只处理 mapped/loopback/ULA/link-local/site-local/NAT64 前缀本身，未解码 6to4(2002::/16)、Teredo(2001::/32)、NAT64 内嵌 IPv4(64:ff9b::/96 的末两段)、以及 IPv4-compatible(::a.b.c.d) —— 例如 ::127.0.0.1 展开后既非 mapped 也非 loopback，isPrivateIPv6 返回 false 而放行；(2) 校验用 lookup 与 fetch 建连是两次解析，TTL=0 的 rebinding 仍可绕过（README 已承认需 egress 代理，但这属于残余风险而非已修）；(3) max_redirects 只拦跳数，不限制单跳响应体大小与总跳跃字节；(4) max_urls/concurrency 声明未实现；(5) 无 egress 白名单，LLM endpoint 同样受 env 支配。",
      "minimal_fix": "在 isPrivateIPv6 中对 2002::/16、2001::/32、64:ff9b::/96 与 ::/96 的 IPv4-compatible 形式解出内嵌地址并交给 isPrivateIPv4；为 assertSafeUrlResolved 返回已校验地址，交给 fetch 的 custom dispatcher/lookup 固定解析结果（或直接拒绝非 HTTP 代理场景下无法钉住的目标）；max_urls 计数器在 fetchPublic 层全局累加。",
      "regression_test": "test：断言 http://[::127.0.0.1]/、http://[2002:7f00:1::]/、http://[64:ff9b::a00:1]/、http://[2001:0:0:0:0:0:7f00:1]/ 全部 BLOCKED_URL；test：注入返回 TTL=0 的 lookup，两次解析不同地址时抓取失败而不是放行（需要 dispatcher 注入点）。"
    },
    {
      "gate": "G4 正文完整性（17/19 字段 + GBK + Atom/RSS/JSON + HTML 正文/脚注/代码块）",
      "verdict": "PARTIAL",
      "evidence": "normalize.js::SIGNAL_FIELDS 与返回对象包含全部 19 个规定字段（source_url/final_url/source_type/fetched_at/http_status/content_type/charset_used/charset_source/page_title/author/published_at/extractor_version/content_hash/raw_ref/text_ref/truncated/original_chars/fetch_status/skip_reason）；charset 三级检测 header→meta(前 2048)→utf-8，gb2312→gbk 走 gb18030 解码；store.js::appendRaw 在 textBody!==rawBody 时写独立 .text.txt 并给出各自 hash/ref；四路适配器回放测试覆盖 Atom/RSS/JSON/HTML。",
      "reasoning": "字段与 GBK 达标，raw/text 分离达标；但“正文完整性”仍不完整：(1) cleanHtml 用 `\\s+ → ' '` 折叠空白，<pre>/<code> 的缩进与换行全部丢失，代码块只剩文字串（测试只断言 `const answer = 42;` 存在）；(2) 只解 5 个命名实体，&nbsp;/数字实体/CDATA 残留；(3) 脚注只保留可见文本，没有 <sup>/id 与脚注目标的关联，也不采集 link 结构；(4) decode(fatal:false) 使 DECODE_FAILED 实际不可达，编码错误静默降级为替换字符并通过 fetch_status=ok；(5) 逐 entry content_hash 继承父 feed（见 PROVENANCE_FINDINGS-6）。",
      "minimal_fix": "cleanHtml 改为块级元素插入换行、pre/code 内保留原始空白（分支处理，不做 \\s+ 折叠）；实体解码扩到 &nbsp; 与 &#NNN;/&#xNN;；显式产出 footnotes[] 与 code_blocks[]（或至少标记 extractor_version 升级并记录 has_pre/has_footnote 布尔）；声明的 charset 用 fatal:true 解码，失败时回退并写 charset_fallback=true/decode_lossy=true。",
      "regression_test": "test：含缩进的多行 <pre> 断言 text_body 保留换行与两个以上空格；test：<p>1<sup>a</sup></p> + 脚注文本断言能关联或至少记录 has_footnote；test：header 声明 gbk 但内容为非法 GBK 字节时，输出 decode_lossy=true 而非静默乱码；test：同一 Atom feed 内两条 entry 的 content_hash 不同。"
    },
    {
      "gate": "G5 来源独立性（identity/merge window/independence_group/relation）",
      "verdict": "PARTIAL",
      "evidence": "merge.js::mergeSignals 全程零 LLM，确定性；identityFor 取 DOI / arXiv(id, 去版本) / GitHub(owner/repo)；同 URL 规范化后合并；标题 Jaccard≥0.62 且日期窗口 45 天内合并；输出 event_id、independence_group=ind_<hash>、evidence[].relation、source_count、merged_by、merge_confidence。",
      "reasoning": "确定性、无 LLM、字段齐备这三点成立；但语义有四处问题：(1) GitHub 身份不含 tag/commit/version，同一 repo 的 v1.2.0 与 v1.3.0 永远被合并成一个事件（clean run 的 19 events 很可能就是被这条规则压出来的），发布项会把两个版本混为一条；(2) 日期解析失败时（CDATA 包裹的 pubDate、非 ISO 格式）走 `jaccard >= Math.min(titleThreshold,0.8)` 分支，完全不做窗口约束，任意年代的相似标题都会合并；(3) 单链聚类可传递，A~B、B~C 合并后 A 与 C 可相隔 90 天；(4) 无论独立性是否可确认，一律生成 ind_<hash>，而 rules.md 要求“不能确认的独立性标记 unknown”；relation 恒为 context_only，supports/contradicts 从不产出；source_count 按 source_type 去重，两个不同 official RSS 只算 1。",
      "minimal_fix": "identityFor 的 GitHub 改为 `github:owner/repo@${version||commit||''}`；日期缺失时禁止标题合并（或强制 merge_confidence='low' 且 independence_group='unknown'）；relation 由显式规则（同 identifier→supports，冲突型号→contradicts，其余 context_only）填；source_count 改为按 publisher+source_id 去重。",
      "regression_test": "test：同一 repo 的 v1.2.0 与 v1.3.0 两条 release 产出 2 个 event；test：两条 published_at 均不可解析、标题相似度 0.7 的条目不被合并（或 independence_group==='unknown'）；test：同 identifier 的两条证据 relation==='supports'。"
    },
    {
      "gate": "G6 检查项按需触发（三类 checks + 人工隔离）",
      "verdict": "PARTIAL",
      "evidence": "checks.js::detectChecks 对 page_title/title/summary/body/metadata.topic/categories 拼成的语料跑三条正则，命中输出 {check_id,label,triggered,trigger_reason,template_version,prompt_template,status:'pending_human_review',result:null}；attachChecks 同时写 verification.checks；checkSummary 统计；runOnce 把 checks 挂到候选并计入 checks_triggered。",
      "reasoning": "触发层与模板层达标（P2 只要求“按需触发”）；但人工隔离只有一半：(1) recordReview 接受 check_results 但从不校验其完整性，review 在 checks 全为 pending_human_review 时也可 approve，publication 里 checks 仍是 pending 却被标 evidence_status=reviewed；(2) 正则质量问题：`ai\\b` 无左边界，会命中 Thai/Dubai 等词；body 对 HTML 页是整页正文，长文几乎必然命中 concept_history，触发率偏高（自报 31 条中触发 15 条，与此一致）；(3) 无测试覆盖“未裁决 check 不得 approve”。",
      "minimal_fix": "recordReview 在 checks.length>0 且 check_results 中同 check_id 的 status 不为 resolved/skipped 时拒绝 approve（或以 checks_unresolved=true 显式记账并在 publication 中透出）；`ai\\b` 改为 `\\bai\\b`，概念史仅匹配 title+summary。",
      "regression_test": "test：带 concept_history 触发的候选在 --approve 时若 check_results 为空则抛 REVIEW_CHECKS_PENDING；test：标题 Thai food 不触发 concept_history。"
    },
    {
      "gate": "G7 预算严守（reserve-before-call、双采样、≤40、跨进程 lock、损坏账本 fatal、真实调用边界）",
      "verdict": "PARTIAL",
      "evidence": "score.js::scoreCandidate 在两次采样之前一次性 reserveBudget(root,2)，两次采样都用同一 blind prompt，均值 Math.round，任一失败 return score_failed=true 且不产生 score，settle 只累加 consumed 从不退款；budget.js::reserveBudget 用 enqueue 进程内串行 + withBudgetFileLock(fs.mkdir) 跨进程互斥 + atomicWriteJson(tmp→rename)；readBudget 对非法 JSON 抛错（fatal 成立）；limit 默认 40，40/2=20 条/日封顶。",
      "reasoning": "机制骨架正确，但有三处实打实的问题：(1) 跨零点：dateKey 变化时 readBudget 直接返回全新 state，先前 reserve 的 token 消失，settleBudget 抛 Unknown budget reservation——而这个抛出发生在 scoreCandidate 的 catch 内，会把原本的评分失败替换成未捕获异常，整轮 runOnce 变 fatal；(2) stale 锁阈值 120s 大于等待上限 10s，任何 kill -9 遗留的锁目录都会让接下来 110s 内的 reserve/settle 一律 BUDGET_LOCK_TIMEOUT（且该抛出同样未在 scoreCandidate 内处理，直接 fatal）；(3) 材料内没有任何真实 LLM 调用、供应商 usage、多进程并发或 kill 恢复的痕迹，G7 的真实链路属于 UNVERIFIED。",
      "minimal_fix": "budget state 增加 open_reservations 跨日继承（滚动归档前一日并保留未 settle 的 token）；stale 阈值改为小于等待上限（如 stale=5s < wait=10s）或用 pid+启动时间判活并心跳刷新 mtime；日期与时间注入 now() 以便测试；settleBudget 的 unknown token 改为返回 {ok:false, reason:'UNKNOWN_TOKEN'} 而非抛错，由调用方记 score_error。",
      "regression_test": "test（注入 now）：reserve 于 23:59:59、settle 于次日 00:00:01 成功且 consumed 计入前一日；test：预先 mkdir budget.json.lock 并设 mtime 为 5s 前，随后 reserve 在 10s 内成功；test：两个 node 子进程各 reserve 25 次（limit 40），断言最终 reserved<=40 且无失败账本损坏。"
    },
    {
      "gate": "G8 人工核读隔离（严格绑定、failed/partial 过滤、event 全员通过、旁路）",
      "verdict": "PARTIAL",
      "evidence": "reviews.js::latestReviews strict 校验 run_id/config_hash/candidate_hash（candidate_id 为键，per-candidate 比对）；publishSnapshot 先过滤 failed/partial 再取 approved；“event 只有在全部成员本轮通过才发布”；index.js::runOnce 对 --approve all 有 fixture-only 守卫（APPROVE_ALL_FIXTURE_ONLY）；回归测试覆盖旧 review 不能授权新 run、无 review 时返回 NO_PUBLISHED_SNAPSHOT。",
      "reasoning": "主路径的人工隔离成立，但存在四个具体漏洞：(1) publishSnapshot 的 forceApprovedIds 参数可以被库级调用方直接传入，完全绕过 approvedCandidateIds，产出 evidence_status=review_incomplete 的条目并写 publication、翻转 current.json（严重度见 SEC-1）；(2) 未评分的候选可被 approve 并发布（fixture-brief.md 里两条 item 都是 score: 未评分，且已 reviewed），与“高分才进必读/摘要按分档”的意图相反；(3) 2.4.7 的“每日必读 ≤5 条”和摘要字数分档在代码中不存在（renderSnapshot 直接输出 summary），而 2.4.10 又规定模型不得输出摘要——两条规格互相冲突，需要 Lead 裁定，但 ≤5 上限本身无歧义且未实现；(4) 合并事件的发布项只取 representative 的 score/is_s_tier，若代表条目未评分而另一成员 92 分，发布项会显示“未评分”，属证据显示失真。",
      "minimal_fix": "删除 publishSnapshot 的 forceApprovedIds 参数（测试需要则改为注入 approvedCandidateIds 的纯函数依赖）；审批前要求候选具备 score 或显式 unscored=true 且 publication 中透出 unscored_reason；实现 max_publish_items=5（按 is_s_tier/raw_score 降序截断，截断数与丢弃 ids 计入 manifest）；合并事件的 score 改为 members 的显式聚合（max 或 null+per_member_scores），is_s_tier 取任一成员为真并标注来源成员。",
      "regression_test": "test：调用 publishSnapshot 传入 forceApprovedIds 应抛 TypeError/UnknownOption（或该参数不存在）；test：6 条全部 approved 的候选发布后 items.length<=5 且 manifest.counts.publish_truncated===1；test：合并事件中代表条目无 score、成员有 92 分时发布项 score 不为 未评分。"
    },
    {
      "gate": "G9 原始资料不可变（raw append-only、atomic commit、crash/重复 run）",
      "verdict": "PARTIAL",
      "evidence": "store.js::appendRaw 以 fetched_at+content_hash 前缀+随机串命名，raw/text/json 三件都 overwrite:false；appendJson 的 storage_id 带 run_id；util.js::atomicWrite 用同目录 tmp + fsync(file) + rename；回归测试连跑 3 次 fixture run 均成功，publication 指针可正确迁移并把旧 run 置 stale。",
      "reasoning": "顺序场景的 append-only 成立，但不可变性在并发/崩溃语义下没被真正强制：(1) overwrite:false 是 fs.access 后 fs.rename 的 TOCTOU，POSIX rename 会静默替换已存在的目标——两个进程写同一路径时后者覆盖前者，且没有任何 O_EXCL/link 保护；(2) 只 fsync 文件不 fsync 目录，rename 本身可能在掉电后丢失；(3) manifest 只在 run 结束时写入（status 从未以 started 落盘），中途崩溃留下一堆无 manifest 的候选，status 命令无从识别；(4) publishSnapshot 先写 run.json、后写 current.json，崩在中间会留下“有 publication 但 current 缺失”的状态，brief 报 NO_PUBLISHED_SNAPSHOT，且没有修复入口；(5) 发布前 manifest 已标 status=completed，publication 抛非 NoPublishedSnapshot 错误时 manifest 撒谎；(6) run 内重复 signal_id 会让 appendJson 撞 IMMUTABLE_EXISTS 而 fatal。",
      "minimal_fix": "atomicWrite 的 overwrite:false 改为 tmp 写完后 fs.link(tmp,target)（EEXIST 即 IMMUTABLE_EXISTS）再 unlink tmp，并在成功后 fsync 目录；writeRunManifest 支持两阶段（started 立即写，completed 允许一次受控更新并保留 status_history）；publishSnapshot 增加 repair/verify 子命令（指针缺失时按 run_id 重建 current.json）；runOnce 在 append 前按 signal_id 去重并对重复项记 duplicate_signal 计数；publication 成功后再写 manifest 或把 publication 结果写回 manifest。",
      "regression_test": "test：两个子进程同时 appendRaw 到同一 raw_id，断言恰好一个成功、另一个 IMMUTABLE_EXISTS 且文件内容为胜者；test：删除 current.json 后运行 repair 能恢复指针；test：kill -9 模拟中途崩溃后 status 输出 incomplete_runs 包含该 run；test：同一 fixture 内两条完全相同的 signal 不导致整轮失败且计数 duplicate_signal=1。"
    }
  ],
  "PROVENANCE_FINDINGS": [
    {
      "id": "PROV-1",
      "finding": "SignalItem 没有顶层 source_id",
      "evidence": "normalize.js::normalizeSignal 返回对象不含 source_id（即便 applyLockedSourceConfig 传入也被丢弃），source_id 仅存在于 source_provenance.source_id 与 metadata.source_id。",
      "impact": "index.js::sourceDefinition 依赖 `signal.source_id || signal.source_provenance?.source_id` 的回退才成立；任何直接读 candidate.source_id 的下游（含未来 P3）会拿到 undefined，审计字段清单要求的 source_id 追溯要靠嵌套路径。",
      "fix": "normalizeSignal 顶层补 source_id，取值 input.source_id || metadata.source_id || source_provenance.source_id。"
    },
    {
      "id": "PROV-2",
      "finding": "RSS 条目没有稳定 identifier",
      "evidence": "adapters.js::parseAtomLike 把 <id> 只用作 href 回退（atomId 仅在 /^https?:/ 时当链接用），identifier 只从 arXiv 正则推出；<guid> 完全未读取。RSS 条目 identifier/version 为 null。",
      "impact": "RSS 侧 identityFor 只能退到 URL/标题，feed 改版或链接带参数时会漏合并或误合并；source_provenance.identifier 字段为空的条目无法在 publication 中按标识追溯。",
      "fix": "Atom 取 <id>、RSS 取 <guid> 作为 identifier（保留 raw 值），必要时与 link 分开记录（identifier_kind='guid'）。"
    },
    {
      "id": "PROV-3",
      "finding": "final_url 被规范化，与 HTTP 实际最终地址不再同义",
      "evidence": "normalize.js::normalizeSignal 对 final_url 调 canonicalizeUrl（去 utm、排序参数、去 hash），而 redirect_chain 保留原始逐跳地址。",
      "impact": "追溯“实际抓取到哪个 URL”必须读 redirect_chain 末项或 metadata.response_url，final_url 单独使用会误导（fixture-brief 显示 utm 被剥离）。字段语义应显式写明。",
      "fix": "保留 final_url=实际末跳原始地址，新增 canonical_url 承载规范化结果（merge 用 canonical_url）。"
    },
    {
      "id": "PROV-4",
      "finding": "raw_ref/text_ref 是绝对路径，且派生条目会重复整份 feed",
      "evidence": "store.js::appendRaw 用 path.join(root,'data','raw',...) 写入并回填到候选；adapters.js::entryBase 令 raw_body=parentRaw，因此同一 feed 的每个 entry 都写一份完整 feed 副本作为 raw，text_ref 另写一份 entry 文本。",
      "impact": "publication 与候选 JSON 里带本地绝对路径（跨机不可用、泄露目录结构）；raw 体积按 entry 数线性放大（最多 8 倍）；“raw_ref 指向该条目的原始响应”这一语义对派生条目并不成立，应表述为“父 feed 响应”。",
      "fix": "raw_ref 存相对 ROOT 的路径；派生条目记录 parent_raw_ref + entry_locator（feed 内 offset/index 或 entry 的 sha256），只为 feed 写一份 raw。"
    },
    {
      "id": "PROV-5",
      "finding": "配置锁重建（applyLockedSourceConfig）会清空再重建 provenance，但保留了继承来的 hash",
      "evidence": "index.js::applyLockedSourceConfig 传 source_provenance:undefined、provenance:undefined、raw_ref:null、text_ref:null，再让 normalizeSignal 重建；identifier/version/source_rating/publisher 由 config + signal 回填，metadata 记录 rating_source='config'、config_source_version。",
      "impact": "字段级没有发现丢失（http_status/charset/response_headers/redirect_chain/fetch_error/parser_error 都在 ...signal 里保留，text_hash 也保留）；但 content_hash 若在 signal 上存在就被原样沿用，所以继承缺陷不会被配置锁修正；此外 config 以 source_rating 覆盖 fixture/adapter 声明的评级（fixture 的 'A' 被压成 'C'），使夹具产物不再代表真实评级分布。",
      "fix": "重建时同时清除继承的 content_hash，改由 entry 级 hash 生成；config 覆盖评级时显式保留 rating_origin（config/declared）并写 rating_overridden=true。"
    },
    {
      "id": "PROV-6",
      "finding": "（HIGH）派生条目的 content_hash 继承父 feed，不具内容区分度",
      "evidence": "adapters.js::entryBase 设 raw_body=parentRaw、content_hash:undefined → normalizeSignal 计算 rawHash=sha256(整份 feed)。test/p2-regression.test.js 断言 arxiv.source_provenance.content_hash===sha256(atom)（atom 为整份文档）。fetch.js::failure 令失败项 content_hash=sha256('')，所有失败项同值。",
      "impact": "同一 feed 的多条目、以及全部失败项，content_hash 相同：逐条 provenance 的“内容指纹”名存实亡；review 的 candidate_hash 实际只等于 feed 指纹，不能证明“审的是这条内容”；若将来有按 hash 的反查/去重逻辑会直接误合并。当前授权绕过被 run_id+candidate_id 挡住（strict 逐 candidate_id 比对），所以定级 HIGH 而不是 CRITICAL。",
      "fix": "派生条目新增 entry_hash=sha256(entry 原文块或 text_body+identifier+version)，写进 source_provenance.content_hash 之外的独立字段并作为 review 的 candidate_hash 来源；失败项 content_hash 置 null 并另记 failure_fingerprint。",
      "regression_test": "同一 Atom 文档两条 entry → 两者 entry_hash 不同、candidate_hash 不同；review A 的 candidate_hash 不能等于 B 的。"
    },
    {
      "id": "PROV-7",
      "finding": "失败诊断保留完整",
      "evidence": "fetch.js::failure 把 http_status、response_headers（content-type/content-length/location/etag/last-modified）、redirect_chain、fetch_error 放进 extra，normalizeSignal 显式保留这几个字段；解析失败额外带 parser_error 与父 feed 的完整 raw。",
      "impact": "正向结论：Round-1 的“失败不留诊断”已修，且回归测试断言 503 场景 http_status/response_headers/redirect_chain 均在。",
      "fix": "无需修复，但应补一条测试覆盖 DNS_RESOLUTION_FAILED 与 CONTENT_TRUNCATED 的诊断字段。"
    }
  ],
  "CONFIDENCE_FINDINGS": [
    {
      "id": "CONF-1",
      "finding": "盲化输入结构上是干净的",
      "evidence": "scoring/prompt.js::buildBlindInput 只返回 published_at/title/summary 三键；test/scoring.test.js 断言 key 集合、断言 prompt 不含来源域名/old_score/tags/source_rating。",
      "verdict": "PASS（结构层）"
    },
    {
      "id": "CONF-2",
      "finding": "（MEDIUM）blind prompt 里带进了门槛阈值",
      "evidence": "buildBlindPrompt 把整份 rubricText 拼进系统提示，而 config/rubric.md 正文含“S 级判定使用兴趣加权前总分（>=90）”与“双采样任一次失败…score_failed”。",
      "impact": "2.4.2 明确“不给来源名/来源权重/旧分数/门槛/tags”，当前把 S 级门槛 90 直接告诉了模型，模型可围绕阈值放分；这是可测的口径违反，不是风格问题。",
      "fix": "把 rubric 拆成 axis_definition（入 prompt）与 threshold_policy（留在 rules.md，不注入）；或注入前剔除含 '>=90' / 'S 级' 的段落。",
      "regression_test": "断言 buildBlindPrompt 输出不含 '>=90'、'S 级'、'threshold'。"
    },
    {
      "id": "CONF-3",
      "finding": "（MEDIUM）来源信息可通过 summary 文本泄漏",
      "evidence": "publishable 摘要来自抽取正文（fetch.js 的 textBody.slice(0,4000) 或 feed 的 description），常含站点名、栏目名、“Posted by …”。",
      "impact": "盲化只是字段级，不是内容级；验收标准 3（带名/不带名各打一次比较分差）在此实现下无法保证干净对照。",
      "fix": "在 buildBlindInput 之前做最小去品牌处理（去 source_id/publisher 字串与 URL），或明确记录 blind_input_leak_risk 并在验收时以人工样本评估。"
    },
    {
      "id": "CONF-4",
      "finding": "三轴确实分离，source_rating 未挪用为事实真伪",
      "evidence": "normalizeSignal 独立构造 fact_credibility / fact_confidence / news_importance / interest_score；merge 只把 source_rating 放进 evidence 展示字段；publishSnapshot 输出 source_ratings 数组但不参与任何布尔判定；score.js 只在 base 里透传 fact_confidence/news_importance，不参与打分。",
      "verdict": "PASS"
    },
    {
      "id": "CONF-5",
      "finding": "（MEDIUM）review 后 evidence_status 与事实可信度发生语义混淆",
      "evidence": "snapshot.js 在人工 approve 后把快照 evidence_status 置为 'reviewed'/'human_reviewed'，而 item.fact_confidence.level 永远是 'unknown'（recordReview 没有 fact_confidence 参数，CLI 也不采集）。fixture-brief.md 即为 'evidence_status: reviewed' 与 'fact_confidence: unknown' 并存。",
      "impact": "methodology.md 要求三层判断分离；把“人工点过 approve”命名为 evidence_status=reviewed 容易被读成“证据已核实”，与 fact_confidence=unknown 冲突。",
      "fix": "改名 human_review_status（reviewed_by/reviewed_at 已有），evidence_status 仅由 fact_confidence 派生；recordReview 增加 fact_confidence_patch 与 method_tags 采集。"
    },
    {
      "id": "CONF-6",
      "finding": "（MEDIUM）2.6 的六个方法论字段虽有位置，但 CLI 从不填写",
      "evidence": "reviews.js::recordReview 接受 method_tags/perspective_note/alternative_explanations，但 index.js 两条 approve 路径都传默认值（[]、''、[]）；无交互式核读入口。",
      "impact": "字段存在（2.6 只说“字段要留”，勉强满足），但“人工核读”被压缩成布尔开关，方法标签/替代解释永远为空，publication 里这三个字段没有信息量。",
      "fix": "增加 --review-file <json> 入口（一条候选一份核读记录，含六个字段与 check_results），保留 --approve 仅用于 fixture。"
    },
    {
      "id": "CONF-7",
      "finding": "（MEDIUM）evidence 轴与盲化输入自相矛盾",
      "evidence": "rubric.md 第 4 轴要求“方法、版本、数据或出处可核查程度”，而 buildBlindInput 只给标题与摘要（无全文、无 DOI/版本、无方法细节）。",
      "impact": "模型无法真正评估方法可核查性，只能用摘要措辞猜；这是任务书内部的口径冲突（2.4.2 与 2.4 第 4 轴），实现方不应自行取舍。",
      "fix": "需 Lead 裁定：或允许 evidence 轴输入 identifier/version/是否有方法段的布尔标记（不泄露来源名），或明确 evidence 轴由人工核读而非 LLM 打分。"
    },
    {
      "id": "CONF-8",
      "finding": "（LOW/MEDIUM）发布项分数与 S 级只取代表条目",
      "evidence": "snapshot.js 合并事件分支 `...representative, ...groupedRepresentative`，而 groupedRepresentative 恒等于 members[0]；score/is_s_tier 未被聚合，source_ratings 却做了并集。",
      "impact": "发布项可能显示“未评分”却挂着两条不同评级的来源，读者会高估证据等级；S 级可能被代表条目掩盖。",
      "fix": "发布项输出 per_member_scores 与聚合分（max 或 null），is_s_tier 标注来自哪个成员。"
    }
  ],
  "SECURITY_FINDINGS": [
    {
      "id": "SEC-1",
      "severity": "HIGH",
      "title": "publishSnapshot 的 forceApprovedIds 构成库级发布旁路",
      "evidence": "snapshot.js::publishSnapshot 签名含 forceApprovedIds；approved 分支 `forceApprovedIds ? new Set(forceApprovedIds) : await approvedCandidateIds(...)`。index.js 未使用该参数，CLI 不可达。",
      "failure_mode": "任何 import snapshot.js 的代码（未来 P3 插件、维护脚本、误写的测试）传入 id 集合即绕过 strict review 绑定：reviewed 过滤器放行，review 映射查不到 → 条目 evidence_status='review_incomplete'，但 items 非空 → 写 <run_id>.json/.md 并把 current.json 指向它。结果是“未经核读的内容成为 current 必读”，同时不可变发布件被污染。",
      "minimal_fix": "删除该参数；需要测试替身时把 approvedCandidateIds 作为可注入依赖（默认实现保持不变），或在函数内强制 `if (forceApprovedIds && runManifest.mode!=='fixture') throw`。",
      "regression_test": "test：publishSnapshot 传 forceApprovedIds 时抛错，且 current.json 不变；test：static grep 断言 snapshot.js 不含 forceApprovedIds 标识符。"
    },
    {
      "id": "SEC-2",
      "severity": "HIGH",
      "title": "batch deadline 不取消底层网络任务，且 max_urls/concurrency 未实现",
      "evidence": "index.js::collectWithDeadline 用 Promise.race([adapter.collect({fetchOptions:{...}}), setTimeoutReject])，fetchOptions 不含 signal；fetch.js::fetchPublic 自建 AbortController，不接受外部 signal；manifest.limits 声明 concurrency=3、max_urls=8，代码中无并发调度、无 URL 计数。",
      "failure_mode": "批次超时后 runOnce 抛 BATCH_DEADLINE（fatal 成立），但已发出的 fetch 继续跑到各自 20s 上限，进程无法按时退出（挂起到 ~20s×在飞请求数）；声称的 8 URL/并发 3 只是签名，实际是串行且最坏 18 请求 → manifest 与实际行为不符，作为“锁定配置”的可信度打折。",
      "minimal_fix": "适配器与 fetchPublic 接受外部 signal，用 AbortSignal.any([外部signal, AbortSignal.timeout(remaining)])；collectWithDeadline 用 AbortController 在所有适配器间共享并在超时 abort，且 await 所有 settle；实现并发 3 的池与全局 URL 计数器（含 redirect 跳）。",
      "regression_test": "test：令 adapter.collect 返回一个永不 resolve 但监听 signal 的 Promise，触发批次超时，断言其 abort 事件被触发且 runOnce 在 deadline+ε 内 reject；test：config 启用 2+ feed 时断言实际 fetchPublic 调用次数 ≤ max_urls。"
    },
    {
      "id": "SEC-3",
      "severity": "MEDIUM",
      "title": "IPv6 特殊保留段解析不完整 + 校验与实际建连 TOCTOU",
      "evidence": "url.js::isPrivateIPv6 只处理 mapped/::1/全零/fc00::/7/fe80::/10/fec0::/10/64:ff9b::/96 前缀本身；expandIPv6 对 ::127.0.0.1 展开为 0:0:0:0:0:0:7f00:1，落入“非 mapped、非 loopback”分支被放行；assertSafeUrlResolved 的 lookup 结果未钉到 fetch 连接。",
      "failure_mode": "通过 6to4(2002:7f00:1::)、Teredo、NAT64 内嵌 IPv4、IPv4-compatible 形式可构造指向内网的 URL 绕过门禁（取决于主机是否启用相应路由）；DNS TTL=0 的两次解析不一致可绕过 rebinding 检查。",
      "minimal_fix": "对 2002::/16、2001::/32、64:ff9b::/96、::/96 解出内嵌 IPv4 交给 isPrivateIPv4；对解析结果与连接地址做绑定（undici Agent 的 custom lookup 或显式 IP 直连 + Host 头）。",
      "regression_test": "test：上述四种字面量逐一断言 BLOCKED_URL；test：lookup 两次返回不同地址时抓取被拒绝。"
    },
    {
      "id": "SEC-4",
      "severity": "MEDIUM",
      "title": "安全策略错误被降级为单项失败而非 fatal",
      "evidence": "fetch.js::fetchPublic 对初始 URL 的 BLOCKED_URL、每跳 assertSafeUrlResolved 的 BLOCKED_URL、redirect 到私网、跳过 3 跳都 `return failure(...)`；config/rules.md 与任务书 2.2 要求“安全策略错误必须上抛”。",
      "failure_mode": "SSRF 尝试（或被劫持的 feed 跳到内网）在一次 run 里只表现为一条 skip_reason=BLOCKED_URL 的失败项，run 退出码 0，无告警；运营者不会发现配置被投毒。",
      "minimal_fix": "区分“配置中声明的 URL 被拦”（fatal 配置错误）与“源内容触发的跳转被拦”（至少计数并在 run 结束时以非零退出码/告警字段上报），两者都不静默。",
      "regression_test": "test：feed 返回 302→http://169.254.169.254/ 时 runOnce 以 BLOCKED_URL 结束且 exitCode!=0；test：初始 endpoint 为私网时 loadConfig 后立即 fatal。"
    },
    {
      "id": "SEC-5",
      "severity": "MEDIUM",
      "title": "LLM 客户端残余缺口：非 2xx 不 cancel、无响应体上限、无端点白名单",
      "evidence": "score.js::createLlmClient 在 `!response.ok` 时直接 throw，未 `response.body?.cancel()`；`await response.json()` 无字节上限；endpoint 来自 QX_LLM_ENDPOINT，仅做 assertSafeUrl/Resolved，不限制主机。",
      "failure_mode": "非 2xx 反复重试时连接/套接字未及时释放；恶意/失控端点可返回超大 JSON 撑内存；env 被污染时 API key 与候选正文可被发往任意公网主机（外泄）。",
      "minimal_fix": "非 2xx 前 cancel body；读取响应用带上限的流式读取；支持 QX_LLM_ALLOWED_HOSTS 白名单，非白名单即 misconfigured。",
      "regression_test": "test：返回 500 且 body 为无限流，断言 cancel 被调用且不发生 OOM；test：QX_LLM_ENDPOINT 指向非白名单主机时 llmConfig.state==='misconfigured'。"
    },
    {
      "id": "SEC-6",
      "severity": "MEDIUM",
      "title": "解码失败被静默吞掉（fatal:false），meta charset 可能误匹配正文",
      "evidence": "fetch.js::decode 用 `new TextDecoder(charset,{fatal:false})`，DECODE_FAILED 只在构造器抛错（未知编码名）时产生；charsetFrom 在 latin1 视角的前 2048 字节里做正则匹配 charset=，正文/URL 中的字符串可能被当声明。",
      "failure_mode": "声明 GBK 实为其它编码（或截断在多字节中间）时输出替换字符并标 fetch_status=ok，污染 text_hash 与后续评分输入；误匹配导致整页乱码。",
      "minimal_fix": "声明编码用 fatal:true，失败则回退 utf-8 并写 charset_fallback=true、decode_lossy=true；meta 检测限定在 <meta> 标签内且优先 http-equiv/content。",
      "regression_test": "test：header=gbk 且字节非法 → decode_lossy=true 且 fetch_status!=ok 或显式标注；test：正文含字符串 'charset=gbk' 但无 meta 时不采用该值。"
    },
    {
      "id": "SEC-7",
      "severity": "MEDIUM",
      "title": "append-only / 不可变写入在并发下不成立（TOCTOU + 无目录 fsync）",
      "evidence": "util.js::atomicWrite：`fs.access(file)` 通过后 `fs.rename(tmp,file)`；POSIX rename 覆盖已存在目标。仅 handle.sync()，未 fsync 目录。",
      "failure_mode": "两个进程写同一 storage_id（同一 run 内重复 candidate_id，或两个进程误用同一 run_id）时后写者静默覆盖前者，破坏 append-only 与不可变发布；掉电后 rename 可能丢失。",
      "minimal_fix": "overwrite:false 走 `fs.link(tmp,target)`（EEXIST → IMMUTABLE_EXISTS）再 unlink tmp；成功后 fsync 父目录。",
      "regression_test": "见 G9 的并发 raw 写测试。"
    },
    {
      "id": "SEC-8",
      "severity": "MEDIUM",
      "title": "预算账本跨零点丢预留 + stale 锁阈值与等待上限倒挂",
      "evidence": "budget.js::readBudget 在 state.date!==dateKey() 时返回全新 state（不写回、不继承 reservations）；settleBudget 对未知 token 抛错；withBudgetFileLock 的 stale 阈值 120_000 > started 等待上限 10_000。",
      "failure_mode": "跨零点运行时 settle 抛 Unknown budget reservation，且该抛出发生在 scoreCandidate 的 catch 内部，会把一次普通评分失败升级为整轮 fatal；kill -9 遗留锁目录后最长 110s 内所有预算操作必失败。",
      "minimal_fix": "改为 open_reservations 跨日继承并归档；settle 未知 token 返回 {ok:false}；stale 阈值 < 等待上限并加心跳/pid 判活；now() 注入以便测试。",
      "regression_test": "见 G7 的三条测试。"
    },
    {
      "id": "SEC-9",
      "severity": "LOW",
      "title": "TypeError 通配映射与失败指纹同值",
      "evidence": "fetch.js 捕获分支 `error instanceof TypeError` 一律 HTTP_ERROR；failure() 的 content_hash=sha256('')。",
      "failure_mode": "编程错误被伪装成抓取失败，掩盖真实 bug；全部失败项共享同一 hash。",
      "minimal_fix": "只按 err.code/cause.code 白名单映射；失败项 content_hash 置 null。",
      "regression_test": "test：adapter 内部 throw new TypeError('bug') 不被转为 HTTP_ERROR，而是 fatal。"
    },
    {
      "id": "SEC-10",
      "severity": "LOW",
      "title": "checks 正则与触发面偏宽",
      "evidence": "checks.js 的 `ai\\b` 无左边界；语料含整页 body。",
      "failure_mode": "误触发（Thai/Dubai 等），人工核读负担上升，长期导致 check 疲劳。",
      "minimal_fix": "加 `\\b` 且概念史只匹配 title+summary。",
      "regression_test": "见 G6。"
    }
  ],
  "BUGS_AND_FIXES": [
    {
      "id": "BUG-1",
      "severity": "HIGH",
      "location": "src/snapshot.js::publishSnapshot（forceApprovedIds）",
      "failure_mode": "绕过 review 过滤器发布未核读内容，产出 evidence_status=review_incomplete 的条目并翻转 current.json。",
      "minimal_fix": "删除参数或加 fixture-only 守卫。",
      "regression_test": "传参即抛错且 current.json 不变。"
    },
    {
      "id": "BUG-2",
      "severity": "HIGH",
      "location": "src/index.js::collectWithDeadline + src/sources/fetch.js::fetchPublic",
      "failure_mode": "批次超时不取消网络任务，进程挂起；max_urls/concurrency 声明未生效。",
      "minimal_fix": "AbortSignal 贯穿 + 全局 URL 计数 + 并发池 3。",
      "regression_test": "永不 resolve 的 adapter 在超时后收到 abort，runOnce 按时 reject。"
    },
    {
      "id": "BUG-3",
      "severity": "HIGH",
      "location": "src/sources/adapters.js::entryBase + src/sources/normalize.js::normalizeSignal",
      "failure_mode": "派生条目 content_hash=sha256(父 feed)，同 feed 全条目同值；失败项同值 sha256('')。",
      "minimal_fix": "增加 entry_hash 承载条目指纹并作为 review 的 candidate_hash；失败项 content_hash=null。",
      "regression_test": "同 feed 两 entry 的 entry_hash/candidate_hash 不同。"
    },
    {
      "id": "BUG-4",
      "severity": "HIGH",
      "location": "src/scoring/score.js::scoreCandidate + src/index.js::runOnce",
      "failure_mode": "prompt_template_version 不进评分记录，模板变更不可追溯；review strict 不校验 prompt_version。",
      "minimal_fix": "透传并落库 prompt_template_version；strict 双校验。",
      "regression_test": "候选含 prompt_template_version；模板版本不匹配的 review 不被采纳。"
    },
    {
      "id": "BUG-5",
      "severity": "HIGH",
      "location": "src/snapshot.js（发布选择）+ src/snapshot.js::renderSnapshot",
      "failure_mode": "任务书 2.4.7 的“每日必读 ≤5 条”与摘要字数分档未实现；未评分候选可被 approve 并发布（fixture-brief 两条均为“未评分”）。注：2.4.10 又禁止模型输出摘要，两条规格互相冲突，字数分档需 Lead 裁定，但 ≤5 上限无歧义。",
      "minimal_fix": "实现 max_publish_items=5 与截断记账；未评分需显式 unscored=true + 原因；摘要分档待 Lead 裁定后再落。",
      "regression_test": "6 条 approved → items<=5 且 manifest 记录截断数。"
    },
    {
      "id": "BUG-6",
      "severity": "MEDIUM/HIGH",
      "location": "src/merge.js::identityFor",
      "failure_mode": "GitHub 身份忽略 tag/commit/version，同一 repo 的多个 release 恒被合并成一个事件（clean run 19 events 的可疑来源）。",
      "minimal_fix": "identity 追加 version/commit。",
      "regression_test": "同 repo 两个 tag → 2 个 event。"
    },
    {
      "id": "BUG-7",
      "severity": "MEDIUM",
      "location": "src/merge.js::mergeSignals（日期分支）",
      "failure_mode": "published_at 不可解析时退化为纯标题阈值合并，窗口失效；单链聚类可传递。",
      "minimal_fix": "日期缺失时禁止合并或强制 independence_group='unknown'；用集合级窗口而非逐成员。",
      "regression_test": "两个无日期、标题相似 0.7 的条目不合并且标 unknown。"
    },
    {
      "id": "BUG-8",
      "severity": "MEDIUM",
      "location": "src/merge.js（relation / source_count / independence_group）",
      "failure_mode": "relation 恒 context_only；source_count 按 source_type；无法确认独立性时仍伪造 ind_<hash>，违反 rules.md“标 unknown”。",
      "minimal_fix": "按 identifier/冲突规则填 relation；按 publisher+source_id 计来源数；不可确认时置 unknown。",
      "regression_test": "同 identifier 两条 → supports；两个 official feed → source_count=2。"
    },
    {
      "id": "BUG-9",
      "severity": "MEDIUM",
      "location": "src/index.js::runOnce（skip_reason 覆盖）",
      "failure_mode": "`skip_reason: signal.skip_reason || null` 覆盖了评分结果里的 skip_reason，评分失败时不再记 score_failed，与任务书 2.4.8“记 skip_reason=score_failed”冲突（回归测试把 skip_reason===null 写进了基线）。",
      "minimal_fix": "`skip_reason: score.skip_reason ?? signal.skip_reason ?? null`，并保留 score_skip_reason 作细分。",
      "regression_test": "评分失败候选的 skip_reason==='score_failed'。"
    },
    {
      "id": "BUG-10",
      "severity": "MEDIUM",
      "location": "src/scoring/score.js::scoreCandidate（预算异常未处理）+ src/scoring/budget.js",
      "failure_mode": "reserve/settle 抛错在 scoreCandidate 内未被捕获，直接 fatal；跨零点 settle 未知 token 亦如此。",
      "minimal_fix": "捕获预算异常并分类记账（或明确按“预算损坏必须上抛”保留 fatal 但在 catch 内 settle 失败不得覆盖原始错误）。",
      "regression_test": "模拟 settle 抛错时 scoreCandidate 仍返回带 score_error 的结果或抛出可识别 code。"
    },
    {
      "id": "BUG-11",
      "severity": "MEDIUM",
      "location": "src/reviews.js::recordReview / src/index.js（review 入口）",
      "failure_mode": "checks 全 pending 也可 approve；method_tags/perspective_note/alternative_explanations 永远为空；无人工核读录入路径。",
      "minimal_fix": "check 未裁决不得 approve；新增 --review-file 采集 2.6 六字段。",
      "regression_test": "带 check 的候选空 check_results 时 approve 被拒。"
    },
    {
      "id": "BUG-12",
      "severity": "MEDIUM",
      "location": "src/sources/adapters.js::parseAtomLike",
      "failure_mode": "不采集 <guid>/<atom:id> 作 identifier；CDATA 包裹的 published/pubDate 未 clean；带命名空间前缀的 <atom:entry> 匹配不到（整 feed 变 EXTRACT_EMPTY）。",
      "minimal_fix": "identifier 取 guid/id；日期字段过 clean()；entry 正则支持可选命名空间前缀 `(?:\\w+:)?entry`。",
      "regression_test": "RSS 条目 identifier 等于 guid；带前缀的 Atom 仍能解析出 2 条。"
    },
    {
      "id": "BUG-13",
      "severity": "MEDIUM",
      "location": "src/snapshot.js（evidence_status 命名）+ src/reviews.js",
      "failure_mode": "人工 approve 即令快照 evidence_status=reviewed，而 fact_confidence 恒 unknown，与 methodology.md 三层分离冲突。",
      "minimal_fix": "改名 human_review_status；evidence_status 由 fact_confidence 派生。",
      "regression_test": "审批后 evidence_status 不出现 reviewed 字样，human_review_status=reviewed。"
    },
    {
      "id": "BUG-14",
      "severity": "MEDIUM",
      "location": "src/scoring/prompt.js::buildBlindPrompt",
      "failure_mode": "整份 rubric 注入导致 S 级门槛 90 泄漏进评分提示。",
      "minimal_fix": "拆分 rubric 与门槛政策。",
      "regression_test": "prompt 不含 '>=90'/'S 级'。"
    },
    {
      "id": "BUG-15",
      "severity": "MEDIUM",
      "location": "src/store.js::appendJson + src/index.js::runOnce",
      "failure_mode": "run 内重复 signal_id → 相同 storage_id → IMMUTABLE_EXISTS，整轮 fatal，无去重。",
      "minimal_fix": "append 前去重并按 signal_id 计数。",
      "regression_test": "frepeat 同一 fixture signal 两次不失败。"
    },
    {
      "id": "BUG-16",
      "severity": "MEDIUM",
      "location": "src/index.js::runOnce（manifest 时序）",
      "failure_mode": "started 状态不落盘；publish 失败前已把 manifest 标 completed；json 写完 current.json 未写的崩溃态无修复。",
      "minimal_fix": "两阶段 manifest；publication 结果回写；加 repair/verify 子命令。",
      "regression_test": "status 能报 incomplete_runs；删 current.json 后 repair 恢复。"
    },
    {
      "id": "BUG-17",
      "severity": "LOW",
      "location": "src/sources/fetch.js::cleanHtml / decode / safeHeaders",
      "failure_mode": "pre/code 空白折叠、实体解码不全、脚注无关联、fatal:false 静默乱码；响应头只保留 5 个（无 cache-control/age，评估缓存与速率限制时证据不足）。",
      "minimal_fix": "见 G4 的补丁项；safeHeaders 增加 cache-control/age/retry-after。",
      "regression_test": "见 G4。"
    },
    {
      "id": "BUG-18",
      "severity": "LOW",
      "location": "src/util.js::atomicWrite",
      "failure_mode": "无目录 fsync；tmp 文件残留无清理。",
      "minimal_fix": "fsync 目录；启动时清理 age>1h 的 .tmp。",
      "regression_test": "崩溃后 tmp 被清理。"
    }
  ],
  "DIRECT_ANSWERS": {
    "collectWithDeadline_真正取消底层网络任务": "否。Promise.race 只放弃 await，AbortSignal 未传入 adapter.collect / fetchPublic，fetchPublic 自建 controller；超出批次时限的抓取会继续跑到各自 20s 上限，进程无法按时退出。仅 fetchPublic 的单 URL body deadline 是真取消（timer 在 finally 才 clearTimeout，覆盖了 readLimitedBody），非 2xx/redirect/截断的 body cancel 也已到位。",
    "forceApprovedIds_是否外部可调用的发布旁路": "CLI 不可达（runOnce 不传、--approve all 有 fixture-only 守卫），但它是 snapshot.js 的导出参数，库级调用方可直接传入：绕过 strict review，产出 evidence_status='review_incomplete' 的发布项，写入不可变 publication 并把 current.json 指向它。应删除。",
    "budget_lock/DNS_resolved/raw_text_hash_ref/review_binding_是否足以进入下一阶段": "不足以直接进入下一阶段，但都只需小修：预算锁有跨零点丢预留与 stale(120s)>wait(10s) 倒挂两个具体 bug；DNS resolved 检查每跳都做且 mapped IPv6 已覆盖，但 6to4/Teredo/NAT64/IPv4-compatible 与“校验地址未钉到连接”仍是缺口；raw/text/hash/ref 闭环成立但 entry 级 content_hash 继承父 feed、ref 是绝对路径且按 entry 重复整份 feed；review 绑定 run+config+candidate_hash 成立，但 prompt_version 不校验、candidate_hash 不具内容区分度、且被 forceApprovedIds 旁路。",
    "是否允许 P2 交付": "不允许作为已验收交付。需 Lead 再做一轮最小修复（SEC-1/SEC-2 与 HIGH 清单 + ≤5 硬上限与未评分发布策略 + entry_hash/prompt_template_version），随后只针对这份清单做定向复审。"
  },
  "TEST_PLAN": {
    "environment_note": "本审计未执行任何命令（无工具、不联网）。以下命令必须由审计员/Lead 在干净副本中亲自执行，结果与本材料自报值不一致时以实测为准。",
    "commands": [
      "cd /root/workspace/pw/情报台 && node -v   # 期望 >=22，材料自报 v24.22.1",
      "for f in src/*.js src/security/*.js src/sources/*.js src/scoring/*.js; do node --check \"$f\" || exit 1; done   # 期望 exit 0 无输出",
      "npm test   # 期望 tests 19 / pass 19 / fail 0（本审计静态点算：fetch 1 + merge 2 + normalize 1 + p2-regression 6 + scoring 4 + snapshot 1 + store 1 + url 3 = 19，与自报数一致）",
      "rm -rf /tmp/qx-audit && mkdir -p /tmp/qx-audit && cp -r src config package.json /tmp/qx-audit/ && cd /tmp/qx-audit && node src/index.js run; echo EXIT=$?   # 期望 exit 0；材料自报 signals31/candidates31/events19/fetch_failed1/score_skipped31/score_failed0/checks15、NO_PUBLISHED_SNAPSHOT",
      "cd /tmp/qx-audit && node src/index.js status   # 期望 llm_state=missing、budget reserved0/consumed0/limit40、publication=NO_PUBLISHED_SNAPSHOT",
      "cd /root/workspace/pw/情报台 && node src/index.js run --fixture test/fixtures/signals.json --approve all   # 期望 counts signals3/candidates3/events2、publication 2 items",
      "node src/index.js run --fixture test/fixtures/signals.json --approve all   # 重复一次，期望新 run_id 且 current.json 迁移、无 IMMUTABLE_EXISTS",
      "node src/index.js brief   # 期望渲染当前快照；核对是否出现“未评分”条目（当前会，见 BUG-5）",
      "node src/index.js run --approve all; echo EXIT=$?   # 期望 APPROVE_ALL_FIXTURE_ONLY 且不产生任何写入"
    ],
    "reported_but_unverified": [
      "run 20261128061325_6e8c0ca1 的 31/31/19/1/31/15 与 NO_PUBLISHED_SNAPSHOT（材料无 data/，无法核对 raw/candidate/evidence 实体）",
      "run 20261128061631_72214e3b 的 2 条 publication items 与 status item_count=2",
      "所有文件哈希：material_manifest.json 只覆盖 19 个文件且缺 util.js/merge.js/scoring/prompt.js/scoring/rubric.js/scoring/llm.js 与 6 个测试文件；FROZEN_MATERIAL_ID 报 file_count=48 与清单 19 不符"
    ],
    "required_new_regression_tests": [
      "publishSnapshot 传 forceApprovedIds 必须抛错（SEC-1）",
      "批次超时后 adapter 收到 abort，runOnce 在 deadline+2s 内结束（SEC-2）",
      "IPv6 6to4/Teredo/NAT64/IPv4-compatible 四种字面量 BLOCKED_URL（SEC-3）",
      "feed 302 → 169.254.169.254 时整轮非零退出（SEC-4）",
      "非 2xx LLM 响应 cancel + 超大响应体上限（SEC-5）",
      "声明 gbk 非法字节 → decode_lossy=true（SEC-6）",
      "两个进程并发 appendRaw 同一 raw_id，恰好一个成功（SEC-7）",
      "跨零点 reserve/settle 成功计入前一日；stale 锁 5s 后可被接管（SEC-8）",
      "同 feed 两条 entry 的 entry_hash/candidate_hash 不同（BUG-3）",
      "候选记录含 prompt_template_version 且 strict 校验（BUG-4）",
      "6 条 approved → 发布 ≤5 且记录截断（BUG-5）",
      "同 repo 两个 release tag → 2 个 event（BUG-6）",
      "评分失败候选 skip_reason==='score_failed'（BUG-9）",
      "带 check 的候选空 check_results 时 approve 被拒（BUG-11）",
      "prompt 不含 '>=90'/'S 级'（BUG-14）",
      "run 内重复 signal 不 fatal 且计数（BUG-15）",
      "kill -9 后 status 报 incomplete_runs；删 current.json 后 repair 恢复（BUG-16）"
    ],
    "nine_gate_gaps": [
      "G1：prompt_template_version 不入分数记录、预算上限不入 manifest、started 状态不落盘",
      "G2：BLOCKED_URL 类安全错误被降级；TypeError 通配；max_urls 未实现",
      "G3：IPv6 特殊段不全；validate-then-connect TOCTOU；并发/URL 上限未实现；批次无取消",
      "G4：代码块空白折叠、脚注无关联、实体/CDATA 不全、静默乱码、entry hash 继承",
      "G5：GitHub 身份忽略版本；日期缺失时无窗口；relation 恒定；independence unknown 未实现；source_count 口径",
      "G6：pending check 不阻断 approve；正则误触发",
      "G7：无真实 LLM 调用/供应商 usage；无多进程与 kill 压力；跨零点与 stale 锁倒挂",
      "G8：forceApprovedIds 旁路；未评分发布；≤5 硬上限缺失；合并事件分数只取代表",
      "G9：rename 覆盖 TOCTOU；无目录 fsync；无 dump-incomplete/repair；run 内重复 id 撞 immutable"
    ],
    "four_self_check_gaps": [
      "硬数：19/19 与 31/31/19/1/31/15 均为自报，冻结包无运行产物可核",
      "倒数第二步日志：self-check-B.log 只有摘要文本，无命令原始输出/退出码时间戳，且未包含失败路径（BLOCKED_URL、预算异常、崩溃恢复）",
      "已知答案回放：fixture 覆盖了正常路径，但未回放“同一 feed 两条 entry 的 hash 应不同”“评分失败应记 score_failed”“approve 无 review 应被拒”这三个已知答案",
      "中间物落盘：声称写了 manifest/raw/text/candidate/evidence，但冻结包不含 data/ 任一实体，无法验证 raw/text 分离与 hash/ref 闭环"
