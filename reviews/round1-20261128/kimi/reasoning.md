I need produce full audit in Chinese likely. Should deeply analyze frozen only, no run. I'll output strict fields, verdict etc. Should identify issues precise file line numbers/functions. Should have 59 files, no actual tests outputs claimed except provided reviews status etc. Should evaluate gates and four adapters provenance, confidence, security, bugs etc. Should be thorough, evidence references with line numbers can derive approximate line numbers. Should avoid fabricate line numbers; can cite function names and approximate/actual lines by counting. Should be precise enough. I can calculate line numbers manually for relevant. Could cite file:function to avoid line uncertainty per request allows file/line (or function) bugs. Gate evidence path/line/function. Should have robust audit.

I'll systematically audit.

Project goal P2 offline acceptable implementation. Four public adapters arxiv, biorxiv, GitHub releases, official RSS/ATOM, community stub off. CLI run/brief/status config locks SSRF etc normalization GBK merge zero LLM checks on demand budget double sample review isolation append-only raw immutable snapshots.

Should inspect real code and material inconsistencies.

Major bugs:

1. run default source adapters fetch options mismatch: manifest.limits keys per_url_timeout_ms, max_redirects, max_bytes, max_urls/concurrency; fetchPublic expects timeoutMs, maxRedirects, maxBytes camelCase. Adapter collect passes {fetchOptions: manifest.limits}; fetchPublic receives these but uses options.maxBytes etc defaults same values 2m, 20s,3 so defaults match current but if customized not honored. No total batch timeout, no concurrency and max URL enforcement globally. Adapters each max 8 chunks etc, repos 8 and feeds 8, Github 3 releases per repo but parse slice 8. arxiv max 8; biorxiv 8; total >8. Sequential, not concurrency 3 (safe but spec fail). No batch total timeout. No GitHub backoff/rate recovery known limitation honestly.

2. fatal isolation: default run loop `for adapter ... signals.push(...await adapter.collect())` no per-source catch. fetchPublic returns failures for expected network, parse errors etc. normalizeSignal may throw e.g community about? not default disabled. adapters constructors URL invalid new URL throw (config error should fatal okay). Parse Biorxiv/Github catch returns [signal] raw API body normalized as candidate, rather than explicit parse/decode fail. parseAtomLike no entries returns feed body as single candidate. That may be okay minimally but正文 etc poor. Single URL failures produce failed SignalItems then run blindly appendRaw, scoreCandidate (could spend LLM budget on empty failure), merge, candidates and if --approve all can publish failure items. In real use reviews manual could approve. publishSnapshot only approval id check no fetch_status/gating evidence, no score quality etc. G2 "single URL isolation and fatal upprop" expected errors handled: fetch failures returns per item, config/write/security errors. Security policy errors? fetchPublic catches BLOCKED_URL and turns into failure, which is per URL expected. "安全策略错误必须上抛" could mean internal policy errors vs blocked URL. Path escape appendJson throws, write failures throw. Budget corruption readJson throws, scoreCandidate stops run. Batch cancellation not implemented. LLM transport failures handled per candidate expected. Problem `failure(input, code, error, extra)` ignores error details and fetch final_url initial, no provenance fetched response. It preserves source id etc. But source_provenance generated with identifier null version null, content_hash sha256('') and raw_ref null initially; appendRaw fills raw_ref etc and content hash. Failure raw appended with body '' and fetch status failed, candidate provenance. Fetch failure audit can trace requested URL, source id etc but no http_status for HTTP error, no final_url at redirect hop, no error message/status/hop chain, publisher null, content hash of empty shared. Source provenance fetched_at slight difference, raw metadata. In default run failed signal source_id set. But parse adapters after successful fetch: when mapping entries, spread signal includes raw_ref null etc, normalize source_provenance input? Key bug: signal returned by fetchPublic already has `source_provenance` object for feed/API URL. parseAtomLike maps each entry using `{...signal, source_url: href, final_url: href, ..., identifier...}` but retains `source_provenance` from feed-level signal unchanged. normalizeSignal sees `input.source_provenance` and uses as is, so child entry provenance source_url/final_url/fetched_at/content_hash/identifier/version remain feed/API-level values (or null) rather than item href and identifiers. Same parseBiorxiv and parseGithub: spread signal retains source_provenance and `provenance` parent. They pass identifier/version top-level but ignored because existing source_provenance. GitHub only metadata repo/tag/commit, not top-level identifier/version; source_ref remains signal.source_ref initial API URL (normalize uses input.source_ref || finalUrl), provenance remains feed fetch; no repo/tag/commit in provenance; source_rating preserved. Fixture manually has correct identifier/version, doesn't exercise real adapters. RSS similarly child `source_ref` remains original feed final URL (since fetch normalize source_ref final feed URL); publisher stays original null? `source_provenance` parent source_id official-rss etc publisher null (unless author). `author` set but provenance not recomputed. `source_url` top-level item correct but source_provenance stale. arxiv identifier version not passed into source_provenance because retained parent; `metadata` has ids but not enough. biorxiv DOI version metadata stale. GitHub source_provenance lacks commit/tag/repo. Evidence uses member.source_provenance stale and source_ref parent feed/API URL. candidates top-level source_provenance stale. This is major high/critical traceability.

Also fetch raw append model: run adapters fetch/normalize each signal. appendRaw per parsed entry with `signal.body` only (entry summary for arxiv etc), raw record content_hash remains parent feed hash from fetch; appendRaw digest = record.content_hash, text file body child. content_hash is sha256 entire raw response body pre tag stripping in fetch; for each child retains parent content_hash. Text_ref points child body, but content_hash doesn't hash stored text or raw bytes; raw JSON does not contain full original response for parsed entries, only summary. No original raw feed/API response stored anywhere unless no entries. This undermines raw original and reproducibility. raw_ref for source_provenance stale until appendRaw sets raw refs and content hash digest but source_url stale. `appendRaw` stores record metadata, text body, but raw fetched bytes not preserved, only normalized decoded/stripped body? fetchPublic returns `body` stripped tags, `content_hash` computed before stripping body. Then adapters parse from `signal.body` which is tag-stripped (!) Critical: fetchPublic on successful response returns body: `body.replace(script).replace(style).replace(/<[^>]+>/g,' ')`, stripping all XML/HTML tags. Then ArxivAdapter/RssAdapter `parseAtomLike(item...)` uses `signal.body` and splits `<entry` or `<item`; since tags stripped, no chunks. It returns `[normalizeSignal({...signal, source_type:type, summary:text})]` one signal per feed, not entries. So real arxiv/RSS parsing cannot parse XML at all. It may produce entire feed text as single candidate, `page_title` from <title> only feed title, no per-entry IDs. Biorxiv/Github JSON bodies unaffected by tag stripping except JSON strings containing `<...>` could be altered, but mostly parse works. `content_hash` sha256 raw decoded response before strip; stored text child or stripped body. Critical real default arxiv/RSS no per item. parseAtomLike title tag will always fail. Test only fetch HTML, fixture bypass. This is big G4 and real executability.

`fetchPublic` no HTML正文 extraction, strips all tags to one string without normalize? title extraction okay before strip. scripts/styles removed with regex but code blocks footnotes not preserved structurally; GBK tested header only. min 19 fields? SIGNAL_FIELDS 19 yes. Task says G4 17/19 fields. It includes 19. Failure normalization defaults fields, raw ref filled. original_chars body.length decoded chars not original bytes; okay named chars. truncated: fetch bytes cap, `fetch_status='partial'`, run still treats as score and publish. decode `fatal:false` means invalid utf-8 never DECODE_FAILED contrary expectations perhaps silent replacement. TextDecoder support gb18030 in Node full ICU likely. Compression: standard fetch automatically decompresses gzip/br etc; `readLimitedBody` limits decoded bytes (response body after decompression in undici) generally yes, max decompressed bytes. No explicit content-encoding handling or compression ratio cap, timeout only until headers. Timer cleared immediately after fetch resolves (headers), body read has no timeout, so 20s doesn't cover body or total. Redirect each hop gets separate 20s header timeout, no overall time. No body timeout -> hang. No batch total. No content-length precheck but streaming cap. `response.body.cancel` after break perhaps okay. redirect response body not consumed/cancelled before continue -> connection resource leak, perhaps minor. No cookie header, standard fetch no cookie jar, redirects manual so no forwarding auth, good. Authorization only LLM. credential URL rejected. DNS: only literal host, known limitation. `assertSafeUrl` hostname checks bugs:

- IPv4 forms: WHATWG URL normalizes many alternative IPv4 notations to dotted decimal before url.hostname. E.g `http://2130706433` normalizes to 127.0.0.1, then caught. Hex etc normalized. Their ipv4Number supports non dot but URL already. Octal? URL normalizes. Some invalid > etc. private ranges incomplete:
isPrivateIPv4 a 0,10,127,100.64/10,169.254,172.16/12,192.0.x entire /16? `(a === 192 && b === 0)` blocks 192.0.0.0/16 overly broad includes 192.0.0? Actually 192.0.0.0/24 special, 192.0.2 doc etc. It doesn't block 192.0.0? yes broad. 192.168,198.18/19, a>=224. Missing 192.0.0.0? covered. Missing 192.88.99? deprecated relay; 198.51.100/203.0.113 docs not internal perhaps okay. Missing 169.254 yes. Missing 192.31 etc no. 100.64 yes. Public DNS resolving to private unblocked, explicit known limit. Also DNS rebinding/redirect using domain no resolution check. IPv6 parser simplistic:
- URL.hostname for IPv6 includes brackets? In Node new URL('http://[::1]').hostname returns '[::1]' I think yes. host includes ':', isPrivateIPv6 removes brackets. Handles ::1, ::, fc/fd, fe8-fe b. Does not handle IPv4-mapped IPv6 in compressed or alternate forms? `::ffff:7f00:1` not starts ::ffff: then slice gives `7f00:1` to ipv4Number -> null; `isPrivateIPv4(null)` false. URL may normalize to `[::ffff:7f00:1]`, bypass. `::ffff:127.0.0.1` URL normalizes to ::ffff:7f00:1 likely. `::ffff:8.8.8.8` same. Should block all IPv4-mapped private/reserved. It does not block link-local with zone? URL rejects zones. It doesn't block IPv6 unspecified? yes. `fe80::` starts fe8. Unique local okay. Multicast `ff00::/8` not blocked; other reserved e.g 2001:db8 doc not security; `2001::` Teredo can embed? SSRF risks. IPv6 6to4 etc NAT64 `64:ff9b::127.0.0.1` could route internal in some networks, no defense. DNS bigger known. .local/.internal/localhost only literal, `localtest.me`, `127.0.0.1.nip.io` bypass DNS. Trailing dot handling bug: `const host=url.hostname.toLowerCase().replace(/^\.$/, '')` only removes if entire hostname "." not trailing dot. `localhost.` host remains `localhost.`, BLOCKED_HOSTS no, endsWith '.localhost' false (it's 'localhost.'), .local false. So `http://localhost./` bypasses literal host. `127.0.0.1.`? URL perhaps hostname "127.0.0.1" or trailing? Should not assert runtime. `example localhost.` likely URL accepts and DNS resolves local. Also `localhost.localdomain.` bypass. `0x7f.1` perhaps URL normalize. Decimal with trailing dot `127.0.0.1.` parts length 5 -> null, bypass if URL preserves. WHATWG often normalized IPv4 with trailing dot? Should phrase test needed. `.localhost.` too.

- canonicalizeUrl invokes assertSafeUrl, so merge of failed about: community etc catches and fallback.

- checkRedirectChain `urls.map(assertSafeUrl)` JS map passes (element,index,array), assertSafeUrl second arg receives index number, destructuring object parameter? Function `assertSafeUrl(input,{allowCredentials=false}={})`; called with second arg 0 for first, destructuring number works ToObject? destructure number property undefined, okay; 1 etc. no issue.
- checkRedirectChain not used in fetch (but manual re-check each hop good).
- host trailing dot bug enough security high due DNS check already known. `assertSafeUrl` error includes url with credential? It rejects creds and error message includes full URL with user:pass. This can leak credentials into error? failure discards error message, but direct CLI errors? fetch failure returns skip only, no stored error, console not. `assertSafeUrl` used canonicalizeUrl in normalize with try catch no log. check tests might throw. But blocked(error) includes full URL and could expose secret if thrown elsewhere/logged. Requirement no leak key/cookie. LLM `score_error` from transport error could include endpoint with credential? endpoint URL allowed credentials, API key not in error generally. QX endpoint could be internal, LLM transport SSRF? Not in public fetch scope; API key sent to configured endpoint as expected. status only state not key. No cookie set. `source_url` could include credentials fixture? normalize catches canonicalize but source_url retains raw creds and raw stores them, but fetch rejects credentials and failure normalizes source_url initial full credential URL; `failure` then normalize source_url String sourceUrl retains credentials; `source_provenance.source_url` same; raw/candidates persist user:pass if input credential URL. Requirement reject credential URLs and no key/cookie; storing supplied creds is leak. Also errors blocked include. In default endpoints config no credentials, but attacker feed entry could produce href credential URL? parse not fetching item urls. Could be config URL with credentials; fetchPublic returns failure and appendRaw stores them. Security medium/high.

