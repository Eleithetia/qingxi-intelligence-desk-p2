Kimi needs to produce a detailed Chinese audit strictly frozen. Should analyze all code/tests and Round3 blockers. Should output all fields, verdict etc. Should identify bugs carefully. No external. Should not trust lead test. Should distinguish static code evidence vs tests evidence (test code not execution). Should probably have BLOCKED due substantive bugs. Should deeply inspect.

I have 47 files list all source/test. Should audit six items and gates. Should identify issues:
1 forceApprovedIds gone yes strict options. But snapshot.test legacy bypass? runManifest.review_binding undefined -> strict false, recordReview no run/config/hashes. approvedCandidateIds latestReviews strict=false: bindingValid computed but not used to skip when !strict. It then processes reviews regardless binding. So non-strict publish path allows unbound approvals. Is that a library-level bypass? In production run manifest review_binding true. But library publishSnapshot accepts review_binding absent/false and can publish with arbitrary unbound reviews. Round3 item "forceApprovedIds or other library-level publish bypass completely disappear" arguably still non-strict legacy path and test blesses it. Also strict=false allows unscored no explicit reason, since condition `&& strict`. This is a library-level bypass. Could be HIGH/BLOCKED. `snapshot.test.js` explicitly only reviewed candidates publish using runManifest no review_binding and reviews unbound, demonstrates. Also event gating in this legacy test? candidates lack fetch_status so not failed, no score, strict false allows unscored. Unreviewed excluded by approved. run_id mismatch irrelevant. So yes library bypass remains. Must highlight.

Even strict path potential event member gating bug:
reviewed = candidates approved etc. byId map only reviewed.
publishedEvents = events.map: members = event.members.map(member => byId.get(candidateId(member))).filter(Boolean); if none or count mismatch null.
Then items = publishedEvents.length ? publishedEvents.map ... : reviewed.map...
Critical fail-open: if some events valid and other reviewed candidates belong to unpublished events or no events, `publishedEvents.length ? ... : reviewed.map` means when at least one fully published event exists, all other reviewed candidates not in fully published events are silently dropped (not bypass, availability). If no fully published events, falls back to all `reviewed`, including members of partially reviewed events, thereby bypassing event-member gate. Example one event two members only one reviewed => publishedEvents=[], then items=reviewed.map => publishes the one approved member despite comment every member. This is severe. Also events with some reviewed candidates and no full events -> fallback publishes partial event members. Round3 gate item 5 "event member 门禁真实有效" fails. Test coverage missing partial event in strict. Existing snapshot.test non-strict full event and unreviewed separate candidate: publishedEvents length 1 -> unreviewed not approved anyway. Should regression test strict mixed.

Also if candidates not in events and at least one published event, dropped. If events=[] fallback reviewed desired. Should construct items per candidate: reviewed candidates with no event membership standalone; event candidates only via fully reviewed events; no global fallback based on publishedEvents length. Minimal fix.

Strict review binding to candidate prompt template? latestReviews candidate hash and run/config etc, but does not validate candidate's own prompt_version/prompt_template_version against manifest. Candidates passed could have arbitrary template but review bound to manifest values. In actual run candidates set. Publication snapshot binds manifest fields, items carry candidate fields potentially mismatch. Score records base has candidate id prompt versions but no candidate/entry hash inside score object? Candidate combined has entry hash. Round3 item 4 "score,candidate,review,publication bind prompt_template_version and entry/candidate hash". ScoreCandidate result itself no `candidate_hash` or `entry_hash`, only candidate_id. Candidate wrapper includes hashes and template. Publication item includes entry/candidate hash and snapshot template. Review yes. Score standalone lacking hash binding; score output merged into candidate, but no separately stored score artifact. Should decide mark partial. Also publication events perhaps not prompt template? snapshot top yes. score candidate hash not explicit. I should note.

`score_failed` index overwrite: in runOnce candidate combined `...base,...score`, then `score_skip_reason: score.score_skip_reason || (score.score_failed ? score.skip_reason : null)`, `skip_reason: score.skip_reason ?? signal.skip_reason ?? null`. scoreCandidate failure score_skip_reason null, skip_reason score_failed; candidate skip_reason score_failed, score_skip_reason score_failed (because score_failed true) actually yes candidate score_skip_reason becomes score_failed, despite unit test only scoreCandidate expects null. counts score_failed filter candidate.score_failed. No index.js besides? only one. No overwrite. Fine.

Unscored explicit: scoreCandidate missing etc unscored true reason. fetch failed unscored true reason but publication filters failed. Budget exhausted. Strict hasScore condition: `hasScore` only integer and !score_failed; does not require unscored false or score_skip_reason null. Could inconsistent candidate with score and score_skipped true still publish if approved. In actual run score successful only. Library robustness perhaps lower.

Daily publish cap 5 per snapshot not daily. `MAX_PUBLISH_ITEMS=5` and slice per publication. No date-based aggregation across multiple runs/publications same day. Round3 says 每日发布上限 5. Current code allows run1 5, run2 5 same day, current pointer latest but multiple publications generated. Brief current only 5, but daily published artifacts >5. Requirement original "每日必读 ≤5 条" perhaps current snapshot cap interpreted? Round3 specifically daily. Should flag HIGH/MEDIUM: cap is per snapshot, no UTC day ledger or check existing snapshots; cannot claim daily. Test only 6 candidates one publish. So daily limit not真正. This alone blocks.

CollectWithDeadline:
- expectedAttempts preflight: arxiv 1, biorxiv 1, github min(8 repos), official min(8 feeds) total current=1+1+2+2=6 <=8. Good.
- max_urls budget reserve for each URL attempt including redirects. Adapters reserve first via fetchReserved then fetchPublic __urlReserved. Redirect loop reserve each hop.
- collectMany worker count min(requestBudget.concurrency, urls.length) ensures per-source workers. All adapters start concurrently; network acquire cap. However reserve happens before acquire; max_urls global used. expected attempt only initial urls, redirects counted and may throw MAX_URLS_EXCEEDED fatal. max_urls actual effective yes, but semantics max URL attempts incl redirects can cause whole batch fail on redirect when cap reached. Could be intended security.
- Abort to adapters and fetch via signal. collect adapter options signal; contextFrom fetchOptions signal; fetchPublic externalSignal. Deadline timer abort first, Promise.allSettled waits. Yes.
- But deadlock/cancellation bug in createRequestBudget.acquire? It uses controller.signal in fetchPublic, not external batch signal directly. controller abort on external. Waiter onAbort rejects. Fine.
- Redirect continue within try/finally: release?.() after continue yes, external listener removed, timer cleared. current updated and safe URL, next DNS.
- fetchReserved when signal aborted: `return fetchPublic(url, {...})` which returns failure CANCELLED before budget reserve. Good. reserve catch CANCELLED returns fetchPublic yields failure.
- ArxivAdapter direct one call, no acquire worker but fetchPublic acquire.
- Promise.allSettled waits every adapter. If adapter hangs ignoring signal could wait forever, but built-ins use fetch. DNS lookup isn't abortable: `assertSafeUrlResolved` dns.lookup no signal and could hang beyond deadline. Deadline abort doesn't cancel DNS resolution. After DNS resolves, while loop doesn't immediately check external? Starts loop check before DNS; after DNS await then creates controller, onExternalAbort sees external aborted -> abort. acquire rejects, catch external returns cancelled. So eventually but DNS could hang. Also underlying custom fetch could ignore abort, real fetch honors. Node dns lookup typically can hang. Should mention perhaps MEDIUM.
- Batch deadline if adapters return failure items due CANCELLED, allSettled resolved then `deadlineFired` throw BATCH_DEADLINE fatal, correct.
- If external abort (not deadline), adapters return failure CANCELLED and no throw; collects failure signals and proceeds rather than batch cancel fatal. Task spec批次取消上抛. `collectWithDeadline` only checks deadlineFired, not externalSignal.aborted after settle. runOnce doesn't pass external currently. Library bug low.
- `sourceAttemptCount` vs actual fetch? Arxiv one, bio endpoint maybe undefined? definitions type paper no endpoint returns 0. github repos sliced 8 yes. official feeds 8. Good.
- requestBudget concurrency validation. collectMany workers `Math.min(concurrency, urls.length)` if urls.length 0 => 0 Promise.all [] fine.
- maxUrls Infinity etc.
- Key serious: adapter `fetchReserved` reserves URL before `fetchPublic`. If DNS blocked or errors, used count remains intended attempts. On fetchPublic redirect it reserves per hop. If max exhausted on redirect throws MAX_URLS_EXCEEDED, not isolated expected? Security config error maybe fatal.
- per URL timeout covers each redirect? deadline set once across chain, good.
- Batch timer starts before adapters, abort底层.
- Testing: fetch.test transport abort, budget max and waiter. No collectWithDeadline integrated test proving adapter signal propagation, max_url/concurrency across adapters, deadline cancel-then-wait. Static yes, tests partial. Round3 asked code and test evidence perhaps for item 2 no explicit integrated. Lead claims 35 but frozen visible tests count? I'll count tests: fetch 4, hardening 5, merge2, normalize1, p2-regression6? I'll count: llm config 1, DNS 1, HTML 1, adapters 1, RSS 1, fixture 1 =6. review-publication 5, scoring 6? parser, blind, missing, double, failed, rollover =6. snapshot1, store1,url4. Total 4+5+2+1+6+5+6+1+1+4=35. yes. Can say 35 test definitions present, execution unverified.
- Deadline abort tests only fetch signal external not collect. no max_urls adapter integration.

