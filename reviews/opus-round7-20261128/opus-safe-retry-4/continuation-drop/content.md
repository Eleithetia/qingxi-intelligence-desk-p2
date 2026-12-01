```json
  "residual_risks": [
    "DNS preflight 与真实 transport 之间的 rebinding / TOCTOU 仍未关闭。本次未触碰 src/security/url.js 与 src/sources/fetch.js，也不得在 README 或任何交付说明中把它描述为已完成的 SSRF 防护。",
    "publication 的 JSON → Markdown → ledger → pointer 四段写入仍有崩溃窗口。本次只改了事件成员与 hash 校验，没有引入可恢复 journal，同 run 中途 kill 的幂等恢复仍未验证。",
    "budget heartbeat 的在途异步写队列问题（释放前只等待最后一次写）不在本次范围，src/scoring/budget.js 本轮未改动。",
    "publishSnapshot 现在会读 data/evidence 作为权威事件集。历史 run 中缺少 run_id 或不带 members 的旧 evidence 记录不会被当作权威事件；这类记录只能通过调用方 events 传入，且不参与冲突检测。这是刻意的保守行为，但属于行为变更。",
    "fail-closed 的 G6 语义会追溯影响历史数据：任何已落盘 review 中 status 缺失、为 in_progress/draft/failed 的 check_results，从现在起一律视为未关闭，相关候选从此不再可发布。这是预期结果，但需 Lead 在真实 data/reviews 上确认没有依赖旧宽松语义的记录。",
    "reviewContentProjection 一旦定稿，字段集合的任何未来增删都会使全部历史 entry_hash 失效。新增可发布字段必须同步刷新投影并重算，不做版本迁移就没有兼容路径。",
    "src/index.js 的 withEntryHash 现在同时写 candidate_hash 与 provenance_hash。若工作区已有旧 raw/candidates 产物只带 entry_hash，重放时会命中 ENTRY_HASH_REQUIRED，需要重新采集或显式迁移，不提供静默降级。",
    "P3 query_plan 与 source-roles 是离线纯函数与契约测试，没有接入任何真实索引。配额去重只在 independenceKey 的 DOI / dataset_id / publisher 规则内成立，对聚合站的论文派生页只能依赖调用方传入 derived_from_after 或 independence_group。",
    "SOURCE_REGISTRY 全部条目 status=proposed，approveSource 只做登记语义，不代表 URL 可达、许可证清晰或内容稳定。启用前仍需逐条核验。",
    "assessJudgements 的 mechanism 判定要求 Ring 1 + Ring 2 + Ring 4 同时非空，这比设计稿更严格；若 Lead 认为 Ring 1 单独有证据即可标 partial，需要调整该谓词并补测试。",
    "本轮没有任何执行证据。本环境无 shell，node --test 与 npm test 均未运行，所有 node --check 也未运行。不得据此声称通过或 PASS。",
    "P2 Round6 的独立复审结论仍为 BLOCKED。本次改动只针对 H1（摘要/正文替换失效旧审核）、H2（G6 fail-closed）、hash 必填、事件完整性四条，以及 P3 编排；不等于重新审计通过，必须由 Lead 跑完本地回归后再送定向复审。"
  ],
  "handoff_status": {
    "delivery": "code_handoff_only",
    "verified_locally": false,
    "audit_pass_claimed": false,
    "blocking_until": [
      "Lead 执行 tests.commands_to_run 全部条目并通过",
      "对最新冻结源码进行独立定向复审",
      "DNS transport-level rebinding 边界的独立受控验证"
    ]
  }
}
```

`tests` 段与 `files` 段已在上一条消息中完整给出（`executed: false`，未运行任何测试），此处不重复。所有 `FILE` / `PATCH` 内容在上一条消息中均已完整闭合，截断点位于 `residual_risks` 内部，未影响任何文件正文。

请 Lead 按 `manifest.apply_order` 落盘后依次执行 `node --check`、三组新增测试、两组既有测试，最后 `npm test`。在本地回归与定向复审完成前，本轮状态为 **code handoff，未验证**，不得计为 PASS。

HANDOFF_COMPLETE