Status LLM three states: status prints `configured` when key set, not `available`, never uses llmConfig or transport probe, invalid endpoint still `configured`. Required status LLM missing/misconfigured/available. `scoreCandidate` llmConfig returns available purely key and parseable URL, no probe, on transport failed candidate state misconfigured. status ok true always unless read errors. Provided status missing works. G7 partly. Status `ok:true` even publication current file invalid? readCurrentSnapshot returns null if missing file; okay. No run health. Provided status file node v24 but cannot claim executed myself.

Budget:
- reserve before transport two calls, no refund, reserved persists, consumed settle. available = limit - reserved not consumed separate, good counts all reservations. Failure of second call settle, result no scores.
- If settleBudget fails due write/corrupt in try after scores, catch then calls settleBudget again in catch; if persistent write fails, throws (fatal good). If first settle succeeded but response? fine.
- Reservation then build prompt and score. If unexpected synchronous error building prompt? after reserve? buildBlindPrompt before try. It can throw e.g rubricText undefined `.trim()` causing unsettled reservation and fatal. Config always text.
- reservation okay then `scorer.score` error -> settle. If process crash after reserve, counts budget forever that day conservative safe.
- day reset: readBudget if state date != current resets state but doesn't persist until reservation; status shows fresh. limit mutation: if state.limit !== limit, set limit, but if previous reservations > new limit available 0.
- concurrency process local queue only. Multiple CLI processes can race read/reserved writes and atomicWrite overwrites budget default overwrite true; 40 cap not guaranteed cross-process. P2 likely single process but candidate scoring loop sequential. Not required distributed? Could note limitation medium.
- Corrupt budget: readJson parse errors throw. Invalid structurally valid e.g reserved:"x", limit negative, reservations null can lead weird: reserved + count string concatenation compare perhaps etc; no schema validation, "corrupt fatal" not fully. `{"date": current, "limit":40, "reserved":-100}` leads excess calls; `{}` date mismatch resets safe. `reservations` missing when current date? settle error etc. `reserved:null` -> null+2=2; consumed missing -> NaN. Budget "corrupt" semantically not detected. Should add validation.
- LLM reservation only when available. Transport failure is misconfigured on item. After first candidate transport fails, subsequent candidates state available from new client each and spend budget, perhaps okay.
- 2 calls reserved count against daily max 40 (calls) good.
- `score_failed` vs content insufficient: skip_reason `'score_failed'`, score_failed bool, original `skip_reason` fetch e.g CONTENT_TRUNCATED overwritten by score result on candidate merge: candidate starts skip_reason from signal then `{...candidate,...score}` sets score.skip_reason. Missing LLM overrides fetch failure reason with LLM_KEY_MISSING. This loses fetch failure/truncation skip code at candidate. Provenance fetch_status still failed/partial. Failure item could score if available. score output content insufficient not separately tracked. G6 checks on demand: normalize verification default unverified checks[], merge evidence same. No code to trigger checks anywhere. Review doesn't update verification or fact_confidence. "checks 按需" perhaps expectation only check when needed, but no triggers at all. Could be G6 BLOCKED/PARTIAL? Should decide. Nine gates likely G6 PARTIAL because checks default empty and no expensive checks, but requirement "检查项按需触发" not implemented, no conditional logic. Could mark BLOCKED since no implementation evidence. Gate definitions only short; likely tests expected? Should be strict. G6 BLOCKED or PARTIAL if default no checks acceptable? Should see taskbook: nine gate 6 检查项按需触发. No spec beyond. There's `verification` field but no function. So BLOCKED due absence of on-demand check path and no tests. Could say default empty is not proof; no evidence supports checks when triggers needed. G5 source independence has serious flaws.

Merge:
`identityFor`: DOI regex `/10\.\d{4,9}\/[^^?#\s]+/i` includes weird ^ but works excludes ^ too. arxiv from URLs only. GitHub from any URL: captures org/repo. All releases of same repo get identity `github:org/repo`, so all releases (different tags) merge regardless dates/titles. This might group repository events incorrectly. All arxiv abs versions merge desired. Cross arxiv+GitHub can't merge via identity because different identifiers. It relies title similarity. In fixture titles similar and no date? group algorithm:
first arxiv group tokens etc. second github: identity github not in group identities (arxiv). canonical url diff. date within 45 => jaccard tokens high -> merge. group tokens union. Good.
But independenceGroup computed hash of keys all members and shared across whole event. This treats all merged items same evidence group, as required same event one evidence. `source_count` is number of distinct source_type, not independent sources. Event source_count 2 for paper/code but independence one. Publication source_refs etc only approved members.
- identity/canonical URL transitive merging: groups.find only first; if item matches later? No group consolidation. Example group A arxiv identity, group B github identity, third item with both identities? identityFor returns only one. canonical URLs. No merge groups. less.
- Group token union leads false positives chaining: tokens union and dates array, jaccard against union can overmerge unrelated titles. Worse if no valid date (`date === null`) it still title merges at threshold min(0.62,0.8)=0.62; requirement same window, but no date items can merge. If date outside 45 days, fallback `return jaccard(...) >= min(threshold,0.8)` still merges at 0.62, completely defeating window: code if date within then threshold, else unconditional title similarity. Any highly similar title merges regardless date. `windowDays=45` not 14 but spec "same window" vague.
- `merged_by`: if group.identities.size, says stable_identifier_or_canonical_url even if merge happened by title, as fixture cross arxiv+github did. merge_confidence high if identities any or urls >1; so fixture merged by title but high and same independence group. `identity_keys` has arxiv and github. No `unknown` independence state: every event assigned ind_ hash, even title-only `merge_confidence medium`. "无法确认标 unknown，不推断成独立" It doesn't infer independent, it forces same group even uncertain. But no explicit unknown state. Unmerged each singleton gets its own deterministic independence group, effectively treats unmerged items as independent even if unable to confirm? fact confidence evidence perhaps source_count. Event other singleton independence group ind_hash not "unknown", no relation to independence certainty. If two same underlying event have dissimilar titles, no merge -> separate independence groups => can be counted independent, violating unknown. No aggregation fact confidence currently so not inflated yet, but future risk.
- same source duplicate: if exact same arxiv fetched twice, identity same -> same event. Event evidence contains duplicates; no per source/identifier dedup. source_count distinct type remains 1 so not counted as 2 but evidence array length and members 2. Independence group same. If same origin republished on official/rss with same type "official", source_count distinct types undercounts independent; but all same group anyway. More important source_count not independent evidence count. `source_refs` could duplicate. Requirement same source duplicates not independent: group helps if merged, but evidence relation all context_only no supports. No confidence elevation so current fixtures not falsely high. Should clearly distinguish.

- Fact_confidence remains unknown after review; review doesn't elevate. Good evidence insufficient cannot high by code (no path to elevate at all). But publication with review is allowed despite fact unknown, verification unverified, score_failed. `evidence_status` human_reviewed at snapshot level even items? Publication events nested remain unreviewed. `--approve all` auto reviews every candidate incl failed, no notes etc. CLI accepts any candidate id no existence validation; stale reviews globally persist.
- Cross-run review vulnerability: `approvedCandidateIds(root)` reads all reviews in data/reviews and maps candidate_id, not bound to current run/content hash/event. Candidate IDs from signal_id. Fixture fixed candidate IDs; on subsequent run same signal_id and same candidate_id but changed content/source/event, previous approval authorizes publication without new review. Real normalize signal_id derived finalUrl|published_at|page_title, if body changes but title same same id. So stale review reuse. `recordReview` no run_id/content_hash. Snapshot uses current candidates + old reviews. This bypasses human review isolation, HIGH. Also event-level publication bug:
`reviewed = candidates.filter approved`.
`byId` only approved.
For each event, `members = event.members.map(byId.get).filter`.
If any member approved, publication item representative members[0] approved. It includes source_refs only approved members. It publishes full `events` array unfiltered, which includes all members incl unreviewed/rejected candidates with full summary/body. So unreviewed high-score material can be included in snapshot `events`, even if item list excludes. This violates no unreviewed publish perhaps snapshot output brief only items but data snapshot contains. Also if representative candidate approved but event has unreviewed other, nested event publishes. Worse review reject/stale: latestReviews map by candidate id decision, approved set filters. Good current candidate excluded if latest reject.
- Event representative selection: `members` from event order, filtered approved. `representative = members[0]` candidate (enriched current). `groupedRepresentative = event.members.find(...)` original event member pre-enrichment. Return `{...representative,...groupedRepresentative}` grouped overrides candidate fields with pre-enrichment member (including evidence_status unreviewed, raw skip etc), then fields event etc and review. fact_confidence merged. `source_provenance` from representative same. `review` attached.
- Publication item `fact_confidence` stays unknown, `verification` unverified. Yet `evidence_status:'reviewed'`, root human_reviewed. It may be okay human read not verify.
- Snapshot does not enforce max daily must-read ≤5, no is_s_tier gating? All approved candidates published, not just high. Spec P2 "核读通过才生成" not necessarily only S. Daily must read cap and summary length tiers missing entirely. interest weighting after scoring not implemented at all: `interest_score` remains null, no interest weighting, news importance unknown. S tier raw correct when scored.
- `--approve all` documented local only but CLI does not enforce fixture mode; can run `node src/index.js run --approve all` real network and auto approve all. This is a critical review isolation issue. Task says --approve all simulates human for fixture. Code no fixture check. Real failure items auto-approved. Could combine high.
- `publishSnapshot` exported accepts `forceApprovedIds` arbitrary bypass reviews; internal API not CLI but can bypass. P2 offline acceptance perhaps not security boundary. More important reviews global.
- Snapshot file "immutable": atomicWrite overwrite:false precheck access then rename. Race condition: check access then both write rename; on POSIX rename overwrites existing, so concurrent calls can overwrite same raw/publication file. IDs raw include random so low collision; candidate id fixed repeated run: appendJson candidates `candidate_fixture...json` with overwrite false: second run with same candidate IDs will throw IMMUTABLE_EXISTS (run cannot repeat fixture). Candidates fixed file name and append-only? Candidates not necessarily append-only but store function prevents overwrite. Fixture rerun not idempotent: second run fails at candidate write after new raw/reviews? Actually raw appended, scoring, merge, append candidate first candidate file exists -> throw. No manifest final, no review, partial data. Provided only one run. Review files random so okay; events deterministic same event id, appendJson evidence id same -> second run would also collide even if candidates unique. Candidates fixed IDs across run leads failure. Real signals stable signal_id same across fetch, candidate IDs same. So cannot ingest same item on later run without fatal write. This conflicts append-only model should include run_id or unique candidate/event id per run or content hash. G9 raw itself unique random and immutable except race. Publication run_id random likely no collision. current pointer overwritten intentionally.

- Snapshot old pointer `stale_run_ids`: when new publication, adds old current. Old JSON has publication_state 'current' persisted and never modified (good immutable) but readSnapshot computes stale dynamically. Material old none. current.json pointer current_file absolute path. If root moved, pointer fails; path platform. `readCurrentSnapshot` trusts current_file arbitrary absolute path from JSON; if config/data tampered path can read outside root, not major. `brief` uses it. Root computed module location, okay Chinese path supported by path. `reviews/local...` not used.
- Atomicity multi-file snapshot: writes JSON, then MD, then pointer. If MD fails, JSON orphan current? pointer unchanged. If pointer fails, both orphan. Accept tmp+verify+atomic commit? No validation of snapshot (schema, hashes) before pointer. `content_hash` computed but never verified. No directory fsync, tmp rename not fully crash durable. `atomicWrite` default overwrite true for budget/pointer. No tmp cleanup on failure. Cross-platform Windows rename over existing may fail for budget/pointer, POSIX okay. Node >=22. `handle.sync`, rename atomic same dir. overwrite false TOCTOU as above.
- Current snapshot consistency with run manifest: publish can be called with events/candidates from elsewhere, no config hash check. Not necessary CLI.
- `runOnce` manifest status always completed even with fetch all fail. Counts signals includes failures. Default public adapter failures returned; run proceeds and completed. Requirement default network run failure paths: expected isolated failures, manifest should count failure/degraded not fake healthy. No per-source errors surfaced in run result except candidates skip. Worse status doesn't check adapters.
- In default public run, sources arxiv config rating C but fixtures A (different not issue). arxiv default query only `all:"on-device"` ignores categories, keywords, 14 days. Biorxiv categories neuroscience ignored; endpoint date interval includes 15? start end. Official feeds two (not all listed task but sources config authority). No GitHub backoff.
- Community disabled by filter. `adaptersForSources` if manually enabled returns a failed item `about:community-disabled` not fetch, normalize canonicalize fails fallback. In run it gets raw/scored/approved possibly candidate, but disabled default. Safe stub returns CANCELLED, no B站. Fine.