Derived entry:
entryBase strips provenance and hashes and sets raw_body parentRaw, content_hash undefined. normalizeSignal computes rawHash = input.content_hash ?? (failed ? null : sha256(rawBody)). Since rawBody parent feed raw body for every entry, derived entry `content_hash` remains parent feed raw response hash! Test explicitly asserts `item.content_hash === item.source_provenance.content_hash` and equals sha256(atom) for arxiv. Round3 requires independent entry-level hash/ref/provenance not inherit parent feed hash. They add entry_hash in runOnce with fields including text, source URLs etc. source_provenance entry_hash set by withEntryHash after applyLockedSourceConfig. But applyLockedSourceConfig resets provenance and raw_ref/text_ref and normalizes, retains `entry_hash`? At that point public adapter items entry_hash null. Later withEntryHash sets. content_hash still parent feed hash and raw_body parent. Entry-level `text_hash` computed from extracted body. entryHash independent unless adapter supplied entry_hash. raw_ref/text_ref assigned same per entry via appendRaw each with own random file. It writes rawBody parent feed separately per entry, textRef separate if textBody != rawBody. Provenance includes source_url entry, final_url etc? Should inspect applyLockedSourceConfig: it takes signal and sets `source_provenance: undefined, provenance: undefined, raw_ref:null,text_ref:null`, source_id etc, identifier version. normalizeSignal reconstructs provenance with source_url etc. Good. `withEntryHash` after append? before appendRaw, so entry_hash in record. But entryHashFor early returns if signal.entry_hash or source_provenance.entry_hash. Adapter normalizeSignal input.entry_hash default null. Fixtures can supply arbitrary entry_hash, applyLockedSourceConfig normalizes and preserves input.entry_hash. Could trust provided fixture only. Public no.
- Hash algorithm uses JSON.stringify fixed field order and includes `text: signal.text_body ?? signal.body ?? signal.summary ?? ''`. Good.
- However `candidate_hash = signal.entry_hash`. Candidate hash doesn't include config/prompt, bound separately. Good.
- provenance `content_hash` still parent feed raw hash by design perhaps raw_ref per entry is parent raw content copy. Requirement "derived entry independent entry-level hash/ref/provenance, not inherit parent feed hash". They now have entry_hash independent but content_hash is parent. Is this acceptable if raw content is parent feed and explicitly entry_hash? Wording likely Round3 bug was inheriting parent feed hash for candidate binding. Now candidate binds entry_hash, so fixed. Should state static fixed for authorization: entry_hash derived from entry fields; content_hash remains feed raw response by design and tests prove. raw/text refs independent generated per stored entry, but raw_ref points to copied full parent feed body. Provenance metadata `feed_url` set to signal.final_url but after entryBase? For parseAtomLike metadata feed_url = signal.final_url parent, source_url entry. Good. Yet `source_provenance.content_hash` parent raw response. This can be okay with clear separation, but README "每条... raw_ref..." and no parent raw id? It duplicates feed. Should note no stable parent feed artifact id? provenance sufficient? Could mark PARTIAL because no explicit `parent_feed_ref` and independent raw response not entry-specific. But Round3 wants independent entry-level hash/ref/provenance. entry-level `entry_hash` yes, `text_hash` yes, raw_ref text_ref per append. Test `all four adapters` doesn't test entry_hash because runOnce adds later. p2 regression candidate only checks identifier/version, not hashes. No test that two entries same feed have different entry_hash/candidate binding and raw refs. So code evidence yes, test evidence missing. Also possible severe hash collision: `signal_id` generated from finalUrl, publishedAt,title; for bioRxiv same source? unique doi. Good.
- `entryHashFor` honors preexisting `entry_hash` from untrusted adapter without recompute. Adapters internal only; fixtures can set. Not security public.
- applyLockedSourceConfig for fixture resets raw refs but does not clear content_hash/text_hash? Calls normalizeSignal on already normalized signal: raw_body preserved, content_hash from parent. fine.

- appendRaw digest record.content_hash parent feed, textDigest. entry provenance updated by appendRaw retains entry_hash. Good.

Score/candidate/review/publication binding:
- manifest includes both.
- score base includes prompt template, candidate_id but no entry/candidate hash. candidate base includes entry/candidate hash? base construct `{...signal, candidate_id, candidate_hash:..., entry_hash:...}` yes.
- candidate storage after scoring has these. review strict.
- publication top and item. But non-strict path bypass.
- `latestReviews` reviews sorting by reviewed_at lexicographic ISO. recordReview iso. storage_id `${candidate_id}_${run_id}` means only one review per candidate per run; a second review (e.g reject after approve) causes IMMUTABLE_EXISTS, cannot supersede within same run. Not necessarily P2.
- More serious strict reviews handling: strict malformed/out-of-run review behavior:
for each review sorted:
sameRunConfig exact run/config.
bindingValid includes prompt etc and candidate hash.
if strict && !bindingValid:
 if sameRunConfig map.delete blocked; continue.
Then if valid or !strict:
 candidatePending etc...
 blocked.delete(id); map.set(id,review).
No check run binding for strict valid? bindingValid required, yes.
Out-of-run review skipped, does not delete existing valid map. If valid approve then later out-of-run review ignore. Good.
sameRunConfig invalid review later deletes approval. If invalid review earlier then valid later map set. fine.
Review pending: only reached if binding valid or nonstrict. If candidate has pending checks, any approve deletes map. Reject/stale map set, approvedCandidateIds filters.
- `recordReview` only checks pending checks for approve; does not itself validate run_id etc candidate hash presence. publish filters strict.
- candidate prompt_template_version not checked in latestReviews as noted. Candidate hash binds content, run manifest config. Score object no hash.
- Publication event items: representative entry/candidate hash only, other members in `events` and `members`? published item includes `per_member_scores` but no per_member hashes/reviews? `member_reviews` have candidate hash. events include members full. Binding perhaps enough.
- Snapshot content_hash includes items/events but pointer doesn't store content hash or verify on read. immutability via file link only, but current pointer overwrite atomic. Could modify out-of-band not considered.
- `atomicWrite` TOCTOU: uses temp+link for overwrite false, no check then rename, robust. For immutable JSON/MD. Potential temporary alias cleanup correct though weird if linked true -> else unlink. if link EEXIST throws, linked false, !linked true unlink tmp. fine.
- overwrite true manifest/pointer: rename atomic but concurrent writers last-wins, status history read-modify-write race. run IDs unique mostly. budget file lock cross-process.
- publication two files JSON then MD. If MD fails IMMUTABLE_EXISTS due previous partially existing run id, JSON remains and pointer unchanged. Run IDs unique. Not transactional all artifacts but okay.
- appendRaw three immutable files with unique random names; partial failure leaves orphan raw/text. No overwrite. append-only yes.
- raw ID uses fetchedAt sanitized but not fully safe? safeFileId checks. random unique.
- `writeRunManifest` overwrite true and initial started then completed. Crash leaves started. good.
- `atomicWrite` overwrite false no TOCTOU, test concurrency two writes in one process. Cross-process not tested. Code robust on local fs with hard links; some FS may not support link, then fatal.
- readCurrentSnapshot pointer current_file absolute path stored. If moved project, pointer stale path. Not security.
- No path escape via pointer? current_file could arbitrary if data tampered.

Security SSRF:
Should thoroughly analyze url parser for bypasses. `ipv4Number` handles hex full, decimal full, dotted decimal only. WHATWG URL normalizes many forms before url.hostname. e.g `http://0177.0.0.1` new URL normalizes to 127.0.0.1 likely. `http://0x7f.0.0.1` normalized. `new URL` hostname for IPv6 includes brackets? In Node URL `.hostname` for IPv6 returns `[::1]` I think yes: Node url.hostname includes `[::1]`? I'll recall: new URL('http://[::1]').hostname => '[::1]' in Node? I believe `hostname` = '[::1]', `host`='[::1]'. href. They strip brackets in expandIPv6. host in assertSafeUrl lower trailing dots. `host.includes(':')` true. Good.
- BLOCKED_HOSTS includes '[::' weird not '[::1]', but isPrivateIPv6 handles loopback.
- isPrivateIPv4 coverage: a===0,10,127,100.64/10,169.254,172.16/12,192.0.* entire /16 (overblock 192.0.0.0/16 includes public? overblock safe),192.168,198.18/19, a>=224. Missing:
  - 192.0.2.0/24 TEST-NET-1, 198.51.100.0/24, 203.0.113.0/24 documentation (non-public but not internal; spec special addresses should block).
  - 192.31.196? etc not necessary.
  - 198.51.100 and 203.0.113 not blocked.
  - 192.88.99.0/24 deprecated relay anycast.
  - 192.0.0.0/24 covered by a192 b0 entire.
  - 198.18/15 covered b18/19 only yes 198.18/15 = 198.18.0.0–198.19.255.255.
  - 100.64/10.
  - 169.254.
  - 224+ multicast/reserved includes 255.
  - 192.168.
  - 172.
  - 127.
  - 0.
  - perhaps 192.175.48? no.
  - IPv6: `expandIPv6` has serious bug with dotted IPv4 tail and validity:
```
const ipv4=ipv4Number(tail);
if (!isPrivateIPv4(ipv4) && (ipv4 === null || ipv4 > 0xffffffff)) return null;
...
const dotted=tail.split('.').map(Number)
replacement ...
```
For valid public dotted okay. For invalid? null -> !isPrivate(true) && true => null. For private valid: isPrivate true -> !true false so proceed. fine. Weird single number tail can't include '.'.
- It doesn't ensure each non-dotted group validity until later.
- embeddedIPv4 groups[6]*65536+groups[7] may exceed signed but within 0xffffffff. fine.
- mapped condition groups slice(0,5) zero and group5 ffff. For ::ffff:7f00:1, groups 0-4 zero, group5 ffff, tail 0x7f000001. private true. For ::ffff:127.0.0.1 parser expands to same.
- compatible: groups 0-5 zero. This also catches `::` unspecified tail 0 -> isPrivateIPv4(0) true. `::1` tail 1 -> isPrivateIPv4(1) true because a=0, so returns true. fine. `::ffff`? compatible? group5? no.
- 6to4 checks if private embedded; but all 6to4? A 6to4 address with public IPv4 can route to relay and then internal? not directly. Test allows 2002:0808:0808:: (8.8.8.8).
- Teredo: only if embedded obfuscated IP private. Teredo addresses can be used to reach internal? network stack likely no teredo. Special.
- NAT64 64:ff9b::/96 blocked all via prefix condition groups0==0x64 group1==ff9b (actually covers /32, overblock). Test `64:ff9b::7f00:1`. Does not block `64:ff9b:1::/48` local-use NAT64 (RFC8215) perhaps special.
- IPv6 link local: mask `(groups[0]&0xffc0)===0xfe80` covers fe80–febf (link-local fe80/10 plus site?); site local `(…)=0xfec0` unreachable because fec0 & ffc0 = fec0, separate yes. ULA fc00/fe00.
- multicast.
- IPv4-mapped public addresses pass `isPrivateIPv6` false and DNS skip because literal, then fetch can connect mapped public okay. IPv4-compatible with public tail passes, e.g `http://[::8.8.8.8]`; special deprecated but public destination.
- DNS rebinding: assertSafeUrlResolved does lookup and checks all addresses. But actual `fetch(current)` performs DNS independently afterward. TOCTOU: validation DNS result not pinned to transport. Rebinding can return public during lookup, private in fetch's lookup. This is not full DNS rebinding mitigation, only preflight. Round3 item specifically DNS rebinding. Test mocks lookup returns private, and public IPv6. No test transport re-resolution or pinning. Node fetch can't pass lookup. Should controlled egress proxy or custom dispatcher with DNS pinning and per-hop. Also redirects: each hop calls assertSafeUrl then DNS preflight, yes. But no response redirect DNS pin. This is HIGH security residual. README calls "防止 DNS rebinding" overclaim. It admits production egress.

