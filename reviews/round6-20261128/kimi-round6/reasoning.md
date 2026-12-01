I need perform audit based on the frozen material. Should deeply inspect code, tests, identify remaining bugs, distinguish proven vs theoretical. I'll output all fields G1-G9 etc. I need reason thoroughly. I have 51 files (actually listed). No code execution. Should not use external network. Should have static audit. Should have final decision likely BLOCKED or CONDITIONAL? Should identify significant remaining issues. Should inspect every relevant gate carefully. Round6 claimed B1-B8 fixes. Should validate and find new issues. I'll analyze systematically.

I have source. Critical areas:

G1 publish binding and hash. completeReviewBinding checks binding object exact schema, four fields nonempty in binding and manifest equal, require flags true. Does not check runManifest.config_hash etc match candidate? latestReviews strict requires review run_id/config_hash equals runId/configHash and prompt matches if provided. candidateHash recomputes via assertEntryHash. publishSnapshot reviewed filtering uses latestReviews(root, reviewOptions) which builds candidateHashes map candidateHash(candidate) (recompute and assert supplied hashes if present). It requires review candidate_hash Boolean and equal computed. It doesn't require candidate.entry_hash/candidate_hash presence? G1 wording: "entry/candidate hash 必须存在且重算一致"—assertEntryHash gathers supplied hashes filter(Boolean), allows none. latestReviews requires review.candidate_hash present and matching computed, but candidate itself can lack entry_hash/candidate_hash. Then publication items set entry_hash and candidate_hash to computed. Review binding require_entry_hash/candidate_hash true flags but no explicit candidate hash presence. Score path adds both; normal run has. Library path candidate can lack both and still publish if review candidate_hash computed externally. Test snapshot candidate includes entry_hash only, no candidate_hash. Requirement specifically entry/candidate hash must exist. This is a remaining gap, likely MEDIUM/HIGH? G1 asks all paths. Also runManifest review_binding is only self-contained; does not compare to manifest review_binding? It does. But manifest fields config etc. It doesn't validate runManifest.schema_version, not required.

Pre-set approval id bypass? assertPublishOptions only allowed keys, strict constant true. latestReviews strict logic potentially fail-open with reviews from other runs? It only map set for reviews with binding valid? Let's examine latestReviews carefully:

for reviews sorted:
 sameRunConfig = review.run_id === runId && review.config_hash === configHash.
 bindingValid = sameRunConfig && (!promptVersion || review.prompt_version === promptVersion) && ... && Boolean(review.candidate_hash) && candidateHashes.has(id) && hashes equal.
 if (strict && !bindingValid) {
   if (sameRunConfig) { map.delete(id); blocked.add(id); }
   continue;
 }
 candidate...
 checks...
 if review approve and bad checks -> map.delete blocked continue
 blocked.delete; map.set(id, review)

So strict only map valid binding. Good. But malformed review from another run/config doesn't remove previous valid approval? Since candidates run-scoped IDs maybe candidate id same across runs (signal_id stable) and review map only current run valid. A valid current approval then later invalid other-run review won't delete, fine. A same run invalid prompt binding deletes. Good.

recordReview approve with no run_id etc allowed, but strict publication filters. candidate_hash not recomputed at recordReview, but publication does. No library bypass.

Candidate hash recompute boundaries: normalizeSignal computes assertEntryHash on raw input with final canonical and text_body etc, then returns entry_hash. But source_provenance input if supplied is reused without setting its entry_hash. In normalizeSignal, if input.source_provenance truthy, uses as-is, not enforcing provenance entry_hash? assertEntryHash input object includes source_provenance?.entry_hash, so if supplied mismatch, throws. Good. If no provenance entry hash, output source_provenance as-is (may lack). Normal run applyLockedSourceConfig resets provenance to undefined for configured sources, recomputes. For fixture signals unknown source, normalizeSignal(signal) first maybe computes provenance, then applyLockedSourceConfig returns normalizeSignal(signal) if no definition, preserving provenance. Still okay.

withEntryHash after apply config calls assertEntryHash(signal) and sets entry/provenance hashes. appendRaw stores record with provenance and entry hash. Candidate base candidate_hash=entryHashFor(signal) where signal is stored raw. assertEntryHash on stored raw: computeEntryHash uses text_body ?? body ?? summary. Raw stored has text_body. Supplied list includes entry.entry_hash, entry.candidate_hash, source_provenance.entry_hash, provenance.entry_hash. Does appendRaw's provenance include entry_hash? source_provenance spreads record provenance includes entry_hash from withEntryHash, yes. If candidate modifications later? scoreCandidate assertEntryHash candidate. latestReviews candidateHash candidate. publication candidateHash representative etc. Good.

But hash computation itself uses `text: entry.text_body ?? entry.body ?? entry.summary ?? ''`. Normalized candidate has text_body/body. If title/summary/source_url changed:
- title: compute uses page_title || title. Changing title property only while page_title remains doesn't alter hash. User requirement says modifying title/summary/source_url old hash necessarily rejected. If candidate has page_title and title same originally; if modify `title` only, page_title remains, hash unchanged. Publication render uses page_title || title. So modifying title alone has no visible effect if page_title exists. But if only title present and no page_title, changes hash. Summary: if candidate has text_body/body, changing summary only does not change hash. Published output uses item.summary || item.body. A candidate from run has body/text_body and summary. If after approval change `summary` only, computeEntryHash unchanged (because text_body remains), supplied entry_hash remains consistent, review candidate_hash matches, so modified summary gets published. This is a concrete HIGH bug: G4 not fully fixed. Similarly `source_url`: compute canonical source_url always, so change triggers mismatch if supplied old hash? If change source_url and leave entry_hash, assertEntryHash sees mismatch and throws. If attacker also removes old hash? review still old hash vs computed new -> mismatch. Good. title: page_title change triggers. summary change not if body/text_body present. Requirement explicitly summary. Should mention shortest reproduction: use run-derived candidate with body/text_body and valid review, change candidate.summary only (or `title` while retaining page_title? summary is strongest), keep hashes; `computeEntryHash` prefers text_body/body, `latestReviews` recomputes same hash, `publishSnapshot` publishes altered summary via renderSnapshot. If candidate constructed in test candidate() only summary no body/text_body, compute uses summary so test would catch but no test. Normal run candidate includes body/text_body, so real. This is a proven static bug. Also raw body? computeEntryHash text uses text_body (normalized extracted body) before body. If change summary published content, hash unchanged. Could also change body? text_body takes precedence, so body modification not detected; render uses summary first, but other consumers may use body. If change text_body, hash detects. If change page_title? detects. If change source_url? detects. Final_url? detects. So G4 PARTIAL/FAIL? Since core authorization bypass remains, likely FAIL or PARTIAL. G1 includes hashes, so G1 maybe PARTIAL due candidate missing hash + summary issue. G4 FAIL because explicit requirement not satisfied. Should consider severity HIGH as approval content substitution.

Another hash issue: `assertEntryHash` only checks supplied fields that are truthy; if one supplied stale and another absent, catches stale. If supplied non-string truthy? compares. If empty string, filter out, allows. Requirements non-empty entry/candidate. Candidate entry_hash can be empty and candidate_hash missing and still publish with valid review. Review candidate_hash required truthy. Normal score path okay. Should mention under same bug or separate medium.

Potential provenance hash mutation: candidateHash uses candidate top-level only, provenance supplied mismatched gets assert. `computeEntryHash` canonicalizeUrl catches errors and returns string, meaning unsafe URLs could be in candidates but not fetch? publication not fetch.

G2 events/G6. Review-aware closure code:
reviewed = candidates.filter:
- failed/partial false.
- score_failed or (hasPendingChecks(candidate) && !hasClosedChecks(candidate, review?.check_results)) false. Operator precedence `||` and `&&`: `candidate.score_failed || hasPendingChecks(candidate) && !hasClosedChecks...` okay.
- if no review etc false.
- hasPendingChecks(review.check_results) false.
- score/unscored gate.
Then events: `byId` only reviewed candidates. Event all members must be in byId and memberReviews all present. Since byId reviewed implies review approve etc. Good. Independent reviewed candidates not in any event handled. Partial event not published, but independent okay.

hasClosedChecks: triggered = checks with check.triggered !== false. If no triggered pending, returns true. If some pending, requires array. byId map checkResults by check_id. Every triggered check (not just pending) must have a result if any pending exists: `return triggered.every(...)`; if candidate has one completed check with usable result and one pending, review must supply results for both, including completed one. Could be overly strict but not fail-open. If candidate checks all completed nonempty, returns true without review check results. Fine.

Result emptiness: hasUsableCheckResult accepts booleans/numbers (true). `hasPendingChecks`:
- if !check or triggered false return false.
- status pending... true
- completed/resolved/closed and !usable true
- return Object.hasOwn(check,'result') && !usable
So a result object `{check_id, status:'completed', result:{foo:'bar'}}` accepted. Empty string etc rejected. For status weird e.g. 'in_progress', result nonempty accepted as closed? hasPendingChecks: not pending, not completed etc, has result and usable => false. hasClosedChecks: result exists, hasPendingChecks([result]) false, template match, usable -> true. So status `pending_review`, `in_progress`, `not_started`, `draft`, `failed` with nonempty result can close check. Requirement "每个 triggered check 已由 review-aware closure 关闭" and "非 pending" Round5 intended. Round6 code only explicitly pending_human_review/pending. It doesn't require terminal status. This is a concrete fail-open: review check result `{check_id:'counterfactual', template_version:'p2-checks-v1', status:'in_progress', result:{note:'not finished'}}` is accepted by recordReview? recordReview approve hasPendingChecks(check_results): status in_progress, result nonempty -> false, so accepted. latestReviews hasClosedChecks true; reviewPending false. publishes. G2 not robust. Also status missing with nonempty result accepted: resolvedChecks sets status result.status || completed, effectively converts missing status to completed. So an object with just check_id/template_version/result nonempty closes. Requirement may allow implicit completed? They said non-pending result, but explicit completion? G2 task only says closed and empty can't complete. Could interpret nonempty result with no status sufficient? They expect closed status. The task says "每个 triggered check 已由 review-aware closure 关闭", and Round5 B5 minimum "要求明确的完成状态". Round6 lead says empty fix only. I can flag as MEDIUM or HIGH? Human review boundary is important; status in_progress accepted is real authorization weakness. Should avoid overstate theoretical. Shortest reproduction clear. Also duplicate check results? byId last wins. Not necessarily.

More serious event membership candidateId: `eventCandidateIds` includes all event member IDs. If event includes unknown member not in candidates, event not publish. Reviewed candidate in event suppressed. Fine fail-closed. Events could duplicate candidate across events? Not normal. Event members may have candidate_id etc. candidateId can be undefined; not normal.

Review latestReviews sorting and blocked behavior: A reject review with invalid binding strict won't map. Good. A valid rejection supersedes. But `recordReview` storage_id run_id ? `${candidate_id}_${run_id}` : undefined. Multiple reviews same candidate/run overwrite? atomicWriteJson overwrite false, so second review same candidate/run throws IMMUTABLE_EXISTS. Cannot record rejection after approval within same run via recordReview because same storage id. Not directly requested but impacts review state? latestReviews supports history but store prevents multiple reviews same candidate/run if run_id set. Could be operational issue low/medium. Not core.

Check results in `runOnce --approve` uses candidate.checks (pending) and hasPendingChecks candidate prevents approvals, so real human check closure must use library recordReview externally. No CLI mechanism to supply completed check results. Real G6 manual not proven. Fine.