Source provenance details:
`normalizeSignal` when new input creates source_provenance with source_url raw, final_url canonical, fetched_at independently isoNow if no fetched_at; top-level fetched_at similarly two isoNow calls can differ (fixture shows 1 ms difference). raw content hash same. `provenance` legacy raw_ref/text_ref stays null after appendRaw: appendRaw only updates source_provenance, not `provenance` raw_ref/text_ref. Material shows null all through candidate/event/publication. User asks which fields missing/overwritten/not passed: legacy provenance raw_ref/text_ref not propagated. `source_provenance` appendRaw fills raw refs and content hash. `fetched_at` source provenance can differ from top-level; not fatal but audit ambiguity. `source_id` not top-level except source_provenance/metadata. Candidate fixture okay.
Fetch failure: `failure()` passes extra sourceExtra with publisher options.publisher null (adapter never provides publisher), source_id etc. normalize creates source_provenance source_type etc. `content_hash` sha empty, raw_ref later filled, identifier/version null. `http_status` remains null even HTTP 401/429/500 because failure extra doesn't include status or final current URL. `final_url` initial even after redirects. No raw response body on failure, raw text empty. This is enough to trace config source+requested URL+time+raw failure record, but cannot audit actual HTTP status/redirect final. `skip_reason` candidate overwritten by scoring as above. raw JSON retains skip reason fetch code because raw stored before scoring, good. Candidate fetch failure skip_reason becomes LLM_KEY_MISSING if no key. Evidence and pub show overwritten. Fetch error details not stored. `appendRaw` for failure uses empty text, content_hash of empty; raw_ref present. So provenance exists but not robust.

Real adapters:
- arxiv config C vs source rating not fact. parse `href=tag id or link` but `tag` only matches `<link ...>inner</link>`, Atom link often `<link href="..."/>` so no link attr. id arxiv okay. author regex name first okay. biorxiv source_url doi_url, identifier etc but stale as above. Dates entry.date YYYY-MM-DD, version. DOI `source_ref` remains API endpoint. GitHub repo metadata has commit target_commitish often branch name, not actual commit SHA; no release `id`/node_id; tag and repo only metadata. source_provenance.identifier/version null due parent. fixture uses example not config repos, okay fixture.
- RSS publisher should be feed publisher/site; options.publisher never passed. parse per entry author perhaps, source_provenance parent publisher null; no mapping feed title to publisher. Fixture manual "Example Official".
- arxiv version identity source_provenance absent real. top-level metadata ids perhaps. biorxiv DOI metadata present but stale provenance; raw content etc.
- GitHub top-level `source_url` release html, `final_url` canonical same. top-level `source_ref` parent API url. `metadata` repo/tag/commit. Evidence source_ref API url; cannot direct commit.
- content hash: each parsed item inherited hash of full API response. raw text per item body but source_provenance content hash set same. Good for raw response if raw full response stored, but it's not. Could still trace multiple entries same hash to same fetch but no original full response. Raw fetch timestamp same for all entries.

Confidence:
- three axes objects separate. `fact_credibility` extra parallel object potentially redundant/confusing (provisional based on source addressability) but no code uses it to elevate. Could drift: fixture arxiv `fact_credibility.status=provisional` while fact_confidence unknown, not necessarily bad but dual model. Should flag low/medium.
- `news_importance` never computed; `interest_score` never computed/no weighting. `score` blind rubric includes five axes relevance novelty impact evidence timeliness. It mixes evidence/impact/relevance into one score but kept separate from fact confidence. `score_kind` marks. S-tier raw pre interest, correct. No `score` in fact confidence.
- buildBlindPrompt includes rubricText which itself contains words "来源名/来源权重/旧分数/门槛/tags" and candidate `secret` test asserts prompt doesn't include "secret". It includes rubric scoring thresholds S >=90 and interest weighting; spec prompt input can't contain thresholds? The taskbook: 防偏见输入构建 only published time+title+summary, no source name/source weight/old scores/threshold/tags. They include entire rubric which has threshold >=90 and axis instructions, necessary rubric. "评分输入只能包含发布时间、标题、正文摘要" config rubric says scoring input only these, but prompt also rubric text. Usually candidate material blind input separate, rubric permitted. It includes threshold but not candidate-specific old score. Test only candidate '# rubric'. Should not overflag.
- Prompt sends input twice? `scorer.score(base.blind_input,prompt)` createLlmClient messages system content prompt (which includes input) and user JSON input. Duplicate but no source leak. Determinism: temperature 0, double mean, model external not fully reproducible, manifest rubric hash. Score results not "可复现" across model changes: model and endpoint not in candidate/manifest, no prompt hash full? prompt_version rubric only; code version absent. `sample_scores` stored. model default config not logged. Could mention reproducibility limited.
- `llm_state`: base scorer.state or available; parseScoreResponse failure (invalid output) error.code undefined so returns base llm_state available and score_failed, good (transport not misconfigured). Transport marks misconfigured. llmConfig invalid endpoint misconfigured, but endpoint `ftp://...` new URL valid -> available then fetch failure misconfigured. No transport probe on status.
- Fact confidence after review no ability to set basis/verification level/evidence refs. `recordReview` accepts only notes/method etc, no fact_confidence or verification checks. So review cannot legitimately elevate; stays unknown. Requirement "review 后字段可追溯且发布门禁不被绕过" reviewed_by etc traceable but publication fields copied. Review record doesn't include content hash/run id, as above.
- evidence_refs default empty for real normalize (unless fixtures), and adapters never populate. So real candidates fact_confidence.evidence_refs empty despite source_ref available. Evidence insufficient remains unknown, good, but traceability evidence incomplete.
- evidence relation always context_only, no support/contradict evaluation; checks never on demand. Fine safe no inflation.
- Interest weighting and max 5 summary length missing; P2 scope. Should include bugs.

Gates:
G1 config version/run_id/hash: load all config texts and sources, hash stable object, run manifest locked values, publication copy. Does not snapshot actual config content, only hashes. Same run manifest writing at end; candidate records only prompt_version not config_hash/run_id, raw no run_id, events no run_id, reviews no run_id. Same run can't mix? Config loaded once per run so yes in-memory consistent. Reviews global cross-run violates publication config rules; old approvals can apply under new config. Snapshot events could contain scores with different prompt? within run one config. Run ID uses date+Math.random not crypto; collision unlikely. No schema validation sources beyond array; config_version fallback. No run id on candidates/evidence means cannot trace to run except stored timestamps/pub. G1 PARTIAL due run locking good but cross-run approvals and artifacts not run-scoped, source status config status. Could mark PASS? User especially G1. Should likely PARTIAL.
G2 single URL isolation & fatal upprop: expected fetch failures isolated, config read/write errors throw. But adapter collect whole call and parsing errors? parse JSON catches and returns raw signal, not fatal; config semantic invalid not validated. One adapter unexpected error aborts entire batch (e.g normalize on entry? missing source_url fallback present). A single URL `fetchPublic` DECODE etc returns. No per-URL isolation within Github loop? each fetch catches expected. Redirect blocked failure. No concurrency. Candidates from failures. G2 PARTIAL.
G3 SSRF/redirect/limits/no cookie: manual redirect checks, bytes, literal IPs, no cookie; DNS not checked known, timeout body missing, total batch missing, options naming, trailing dot/mapped IPv6, decompression no explicit checks. Could be PARTIAL not BLOCKED because known limitations and base controls. High security perhaps. If SSRF required offline acceptance, DNS known limit honest but cannot claim full protection. PARTIAL.
G4 19 fields/GBK/body: fields and GBK test code, but real arxiv/RSS parsing broken by tag stripping; body not preserved raw, no footnote/code test. Real network unverified. PARTIAL or BLOCKED? Since正文完整性 core and parse broken, perhaps BLOCKED. Gate specifically "正文完整性(GBK·脚注·代码块回归样本)" only test GBK basic title, no footnote/code. Real body is stripped. I'd mark BLOCKED due default arxiv/RSS impossible. Could mark PARTIAL if fields pass. Should nuanced gate table. Verdict blocked regardless.
G5 merge identity/independence/relation: zero LLM yes, deterministic. Critical false high merge and date fallback, independence group issues, no unknown. PARTIAL (not blocked because basic merging works and safe fact unknown). Could be BLOCKED because source independence requirement not fulfilled. I can choose PARTIAL with serious fixes.
G6 checks按需: only verification empty default; no triggers. BLOCKED.
G7 budget reservation/double/limit/corrupt fatal: core good; no cross-process, semantic corruption, status state; limits not daily must-read. G7 PARTIAL. Corrupt JSON throws fatal, yes. score skip double failure good. Could PASS? Since semantic corruption etc, PARTIAL.

G8 review→publication: basic approved ids only, no unreviewed items in `items`, one item event; but auto approve real, stale reviews, full unreviewed events included, no fetch gate. BLOCKED.
G9 raw append-only: unique random file, overwrite false, tests logic; no full raw bytes and atomic race, candidates repeat failure. Raw repeated same URL new file yes. Requirement original immutable not overwrite. G9 PARTIAL because raw original content not complete, but append-only path basically pass. Could mark PASS with scope? "raw append-only" only, code meets single-process. `atomicWrite(overwrite:false)` race can overwrite, and raw stored body normalized not original. G9 PARTIAL. Publication immutable similarly.

AUDIT_VERDICT BLOCKED due real default adapters and review bypass etc. Confidence high for static code findings, medium overall due no run and fixture artifacts not independently verified. Output CONFIDENCE allowed high/medium/low plus explanation. Could choose high? User asks evidence boundary. I did full frozen 59 files static, no runtime; "medium" prudent. "CONFIDENCE: high（静态...）/ overall?" They want one. Use `medium` because no execution and no real net, but static critical bugs certain. Could say `medium — ...; 对列出的静态代码缺陷确定性高，对测试/网络未验证不做结论`. Good.

Executive 5-10 bullets. Should include not assume 13/13. Material actually 6 test files with number tests: fetch 1, merge2, normalize1, scoring4, snapshot1, store1,url3 =13 tests. They hint "测试13/13" but no output. I can state material contains 13 test declarations but no npm test output, not claim passed. Provided status run artifacts are fixture self-consistent not independent evidence. Good.

Should have security findings ordered severity reproducible risks. Could classify:
HIGH:
1. Review auto approve real & stale cross-run perhaps security/audit boundary not classic security. Put confidence findings or bugs.
2. SSRF DNS resolution missing + trailing dot/IPv4-mapped IPv6 bypass. Is it CRITICAL? P2 public fetch can be config/feed controlled, default endpoints fixed. Potential internal network access if user config or redirects to malicious domain. Redirect to `http://localhost./` manual assert may bypass and fetch local. CRITICAL perhaps if exploit straightforward. Use HIGH not critical due no runtime proof and config control, but reproducible via unit URL gate. User asks CRITICAL/HIGH... I can say no confirmed CRITICAL, HIGH...
3. Credential URL persisted/error leak MEDIUM/HIGH.
4. Body read no timeout/compression MEDIUM (availability).
5. Source raw absolute paths no secret.
6. Community disabled okay.
7. `source_url` fetched entry not fetched SSRF? parse feed entry links not fetched, so only config URLs and redirects. Real adapters do not fetch each article, just feed/API. Attack via public feed redirects could DNS rebind. Default source endpoints may be compromised.
8. Status invalid LLM key not leak.
9. Response decoding decompression: Node fetch auto decompress and limit after decode likely good; don't assert vulnerability as fact. Say no explicit content-encoding/ratio test, audit can't verify bomb protection; body read no timer verified. `readLimitedBody` cap decoded response stream helps. Do not overstate.
10. Atomic race overwrite raw/pub high? local concurrency only, MEDIUM.
11. Full raw refs include absolute root path in publication not secret but portability/privacy low.
12. No cookie: fetch headers no cookie and manual redirect, standard fetch no persistent jar; pass scope. API key only authorization to LLM endpoint, status not print. No Bilibili.