- If host literal IP, assertSafeUrlResolved returns without lookup. Good.
- `assertSafeUrlResolved` checks public hostname via setting `checked.hostname = address`. Node URL setter may not update hostname for IPv6? They bracket. Good.
- Trailing dot removed only for assert checks but returned URL original. DNS lookup host uses `url.hostname` unstripped trailing dot? It strips brackets but not trailing dot. dns resolves. Check each.
- userinfo disallowed.
- Non-default ports allowed public host e.g public DNS rebinding to router? private blocked.
- Redirect header `location` credentials etc checked.
- Redirect response body canceled.
- Cookies: no cookie headers, standard fetch doesn't persist cookie across calls. Node fetch may accept set-cookie but not store. safeHeaders excludes set-cookie. Good.
- LLM endpoint SSRF: llmConfig only assertSafeUrl no DNS until score, create client calls assertSafeUrlResolved then fetch with redirect manual. But DNS TOCTOU same. response redirect manual and !response.ok -> transport fail. Fine.
- Request decompression bomb: Node fetch automatically decompresses, readLimitedBody caps decompressed bytes? Response body yields decoded/decompressed bytes, yes max bytes applies decoded body. Compressed downloading network could exceed? undici decompress streaming. total time and bytes cap. No content-length early but fine.
- `readLimitedBody`: on abort, response body iterator likely rejects with TimeoutError, catch in fetch maps. cancelBody returns promise ignored.
- `maxBytes` validation absent: negative -> remaining <=0 returns truncated empty -> EXTRACT_EMPTY; config constants safe.
- Response headers stored limited.
- title extraction on raw atom uses `<title>` perhaps parent feed title, derived overrides.
- cleanHtml strips tags and decodes only named limited entities; numeric characters other than &#39 not decoded. Not key.
- GBK test code present. Execution not independently verified.
- `TextDecoder('gb18030')` Node supports full ICU? Node >=22 yes.
- original_chars raw decoded length, max chars.
- raw store append only.
- `canonicalizeUrl` assertSafeUrl may DNS no. Good.
- Canonicalization params sort only key not value, stable input order for same key values. Idempotence okay.
- `sourceAttemptCount` current enabled config official-rss lacks enabled true but included. total 6. source rating etc.

Budget:
- dateKey UTC.跨 midnight implementation readBudget:
when state.date != today, open reserved carried. state reserved=0 consumed=0 available limit. reservations includes open with previous date. events only rollover, losing previous events and settled reservation history. budget.json daily current only, okay.
- reserve under lock uses readBudget, if day rolls state then state reserved=0 and reserves new day. old open retained. settle old uses readBudget: if state current today, reservations includes old. reservationDate != state.date, does not consumed. state.reserved remains? reserved old count cleared at rollover. Good. If settle on same original day before rollover consumed increments count but reserved never decremented by design, available based reserved total daily. Good. If failure no refund. Limit.
- But stale lock handling: LOCK_STALE_MS=5000, LOCK_WAIT=10000. Lock dir mtime. Active operation could exceed 5s? operation read + atomic write fsync typically <5s but can block on FS >5s. Another process sees stale after 5 sec, `rm -r lock` while first holds, then acquires; first finally rm lock might delete second's lock. This can result simultaneous writes/lost updates. No owner token, no heartbeat, stale lock removal based purely age. LOCK_WAIT 10s but after 5s waiting process breaks. Multi-process long fsync can break mutual exclusion. Crash recovery exists but unsafe. Should flag HIGH/MEDIUM. Round3 specifically stale lock. Test none for lock stale, only cross midnight. Should test multi-process & stale lock. Could minimal fix unique owner file/token and stale policy > max op with heartbeat, only delete if confirmed stale; finally conditional remove owned lock, or proper lockfile O_EXC with owner and robust lease. Also budget `withBudgetFileLock` uses `fs.mkdir(lock)` then try operation finally rm. If operation crosses midnight etc.
- Race stale stat/remove: stat says stale then before rm original process releases and new process acquires; remover recursively deletes new lock. TOCTOU. Even without slow op. This is classic. Should highlight. Could lead >40 calls cross process. Current local queue per root and lock is best effort.
- Cross-midnight quota bypass via process date? state available reset at first operation. Old reserved doesn't count new day, intended. A scoring call reserved just before midnight uses 2 old quota and network calls after midnight, not counted new day. Requirement daily scoring max 40 by reservation date, acceptable.
- Serious cross-midnight settle: if old reservation settles after subsequent rollovers? openReservations preserved only if status reserved. First settle after day sets status settled and consumed not increment. Good.
- Events loses old reserve event at rollover, only open reservations. Audit ledger not append-only but not required.
- readBudget status (CLI) on new day returns state reset in memory but doesn't persist. fine.
- `budgetStatus` read without lock can read atomic old/new valid.
- reservation before transport yes. scorer missing doesn't reserve. misconfigured no reserve.
- double sampling sequential. If first succeeds second fails, score_failed true no score. base no raw_score. Good.
- If settleBudget fails after successful calls, catch catches settle error and then tries settle again in catch. If unknown? Could throw and run fatal. Appropriate budget corruption fatal.
- If transport fails and settle fails, throws not return. Budget corruption fatal.
- budget exhausted returns skip no score_failed.

- `createLlmClient.score` parseScoreResponse errors don't get code, scoreCandidate sets llm_state base available for parse errors (not misconfigured) and score_failed true. Good.
- prompt only blind input but system prompt includes rubric. Rubric contains terms "来源名" etc but no candidate source. `buildBlindPrompt` test candidate source 'secret.example' and ensures prompt doesn't include "secret". good.
- `scoreCandidate` client.score called `(base.blind_input,prompt)` and createLlmClient sends system prompt plus user input. Fine.
- Real LLM not tested. No actual score integration, budget <=40 real unverified.
- default model deepseek-flash perhaps not real available; no assumptions.

Gates:
G1 config locking: load config all files, hash object stable, manifest config snapshots. Source config apply. started manifest before collection. candidate config, run id. Events lack `prompt_template_version` and config_version? events map only run_id config_hash prompt_version. Publication top. Same run no mixed config. In runOnce config object fixed. Good. Tests round2 history not independent. Current tests p2 temp config but no test mutating config mid-run. Static PASS/PARTIAL? Gate table verdict perhaps PASS (static) or PARTIAL because tests not run. I can use PASS_STATIC? Output expects verdict unspecified can use PASS/PARTIAL. Should carefully reflect no execution. Overall verdict BLOCKED due high bugs.
G2 failure isolation: fetch single expected failures returns signal, adapters per feed. collect allSettled rejects any adapter error fatal. Security errors thrown fatal. Good. Github collectMany issue: a failed fetch returns [signal], collectOne returns [signal], then `.flat()` results. Good. Arxiv if parse error? XML minimal. Parse errors expected? parseGithub catches all including normalizeSignal canonical? normalize rarely throw if no source url? signal final exists. Good. `fetchPublic` blocked URL fatal. Batch cancellation deadline fatal. Tests fixture. PASS/PARTIAL. Round2 real public old not current cannot count current.
G3 security: PARTIAL/BLOCKED? Due DNS pinning gap and missing special IP ranges. Could verdict FAIL/PARTIAL. Gate G3 PARTIAL with high fix required. SSRF main private/loopback robust static. Tests present but no execution.
G4 normalization/GBK: PASS/PARTIAL. Minimal XML parsers, footnotes code test. Entry content parent issue perhaps provenance not G4.
G5 source independence:
- mergeSignals bug in evidence supports computation? `sameStableEvidence` called with member identity and canonical. It checks same identity/canonical between members. For arxiv+github different identities and urls, supports false, relation context_only. independence_group stableMerge true if group merged stable id at some point. In test arxiv+github merge? canMerge for code: identity key github, not group identities. canonical URL different. family not same. date same. title similarity threshold: paper tokens vs code tokens likely >0.62? Paper tokens: on-device,memory,routing,compact,language,agents (6; 'for' removed). code adds v1 perhaps 7, common6, union7 =>0.857 so merge reason title_similarity, stableMerge remains false, independenceGroup unknown. Test name says merge retaining independent evidence group only compares evidence[0] group to event group. Event merged_by title similarity, merge_confidence low. Requirement same paper arxiv+GitHub synchronization merge deterministic. They don't actually link based on model/proper names except title. independence unknown appropriate if can't confirm. `source_count` 2.
- More serious transitive merging and stable merge flag: A/B same arxiv stable, C github title merges; stableMerge true means entire group independence ind incl C though C only title similarity. Could falsely group independence. But conservative? stableMerge group if any stable pair, applies same ind to all members. Could overstate unrelated C as same evidence. Requirement unknown if cannot confirm. Should flag MEDIUM provenance/confidence. Example A and B duplicate arxiv stable; C title similar but different identity (github) merges title, group stableMerge true, all share ind. C's relationship to event uncertain. Should unknown or split evidence independence per pair. Also `merged_by` high if any stable merge even if other members title-only. Could be misleading.
- `sameStableEvidence` supports variable actually checks whether other has same stable evidence as member, then relation supports for duplicate same item. For different sources arxiv+github context_only, good.
- conflictingVersion relation 'contradicts' for same repo different version within same event, but canMerge rejects same family different key, so only if transitive group perhaps.
- event ID based keys sorted. Title-only group keys each identity/canonical. deterministic.
- Daily etc.

- G5 tests static no real.
G6 checks on demand: detect patterns. pending gate bug fallback. Checks themselves concept only title summary. Candidate attach before scoring. `hasPendingChecks`: checks with triggered false skip; if status completed but result null -> pending because hasOwn result null. To complete human review needs result non-null and status nonpending. `--approve all` filters pending. recordReview checks review check_results only, publish also candidate pending. Good. But no CLI mechanism to write completed check reviews except library; P2人工 can record via custom Node? Not necessarily.
- snapshot event members checks: reviewed filters candidates pending, so partial events etc. Fallback partial still pending excluded but unreviewed member can be pending etc. Event gate fail.
G7 budget scoring: PARTIAL due lock, no real LLM/multiproc.
G8 manual publication: FAIL due nonstrict and event fallback and daily cap perhaps G8. G9 raw immutability: PASS/PARTIAL with code link, concurrent test present. Publication overwrite false. Manifest and pointer mutable by design. Raw repeated run append. No execution, crossprocess crash not tested.
- `publications` current pointer overwrites and old snapshots immutable. `publicationState` stale list pointer. Good.
- `appendJson` reviews storage id same candidate/run prevents multiple reviews, perhaps okay.
- G9 test store append only and hardening concurrency. Could PASS static.

Should examine current lead validation inconsistencies:
lead-validation says status publication current reviewed likely old data from fixture, but frozen excludes data. Can't verify. It also says fixture replays publish no current. It references raw=8 candidate JSON=6 across two runs etc. I should not treat facts. Mention historical Round2 real run applies old revision, cannot prove current. Lead 35/35 unverified but tests 35 definitions. Could count 35 statically. No test output included aside from lead claims. I should say no current independent run/logs/artifacts. Round4 lead-validation not raw logs. Material doesn't include test runner output, just claim. So confidence medium for static findings, low for runtime/network. Overall CONFIDENCE high or medium? Static code enough to block with certainty event gate and nonstrict. Could set high regarding BLOCKED? User wants evidence boundary. "medium：47个冻结文件...静态代码/测试源码可高置信确认...未执行...". Since verdict based on deterministic control flow, high perhaps "high（针对不通过结论的静态证据）；运行验收置信低". But one confidence field. Better medium because no execution, but code path direct. Explain "对所述代码缺陷为高，对真实运行/网络为低，总体 medium". Could choose high? They expect robust audit. Use medium.

I'll output EXECUTIVE_SUMMARY 5-10 bullets. Include 8 or 9:
1 BLOCKED, Round3 items 1,4,5 not fully closed; 2 static mostly closed, 3 static mechanism but test partial,6 partial.
2 nonstrict review binding remains library bypass and snapshot.test codifies.
3 event gate fail-open fallback.
4 cap per snapshot not daily.
5 collect abort etc static good but no integrated test/DNS abort.
6 entry_hash independent but content_hash parent feed by design, test missing.
7 score hash binding partial and score_failed not overwritten in runOnce static.
8 SSRF DNS precheck TOCTOU, special ranges, stale budget lock.
9 immutable atomic write link good code/test source but no multiproc.
10 no real LLM/current public verification; old Round2 not current.

