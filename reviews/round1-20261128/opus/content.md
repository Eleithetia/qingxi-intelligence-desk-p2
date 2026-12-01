{
  "AUDIT_VERDICT": "BLOCKED",
  "CONFIDENCE": {
    "level": "medium",
    "evidence_boundary": [
      "审计对象只有 FROZEN_MATERIAL（FROZEN_MATERIAL_ID=6a88fbd3…715239）中的文本，没有仓库、没有 git 提交哈希、没有 npm test 的 TAP 输出、没有运行日志；所有结论都来自静态审阅代码与共享数据，未执行任何命令。",
      "材料中所有 FILE 块都不带行号，因此证据定位统一使用『文件路径 + 函数/字段名』，不臆造行号。",
      "按 FILE: 分隔符可辨识的独立文件块约 57 个，与声明的 file_count=59 相差 2，且未附缺失文件清单，所以不能断言材料完整。",
      "共享数据中存在无法由当前源码产出的工件（见 BUGS_AND_FIXES#1），因此『这些冻结工件由这份代码生成』这一前提本身未被证实，整体置信度下调为 medium。",
      "未能验证的部分全部标注为『未验证』，不以推断代替事实；安全类结论中，标注为『可复现』的均给出了最小复现表达式。"
    ]
  },
  "EXECUTIVE_SUMMARY": [
    "冻结工件与随附源码不一致：data/reviews/ 下的文件名与 id 都是 candidate_id，但 src/store.js#appendJson 会按 record.review_id 命名并写入 id，所以当前代码不可能产出这批 review 文件；审计链在第一步就断了。",
    "人工复核门禁可被绕过：candidate_id=sha256(final_url|published_at|title) 不含 content_hash，而 approvedCandidateIds 只按 candidate_id 复用历史批准，因此标题与日期不变、正文变化时，新内容会继承旧批准并直接进入发布。",
    "四路适配器把整份 feed 或 API 响应包的 content_hash 复制给每个子项，appendRaw 又用它作为正文 digest，导致 content_hash 与 raw 中实际正文不对应，哈希失去校验意义（G9 与可追溯性的核心缺陷）。",
    "GitHub 适配器没有写入 identifier 与 version，commit 取的是 release.target_commitish（通常是分支名而非提交 SHA），与任务书要求的『repo/tag/commit』不符；真实路径下 publisher 也是 null。",
    "arXiv 适配器忽略 sources.json 的 categories 与任务书关键词，只把 search_query 硬编码为 all:\"on-device\"；同时 fixture 中 arxiv 的 source_rating=A 与 config 中配置的 C 冲突，说明 rating 来自输入自述而不是锁定的配置。",
    "status 命令的 llm_state 只有 missing/configured 两种取值，misconfigured 与 available 都不可达，与 §2.4.6 的强制三态以及 README 的自述不一致。",
    "存在可复现的 SSRF 绕过：assertSafeUrl 对 [::ffff:7f00:1] 这类十六进制内嵌的 IPv4-mapped IPv6 不拦截，而 README 明确声明已拒绝保留 IPv6。",
    "九门禁中 G3、G6、G8 判定为 BLOCKED，其余为 PARTIAL；13 个单测全部是单元级或 mock 级，createLlmClient、重定向集成、覆写保护、跨进程预算等主要分支都没有覆盖。",
    "三轴分离只在字段层面成立：全流程没有任何代码计算 news_importance 或 interest_score，没有兴趣后置结算，没有必读 ≤5 条的上限，也没有按分数分档的摘要字数。",
    "事实置信度轴没有实质语义：fact_confidence.level 在全流程中恒为 unknown，review 之后仍为 unknown/unverified，没有根据证据提升的路径。"
  ],
  "GATE_TABLE": [
    {
      "gate": "G1 配置版本锁定",
      "status": "PARTIAL",
      "evidence": "src/config.js#loadConfig/createRunManifest；data/candidates/run-20261128050632_d4d79651.manifest.json（config_hash/config_version/prompt_version/profile_id/rules_snapshot_hash 齐全）；src/sources/adapters.js#ArxivAdapter.collect；config/sources.json 与 data/candidates/candidate_fixture-arxiv-1.json 的 source_rating 对比",
      "reason": "哈希与版本字段齐全，manifest 与 publication 的 version 字段互相一致；但候选与证据文件不带 run_id/config_hash，无法证明某条候选由哪次锁定的配置产出；prompt_version 只对 config/rubric.md 取哈希，提示词模板（src/scoring/prompt.js）属于代码，改动它不会改变 prompt_version；arxiv 适配器完全不读取 sources.json 的 categories，说明配置未被真正应用；fixture 的 source_rating=A 覆盖了配置中的 C。",
      "fix": "在 candidate、event、review 记录中写入 run_id + config_hash + prompt_version；prompt_version 改为对 rubric 正文与 buildBlindPrompt 的模板正文联合取哈希；ArxivAdapter 读取 definition.categories 与关键词；禁止输入自述的 source_rating，统一以 config 为准，并在输出中保留 rating_source:config|input 以表明取值来源。"
    },
    {
      "gate": "G2 单 URL 失败隔离与 fatal 上抛",
      "status": "PARTIAL",
      "evidence": "src/sources/fetch.js#fetchPublic/failure；src/sources/adapters.js#ArxivAdapter/GithubAdapter/RssAdapter 的 collect；src/index.js#runOnce（for…await 串行）；src/store.js#safeFileId；src/scoring/budget.js#readBudget",
      "reason": "单 URL 的可预期失败会转成 failure SignalItem 并按 code 记账，配置损坏、路径逃逸、写入失败、预算 JSON 损坏都会上抛，符合规格；但 fetchPublic 内层 catch 把任何 fetch 抛出的异常（包括 TypeError 等编程错误）都记为 HTTP_ERROR，混淆了预期失败与真实缺陷；parseBiorxiv/parseGithub 的 catch 直接返回原 signal，未标注解析失败，导致不可解析的 API 响应被当作一条成功候选；适配器之间串行执行，manifest 声明的 concurrency=3 与批次总时限都没有实现。",
      "fix": "把 catch 收窄到明确的网络错误（undici 的 TypeError/AbortError 白名单，其余上抛）；解析失败返回 fetch_status=failed、skip_reason=EXTRACT_EMPTY/PARSE_ERROR 的记录；实现有界并发（3）与批次总 deadline，并写进 manifest。"
    },
    {
      "gate": "G3 SSRF / 逐跳重定向 / 限时限字节 / 无 cookie",
      "status": "BLOCKED",
      "evidence": "src/security/url.js#assertSafeUrl/isPrivateIPv6/ipv4Number；src/sources/fetch.js#fetchPublic（redirect: manual + 每跳 assertSafeUrl + readLimitedBody）；README『抓取与安全』与『已知限制 4』",
      "reason": "无 cookie、凭据 URL 拒绝、逐跳复查、3 跳上限、2MB 上限、20s 超时都已实现；但存在可复现的绕过：assertSafeUrl('http://[::ffff:7f00:1]/') 不抛 BLOCKED_URL（isPrivateIPv6 截断后得到 7f00:1，ipv4Number 返回 null，因此判为非私网），而该地址就是 127.0.0.1；同时完全不做 DNS 解析后的 IP 校验，任意公网域名或重定向目标解析到内网都能穿过。README 声明『拒绝 localhost、内网/保留 IPv4/IPv6』，与实测行为不符，属于把已知缺口表述为保障。",
      "fix": "isPrivateIPv6 解析完整 8 段/压缩段后再判定，覆盖 v4-mapped 的十六进制与点分两种写法、fec0::/10、64:ff9b::/96；加入 DNS 解析结果校验（dns.lookup all + 逐 IP 复核）或在 socket 层校验实际连接 IP；README 的声明改为与实现一致的描述，直到补齐为止。"
    },
    {
      "gate": "G4 17/19 抓取字段 / GBK / 正文完整性",
      "status": "PARTIAL",
      "evidence": "src/sources/normalize.js#SIGNAL_FIELDS/normalizeSignal；src/sources/fetch.js#charsetFrom/decode；test/fetch.test.js（gb2312→gbk、truncation 各一例）",
      "reason": "SIGNAL_FIELDS 的 19 个字段全部输出，GBK 映射与 header→meta→默认三级检测已实现，并有单测；但任务要求的『脚注·代码块回归样本』缺失，没有 meta 分支、DECODE_FAILED、FETCH_TIMEOUT、AUTH_REQUIRED、RATE_LIMITED、CONTENT_TRUNCATED 的用例；fetchPublic 把 HTML 标签全部剥离，<pre>/<code> 结构与脚注锚点被吞掉，正文完整性的语义没有被验证；成功记录的 http_status 仍为 null（fixture 模式下可以接受，但缺 mode 字段时无法区分）。",
      "fix": "补充 GBK meta 分支、脚注与代码块保留策略（至少保留 <pre>/<code> 文本并记录 has_code_block/has_footnote）以及各失败码的固定样本测试；在记录中写入 mode:fixture|public。"
    },
    {
      "gate": "G5 merge identity / independence / relation",
      "status": "PARTIAL",
      "evidence": "src/merge.js#mergeSignals（identityFor/titleTokens/jaccard、merged_by 与 merge_confidence 的赋值、evidence 的 relation 恒为 context_only、source_count 用 source_type 去重）；data/evidence/event_5a14e60d49a05031.json",
      "reason": "零 LLM、确定性 URL/标识/标题规则已实现，同一事件只出一个发布项；但 merged_by 与 merge_confidence 只判断『组内是否存在 identity』而不是『是否由 identity 触发合并』，因此 arXiv 论文与 GitHub 仓库这两个互不相同的身份实际是按标题相似度合并的，却被标成 stable_identifier_or_canonical_url / high；relation 三分只实现了 context_only，supports/contradicts 从不产出；source_count 按 source_type 计数，会掩盖同类型下的多条重复；单成员事件也被标成 merged_by=title_similarity。",
      "fix": "在合并时记录实际触发条件（identity/url/title）并写入 merged_by 与 merge_confidence；单成员事件写 merged_by=singleton；relation 先按身份一致性与内容相似度给出初值，无法判定的保持 unknown；source_count 改为按 (source_id, canonical_url) 去重，并另设 source_type_count。"
    },
    {
      "gate": "G6 检查项按需触发",
      "status": "BLOCKED",
      "evidence": "src/sources/normalize.js#normalizeSignal（verification 默认 {status:unverified, checks:[]}）；src/merge.js（verification 原样透传）；全部 test/*.test.js 无 verification 用例",
      "reason": "全仓没有任何检查项的定义、触发条件或执行逻辑，verification.checks 在候选、证据与发布中恒为空数组，因此『按需触发』既没有实现，也没有证据证明存在按需机制。",
      "fix": "定义最小检查集（DOI/arXiv 版本一致性、GitHub tag 与 commit 是否一致、发布日期与抓取时间是否矛盾、正文哈希复核），按 source_type 触发并把结果写入 verification.checks；为每条检查补一条正例与一条反例测试。"
    },
    {
      "gate": "G7 预算预留 / 双采样 / 限额 / 损坏 fatal",
      "status": "PARTIAL",
      "evidence": "src/scoring/score.js#scoreCandidate/createLlmClient；src/scoring/budget.js#reserveBudget/settleBudget/readBudget（enqueue 为进程内串行；state.limit = limit）；reviews/local-20261128/status.json",
      "reason": "调用前一次性预留 2 次、settle 永不退款、任一采样失败即整条弃评、limit 默认 40、预算 JSON 损坏上抛，这些都符合规格并有单测；但 (a) 限额由调用方传参并可覆盖 budget.json 中的 limit，40 是硬编码而非来自锁定配置；(b) enqueue 只做单进程串行，两个 CLI 进程并发运行会各自 read-modify-write，导致当日超额；(c) createLlmClient 没有超时、没有 abort，挂起的请求会阻塞整轮；(d) status 不输出 consumed；(e) 完全没有 createLlmClient 的测试，misconfigured 路径零覆盖。",
      "fix": "limit 从 config/rules 解析并写入锁定的 manifest，调用方不得覆盖；预算改用 O_EXCL 锁文件或 flock 做跨进程互斥；LLM 请求加 AbortSignal 超时并把 TIMEOUT 计入 misconfigured；status 输出 consumed/events 计数；补 createLlmClient 的 401、超时、非 JSON 响应测试。"
    },
    {
      "gate": "G8 review → publication",
      "status": "BLOCKED",
      "evidence": "src/snapshot.js#publishSnapshot（reviewed 过滤、evidence_status 固定为 human_reviewed、events 原样嵌入）；src/reviews.js#recordReview/latestReviews/approvedCandidateIds；src/index.js#runOnce（--approve all 自动逐条 approve）；data/publications/20261128050632_d4d79651.json",
      "reason": "只有被 approve 的候选会进入 items，且一事件一项，基本隔离成立；但 (a) 批准按 candidate_id 复用，而 candidate_id 不含 content_hash，正文变化后旧批准依然生效，可以直接绕过核读；(b) --approve all 会把未审内容一次性自动批准，与『人工核读隔离』在代码路径上只差一个命令行参数；(c) 快照顶层的 evidence_status 固定写成 human_reviewed，不校验成员是否全部被审批；(d) snapshot.events 原样嵌入全部成员，未审成员的内容也会进入发布文件；(e) 同一快照内 item.evidence_status=reviewed 与 events[].members[].evidence_status=unreviewed 并存，且 item 只保留代表成员的 review，其他成员的复核记录丢失。",
      "fix": "candidate_id 纳入 content_hash（或改为 approval_key=sha256(candidate_id|content_hash)）；--approve all 只允许 mode=fixture，且在快照中标记 review_mode=fixture；publishSnapshot 校验每个 event 成员的决策都是 approve，否则整事件不发布；events 只嵌入已审成员；每个成员保留自己的 review_id 列表；evidence_status 由成员聚合结果推导，不写死。"
    },
    {
      "gate": "G9 raw append-only",
      "status": "PARTIAL",
      "evidence": "src/store.js#appendRaw/appendJson/atomicWrite；src/util.js#atomicWrite（overwrite:false 为 access+rename）；data/raw/*.json 与 *.txt；test/store.test.js",
      "reason": "重复抓取会生成新文件、不覆盖原件，单测已证；但 (a) appendRaw 的 digest 优先取 record.content_hash，而适配器把这个字段设成了整包 feed/API 的哈希，导致 raw 元数据里的 content_hash 与同目录 .txt 正文不符，不可变不等于可校验；(b) 先写 .txt 再写 .json，不是事务，中途失败会留下孤儿文件；(c) 平行字段 provenance.raw_ref/text_ref 未被回填，仍为 null；(d) candidates/evidence 用 overwrite:false 加确定性 id，同一 fixture 第二次运行会直接抛 IMMUTABLE_EXISTS，而不是新增记录；(e) raw 目录没有只读权限或校验和清单，append-only 只是约定。"
    }
  ],
  "PROVENANCE_FINDINGS": [
    {
      "severity": "HIGH",
      "finding": "content_hash 不能标识子项正文",
      "detail": "adapters.js#parseAtomLike/parseGithub/parseBiorxiv 用 {...signal} 展开整包响应，content_hash 保留为整份 feed/API 的哈希，再交给 normalizeSignal（input.content_hash 优先）。因此同一 feed 的多条条目共享同一个 content_hash 与同一个 raw_ref/text_ref，appendRaw 又用这个值作为正文 digest。结果是 raw 元数据中的 content_hash 与 .txt 正文不一致，哈希失去校验作用。fixture 中每条哈希不同，恰好掩盖了这个问题。",
      "missing_fields": "子项级 content_hash / raw_ref / text_ref"
    },
    {
      "severity": "HIGH",
      "finding": "两份 provenance 记录冲突",
      "detail": "normalizeSignal 同时产出 source_provenance 与 provenance 两份对象；store.appendRaw 只回填 source_provenance 的 raw_ref/text_ref/content_hash，provenance.raw_ref/text_ref 在 candidate、evidence、publication 中始终为 null。同一记录里存在两套互相矛盾的引用。",
      "missing_fields": "provenance.raw_ref / provenance.text_ref"
    },
    {
      "severity": "HIGH",
      "finding": "GitHub 的 identifier/version/commit 语义不达标",
      "detail": "parseGithub 只写 metadata:{repo, tag, commit}，没有写 identifier（仓库全名）与 version（tag），source_provenance 的这两个字段在真实路径下为 null；commit 取的是 release.target_commitish，通常是分支名，不是提交 SHA；metadata 整体覆盖后，signal.metadata.source_id 与 response_url 丢失；publisher 在真实路径下为 null。冻结材料里 github 候选的 identifier/version/publisher 齐备，是因为它们来自 fixture JSON 自述。",
      "missing_fields": "identifier / version / publisher / commit(SHA)"
    },
    {
      "severity": "HIGH",
      "finding": "source_rating 来自输入自述且与锁定配置冲突",
      "detail": "fixture 中 arxiv 的 source_rating=A，config/sources.json 中 arxiv 为 C；归一化时 input.source_rating 直接覆盖配置值。评级没有可追溯的配置来源，也无法审计是谁改的。",
      "missing_fields": "rating_source（config|input）/ 配置版本引用"
    },
    {
      "severity": "MEDIUM",
      "finding": "evidence_refs 指向可变 URL 而非不可变原件",
      "detail": "fact_confidence.evidence_refs 全部是 source_ref/final_url（线上 URL，可被改写或失效），没有指向 raw_ref/text_ref 与 content_hash。证据引用因此依附于易变对象，不具备不可变性。",
      "missing_fields": "evidence_refs 中的 raw_ref/text_ref/content_hash"
    },
    {
      "severity": "MEDIUM",
      "finding": "候选与证据不带 run_id/config_hash",
      "detail": "manifest 记录了运行锁定的哈希，但 candidate/event/review 文件没有 run_id 与 config_hash，事后无法把任一候选绑定到产生它的配置版本。",
      "missing_fields": "run_id / config_hash / prompt_version（review 侧）"
    },
    {
      "severity": "MEDIUM",
      "finding": "skip_reason 被评分结果覆盖",
      "detail": "fetchPublic 对被截断的正文写 skip_reason=CONTENT_TRUNCATED，scoreCandidate 返回的 base 中 skip_reason 为 null，runOnce 以 {...candidate, ...score} 合并后覆盖，截断标记丢失（只有 fetch_status=partial 残留）。",
      "missing_fields": "fetch_skip_reason 与 score_skip_reason 的分离存储"
    },
    {
      "severity": "MEDIUM",
      "finding": "Atom link 未按 rel=alternate 解析",
      "detail": "parseAtomLike 取 <id> → <link> 内文本 → feed URL。Atom 的 <link href> 是自闭合标签，tag() 返回空串，回退到 <id>（Google/Blogger 为 tag:blogger.com,… 形式的标签 URI）或整个 feed URL，source_url 因而不是文章地址。",
      "missing_fields": "正确的 per-entry article URL"
    },
    {
      "severity": "LOW",
      "finding": "biorxiv 时间窗口不可复现、DOI 未规范化",
      "detail": "BiorxivAdapter 用 new Date() 计算近 14 天，run 之间窗口漂移；identifier 直接存 doi 原文，未统一成 doi: 前缀与大小写规范，导致跨源 identity 匹配不稳定。",
      "missing_fields": "as_of 时间锚点 / 规范化 DOI"
    },
    {
      "severity": "LOW",
      "finding": "source_rating 的 S 与 is_s_tier 的 S 同名",
      "detail": "字段与渲染都把来源等级 S 与 S 级必读放在同一份文档里，容易让读者以为 S 级来源即 S 级必读。当前实现没有把 rating 当作事实真伪，这一点是正确的（README 也已声明）。",
      "missing_fields": "无"
    },
    {
      "severity": "INFO",
      "finding": "已足够、可用的部分",
      "detail": "source_provenance 的 source_id/source_type/publisher/source_url/final_url/fetched_at/raw_ref/text_ref/content_hash 在 fixture 链路上自洽；顶层 raw_ref/text_ref 与 source_provenance 一致；event member 补齐了 canonical_url 与 identity_key；publication item 额外保留 source_refs/source_types/source_ratings，能看出多源合并；raw 目录下重抓不覆盖。",
      "missing_fields": "无"
    },
    {
      "severity": "MEDIUM",
      "finding": "同源重复与独立性计数的结构性风险",
      "detail": "source_count 按 source_type 去重，同类型下的多条重复只计 1 条，掩盖了重复；evidence[] 保留每个成员（包括同一 URL 的重复抓取），若下游按 evidence.length 计数会重复计入；fact_confidence 恒为 unknown，当前未发生通胀，但结构上可被误用。独立性方面，同一事件的成员被迫共享一个 independence_group，标题相似度合并会把真正独立的两个来源压成一份证据，而 merge_confidence 仍标 high。",
      "missing_fields": "per-member independence 判定结果与理由"
    }
  ],
  "CONFIDENCE_FINDINGS": [
    {
      "severity": "HIGH",
      "finding": "事实置信度轴无提升路径",
      "detail": "全仓没有任何代码修改 fact_confidence.level，review 之后仍为 unknown/unverified（冻结 publication 中已 reviewed 的 arxiv 项依然 level=unknown、verification_level=unverified）。三轴在结构上分离，但事实轴是惰性的。"
    },
    {
      "severity": "HIGH",
      "finding": "批准与内容脱钩",
      "detail": "candidate_id 不含 content_hash，approvedCandidateIds 只按 candidate_id 取最新决策，标题与日期不变、正文变化时旧批准自动生效，发布门禁被绕过。"
    },
    {
      "severity": "MEDIUM",
      "finding": "score_failed 与内容不足未分离",
      "detail": "LLM_KEY_MISSING 时同样置 score_failed=true，并计入 run.json 的 llm_skipped=3；这违反 §2.4.6 的『score_failed 与内容不足分开统计』，使该计数器无法用于判断健康度。"
    },
    {
      "severity": "MEDIUM",
      "finding": "rubric 的 evidence 轴与 fact_confidence 无法互证",
      "detail": "五轴包含 evidence（方法/版本/数据/出处可核查程度），但盲化输入只有 published_at/title/summary，evidence 轴实质是模型对摘要的猜测；结果只落 raw_score 与 sample_scores，没有 basis，也没有与 fact_confidence 的映射或对照记录。"
    },
    {
      "severity": "MEDIUM",
      "finding": "重要性与兴趣两轴未实现",
      "detail": "news_importance 与 interest_score 在所有工件中恒为 unknown/null，没有任何计算代码，也没有兴趣加权后置结算；is_s_tier 只由盲评分推出，因此『三轴真正分离』目前只是字段分离。"
    },
    {
      "severity": "MEDIUM",
      "finding": "复核字段允许为空",
      "detail": "methodology.md 要求发布记录保留 method_tags/perspective_note/alternative_explanations，但 recordReview 允许全为空，门禁也不校验非空；冻结工件中这三项全为空，review.notes 也为空，说明该门禁在实例上是空转的。"
    },
    {
      "severity": "MEDIUM",
      "finding": "同一快照内复核状态自相矛盾",
      "detail": "publication 顶层 evidence_status=human_reviewed，item.evidence_status=reviewed，但 events[].members[].evidence_status 仍为 unreviewed，两个版本同时进入同一不可变文件，审计者无法据此判定真实状态。"
    },
    {
      "severity": "MEDIUM",
      "finding": "必读上限与摘要分档未实现",
      "detail": "任务书 §2.4.7 的必读 ≤5 条、按分数分档摘要字数在代码中都不存在；renderSnapshot 只输出原始 summary，is_s_tier 也不参与任何门禁。"
    },
    {
      "severity": "LOW",
      "finding": "S 级阈值边界无用例",
      "detail": ">=90 的判定与 rubric 加权前口径一致，但没有 89/90/91 的边界测试，也没有双采样取整规则的用例（例如 89.5 会被四舍五入为 90）。"
    },
    {
      "severity": "LOW",
      "finding": "fact_credibility 与 fact_confidence 语义重叠",
      "detail": "两者并存且都带 score/basis/status，fact_credibility 在 README 中未定义，fixture 中仅部分条目有值（provisional/unassessed 混用），容易造成『哪个才是事实轴』的歧义。"
    }
  ],
  "SECURITY_FINDINGS": {
    "scope": "检查范围：src/security/url.js 全部导出、src/sources/fetch.js 的重定向与读取路径、src/scoring/score.js#createLlmClient 的凭据处理、data/ 与 reviews/ 下的落盘内容（是否含 key/cookie）、Community 与 B 站/IMPORT/推送相关路径是否存在越权接入。",
    "CRITICAL": [],
    "HIGH": [
      {
        "id": "SEC-1",
        "risk": "SSRF 门禁可被 IPv4-mapped IPv6 绕过",
        "repro": "assertSafeUrl('http://[::ffff:7f00:1]/') 不抛错（isPrivateIPv6 对 slice(7) 得到的 7f00:1 无法解析成 IPv4，于是判为公网），而该地址等价于 127.0.0.1；同样未覆盖 0:0:0:0:0:ffff:7f00:1 与 64:ff9b::/96 等写法。",
        "impact": "任意被跟随的重定向目标（远端可控）都能借此访问本机或内网服务，与 README 的声明相反。"
      },
      {
        "id": "SEC-2",
        "risk": "无 DNS 解析后 IP 校验",
        "repro": "配置或重定向到任意公网域名，其 A/AAAA 记录指向 10.0.0.0/8 等私网段时不会被拦截；README「已知限制 4」已自认，但产品声明仍在多处写成「阻断 SSRF」。",
        "impact": "对 DNS rebinding 与内网域名完全敞口，属于被披露但被表述为保障的已知缺口。"
      },
      {
        "id": "SEC-3",
        "risk": "预算账本跨进程无互斥",
        "repro": "src/scoring/budget.js#enqueue 只在进程内串行；并发启动两个 CLI 各自 readBudget→reserveBudget→atomicWriteJson，reserved 会超过 40。",
        "impact": "『触顶当日零超额调用』不成立，且 budget.json 存在丢失更新的风险。"
      }
    ],
    "MEDIUM": [
      {
        "id": "SEC-4",
        "risk": "被测的重定向控制并非实际生效的控制",
        "detail": "checkRedirectChain 被导出并被 test/url.test.js 覆盖，但 src/sources/fetch.js 完全没有调用它，另行实现了逐跳检查。单测给出的信心对应的是死代码。"
      },
      {
        "id": "SEC-5",
        "risk": "LLM 端点未经 URL 校验且无超时",
        "detail": "createLlmClient 直接把 QX_LLM_ENDPOINT 交给 fetch，未过 assertSafeUrl、无 AbortSignal、无 redirect 限制；环境变量一旦被污染，key 会被发往任意主机，且请求挂起会阻塞整轮。"
      },
      {
        "id": "SEC-6",
        "risk": "非 2xx 与重定向响应未取消 body",
        "detail": "fetchPublic 在 401/403/429/非 2xx/超限重定向分支直接 return failure，未调用 response.body.cancel()，连接与缓冲可能滞留。"