BUGS_AND_FIXES each severity file:line/function failure mode minimal fix regression test. Should list perhaps 15-20. Task broad. I can group related defects but每条 includes fields. I need not drown but comprehensive. Key bugs:
B1 HIGH fetch strips XML before parse (fetch.js return normalize + adapters parseAtomLike). Fix preserve decoded raw text for parser, extract html only in html extractor; store raw decoded bytes/text and derived body separately. Regression local fake fetch Atom/RSS two entries yields two signals IDs/links/provenance, HTML footnote/code.
B2 HIGH adapter child source_provenance inherited stale. Fix recompute provenance per item/delete parent and pass all source fields, source_ref, publisher; raw original response id. Regression real adapter parser with parent fetch signal checks arxiv id/version, biorxiv DOI/date/version, github repo/tag/commit, RSS link/publisher.
Could split GitHub missing fields as separate.
B3 HIGH fetch failures score/publish and skip overwritten. Fix run filter fetch_status ok? Partial requires review/explicit, don't score failures; failure fetch reason preserved separately, publication schema validation. Regression failed + --approve all no pub, timeout no LLM budget.
B4 HIGH review cross-run + auto approve all public + unreviewed events. Could split:
- run `--approve all` only fixture, record run/content binding.
- publish filter events, require current review.
- candidate id uniqueness/reruns perhaps separate.
B5 HIGH stale approvals. Fix reviews run_id,candidate content hash,event id,config hash; publish require match; regression review run1 then run2 modified body no publish.
B6 HIGH publication includes full events unreviewed and only one member approved. Fix sanitize events to approved or separate internal evidence not pub; require event-level review; regression one approved one unreviewed, serialized snapshot no unreviewed body/id.
B7 HIGH SSRF DNS etc. Fix resolve all A/AAAA each hop/pin connection or controlled egress, trailing dot canonical, full IPv6 parser, block non-global. Regressions localhost., DNS domain ->127, [::ffff:7f00:1], redirect. Should not code.
B8 HIGH/MED timeout body and batch + option mapping. Fix map limits, AbortController entire body+redirect+total batch, enforce 8/concurrency3. Regression slow stream after headers abort <= threshold, 9 URLs cap, custom maxBytes. Could split security.
B9 MED raw content hash/store mismatch. Fix raw response stored once and child text hash separate; raw append no overwrite using wx link etc. Regression hash raw bytes equals stored, reparsed items.
B10 MED merge date fallback & overclaims. Fix no title merge outside window/unknown unless explicit stable ID, independence_status unknown, merged_by actual cause, source_count independent groups. Regression old titles no merge, title-only medium not high, duplicates no independent count.
B11 MED repeated runs fixed id collisions. Fix run-scoped candidate/evidence filenames/IDs, stable content id separate; regression same fixture twice completes, raw files 8? second with --approve? Candidates unique and event unique. If no reviews second run old approvals binding prevents pub.
B12 MED status three states. Fix llmConfig + non-key-probing? Requirement transport probe failure misconfigured. status no network? Could use last call health persisted; missing/misconfigured/available, never `configured`. Regression no key missing, bad endpoint misconfigured, fake client success available, transport failure status misconfigured.
B13 MED budget structural validation/multiprocess. Fix schema validate current ledger reserved/consumed integer etc; lock or single-writer transaction; regression malformed reserved -1 fatal, 21 candidates two calls cap 40, second sample failure reserved2 no score.

B14 MED G6 no check triggers + review cannot update verification/fact confidence. Fix explicit deterministic triggers for truncated, conflict, multiple sources etc and record check results, review update. Regression partial content triggers, clean doesn't, evidence unknown cannot high.
B15 MED no interest weighting/daily cap/summary tiers perhaps scope. Task重点 not gate directly but P2 specs. Fix post score only, cap must-read. Regression score 90 stays S even interest low, 6 approved S only 5, summary lengths.
B16 LOW source manifest config fields no run ids etc perhaps G1 fix.
B17 MED atomicWrite overwrite false race + snapshot validation. Fix use exclusive create/link and rename, validate hashes before pointer, fsync optional; regression concurrent same file no overwrite, interrupted MD pointer unchanged.
B18 LOW status/publication all failure marked completed. Fix manifest degraded counts fetch failures etc; regression all endpoints fail status completed_with_errors not ok? Avoid prescribe status exact perhaps.

Should keep output not too enormous but enough. Could include 14-16.

TEST_PLAN: local commands and fixed expected results, no claim executed. Should provide commands to run after fixes, in temp copy to avoid modifying frozen project? They ask must run local commands. I can suggest `cd /root/workspace/pw/情报台 && node --version && npm test` expected Node>=22 exit0 and 13 existing plus new tests; can't specify exact new count. They want fixed results. Say current frozen baseline first run `npm test`: record exit and test counts; expected existing 13 test declarations all pass only if no failures? As auditor test plan acceptance: `npm test` must exit0, `fail 0`; don't assert it will. `node --test` prints. Should include nine gates and four self-check gaps. Could make phases:
A frozen baseline non-destructive:
```
cd ...
node --version
npm test
node src/index.js status
```
Expected Node>=22, tests fail0 (if not record), status exact schema llm_state in missing/misconfigured/available (current code will output configured if key set/missing no key; this test exposes bug). But with current code status no key `missing`, okay.
Use temp root? CLI ROOT fixed module root, running fixture mutates project data and second run collisions. To avoid destroy material, copy project to temp workspace excluding data? Commands:
```
tmp=$(mktemp -d)
cp -a config src test package.json README.md "$tmp"/
mkdir -p "$tmp/data" ...
cd "$tmp"
node src/index.js run --fixture test/fixtures/signals.json
...
```
ROOT module path temp so works. No package deps, no npm install needed. First without approve expected `publication.status NO_PUBLISHED_SNAPSHOT`, `brief NO_PUBLISHED_SNAPSHOT`, 3 candidates,2 events, raw 6 files, score missing if env keys unset, budget reserved 0. Second separate fresh temp with `--approve all` expected publication items 2, reviewed_by cli, events 2. Provided material shows this. Repeating same fixture in same temp currently fails; acceptance after fix two runs exit 0, no overwritten raw, current review not reused. Should set env -u QX... etc. `env -u` works Linux. Chinese path not in temp.

Status tests:
- `env -u QX_LLM_API_KEY -u DEEPSEEK_API_KEY node src/index.js status` => missing, reserved perhaps 0 in fresh root. But no budget file readBudget default.
- invalid endpoint with dummy key: `QX_LLM_API_KEY=test QX_LLM_ENDPOINT=://bad ... status` => misconfigured expected after fix.
- available requires local fake transport/fixture no external real LLM; use injected client unit test. Do not require network. status available based persisted last success perhaps.
- no actual keys printed.

G2-G4 integration local HTTP server: Because assertSafeUrl blocks localhost, tests can inject fake fetch or use injectable transport; tests existing monkeypatch global fetch. Test plan `node --test test/...` new tests names. Could specify add tests:
`test/adapters.test.js`, `test/review.test.js`, `test/security.test.js`, etc. I can avoid actual shell server code (auditor not write code). Test commands only after implementation. Expected outcomes fixed.
- local fake `Response` Atom with two entries: two signals, provenance etc. biorxiv etc.
- SSRF table `assertSafeUrl` blocks localhost., 127.0.0.1., IPv4 mapped, decimal etc; fake fetch redirect public->private yields BLOCKED_URL and no second request? Actually second request shouldn't occur; DNS mocking required. DNS rebinding test with resolver injection.
- timeout Response stream headers immediate then never ends: fetchPublic rejects/returns FETCH_TIMEOUT within e.g 50ms configurable timeoutMs (allow tolerance <500ms). Current options limit.
- GBK header/meta/default, footnote/sup code/pre preserved, invalid decode.
- truncation should not silently score.
- max URLs 8/concurrency3 instrument fake fetch active max <=3 and total count 8; batch total deadline.
- no cookie auth across redirects.
- corrupted config & path & write & budget tests fatal, one URL failure other success.

G1 same run hashes: modify config after manifest? In single run config load once. Test run manifest hash matches recompute and candidates run_id. Review from different config can't publish.
G5 known answers: arxiv+GitHub same paper one event one pub item; two unrelated no merge; old same title no merge; same repo v1/v2 separate unless explicit event relation; duplicated same source evidence count 1 and independence unknown as appropriate.
G6 clean checks empty, truncated/contradiction triggers expected check; no network/LLM for merge.
G7 20 candidates success uses40, 21st BUDGET_EXHAUSTED and transport calls exactly40; one second sample failure no score, reservation2 consumed2, next candidates etc; corrupted budget JSON and semantic invalid both nonzero fatal, no reset. Multi-process optional test 2 processes 30 candidates total cap40 if required.
G8 unreviewed high 100 no snapshot; approve one event member only no unreviewed content; run2 changed body old review no publish; public `--approve all` rejected; rejected/latest stale not publish; failed fetch cannot publish.
G9 repeat same URL raw new file hashes old unchanged; concurrent write attempts no overwrite; publications pointer stale correct, snapshot JSON content hash verifies, old current pointer stale. Re-run fixture same data no immutable collisions.
Four self checks:
1 hard numbers: source file/test counts and output hard; not just 13/13. `find src -type f ...`, `node --test` summary. Don't need exact counts? Material 59 files, src perhaps 18? Could calculate but no need. Should fixed results in temp fixture: signals3 candidates3 events2 raw6, publication2 with approval, no pub unapproved. Include these.
2 penultimate step log: inspect run manifest and candidate/evidence/review before publication, not just brief. `jq` commands? jq may not installed. Use Node one-liners perhaps no code writing but commands okay. Can suggest `node -e` to print JSON, but output dynamic run id. Use shell variable. Keep concise.
3 known answer replay fixture: expected merge etc plus adversarial new fixtures.
4 intermediate artifacts: raw/candidate/evidence/review/manifest hashes, `sha256sum` before/after re-run; current snapshot. No fake outputs.
Real network path: after offline pass, optional bounded smoke default `run`? User says default network run failure path. Should include test without real external network using injected fetch to simulate, plus one manual real network if allowed not by auditor. They said no external network for me, test plan local commands. Could run default `run` with endpoints invalid? local no external. Acceptance requires network run failure path: set sources endpoints to local unreachable? SafeURL blocks local so failure blocked; use fake fetch to simulate 500/429/timeout/redirect. No need real network. But taskbook验收真实流程 eventually requires real network; mention separate controlled network smoke not evidence from fixture, requires晴汐 local. Since test plan local commands can include default `node src/index.js run` but that calls external network; user says audit后 must run local commands perhaps allowed to operator. They specifically "不要...本地fixture通过就默认真实网络路径正确". Say after offline fixes, on验收方 controlled environment run `node src/index.js run` once with limits, record per-source final statuses; cannot pre-fix exact external data. Fixed expected invariants: no unreviewed publication, failed signals not scored/published, per-arxiv entries counts etc if data nonempty, max urls8, no cookies. Exit may be 0 with degraded but manifest not all ok. Don't claim performed. Real LLM optional no invented tests. Avoid requiring P3.
- Four self-check gaps: current material has run.json/status.json/brief but no npm test output, no penultimate failure logs, only happy known fixture, no raw hash before/after or negative replay. State.

PROVENANCE_FINDINGS ordered severity:
HIGH real adapter stale source_provenance and raw full lost.
HIGH failure candidates overwritten skip reason and failed fetch publish.
MEDIUM legacy provenance null refs and source_ref parent.
MEDIUM independence/merge issues.
Field sufficiency:
Fixtures candidate/event/pub `source_provenance` all 12 fields populated for three (source_id/type/publisher/source_url/final_url/fetched_at/raw_ref/text_ref/content_hash/identifier/version/source_rating), and raw files match refs for fixture (material content exists) except top-level/ provenance discrepancies. biorXiv real fixture absent (no candidate), no validation of biorxiv real.
GitHub fixture identifier repo/version tag but commit only `source_ref` commit URL, not explicit commit field. `metadata={}` loses repo/tag/commit in fixture because fixture metadata default. So user specifically GitHub repo/tag/commit: fixture repo/tag in identifier/version, commit abc123 in source_ref only; not structured commit and not verified actual. Real metadata has commit target_commitish but not provenance.
arXiv fixture correct ID and v1, source_rating A differs config C but fixture override not code bug. biorXiv DOI/date only code input, not artifact. RSS link top-level correct, publisher fixture. `fetched_at` source provenance .138 vs top .137 arxiv; material raw matches. raw provenance refs null.
Failure provenance: source_id etc extra; publisher null, identifier/version null expected; http status/final hop/error absent; raw ref after append yes; content_hash empty; fetch status raw preserved, candidate overwritten.
Source rating: code never upgrades fact confidence based rating; merge test asserts not merge by rating; fixture source_rating S/A coexist fact unknown. So adequate conceptual separation. But README language rating what source can prove; no structured rating basis/rubric. `fact_credibility.provisional` basis "commit addressable" might imply credibility from addressability but score null and not used. Same source duplicates no confidence elevation code, source_count distinct types not evidence independence; relation context_only prevents supports. Should state no direct rating-as-truth observed.

CONFIDENCE_FINDINGS ordered:
HIGH publication human_reviewed doesn't mean facts verified; review can approve with fact unknown/verification unverified, no verification gating. Is that itself bug? Human can review and still unknown, publishing list with score未评分 perhaps acceptable if clearly labeled. Root evidence_status human_reviewed accurate (review record exists) but md omits fact_confidence unknown and verification unverified, could mislead. It shows human_reviewed and reviewed_by cli, no unverified label. `--approve all` simulated. Should require brief shows fact status and score state. Minimal fix.
HIGH stale reviews etc.
MEDIUM three axes separated structurally good, no computation of news/interest. Blind score independent.
MEDIUM no check triggers, no way review update confidence, evidence_refs empty real.
LOW raw score reproducibility config lacks model/endpoint and no prompt code version.
Rubric S tier raw correct, double sample average. is_s_tier not used to publish, so unreviewed high not published items but stale etc. No interest post weighting implemented. `is_s_tier` raw correct.
Scoring evidence basis remains from input, no LLM pollution. Good.