Should be precise severity:
SECURITY_FINDINGS:
CRITICAL perhaps none. HIGH:
- SEC-1 nonstrict publish path unbound approvals / missing unscored reason. Is security/integrity high.
- SEC-2 DNS rebinding validation-fetch TOCTOU high perhaps high.
- SEC-3 event gate perhaps BUG high not security. Put high integrity.
- Budget stale lock high? Could exceed LLM budget but max 40 cost, HIGH? Medium likely.
- Special IPv4 ranges medium/low. SSRF special addresses documentation not route internal. More concerning is `isPrivateIPv4` missing 192.0.2 etc non-routable, not internal. IPv6 not all special? Should identify a real bypass for private address due parser.
I'll systematically inspect IP filters for known bypass.
IPv4:
WHATWG URL normalized decimal/octal/hex before my code. `ipv4Number` sees normalized dotted. `isPrivateIPv4` lacks 192.0.2,198.51.100,203.0.113 but these aren't private. Special requirements explicit "IPv4/IPv6 特殊地址" likely tests expected these. Also missing 192.88.99, 192.0.0? covered. Missing 198.51.100/24 etc. 233.252.0 doc covered a>=224. 240 covered. Missing 100.64? covered. Missing 192.31? no.
IPv6:
- documentation 2001:db8::/32 currently allowed (test explicitly doesNotReject for DNS 2001:db8::1). This is special non-public and should be blocked by "special addresses" but test treats as public. Good concrete evidence. Round3 probably added special forms but misses IPv6 documentation and IPv4 documentation. Use MEDIUM.
- IPv6 discard-only 100::/64 not blocked.
- IPv6 benchmarking 2001:2::/48 not blocked.
- IPv6 ORCHID 2001:10::/28 etc.
- NAT64 with private embedded? They block entire 64:ff9b/32. Good.
- 6to4 public allowed intentionally, but special perhaps okay.
- Teredo with public obfuscated allowed. Not necessarily SSRF.
- IPv4-compatible address `::127.0.0.1` blocked. Good.
- `assertSafeUrlResolved` uses test 2001:db8 as doesNotReject proving nonpublic doc allowed. This is strong.
- `.local`, `.internal`, `.localhost` blocked, but other mDNS `.local.` trailing removed yes. `localhost.localdomain`.
- `local` host without dot not blocked except DNS may resolve public? single-label intranet names e.g `http://intranet` allowed pre-DNS, if DNS resolves private then blocked. DNS search could resolve.
- DNS lookup returns address integer? dns normal.

- Zone-id IPv6 `http://[fe80::1%25eth0]` new URL perhaps rejects. okay.

Redirect tests: `checkRedirectChain` pure test and fetch fatal redirect. Real fetch path uses per hop. Good.
- `fetchPublic` calls `assertSafeUrlResolved(current)` before request, but current is URL object; assertSafeUrl clones. okay.
- If resolveDns false test only; production no option except adapter fetchOptions from manifest no resolve false. fine.
- Standard fetch may honor environment proxy? Node default no unless configured. If proxy, DNS different; egress boundary needed.
- No cookie good.

Provenance findings:
- current `sourceAttemptCount` official feed etc.
- Entry raw content: In derived parse, raw_body parent feed. This means `appendRaw` for each entry duplicates feed raw and gives unique raw_ref; `content_hash` same across entries. `entry_hash` distinct only if text/title etc differ. It includes `source_url`, title etc. If two entries identical in all hashed fields except entry_index and publisher/author? Hash omits author, summary? text includes body. If two entries have same source/final URL, title, published_at, identifier, version,text but differing author or entry_index, hash same. They are logically same content likely okay.
- `entryHashFor` uses parent signal after applyLockedSourceConfig. signal.source_provenance.content_hash not included. Good.
- raw_ref unique every fetch not deterministic. ref is immutable.
- Parent feed raw not stored separately as one parent before parsing, but each entry raw copy means raw response retained. Failed empty feed stored failed entry raw_body ''? `failure()` raw_body empty. Parse EXTRACT_EMPTY entryBase parentRaw and then overrides body '', text_body '', summary '' but raw_body parent remains? In parseAtomLike no chunks: entryBase(signal,{source_type:type, body:'',text_body:'',summary:''}) then spread into normalize with fetch failed. entryBase raw_body parentRaw. normalizeSignal rawBody parent raw, failed => rawHash null, raw_body parent, appendRaw rawBody parent but digest null, failure fingerprint. Good.
- `applyLockedSourceConfig` on fixture resets `source_provenance` losing fixture-provided `fact`? No fact outside remains. It sets rating from config, so fixture source_rating A overridden to C for arxiv. Intent locked config. publisher fixture preserved.
- source_provenance.raw_ref updated after append.
- Tests adapters assert parent content hash, not independent entry hash. Good.

Confidence findings:
- fact_confidence separate from score, default unknown. Good.
- merge independence issue.
- publication `is_s_tier` recalculated aggregateScore >=90 raw. No interest weighting anywhere. okay.
- `score` used for news importance? separate.
- Event aggregate score takes max member score. If published unscored plus scored, aggregate. per member scores recorded. good.
- Publication item `evidence_status`: memberReviews all reviewed => reviewed; all reviews strict bound. Good.
- Event fallback may produce candidate evidence_status reviewed.
- In strict event path if all reviewed but some unscored explicit, allowed pure list. Good.
- S-tier high score does not bypass approval.
- review method fields default empty allowed, methodology says发布记录必须保留 fields (they exist empty). Human核读 quality not verified.
- Score prompt blinding: buildBlindInput summary candidate.summary || body. summary normalized 4000, good.
- candidate hash binding score? Candidate content could be mutated after review before publish with same candidate id but hash mismatch: latestReviews candidateHashes from candidates current; if content changed but entry_hash field not recomputed, review still valid. Library trusts candidate.entry_hash; runOnce computes before score and no mutations except event_id/fact confidence. External caller can alter title/body but retain old entry_hash, publish with approval. Strict library doesn't recompute hash at review/publish. Is that a library-level bypass? Since hash is supplied field, not recomputed from content at publication. An attacker/bug can modify candidate content while keeping entry_hash. Requirement review binding should bind actual content. Should flag perhaps HIGH/MEDIUM. In run pipeline internal no mutation except scores/events, so actual path okay. But publishSnapshot exported library accepts arbitrary candidates. Strict review binding checks hash equality only, not recompute. Combined with nonstrict enough. Minimal fix recompute canonical candidate hash from published fields and compare to stored entry_hash/review. Score result similarly no hash. Could mention as residual hardening not main blocker.
- `candidateHash` fallback content_hash parent feed if no entry/candidate hash. Strict binding requires Boolean review candidate hash and candidateHashes has id. candidateHashes map values may be content_hash parent. If candidates lacking entry_hash but sharing content_hash feed, review candidate_hash can equal parent feed hash, strict passes. RunManifest review_binding true, candidate current from run always entry hash. But library strict doesn't require entry_hash, falls back content_hash. Round3 "derived entry independent... not inherit parent feed hash" library still fallback. `candidateHash(candidate) = entry_hash || candidate_hash || content_hash`. This means if entry hash missing, it can authorize by parent content_hash. Similarly runOnce review fallback candidate.content_hash but candidate always has entry. Test candidate uses entry. To claim thoroughly removed at library level, no. Could highlight under provenance/binding: strict library permits legacy content_hash fallback. Minimal fix in strict mode require entry_hash and recompute; remove content_hash fallback for authorization. This strengthens BLOCKED.
- approvedCandidateIds `strict` false bypass. Good.
- score candidate object base includes candidate_id and prompt, no candidate hash; but stored candidate combined binds. I can label partial not necessarily fail if score not separate.
- Publication item in event path uses `candidate_hash: candidateHash(representative)` and entry_hash perhaps representative. fallback issue.

Publish cap:
- `publishRank` unscored -1. sorted.
- If 6 reviewed candidates but some in same event, cap items not candidates. Daily必读 <=5 items, okay per snapshot. `publish_candidates=items.length` pre-cap. Truncation records.
- If `publishedEvents.length>0`, standalone reviewed items excluded as above (fail-closed availability). Include in bug as both fail-open and drop.
- Event gating bug exact test scenario:
candidates c1,c2 same event e. c1 approved, c2 not. `reviewed=[c1]`; byId c1. publishedEvents e -> members [c1], length 1 vs event.members length2 => null; publishedEvents=[]; items = reviewed.map -> c1 published. This violates all members. If score present etc. Should articulate.
- Another scenario candidates c1/c2 partial plus standalone c3 approved and no full event: fallback publishes c1 and c3. If full other event, c3 omitted.
- Fix build `candidateToEvent`, standalone list = reviewed not belonging to any event, full event items only; always concatenate; no `publishedEvents.length` conditional. Then cap.
- Test strict review_binding true, run bound reviews. Cases: partial event only => NO_PUBLISHED; partial event + standalone => only standalone; full event + standalone => both (cap); unreviewed/pending/failed members block event. Also ensure no unpublished candidate dropped.

Non-strict bypass test:
`publishSnapshot(root,{ runManifest:{...review_binding absent}, candidates,...})`, recordReview without binding. `latestReviews` strict=false doesn't require bindingValid. `snapshot.test.js` explicitly uses this. Fix require review_binding===true for all publication, or nonstrict only tests? Better remove strict flag and always strict when candidates? To allow perhaps unit pure function not. Minimal: `if (runManifest.review_binding !== true) throw` for publish, update legacy test to bound reviews. `latestReviews` can still nonstrict for status display but not authorization. Require unscored reason regardless. Test unbound run/config/prompt/hash and missing review_binding no publish.

Daily cap fix:
- Use date (published_at UTC day) and list existing publication snapshots for day, count unique daily published item IDs? If current brief only max 5 perhaps spec interpretation. Minimal fix choose enforce at orchestration: before new snapshot, gather current day's previously published unique event/candidate ids, select remaining up to 5, or reject if would exceed; record day and total. Concurrency lock to avoid simultaneous runs. Test two/three runs same UTC day total <=5 and cross midnight resets, concurrent runs. Or clarify requirement as per-current snapshot not daily and get auditor acceptance; but user wants minimal fix. State if intended "current snapshot" rename/document; current code doesn't prove daily.
- No tests cross day publication.

Budget lock:
- Should verify LOCK_STALE_MS 5000 means a process waiting starts, after 5s removes lock even if owner alive. At t0 process A lock and fs operation >5s. B starts, loops stat after 5s, removes. B operation may acquire. A finally rm B lock. C enters. Data race. Tests no stale lock. Minimal robust algorithm:
  - owner token file created inside lock dir with pid, random token, timestamp heartbeat.
  - stale break only via atomic rename of lock dir to unique quarantine? `mkdir` locks; stale removal races. Use proper lock library? no external? Could use lockfile with `wx` and owner token, heartbeat and compare token before release; stale acquisition atomic rename and verify ownership. But even token can't fully robust leases without fencing. For budget strong guarantee, use single writer transactional DB (node:sqlite) with transactions and unique day ledger. P2 spec allowed node:sqlite. Minimal code fix perhaps make stale threshold safely > max and don't remove active? Cannot guarantee. Recommend node:sqlite transaction or OS-level lock/flock not standard. Cross-process file locking with O_EXC and heartbeat plus ownership check, and test; for strict budget better serialized ledger process/sqlite.
  - No code writing requested, just conceptual.