G3 daily cap. Logic under publication lock:
items reviewed etc.
day current UTC at time inside lock.
existingRun = dayLedger.runs[run_id].
otherRunCount sum other run item_count.
remaining=5-other.
allowed = existingRun ? Math.min(items.length, existingRun.item_count || 0) : Math.min(items.length, remaining).
For same run retry, allowed at most previous count. If same items, writes immutable snapshot full payload. Snapshot published_at reused. Ledger updated. If first run published 3, retry with fewer (e.g. 1) will write JSON mismatch (full payload compare) -> immutable mismatch, fail. Retry with same candidates okay except events maybe and counts. If first attempt crashed after JSON write but before MD/ledger, existingRun absent, allowed computed full items. writeImmutableJson same snapshot? published_at now different because existingRun absent, so snapshot.published_at changes; stableStringify mismatch => IMMUTABLE_CONTENT_MISMATCH. Crash recovery is not idempotent across phases. G3 asks idempotent retry and full record. Normal same-process completed run retry? There's another issue: snapshot includes `reviewed_at` etc stable, counts? runManifest not in snapshot. published_at reused if ledger exists. JSON stable. Markdown stable. Ledger same. Pointer updated_at changes but atomic overwrite okay. So completed run retry works. However `daily cap` error type: NoPublishedSnapshotError with code changed to DAILY_PUBLISH_CAP. `runOnce` catch `if (!(error instanceof NoPublishedSnapshotError)) throw error;` Since it is instance, it swallows DAILY_PUBLISH_CAP and returns NO_PUBLISHED_SNAPSHOT, then manifest counts zero. This hides cap exceeded as no snapshot, maybe operational low/medium. Not central.

Cap counts events as one item, as required "每日必读 ≤5 条", okay.

Daily ledger run records only item_count,item_ids,published_at. Full record? yes enough.

Cross-process lock withPublicationLock stale handling. Same concerns as budget. Cap test uses child processes but candidate review visibility? They call approve in parent with run IDs, candidates passed. Strict latestReviews candidateHash compute; candidate supplied entry_hash. Good. Lead claims pass, I cannot independently execute but test source supports intended.

Subtle same run concurrent different payload: lock serializes; first run record 3, second existingRun item_count 3 allowed min(items.length,3), if different candidate IDs but same count and published_at same, snapshot differs and immutable rejects. Good. If second run retry with fewer items and first crashed? above.

Cap race crash windows:
- JSON immutable, MD immutable, ledger atomic, pointer atomic.
- process killed after ledger before pointer: cap recorded, current pointer old. Retry uses existingRun and writes same snapshot, pointer new. Good if published_at ledger recovered.
- killed after JSON before MD: no ledger existingRun. Retry generates new published_at, causing JSON mismatch; also MD maybe missing. Not recoverable automatically. Could manually repair. G3 idempotent retry not complete under crash. G8/G9 kill recovery unknown. Could classify as concrete crash-consistency bug, not just lack evidence. Should decide severity. The task emphasizes kill/recovery cannot be proven by fixture; can state code-derived crash window, no runtime reproduction. Avoid label as observed bug. Minimal fix: derive/persist publication attempt payload/published_at before artifact write or on retry read existing same-run JSON and verify/canonicalize reuse it, write MD and ledger/pointer accordingly, transaction journal state. Directed kill after JSON before MD/ledger. This may be MEDIUM/HIGH operational.

More serious same run retry after successful publication with different `items` ordering? stable? okay.

Cap remaining calculation existingRun ignores its previous count in otherRunCount, so same run cannot increase daily count beyond previous item_count. Good idempotent. If initial attempt partially crashed after ledger but before snapshot? order snapshot first, so no.

Run ID reuse across different UTC days: ledger day-specific. Immutable file same run id, if retry next day with different published_at? existingRun for new day absent; write JSON mismatch due published_at. cap safe.

withPublicationLock:
heartbeat queued serial and finally await heartbeatPending. queueHeartbeat updates owner.heartbeat_at before queued write. All heartbeat writes same owner object serialized by JSON at time atomicWriteJson called? `atomicWriteJson(file, owner)` JSON.stringify immediately in function call before await? atomicWriteJson returns atomicWrite(file, `${JSON.stringify...}`), so snapshot at each queued execution. Serial.
Finally clears interval, awaits last heartbeat. Then reads owner and token match rm lock. No new heartbeat after clear. Good. Race: stale reclaimer can rename lock while current owner alive? processAlive owner.pid prevents. If PID dead but operation still? cross-process no. If owner metadata temporarily missing/corrupt during atomic rename? atomicWrite owner file uses tmp+rename, no missing except initial. LastActivity etc. Good.

However release `fs.rm(lock,{recursive:true})` after token check has TOCTOU: between read current token and rm, lock could be renamed/reclaimed and new lock created at same path. But if current owner process alive, reclaimer won't reclaim based on owner; if lock disappeared externally, new owner could acquire. Only weird crash? Owner itself alive until finally; other reclaimer sees pid alive if can read old owner. If another process manually removes not in threat. Fine.

Heartbeat queue failure swallowed: if heartbeat writes fail and operation >5s, other process sees processAlive(pid) true and won't reclaim. Cross-process PID alive. If PID reuse? not likely. If process kill, heartbeat stops and stale after 5s. Good.

Budget lock heartbeat not serial: heartbeatPending overwritten each interval. They said G7 avoid unhandled rejection. Each publish promise catch -> resolved, so no unhandled. But writes can overlap because setInterval triggers every 1s, if write >1s then multiple atomicWriteJson same owner file with unique tmp + rename. Overlap can complete out of order, older heartbeat may win. Finally awaits only latest `heartbeatPending`, earlier writes may still be in flight when release removes lock. This is exactly old publication issue fixed but budget remains. Could old heartbeat write after lock release and new owner acquire, writing old owner to new lock owner.json? `publishLockOwner(lock, owner)` uses same lock path. Scenario long operation, heartbeat H1 in-flight delayed, H2 starts, finally clears and awaits H2 only, H1 still in-flight; release token check may read owner, remove lock. New process mkdir same lock writes its owner. H1's atomicWriteJson could rename old owner into new lock after new owner published, causing ownership confusion and possibly new owner release fails (token mismatch) / live lock stale. Does atomicWrite implementation ensure write and rename sequence can be delayed? H1 started and tmp writing/fsync. Yes possible. Static risk not runtime reproduced. G7 specifically heartbeat? "owner token/PID/heartbeat/stale recovery、跨午夜 reservation、并发 reservation 是否避免误删活锁、丢额度和 unhandled rejection？" Budget heartbeat not serialized, so G7 PARTIAL. Should minimal fix same as publication: chain heartbeat writes, track all, await before release; ideally check token before each write and never write into reclaimed/replaced lock (use unique lock directory path? rename quarantine means old path could new). Also processAlive protects active PID but old owner process might still alive during release, then new. If old heartbeat writes new lock after owner process ends, new owner's owner.json becomes old PID dead; after stale period another process may quarantine new active lock whose PID maybe alive? read owner returns old dead PID, so processAlive false, heartbeat mtime maybe new owner heartbeats update current new owner file though old writes only once; new heartbeat should overwrite old soon. Window. Could cause lock removal. Should flag as MEDIUM code race not proven. Also publication queueHeartbeat awaits only heartbeatPending chain which includes all prior because chained, good.

Budget stale reclaim: `processAlive(owner?.pid)` same PID namespace. Cross-process on same host okay. PID 999999999 test. Cross-midnight:
readBudget state.date != today: preserves open reservations, state.reserved=0 consumed=0. settle old token later reads current day state. But if no readBudget before settle? settle with lock readBudget does rollover and writes? readBudget returns new state but doesn't persist until settle, token preserved. settle consumed only if reservationDate current day. reserved was incremented on old day but never decremented on settle (reserved is cumulative reserved count, not open count). Daily limit reserved counts all calls, okay. On same day settle increments consumed but reserved stays. available computed based reserved. Good.
Crash after reservation before LLM transport -> reserved remains and never settled, but counts against cap, conservative. No lost quota. Crash after first LLM before second same. At midnight old reserved doesn't count new day, okay.
Multiple processes read/write under lock. enqueue within process.
Budget lock acquire: mkdir then publish owner. If publishLockOwner fails, published false, finally rm lock without checking ownership. Could another process reclaim/replace in between? publish failed quickly, orphan grace 30s prevents, unlikely. Fine.
LOCK_WAIT 10s vs stale 5 sec live lock leads BUDGET_LOCK_TIMEOUT; scoreCandidate reserve throws, runOnce aborts entire run, not score failure. Config/write errors should throw. Under high contention >10s maybe availability.
Events array grows unbounded; low.

G6 cancellation/deadline/URL safety:
collectWithDeadline external abort:
- sets batchController abort.
- adapters fetchPublic on signal returns failure CANCELLED rather than reject.
- allSettled wait.
- rejected if any adapter rejects: `if (rejected) throw rejected.reason;` before externalAborted check. If external abort causes adapter to reject with e.g. BLOCKED_URL? Could return other error instead of batch CANCELLED. Requirement external abort after settle throw batch CANCELLED. If adapter rejects due to abort? Usually fetchPublic catches and returns CANCELLED. ArxivAdapter can throw from new URL etc. On abort, adapters may throw cancellationError from requestBudget.reserve? fetchReserved catches CANCELLED and calls fetchPublic, which returns failure. `collectMany` worker: if signal aborted returns. So no rejection normal. But if adapter rejects any reason concurrently, rejected thrown before CANCELLED. Config errors should trump maybe okay.
- internal deadline: after settled, external check then deadlineFired BATCH_DEADLINE. Good.
- allSettled waits adapters. But adapter can hang ignoring signal? DNS now abortable race; fetch stub maybe abort. Real fetch supports signal. A adapter could ignore signal, wait forever; can't guarantee.
- external abort before call: onExternalAbort sets externalAborted true, batch signal aborted. adapters collect return CANCELLED items, allSettled, throw CANCELLED. Good.
- returns no partial signals on external/deadline because throw before pushing. Good.
- batch `resolveDns:false` in limits? adapterOptions fetchOptions includes ...limits, so test resolveDns false works.
- expectedAttempts config counts arxiv 1 biorxiv 1 github repos 2 official feeds 2 => 6 <=8. Good.
- sourceAttemptCount `paper` endpoint 1 regardless? biorxiv one, okay.
- max_urls attempts redirects counted separately via reserve; pre-reserved initial. On redirect `firstReserved` false and reserve each hop. When max URLs exceeded throws maxUrlsError code MAX_URLS_EXCEEDED, fetch catch doesn't map, throws to adapter -> batch rejects. This is config/security error, likely intended? Single URL max? Max_urls 8 total.
- concurrency: requestBudget.acquire only wraps actual fetch after DNS. DNS resolutions not limited by concurrency and workers number = min(concurrency, urls length) for collectMany, but arxiv/biorxiv adapters each started concurrently. All adapters started, each may do DNS before acquire. Under 4 adapters, DNS concurrent can exceed 3 but network fetch capped. "concurrent 3" likely URL requests, okay.
- `fetchReserved` pre-reserves then fetchPublic `__urlReserved`. If signal aborted before fetch, returns fetchPublic with `__urlReserved`? In first branch if aborted returns fetchPublic(url,{...context.fetchOptions,...extra}) without __urlReserved, but fetchPublic early returns CANCELLED before reserve. fine.
- fetchPublic on cancellation returns failure SignalItem, not throw single URL. Batch sees externalAborted. Internal per URL timeout returns FETCH_TIMEOUT, batch continues unless batch deadline. Good.
DNS lookupWithDeadline:
- pre aborted throws CANCELLED.
- creates internal controller, lookup called with signal controller.signal.
- abortPromise only rejects on events/timer. lookupPromise race.
- external signal listener, timeout timer.
- finally controller.abort, clear etc.
- lookupPromise.catch(()=>{}) avoids unhandled.
- If lookup ignores signal and never resolves, race rejects as desired. No dangling timers. Underlying lookup may remain pending if custom lookup ignores signal, but Promise doesn't hold event loop. Real dns.lookup with signal? Node dns.lookup options does not necessarily support signal? Node docs dns.lookup(hostname[, options]) options has all, verbatim, family, hints, order? As of Node maybe no signal for dns.lookup; dns.resolve? Node `dns.lookup` does not support AbortSignal (I think). They pass signal but ignored. Race provides caller cancel but underlying DNS request continues in threadpool; cannot actually cancel OS DNS. Requirement "DNS lookup 是否接收 signal/剩余 deadline，取消与 timeout 是否可区分" satisfied at interface/race level, not underlying cancel necessarily. Batch waits only race not underlying lookup. Fine.
- fetchPublic computes `remaining` once per hop before controller. DNS call timeoutMs remaining. After DNS returns, does not recompute remaining before acquire/fetch. Timer set at start of hop with remaining, so still aborts at original per-hop deadline. Each redirect hop gets new `deadline`? deadline const initial Date.now+timeoutMs outside while, so per URL overall 20 sec. At each hop remaining recalculated. Timer covers whole hop. After DNS, if DNS used almost all remaining, timer due. Good.