GATE line refs:
Can derive approximate line numbers:
src/index.js:
1 shebang
2 import path
...
runOnce line 18? Let's count:
1 #!
2 import path
3 import fileURL
4 import fs (unused)
5 loadConfig
6 util
7 store
8 normalize
9 adapters
10 score
11 merge
12 reviews
13 snapshot
14 budget
15 blank
16 export async runOnce
17 config
18 init
19 manifest
20 let signals
21 if fixture
22 fixturePath
23 fixtureData
24 signals map
25 } else {
26 definitions
27 for adapter
28 }
29 rawSignals
30 for appendRaw
31 candidates
32 for signal
33 candidate
34 score
35 candidates push
36 }
37 events
38 eventBy...
...
Approximately. Cite function not line avoids inaccuracies.
src/sources/fetch.js return success around line 94. adapters parse around 75-130. Fine.
Should use `file:line` or function in bugs. Use `src/sources/fetch.js:fetchPublic` etc accepted.
Gate table each row evidence, reason, fix. Should output readable markdown table but long. They want field names exactly. I can do bullets per gate for clarity. `GATE_TABLE:` then markdown table. Ensure each includes PASS/PARTIAL/BLOCKED. Likely no gate full PASS? G1 perhaps PARTIAL, G2 PARTIAL, G3 PARTIAL, G4 BLOCKED, G5 PARTIAL, G6 BLOCKED, G7 PARTIAL, G8 BLOCKED, G9 PARTIAL. That gives strict. Could G1 PASS? Is it fair to block G1 due no run ids on candidates? Requirement same run not mix config: config loaded once and manifest/pub hashes, yes G1 core PASS. Review stale is G8. Artifacts no run_id reduces trace but not same run mix. G1 could PASS with limitations. Should independent audit not overly negative. I'll assess G1: `createRunManifest` config hash includes profile/rules/sources/methodology/rubric; run_id unique. Manifest is written only at end, candidates contain prompt_version only, raw no run. Publication locks config. A single run cannot load new config midway. So same run no mix. The config version/run_id/hash requirement met in manifest and publication. No methodology snapshot hash? methodology_version included. sources config hash. G1 PASS for core, note candidate/event run linkage missing and no schema validation as nonblocking improvements. Could mark PASS to acknowledge. But if crash no manifest, not gate. Use PASS with recommendation add run_id to artifacts, not downgrade.
G2 core PASS? Fetch failures isolated and fatal writes up. But all adapter network failures signals; unexpected parse errors not isolated (parse functions catch and degrade), URL max etc. Single URL never rejects expected. `normalizeSignal` per fixture can throw config? fine. Single URL body decode errors caught. Unexpected type e.g `response.json` LLM unrelated. Github parse catches JSON errors returns signal (not throw). arxiv parsing tag operations robust. adaptersForSources constructor invalid endpoint `new URL` config error should fatal. So G2 PASS core with issue failed items flow perhaps G8. No batch cancel. Task specifically fatal上抛: write etc yes. Budget semantic corrupt issue G7. Could PASS? Default adapter unexpected error aborts whole batch rather than isolate single URL but "single URL isolation" only expected failures. I'd mark PARTIAL due failure record lost and no per-URL failure count, all network adapter failure doesn't reject. But code meets basic. PARTIAL fair.

G3 PARTIAL.
G4 BLOCKED.
G5 PARTIAL.
G6 BLOCKED.
G7 PARTIAL.
G8 BLOCKED.
G9 PARTIAL.
No need all gates fail to verdict.

AUDIT_VERDICT BLOCKED because G4/G6/G8.

Potential serious bug: default run biorxiv endpoint has `enabled true`, source_ids all. Max URLs 8: arxiv 1, biorxiv1, github repos 2, rss feeds2 =6 fetch calls; output entries can 8 each total >8. If interpreted initial URLs max 8, currently 6 within but config growth can exceed. concurrency sequential <=3. No total batch. Good.

Arxiv/RSS strip issue detail: `fetchPublic` computes title using regex on raw decoded body but `body` returned stripped. `parseAtomLike` split on tags impossible. In Atom feed, raw `<entry>` stripped to spaces, so no chunks. Returns one normalized signal with `...signal` and `source_type`. Its source_provenance remains parent which is okay because single feed signal, but no entry. Summary text whole. Candidate title feed title. This is deterministic static and should be highlighted executive.

Another serious: normalizeSignal canonicalizeUrl `final_url` on API feed etc; source_url raw. When `parseAtomLike` if XML were preserved, it uses spread `signal` including `content_hash` parent, `page_title` new etc; `signal_id:undefined` causes generate based item. `source_provenance` stale. Biorxiv parse on collection empty returns [signal] content type json but candidate whole body. Github releases empty [] -> returns [] (no candidate). Good.

Raw original: For plain HTML direct no adapter? official RSS feed raw stored after parse fallback with body stripped, content_hash raw decoded. `raw.txt` stripped text not raw bytes. For API parse entries, raw record for each has body abstract/release notes; original JSON response not stored. Task raw "原始资料" perhaps normalized raw acceptable? But content_hash refers original full body; mismatch is audit defect. Should state precisely not "hash doesn't match text" if content_hash intentionally decoded original full response. It does, but original full response not retained so hash cannot be independently recalculated from artifacts. Fixture content hashes likely computed by normalize over text (fixture normalize content_hash sha256(text)) and raw txt matches? Provided arxiv hash perhaps check not needed. Real network mismatch only.
- `appendRaw` record.content_hash retains parent; source_provenance update same digest. If record no hash uses body. Good.

Default run all four adapters collects before raw store; if later adapter config fatal, earlier fetched signals aren't appended because signals push then next throws, run abort no raw. Fine.

Candidate rerun collision details: On second fixture run, candidate ids same; raw id new. `appendJson(... candidate)` with id candidate_fixture... tries write same and throws IMMUTABLE_EXISTS. Manifest run id new not written. Raw orphan appended, no candidate. With different content but same signal_id? signal_id explicit fixture; real signal_id based URL/date/title same. Same item re-fetch collision. Events same keys event id. Reviews global approval if second run could get past candidate collisions with changed title -> new candidate but same event? etc.
- `reviews` listJson reads every `.json`, good.
- Candidate manifest in same bucket list? listJson candidates not used. Fine.
- `readCurrentSnapshot` `current.items.length` status if items undefined throws corrupt; good fatal.
- `brief` no snapshot returns NO_PUBLISHED_SNAPSHOT exit 0, spec "无快照返回 NO_PUBLISHED_SNAPSHOT" okay.

Interest scoring:
Config rubric says S based pre interest total. Implementation is_s_tier raw >=90. No actual `interest_weighted_score`, so no erroneous preweight. But profile unused except hash. P2 scoring engine expected interest post settlement and importance? Task says three axes; leaving null may be acceptable LLM missing but with LLM available still interest null. No scoring of news importance. Should include gap not confidence pollution.

Daily must-read cap: publish all approved, no sorting score. Brief all items. No summary length tiers; summary fixed max4000 from normalize. This is P2 hard spec and should be in executive perhaps lower. Also source arxiv categories/query not as spec, biorxiv neuroscience not applied. Could list in bugs real adapter coverage. Four adapter code exists but not complete.
- No arxiv keywords near 14 days, only all on-device; biorxiv date 14 days but categories ignored.
- official sources config has Google feeds, okay.
- GitHub API no token and no backoff known limitation. Rate limited code RATE_LIMITED isolated but no retry. Task says要退避; known limitation "不实现...速率限制恢复" honest but missing requirement.
- No model hardcode concern default deepseek-flash per spec.

`original_chars`: in fetch uses body.length before truncation? readLimitedBody buffer capped, decode -> body capped, original_chars=body.length so original_chars equals truncated stored decoded body length, not original full response chars. It cannot know total, but naming suggests original chars should full length; truncated true. No content-length. Minor G4.

No zod dependency; parser manual equivalent strict. Good.

Status `ok:true` even llm missing; acceptable status command ok config health, but LLM state wrong with key. `llm_state:'configured'` invalid enum. No `available` probe. score transport has no timeout at all for LLM (fetchImpl no signal). Could hang score indefinitely. Budget reserved no refund safe but CLI hang. Add bug availability/engineering.
- LLM response `.json()` no byte/time limit, external endpoint could huge response. Not central.
- `QX_LLM_ENDPOINT` credentials permitted; authorization key sent to endpoint, config user controls. Fine.

Security `assertSafeUrl` host trailing dot: Need ensure exact bypass. `new URL('http://localhost./').hostname` yields 'localhost.' likely. replace(/^\.$/,'') only if ".". BLOCKED host false. `host.endsWith('.localhost')` false, '.local' false. ipv4 null, ipv6 false. returns URL. Reproducible risk static. For `http://127.0.0.1./` WHATWG perhaps URL parser treats trailing dot as part and IPv4 parser? According URL standard IPv4 parser if ends with dot? It may parse last empty part? If validation failure? Domain? Not need assert, use localhost. confident. DNS resolution of localhost. typically loopback. HIGH.
IPv6 `::ffff:7f00:1`: isPrivateIPv6 startsWith ::ffff -> true, calls ipv4Number('7f00:1'), returns null. isPrivateIPv4(null) false. No further checks. returns safe. Does system route IPv4 mapped to 127? yes. Node URL `http://[::ffff:7f00:1]/` might normalize hostname to `[::ffff:7f00:1]`, bypass. Good.
`isPrivateIPv6` blocks startsWith('fc') which could block domain? only colon. `::ffff:192.168...` normalized hex as above.
No DNS resolution check explicitly README known limitation, so honest but task asks "已知限制是否诚实且不会伪装成保障": README says production needs controlled DNS/egress and response compression checks. It earlier claims "SSRF gate... rejects private IPv4/IPv6" without qualifier; known limitation clarifies. I can say limitation is honest, but it means G3 cannot be called full SSRF guarantee; earlier wording too broad. It should mark only literal-host filter in security docs/status, not production guarantee.
- no response compression check in README known. fetch limits body after decompression perhaps, but not guarantee. Don't claim decompression bomb exploitable. State unverified.
- credentials blocked but raw failure stores original credential URL. Test `fetchPublic('https://user:pass@example.com')` returns failure normalize; raw source_url with creds. If just assertSafeUrl no store. In run config could store. No logging of key by default. Medium.

Review `forceApprovedIds` bypass direct call not CLI; mention in G8 perhaps remove option or test-only.

No B站: community adapter disabled and type fallback; no Bili network. Good.
- No scheduled push etc.

CONFIDENCE evidence boundary: no package lock/dependencies needed (none). `npm test` node --test auto discovers test .js. Node v22 supports TextDecoder gb18030? Node util textdecoder supports. No external deps. Material no package-lock needed. Can't run.
- `src/index.js` imports fs unused, no effect.
- `src/sources/fetch.js` `options` camel mismatch with manifest means values same defaults so not visible current.
- `createRunManifest` run id format: ISO remove chars slice(0,14) yields YYYYMMDDHHMMSS? e.g 20261128050632 yes. Math random 8 hex. Fine.
- `configHash` stableStringify sources object property order sorted, profile text exact. Good.
- `prompt_version` material matches? Can't compute but assume artifact not verified. No need.
- status output in provided reviews `llm_state missing`, budget reserved0, publication 2. It does not prove other states.
- fixture score_skip llm missing but published via approve all. Since reviewed_by cli, root human_reviewed. This is expected demo but should not be considered actual human review. Artifact has `reviewed_by:'cli'` with notes empty and method fields empty, consistent simulated. Should not call false human if clearly cli; root label human_reviewed misleading. Use caution.
- Publication item count 2 while candidates 3 because merged event. Good.
- `source_count=2` but evidence same independence group, one item. Not miscount as independent confidence because unknown.
- event other merged_by title_similarity with singleton and merge_confidence medium. Why singleton no identities/urls size1 -> title_similarity. Misleading but low.
- event merge merged_by stable IDs because identities size2 even though cross-source match title. Already noted.

TEST_PLAN detailed mapping table:
Rows G1..G9 with command/test and fixed expected.
Could define commands:
```
cd /root/workspace/pw/情报台
node --version
npm test
```
Expected after changes `npm test` exit 0 fail0; baseline not run by auditor.
```
T=$(mktemp -d)
cp -a package.json src config test "$T"/
cd "$T"
env -u QX... node src/index.js run --fixture test/fixtures/signals.json > run-no-review.json
node src/index.js brief
```
Potential config root path in temp: cp command with multiple source to "$T"/ works; root directory exists. Data dirs initialized. No `reviews` output folder needed.
Expected run no review `signals3,candidates3,events2`, llm_skipped3, publication.status NO_PUBLISHED_SNAPSHOT, brief prints exactly NO_PUBLISHED_SNAPSHOT, raw count 6. Candidates have score_failed true missing and no snapshot. Note if ambient LLM keys removed yes.
Second fresh:
```
T2=... same
... run --fixture ... --approve all > run-approved.json
node src/index.js brief
node src/index.js status
```
Expected 2 items, current run matches, llm_state missing, 3 reviews. Raw six.
Rerun same command same T2: acceptance after fixes exit0, raw count12, old raw hashes unchanged, no auto pub from stale review unless fresh review; no IMMUTABLE_EXISTS. Current code likely fails; this is regression target. But if second run `--approve all` fixture new approvals allowed, publication new run possible. For stale review test run without approve second time: should no publication new run, current old remains. Brief reads old current not NO; need inspect run result publication.status no snapshot. Good.
- For `current/stale`: run second fresh approved with new run, old publication state stale, old file bytes unchanged.
- Review public auto: `node src/index.js run --approve all` should reject before network if approve all without fixture. Expected nonzero and no adapter calls. Could unit test runOnce with adapter injection easier.
- `status` with key bad endpoint expected misconfigured.