- Test real multi-process 20+ reservations at limit with slow fs? Deterministic 50 processes each reserve until exhausted, assert reserved=40 and successful token counts sum <=40. kill -9 lock holder then recovery. Delayed atomic write > stale threshold to prove no double lock. Cross midnight test using injectable clock rather than writing 2000 date? Current test uses actual today and old date, good.
- Count "reserved" can exceed limit? state atomicWrite last writer with lock bypass could lose reservations, actual calls more than 40 while file perhaps <=40. Test track reserve successes across processes.

Immutable TOCTOU:
- link temp to final robust, test two concurrent writes. No check exists. Good.
- For raw writes unique random path, no same target normally. publication same run id concurrent calls: one JSON wins, other IMMUTABLE_EXISTS before md/pointer. good.
- Candidate and review append immutable. Run manifest overwrite atomic. No content verification after write though spec tmp write+校验+atomic commit. atomicWrite does not read back hash or check. content JSON serialization. Not major.
- Directory fsync after link/rename. On overwrite false linked temp and final both fsync file before. okay.
- `fsyncDirectory` errors EPERM ignored. portability.
- No multi-process/crash test current, only Promise.all two writes same process. Code evidence enough for TOCTOU but runtime PARTIAL.

Real test plan:
1 current frozen tree hash verify and run Node >=22 `node --check` and `npm test` capture raw logs. Not enough for pass. Use clean temp root, no old data. Note not executed by me.
2 unit/integration regression after fixes above.
3 collectWithDeadline controlled local? But SSRF blocks local. Can inject fetch/adapter? Real adapters and fake fetch? Controlled test with stub transport and fake DNS, instrument AbortSignals and active counts. Use fake adapters? adaptersForSources fixed. Could run custom local with allowlist? No code. Test plan: mock global fetch with deferred promises and fake endpoints public example, resolveDns false; call collectWithDeadline with current definitions, assert batch signal reaches init.signal, max in-flight <=3, total attempts <=8 incl redirects, deadline abort observed before allSettled resolves and no late writes. For deadline DNS stall use injected lookup? collect uses default dns not injectable; need seam. Real network tests separately.
4 Real network clean root public `node src/index.js run` no LLM key, current four routes. Verify expected attempt max 6, status, raw refs/hashes, failure isolation. Network variable. For controlled redirect/SSRF use egress test environment not production local due URL gate; can test DNS rebinding with controlled domain two A responses and actual transport, demonstrate fix with pinning. Must not external network ourselves.
5 Real LLM with test key and small budget controlled perhaps set budgetLimit? run uses 40 default. To avoid 40 costs, use scoreCandidate budgetLimit 2/4 then full run? Should validate daily max 40: use stub transport not real for exact count, real LLM limited e.g 2 candidates 4 calls verify provider usage. For real 40 cap use test endpoint? User asks true LLM. Plan real LLM two consecutive candidates etc, forced second sample failure, invalid JSON, timeout, endpoint misconfig. Check score_failed, no publish. Provider usage equals ledger consumed/reserved, no refunds. Budget exhaustion at 40 with 20 candidates in controlled billing-safe test account; max 40 calls, 21st skipped. Could be costly but required.
6 Multi-process budget: spawn N Node processes same root, barrier, reservations count 2, ensure success reservations total <=40; kill holder stale lock recovery; operations >5s; cross midnight injectable clock. Check no budget file corruption.
7 Publication strict tests described, daily cap across runs same day, cross midnight, simultaneous publish.
8 Immutable multi-process same target, crash after temp fsync before link, after JSON before MD/pointer, ensure no overwrite and pointer not dangling? Current pointer old. raw append unique.
9 G6 human: actual reviews with completed check results, pending blocked, changed hash/template invalidated, event partial blocked, failed/partial blocked.
10 DNS special IP unit table plus actual redirect each hop. Verify no cookies by header inspection, decompressed bytes/timeout.
11 LLM blinding real model A/B with source names? Acceptance task originally wants same material with/without source. Since blind builder cannot include source, compare prompts identical and optionally real calls repeated temperature 0; model nondeterminism. Define absolute score diff before. No need overly detailed.
12 Node versions >=22 (22 and current 24) and file system.

GATE_TABLE current evidence path/function, reason,min补强. I can make table in Chinese, 9 rows. Verdict values perhaps:
G1 PASS（静态）/PARTIAL? Use `PASS（静态）` but user hard constraint no evidence unknown. Code evidence is evidence. I can say `PASS（代码）/ 运行 PARTIAL` too long. Better one verdict `PARTIAL` for most because no independent run. But meaningful audit should distinguish. G1 PASS static. I can define at top "GATE verdict PASS=静态设计满足，不代表运行验收; PARTIAL=...; FAIL=..." Then table.
Potential table:
G1 PASS(静态) evidence config.js/loadConfig/createRunManifest; index runOnce write started; candidate fields. Reason. Min: current clean run manifest compare and mid-run config change test.
G2 PASS(静态)/PARTIAL test? choose PASS（静态，运行PARTIAL） perhaps format free.
G3 PARTIAL evidence url.js/fetch.js tests. Reason per hop etc but DNS TOCTOU, special ranges.
G4 PASS（静态/测试源码） evidence normalize/fetch/store tests. Min independent run complex Atom namespaces etc.
G5 PARTIAL evidence merge.js. Reason deterministic no LLM but group stable independence can be overbroad, no real crosssource current test.
G6 PARTIAL or FAIL? checks detection and pending gates present, but publication event fail open affects G8 more. G6 PARTIAL because human completed-check path not real; code gates present. Tests pending. Min full manual G6.
G7 PARTIAL evidence score/budget tests. Reason blind etc, stale lock & no real.
G8 FAIL evidence reviews/snapshot. Reasons 3.
G9 PASS（静态）/PARTIAL runtime. evidence util atomicWrite link and store; test. Min multiproc/crash.

Round3 checklist explicit perhaps include in executive or separate within PROVENANCE? User didn't request dedicated field but can add `ROUND3_RECHECK`? Output format lists required fields, can add helpful. They said必须完整输出审计要求所有字段. I can include an extra `ROUND3_RECHECK` table to directly answer six. Or embed in executive and findings. Better add `ROUND3_RECHECK` after summary for clarity, not prohibited. Make sure only one final decision. Could have 6 items with status:
1 FAIL: forceApprovedIds gone and unknown options rejected, but non-strict review binding and fallback content_hash remain.
2 PARTIAL (code pass, test/runtime partial): abort propagation, max budget, concurrency, cancel wait. Integrated test missing and DNS unabortable. Might mark code evidence CLOSED_STATIC, independent test PARTIAL.
3 PARTIAL: entry_hash and refs code present, but content_hash parent raw remains and fallback candidateHash. Should have exact distinction. Is item 3 code covered? It wants "派生 entry 独立 entry-level hash/ref/provenance而非继承父 feed hash". Yes entry_hash independent, raw_ref/text_ref generated per entry, provenance per entry. Parent content_hash is raw response hash, not entry hash. I should not falsely call this failure solely because raw content hash parent—correct design should have raw feed content hash parent. But requirement perhaps expected content_hash not parent? They specifically added entry_hash to solve. I can say "静态关闭核心问题：授权使用 entry_hash；但 content_hash仍是父响应，必须有明确命名/文档，不应再作为授权回退；独立 entry_hash 测试缺失". Status PARTIAL due fallback.
4 PARTIAL/FAIL: candidate/review/publication yes; score artifact lacks hash and nonstrict. score_failed not overwritten. Mark PARTIAL.
5 FAIL: event gate and daily cap; pending/failed etc present.
6 PARTIAL: special IP/redirect tests code; DNS pin, stale lock, multiproc not done; immutable good.
This table helps.

Bugs list with severity, file/function, failure mode,minimal fix,regression test. Should prioritize:
BUG-1 HIGH `src/snapshot.js publishSnapshot; src/reviews.js latestReviews; test/snapshot.test.js` non-strict unbound approvals.
BUG-2 HIGH `src/snapshot.js publishSnapshot publishedEvents/items` event gate fail-open and standalone drop.
BUG-3 HIGH/MEDIUM `src/snapshot.js MAX_PUBLISH_ITEMS` per snapshot not daily. I'd severity HIGH because release requirement hard cap, but not security. Use HIGH.
BUG-4 HIGH `src/security/url.js assertSafeUrlResolved + src/sources/fetch.js fetchPublic` DNS pre-resolution TOCTOU. Minimal fix pin transport to validated address with TLS hostname verification/SNI and Host preserved, revalidate every redirect; or controlled egress proxy that validates and connects. Test controlled DNS returns public then private.
BUG-5 MEDIUM `src/scoring/budget.js withBudgetFileLock` stale lock unsafe race. Could HIGH because budget hard cap can be exceeded. Set HIGH? 5 sec and hard budget; I'd HIGH integrity/cost. But too many highs okay.
BUG-6 MEDIUM `src/reviews.js candidateHash + score.js scoreCandidate` fallback content hash & score not hash-bound, publication trusts hash field. Could split:
  - MEDIUM binding fallback and no recompute.
  - LOW score record lacks hash if not separately artifact.
Should avoid overclaim. Could combine with BUG-1 or provenance. Better BUG-6 MEDIUM "严格绑定仍可回退到父 content_hash，且不重新计算 entry_hash；score 结果自身只带 candidate_id". Fix strict require/recompute, add hash to score.
BUG-7 MEDIUM `src/merge.js mergeSignals` independence group stableMerge overinclusive. Fix pair-wise provenance, unknown for title-only.
BUG-8 MEDIUM/LOW `src/security/url.js isPrivate*` special ranges missing. MEDIUM security. Test IPv4 docs & IPv6 doc.
BUG-9 LOW/MEDIUM `collectWithDeadline` no integrated tests not code bug. External abort not propagated fatal and DNS uncancellable:
  - `collectWithDeadline`: external abort doesn't set deadlineFired; adapters return CANCELLED failure items and function returns normally, violating batch cancellation fatal. This is actual code bug. Severity MEDIUM. Minimal after allSettled if externalSignal?.aborted throw code CANCELLED/BATCH_CANCELLED; adapter failures single fetch? external signal aborted yes. Test external abort while fetch pending, assert rejection and underlying transport aborted before rejection.
  - Deadline DNS can't abort: fix abortable lookup or time bounded. Could include security finding.