- `resolveSafeUrl` literal IP returns immediately without checking signal/timeout, but no DNS, okay.
- `assertSafeUrlResolved` errors DNS failure map HTTP_ERROR; cancellation error caught in fetchPublic outer catch: if externalSignal aborted or abortSource external -> CANCELLED. If timeout timer fired abortSource timeout, controller.signal.aborted true -> FETCH_TIMEOUT. If DNS timeout timer inside lookup fired before outer hop timer (same remaining maybe inner slightly earlier), error code FETCH_TIMEOUT, outer catch: external not aborted, abortSource initially 'timeout', controller.signal may not be aborted? lookup internal controller aborted, not outer; error.name TimeoutError -> maps FETCH_TIMEOUT. good.
- Batch deadline abort externalSignal for fetchPublic is batchController.signal. abortSource external, returns CANCELLED. allSettled then collect deadlineFired -> BATCH_DEADLINE. good.
- External abort reason could be Error with code something else. cancellationError returns reason if Error. fetchPublic failure code CANCELLED but error maybe code other. batch throws new CANCELLED. good.
- On `assertSafeUrlResolved` BLOCKED_URL thrown; fetchPublic rethrows security fatal, batch reject. good.
- DNS preflight not pinning explicitly comment; README still says "抓取前还解析...防止 DNS rebinding 到私网地址" and known limits "DNS A/AAAA 私网地址会在抓取前阻断；生产部署..." Round5 B9 documentation asked wording. Round6 lead acknowledges boundary. Source comment clear, README overclaim remains somewhat: "防止 DNS rebinding 到私网地址" without qualification. Could flag LOW doc. G6 task "是否明确 DNS preflight 不是 transport pinning" source and lead yes, README maybe not. Real residual HIGH SSRF risk: actual fetch uses global fetch current URL, no dispatcher pinning validated addresses. Therefore preflight DNS rebinding TOCTOU remains. This was Round5 HIGH B? Not fixed by design. Formal delivery? Task may allow conditional with known risk? Round5 blocked partly. Round6 lead says still residual. If P2 spec 2.3 requires SSRF blocking and redirect each hop; DNS rebinding prevention was claimed. Since no transport pinning/egress, HIGH remaining. Could verdict BLOCKED based on this plus hash and G6 status. Carefully decide.