Gate-specific tests in new test files run via npm test. I can list no need full shell for each.
- Real network default: run once in controlled source config after all offline. Expected manifest completed/degraded with per-source counts and no more than 8 initial urls; for arxiv/RSS each `<entry>` yields item not feed fallback. External data nondeterministic so invariants not exact counts. All failures produce no scores/no pub and raw failure records with source IDs, status codes/final hop. This addresses no assumption.

Four self-check section:
1 hard numbers: record Node version, test pass/fail count, adapter URL count/LLM transport count/raw file count; expected fixed in fixture above.
2 penultimate logs: before publish inspect enriched candidates, events, latest review; `run.json` alone insufficient. Should implement audit log? Minimal require run manifest includes failures and budget reservation. Could inspect files using Node shell.
3 known answer samples: fixture plus adversarial XML, GitHub two releases, old same title, same body changed review etc.
4 intermediate hashes: `sha256sum data/raw/* data/candidates/* data/evidence/* data/publications/*` before/after, excluding new current pointer etc. Ensure old hashes unchanged. `sha256sum` with Chinese path okay.
- Gap list current: no npm test transcript, no real adapter tests, no negative review tests, no DNS/body timeout, no penultimate failure logs, no independent raw hash check.

FINAL_DECISION one decision: "不允许进入下一阶段；冻结当前实现，完成上述 BLOCKED 项（G4/G6/G8）及高风险...重新独立审计和本地验收后再评估。" They ask only one decision not mutually exclusive. Fine. "BLOCKED" consistent.

Should decide number bugs and output length. Broad task warrants long ~8-12k Chinese characters perhaps 15k. I have token budget huge. Make sure no hidden expected output concise? I should be thorough but structured.

I'll plan exact content.

AUDIT_VERDICT: BLOCKED
CONFIDENCE: medium — static full frozen 59, not executed. Static issues high confidence. No network/npm claims. Material artifacts are implementation outputs not independent verification.

EXEC_SUMMARY 8-10:
1 fixture structure okay but not real path.
2 tag stripping real arxiv/RSS blocking.
3 stale provenance real adapters, GitHub commit missing, raw original hash mismatch.
4 review bypass high: public approve all, stale reviews, unreviewed events.
5 security SSRF partial DNS and bypass + timeouts.
6 merge/independence incorrect high claims/window.
7 confidence axes good but checks missing and status etc.
8 budget core positive but corrupt/multiprocess/status gaps.
9 raw append-only mostly, rerun collision/atomic race, snapshots not full validation.
10 tests artifact no independent output and P2 scoring limits missing perhaps combine.

Gate table details:
G1 PASS evidence config.js loadConfig/createRunManifest, snapshot fields. Reason config one load and hashes. Fix add run_id/config_hash to candidates/events/reviews and schema validation, methodology snapshot hash. Is fix needed for PASS optional.
G2 PARTIAL evidence index runOnce, fetch failure. Reason expected failures isolated fatal I/O up, but failed signals continue scoring/pub, skip overwritten, adapters no per-url context? Fix skip failed and fatal schema.
G3 PARTIAL evidence url assert, fetch. Reason literal check each hop no cookies cap, DNS/trailing etc, timeouts. Fix.
G4 BLOCKED evidence fetchPublic + parseAtomLike; 19 fields and GBK test not enough. Fix raw decoded body etc.
G5 PARTIAL evidence mergeSignals. Reason deterministic zero LLM, but date fallback, merged_by confidence, source_count types and unknown absent. Fix.
G6 BLOCKED evidence normalize default verification, merge evidence context_only, reviews no checks. No trigger path. Fix deterministic checks.
G7 PARTIAL evidence scoreCandidate, budget. Good pre-reserve two no refund, parse strict. Bad status, semantic corruption, multi-process, no LLM timeout, daily must read not budget? keep. Fix.
G8 BLOCKED evidence index approve, reviews global, snapshot. Reasons above.
G9 PARTIAL evidence store appendRaw/atomicWrite, snapshot. Good random raw no overwrite and test; raw incomplete, TOCTOU, repeated candidate/event ids fail not raw though; pointer current/stale. Fix exclusive create and raw response storage/verify.
Could mark G9 PASS core? Since task raw append-only only, code has test and files. But TOCTOU means not absolute. PARTIAL appropriate.

PROVENANCE_FINDINGS:
- S1 high real adapter stale. Include exact fields sufficient/missing:
  - after fetch parent source_provenance has source_id/type/rating/source_url etc, raw refs initially null then append. On child stale source_url/final_url/content_hash/fetched_at; identifier/version null; publisher null.
  - source_ref/provenance legacy stale and raw refs null.
- S1 high raw original not stored and content_hash unverifiable.
- S1 high failure skip overwritten + no HTTP details.
- S2 medium GitHub etc per fixture.
- S2 independence.
- Adequate paragraph: fixture three provenance fields all populated, raw refs exist in material, arxiv etc, fact unknown. No biorxiv artifact. `source_rating` not used in merge scoring/fact elevation. Source_count isn't independent evidence metric.
- Date biorxiv published_at top-level set entry.date but provenance no date field required list doesn't include published_at? user says DOI/date, top-level published_at sufficient but real item source provenance stale. version entry.version.

CONFIDENCE_FINDINGS:
- High G8 stale review etc perhaps avoid duplicate but focus.
- High review can set root human_reviewed without verification and md hides unknown. Is publication allowed with unverified facts? Requirement发布门禁 not necessarily require verified; but transparency must. Phrase "并不自动等同于事实造假，但当前简报只显示 human_reviewed，容易把核读当成事实核验；需展示 unknown/unverified，且高分未核读不可发布".
- Medium axis separation good; no news/interest computation.
- Medium checks/evidence refs.
- Medium blind score no pollution positive, S raw correct. llm state.
- Low fact_credibility duplication.
- Score reproducibility no model version.

SECURITY_FINDINGS:
HIGH-1 SSRF:
Repro: `assertSafeUrl('http://localhost./')` static expected returns not throws. Could I state "按代码路径会通过" not "已运行". `assertSafeUrl('http://[::ffff:7f00:1]/')` same. Domain resolving private passes. Redirect rechecks same flawed function. Risk internal HTTP read stored candidates; network fetch body cap etc. Minimal fix.
HIGH-2 timeout? classify MEDIUM availability.
MEDIUM-1 credential storage.
MEDIUM-2 atomic overwrite race perhaps audit integrity.
LOW/no findings: cookies etc checked.
No CRITICAL confirmed. Could classify review auto approve as HIGH audit boundary but not security? Add HIGH-2 "人工核读边界可被 CLI 绕过" security audit. But already confidence. Fine.
- Response compression: `readLimitedBody` streaming cap is good; no explicit encoding/ratio tests; do not label exploit, LOW assurance gap.
- No cookie, no community, key not printed. Endpoint authorization expected.
- Raw data immutable not OS-level permissions, attacker with fs can modify; P2 threat model local, don't demand.

BUGS_AND_FIXES detailed 16 items. Each exactly fields severity, file, failure mode, minimal fix, regression test. Could use bullets with semicolon labels. Make sure no code writing; fixes descriptive.
List perhaps 17:
1 HIGH XML strip.
2 HIGH provenance stale/raw item.
3 HIGH failed signals scored/pub and skip overwritten.
4 HIGH stale review/public approve.
5 HIGH unreviewed events.
6 HIGH SSRF.
7 HIGH timeout/limits.
8 MEDIUM raw bytes/hash.
9 MEDIUM merge.
10 MEDIUM rerun id.
11 MEDIUM status/budget? separate.
12 MEDIUM checks.
13 MEDIUM snapshot atomicity.
14 MEDIUM source query coverage + GitHub backoff perhaps lower.
15 MEDIUM P2 scoring post cap.
16 LOW legacy provenance.
Should avoid redundant too many. Could combine raw with provenance.
Each regression test fixed.

Severity definitions: use CRITICAL? No need. BUG severities uppercase same.
- B4 combine two independent review issues? Better separate B4 stale, B5 approve all/unreviewed events.
- B6 SSRF.
- B7 fetch limits.
- B8 merge.
- B9 repeat run.
- B10 budget validation/status? separate B10 status, B11 budget.
- B12 G6.
- B13 scoring post rules.
- B14 snapshot atomicity.
- B15 adapters coverage.
- B16 raw legacy perhaps lower.
Total 16.

Some fixes can be deemed required before re-audit vs optional. Gate table fixes minimal.

Real adapter tests for B1: `fetchPublic` returns `body` stripped, but could fix by returning `raw_text` new property not in SIGNAL_FIELDS? normalize spreads? Minimal preserve `raw_body` non published? Adapters need parse before normalize? Best refactor fetchPublic to return decoded raw text to adapter, and HTML extraction separate. No code needed.
B2 raw parent provenance: on each entry create new provenance from entry; link fetch provenance separate `fetch_provenance`. Should maintain original raw response. Minimal `normalizeSignal({ ...signal, source_provenance: undefined, provenance: undefined, source_ref: ...})` would recompute using input ids but content_hash parent, fetched_at parent, publisher can pass. For GitHub pass identifier repo, version tag, source_ref commit URL. Biorxiv source_ref doi_url. RSS publisher feed title. But just undefined is implementation hint, okay.
B3 candidate `skip_reason`: preserve `fetch_skip_reason` and don't let score overwrite. In raw SignalItem skip_reason should remain fetch; scoring uses `score_skip_reason` separate. Task fixture expects skip_reason LLM? Could adjust schema but minimal avoid score failures overwrite existing. Publish validate fetch_status ok and content not truncated? Partial might be allowed if manual but require explicit. No score on failed.
B4 stale review: binding run or content. If run binding means re-fetch same item requires human each run; safest. Use `reviewed_content_hash`, candidate_id, event_id, config hash. publication compare.
B5 events sanitize: event-level review? Minimal publish events filtered to approved members and evidence, and no unreviewed body. `--approve all` reject if !fixture. ForceApprovedIds remove production.
B6 DNS pin: standard fetch doesn't easy pin without custom dispatcher; controlled egress acceptable. Validate trailing dot and IPv6 using ip parser. No external deps heavy? Node `net.isIP` doesn't determine private, custom robust. Audit fix not code.
B7 timeout: use AbortController for entire operation not clear after headers; total batch and map option names. Enforce URLs 8 and concurrency 3. Regression with fake streams.
B8 merge: outside window return false, missing dates unknown not merge except canonical/stable; do not merge releases solely repo identity? identityFor GitHub repo is stable source identity but should not event identity. Use repo+tag for release identity; cross-source event relation needs explicit mapping/model match. `merge_confidence` title only medium and independence_status unknown. Same duplicate source not independent.
B9 run scoped ids: candidates filename `${run_id}_${candidate_id}` or random append id while candidate_id stable, event file run scoped; reviews binding. Regression.
B10 status: `configured` bug. `llmConfig` available not probe; persist last transport result. For available, config valid + last probe success? spec "transport 探测失败即 misconfigured". Minimal call shared health function; no key leak.
B11 budget: validate ledger schema and cross process. Atomic budget write default overwrite; queue local only. Regression reserve exact 40. Existing tests only 2.
B12 checks: on truncated/fetch inconsistency/conflicting evidence. Evidence relation context_only by default safe. Review record verification fields if manual.
B13 interest/news/daily cap summary: perhaps outside core acceptance? It's P2 hard spec. Include MEDIUM.
B14 snapshot atomic: exclusive no overwrite race, content validation, multi-file pointer last okay. Regression concurrent snapshot same run one wins other IMMUTABLE_EXISTS and bytes unchanged. Current atomic precheck both could rename overwrite. On Windows use rename behavior differences. Good.
B15 adapter source selection: query categories etc. Real run tests with fake API. GitHub 60/hr backoff. Could be lower MEDIUM.
B16 `source_provenance.fetched_at` inconsistent and legacy null raw refs: LOW. Fix single fetched_at and fill or remove legacy. Regression deepEqual and no null.

TEST_PLAN mapping nine gates + four self checks and status. Should not duplicate every regression test, can reference BUG IDs if label. Add IDs B01 etc so references easy.

Line numbers not necessary because function allowed. Gate table evidence path/function.