- `fetchPublic` max URL exceeded on redirect throws MAX_URLS_EXCEEDED which is not in failure codes and causes whole batch failure. Spec max_urls config security error perhaps okay. No need.
- `snapshot.js` cap item selection fallback bug enough.
- `latestReviews` storage review immutable no supersede perhaps low not needed.
- `budget.readBudget` stale state events etc no.
- `createRequestBudget` reserve concurrency bug? I'll examine max_urls semantics more deeply for a subtle deadlock:
collectMany workers per adapter = min(concurrency, urls.length). Suppose global concurrency 3 and three adapters. Arxiv adapter immediately fetchReserved reserve and calls fetchPublic acquire. Biorxiv similarly. Github collectMany starts 2 workers, each reserves then acquire. RSS 2 workers. Total 6 reserves current config. Acquire waiters. If batch abort, all controllers abort. For each waiting acquire, onAbort rejects, caught in fetchPublic: externalSignal aborted => failure CANCELLED. finally release? undefined. worker sets result signal failure and loops; next while sees aborted return. Arxiv etc settle. good.
- createRequestBudget.acquire grant could race abort: signal addEventListener then if active<concurrency grant; grant checks aborted. fine.

- drain while active< concurrency and waiters: waiters.shift().grant; if waiter aborted but onAbort would have removed; possible signal aborted after removal? grant checks. If grant rejects without active, loop continues. fine.
- deadline setTimeout value if negative -> immediate. config constants.
- expectedAttempts preflight `Number(maxUrls)` NaN -> expected>NaN false then createRequestBudget validation catches. good.
- if max_urls=0 expected>0 throws config before adapters. fine.
- `sourceAttemptCount` doesn't include redirect max but budget does.
- No orphan promises if fetch respects abort. good.

Testing current 35 source definitions: I can state "冻结测试源码可静态数出35个 test()，但无本轮独立执行输出；Lead 35/35 仅未验证声明." Is it safe to claim count? I counted. Could include. This demonstrates hard data without running. Should ensure 35 exact. Recalc:
test/fetch 4.
hardening 5 (immutable, releases, title, checks, normalize) =5 total9.
merge 2 total11.
normalize1 total12.
p2 regression 6 total18.
review publication: rejects bypass, strict review binding, pending, cap, unscored =5 total23.
scoring: parser, blind, missing, double, failed, budget rollover =6 total29.
snapshot1 total30.
store1 total31.
url4 total35. Yes.
No tests for `collectWithDeadline`, stale lock, event partial strict, daily multiple runs, actual entry_hash differences, DNS pin. Good.
Round4 lead fixture claim "2 runs" but text earlier says two runOnce /无审批? Doesn't matter.

Security_findings format severity:
- CRITICAL: 无冻结材料支持的 CRITICAL.
- HIGH:
  S-1 publish nonstrict bypass.
  S-2 event all-member fail open perhaps publication integrity.
  S-3 DNS rebinding TOCTOU.
- MEDIUM:
  S-4 budget stale lock hard cap risk.
  S-5 special IP incomplete.
  S-6 content hash fallback? Could be bugs.
- LOW:
  no cookie? positive not finding. Perhaps "raw response body copies" not security.
Could include "无 cookie 静态成立；未见 cookie jar" in summary not finding.
Could rate daily cap not security, bug high.

Provenance_findings details:
P1 independent entry hash fields exact.
P2 parent raw content hash explicit, test expects. raw_ref per entry etc.
P3 fallback.
P4 provenance arxiv/biorxiv/github identifiers preserved, commit only 40hex. RSS publisher. Historical spot checks not current evidence.
P5 merge independence issue.
P6 run manifest etc perhaps.

Confidence_findings:
C1 axes separate.
C2 score isn't fact confidence.
C3 independence unknown logic good in simple title-only but overbroad stable group.
C4 real scoring unverified; publication reviewed fields do not prove human actually reviewed, fixture review_mode. `reviewed_by` cli-fixture and review_mode fixture. Current status lead says reviewed but data excluded. Don't treat.
C5 No real content fact assessment.
Perhaps note evidence relation supports logic only stable same id, unknown otherwise, conservative generally.

Executive summary 8-10. I'll include verdict and no delivery.

Final_decision: "不允许 P2 进入正式交付；保持 BLOCKED。至少修复 BUG-1~BUG-5（含日上限、DNS/预算），补齐指定回归与独立运行/真实LLM/多进程证据后再复审。" User says只给一个决定是否允许. I can state one decision and conditions. No alternative pass.

Should consider whether requiring DNS fix and real LLM before formal delivery reasonable. Yes.

Potential issue: Current code might deliberately allow non-strict mode only for tests and `runManifest.review_binding` always true, so should it block formal P2? Round3 specifically "其他库级发布旁路彻底消失", so definitely. Test `publication rejects unknown approval bypass options` is cosmetic if nonstrict remains. Good key insight.

Event gate fail-open definitely block. Daily cap definitely.

One more severe publication bug: failed/partial event member gating:
mergeable excludes failed/partial, so events only okay. Candidates reviewed excludes failed/partial. In fallback if reviewed standalone no events etc fine.
But `publishedEvents` uses `event.members.length`, which may include duplicate candidate ids? byId map etc. Not relevant.
`events` might not include all candidates due failed; standalone reviewed candidates that are also in an event partially... bug.
Unscored strict explicit pure list: score_failed candidates excluded. Good.
Pending checks: hasPendingChecks(candidate) works. Review check_results could be manipulated but candidate still pending.
Approvals strict run candidate hash. Good.
No forceApprovedIds string elsewhere except test. Unknown option rejection prevents direct force option. Good.

Score_failed index:
Candidate object construction: `skip_reason: score.skip_reason ?? signal.skip_reason ?? null`.
If score failed due `score_failed`, score.skip_reason score_failed. Good.
If scorer missing, skip_reason LLM_KEY_MISSING. Good.
If fetch failed, score.skip_reason = signal.skip_reason or FETCH_NOT_OK, score_score_skip_reason? score has `score_skip_reason` absent? In fetch failure object includes `score_skipped`, but not `score_skip_reason` property? It sets `score_skip_reason`? code:
```
score = {
 llm_state..., score_failed:false, score_skipped:true, score_skip_reason:'FETCH_NOT_OK',
 skip_reason: signal.skip_reason || 'FETCH_NOT_OK', ...
}
```
yes.
Candidate `score_skip_reason: score.score_skip_reason || (score.score_failed ? score.skip_reason : null)`.
For scoreCandidate failure score_skip_reason null, candidate gets score_failed. So index candidate has both skip_reason and score_skip_reason score_failed. Unit test on scoreCandidate asserts null, but integration candidate overwrites to score_failed. No erasure. Manifest count. Good.
- If score_failed but skip_reason null impossible. Good.
- Publication hasScore requires !score_failed, reviewed filter also.
- candidate entry_hash candidate_hash.

G1 same run config locking: sources applyLockedSourceConfig uses definition from locked config. `createRunManifest` doesn't include full sources snapshot hash separately? configHash includes. Good.
- `config_version` from sources config can remain p2-v1 even config content changes but configHash changes and review strict uses configHash.
- `prompt_version=sha256(rubric)` and prompt_template_version includes rubric plus template. Good.
- `PROMPT_VERSION` misnamed but okay.
- run_id based seconds + random 4 bytes, collision extremely unlikely; immutable collision fails safe.

G2 write errors: appendRaw atomic failures throw. parse errors convert EXTRACT_EMPTY. collect adapter rejected throw entire batch. Good.
- Single adapter programmer error also throws entire batch (appropriate not expected). Fine.
- `fetchPublic` DNS resolution failed returns HTTP_ERROR not FETCH_TIMEOUT, okay.
- HTTP 403 always AUTH_REQUIRED even may be WAF public denial, but spec acceptable.
- GitHub no backoff for 429, README known limitation. Task said GitHub API limit "要退避"; P2 scope? It says four routes and rate limiting. Current adapter on 429 returns RATE_LIMITED but no retry/backoff. Could flag low/medium engineering. Not Round3 blocker. Do I need include? Could overburden. I can mention in TEST_PLAN real network rate limiting; not main.
- arxiv categories query correct.
- bioRxiv categories neuroscience ignored: config categories not used, endpoint fetches all papers in 14 days potentially huge response capped 2MB truncated -> partial excluded. Real source viability not verified. Round2 had 31 signals. Not blocker perhaps.
- Arxiv max 8 and RSS entries 8 each. initial max urls 6.
- official config Google feed urls perhaps 404 etc variable.
- normalize raw hash.

Could there be a bug in expectedAttempts because GitHub current repos 2 and official feeds2 total6; sourceAttemptCount paper definition endpoint count1 each. Good.
- Max URLs includes redirects, so a couple of feeds redirect can exceed 8 and fatal entire batch. The spec says initial ≤8 URL, likely redirects shouldn't count against max initial? Security budget counts all attempts, sensible but current sources often arxiv export no redirect, Google blog rss redirects perhaps. If current 6 initial and 3 redirects => 9 -> whole run fatal MAX_URLS_EXCEEDED, not isolated. Real network could fail. Test plan check. Could note behavior as operational risk but not required.

No execution result invented. I'll phrase "测试源码显示..." not "测试证明通过". For atomic code "测试用例存在" not passed. Lead claims 35/35 treated unverified. Historic round2 old revision only context.

CONFIDENCE: "medium。冻结材料含完整当前src/config/test，可静态确认控制流与测试缺口；不包含data/、本轮原始测试输出、进程/网络/LLM日志，我未执行代码。Round2真实运行属历史版本，Round4 lead-validation仅实现方陈述。对BUG-1/2/3的静态判断置信高，对运行/公网/真实模型低。" This is good.

Output length likely ~6000-9000 Chinese chars? Task complex. Should comprehensive but concise enough. Perhaps 5k-7k Chinese. I have huge token budget but response should not be insane. Should have all fields. Use tables.

I'll outline the response:

AUDIT_VERDICT: BLOCKED
CONFIDENCE: medium — ...

EXECUTIVE_SUMMARY:
1 current static review and evidence.
2 R3-1 direct force removed but nonstrict bypass.
3 R3-5 fail etc.
4 R3-2 code static good, test partial.
5 R3-3/4 entry and binding.
6 R3-6 security budget.
7 immutability positive.
8 tests evidence no real etc.
Perhaps 9 daily cap.

ROUND3_RECHECK table 6 rows status and evidence/conclusion.

GATE_TABLE table columns gate/verdict/evidence/reason/min补强. Should readable.

PROVENANCE_FINDINGS bullets.
CONFIDENCE_FINDINGS bullets.
SECURITY_FINDINGS subsections severities.
BUGS_AND_FIXES table or enumerated. Tables with long minimal fix/test can be unwieldy; use numbered each with fields to satisfy exact.
I can list 8 bugs:
B1 HIGH nonstrict.
B2 HIGH event fallback.
B3 HIGH daily cap.
B4 HIGH DNS.
B5 HIGH budget lock? Perhaps MEDIUM? Use HIGH because can violate hard cap but no proven exploit runtime. Security severity should account preconditions. Set MEDIUM perhaps more appropriate: active FS op >5s or race required. But Round3 blocker stale lock test absent. Hard cap not proven exceeded. `MEDIUM` and still must fix before delivery because G7 hard requirement.
B6 MEDIUM authorization hash fallback/recompute + score binding. Could split score as LOW.
B7 MEDIUM special addresses.
B8 MEDIUM merge independence.
B9 LOW external abort. Should include? It pertains Round3 item2. Could be MEDIUM. I can include in BUGS.
Potential number 9. Output lengthy but fine.
- B6 candidateHash fallback perhaps tie to B1. If list 8:
1 high nonstrict & fallback? Keep separate provenance.
2 high event.
3 high daily.
4 high DNS.
5 medium budget.
6 medium binding completeness.
7 medium special IP + merge? separate.
8 medium merge.
9 low external abort.
Security findings refer IDs.