IPv4 special coverage:
isPrivateIPv4 blocks:
a=0 (0/8)
10/8
127/8
100.64-127 CGNAT
169.254
172.16-31
192.0 (whole 192.0.0.0/24? `a===192 && b===0` blocks 192.0.0.0/16? Wait a=192 b=0 means 192.0.0.0/16, includes 192.0.0.0/24 and also 192.0.255 etc, all special? 192.0.0.0/16 includes 192.0.2.0/24 TEST-NET-1? No that's 192.0.2, b=0 c=2 yes blocked because a=192,b=0. So it blocks all 192.0.*.*, which includes TEST-NET-1, good. But 192.88.99.0/24? not blocked (6to4 relay anycast, deprecated). 192.31 etc public maybe okay.
192.168
198.18/19 benchmark
a>=224 multicast/reserved/limited broadcast.
Missing:
169.254 covered.
192.0.0 covered broad.
192.0.2 covered.
198.51.100 (TEST-NET-2) not blocked (a=198,b=51).
203.0.113 (TEST-NET-3) not blocked.
192.88.99 not.
198.18 yes.
255 via a>=224.
100.64 covered.
192.31.196? public.
192.52.193? public.
192.175.48? public.
192.0.0 broad overblocking maybe okay conservative.
`ipv4Number` supports hex full, decimal integer, dotted decimal only 4 parts. WHATWG URL normalizes variants before url.hostname? e.g. 127.1 URL -> 127.0.0.1 likely. octal 0177 -> normalized. Fine.
IPv6:
`expandIPv6` bug with dotted tail: `if (!isPrivateIPv4(ipv4) && (ipv4 === null || ipv4 > 0xffffffff)) return null;` If ipv4 valid public or private, condition false (because !isPrivate maybe true but ipv4 >... false and null false) -> proceed. If invalid null, !isPrivateIPv4(null) true and (true||...) -> null. okay.
Dotted conversion `tail.split('.').map(Number)` only standard 4 parts because ipv4Number nonnull. Good.
isPrivateIPv6:
mapped checks first 5 zero + group5 ffff.
compatible first 6 zero: includes ::/96, also ::ffff? mapped handled. `::` compatible tail=0, isPrivateIPv4(0)=true. `::1` tail 1, isPrivateIPv4(1) true due a=0. returns true. Good.
6to4 only returns true if embedded private; public 6to4 allowed (test). Special 6to4? not necessarily unsafe if public embedded.
Teredo private obfuscated.
documentation 2001:db8.
ORCHID bitmask: groups[1]&fff0 == 0x0010 or 0x0020. For 2001:10::/28, range second group 0x0010-0x001f; mask fff0 yes. 2001:20::/28 range 20-2f. good.
benchmark 2001:2:0::? `groups[0] 2001 groups[1] 2 groups[2]0` blocks /48 exactly, benchmark is 2001:2::/48. good.
discardOnly 100::/64? checks first four groups 0100,0,0,0 -> /64. correct.
NAT64 well-known 64:ff9b::/96 only if embedded private. Public NAT64 IP allowed. `64:ff9b:1::/48` local-use NAT64 not covered. Task says reasonable not all. IPv4-translatable `64:ff9b:1` could route private? Should mention low.
`isPrivateIPv6` returns false on malformed IPv6 but URL parser likely rejects.
DNS checked addresses: constructs new URL and sets `checked.hostname = isV6 ? '[addr]' : addr`. In WHATWG URL setter for hostname with brackets? likely works. assertSafeUrl. All answers checked. DNS invalid family fail closed. Good.
CanonicalizeUrl uses assertSafeUrl, so cannot canonicalize about: etc except normalize catches. Entry hash for invalid URL string uses raw string.

G5 merge independence:
Should scrutinize code for concrete bugs. prepared stable_key identity key or canonicalUrl. Stable DSU only groups same stable_key. But `sameStableEvidence(a,b)` supports identity or canonical URL equality. Stable grouping by key handles one key per item; if item A has identity DOI and canonical URL same as item B with different identity? Stable key only identity if present. It does not union across alternate stable identifiers/canonical URL. Example A DOI identity and final_url arxiv? B no identity and same canonicalUrl? They should stable merge via canonical URL but stable_key A=doi, B=canonicalUrl -> no union. Later event union exact stable edges only same DSU, not `sameStableEvidence`. They might title merge if titles/date compatible, but stable grouping not. This is fail-closed/undermerge, not security.
More significant cross-identity transitive components? `identityFor` returns first URL DOI/arxiv/github based on urls final then source. stableKey one key. Different URLs for same arxiv version normalize identity key same. Good.
Canonical URL for every item: `canonicalizeUrl(item.final_url || item.source_url)`, catch string. For empty/missing, canonicalizeUrl(undefined) throws then String(...||'') = ''. stable_key = identity?.key || canonicalUrl || null. Empty null. Good.
Title events only titleCompatible, with same GitHub family different key blocked. Then exact stable DSU forced same event. Good.
Stable labels:
For each stable root memberIndexes. Since DSU singleton for all no stable key, root unique. Member count >=2 => label. But stable component may include >1 solely same canonical URL. Source duplicates same source fetch repeated: grouped stable high. independence group means same evidence, okay.
Event labels: rawMembers are objects references in prepared. `prepared.indexOf(member)` works. Member stable groups separate.
`stableRoots` set includes singleton stable components. `allStable = stableRoots.size===1 && members.length>0 && members.every(group!='unknown')`. For a component of two same stable items label. Event just them -> high. If a title-only member bridges, stableRoots size 2 -> false, anyStable true -> event unknown. Good B1.
But event with two singleton items having *no title edge*? They can't be same event unless stable same. So fine.
Evidence relation:
`sameStableEvidence` called with fabricated `{identity:{key: member.identity_key}, canonicalUrl: member.canonical_url}`. `member` raw prepared includes `identity` object and `canonicalUrl`, but does it have `identity_key` or `canonical_url`? No. prepared item may original candidate with identity_key? Usually not. They never set identity_key or canonical_url. So both undefined for all normal members. sameStableEvidence returns false. Therefore all `supports` false. Evidence relation for exact stable duplicates is not supports; instead context_only unless conflictingVersion. This is fail-closed (won't overclaim independent support), but spec relation supports etc. Test merge expects context_only for title merged arxiv/github, okay. B1 required "跨分量 relation 不为 supports", all are not supports. But stable items same evidence should arguably supports? Not required G5 specifically.
`conflictingVersion = member.identity_family && ...` also fields not set. false. So relation always context_only in normal inputs. Could note LOW correctness but not central.
`identity_keys` groupIdentityKeys(rawMembers) uses member.identity?.key || member.identity_key, works identity object. Fine.
Event members output includes `identity`, `canonicalUrl`, `tokens` (Set), `date`, `stable_key`. JSON.stringify tokens Set -> {}, not security.
GitHub releases: identityFor uses final_url/source_url. githubMatch base repo. releaseTag regex on `url`, version item.version etc. Different release tag => keys base@v1, base@v2. titleCompatible returns false if same family different key. Stable separate. Good.

But same GitHub release with slightly different version representation? html URLs same canonical? stable key includes qualifier from version/tag. Same URL but one item has version and other lacks: stable keys differ base@tag vs base? Actually releaseTag extracted from URL for both, so qualifier same. If non-release repo URL one version set vs absent, keys differ and canonical same but stable DSU not union -> undermerge. okay.
Different GitHub releases of same repo with version field missing but URL not release tag? Could be API entry final html_url release. okay.
GitHub different repos with similar title: titleCompatible only blocks same family, so events may merge cross repos if title similar. Event independence unknown, not stable group. Accept.
Cross stable components event unknown. Merge confidence low. Good.
Test title bridge uses C/D canonical URL `papers.example.org/item/77`, identityFor none, stable key canonical URL, groups distinct. Good.
G5 PASS static for requirement, with undermerge relation low maybe not needed. But check `sameStableEvidence` not used for stable DSU means exact canonicalUrl A and B with one DOI key etc. Not requested maybe.
Important: title-only edges can connect stable components and singleton title-only member. allStable false. good.

G8 immutable artifacts:
writeImmutableJson stableStringify full existing vs value. Full payload including published_at etc. Good. atomicWriteJson overwrite false link. Existing read invalid -> mismatch. Full payload yes. Markdown exact string. Tests both. Publication heartbeat serial as above. G8 PASS code for targeted, crash recovery unknown/partial. Could verdict PARTIAL because crash window. Gate wording includes heartbeat only. Full payload done. heartbeat done. Multi-process kill not verified. Could mark PARTIAL with mechanism and residual crash consistency.
One issue `writeImmutableJson` existing read via readJson(file,null). If existing file contains literal JSON `null`, readJson returns null? stableStringify mismatch. fine. If readJson ENOENT returns null then mismatch.
`atomicWrite` immutable: finally logic:
linked false initially.
If overwrite false and fs.link success linked=true. finally if (!linked || overwrite) false (because linked true overwrite false) -> else unlink tmp. good.
If link EEXIST, immutable error, linked false -> first branch unlink tmp. good.
If overwrite true rename success, linked false, `!linked||overwrite` true -> unlink tmp ENOENT ignored. good.
fsyncDirectory after link before unlink tmp. Crash durability of unlink maybe not fsynced after, but temp alias may remain, harmless.
Immutable raw artifacts: appendRaw writes raw then text then meta. If meta write fails raw orphan. No overwrite. Re-fetch new ID. okay.
`appendJson` candidate storage_id same candidate/run, rerun run ID unique. review storage id candidate/run prevents multiple review, mentioned.
Publication full payload comparison stableStringify ignores undefined object properties? stableStringify for object keys includes undefined: stableStringify(undefined) returns JSON.stringify(undefined) => undefined (actual undefined), template string `${...}:${undefined}` yields ':undefined', while JSON file drops undefined. On initial write JSON.stringify drops undefined object fields. On retry, value contains undefined fields. existing parsed lacks them, stableStringify(existing) != stableStringify(value) if value has undefined-valued keys. Does snapshot/value include undefined properties? Very likely yes! Should examine. Snapshot items are candidate objects with many fields potentially undefined. Normalized signals generally fields defined null etc, but adapter entryBase sets signal_id: undefined, content_hash: undefined etc then normalizeSignal returns signal_id computed, content_hash raw etc. Candidate base includes... Score etc. Tests candidate() simple includes defined fields except score etc. Snapshot `events` from merge has member properties including `signal_id` etc. In test event objects simple.
Within snapshot top-level all defined? config_version etc manifest in tests defined. runManifest.mode maybe undefined for library direct calls? snapshot.review_mode: runManifest.mode could be undefined. JSON.stringify omits review_mode if undefined. On retry value again has review_mode undefined. stableStringify(value) includes `"review_mode":undefined`, existing stableStringify lacks key -> mismatch, so same-run retry would fail. Test manifest includes mode fixture. Child runManifest lacks `mode`, so snapshot.review_mode undefined. Their concurrent processes different run no retry. Not hit.
Event item `score_source_candidate_id`: null or string. `unscored_reason` null etc.
Candidate object could have arbitrary undefined optional fields. Normal run candidate from normalizeSignal mostly all fields defined. `raw_ref`, etc set. `score` missing for skipped? candidate spread score object includes no score/raw_score when missing LLM, but property absent, consistent both existing/value because same candidate object in memory. JSON write drops none? stableStringify on initial existing after write vs next retry same in-memory shape still includes keys explicitly set undefined? There are some:
- candidate base: title: signal.page_title, summary: signal.summary etc all defined.
- raw signal provenance etc.
- event member from merge `identity` with version? all.
- adapter normalize `identifier` null etc.
- event evidence source_provenance maybe null.
- review fields from recordReview defaults.
- snapshot top-level runManifest fields from createRunManifest all defined.
So normal CLI retry likely stable. Library runManifest mode optional could mismatch. Full payload check now may cause false mismatch on retriable value containing undefined. Not central.
Another major issue: on first write, `writeImmutableJson` does not verify after writing, but atomic correct.
Markdown render snapshot item.review etc. Full.

Publication pointer `current_file` absolute path. readCurrentSnapshot root from temp works. Moving data root breaks but not needed.

G9 provenance:
runOnce writes manifest started before fixture read/collection. Good. createRunManifest config fields. writeRunManifest final after publication. If error mid-run, no catch to write failed status, so manifest remains started, no failure reason. Task G9 "run manifest 是否先写 started 后写 completed，状态历史、config/prompt/template/hash、失败原因和中间物是否可追溯？" Successful runs yes. Failure reasons for signal/candidate yes, but run-level failures (config corrupt happens before manifest; collect error after started) leave started without `failed` status/error. No try/catch around runOnce to mark failed. This is concrete gap. If collectWithDeadline CANCELLED/BATCH_DEADLINE or score budget lock error or publish immutable mismatch throws, runOnce exits; final writeRunManifest not executed. Manifest remains started, no finished_at/error. Cannot trace run failure reason from manifest, though raw/candidates up to failure maybe. G9 PARTIAL. Minimal fix catch run errors after started manifest, append status_history started->failed with error code/message (sanitized), counts if available, write manifest atomically then rethrow; config load failure before manifest log separately. Directed test adapter throws after started, scoring/write failure injection, publication cap/immutable failure.
Status history writeRunManifest:
Initial previous null, manifest.status started. push null->started at manifest.finished_at||started_at.
Final previous started, manifest completed -> push started->completed at finished_at. Good.
If called writeRunManifest twice same status no new history.
Run manifest `status_history` only stored file, returned `manifest` object does not get status_history because writeRunManifest doesn't mutate. runOnce return manifest lacks status_history, Lead replay reads file likely.
Intermediate artifacts:
- raw append after collection. If batch fails, no raw failure signal for batch; started manifest only.
- candidates append after scoring all. If score throws mid-run, earlier raw exists but no candidates (since candidates appended after all scoring). Could improve incremental but not required.
- failed fetch SignalItem included raw and candidate.
- `events` excludes failed/partial candidates; partial fetch not merge.
- run manifest counts no publish if NoPublished... If publish succeeds, publishSnapshot mutates counts. final write.
- publication run `review_mode` manifest.mode fixture/public.
- Reviews not part manifest.
No data/ frozen, so current actual artifact state unknown.
Lead raw replay output not frozen (/tmp) and tests not executed. Confidence medium. Should state test source evidence only, not execution.

Other bugs:
G1 review candidate hash recompute mismatch handling. `latestReviews` constructs candidateHashes map for all candidates using candidateHash, which calls assertEntryHash. If any candidate has stale supplied hash, throws and blocks entire publish, including unrelated valid candidates. This is fail-closed but availability. Requirements old hash necessarily reject yes. Could isolate tampered candidate? Not needed.
Normal run after appendRaw: appendRaw stored provenance `source_provenance` has entry_hash from prepared. `stored` includes `raw_ref` etc but computeEntryHash ignores raw_ref. candidateHash okay.
`applyLockedSourceConfig` calls normalizeSignal on `signal` after clearing source_provenance/provenance/raw_ref/text_ref but **does not clear `entry_hash` or `candidate_hash`**. It sets source_id/rating/publisher/identifier/version/metadata. Hash fields source type/title etc unaffected by source id/publisher. identifier/version may change. normalizeSignal's assertEntryHash receives `...input` including old entry_hash. If identifier/version changed by locked config? It uses `signal.identifier ?? ...` so usually same. If source_provenance carried identifier and top-level absent, it preserves via assignment. Good. If source_url/final canonical unchanged. body unchanged. fine.
For fixture applyLockedSourceConfig(config, normalizeSignal(signal)): first normalizeSignal computes entry_hash. Second with definition clears provenance but keeps entry_hash. Recompute same. withEntryHash recompute. good.
Derivation entryBase explicitly strips parent content/entry/candidate hash and body, sets raw_body parentRaw. normalizeSignal on entry computes content_hash rawBody = parent raw feed (since raw_body supplied parentRaw) -> content_hash parent feed. But entry_hash derived fields. Good.
At appendRaw for entry: raw_body parent feed for each entry, raw files duplicate feed raw per entry but immutable. text_body entry. content_hash parent feed. G4 says derived entry not inherit parent feed hash; content_hash still parent feed but not used authorization. Task wording "派生 entry 是否不继承父 feed hash" likely means entry/candidate hash; source content_hash can parent response as raw. Good.

Blind scoring etc not focus but G9. Potential `assertEntryHash` in scoreCandidate test scoring candidate lacking source_type etc uses canonical fields and no supplied hash; okay. It computes entry hash and output. scoreCandidate called candidate base with candidate_hash/entry_hash and source_provenance. assert matches.
Review candidateHash uses same. Publication event representative hash, but **only representative hash recomputed for eventItems**, other members were recomputed in latestReviews. good.
Candidate `candidate_hash` required in G1: as noted not explicit. `completeReviewBinding` requires flags but no check candidate fields. Tests candidate helper only entry_hash. This is clear if interpreting strict. Could be design: candidate hash and entry hash are same canonical digest; publication recomputes and sets both, so requiring input candidate_hash may be redundant. But user explicitly asks "entry/candidate hash 必须存在且重算一致" likely review candidate_hash and candidate entry? Should call out.
Also review binding only checks manifest's review_binding matches manifest fields, but **does not verify review_binding exactly no extra fields**. "精确 p2.review-binding.v1" likely schema version not exact object keys. Extra fields harmless.
Review `recordReview` allows `candidate_hash` computed using other canonical algorithm? strict matching. okay.
No `strict=false` in publish; latestReviews has strict optional exported function default false. Could external library caller use `latestReviews` nonstrict and `approvedCandidateIds` to authorize elsewhere? publish strict true. No publish bypass. G1 PASS except hash existence/summary. No preset approval id.

Event G2 fail-open due check status. Another potential empty result acceptance: `hasUsableCheckResult` returns true for numbers and booleans, including `false` and `0`. Task specifically empty string/array/object, all rejected. Empty object with nonenumerable? JSON only. Date object no keys -> empty rejected. `new Map` empty object keys 0. okay.
Whitespace string rejected.
Review check results `result = 'not done'` status completed accepted. Human semantics can't validate content. Fine.
Checks with `triggered:false` and status pending skipped. Good.
Checks `check_id` missing: candidate triggered check check_id undefined, review result check_id undefined could map and close if template same. In normal attachChecks always id. Library candidate could malformed; fail closed ideally require IDs. Not central.
Candidate `verification.checks` vs `checks`: resolvedChecks picks candidate.checks first even empty array, if candidate.checks=[] but verification.checks has pending, hasPendingChecks picks candidate.checks || ...: empty array truthy -> ignores verification. Normal attach both same. Malformed library could bypass? If checks empty but verification pending, hasPendingChecks sees empty => no pending. Publication resolvedChecks also empty. Could publish candidate with verification pending hidden. But candidate structure run normal. Not needed.
Reviews status check:
`recordReview` for approve check_results defaults [] and hasPendingChecks([])=false, so candidates with pending can be approved via library with empty check_results. latestReviews prevents authorization unless hasClosedChecks. Good.
`latestReviews` if candidatePending false (candidate checks all completed with nonempty results) and reviewPending false, approve okay even review check_results empty. Fine.
If candidate has pending checks and review has result with `triggered:false`, hasPendingChecks([result]) returns false because !check or triggered false -> false. hasClosedChecks result by id, `hasPendingChecks` false, template match, hasUsable result true -> closes even though result triggered false. Could set status completed. Not issue.

G3 complete record ledger content: pointer can move to snapshot with fewer items and daily count etc. Multi-process test source but not independent run. Day uses system clock, UTC. Day ledger does not prune, fine.
Potential cap bypass via process crash and rewriting ledger? not threat.
Different roots same data? root lock path. okay.

G6 `collectWithDeadline` bug: `requestBudget` created with only max_urls/concurrency, but fetchOptions includes ...limits and requestBudget. Good.
**Adapters parse errors on abort**: if external abort occurs after fetch response successfully but while parsing? all sync, external flag check after settled -> throws CANCELLED discards signals. Good.
**Rejected adapter before external check**: as above could violate external CANCELLED if one adapter rejects for expected max URL after abort. Could note low.
**Internal deadline if an adapter returns a rejected CANCELLED error**: rejected thrown before deadlineFired, so may throw CANCELLED instead of BATCH_DEADLINE. Normal fetch returns items not rejects. DNS errors fetchPublic maps cancellation. Arxiv parse etc not.
**Batch timer unref?** Not unref, cleared finally. okay.
**External abort listener** removed.
**Fetch external abort and underlying fetch**: fetchPublic creates per-hop controller and listener. It aborts on external. readBody listener cancels. DNS signal. Tests source for transport and batch.
**Single URL timeout** maps external abort with abortSource external; timer variable set to remaining. If fetch returns response redirect and `continue`, finally clears timer/release and removes listener. good.
**Response redirect body cancel await under abort?** okay.
**SSRF on redirect**: after response status redirect, current=assertSafeUrl new location; next loop DNS preflight. Good.
**Max bytes decompression bomb**: fetch response body is decoded by undici? No explicit compression limit on decoded bytes maxBytes, readLimitedBody counts bytes delivered after content encoding decompression likely, so cap. Time per URL.
**LLM endpoint fetch redirect manual**: if endpoint returns 3xx response !ok -> transport failed. DNS preflight residual same, endpoint only initial safe. No redirect follow.
**DNS resolution special hostname**: `assertSafeUrl` blocks `.local`, `.internal`, `.localhost`, not `.localdomain` except exact localhost.localdomain. DNS resolves and checks IP.
**DNS answers family as string '4'** rejected, conservative.
**NAT64 hostname DNS returning 64:ff9b::127...** blocked.
**IPv6 special documentation** now blocked. IPv4 TEST-NET missing low.
**URL `http://[::ffff:8.8.8.8]`** mapped public returns isPrivateIPv4(public) false, then no further checks? mapped branch `if(mapped) return isPrivateIPv4(tail);` false allows. okay.
**IPv4-compatible `::8.8.8.8`** compatible true returns false for public, allows deprecated but maybe no route. fine.
**6to4 public allowed** could be special not publicly routable? test explicitly allows.
**IPv4 isPrivate 192.0.0.0/16 overbroad** availability not security.
**192.0.2 docs blocked via 192.0** yes.
Missing IPv4 198.51.100/203.0.113 low. `100::1` test: expand groups 0100... discard true.
**IPv6 2001:db8 documentation blocked**, this means test using example docs as safe DNS v6? test uses 2001:4860.
**DNS rebinding remains HIGH** known accepted limitation. I should not claim tested exploit. Mechanism static: validate DNS answers then call fetch(hostname), global fetch can re-resolve, no dispatcher/address connection. shortest controlled reproduction: lookup stub preflight returns public; real/stub transport connect to private on second resolution. But global fetch stub in test wouldn't demonstrate real network. Test plan controlled two-stage DNS server. Minimal fix validated-address transport pinning while preserving TLS Host/SNI and redirect revalidation, or forced egress proxy that resolves/validates. Test every redirect and A/AAAA mixed. No code.

G7 budget heartbeat and stale. Also **publication cap lock stale** similar but heartbeat fixed. Budget heartbeat bug can be reported medium.
**Budget reservation unhandled rejection**: enqueue handles. heartbeat catch handles. settle errors: in scoreCandidate try, if first score fails then settleBudget itself fails, catch? Let's inspect:
try {
 for scores...
 await settleBudget(...completed)
} catch(error) {
 await settleBudget(...failed)
 return ...
}
If completed settle fails after scores due I/O, catch enters and tries settle failed again; if that fails, throws. No silent score but run fails. Conservative.
If reserveBudget succeeds but buildBlindPrompt throws? build before try? `const prompt = buildBlindPrompt` after reservation, before scores try. buildBlindPrompt could throw only weird candidate BigInt JSON? input strings so no. rubricText undefined .trim throws -> reservation leak and run throw, config always string.
If client scorer state available, score throws and settle works. No refunds.
**readBudget rollover discards previous day events except open reservations**, previous ledger lost; task G9 audit? Budget daily only current, okay.
**Cross-midnight reserved old call settling after new reservation** reservation tokens unique, okay.
**Concurrent reserve across day rollover** lock serial. good.
**PID processAlive** EPERM true. owner missing + processAlive(undefined) false; orphan grace.
**Atomic lock owner write and mtime** with heartbeat updates.
**Orphan lock 30s > wait 10s**, crashed lock with no owner blocks operations for repeated calls until 30s, eventually recover. availability okay.
**Lock stale live owner test** static. Good.

G8 publication heartbeat:
- queueHeartbeat owner heartbeat_at updated at interval schedule, not at actual write. If backlog, timestamp may be slightly older; processAlive prevents live reclaim.
- finally awaits heartbeatPending chain. Errors swallowed.
- release if owner token matches. Old writes serialized done. good.
- if initial owner write fails `published=false`, finally rm lock. No heartbeat. okay.
- readPublicationOwner in release can throw non-ENOENT e.g. EACCES and prevent lock release, run throws after publication maybe. operational.
- stale lock owner alive no reclaim, cap lock timeout after 10s.
- orphan grace.
No unhandled rejections.
Full payload check includes all.
Could mark G8 PASS for code target with runtime UNKNOWN? They ask verdict one of PASS PARTIAL etc. Since no kill/multi-process evidence and crash window, PARTIAL.

G9 run failure issue.

Potential **G2 bug with check closure and review statuses** severity high? Should test short reproduction using existing candidate helper:
item = candidate('checked', checks pending).
approve with check_results [{check_id:'counterfactual', template_version:'checks-v1', status:'in_progress', result:{note:'draft'}}].
recordReview hasPendingChecks returns false (status not recognized pending, result usable).
latestReviews hasClosedChecks: candidatePending true, byId result; hasPendingChecks(result) false, template match, usable -> true.
reviewPending false. approvedCandidateIds true and publishSnapshot publishes. That violates closure. This is very clear. Could combine with summary hash to BLOCKED.

Potential **reviewed status evidence_status**: `publishSnapshot` does not require review.evidence_status === 'reviewed' or 'human_reviewed' to authorize. It only review.decision approve. recordReview default evidence_status='reviewed'. Caller can set evidence_status='unreviewed' and still reviewed. Then event item evidence_status = memberReviews.every reviewed? false => first 'unreviewed'. snapshot evidence_status -> 'review_incomplete', but publication still occurs and current. Requirement "全部成员 approved/reviewed" could mean decision approve and reviewed status. `approved/reviewed` ambiguous. G2 says event only全部成员 approved/reviewed. Here approve enough. `evidence_status` can unreviewed but approved contradictory. Human review fields `reviewed_by` required. Not major.
**Review decision approve with candidate unscored LLM_KEY_MISSING** allowed pure list. P2 spec high-scored reviewed only; pure list okay as per code comment.
**Reviewed candidate in event where candidate partial failed**: byId filter excludes. all member requirement. good.
**Event with no members** skipped. Independent candidates not in event. good.
**Events list omitted** publish independent even if candidate has event_id field but events not passed. Library caller could flatten event by calling publishSnapshot with events=[] despite candidates enriched with event_id. G1 "library bypass"? The library API trusts caller-supplied `events`. If caller passes candidates from run with event_id but events=[] then all reviewed candidates can publish individually even if their event incomplete. In normal runOnce passes all events. Could a library caller bypass event isolation by omitting events? Yes. `publishSnapshot` does not reconstruct events or require candidates with `event_id` to have matching event. `eventCandidateIds` empty, individualItems includes all reviewed. So an event member approved alone can be published if caller omits/truncates `events`. Task G2 "事件是否只有... 独立候选是否与不完整事件正确隔离" likely within provided events. G1 asks library bypass specifically binding. But robust publication should fail closed on candidates carrying event_id with missing event. This is a concrete library-level fail-open. Should I report? Should avoid overextending trust boundary: `publishSnapshot` library exported, caller supplies candidates/events; runManifest etc. It's expected to enforce. Round4 issue was event fail-open when no complete events; fixed for provided events. Round6 tests partial event. But omitted events is straightforward bypass. Shortest reproduction: reuse partial event test, call publishSnapshot with same candidates and `events: []` (or omit the incomplete event while keeping independent), approve only c1 and independent; c1 has event_id? In test candidates c1/c2 don't have event_id. In real enriched candidates have event_id. If test candidate c1 lacks event_id, library cannot know. With real candidate c1 event_id set and events omitted, code still publishes. So demonstrate set `event_id:'event-1'` on c1/c2 and approvals only c1, publish events:[] -> c1 individual. Minimal fix: derive event membership from persisted run evidence by run_id/config hash inside publishSnapshot, or require every candidate.event_id resolve to exactly one provided complete event and reject/suppress orphan event members; validate no duplicate/missing membership. This could be HIGH/MEDIUM. Is it within user focus? Yes G2. Could mark G2 FAIL due both this and status. Should decide whether include to be thorough but not overload.

Similarly **G1 runManifest review_binding self-generated** library caller can construct manifest and review records, but that's expected trust library caller. No secret approval mechanism; human reviews files. Not a security boundary against malicious caller with disk write. The audit assumes accidental path not adversarial library user? They specifically closed strict=false and forceApprovedIds. So events omission may be considered caller misuse not valid path. But candidate event_id makes detectable. Could report MEDIUM not main blocker.

**G4 candidate content replacement** also library caller with candidate object. Normal pipeline candidates enriched from raw, no mutation after review? runOnce reviews then immediately publish same candidate objects, no external modification. Real human review occurs after run? runOnce always publish before user can external review? It writes candidates, no publication, returns. Later user recordReview for old run, but runOnce new run binding prevents old review. There is no CLI command to publish previous run. Real usage likely library calls publishSnapshot with stored candidates. So library boundaries matter.

**RecordReview candidate_hash not verify candidate content** because doesn't load candidate. Publication does. Fine.

**Candidate hash computed excluding `summary`** real as described. Could lead human reviews one summary but publication uses altered summary. Strong.

**G5 stable algorithm issue** maybe hidden new bug: exact stable edges only union by stable_key. Cross stable component event with same arxiv DOI but different canonical? stable key same arxiv. good.
`stableLabels` gives stable group when members.length>=2, regardless whether records come from exact same source or are just two candidates duplicate due repeated fetch. That's same evidence group, correct.
`eventIndependenceGroup` allStable only if stableRoots size 1 and every member label not unknown. If event has exactly 1 member from stable component of 2? Can that happen? stable DSU forced all stable members same event, so no.
TitleCompatible Jaccard thresholds. GitHub different releases title not merge. Good.
`identityFor` arxiv regex: `(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5}(?:v\d+)?)` matches export.arxiv? yes substring arxiv.org.
DOI regex includes trailing punctuation maybe.
No LLM merge.
G5 PASS.

**G6 special IPv4** low.

**G8 pointer current/stale**:
readSnapshot current file returns publication_state current even if pointer stale? readCurrent only current.
Old snapshot JSON publication_state stored 'current' always, readSnapshot overrides. good.
Immutable JSON full payload check does not recompute content_hash independently; compares full existing vs expected value, so okay. If attacker tamper both disk and caller value? caller trusted.
Markdown expected render includes items. full.

**Daily cap and immutable retry bug with published_at** test same run Markdown tamper: first ledger exists, retry allowed and publishedAt reused, JSON matches existing (unless items differ due tamper only md), then Markdown mismatch. JSON tamper test: retry JSON full mismatch before MD. good.
Same run completed retry with same item and no cap issues. Could mention idempotent normal retry supported by ledger, crash mid-write not.
**Ledger write could be lost after pointer? order ledger before pointer. safe.**
**Publication lock heartbeat test absent** no test source specifically heartbeat delayed. Round6 lead says corresponding tests by snapshot-hardening but test/review-publication visible has no heartbeat test. So no test evidence for heartbeat, only code. Should explicitly say no delayed-I/O test in frozen tests. Same for binding null? test covers schema etc, no null all fields but code handles.
**G1 hash tamper tests absent**: no test modifying title/summary/source_url after approval. Only score hash binding. Should mention.
**G4 every boundary recompute**:
- normalize: yes.
- index: entryHashFor withEntryHash and candidate base yes.
- score: yes.
- review: candidateHash only latestReviews, recordReview not recompute. The task "review boundary" could mean recordReview must recompute too? recordReview accepts candidate_hash without candidate object, cannot. latestReviews authorization recomputes. So review validation yes.
- snapshot: latestReviews and item building. Good except fields.
- candidateHash doesn't require `candidate_hash` top-level.
- provenance hash recompute: assert includes provenance if supplied. Good.
**Source `content_hash` parent feed not used**.

**G9 config version lock**:
loadConfig reads files Promise.all at roughly same time but config could change mid-read, hash is mixed snapshot. No locking actual filesystem config during run. "同 run 不混新旧规则" manifest records hashes but not actual copied texts. If config changes mid-run, loadConfig reads each once and uses those in-memory; no subsequent reads. It could read mixed versions if concurrent modification across Promise.all, but rare theoretical. Not needed.
Manifest stores hash not full config snapshots; raw config files version controlled? data lacks config text. Provenance can compare current config but if changed no content. Task G9 trace hash enough.
Run manifest source ids enabled.
llm budget status.
Failure reasons score etc.

**Testing claims**:
Frozen lead Round6 says 52/52, test files count: fetch 4, hardening 5? hardening: immutable, releases, title no dates, checks, normalized =5. kimi 3. merge2. normalize1. p2-regression7? llm config, DNS, batch abort, HTML, adapters, RSS failure, fixture =7. review publication? count 13? unknown options, strict binding, pending empty, cap, unscored, incomplete binding, exact schema, partial event, daily cap, immutable md, immutable json, multiprocess cap, completed checks =13. scoring 8? parser, blind, missing, double, failed, rollover, process lock, stale =8. snapshot1. store1. url7. Sum 4+5+3+2+1+7+13+8+1+1+7=52. Yes consistent. Round5 had contradictory 47/46 but Round6 consistent 52. I cannot execute. Good to state test source count matches claimed 52 perhaps not necessary.
**Round6 replay script referenced `reviews/round6-20261128-replay.mjs` not included in frozen file list? It is not present. /tmp json absent. So unverified. Current data publication item_count 2 from status not data. G9 current operational unknown.
**No real network, LLM, human G6, kill/multi process except test child sources. Multi-process budget/cap test sources but not run by auditor. Even if run, no crash/fault injection.
**Real LLM budget** score uses endpoint env default deepseek-flash maybe not actual model exists. Real transport needed.
**Real G6** no CLI closure interface, manual recordReview required. Should human validate meaningful result not just nonempty object.
**Real network** adapters fixture response and DNS stubs can't prove URL window, HTTP content, encoding, API schema, rate limiting, DNS TOCTOU.
**Multi-process** tests spawn but not independent run and no delayed heartbeat.
**kill/recovery** none.

Verdict possibilities:
- BLOCKED if high severity bugs remain. Given summary tamper and G6 nonterminal status, plus SSRF residual, definitely not PASS. Could choose BLOCKED. CONFIDENCE medium (static high for findings but runtime unverified). FINAL_DECISION no formal delivery.
G1 maybe PARTIAL (binding fixed, hash gap).
G2 FAIL (nonterminal closure + optional event bypass).
G3 PARTIAL (normal cap implemented, crash idempotency gap).
G4 FAIL (summary hash gap).
G5 PASS.
G6 PARTIAL or FAIL? G6 includes cancellation fixed, DNS safety residual high. Could mark PARTIAL rather than FAIL because explicit remaining risk and mechanisms. In Round5 G2 FAIL etc. Here G6 task specifically URL safety; transport pinning absent, known. PARTIAL if core cancellation okay but residual. Could mark FAIL if safety requirement SSRF blocking strict. User likely expects Round6 improvements and conditional? Should weigh. They may want conditional if only known limitations not code bugs. But I found actual bugs. G6 PARTIAL.
G7 PARTIAL (heartbeat race).
G8 PARTIAL or PASS? Code target fixed, no kill proof. G8 gate includes immutable payload and heartbeat; static code satisfies. Could mark PASS with note runtime recovery not established. But gate verdict PASS may imply validated. Better PARTIAL due crash window/no test. G9 PARTIAL.
No UNKNOWN gates? G9 actual current artifacts unknown but code evidence. Could mark G3 PARTIAL etc. User asks G1-G9. I can include UNKNOWN for aspects but overall no need. Could mark G8 PARTIAL. G5 PASS static with test source. G1 PARTIAL. G2 FAIL. G3 PARTIAL. G4 FAIL. G5 PASS. G6 PARTIAL. G7 PARTIAL. G8 PARTIAL. G9 PARTIAL. Verdict BLOCKED.

Should ensure bug severity list HIGH/MEDIUM/LOW with shortest reproducible path, minimal fix, directed test. Could enumerate:
HIGH H1 canonical hash omits published summary (and title alias when page_title present) allowing post-review content substitution. Files src/hashing.js computeEntryHash, src/reviews.js candidateHash/latestReviews, src/snapshot.js render/publish. Repro: normal candidate with text_body/body, valid review, mutate summary only keep hashes, publish -> review matches and changed summary rendered. I cannot claim executed; "静态最短路径/预期由控制流..." Use wording "会" based on code, not test result. Minimal fix canonical schema includes all authorization-relevant published fields: summary separately, title/page_title semantics, source/final URL etc. Ideally construct immutable canonical review payload and hash exactly that, use same at all boundaries. Require candidate.entry_hash and candidate.candidate_hash nonempty and equal computed, review candidate hash equal. Changing any title/summary/source_url invalidates. Tests post-approval mutations one by one and hash removal/empty.
Could title change only `title` not page_title be published? render chooses page_title so no effect. Don't overclaim title. But requirement title modification: if candidate only `title` and page_title absent, hash changes; if page_title present title is unused. The main bug summary. Could say canonical hash is not a hash of complete published content, summary/body shadowing. Also `body` mutation shadowed by text_body. `summary` included only fallback. Good.

HIGH H2 G6 non-terminal status accepted. Files reviews.js hasPendingChecks/hasClosedChecks/resolvedChecks. Repro as above. Minimal require explicit terminal status completed/resolved/closed and result schema, trigger/check id/template match, reject draft/in_progress/missing status. `recordReview`, `latestReviews`, `publishSnapshot` share one predicate. Directed test statuses and empty results full publish.
Would severity HIGH? Human review gate bypass can allow unfinished review. Yes.

HIGH H3 DNS preflight TOCTOU remains (known, not new). Files src/security/url.js resolveSafeUrl comment, src/sources/fetch.js fetch(current). No transport pinning. Repro controlled two-stage DNS. Minimal fix pinning/egress. Test. This is a confirmed architectural gap, not an observed exploit. Could classify HIGH due SSRF requirement. This alone may be accepted known limitation? P2 spec says SSRF gate, not explicitly DNS pinning, but Round5 classified high and formal delivery still requires resolution or controlled egress. Keep.

MEDIUM M1 candidate hashes not required present (G1) perhaps combine H1 fix. Could include as separate medium. shortest: construct candidate with no entry_hash/candidate_hash, compute review hash externally via computeEntryHash, valid review; latestReviews only review hash, publishes and attaches hashes. Test helper candidates often only entry_hash. Requirement both exist. Minimal require nonempty strings and exact equality before review lookup; no filter(Boolean) silent acceptance for required fields. Test absent/null/empty.
Could combine H1 to avoid duplicate. But user G1 wants. I can note in G1 and bug list M1.

MEDIUM M2 event membership can be omitted by library call. Is this too speculative? Code path straightforward. Could include perhaps as MEDIUM. Repro: real enriched candidate event_id, events omitted, approved subset, publishes individually. Minimal derive events or orphan event candidates fail closed. Directed test. This strengthens G2 FAIL. But if I already have H2, no need to overburden? The audit should list remaining bugs. Include.

MEDIUM M3 crash-idempotency window publication. File snapshot.js publishedAt existingRun only ledger, order write JSON->MD->ledger. Repro kill after JSON before ledger; retry no ledger -> new published_at -> full payload mismatch, cannot recover automatically. This is a code-derived failure scenario, not executed. Minimal persist attempt metadata before first artifact or reuse existing same-run snapshot after validation and reconcile MD/ledger/pointer via journal. Directed kill each stage. Could classify MEDIUM. G3/G8/G9.
M4 budget heartbeat not chained/await all. Files budget.js withBudgetFileLock vs snapshot fixed. Repro fault-inject first heartbeat write delayed > intervals and operation completes; finally awaits only last pending, older write can finish after release. Could overwrite owner in subsequent lock. Minimal chain like publication, track all writes, token/generation check and await. Test delayed I/O no old write after release, live lock not reclaimed, no unhandled rejection. This is theoretical static race, explicitly label not reproduced. MEDIUM.
M5 run manifest no failed completion. Files index.js runOnce no catch, store writeRunManifest. Repro adapter rejects after started; function throws before final write; manifest stays started no error. Minimal catch record failed status/error. Test. MEDIUM or LOW? G9 operational evidence medium.
M6 DNS special IPv4 coverage and README overclaim LOW. Could list LOW L1.
M7 merge evidence supports always false due field mismatch. Is this within G5 and could be bug. I'll inspect more: In returned `members`, each member is raw prepared member with `identity` object, `canonicalUrl`, not `identity_key`, `canonical_url`. Evidence maps members. sameStableEvidence receives key undefined and canonicalUrl undefined. supports false. Test `snapshot.test` event independence etc not relation. This is a real logic bug affecting evidence relation: exact stable duplicates that should `supports` are context_only. But is `supports` meant independent corroboration? They may intentionally set context_only for same evidence? Round4 B1 test says same stable evidence should supports? Round5 TEST_PLAN: "检查 member/event independence、relation 和 merge_confidence". Round6 B1 requested "跨分量 relation 不为 supports". Code ensures no supports anywhere, which passes cross component but loses stable supports. The spec relation supports/contradicts/context_only. Does same arxiv item duplicates support? It is same evidence not independent; relation could supports but independence same group. `sameStableEvidence` function clearly intended to return true for exact stable matches. They passed wrong fields, so bug. Could list LOW: stable relation classification is inert due identity_key/canonical_url never populated; use member.identity?.key/member.canonicalUrl and add tests stable same vs cross component vs GitHub versions. This doesn't create false independence, fail-closed. Good to be thorough.
M8 recordReview multiple reviews same run immutable collision. Not requested, maybe skip.
M9 DAILY_PUBLISH_CAP swallowed as NoPublishedSnapshot in runOnce. Could list LOW operational: error instance NoPublishedSnapshotError code mutated, runOnce catches all instances and reports NO_PUBLISHED_SNAPSHOT, so cap failure not surfaced. In publishSnapshot:
if allowed<=0 { const error=new NoPublishedSnapshotError(); error.code='DAILY_PUBLISH_CAP'; throw error; }
runOnce catch ignores any instance. So runOnce on daily cap returns publication.status NO_PUBLISHED_SNAPSHOT and sets counts zero, rather than error. This can confuse full record and failure reason. G3/G9. Minimal use distinct error class or only swallow error.code === NO_PUBLISHED_SNAPSHOT; propagate DAILY_PUBLISH_CAP and mark manifest failed or explicit status. Directed test runOnce with ledger full. Severity LOW/MEDIUM. Could include in M5 or separate low. It is concrete.

Potential **cap idempotency bug if allowed 0 existingRun item_count 0**: runs with zero items aren't recorded because no reviewed. irrelevant.
**Cap test secondResult.counts undefined** irrelevant.

LOW URL special. README statement. G6 doc lead acknowledges.

Should be concise enough but all fields. Task complex, can be long ~5000-7000 Chinese chars. Should output structured.

I should perhaps reevaluate if some findings are false due hash functions:
Candidate normal `summary` is derived from `text_body`. computeEntryHash chooses `entry.text_body ?? entry.body ?? entry.summary`. At review time candidateHash computes hash. If change summary after approval, supplied `entry_hash` remains old. compute remains old. assert supplied matches. review candidate_hash old matches. publishSnapshot item `{...candidate}` includes changed summary. It then sets entry_hash/candidate_hash same old. Snapshot content_hash computed over modified items, but no relation to review. renderSnapshot displays item.summary. Yes unequivocal.
What if publication candidates come from stored raw and have text_body? yes runOnce candidate base `...signal`, rawSignals from appendRaw includes text_body. So real path.
Title modification: candidate has page_title and title. If modify both page_title and title, hash changes, reject. If modify title only, published title still page_title, so not visible. Requirement "修改 title/summary/source_url 后旧 hash 必然拒绝" strictly title only not reject but no visible effect if page_title. Still candidate field title could be used elsewhere score? buildBlindInput page_title first. No effect. I can focus summary.
Source_url modifications: compute canonical, detect. Good.
Candidate top-level `source_provenance.source_url` modification: compute ignores provenance source_url, published source provenance could be tampered, provenance misleading. Hash supplied `source_provenance.entry_hash` unchanged, no detection. Publication render source final/source top. Snapshot includes provenance. Full provenance not protected. Task "provenance hash" Round6 says source provenance hash. computeEntryHash only checks provenance.entry_hash not content. If change source_provenance.publisher/source_url etc after review, hash unchanged. Another facet: hash is not full review payload. Could mention canonical hash covers limited fields and not complete published summary/provenance. But requirement specifically title/summary/source_url. Keep minimal.

Check status bug:
`recordReview` `hasPendingChecks(check_results)` receives array. For status:'in_progress', result object nonempty:
- check.triggered === false? absent so no.
- status pending? no
- status completed etc? no
- return hasOwn result && !usable => false. So record allowed.
`latestReviews` candidatePending true. checksClosed: triggered candidate pending. byId result. result hasPending false. template matches. usable true. => true. reviewPending false. map set approve. publish filter: hasPending candidate true but hasClosed true so not filtered. review exists. publishes. `resolvedChecks`: merges result into check, status result.status ('in_progress'), so published check status in_progress, yet evidence reviewed. Very obvious. Could mention it even publishes `checks[0].status='in_progress'`, making test assertion easy.
Empty string etc fixed. Good.

Event omission bug:
`latestReviews` candidate hashes includes candidate event_id irrelevant.
reviewed subset. byId. eventCandidateIds empty. publishedEvents none. individualItems reviewed all. Yes.
Normal caller could pass events=[] intentionally. Is this a valid "all paths" publication gate? G2 doesn't explicitly all paths but yes. Could label MEDIUM library fail-open. Fix reject candidate.event_id without event record. However if candidates event_id but event omitted due no event? In runOnce events always all mergeable events including singleton? mergeSignals returns event for every candidate (mergeable). Each candidate gets event_id, including singleton. Wait important! runOnce `mergeSignals(mergeable)` returns one event per prepared item, even singleton. Then eventByCandidate maps every mergeable candidate to an event. So all normal candidates except failed/partial have event_id. Events includes singleton events. publishSnapshot treats each event with one member. Independent candidate concept "not present in any event" only applies candidates not merged? In normal run, all mergeable are in events, even singleton. So independent candidates in tests are manually no event. Fine.
If event omitted, candidate event_id detects.
Could an incomplete event be bypassed in normal run? No. Only library custom. G1 concerned library bypass. Valid to report.

G3 crash window:
First attempt `publishedAt=isoNow()` because no ledger. Snapshot JSON write successful. Kill before MD or ledger. Retry:
ledger no run. publishedAt new isoNow. `items` maybe same. Snapshot differs published_at. writeImmutableJson sees existing, stableStringify mismatch, throws IMMUTABLE_CONTENT_MISMATCH. So not idempotent. If kill after JSON and MD but before ledger same. If kill within milliseconds and isoNow same? usually different, but could same ms. Repro delay ensures. This is concrete control flow. No need run. Also if kill after ledger before pointer retry okay.
Could full payload stableStringify also differ `reviewed_at` etc? same stored reviews.
Minimal fix on retry if same-run JSON exists but no ledger: read existing snapshot, validate against expected excluding published_at? Better reuse existing published_at after full semantic verification. Write/verify MD, rebuild ledger and pointer. Should not journal if deterministic recovery. To avoid accepting tampered existing JSON, recompute expected with existing published_at and full compare. That handles. If only JSON exists and expected full payload matches when reusing its published_at, recover. If JSON tampered mismatch. If no JSON use new time. Good. Directed kill.

Budget heartbeat race:
One subtlety `heartbeatPending = publishLockOwner(lock,owner).catch(...)` each interval. If H1 pending, H2 starts and sets heartbeatPending H2. H1 still has catch. Finally await H2. But release owner token check might occur while H1 still not done. If H1 later writes old owner into same lock after release/new acquire. Yes.
Could H2 not start if operation finishes between intervals but H1 pending? If H1 is only one, heartbeatPending points H1, awaited. Should have at least two heartbeats with H1 delayed and H2 faster. Fault injection. No unhandled rejection because catch. G7 asks avoid old lock etc. Good.
Budget release itself token check before rm, same as publication. ProcessAlive protects live owner from stale. So overall budget reservation cap safe under normal tests; race only delayed I/O. Medium.
Publication heartbeat queue:
queueHeartbeat chains `.catch(()=>{}).then(write).catch(()=>{})`. If H1 delayed, H2 doesn't start actual write until H1 resolves. finally heartbeatPending references last in chain, awaiting waits H1+H2. Good.
No old write.

Run manifest failure:
runOnce config loaded and started write. `publishSnapshot` NoPublishedSnapshotError caught. All other errors throw. final manifest not written. If error during final write itself, remains started or completed? atomic rename either old started or new completed. No failed. Good.
Error code sanitization.
G9 actual started->completed tests source? No test directly reads status_history in frozen tests, only Lead replay claim. So code evidence only.

G1 hash presence:
assertEntryHash supplied filters Boolean. `latestReviews` requires review.candidate_hash, candidate map computed. candidate object can no hashes. `publishSnapshot` item output attaches. runManifest binding require flags doesn't change. Test `candidate` always entry_hash but no candidate_hash, so tests actually demonstrate candidate_hash absence accepted. This is evidence. Could cite `test/review-publication.test.js::candidate` and `test/snapshot.test.js` to show test fixtures only entry_hash. Requirement both must exist, so clear. Severity maybe MEDIUM. Minimal fix assert both.
Review binding strict all paths good. `completeReviewBinding` runManifest field nonEmpty. Unknown publish options. No strict false. G1 PARTIAL not FAIL because binding fixed.

G5 PASS evidence test. Could note test source not run.
G6 cancellation test batch doesn't assert all adapter settle? Test name says waits, code allSettled. It only transportAborted. No slow adapter ignoring abort. Still code.
DNS test uses never resolving lookup and timeout 5ms, cancellation. Good.
URL special tests. No transport rebinding test, only preflight.
G7 tests source child reservations and stale live/dead. No heartbeat fault.
G8 tests JSON/MD tamper. Heartbeat no tests. G3 child cap.
G9 Lead replay not independent.

Should I mark G3 PASS except crash unknown? Gate asks cap not crash specifically. Single snapshot cap, cross-run, cross-process ledger lock, idempotent retry, full record. Normal idempotent retry code yes; crash not. Multi-process test source. Could mark PARTIAL because same-run crash retry bug. Good.
G8 PARTIAL due same crash window. Heartbeat static PASS. If want differentiate, say code-level target PASS but gate PARTIAL pending kill/multi process.
G6 residual DNS high -> perhaps FAIL? Gate includes "DNS preflight not pinning" recognized, so they may not require pinning to pass? Task wording: "是否明确 DNS preflight 不是 transport pinning？" It seems acknowledges no pinning acceptable if clear, just risk. Could mark PARTIAL and still high remaining bug. Round5 considered high. Formal delivery blocked by actual high H1/H2 anyway.
G7 PARTIAL.
G9 PARTIAL.

CONFIDENCE medium: static code enough for H1/H2 high confidence, but no execution and current data/replay not frozen, runtime/multi process unknown. Could say `CONFIDENCE: medium` and explain static findings high confidence, operational claims low/unknown.

Final decision no P2 formal delivery. Could allow continued local fixture validation, not real delivery. P1 unaffected.

Should include explicit evidence of fixes from Round5:
- G1 completeReviewBinding exact schema etc, assertPublishOptions.
- G2 review-aware filter, empty results.
- G3 ledger/lock/cap tests.
- G4 shared hashing and derived entry strip.
- G5 DSU.
- G6 collect allSettled/externalAborted, DNS signal/deadline.
- G7 owner token/PID etc.
- G8 stableStringify and heartbeat chain.
- G9 manifest.
This meets "若修复指出具体文件/函数/测试证据".

Remaining bug list with minimum reproduction and test. Could format table with IDs severity, evidence/repro, fix/test. Should avoid enormous table text unreadable. Perhaps sections HIGH, MEDIUM, LOW, each bullet with file, repro, fix, test.

Bug priorities:
HIGH:
H1 post-review summary substitution + hash existence perhaps split.
H2 nonterminal check results.
H3 DNS TOCTOU (known architectural, not executed).
MEDIUM:
M1 event membership omission library bypass.
M2 publication crash retry non-idempotence.
M3 budget heartbeat race.
M4 run failure manifests + cap swallowed perhaps separate.
M5 candidate hash presence (could be MEDIUM before H1? include under H1 or separate).
LOW:
L1 special IP and README.
L2 merge evidence relation wrong.
L3 DAILY cap error swallowed (could medium).
Could this be too many and seen as over-auditing? Should be precise.

Perhaps cap event omission severity HIGH? It allows partial event publish if events omitted. But caller must omit data. Keep MEDIUM.
Candidate hash presence medium.
DNS high.
Total 3 high, 5 medium, 2 low.

Should distinguish no CRITICAL newly established. Could mention no new critical.

Test plan limitations section:
1. Real network: fixture/stub global fetch and DNS lookup only test parsing/preflight. Should real four sources (arXiv, bioRxiv, GitHub releases, official RSS), redirects, 20s/8URL/3concurrency, GBK, rate limit, API drift. Controlled DNS rebinding two-stage and slow lookup cannot be replaced.
2. Real LLM: missing client and stub score can't prove endpoint model name, JSON behavior, double sampling, timeout, first success second failure, actual call count <=40, reserved/consumed provider reconciliation, cross midnight with real time.
3. Human G6: nonempty object tests only syntactic, can't prove a human reviewed concept history/counterfactual, status semantics, review record and published content meaningful. Should real reviewer.
4. Kill/recovery: no kill at raw/text/meta, owner, reservation, JSON/MD/ledger/pointer, config manifest. Should process kill and restart, fsync durability.
5. Multi-process: test source includes child spawn for budget/cap but not independently executed; doesn't cover delayed heartbeat, same run same/different payload immutable, PID stale/orphan, lock owner crash. Lead's claims not audit pass.
6. Current operational artifacts absent: data/, /tmp qx round6 validation and replay script? Actually script not included. Cannot confirm status current publication item_count2, 52/52, manifests. Fixture replay no publication due missing LLM/pending checks, cannot prove complete review->publish real path.
Could note test source `completed review check results close...` is unit integration with temp root, not real human.

Final verdict reasoning: Despite many Round5 B fixes, H1/H2 are release-gate fail-open and G3 crash consistency etc. BLOCKED. No formal delivery until H1/H2 fixed and high SSRF accepted mitigation; then conditional operational validation.

Could final decision specify minimal re-audit scope: hash canonical, G6 status, cap recovery, DNS. Not required but useful.

Should not include code. No external tests run. Explicit "本复审未执行 npm test".

Potential issue: output `AUDIT_VERDICT: BLOCKED` exactly no bold? I can plain. `CONFIDENCE: medium`. `FINAL_DECISION: 不允许...`.

Gate table details:
G1 evidence:
- src/snapshot.js completeReviewBinding, assertPublishOptions, publishSnapshot strict true
- src/reviews.js latestReviews candidateHashes
- src/hashing.js assertEntryHash
- test/review-publication strict binding exact schema etc
Mechanism: binding good, no bypass. But hash required presence and H1. Status PARTIAL.
G2:
- review aware filter fixed, events byId length check, independent filter, hasUsable result.
- test partial event, completed checks, empty results.
- fail nonterminal and omitted events. FAIL.
G3:
- MAX_PUBLISH_ITEMS=5, withPublicationLock, daily ledger existingRun/otherRunCount.
- tests daily cap across runs, concurrent processes, hard five.
- normal cap design; crash retry and cap error.
PARTIAL.
G4:
- hashing compute/assert, normalize/index/score/review/snapshot references; entryBase strips.
- test score binding but no mutation test.
- canonical field shadow bug. FAIL.
G5:
- DSU stable/events separate, stableLabels, event unknown; GitHub guard.
- tests title bridge, title only, releases.
PASS at code/gate; relation low bug not affect independence.
G6:
- collect external abort etc; fetch per-hop controller; lookup deadline; comment.
- tests batch abort, DNS.
- no transport pinning, special IPv4 low.
PARTIAL.
G7:
- budget lock token/PID heartbeat, stale, process alive, cross midnight, enqueue.
- tests budget rollover, multi process lock, stale.
- heartbeat race.
PARTIAL.
G8:
- writeImmutableJson full stableStringify, Text exact, link util; heartbeat serial.
- tests immutable JSON/MD, atomic concurrent.
- no heartbeat delayed test and crash window.
PARTIAL.
G9:
- config createRunManifest, runOnce started and final, store history; append raw/candidates/events.
- Lead replay not accepted; no failed status. Data absent.
PARTIAL.
No UNKNOWN overall. Could mention current artifact state UNKNOWN within G9.

Bug list details:
H1 also source title requirement. Perhaps phrase:
"canonical hash 只取 `text_body ?? body ?? summary`，不是发布 payload 的 hash。正常 run candidate 三者均有，审批后只改 `summary`，重算值不变，旧 review 仍有效，renderSnapshot 却优先输出新 summary。同理 text_body 存在时改 body 也不变。"
Minimal fix not necessarily include entire published payload because volatile fields excluded. Define canonical review content including summary/title/source url separately. All boundaries use same canonical projection. Do not just reorder to summary first because body/text mismatch could allow other modifications. Test each.
M1 candidate presence:
"assertEntryHash 的 supplied filter(Boolean) 使缺失/空 hash 与无预置 hash 等价；latestReviews 只强制 review.candidate_hash，candidate_hash entry_hash candidate 可缺。binding flags 不补足。"
Test no hash candidate with valid review. Fix require both at publication/score/review. This is clear.
H2 check.
H3 DNS.

M event omission:
Could combine with G2 H2 in gate but bug list separate.
M crash.
M budget heartbeat.
M manifest failed and cap swallowed:
Perhaps separate M5 "失败可追溯性":
- run-level error remains started.
- DAILY_PUBLISH_CAP swallowed. They have different fixes but can group with two subpoints? Better separate low cap.
L special.
L merge relation.
L cap error? It impacts daily cap observability but not cap enforcement. Low.

No need report recordReview collision.

Question: Could `stableStringify(existing) !== stableStringify(value)` comparison on retry be thwarted by key order? no.
No CRITICAL.

Confidence wording "high for H1/H2 static, medium overall".

One thing: `AUDIT_VERDICT` could be CONDITIONAL because H3 known accepted and H1/H2 perhaps edge. But release gates human review/hash are core, so BLOCKED appropriate.

I should not overstate H3 as "bug proven by execution". Say "架构缺口（源码可确认；未做真实 rebinding 复现）". Similarly M3 "风险，未宣称运行复现". H1/H2 static deterministic, can state "按现有控制流可复现" but not actually run. User says shortest reproducible path. Good.

Minimum fix DNS: transport pinning is complex with Node fetch. Don't write code, suggest controlled egress proxy acceptable. Maintain host/SNI. Test preflight public, transport private. Good.

Low special IP: `192.0.2` actually blocked via 192.0 b0. Mention only 198.51.100.0/24 and 203.0.113.0/24; NAT64 only well-known /96. Avoid claiming all docs missing. README overclaim. Test known answers.
Merge relation: exact `identity_key` and `canonical_url` not set; `sameStableEvidence` gets undefined. `conflictingVersion` also uses missing identity_family/identity_key, so GitHub conflicting version relation also never contradicts. Since GitHub releases are separate events, each singleton evidence no conflict anyway. Within event cross components, if GitHub same family different version titleCompatible blocks so no event. But stable same identity event relation context only. Low.

Cap error: `NoPublishedSnapshotError` code mutation and catch. In `runOnce`, after cap error swallowed, publication null counts publish 0 and manifest completed. So daily cap exceeded appears successful run completed with no snapshot. Could be MEDIUM operational because failure reason hidden. Perhaps include under G9 bug M5 rather than low. Minimal fix catch only code NO_PUBLISHED_SNAPSHOT; for cap record manifest status completed with publication_skip_reason DAILY_PUBLISH_CAP or throw failed. Test full ledger via runOnce.
Run failure no failed status medium.

Total output perhaps 7000 Chinese chars. Task demands thorough. Fine.

I'll consider if all source tests 52 means no test for G1 candidate mutation. I should explicitly not use Lead test as pass.

One nuance: `candidateHash` function in reviews.js calls assertEntryHash which checks candidate_hash if supplied. If candidate lacks hashes, no error. If candidate has only entry_hash computed from value and summary changed with text_body present, matches. Good.

One nuance: run-derived candidate review via CLI `candidate_hash: candidate.entry_hash || candidate.candidate_hash` uses entry hash first. Good. If summary changed before review? Then blind input changed but entry hash unchanged; scoring score is based on new summary, but old hash remains same. Score candidate calls assert hash matches (unchanged). So even **before review**, changing summary can change score without changing entry hash. This breaks score reproducibility. H1 broader.
A candidate's `summary` is generated deterministic from text; if accidental mutation after normalize, no detection. Good.

Check result statuses: Could status `'resolved'` accepted with result nonempty. Good. Require terminal set.
`resolvedChecks` default status completed if missing, reinforcing. Good.

Event omission fix: Reconstructing events from candidates might call mergeSignals and event IDs may change? Better use candidate.event_id persisted evidence. Minimal reject/skip orphan candidates; require events list complete for run. Test.

Daily crash idempotency: G3 normal same run retry after completed ledger allowed existing count. `allowed=existingRun ? min(items.length, existingRun.item_count||0)`. If same run retry after first published 3 but caller now has 5 reviewed items, allowed3; snapshot expected first 3 based ranking. If new high score changes top3, JSON mismatch. Good fail.
Cross process cap test source may actually hang due lock stale? No, likely pass. Not run.

Publication heartbeat old write new owner fixed. G8 can note code meets requested mechanism.
Budget heartbeat `publishLockOwner` updates owner.heartbeat_at and atomic file plus fs.utimes lock. Overlapping H1/H2 can update directory mtime too. Race.

Provenance run manifest: `createRunManifest` run id generated with timestamp+random. Good.
`writeRunManifest` uses overwrite atomic, so started overwritten by completed, history retained. Good.
No `status:'failed'`. Good.

Final section limitations not fixture:
- Current Lead test raw outputs not frozen. Test source is evidence of intended coverage only.
- I can say "本复审没有执行任何测试，52/52 只记录为 Lead 声明".
- No data current. Good.

Potential output order required: verdict, confidence, final decision, gates, bugs, limitations. Add short summary perhaps.
Use Chinese.

I'll draft in detail.

Verdict:
AUDIT_VERDICT: BLOCKED
CONFIDENCE: medium
FINAL_DECISION: 不允许 P2 正式交付。可继续离线修复/受控验收；不能表述为独立审计通过。
Reason: Round5 B1/B2... many fixed, but H1/H2 etc.

Gate table could be long. Use numbered subsections for readability.
For each status and evidence paths mechanism.
G1 perhaps entry/candidate hash issue belongs G4 too. Good.
G5 PASS caveat low relation.
G6 DNS high residual.

Bug list:
HIGH H1/H2/H3.
MEDIUM M1-M5? Candidate hash presence perhaps H1b. Put M1 required hash, M2 event omission, M3 publication crash, M4 budget heartbeat, M5 run manifest.
LOW L1 cap error? cap observability perhaps M6. L1 IP, L2 merge relation, L3 cap.
Should include minimal test each. Could compact.

Do I need report H3 minimum fix as mandatory formal delivery? Since source comment acknowledges residual and README known limit, perhaps formal delivery could conditionally accept controlled egress. Final decision no anyway. State "必须通过 pinning/受控 egress 关闭，或由交付方明确把公网直接抓取降级为不支持并只用受控出口；不能仅靠 preflight 宣称 SSRF 完整." This avoids over-prescription.

G8 verdict perhaps PARTIAL despite code pass. Fine.

Test plan integrated bug tests. At end independent acceptance minimum sequence:
- new regression H1/H2/M1/M2
- real network/LLM/human etc.
Not necessary but useful.

No code output. All good.

I'll scrutinize if source `recordReview` storage id makes H2 reproduction second review in same root conflict? My repro fresh root one review, works.
Event omission repro fresh root candidate c1/c2 with event_id. latestReviews candidates include both; approve only c1. reviewed=[c1]. events=[] -> individual. runManifest valid. Works.
Candidate no hashes repro: review candidate_hash must be computeEntryHash(item). recordReview. latestReviews candidateHash item computes same. valid. publish. Works.
Check status result `status:'in_progress'`, recordReview hasPendingChecks false. published checks status in_progress. Works.
Cap crash as described.
Run failure: if adapter reject, collectWithDeadline allSettled rejected throws. runOnce no catch. started manifest. Good.

One potential extra high: **partial event fail-open when events with singleton and reviewed candidate?** Not.
**Unscored review publish**: pure list explicitly allowed. okay.
**Candidate reviewed but check status completed result nonempty in candidate itself, review empty** accepted. This could be candidate self-attested check without human review; candidate from fixture can include checks completed and result fake, review approve with no check results. Human reviewer still approves candidate but may not inspect check. The checks are just fields supplied by source/fixture. In normal run attachChecks overwrites checks with pending detected. If no detected, no issue. Library caller could. Not need.
**Reviewed_by required recordReview**. Good.
**computeEntryHash text_body raw vs summary**: review canonical hash same for summary changes. Great.

One potential conflict: User explicitly "entry/candidate/source provenance hash 全链重算，拒绝预置旧 hash" Lead claims. My finding invalidates. Good.

Round6 desired perhaps PASS? But independent audit should catch. Strong.

Confidence could be high for static but medium overall. They expect medium as previous. Use medium.

Use material ID perhaps mention reviewed sha. Not required but nice: "基于 material_sha256...". No need.

Don't state tests fail since not run. Use "静态推导" and "定向测试应..." for repro.
"最短复现" doesn't mean executed. Good.

G3 multi-process cap evidence test source is not independent execution. Note.

G6 `BATCH_DEADLINE` external allSettled order okay. Good.
G7 unhandled rejection fixed enqueue and heartbeat catch. Good.
G8 immutable JSON full payload fixed. Good.
G9 status started completed on successful run only. Good.

At end fixture limitations explicit:
- `test/p2-regression` stubs global fetch, DNS lookup, offline fixture.
- `test/review-publication` uses synthetic reviews not human.
- child process tests sources no output.
- `/tmp/qx-round6-validation.json` absent and replay script absent? Script path in Lead but not in frozen materials. Say raw evidence not frozen, so cannot verify.
- No real LLM.
- No kill.
- No real time midnight.
- No real network.
This meets item 6.

Final decision gating: H1/H2/M1 etc code fixes and tests, H3 mitigation. G3/G7/G8/G9 operational validation before full formal. Good.

Now prepare response with moderate detail.