PROVENANCE severity use `HIGH`, `MEDIUM`, `LOW`, confidence findings similarly perhaps task "按严重度" no fixed levels, use high etc.

Check source rating config discrepancy: sources arxiv C, fixture A. Should I flag? It demonstrates fixture not generated from sources config, but fixture manual rating A. Could note fixture does not validate actual adapter/config propagation and source_rating fixture A differs config C. Not necessarily bug but evidence boundary. Good detail.
- GitHub fixture repo example/memory-router not configured repos, so fixture not actual source adapter. Official example.org not configured feeds. Biorxiv no fixture. This reinforces fixture only synthetic. Mention in provenance.
- Four self check status shows source_ids includes biorxiv though no biorxiv candidate, because fixture run manifest source_ids from config all enabled regardless fixture signals. This could mislead: manifest `source_ids` all 4 but fixture only 3, mode fixture makes clear. Not issue.
- `mode` createRunManifest default offline but run public set public.
- fetch options key mismatch manifest max_bytes vs fetch maxBytes but same default. Good.

Could there be tests actually fail statically? `test/fetch` maxBytes 5: Response body 16 bytes, readLimited => truncated, body '01234', title none, normalize original_chars 5, status partial, test passes. GBK TextDecoder works. test URL `canonicalizeUrl('HTTPS://Example.COM/a?...')`: new URL normalizes protocol/host. assert safe host example. expected trailing `?a=1&b=2`, URL.toString yes. `canonicalizeUrl('...#frag')` hash removed. Good.
`test merge`: first arxiv identity, second GitHub title Jaccard:
tokens arxiv {on,device? token length>1: "on" yes, "device","memory","routing","compact","language","agents"} title "On-device" split on,device. Stop words for etc. github tokens same plus v1? title v1 token "v1" length2. Jaccard 7/8? threshold yes. event1. unrelated title token similarity no.
`test snapshot`: candidates no candidate source_type etc, events members only candidate minimal. approved paper code, reviewed two, byId. members okay, representative candidate paper, grouped event member paper. items1. content etc. read current pointer works.
`store` two raw writes random IDs, 4 files. fine.
`scoring` missing client state missing no score method needed. available seen scores. reserve root create; budget date. output raw score91. blind prompt includes candidate source secret? build prompt candidate summary A etc and '# rubric', no secret. good.
Likely 13 pass but no run claim.
`npm test` Node test runner might treat files in `test/fixtures` no .test, okay.
No dependencies, okay.
One actual bug in `fetchPublic` with `Response` to redirect: current = URL object; `new URL(location,current)` works; fetch URL object. no cookie.
Error timer: fetch resolves Response immediately, finally clear. read stream no timeout yes.
`readLimitedBody` when response body exceeds max and cancel after for-await already broken: fine.
`maxBytes=0`: remaining 0, truncated true, buffer empty -> EXTRACT_EMPTY not CONTENT_TRUNCATED; not relevant.

G2 fatal safety errors: `assertSafeUrl` BLOCKED_URL converted failure, which is intended safety rejection per URL. Other security policy error e.g checkRedirectChain not used. Fine.

Config validation: sources.json entries enabled official-rss lacks enabled true but filter `enabled !== false` includes. Good.
`CommunityAdapter` about URL normalize no source_url missing no, okay. Source provenance source_id community. It might be scored if enabled but default off.
`source_ids` includes enabled all not community. Good.

Publication current/stale:
- old snapshot file publication_state remains current but readSnapshot returns dynamic stale, so immutable on disk plus dynamic view. Pointer stale list. Good.
- `brief` reads pointer current only. no auto gen. Good.
- no snapshot returns null instead of throwing NoPublishedSnapshotError from read, brief prints specified. run catches. Good.
- publication item fact confidence evidence references etc. `reviewed_by` item top and review.
- Snapshot events nested unreviewed but publication items reviewed. In material, event members include unreviewed statuses (pre-review) even though corresponding candidates approved. That is direct evidence: publication `events` members have `evidence_status:"unreviewed", reviewed_by:null` while item reviewed. This isn't necessarily unreviewed other candidates; all three approved but events stored pre-review and not updated. So published snapshot contains stale review fields, not necessarily unreviewed content. It demonstrates inconsistent snapshot, and potential leak if only subset approved. Mention material itself shows events stale/unreviewed despite root human_reviewed, so traceability inconsistent. Fix review projection. Good.
- Items source_refs only approved members: if one approved in merged event, the item drops unapproved corroborating source, but events still includes all. source_count in events unchanged. No independent fact elevation anyway.
- `evidence_status: review?.evidence_status || 'human_reviewed'`: recordReview default reviewed even decision reject/stale but only approve included. fine.
- Reviews CLI `--approve ids` doesn't pass event_id, so event_id null in record; publication still works by candidate. In `approve all`, event_id set. Cross-event review weak. Mention.
- review decisions stale can mark candidate stale but latestReviews sorts ISO strings; same timestamp ordering stable sort list order filenames sorted random? listJson names sorted, sort by reviewed_at; if same exact time, original filename order determines latest. Usually iso ms distinct but possible same millisecond. Low.
- Candidate id review existence: `recordReview` arbitrary id no candidate validation. Then publish ignores if no candidate. fine.
- `approve` CLI user could `all,id` etc. no matter.

Scoring output:
- `llm_state` base when missing etc. `score_failed=true`, `skip_reason` LLM missing. If parse failure base available, score_error raw error message could include model content? parse errors only generic. good.
- `fact_confidence` candidate passed retains evidence refs. Real default normalize evidence refs empty.
- `news_importance` default unknown.
- `interest_score` candidate null.
- No `interest_relevance` in base but candidate spread before score retains original.
- raw_score and score only on success.
- no "content insufficient" separate state. Mention G7 perhaps.

Budget day boundary: reserve date at start, settle after midnight readBudget resets, reservation unknown -> throw fatal after LLM calls. Reservation counts previous day file overwritten? readBudget state date new resets in memory; settle throws unknown without write, old budget file remains previous date. Next status resets new day. Calls around midnight reservation counted old day but settle fatal; conservative but run abort. Not necessary.
- readBudget state.limit set new but available based reserved; no validation.
- `settleBudget` result completed reserved remains reserved (not decrement) and consumed increments. available unchanged. Good.
- budgetStatus reserved total all calls including failed. Provided reserved0 because missing. Good.

Config rules says "单日 max 40", score candidate 2 reservation. 3 candidates missing no budget.
- status available uses key presence and prints configured; provided status missing. Real three state fails.

Potential data privacy: `source_url` tracking parameters original stored raw, final canonical. That's required provenance. No cookie.

Now output format must strictly include all fields. Could include subheadings inside. Don't add other top-level fields. Use Chinese.

Length: Executive 9 bullets, gate table 9 rows long, provenance 6, confidence 5, security 5, bugs 16, test plan ~12. This could be ~12k tokens. Broad output fine. Should avoid overly huge 20k. I can condense each bug to one bullet ~100-150 Chinese chars, total ~3000. Gate ~2000. Test plan ~2000. Overall ~8-10k Chinese tokens perhaps.

I'll draft with IDs.

AUDIT_VERDICT etc.

Confidence wording: "medium。已逐文件静态审阅冻结材料；未执行 npm test/CLI、未访问网络、未独立重算所有哈希，故动态行为与所附运行产物只视为待验证证据。下列由代码路径直接推出的缺陷（XML剥离、审批绑定、URL判断等）置信度高。"

Executive:
- static blocked no tests assumed.
- offline fixture correct fields but real network fail.
- G8 high.
- raw.
- SSRF.
- merge.
- confidence.
- budget/status.
- P2 omissions.
Perhaps 9.

Gate table reasons/fix compact.

PROVENANCE:
1 HIGH real adapters stale (detailed).
2 HIGH original raw.
3 HIGH failure audit.
4 MEDIUM merge.
5 MEDIUM fixture field matrix.
6 LOW legacy.
Field matrix perhaps table:
Path/adapter | sufficient | missing/stale.
- frozen fixture arxiv: all source_provenance fields present, ID/version. `provenance.raw_ref/text_ref null`; top vs prov fetched_at diff.
- github: repo/tag structured, commit only source_ref, no explicit commit, real adapter stale.
- rss: fixture link/publisher yes, real none.
- biorxiv: no artifact, only parse code.
- failure: partial.
This is useful. Then independence/source_rating paragraph.

CONFIDENCE findings:
- high review bindings etc refer G8.
- medium no checks etc.
- positive structural.
- status etc.

Security:
"HIGH | DNS/hostname..." with reproducible input.
"HIGH | 审核边界..." perhaps not classic but audit security.
"MEDIUM | body timeout".
"MEDIUM | credential URL retained".
"MEDIUM | atomic race".
"LOW/ assurance | decompression not proven; cap is positive".
"Checked no issue" scope no cookie etc.
No CRITICAL found confirmed.

BUGS_AND_FIXES numbering B01-B15 with fields in sub bullet. Formatting:
- **B01**
  - severity: HIGH
  - file:line: `src/sources/fetch.js:fetchPublic`；...
  - failure mode: ...
  - minimal fix: ...
  - regression test: ...
This takes 5 lines each x15 =75 lines. Okay.
Could use single paragraph per bug with bold labels to reduce. User says each contains fields, can do:
`- severity=HIGH; file:line=...; failure mode=...; minimal fix=...; regression test=...`
Readable enough but long. Use each bullet multi line? Fine.

Which bugs essential:
B01 XML stripping
B02 provenance stale including source_ref and raw response
B03 failed flows
B04 stale reviews
B05 public approve/unreviewed events
B06 SSRF
B07 limits/timeouts
B08 merge
B09 rerun collision
B10 status LLM
B11 budget semantic/multi-process
B12 checks absent
B13 snapshot atomicity
B14 post score caps/source adapters? Could separate B14 scoring output P2
B15 adapter source coverage/rate backoff
B16 legacy fields low
Perhaps raw hash part B02; failure skip B03.
No need B16 separate if provenance already. 15 enough.

Severity B15 MEDIUM (hard requirements real sources).
B14 MEDIUM (P2 features).
B13 MEDIUM.
B12 MEDIUM or HIGH? G6 blocked, severity HIGH? It doesn't create immediate wrong facts because checks empty. MEDIUM assurance.
B11 HIGH? Budget overspend cross process can violate strict hard cap; HIGH if multi process not intended. Use MEDIUM with single-process works.
B10 MEDIUM.
B09 MEDIUM.
B08 HIGH? False independence can inflate later, but fact unknown. MEDIUM.
B07 HIGH availability SSRF? Body timeout high engineering. Use HIGH because total limits hard.
B06 HIGH.
B05 HIGH.
B04 HIGH.
B03 HIGH.
B02 HIGH.
B01 HIGH.
No CRITICAL.

Regression tests all new needed; state existing tests need extend, no test-only fix.

Test plan references B tests. Include `npm test` fail0 after adding tests. Current code expected some new tests fail, don't claim run. The baseline existing tests could pass despite bugs. I can phrase "以下是验收应观察结果，不是本次已观察结果".
- Baseline freeze: run current npm test record actual, do not require fixed outcome? User asks应观察固定结果. Say "若用于修复后验收，必须为 exit0/fail0；若当前冻结版不满足，直接记录阻塞，不得删测试". Good.
- CLI fixed fixture no approve and approved.
- status.
- nine gates table test references.

Perhaps test plan structure:
1 Commands fixed fixture (4 code blocks).
2 Gate acceptance table G1-G9 expected. Tests command all via npm test + named files.
3 Real default network/failure path.
4 Four self-check and current gaps.
This is complete.