TEST_PLAN enumerated 8 with current tests vs needed.

FINAL_DECISION one.

Should decide verdict for G2 etc:
Define:
- `PASS（静态）` means no blocker seen in code but independent runtime pending.
- `PARTIAL`
- `FAIL`.
G1 PASS static
G2 PASS static (but current real run missing) perhaps PARTIAL due no integrated collect test. G2 failure isolation test exists and old current? Test adapters. Use PASS（静态）.
G3 PARTIAL
G4 PASS（静态）
G5 PARTIAL
G6 PARTIAL (pending gate present but publication fail means gate overall? G6按需核读 code works, event bypass not pending specifically. Use PARTIAL due only tests, no human flow).
G7 PARTIAL
G8 FAIL
G9 PASS（静态，多进程PARTIAL)
No full PASS because overall.

Round3 status:
1 FAIL due library.
2 PARTIAL (code meets, external abort minor and tests missing)
3 PARTIAL
4 PARTIAL (score_failed yes, binding strict gaps)
5 FAIL
6 PARTIAL
No item fully PASS? item2 static closed but status could "代码基本关闭；证据 PARTIAL". Good.

Security severity:
CRITICAL: None.
HIGH:
- unbound review authorization when review_binding false/missing. Since production always true, exploit requires direct library or malformed manifest. Still Round3 library bypass high. Note current CLI constructs true, reducing default CLI exposure but doesn't close library requirement.
- event fail-open not security external but integrity.
- DNS rebinding TOCTOU requires attacker controlled DNS, high SSRF.
MEDIUM:
- stale lock.
- special ranges.
- merge independence? confidence.
LOW:
- DNS lookup not abortable -> deadline delay, perhaps medium availability. Add under LOW or MEDIUM.
No need force every category? User says SECURITY_FINDINGS: CRITICAL/HIGH/MEDIUM/LOW likely output categories. I can state low none additional or include.

Check bug minimal fix DNS:
Pinning IP in Node fetch with standard library not trivial. If connect to validated IP but URL host changed, TLS SNI/cert must original. Controlled egress proxy easiest. State "由受控 egress/自定义 dispatcher 在同一连接上使用已校验地址，保留原 Host/SNI/证书校验；每跳重复；若做不到则不得宣称 DNS-rebinding 已阻断，并以网络 egress 为强制交付边界." Good.
- For LLM endpoint also applies since same assert precheck then fetch. Mention both content and LLM.
- Test controlled domain successive lookups and assert private transport never attempted.

Special IP test:
Add 192.0.2.1,198.51.100.1,203.0.113.1,2001:db8::1,100::1,2001:2::1; note current test explicitly expects 2001:db8 DNS doesNotReject, must change policy. Some special ranges could be considered harmless but requirement says special. No need exhaustive list; adopt IANA special-purpose table centrally, fail closed for non-global. Use `isGlobal` library? No external network; implementation later.

Provenance raw content hash:
Could reviewers view my complaint as incorrect because content_hash is meant parent raw response. Phrase carefully:
"这本身可成立，因为 raw_body 也保留父响应；但不能把该 content_hash 当 entry 授权哈希。当前 runOnce 主路径确实改用 entry_hash，属于修复；reviews.candidateHash 的 content_hash 回退使库级严格路径仍可能倒退。"
This is nuanced and strong.

Score hash:
"scoreCandidate返回值含candidate_id和两个版本，但不含entry/candidate_hash；runOnce合并后的candidate含哈希，因此当前落盘候选间接闭环，独立score记录并未闭环." No overclaim.
Publication binds top prompt template and item hashes, but in nonstrict not reviews. Good.

Events themselves not prompt_template_version: `events` created only run_id/config_hash/prompt_version, not prompt_template_version. Requirement "score,candidate,review,publication", not event. Fine.
Candidate scores include prompt versions.
Publication snapshot includes prompt template. Good.
Review binds prompt template.
Candidate hash.
No index score failed overwrite.
- Tests `a failed sample keeps score_failed...` asserts score_skip_reason null on score result, while integration converts to score_failed. I can state static.

Budget cross midnight:
"跨午夜 token 保留代码+测试源码存在；stale lock无测试且实现有竞态". Good.
- Atomic immutable:
"overwrite:false uses link not rename, addresses TOCTOU; two Promise writes test source exists; no crossprocess/crash evidence."
- Redirect:
"each hop assertSafeUrl and DNS, max redirect; tests source."
- Max URL/concurrency:
"reserve includes redirect, acquire caps active; expectedAttempts preflight current 6 <=8."
- Abort:
"deadline timer abort then allSettled awaits; fetch external signal aborts controller. Code matches. No direct collectWithDeadline test."
- external abort failure:
At end if external aborted but no deadline, built-in adapters return failure items, allSettled resolved, returns signals. Spec says batch cancellation must throw. Include as separate low/medium. Minimal after settle check `if(externalSignal?.aborted) throw CANCELLED`, await first. Test ensures tasks awaited.
- If external abort happens after adapters settle but before check, would throw perhaps okay.
- DNS resolution ignores abort and could delay batch; test.

Daily cap nuance:
Current `current.json` only points to latest so brief at most 5. But formal "每日发布" all snapshot artifacts could exceed. State clearly if product requirement actually means current brief, need written interpretation; cannot claim daily hard cap from code. Minimal fix or spec clarification. Since user asks audit not assume, fail.
- Cap test only single snapshot 6 ->5 source. Good.

TEST_PLAN not treat fixture:
Start with "以下均未由我执行，Round4 lead 35/35不视为独立结果。"
1 frozen integrity & tests.
2 targeted regression after fixes.
3 collect controlled transport.
4 current real network clean root (four sources).
5 real LLM.
6 multiprocess budget & time.
7 DNS/redirect security controlled.
8 publication multi-run/day/immutability crash.
9 manual G6 and provenance spot.
Perhaps combine.

No need write code. I'm not.

Could overall final allow with fixes? No BLOCKED. At least 3 high release integrity issues.

I'll consider if no actual test run should automatically BLOCKED? I block on code anyway. Good.

Potential historical round2 G8 clean public no publication cannot be used current. Mention.

Perhaps note FROZEN_MATERIAL_ID in audit? Could include in confidence line "bedc..." for traceability. Useful.
- `created_at` etc. No need full sha but can mention prefix/full.
- "审阅基线 material_sha256=..." demonstrates frozen.

Executive summary 9 items:
1 baseline and verdict.
2 direct bypass removed but legacy.
3 event gate/cap.
4 collection.
5 provenance/binding.
6 SSRF.
7 budget/immutable.
8 merge independence.
9 evidence limits.

GATE table length manageable.

BUGS_AND_FIXES 8 or 9 entries each 5 fields. I can make compact table with file/failure/fix/test. Chinese table long but okay. Use enumerated bullets for readability.
Severity mapping:
- BUG-1 HIGH.
- BUG-2 HIGH.
- BUG-3 HIGH.
- BUG-4 HIGH.
- BUG-5 MEDIUM.
- BUG-6 MEDIUM.
- BUG-7 MEDIUM.
- BUG-8 MEDIUM (merge).
- BUG-9 LOW (external abort/DNS wait perhaps MEDIUM).
Perhaps BUG-9 `MEDIUM` because批次取消契约.
Total 9.

Security_findings references bug IDs to avoid duplication. Good.
- CRITICAL: 无.
- HIGH: SEC-1 library bypass (BUG1/2), SEC-2 DNS (BUG4).
- MEDIUM: budget (BUG5), hash fallback (BUG6), special IP (BUG7).
- LOW: external cancel DNS wait perhaps BUG9 (availability, no evidence of infinite hang).
Daily cap bug isn't security, put high bug.
Merge confidence not security.

PROVENANCE_FINDINGS includes merge bug and parent raw etc. CONFIDENCE_FINDINGS separate.

One nuance: `snapshot.test.js` legacy path is test, not production. Should evidence include exact lines/function names no line numbers available. Good.
- Test `only reviewed candidates publish...` recordReview without run and manifest no review_binding. This test would fail if fixed and must be rewritten. Mention minimal fix.

G8 failed/partial gate:
`reviewed` filters fetch_status failed/partial and score_failed/pending. Event bug aside these are effective. Unscored explicit only strict. Good.
- Round3 item 5 pending etc code yes but event fails. State positive.

G6 manual checks:
`recordReview` approval requires no pending in check_results; publish candidate pending check. But human can provide review with completed result while candidate.checks remains pending, so publish still blocked. There is no method to update candidate checks because candidates immutable run-scoped. How can a candidate with pending checks ever be published? Important! I'll examine: runOnce attachChecks candidate with pending. candidates stored with pending checks. To complete checks, recordReview check_results can contain completed results, but candidate itself still has pending checks. `latestReviews`:
```
candidatePending = hasPendingChecks(candidateById.get(id));
reviewPending = hasPendingChecks(review.check_results);
if approve && (candidatePending || reviewPending) { map.delete; blocked; continue;}
```
So even if review.check_results completed, candidatePending true => approval invalid.
`publishSnapshot reviewed`: `if candidate.score_failed || hasPendingChecks(candidate) return false`.
Any triggered G6 check can never be cleared via review record alone. There is no API to update candidate checks (candidate append-only). `runOnce --approve` explicitly refuses pending. This means G6-triggered candidates permanently unpublishable in that run. The design could require a new run with checks no longer triggered? Checks deterministic same content, still pending. So no path to publish G6 candidates at all. Lead says `--approve all` skips pending. This is fail-closed but manual核读 workflow cannot complete. P2 goal human review then publish; candidates without checks can publish, with checks can't. Round3 says pending checks门禁真实有效, not necessarily clearance path. But G6按需核读 requires a human核读 path. This is a functional bug, important. Should include as MEDIUM/HIGH? It means triggered checks can't be resolved, causing availability and preventing actual G6 workflow. Should mention in G6 and bugs. Minimal fix define immutable review evidence that supersedes candidate pending only when review is strictly bound and contains completed result for every triggered check (same check_id/template_version, non-null result, reviewer/time), and publication evaluates effective checks from candidate+valid review; do not simply ignore candidate pending. Or create a new derived candidate revision with new hash and completed checks, require re-review. Test pending approve rejected, strictly bound completed checklist allows, incomplete/mismatched template stays blocked, event members all need clearance.
Current `recordReview` can accept completed check_results with decision approve and candidate pending, but latestReviews rejects due candidatePending. So indeed no route. Could human mutate candidate JSON? append-only immutable, can't. Could call publishSnapshot with candidates manually altered checks to completed and same entry_hash (hash doesn't include checks) and review binding valid? Library caller could, but normal CLI no. A manual external tool could read candidate, alter checks in memory and call publishSnapshot with same run manifest, review etc. Not documented and hash doesn't include checks, possible library path. But normal P2 run no. This is significant.
Round4 lead claims pending candidates no publish expected. But no test completed G6. Add BUG-10? I can merge with G6 findings or add BUG-9 and shift external abort to 10. Too many? I should include because thorough audit.