Commands using dynamic temp copy:
```
make_sandbox() { ... } # shell function writing code? It's command not implementation, fine but keep simple.
T=$(mktemp -d); cp -a package.json src config test "$T"/; cd "$T"
...
```
No node_modules needed.
First run:
`env -u QX_LLM_API_KEY -u DEEPSEEK_API_KEY node src/index.js run --fixture test/fixtures/signals.json`
Expected output publication object? In runOnce no reviewed, publishSnapshot throws no reviewed -> caught, returns `{status:'NO_PUBLISHED_SNAPSHOT'}`. `llm_skipped=3`. raw six.
`brief` no current prints NO_PUBLISHED_SNAPSHOT.
Second new sandbox approved: output publication run/file not status, item2. `status` publication item_count2, llm_state missing.
Third same sandbox second run no approve: current code fail; fixed expectation no IMMUTABLE and no new publication, old current remains. But runOnce if no reviewed current candidates and old reviews run binding new no approval -> no pub. It still appends raw and candidates/events new unique. Good.
For reviews with fixture `--approve all`, current code run allows; fixed allowed only fixture.
G1-G9 tests expected:
G1 hashes match and artifact run ids.
G2 one 500 one success etc.
G3 security table.
G4 adapters.
G5 merge.
G6 checks.
G7 budget.
G8 review.
G9 immutability.
No need repeat exact test commands for each if `npm test` includes new names. Mention create test files required (I don't write).
Real network default run: after replacing no config? run all endpoints. I can't guarantee external available, expected invariants not exact count. Distinguish controlled fake default-path test from actual smoke. For failure path use fake fetch tests, expected no pub and manifest failure. For real network smoke, results dynamic and not a fixed count; fixed invariants okay.
- status available state test with local stub injection, no external LLM needed. If available status requires actual probe, use fake endpoint? QX endpoint local http would send key to local, not public fetch, can run local server. But no need command. Unit tests.
- no claim current run status from provided reviews as verified.

Four self-check:
1 hard numbers fixed.
2 penultimate log candidates events reviews before pointer.
3 known answer replay.
4 intermediate artifacts hashes.
Current gaps enumerated.

FINAL_DECISION: block next stage until high fixes and tests.

Should make no code modifications, done.

I'll scrutinize whether requirement "P2 offline acceptable" means real network bugs might not block offline? Project target P2 offline acceptable implementation but includes four real adapters and asks don't assume real path. Verdict blocked still due G8 offline fixture stale etc and G6. Good.

Could reviewer consider G6 checks on demand means no checks needed by default so PASS? There is no implementation at all; BLOCKED reasonable.
G4 19 fields all present and GBK test, but footnote/code missing. Real parser bug. BLOCKED.
G8 auto approve all intentionally documented local, but no mode guard and old review issues. BLOCKED.
G9 raw append-only could PASS core but I mark partial because original raw not retained. Good.

One nuance: `source_provenance` child stale only if parseAtomLike could parse; current real arxiv/RSS can't parse, so latent after B01 fix. Biorxiv/Github active now. For arxiv/RSS, currently one feed-level item with parent provenance so not per-entry. State "一旦 XML 解析恢复，arxic/RSS 路径也会...; biorxiv/Github当前...". More precise:
- All parse functions spread parent signal and preserve `source_provenance`. Biorxiv/Github active child items now stale. parseAtomLike current no chunks due stripping, so no per entry at all; if raw body supplied externally, stale.
- Tests could call parse not exported; via adapter fake fetch raw Response still strip.
- `source_provenance.identifier/version` in real biorxiv/github parent normalize initial identifier undefined -> null. Child input identifier ignored. Good.
- GitHub `metadata` commit preserved at top-level child because passed new metadata. `normalizeSignal` item.metadata input metadata. source_provenance stale. Raw record includes metadata with repo/tag/commit. So not entirely missing: commit structured in metadata (target_commitish) but may branch. Should state fields are present in metadata but not promoted to provenance/source_ref. Fixture metadata {} and source_ref commit.
- RSS publisher parent could be `input.publisher` options.publisher null; `input.author` initial '', metadata.publisher null, so null. Child author doesn't update because provenance existing. yes.
- arxiv top-level `source_url` if parse worked entry, raw provenance parent. Good.

Raw original in `appendRaw`: fetch signal `body` after stripping, but biorxiv/Github JSON parse body remains valid and child raw body abstract. Parent full JSON not stored. If parse error returns [signal], raw body full stripped JSON string. content hash original decoded. Fine.

Failed fetch raw record:
- `failure()` called before try on blocked initial returns normalize signal. `source_provenance` source_id etc. fetched_at top and prov can differ.
- `appendRaw` fills source_provenance raw refs, but legacy null.
- `content_hash=sha256('')`, raw text empty. Distinguish hash of empty failure body, not fetched content.
- HTTP status missing because failure doesn't pass status. `RATE_LIMITED` etc skip code raw. Candidate scoring missing overrides skip. Good.

Source URL error leakage:
`failure(initial,...)` if initial is URL object? initial string usually. normalize `source_url: input`, if input URL object? failure source_url input perhaps string initial set from input.url; if URL object string? `String(sourceUrl)` handles. Credentials remain.
`blocked(url,reason)` message full credentials if direct assert throws. `fetchPublic` catches blocked and returns failure without logging error. But `canonicalizeUrl` direct error may be thrown in tests/merge catch. If config load no print. CLI run `appendRaw` stores. So risk is at rest not console. State both potential error message and stored source_url; no evidence API keys/cookies leaked in supplied artifacts. Good.

Status `available`: `llmConfig` doesn't probe at creation, despite task "transport探测失败即 misconfigured". score candidate marks after transport failure. status configured. Fix shared state.

`P2 scoring max daily必读` no `must_read` field; is_s_tier perhaps considered必读. publish all approved, no cap. Add.
`summary length tiers` no implementation, summaries 4000 chars. Fixture uses original abstracts. Add as P2 incomplete not security.

`news_importance` never derived, but rubric score has impact axis. Could someone conflate blind score with news importance? score_kind clarifies, news importance stays unknown. Good.
`fact_credibility` duplication perhaps not required; low.
`interest_relevance` separate status unassessed. Good.

Merge `source_count` distinct source_type can undercount two official independent sources and over/under? If same type two independent official publishers in event, source_count1; if paper+code same event, source_count2 even independence group1. So neither independent evidence count nor publisher count. It must not be used to boost confidence (currently not used). State rename to source_type_count and add independent_evidence_count=1 or unknown.
Same source duplicate: two exact same URL type event members 2, evidence 2 but source_count1. Not counted via source_count but raw array could be misinterpreted. No dedup by content_hash. Independence group same, so not independent. Current fact confidence remains unknown so no actual false elevation in material. Should respond directly to user "判断是否存在同源重复被误计为独立证据、或 source_rating 被错误当成事实真伪": "未看到 source_rating 进入盲评/提升 fact_confidence，也未看到当前 fixture 把同源重复提升为独立事实；但 source_count/evidence模型不能保证独立性，未合并同源/同事件会获得不同ind组，存在误计风险，当前不应把source_count作为独立证据数." Good.

Review fields after review:
- candidate files remain unreviewed (not modified) and review separate. Publication item overlays review fields. This is append-only/audit good. Event nested remains unreviewed. Review trace includes review id etc. reviewed_by cli. So "review后字段可追溯" item yes via review object; but run/content not bound. Good.

Hash config:
- `config_version` from sources config p2-v1, config hash full.
- `methodology_version` sha12 etc.
- publication content_hash computed but not MD include. No verification.
- run manifest has `rules_version`, publication `rules_applied`. Good.
- `source_ids` filter enabled. Good.
- `mode fixture` clear.
- No snapshots of source config separately, but hashes enough if config retained. Config files could change later; old hashes cannot reconstruct content. Requirement lock not necessarily archive. Suggest config snapshot for reproducibility optional.

Engineering path:
- Chinese root via import meta works.
- absolute `current_file` hurts relocation. Add in B13? Could mention low in bugs or test plan. Perhaps not necessary.
- Async atomic candidate repeated issue big.
- No Windows support required path root Linux, Node >=22. No need platform speculation except rename semantics. User asks paths/platform/async/atomic. I cover.
- `appendRaw` safeFileId blocks path escape. Good.
- `dataPath` bucket whitelist. Good.
- `initStore` dirs. Write failures up.
- `readJson` invalid JSON fatal except current snapshot fallback? readCurrentSnapshot pointer readJson without fallback? pointer default null only on ENOENT, corrupt throws. Good.
- `readBudget` corrupted JSON fatal. Good.
- No `batch total timeout`. Good.
- `max_urls` not enforced. Good.
- concurrency sequential (not exceed 3 but doesn't implement concurrency limit? Limit max 3 trivially satisfied, but requirement concurrency3 could be up to3 not exactly. I can say no scheduler, so cannot demonstrate batch deadline/cap; not a bug that sequential safe).
- `fetchOptions` naming values default same; tests custom could expose.
- Response byte limit uses decoded stream not raw? In fetch standard response body yields decoded bytes. I should phrase "有流式上限，但未证明对所有content-encoding/解压缩实现防炸弹；不能据代码宣称完整防御" rather than vulnerability.
- no cookie: manual fetch doesn't set Cookie, standard Node fetch doesn't persist set-cookie. Redirect no cookie forwarding. Good.
- Authorization GitHub token none. rate limiting no backoff known.
- LLM API key only env, no hardcode. status doesn't print. Good.

Real adapter default source `ArxivAdapter.collect` uses `max_results8` and only query all on-device. Because fetch strips tags, fallback candidate whole feed. `source_type` set paper. `parseAtomLike` title tag uses chunks, impossible. Good.
- XML `content-type` application/atom+xml, body tag strip regex removes all. This is unequivocal.

Do I need include "biorXiv adapter date endpoint no cursor, collection max etc" known limits. Not central.

Could default run fail earlier at biorxiv because API response huge >2MB truncated JSON => parse catch returns signal, then scoring truncated raw body; no explicit DECODE parse failure. Another issue. Covered parse degradation.

Fatal parse corruption: API invalid JSON returns candidate raw, not EXTRACT_EMPTY/DECODE_FAILED; should mark extraction failure, not score. B03.

No `AUTH_REQUIRED` based content login, only 401/403. 403 could be rate/WAF not auth, okay.

`final_url` on HTTP error not current. Provenance failure.

Test fixture top-level `content_hash` 64? arxiv hash length perhaps 65? Provided `22bd...` looks 65? Let's count not needed. Could be intentionally weird? `22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483` likely 65? sha256 should 64. Let's quickly count groups: 22bd(4) 6182(8) 6048(12) 1bcd(16) df81(20) decb(24) 7914(28) 2f57(32) 77b1(36) 5558(40) 5bc7(44) 8891(48) 0855(52) 9fac(56) 63b8(60) d483(64). good. other. No need recompute.

Manifest started 32.134, finished .189, publication .205, pointer .209. Reviews etc consistent. No fake test result.
- status budget reserved0 despite 3 candidates missing correct.
- run publication item2. Good.
- `reviews/local.../run.json` publication doesn't include NO status etc. okay.
- Candidate raw source provenance source_rating arxiv A vs config C as fixture explicit. Not mis-as-source.

Verdict perhaps PASS_WITH_FIXES? No, blocked core real adapters and G8.

I'll formulate the response now in Chinese with full details, no extra preamble. Ensure strict top-level field labels. I can use markdown.

Potential length target ~9000-12000 words? Chinese chars. I'll aim ~7500-9000 Chinese characters? But with bugs and test plan perhaps 15k. Broad, okay.

I'll draft exact gate table concise to save.

Gate G1 fix suggestion optional, status PASS.
G2 PARTIAL because failures flow.
G3 PARTIAL.
G4 BLOCKED.
G5 PARTIAL.
G6 BLOCKED.
G7 PARTIAL.
G8 BLOCKED.
G9 PARTIAL.

Provenance findings severity list.

Confidence findings severity list.

Security findings include reproducible risks, minimal reproduction inputs but not run claim.

Bugs B01 etc perhaps 14. If gate/provenance duplicates, bugs concise.

Test plan commands and gate mapping.

One decision in the response.

Should not mention Claude/Kimi other auditor. Good.

Use "推断" vs verified: For static bug, "按代码必然" okay. For URL localhost static path, "按该函数判断会放行；本审计未执行，需测试确认" perhaps to avoid infer as tested. This is direct static reasoning, can state "代码路径显示". Test results not claimed.
For body strip "在真实 Atom/RSS 响应中，tag strip makes split no match" deterministic.
For raw append race "check-then-rename存在TOCTOU，两个进程可能..." not claim reproduced.
For multi-process budget "可能超约" not verified.
For DNS private "只检查字面值，公共域名的A/AAAA..."
No CRITICAL confirmed.
- `::ffff:7f00:1` risk depends environment but code bypass obvious. Good.

Test plan fixed commands current `cp -a package.json src config test "$T"/` includes source absolute? ROOT temp. Good.
`npm test` in root uses tests; no install needed. Fine.
- If running approved fixture on fresh sandbox no budget file and no LLM keys, works. `status` llm missing.
- raw count exactly six `.txt/.json` three signals. `find data/raw -type f | wc -l` 6. Candidate directory includes 3 candidate JSON + manifest=4. Evidence2. Reviews0 or3. Publication0 or3 files (json/md/current). Good include hard counts.
- No publication run: data/publications directory empty, current none. `brief` exactly NO.
- Approved: candidate 4 files, evidence2, reviews3, pubs3, items2. Good.
- Current frozen fixture if rerun same sandbox fails, expected after fix no fail. Hard self check.

Test `npm test` after fixes test count >13, so cannot fixed pass count; say `fail=0`, all 13 original plus new regression execute, `skipped=0` unless explicitly platform. Good.

Real default network run initial URL max current6, but adapters output can more. Acceptance expected instrumentation `requested_initial_urls<=8`, max active<=3, no >40 LLM. If all fail, manifest should not status completed? Could allow completed_with_failures. Specify "completed 只能表示流程结束，必须同时有 failure_counts，且 ok/healthy 不得为 true" not force status. No pub if no reviews anyway. Failed signals not scored.
- Test real LLM only if operator keys, not required for offline. status available can use local stub.

Four self-check gaps include no test output. Good.

One nuance "TEST_PLAN: 审计后必须运行的本地命令和应观察的固定结果；包含九门禁与四条自查的缺口" I must explicitly list gaps in current material. Done.

No final options.

I'll proceed.