Also review multiple per run storage_id prevents re-review:
`recordReview` storage_id run_id? candidate_id_runid. Any second review for same candidate same run overwrites false -> IMMUTABLE_EXISTS. This means cannot record reject after approve or complete checks with separate review? If only one review can be recorded, can include completed checks in first review via library, but candidate pending still invalid. No CLI exposed except runOnce approve which rejects pending. Definitely G6 unresolved.
Minimal fix review model perhaps allow review append unique review_id and deterministic latest, or one final review per candidate run intentional. For G6, one review with completed checks should work if logic fixed.
- `latestReviews` comment map blocked etc.

Publication review binding has another bug: runOnce reviews written before `manifest.status completed` and publication. candidate stored prior. Fine.
- `approve all` fixture candidates no pending can review and publication. Lead round2 had 2 items.
- Actual real usage CLI `run --approve id` occurs within same run only, no way to approve after run because next run new ID and manifest. `node src/index.js run --approve ...` requires knowing candidate ID before run? User can fixture known; public candidate IDs derived hash but not easily. There is no separate review CLI. P2人工核读 may be library/manual data. Task says human reviews records, not necessarily UI. Could still use `recordReview` and publishSnapshot externally. But current runOnce automatically publishes immediately after optional approvals; after run no publication, later recordReview doesn't auto publish unless call library with manifest/candidates/events. No CLI review command. This is workflow incomplete but out of Round3 perhaps.
- No real G6 closure. Good to note minimum test.

Could this alone make G6 FAIL rather than PARTIAL. G6按需核读 "未人工核读高分不入必读" gates work; triggered checks never clear is availability not security. Use PARTIAL.

Add BUG-9 MEDIUM G6 unresolved.
External abort BUG-10 LOW. Response long but okay. Could omit less important merge bug or external abort to keep 9. Should not list every observation as bug if put security/round table.
List 9:
1 nonstrict.
2 event.
3 daily.
4 G6 cannot clear (MEDIUM).
5 DNS.
6 budget.
7 hash binding.
8 special IP.
9 merge independence.
10 external abort perhaps include in R3 and TEST_PLAN not bug list? User output bugs should include all relevant. Could list 10 compact.

Could combine DNS special IP in one bug? Different fix. Combine collection external abort in R3 no severity? Better list 10 but concise.

Check event bug plus G6 no clearance are strong new findings likely valuable.

Another possible publication bug with `latestReviews` strict sameRunConfig invalid handling and blocked set not used:
Consider valid approval A at t1, then malformed review same run candidate at t2 => map.delete and blocked add. Then an older out-of-order valid approval at t3? Sorting timestamps ensures chronological. blocked set not returned but map only valid. If later invalid pending from other run ignored. okay.
- If after map.delete blocked, later reject review valid -> map set reject, approved filter no. Fine.
- If after blocked, later valid approve with pending candidate? deletes. okay.
No bug.

Review candidate hash fallback as noted.
- Candidate hashes map includes `undefined` id? candidateId null possible; strict candidateHashes has null etc; review requires candidate_id truthy. not.

Raw append only:
- `writeRunManifest` status history can be rewritten by arbitrary caller, not raw.
- Publication current pointer `atomicWriteJson` default overwrite true safe.
- immutable test two writes same file exactly one success in same process. Good.

Test plan should include G6 clearance test after fix.
- For true human validation, not use `--approve all`.

Lead validation current publication status perhaps inconsistent but not need accuse. Could say data excluded so cannot inspect.
- 35 tests source vs lead 35 pass claim. Good.

Confidence findings perhaps:
1 `fact_confidence`, `news_importance`, `interest_score` independent, raw_score S tier before weighting.
2 `independence_group` can be unknown; no false independence in simple title merge but group bug.
3 `source_rating` locked config and not in prompt.
4 Publication evidence_status=reviewed is a state assertion based on review record, not proof of actual human quality; `fixture` mode labeled.
5 No real model and network.

Potential severity of current G6 review candidate pending causing all reviews blocked:
Example candidate c has pending; a review with check_results completed and strict valid. latestReviews candidatePending true -> map.delete. publish reviewed first also hasPending -> skip. No normal path. Good.

Minimal fix score binding:
- Include `entry_hash` and `candidate_hash` in score base from candidate, and require equal nonzero.
- At strict publish, recompute hash using shared canonical function from immutable entry content (but scores/checks shouldn't change hash). Compare candidate hash.
- Remove `content_hash` fallback for review authorization. Parent content hash remains provenance only.
- Test two entries same parent content_hash but different entry_hash; approval for one can't authorize other; mutate body with stale entry_hash invalidates; scoreFailed persists in stored candidate.

Budget minimal test across midnight uses injection of date. Current test date 2000 vs actual; open token settle works. Good.

DNS special IP: test currently `assertSafeUrlResolved(...2001:db8::1)` doesNotReject. This is direct evidence of policy mismatch, not just missing test. Include.

Collection test source external abort only fetch not collect. Good.

Real network test current revision required after code fixes, no current public run evidence. Historical Round2 run old material cannot count.
- Test source adapters all resolveDns false, so no actual DNS.
- No actual LLM client tests: scoring uses stub client, llmConfig only. Real createLlmClient transport not tested except no.
- All adapter tests mock fetch.
- Atomic multi-process none.

Potential question expects just review not elaborate design. Fine.

I'll formulate response in Chinese with technical terms. Avoid saying "code proves tests passed". Use "测试源码存在" everywhere.

Perhaps no extra ROUND3_RECHECK? It's useful and user wants current conclusions. Include.

Detailed final structure:

```
AUDIT_VERDICT: BLOCKED

CONFIDENCE: medium
... baseline...

EXECUTIVE_SUMMARY:
1...
...
ROUND3_RECHECK:
|项|结论|...|
...
GATE_TABLE:
...
PROVENANCE_FINDINGS:
- [P1]...
...
SECURITY_FINDINGS:
CRITICAL: 无...
HIGH: ...
...
BUGS_AND_FIXES:
1. severity...
...
TEST_PLAN:
...
FINAL_DECISION: 不允许...
```

Should keep executive 5-10 exactly, use 9.

GATE table min补强 concise.
- G1 min current clean run + config change mid-run.
- G2 collect tests and current public run.
- G3 DNS etc.
- G4 independent run GBK namespaces.
- G5 fix stableMerge + known sample.
- G6 closure workflow.
- G7 stale lock + real.
- G8 B1-3 tests.
- G9 multiproc/crash.

Round3 item 1 status FAIL not because force remains, but other bypass. Item 4 PARTIAL, item6 PARTIAL.

SECURITY findings high event member? Yes publish integrity.
- Could classify event bug HIGH and nonstrict HIGH. DNS HIGH. No critical.
- Daily cap HIGH bug but not security.

BUGS_AND_FIXES content:
B1 file snapshot/reviews. failure mode exact.
B2 file snapshot. failure exact.
B3 snapshot. daily.
B4 checks/reviews/snapshot. G6 clearance.
B5 url/fetch score LLM. DNS.
B6 budget. stale lock.
B7 reviews/score/snapshot. hash.
B8 url. special.
B9 merge. independence.
B10 index.collectWithDeadline. external abort.
For B10 minimal fix check externalSignal aborted after allSettled and throw, maintain await. Regression test.
No code, just descriptions.

Severity B4 MEDIUM; B7 MEDIUM; B8 MEDIUM; B9 MEDIUM; B10 LOW.
B5 HIGH, B6 MEDIUM.
Could B7 be HIGH due authorization parent feed hash? Requires nonstandard candidate missing entry hash. MEDIUM.

Min fix B3 "按 UTC 日聚合发布数量并加跨进程锁/事务；剩余额度选择；跨午夜重置" good.
- If same item repeated across runs, dedupe? Daily "必读≤5条" likely unique items. Specify unique event/candidate IDs and define repeat policy. Test two runs.
- Cap not just current pointer.

Test plan:
A baseline verification.
B targeted regression (list).
C collection.
D SSRF.
E budget.
F real LLM.
G real network.
H immutable and G6/manual.
Perhaps 8 items.
- Real LLM daily cap budget 40 must avoid asserting without provider usage. Include forced failures and usage.
- Real network no key first, then reviewed small controlled sample. No automatic public content approval.
- For current source responses check entry hashes not parent.
- Node 22 and 24 optional.

FINAL_DECISION one decision.

I'll ensure no implementation defense. I acknowledge positives based static, not defend. Good.
No code writing. Good.
No external network. Good.
No fabricated results. Good.
No claiming all 35 pass. Good.

One question: "只给一个决定，是否允许 P2 进入正式交付" final no. Overall verdict blocked.

I'll think if formal delivery could be blocked solely static but confidence medium. Yes.

Potential issue in item2 "deadline 是否先取消再等待任务": timer abort callback while Promise.allSettled already awaiting. It aborts then settles. Yes. State exactly.
- `collectWithDeadline` starts all adapters and requestBudget enforces actual network concurrency, not task concurrency. Requirement concurrency perhaps adapter tasks? It means network concurrency. Good.
- max_urls expectedAttempts preflight plus reserve actual including redirects. Good.
- Abort bottom adapter fetch. yes.
- `fetchReserved` if aborted returns CANCELLED signal not throw, but deadlineFired then throw. good.
- External signal issue noted.

Item3 "派生 entry 是否拥有独立 entry-level hash/ref/provenance" withEntryHash called after apply locked before appendRaw. Each raw metadata has source_provenance entry_hash. Candidate raw ref. Good.
- Tests not direct but code enough.
- Parent feed hash still in content_hash as raw hash, appropriate.
- Test adapter asserts content_hash parent. Good.

Item4 score candidate review publication binding: publication snapshot's `prompt_template_version` from manifest; review binding. Candidate and score. score lacks entry hash. score_failed index no overwrite. Good.

Item5 pending etc:
- hasScore with candidate score and score_failed false. unscored explicit required strict. failed partial filter. pending. Event bug.
- daily cap per snapshot.
- `is_s_tier` aggregate raw score. okay.

Item6:
- special address test exists for mapped/6to4/Teredo/NAT64/mcast. Missing docs.
- DNS precheck only.
- redirect code tests.
- budget rollover test, stale lock none and bug.
- immutable link test.
All.

Could include `forceApprovedIds` appears only in rejection test, no source. This is static evidence direct.
- `assertPublishOptions` allowed only three options. Good.

G9 raw repeated URL gets random unique raw_id, not overwrite. Candidate files run scoped. Good.

No need mention P3.

I'll estimate response length ~8000 Chinese characters perhaps okay. Could trim bugs table with compact fields. I'll produce thorough but not enormous. Use semicolons.

One nuance in confidence: "包含完整当前 src/config/test" 47 files, but is it complete? Frozen says current config/src/test necessary. I can say "所列当前 src/config/test" not assume entire repo.
- "测试源码静态计数35个" optional. Include evidence limits.

I'll write now.