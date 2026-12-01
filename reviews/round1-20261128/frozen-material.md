# 晴汐情报台 P2 frozen audit material

冻结说明：以下材料在同一生成时刻读取，Kimi 与 Claude Opus 收到完全相同的 material 文件与审计问题。该材料只用于独立审计，不是实现授权。


===== FILE: config/methodology.md =====

# 三层判断声明

## 事实可信度
依据原文、方法、版本、数据和可复核证据判断；不使用用户偏好替代事实证据。

## 新闻重要性
依据相关性、影响范围和时效判断；不把喜欢的来源直接等同于重要。

## 研究解释
明确所采用的理论或分析框架，并保留替代解释；解释不冒充中立事实。

发布记录必须保留 method_tags、perspective_note、alternative_explanations、evidence_status、reviewed_by、reviewed_at。


===== FILE: config/profile.md =====

# 兴趣主题

- 神经科学、脑科学与意识研究
- AI、大模型、端侧推理、NPU、记忆系统与 Agent
- 心理学、精神分析与哲学
- 文学创作与叙事理论
- 数码硬件与移动生态
- 医学健康（常见病）
- 人文社科、历史与经济大势
- 美食与食品科学

本文件只描述兴趣范围，不定义事实可信度、来源等级或发布门槛。


===== FILE: config/rubric.md =====

# P2 五轴评分口径 v1

对每条候选分别评估（0-20）：

1. relevance：与兴趣主题的相关性
2. novelty：相对已知材料的新颖性
3. impact：潜在影响与可迁移性
4. evidence：方法、版本、数据或出处可核查程度
5. timeliness：时效性

总分为五轴之和（0-100）。评分输入只能包含发布时间、标题、正文摘要；不得包含来源名、来源权重、旧分数、门槛或 tags。模型必须只返回 `{"score": N}`，N 为 0-100 整数。双采样任一次失败，本轮弃评并记录 `score_failed`。S 级判定使用兴趣加权前总分（>=90），兴趣权重仅在后置结算中使用。


===== FILE: config/rules.md =====

# 路由与核读规则

- 默认只接收公开 HTTP(S) 内容；需登录的来源记录 AUTH_REQUIRED，不存 cookie。
- 单轮最多 8 个 URL、并发上限 3、单 URL 超时 20 秒；失败隔离，不吞配置/写入/安全错误。
- 来源等级、来源权重不进入盲化评分输入，评分后才结算。
- S 级判定基于兴趣加权前分数；未人工核读的候选不得进入必读发布。
- 每日 LLM 评分最多 40 次；预算在调用前预留，失败调用仍计入已预留次数。
- 跨源合并只用确定性 URL/标识/标题规则，不调用 LLM；不能确认的独立性标记 unknown。


===== FILE: config/sources.json =====

{
  "config_version": "p2-v1",
  "sources": [
    {"id":"arxiv","type":"paper","enabled":true,"source_rating":"C","endpoint":"https://export.arxiv.org/api/query","categories":["cs.AI","cs.LG","q-bio.NC"]},
    {"id":"biorxiv","type":"paper","enabled":true,"source_rating":"C","endpoint":"https://api.biorxiv.org/details/biorxiv/","categories":["neuroscience"]},
    {"id":"github","type":"code","enabled":true,"source_rating":"S","endpoint":"https://api.github.com","repositories":["edge0-ai/Edge0","google-ai-edge/LiteRT-LM"]},
    {"id":"official-rss","type":"official","source_rating":"S","feeds":["https://blog.google/technology/ai/rss/","https://ai.google.dev/rss.xml"]},
    {"id":"community","type":"community","enabled":false,"source_rating":"C","experimental":true,"note":"P2 只保留适配器接口，不纳入默认主体"}
  ]
}


===== FILE: data/candidates/candidate_fixture-arxiv-1.json =====

{
  "signal_id": "fixture-arxiv-1",
  "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
  "final_url": "https://arxiv.org/abs/2501.12345v1",
  "source_type": "paper",
  "fetched_at": "2026-11-28T05:06:32.137Z",
  "http_status": null,
  "content_type": "text/plain",
  "charset_used": "utf-8",
  "charset_source": "default",
  "page_title": "On-device memory routing for compact language agents",
  "author": "Example Research Lab",
  "published_at": "2026-11-27T08:00:00Z",
  "extractor_version": "p2-normalize-v1",
  "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
  "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
  "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
  "truncated": false,
  "original_chars": 105,
  "fetch_status": "ok",
  "skip_reason": "LLM_KEY_MISSING",
  "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
  "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
  "source_ref": "https://arxiv.org/abs/2501.12345v1",
  "source_rating": "A",
  "source_provenance": {
    "source_id": "arxiv",
    "source_type": "paper",
    "publisher": "Example Research Lab",
    "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
    "final_url": "https://arxiv.org/abs/2501.12345v1",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
    "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
    "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
    "identifier": "arXiv:2501.12345",
    "version": "v1",
    "source_rating": "A"
  },
  "provenance": {
    "source_ref": "https://arxiv.org/abs/2501.12345v1",
    "source_type": "paper",
    "source_rating": "A",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": null,
    "text_ref": null
  },
  "fact_confidence": {
    "level": "unknown",
    "confidence_basis": [
      "abstract and methods need review"
    ],
    "verification_level": "unverified",
    "independence_group": "ind_5a14e60d49a0",
    "evidence_refs": [
      "https://arxiv.org/abs/2501.12345v1"
    ]
  },
  "fact_credibility": {
    "status": "provisional",
    "score": null,
    "basis": [
      "method and failure cases are available"
    ]
  },
  "news_importance": {
    "level": "unknown",
    "score": null,
    "basis": []
  },
  "interest_score": null,
  "interest_relevance": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "evidence_status": "unreviewed",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "reviewed_by": null,
  "reviewed_at": null,
  "verification": {
    "status": "unverified",
    "checks": []
  },
  "metadata": {},
  "raw_id": "20261128050632137_22bd61826048_5fce273da0",
  "stored_at": "2026-11-28T05:06:32.143Z",
  "candidate_id": "candidate_fixture-arxiv-1",
  "title": "On-device memory routing for compact language agents",
  "prompt_version": "8beec130ae",
  "score_kind": "blind_rubric",
  "llm_state": "missing",
  "score_failed": true,
  "blind_input": {
    "published_at": "2026-11-27T08:00:00Z",
    "title": "On-device memory routing for compact language agents",
    "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases."
  },
  "event_id": "event_5a14e60d49a05031",
  "independence_group": "ind_5a14e60d49a0",
  "id": "candidate_fixture-arxiv-1"
}


===== FILE: data/candidates/candidate_fixture-github-1.json =====

{
  "signal_id": "fixture-github-1",
  "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
  "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
  "source_type": "code",
  "fetched_at": "2026-11-28T05:06:32.138Z",
  "http_status": null,
  "content_type": "text/plain",
  "charset_used": "utf-8",
  "charset_source": "default",
  "page_title": "On-device memory routing for compact language agents v1.2.0",
  "author": "",
  "published_at": "2026-11-27T10:00:00Z",
  "extractor_version": "p2-normalize-v1",
  "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
  "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
  "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
  "truncated": false,
  "original_chars": 88,
  "fetch_status": "ok",
  "skip_reason": "LLM_KEY_MISSING",
  "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
  "body": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
  "source_ref": "https://github.com/example/memory-router/commit/abc123",
  "source_rating": "S",
  "source_provenance": {
    "source_id": "github",
    "source_type": "code",
    "publisher": "example",
    "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
    "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
    "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
    "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
    "identifier": "example/memory-router",
    "version": "v1.2.0",
    "source_rating": "S"
  },
  "provenance": {
    "source_ref": "https://github.com/example/memory-router/commit/abc123",
    "source_type": "code",
    "source_rating": "S",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": null,
    "text_ref": null
  },
  "fact_confidence": {
    "level": "unknown",
    "confidence_basis": [
      "release notes need review"
    ],
    "verification_level": "unverified",
    "independence_group": "ind_5a14e60d49a0",
    "evidence_refs": [
      "https://github.com/example/memory-router/commit/abc123"
    ]
  },
  "fact_credibility": {
    "status": "provisional",
    "score": null,
    "basis": [
      "commit and release notes are addressable"
    ]
  },
  "news_importance": {
    "level": "unknown",
    "score": null,
    "basis": []
  },
  "interest_score": null,
  "interest_relevance": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "evidence_status": "unreviewed",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "reviewed_by": null,
  "reviewed_at": null,
  "verification": {
    "status": "unverified",
    "checks": []
  },
  "metadata": {},
  "raw_id": "20261128050632138_aa7caf4578d3_8bcb11742d",
  "stored_at": "2026-11-28T05:06:32.147Z",
  "candidate_id": "candidate_fixture-github-1",
  "title": "On-device memory routing for compact language agents v1.2.0",
  "prompt_version": "8beec130ae",
  "score_kind": "blind_rubric",
  "llm_state": "missing",
  "score_failed": true,
  "blind_input": {
    "published_at": "2026-11-27T10:00:00Z",
    "title": "On-device memory routing for compact language agents v1.2.0",
    "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts."
  },
  "event_id": "event_5a14e60d49a05031",
  "independence_group": "ind_5a14e60d49a0",
  "id": "candidate_fixture-github-1"
}


===== FILE: data/candidates/candidate_fixture-other-1.json =====

{
  "signal_id": "fixture-other-1",
  "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
  "final_url": "https://example.org/official/mobile-ai-update",
  "source_type": "official",
  "fetched_at": "2026-11-28T05:06:32.138Z",
  "http_status": null,
  "content_type": "text/plain",
  "charset_used": "utf-8",
  "charset_source": "default",
  "page_title": "A separate mobile inference runtime update",
  "author": "",
  "published_at": "2026-11-26T10:00:00Z",
  "extractor_version": "p2-normalize-v1",
  "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
  "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
  "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
  "truncated": false,
  "original_chars": 74,
  "fetch_status": "ok",
  "skip_reason": "LLM_KEY_MISSING",
  "summary": "An official update announces a different runtime and compatibility matrix.",
  "body": "An official update announces a different runtime and compatibility matrix.",
  "source_ref": "https://example.org/official/mobile-ai-update",
  "source_rating": "S",
  "source_provenance": {
    "source_id": "official-rss",
    "source_type": "official",
    "publisher": "Example Official",
    "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
    "final_url": "https://example.org/official/mobile-ai-update",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
    "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
    "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
    "identifier": "mobile-ai-update",
    "version": "2026-11-26",
    "source_rating": "S"
  },
  "provenance": {
    "source_ref": "https://example.org/official/mobile-ai-update",
    "source_type": "official",
    "source_rating": "S",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": null,
    "text_ref": null
  },
  "fact_confidence": {
    "level": "unknown",
    "confidence_basis": [
      "official page still needs review"
    ],
    "verification_level": "unverified",
    "independence_group": "ind_1b167d26a4a3",
    "evidence_refs": [
      "https://example.org/official/mobile-ai-update"
    ]
  },
  "fact_credibility": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "news_importance": {
    "level": "unknown",
    "score": null,
    "basis": []
  },
  "interest_score": null,
  "interest_relevance": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "evidence_status": "unreviewed",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "reviewed_by": null,
  "reviewed_at": null,
  "verification": {
    "status": "unverified",
    "checks": []
  },
  "metadata": {},
  "raw_id": "20261128050632138_28a0c9390405_c9445b33eb",
  "stored_at": "2026-11-28T05:06:32.151Z",
  "candidate_id": "candidate_fixture-other-1",
  "title": "A separate mobile inference runtime update",
  "prompt_version": "8beec130ae",
  "score_kind": "blind_rubric",
  "llm_state": "missing",
  "score_failed": true,
  "blind_input": {
    "published_at": "2026-11-26T10:00:00Z",
    "title": "A separate mobile inference runtime update",
    "summary": "An official update announces a different runtime and compatibility matrix."
  },
  "event_id": "event_1b167d26a4a34054",
  "independence_group": "ind_1b167d26a4a3",
  "id": "candidate_fixture-other-1"
}


===== FILE: data/candidates/run-20261128050632_d4d79651.manifest.json =====

{
  "schema_version": "p2.run.v1",
  "run_id": "20261128050632_d4d79651",
  "started_at": "2026-11-28T05:06:32.134Z",
  "config_hash": "e40faf1ffeaa8dda5ef551209c95e4c5527c5df70c3c71a324b7c2948a483e80",
  "config_version": "p2-v1",
  "methodology_version": "373f097b53ad",
  "prompt_version": "8beec130ae",
  "profile_id": "709eb040bc33",
  "rules_version": "7c75b210061d",
  "profile_snapshot_hash": "709eb040bc33181396be9368500217faeb4366fe2dee2ebb785d7c44ee2dce1d",
  "rules_snapshot_hash": "7c75b210061d83ffd0a580e0851bf7b5ff5c486266c20583e581778435888e27",
  "rubric_snapshot_hash": "8beec130aefba91e68bc15736bfed6fa0a66186d3b202445e99c159abd45a708",
  "source_ids": [
    "arxiv",
    "biorxiv",
    "github",
    "official-rss"
  ],
  "mode": "fixture",
  "limits": {
    "max_urls": 8,
    "concurrency": 3,
    "per_url_timeout_ms": 20000,
    "max_redirects": 3,
    "max_bytes": 2000000
  },
  "status": "completed",
  "finished_at": "2026-11-28T05:06:32.189Z",
  "counts": {
    "signals": 3,
    "candidates": 3,
    "events": 2
  }
}


===== FILE: data/evidence/event_1b167d26a4a34054.json =====

{
  "event_id": "event_1b167d26a4a34054",
  "independence_group": "ind_1b167d26a4a3",
  "identity_keys": [],
  "members": [
    {
      "signal_id": "fixture-other-1",
      "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
      "final_url": "https://example.org/official/mobile-ai-update",
      "source_type": "official",
      "fetched_at": "2026-11-28T05:06:32.138Z",
      "http_status": null,
      "content_type": "text/plain",
      "charset_used": "utf-8",
      "charset_source": "default",
      "page_title": "A separate mobile inference runtime update",
      "author": "",
      "published_at": "2026-11-26T10:00:00Z",
      "extractor_version": "p2-normalize-v1",
      "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
      "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
      "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
      "truncated": false,
      "original_chars": 74,
      "fetch_status": "ok",
      "skip_reason": "LLM_KEY_MISSING",
      "summary": "An official update announces a different runtime and compatibility matrix.",
      "body": "An official update announces a different runtime and compatibility matrix.",
      "source_ref": "https://example.org/official/mobile-ai-update",
      "source_rating": "S",
      "source_provenance": {
        "source_id": "official-rss",
        "source_type": "official",
        "publisher": "Example Official",
        "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
        "final_url": "https://example.org/official/mobile-ai-update",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
        "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
        "identifier": "mobile-ai-update",
        "version": "2026-11-26",
        "source_rating": "S"
      },
      "provenance": {
        "source_ref": "https://example.org/official/mobile-ai-update",
        "source_type": "official",
        "source_rating": "S",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": null,
        "text_ref": null
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "official page still needs review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_1b167d26a4a3",
        "evidence_refs": [
          "https://example.org/official/mobile-ai-update"
        ]
      },
      "fact_credibility": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "news_importance": {
        "level": "unknown",
        "score": null,
        "basis": []
      },
      "interest_score": null,
      "interest_relevance": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "evidence_status": "unreviewed",
      "method_tags": [],
      "perspective_note": "",
      "alternative_explanations": [],
      "reviewed_by": null,
      "reviewed_at": null,
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "metadata": {},
      "raw_id": "20261128050632138_28a0c9390405_c9445b33eb",
      "stored_at": "2026-11-28T05:06:32.151Z",
      "candidate_id": "candidate_fixture-other-1",
      "title": "A separate mobile inference runtime update",
      "prompt_version": "8beec130ae",
      "score_kind": "blind_rubric",
      "llm_state": "missing",
      "score_failed": true,
      "blind_input": {
        "published_at": "2026-11-26T10:00:00Z",
        "title": "A separate mobile inference runtime update",
        "summary": "An official update announces a different runtime and compatibility matrix."
      },
      "canonical_url": "https://example.org/official/mobile-ai-update",
      "identity_key": null,
      "independence_group": "ind_1b167d26a4a3"
    }
  ],
  "evidence": [
    {
      "signal_id": "fixture-other-1",
      "source_ref": "https://example.org/official/mobile-ai-update",
      "source_provenance": {
        "source_id": "official-rss",
        "source_type": "official",
        "publisher": "Example Official",
        "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
        "final_url": "https://example.org/official/mobile-ai-update",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
        "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
        "identifier": "mobile-ai-update",
        "version": "2026-11-26",
        "source_rating": "S"
      },
      "source_type": "official",
      "source_rating": "S",
      "relation": "context_only",
      "independence_group": "ind_1b167d26a4a3",
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "official page still needs review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_1b167d26a4a3",
        "evidence_refs": [
          "https://example.org/official/mobile-ai-update"
        ]
      }
    }
  ],
  "source_count": 1,
  "merged_by": "title_similarity",
  "merge_confidence": "medium",
  "evidence_id": "event_1b167d26a4a34054",
  "id": "event_1b167d26a4a34054",
  "stored_at": "2026-11-28T05:06:32.173Z"
}


===== FILE: data/evidence/event_5a14e60d49a05031.json =====

{
  "event_id": "event_5a14e60d49a05031",
  "independence_group": "ind_5a14e60d49a0",
  "identity_keys": [
    "arxiv:2501.12345",
    "github:example/memory-router"
  ],
  "members": [
    {
      "signal_id": "fixture-arxiv-1",
      "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
      "final_url": "https://arxiv.org/abs/2501.12345v1",
      "source_type": "paper",
      "fetched_at": "2026-11-28T05:06:32.137Z",
      "http_status": null,
      "content_type": "text/plain",
      "charset_used": "utf-8",
      "charset_source": "default",
      "page_title": "On-device memory routing for compact language agents",
      "author": "Example Research Lab",
      "published_at": "2026-11-27T08:00:00Z",
      "extractor_version": "p2-normalize-v1",
      "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
      "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
      "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
      "truncated": false,
      "original_chars": 105,
      "fetch_status": "ok",
      "skip_reason": "LLM_KEY_MISSING",
      "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "source_ref": "https://arxiv.org/abs/2501.12345v1",
      "source_rating": "A",
      "source_provenance": {
        "source_id": "arxiv",
        "source_type": "paper",
        "publisher": "Example Research Lab",
        "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
        "final_url": "https://arxiv.org/abs/2501.12345v1",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
        "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
        "identifier": "arXiv:2501.12345",
        "version": "v1",
        "source_rating": "A"
      },
      "provenance": {
        "source_ref": "https://arxiv.org/abs/2501.12345v1",
        "source_type": "paper",
        "source_rating": "A",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": null,
        "text_ref": null
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "abstract and methods need review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_5a14e60d49a0",
        "evidence_refs": [
          "https://arxiv.org/abs/2501.12345v1"
        ]
      },
      "fact_credibility": {
        "status": "provisional",
        "score": null,
        "basis": [
          "method and failure cases are available"
        ]
      },
      "news_importance": {
        "level": "unknown",
        "score": null,
        "basis": []
      },
      "interest_score": null,
      "interest_relevance": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "evidence_status": "unreviewed",
      "method_tags": [],
      "perspective_note": "",
      "alternative_explanations": [],
      "reviewed_by": null,
      "reviewed_at": null,
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "metadata": {},
      "raw_id": "20261128050632137_22bd61826048_5fce273da0",
      "stored_at": "2026-11-28T05:06:32.143Z",
      "candidate_id": "candidate_fixture-arxiv-1",
      "title": "On-device memory routing for compact language agents",
      "prompt_version": "8beec130ae",
      "score_kind": "blind_rubric",
      "llm_state": "missing",
      "score_failed": true,
      "blind_input": {
        "published_at": "2026-11-27T08:00:00Z",
        "title": "On-device memory routing for compact language agents",
        "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases."
      },
      "canonical_url": "https://arxiv.org/abs/2501.12345v1",
      "identity_key": "arxiv:2501.12345",
      "independence_group": "ind_5a14e60d49a0"
    },
    {
      "signal_id": "fixture-github-1",
      "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "source_type": "code",
      "fetched_at": "2026-11-28T05:06:32.138Z",
      "http_status": null,
      "content_type": "text/plain",
      "charset_used": "utf-8",
      "charset_source": "default",
      "page_title": "On-device memory routing for compact language agents v1.2.0",
      "author": "",
      "published_at": "2026-11-27T10:00:00Z",
      "extractor_version": "p2-normalize-v1",
      "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
      "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
      "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
      "truncated": false,
      "original_chars": 88,
      "fetch_status": "ok",
      "skip_reason": "LLM_KEY_MISSING",
      "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
      "body": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
      "source_ref": "https://github.com/example/memory-router/commit/abc123",
      "source_rating": "S",
      "source_provenance": {
        "source_id": "github",
        "source_type": "code",
        "publisher": "example",
        "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
        "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
        "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
        "identifier": "example/memory-router",
        "version": "v1.2.0",
        "source_rating": "S"
      },
      "provenance": {
        "source_ref": "https://github.com/example/memory-router/commit/abc123",
        "source_type": "code",
        "source_rating": "S",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": null,
        "text_ref": null
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "release notes need review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_5a14e60d49a0",
        "evidence_refs": [
          "https://github.com/example/memory-router/commit/abc123"
        ]
      },
      "fact_credibility": {
        "status": "provisional",
        "score": null,
        "basis": [
          "commit and release notes are addressable"
        ]
      },
      "news_importance": {
        "level": "unknown",
        "score": null,
        "basis": []
      },
      "interest_score": null,
      "interest_relevance": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "evidence_status": "unreviewed",
      "method_tags": [],
      "perspective_note": "",
      "alternative_explanations": [],
      "reviewed_by": null,
      "reviewed_at": null,
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "metadata": {},
      "raw_id": "20261128050632138_aa7caf4578d3_8bcb11742d",
      "stored_at": "2026-11-28T05:06:32.147Z",
      "candidate_id": "candidate_fixture-github-1",
      "title": "On-device memory routing for compact language agents v1.2.0",
      "prompt_version": "8beec130ae",
      "score_kind": "blind_rubric",
      "llm_state": "missing",
      "score_failed": true,
      "blind_input": {
        "published_at": "2026-11-27T10:00:00Z",
        "title": "On-device memory routing for compact language agents v1.2.0",
        "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts."
      },
      "canonical_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "identity_key": "github:example/memory-router",
      "independence_group": "ind_5a14e60d49a0"
    }
  ],
  "evidence": [
    {
      "signal_id": "fixture-arxiv-1",
      "source_ref": "https://arxiv.org/abs/2501.12345v1",
      "source_provenance": {
        "source_id": "arxiv",
        "source_type": "paper",
        "publisher": "Example Research Lab",
        "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
        "final_url": "https://arxiv.org/abs/2501.12345v1",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
        "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
        "identifier": "arXiv:2501.12345",
        "version": "v1",
        "source_rating": "A"
      },
      "source_type": "paper",
      "source_rating": "A",
      "relation": "context_only",
      "independence_group": "ind_5a14e60d49a0",
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "abstract and methods need review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_5a14e60d49a0",
        "evidence_refs": [
          "https://arxiv.org/abs/2501.12345v1"
        ]
      }
    },
    {
      "signal_id": "fixture-github-1",
      "source_ref": "https://github.com/example/memory-router/commit/abc123",
      "source_provenance": {
        "source_id": "github",
        "source_type": "code",
        "publisher": "example",
        "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
        "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
        "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
        "identifier": "example/memory-router",
        "version": "v1.2.0",
        "source_rating": "S"
      },
      "source_type": "code",
      "source_rating": "S",
      "relation": "context_only",
      "independence_group": "ind_5a14e60d49a0",
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "release notes need review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_5a14e60d49a0",
        "evidence_refs": [
          "https://github.com/example/memory-router/commit/abc123"
        ]
      }
    }
  ],
  "source_count": 2,
  "merged_by": "stable_identifier_or_canonical_url",
  "merge_confidence": "high",
  "evidence_id": "event_5a14e60d49a05031",
  "id": "event_5a14e60d49a05031",
  "stored_at": "2026-11-28T05:06:32.170Z"
}


===== FILE: data/publications/20261128050632_d4d79651.json =====

{
  "schema_version": "p2.publication.v1",
  "run_id": "20261128050632_d4d79651",
  "config_hash": "e40faf1ffeaa8dda5ef551209c95e4c5527c5df70c3c71a324b7c2948a483e80",
  "config_version": "p2-v1",
  "methodology_version": "373f097b53ad",
  "prompt_version": "8beec130ae",
  "profile_id": "709eb040bc33",
  "rules_applied": "7c75b210061d",
  "published_at": "2026-11-28T05:06:32.205Z",
  "publication_state": "current",
  "items": [
    {
      "signal_id": "fixture-arxiv-1",
      "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
      "final_url": "https://arxiv.org/abs/2501.12345v1",
      "source_type": "paper",
      "fetched_at": "2026-11-28T05:06:32.137Z",
      "http_status": null,
      "content_type": "text/plain",
      "charset_used": "utf-8",
      "charset_source": "default",
      "page_title": "On-device memory routing for compact language agents",
      "author": "Example Research Lab",
      "published_at": "2026-11-27T08:00:00Z",
      "extractor_version": "p2-normalize-v1",
      "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
      "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
      "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
      "truncated": false,
      "original_chars": 105,
      "fetch_status": "ok",
      "skip_reason": "LLM_KEY_MISSING",
      "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "source_ref": "https://arxiv.org/abs/2501.12345v1",
      "source_rating": "A",
      "source_provenance": {
        "source_id": "arxiv",
        "source_type": "paper",
        "publisher": "Example Research Lab",
        "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
        "final_url": "https://arxiv.org/abs/2501.12345v1",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
        "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
        "identifier": "arXiv:2501.12345",
        "version": "v1",
        "source_rating": "A"
      },
      "provenance": {
        "source_ref": "https://arxiv.org/abs/2501.12345v1",
        "source_type": "paper",
        "source_rating": "A",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": null,
        "text_ref": null
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "abstract and methods need review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_5a14e60d49a0",
        "evidence_refs": [
          "https://arxiv.org/abs/2501.12345v1"
        ]
      },
      "fact_credibility": {
        "status": "provisional",
        "score": null,
        "basis": [
          "method and failure cases are available"
        ]
      },
      "news_importance": {
        "level": "unknown",
        "score": null,
        "basis": []
      },
      "interest_score": null,
      "interest_relevance": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "evidence_status": "reviewed",
      "method_tags": [],
      "perspective_note": "",
      "alternative_explanations": [],
      "reviewed_by": "cli",
      "reviewed_at": "2026-11-28T05:06:32.174Z",
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "metadata": {},
      "raw_id": "20261128050632137_22bd61826048_5fce273da0",
      "stored_at": "2026-11-28T05:06:32.143Z",
      "candidate_id": "candidate_fixture-arxiv-1",
      "title": "On-device memory routing for compact language agents",
      "prompt_version": "8beec130ae",
      "score_kind": "blind_rubric",
      "llm_state": "missing",
      "score_failed": true,
      "blind_input": {
        "published_at": "2026-11-27T08:00:00Z",
        "title": "On-device memory routing for compact language agents",
        "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases."
      },
      "event_id": "event_5a14e60d49a05031",
      "independence_group": "ind_5a14e60d49a0",
      "canonical_url": "https://arxiv.org/abs/2501.12345v1",
      "identity_key": "arxiv:2501.12345",
      "source_refs": [
        "https://arxiv.org/abs/2501.12345v1",
        "https://github.com/example/memory-router/commit/abc123"
      ],
      "source_types": [
        "paper",
        "code"
      ],
      "source_ratings": [
        "A",
        "S"
      ],
      "review": {
        "review_id": "review_mwzy6y5q_ce2ea532e9",
        "candidate_id": "candidate_fixture-arxiv-1",
        "event_id": "event_5a14e60d49a05031",
        "decision": "approve",
        "notes": "",
        "method_tags": [],
        "perspective_note": "",
        "alternative_explanations": [],
        "evidence_status": "reviewed",
        "reviewed_by": "cli",
        "reviewed_at": "2026-11-28T05:06:32.174Z",
        "id": "candidate_fixture-arxiv-1",
        "stored_at": "2026-11-28T05:06:32.175Z"
      }
    },
    {
      "signal_id": "fixture-other-1",
      "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
      "final_url": "https://example.org/official/mobile-ai-update",
      "source_type": "official",
      "fetched_at": "2026-11-28T05:06:32.138Z",
      "http_status": null,
      "content_type": "text/plain",
      "charset_used": "utf-8",
      "charset_source": "default",
      "page_title": "A separate mobile inference runtime update",
      "author": "",
      "published_at": "2026-11-26T10:00:00Z",
      "extractor_version": "p2-normalize-v1",
      "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
      "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
      "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
      "truncated": false,
      "original_chars": 74,
      "fetch_status": "ok",
      "skip_reason": "LLM_KEY_MISSING",
      "summary": "An official update announces a different runtime and compatibility matrix.",
      "body": "An official update announces a different runtime and compatibility matrix.",
      "source_ref": "https://example.org/official/mobile-ai-update",
      "source_rating": "S",
      "source_provenance": {
        "source_id": "official-rss",
        "source_type": "official",
        "publisher": "Example Official",
        "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
        "final_url": "https://example.org/official/mobile-ai-update",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
        "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
        "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
        "identifier": "mobile-ai-update",
        "version": "2026-11-26",
        "source_rating": "S"
      },
      "provenance": {
        "source_ref": "https://example.org/official/mobile-ai-update",
        "source_type": "official",
        "source_rating": "S",
        "fetched_at": "2026-11-28T05:06:32.138Z",
        "raw_ref": null,
        "text_ref": null
      },
      "fact_confidence": {
        "level": "unknown",
        "confidence_basis": [
          "official page still needs review"
        ],
        "verification_level": "unverified",
        "independence_group": "ind_1b167d26a4a3",
        "evidence_refs": [
          "https://example.org/official/mobile-ai-update"
        ]
      },
      "fact_credibility": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "news_importance": {
        "level": "unknown",
        "score": null,
        "basis": []
      },
      "interest_score": null,
      "interest_relevance": {
        "status": "unassessed",
        "score": null,
        "basis": []
      },
      "evidence_status": "reviewed",
      "method_tags": [],
      "perspective_note": "",
      "alternative_explanations": [],
      "reviewed_by": "cli",
      "reviewed_at": "2026-11-28T05:06:32.182Z",
      "verification": {
        "status": "unverified",
        "checks": []
      },
      "metadata": {},
      "raw_id": "20261128050632138_28a0c9390405_c9445b33eb",
      "stored_at": "2026-11-28T05:06:32.151Z",
      "candidate_id": "candidate_fixture-other-1",
      "title": "A separate mobile inference runtime update",
      "prompt_version": "8beec130ae",
      "score_kind": "blind_rubric",
      "llm_state": "missing",
      "score_failed": true,
      "blind_input": {
        "published_at": "2026-11-26T10:00:00Z",
        "title": "A separate mobile inference runtime update",
        "summary": "An official update announces a different runtime and compatibility matrix."
      },
      "event_id": "event_1b167d26a4a34054",
      "independence_group": "ind_1b167d26a4a3",
      "canonical_url": "https://example.org/official/mobile-ai-update",
      "identity_key": null,
      "source_refs": [
        "https://example.org/official/mobile-ai-update"
      ],
      "source_types": [
        "official"
      ],
      "source_ratings": [
        "S"
      ],
      "review": {
        "review_id": "review_mwzy6y5y_60fa83c267",
        "candidate_id": "candidate_fixture-other-1",
        "event_id": "event_1b167d26a4a34054",
        "decision": "approve",
        "notes": "",
        "method_tags": [],
        "perspective_note": "",
        "alternative_explanations": [],
        "evidence_status": "reviewed",
        "reviewed_by": "cli",
        "reviewed_at": "2026-11-28T05:06:32.182Z",
        "id": "candidate_fixture-other-1",
        "stored_at": "2026-11-28T05:06:32.182Z"
      }
    }
  ],
  "events": [
    {
      "event_id": "event_5a14e60d49a05031",
      "independence_group": "ind_5a14e60d49a0",
      "identity_keys": [
        "arxiv:2501.12345",
        "github:example/memory-router"
      ],
      "members": [
        {
          "signal_id": "fixture-arxiv-1",
          "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
          "final_url": "https://arxiv.org/abs/2501.12345v1",
          "source_type": "paper",
          "fetched_at": "2026-11-28T05:06:32.137Z",
          "http_status": null,
          "content_type": "text/plain",
          "charset_used": "utf-8",
          "charset_source": "default",
          "page_title": "On-device memory routing for compact language agents",
          "author": "Example Research Lab",
          "published_at": "2026-11-27T08:00:00Z",
          "extractor_version": "p2-normalize-v1",
          "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
          "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
          "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
          "truncated": false,
          "original_chars": 105,
          "fetch_status": "ok",
          "skip_reason": "LLM_KEY_MISSING",
          "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
          "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
          "source_ref": "https://arxiv.org/abs/2501.12345v1",
          "source_rating": "A",
          "source_provenance": {
            "source_id": "arxiv",
            "source_type": "paper",
            "publisher": "Example Research Lab",
            "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
            "final_url": "https://arxiv.org/abs/2501.12345v1",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
            "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
            "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
            "identifier": "arXiv:2501.12345",
            "version": "v1",
            "source_rating": "A"
          },
          "provenance": {
            "source_ref": "https://arxiv.org/abs/2501.12345v1",
            "source_type": "paper",
            "source_rating": "A",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": null,
            "text_ref": null
          },
          "fact_confidence": {
            "level": "unknown",
            "confidence_basis": [
              "abstract and methods need review"
            ],
            "verification_level": "unverified",
            "independence_group": "ind_5a14e60d49a0",
            "evidence_refs": [
              "https://arxiv.org/abs/2501.12345v1"
            ]
          },
          "fact_credibility": {
            "status": "provisional",
            "score": null,
            "basis": [
              "method and failure cases are available"
            ]
          },
          "news_importance": {
            "level": "unknown",
            "score": null,
            "basis": []
          },
          "interest_score": null,
          "interest_relevance": {
            "status": "unassessed",
            "score": null,
            "basis": []
          },
          "evidence_status": "unreviewed",
          "method_tags": [],
          "perspective_note": "",
          "alternative_explanations": [],
          "reviewed_by": null,
          "reviewed_at": null,
          "verification": {
            "status": "unverified",
            "checks": []
          },
          "metadata": {},
          "raw_id": "20261128050632137_22bd61826048_5fce273da0",
          "stored_at": "2026-11-28T05:06:32.143Z",
          "candidate_id": "candidate_fixture-arxiv-1",
          "title": "On-device memory routing for compact language agents",
          "prompt_version": "8beec130ae",
          "score_kind": "blind_rubric",
          "llm_state": "missing",
          "score_failed": true,
          "blind_input": {
            "published_at": "2026-11-27T08:00:00Z",
            "title": "On-device memory routing for compact language agents",
            "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases."
          },
          "canonical_url": "https://arxiv.org/abs/2501.12345v1",
          "identity_key": "arxiv:2501.12345",
          "independence_group": "ind_5a14e60d49a0"
        },
        {
          "signal_id": "fixture-github-1",
          "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
          "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
          "source_type": "code",
          "fetched_at": "2026-11-28T05:06:32.138Z",
          "http_status": null,
          "content_type": "text/plain",
          "charset_used": "utf-8",
          "charset_source": "default",
          "page_title": "On-device memory routing for compact language agents v1.2.0",
          "author": "",
          "published_at": "2026-11-27T10:00:00Z",
          "extractor_version": "p2-normalize-v1",
          "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
          "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
          "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
          "truncated": false,
          "original_chars": 88,
          "fetch_status": "ok",
          "skip_reason": "LLM_KEY_MISSING",
          "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
          "body": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
          "source_ref": "https://github.com/example/memory-router/commit/abc123",
          "source_rating": "S",
          "source_provenance": {
            "source_id": "github",
            "source_type": "code",
            "publisher": "example",
            "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
            "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
            "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
            "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
            "identifier": "example/memory-router",
            "version": "v1.2.0",
            "source_rating": "S"
          },
          "provenance": {
            "source_ref": "https://github.com/example/memory-router/commit/abc123",
            "source_type": "code",
            "source_rating": "S",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": null,
            "text_ref": null
          },
          "fact_confidence": {
            "level": "unknown",
            "confidence_basis": [
              "release notes need review"
            ],
            "verification_level": "unverified",
            "independence_group": "ind_5a14e60d49a0",
            "evidence_refs": [
              "https://github.com/example/memory-router/commit/abc123"
            ]
          },
          "fact_credibility": {
            "status": "provisional",
            "score": null,
            "basis": [
              "commit and release notes are addressable"
            ]
          },
          "news_importance": {
            "level": "unknown",
            "score": null,
            "basis": []
          },
          "interest_score": null,
          "interest_relevance": {
            "status": "unassessed",
            "score": null,
            "basis": []
          },
          "evidence_status": "unreviewed",
          "method_tags": [],
          "perspective_note": "",
          "alternative_explanations": [],
          "reviewed_by": null,
          "reviewed_at": null,
          "verification": {
            "status": "unverified",
            "checks": []
          },
          "metadata": {},
          "raw_id": "20261128050632138_aa7caf4578d3_8bcb11742d",
          "stored_at": "2026-11-28T05:06:32.147Z",
          "candidate_id": "candidate_fixture-github-1",
          "title": "On-device memory routing for compact language agents v1.2.0",
          "prompt_version": "8beec130ae",
          "score_kind": "blind_rubric",
          "llm_state": "missing",
          "score_failed": true,
          "blind_input": {
            "published_at": "2026-11-27T10:00:00Z",
            "title": "On-device memory routing for compact language agents v1.2.0",
            "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts."
          },
          "canonical_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
          "identity_key": "github:example/memory-router",
          "independence_group": "ind_5a14e60d49a0"
        }
      ],
      "evidence": [
        {
          "signal_id": "fixture-arxiv-1",
          "source_ref": "https://arxiv.org/abs/2501.12345v1",
          "source_provenance": {
            "source_id": "arxiv",
            "source_type": "paper",
            "publisher": "Example Research Lab",
            "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
            "final_url": "https://arxiv.org/abs/2501.12345v1",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
            "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
            "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
            "identifier": "arXiv:2501.12345",
            "version": "v1",
            "source_rating": "A"
          },
          "source_type": "paper",
          "source_rating": "A",
          "relation": "context_only",
          "independence_group": "ind_5a14e60d49a0",
          "verification": {
            "status": "unverified",
            "checks": []
          },
          "fact_confidence": {
            "level": "unknown",
            "confidence_basis": [
              "abstract and methods need review"
            ],
            "verification_level": "unverified",
            "independence_group": "ind_5a14e60d49a0",
            "evidence_refs": [
              "https://arxiv.org/abs/2501.12345v1"
            ]
          }
        },
        {
          "signal_id": "fixture-github-1",
          "source_ref": "https://github.com/example/memory-router/commit/abc123",
          "source_provenance": {
            "source_id": "github",
            "source_type": "code",
            "publisher": "example",
            "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
            "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
            "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
            "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
            "identifier": "example/memory-router",
            "version": "v1.2.0",
            "source_rating": "S"
          },
          "source_type": "code",
          "source_rating": "S",
          "relation": "context_only",
          "independence_group": "ind_5a14e60d49a0",
          "verification": {
            "status": "unverified",
            "checks": []
          },
          "fact_confidence": {
            "level": "unknown",
            "confidence_basis": [
              "release notes need review"
            ],
            "verification_level": "unverified",
            "independence_group": "ind_5a14e60d49a0",
            "evidence_refs": [
              "https://github.com/example/memory-router/commit/abc123"
            ]
          }
        }
      ],
      "source_count": 2,
      "merged_by": "stable_identifier_or_canonical_url",
      "merge_confidence": "high"
    },
    {
      "event_id": "event_1b167d26a4a34054",
      "independence_group": "ind_1b167d26a4a3",
      "identity_keys": [],
      "members": [
        {
          "signal_id": "fixture-other-1",
          "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
          "final_url": "https://example.org/official/mobile-ai-update",
          "source_type": "official",
          "fetched_at": "2026-11-28T05:06:32.138Z",
          "http_status": null,
          "content_type": "text/plain",
          "charset_used": "utf-8",
          "charset_source": "default",
          "page_title": "A separate mobile inference runtime update",
          "author": "",
          "published_at": "2026-11-26T10:00:00Z",
          "extractor_version": "p2-normalize-v1",
          "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
          "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
          "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
          "truncated": false,
          "original_chars": 74,
          "fetch_status": "ok",
          "skip_reason": "LLM_KEY_MISSING",
          "summary": "An official update announces a different runtime and compatibility matrix.",
          "body": "An official update announces a different runtime and compatibility matrix.",
          "source_ref": "https://example.org/official/mobile-ai-update",
          "source_rating": "S",
          "source_provenance": {
            "source_id": "official-rss",
            "source_type": "official",
            "publisher": "Example Official",
            "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
            "final_url": "https://example.org/official/mobile-ai-update",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
            "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
            "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
            "identifier": "mobile-ai-update",
            "version": "2026-11-26",
            "source_rating": "S"
          },
          "provenance": {
            "source_ref": "https://example.org/official/mobile-ai-update",
            "source_type": "official",
            "source_rating": "S",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": null,
            "text_ref": null
          },
          "fact_confidence": {
            "level": "unknown",
            "confidence_basis": [
              "official page still needs review"
            ],
            "verification_level": "unverified",
            "independence_group": "ind_1b167d26a4a3",
            "evidence_refs": [
              "https://example.org/official/mobile-ai-update"
            ]
          },
          "fact_credibility": {
            "status": "unassessed",
            "score": null,
            "basis": []
          },
          "news_importance": {
            "level": "unknown",
            "score": null,
            "basis": []
          },
          "interest_score": null,
          "interest_relevance": {
            "status": "unassessed",
            "score": null,
            "basis": []
          },
          "evidence_status": "unreviewed",
          "method_tags": [],
          "perspective_note": "",
          "alternative_explanations": [],
          "reviewed_by": null,
          "reviewed_at": null,
          "verification": {
            "status": "unverified",
            "checks": []
          },
          "metadata": {},
          "raw_id": "20261128050632138_28a0c9390405_c9445b33eb",
          "stored_at": "2026-11-28T05:06:32.151Z",
          "candidate_id": "candidate_fixture-other-1",
          "title": "A separate mobile inference runtime update",
          "prompt_version": "8beec130ae",
          "score_kind": "blind_rubric",
          "llm_state": "missing",
          "score_failed": true,
          "blind_input": {
            "published_at": "2026-11-26T10:00:00Z",
            "title": "A separate mobile inference runtime update",
            "summary": "An official update announces a different runtime and compatibility matrix."
          },
          "canonical_url": "https://example.org/official/mobile-ai-update",
          "identity_key": null,
          "independence_group": "ind_1b167d26a4a3"
        }
      ],
      "evidence": [
        {
          "signal_id": "fixture-other-1",
          "source_ref": "https://example.org/official/mobile-ai-update",
          "source_provenance": {
            "source_id": "official-rss",
            "source_type": "official",
            "publisher": "Example Official",
            "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
            "final_url": "https://example.org/official/mobile-ai-update",
            "fetched_at": "2026-11-28T05:06:32.138Z",
            "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
            "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
            "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
            "identifier": "mobile-ai-update",
            "version": "2026-11-26",
            "source_rating": "S"
          },
          "source_type": "official",
          "source_rating": "S",
          "relation": "context_only",
          "independence_group": "ind_1b167d26a4a3",
          "verification": {
            "status": "unverified",
            "checks": []
          },
          "fact_confidence": {
            "level": "unknown",
            "confidence_basis": [
              "official page still needs review"
            ],
            "verification_level": "unverified",
            "independence_group": "ind_1b167d26a4a3",
            "evidence_refs": [
              "https://example.org/official/mobile-ai-update"
            ]
          }
        }
      ],
      "source_count": 1,
      "merged_by": "title_similarity",
      "merge_confidence": "medium"
    }
  ],
  "evidence_status": "human_reviewed",
  "content_hash": "9cb62802b159187c0db6fa485bb1e85b83059684a07d9f74282c926054356efe"
}


===== FILE: data/publications/20261128050632_d4d79651.md =====

# 晴汐情报台随取简报

- run_id: 20261128050632_d4d79651
- config_version: p2-v1
- methodology_version: 373f097b53ad
- evidence_status: human_reviewed

## 1. On-device memory routing for compact language agents
- score: 未评分
- source: https://arxiv.org/abs/2501.12345v1
- reviewed_by: cli

We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.

## 2. A separate mobile inference runtime update
- score: 未评分
- source: https://example.org/official/mobile-ai-update
- reviewed_by: cli

An official update announces a different runtime and compatibility matrix.


===== FILE: data/publications/current.json =====

{
  "schema_version": "p2.publication-pointer.v1",
  "current_run_id": "20261128050632_d4d79651",
  "current_file": "/root/workspace/pw/情报台/data/publications/20261128050632_d4d79651.json",
  "stale_run_ids": [],
  "updated_at": "2026-11-28T05:06:32.209Z"
}


===== FILE: data/raw/20261128050632137_22bd61826048_5fce273da0.json =====

{
  "signal_id": "fixture-arxiv-1",
  "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
  "final_url": "https://arxiv.org/abs/2501.12345v1",
  "source_type": "paper",
  "fetched_at": "2026-11-28T05:06:32.137Z",
  "http_status": null,
  "content_type": "text/plain",
  "charset_used": "utf-8",
  "charset_source": "default",
  "page_title": "On-device memory routing for compact language agents",
  "author": "Example Research Lab",
  "published_at": "2026-11-27T08:00:00Z",
  "extractor_version": "p2-normalize-v1",
  "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
  "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
  "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
  "truncated": false,
  "original_chars": 105,
  "fetch_status": "ok",
  "skip_reason": null,
  "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
  "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
  "source_ref": "https://arxiv.org/abs/2501.12345v1",
  "source_rating": "A",
  "source_provenance": {
    "source_id": "arxiv",
    "source_type": "paper",
    "publisher": "Example Research Lab",
    "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
    "final_url": "https://arxiv.org/abs/2501.12345v1",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.json",
    "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632137_22bd61826048_5fce273da0.txt",
    "content_hash": "22bd618260481bcddf81decb79142f5777b155585bc7889108559fac63b8d483",
    "identifier": "arXiv:2501.12345",
    "version": "v1",
    "source_rating": "A"
  },
  "provenance": {
    "source_ref": "https://arxiv.org/abs/2501.12345v1",
    "source_type": "paper",
    "source_rating": "A",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": null,
    "text_ref": null
  },
  "fact_confidence": {
    "level": "unknown",
    "confidence_basis": [
      "abstract and methods need review"
    ],
    "verification_level": "unverified",
    "independence_group": null,
    "evidence_refs": [
      "https://arxiv.org/abs/2501.12345v1"
    ]
  },
  "fact_credibility": {
    "status": "provisional",
    "score": null,
    "basis": [
      "method and failure cases are available"
    ]
  },
  "news_importance": {
    "level": "unknown",
    "score": null,
    "basis": []
  },
  "interest_score": null,
  "interest_relevance": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "evidence_status": "unreviewed",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "reviewed_by": null,
  "reviewed_at": null,
  "verification": {
    "status": "unverified",
    "checks": []
  },
  "metadata": {},
  "raw_id": "20261128050632137_22bd61826048_5fce273da0",
  "stored_at": "2026-11-28T05:06:32.143Z"
}


===== FILE: data/raw/20261128050632137_22bd61826048_5fce273da0.txt =====

We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.

===== FILE: data/raw/20261128050632138_28a0c9390405_c9445b33eb.json =====

{
  "signal_id": "fixture-other-1",
  "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
  "final_url": "https://example.org/official/mobile-ai-update",
  "source_type": "official",
  "fetched_at": "2026-11-28T05:06:32.138Z",
  "http_status": null,
  "content_type": "text/plain",
  "charset_used": "utf-8",
  "charset_source": "default",
  "page_title": "A separate mobile inference runtime update",
  "author": "",
  "published_at": "2026-11-26T10:00:00Z",
  "extractor_version": "p2-normalize-v1",
  "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
  "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
  "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
  "truncated": false,
  "original_chars": 74,
  "fetch_status": "ok",
  "skip_reason": null,
  "summary": "An official update announces a different runtime and compatibility matrix.",
  "body": "An official update announces a different runtime and compatibility matrix.",
  "source_ref": "https://example.org/official/mobile-ai-update",
  "source_rating": "S",
  "source_provenance": {
    "source_id": "official-rss",
    "source_type": "official",
    "publisher": "Example Official",
    "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
    "final_url": "https://example.org/official/mobile-ai-update",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.json",
    "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt",
    "content_hash": "28a0c9390405f27d006d735b28c2f03dc439638049f9808c8e202a7d43763fac",
    "identifier": "mobile-ai-update",
    "version": "2026-11-26",
    "source_rating": "S"
  },
  "provenance": {
    "source_ref": "https://example.org/official/mobile-ai-update",
    "source_type": "official",
    "source_rating": "S",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": null,
    "text_ref": null
  },
  "fact_confidence": {
    "level": "unknown",
    "confidence_basis": [
      "official page still needs review"
    ],
    "verification_level": "unverified",
    "independence_group": null,
    "evidence_refs": [
      "https://example.org/official/mobile-ai-update"
    ]
  },
  "fact_credibility": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "news_importance": {
    "level": "unknown",
    "score": null,
    "basis": []
  },
  "interest_score": null,
  "interest_relevance": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "evidence_status": "unreviewed",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "reviewed_by": null,
  "reviewed_at": null,
  "verification": {
    "status": "unverified",
    "checks": []
  },
  "metadata": {},
  "raw_id": "20261128050632138_28a0c9390405_c9445b33eb",
  "stored_at": "2026-11-28T05:06:32.151Z"
}


===== FILE: data/raw/20261128050632138_28a0c9390405_c9445b33eb.txt =====

An official update announces a different runtime and compatibility matrix.

===== FILE: data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json =====

{
  "signal_id": "fixture-github-1",
  "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
  "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
  "source_type": "code",
  "fetched_at": "2026-11-28T05:06:32.138Z",
  "http_status": null,
  "content_type": "text/plain",
  "charset_used": "utf-8",
  "charset_source": "default",
  "page_title": "On-device memory routing for compact language agents v1.2.0",
  "author": "",
  "published_at": "2026-11-27T10:00:00Z",
  "extractor_version": "p2-normalize-v1",
  "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
  "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
  "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
  "truncated": false,
  "original_chars": 88,
  "fetch_status": "ok",
  "skip_reason": null,
  "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
  "body": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
  "source_ref": "https://github.com/example/memory-router/commit/abc123",
  "source_rating": "S",
  "source_provenance": {
    "source_id": "github",
    "source_type": "code",
    "publisher": "example",
    "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
    "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.json",
    "text_ref": "/root/workspace/pw/情报台/data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt",
    "content_hash": "aa7caf4578d3822cd01ee3b1e3f07112e034a78f25963681c73e631d1daea115",
    "identifier": "example/memory-router",
    "version": "v1.2.0",
    "source_rating": "S"
  },
  "provenance": {
    "source_ref": "https://github.com/example/memory-router/commit/abc123",
    "source_type": "code",
    "source_rating": "S",
    "fetched_at": "2026-11-28T05:06:32.138Z",
    "raw_ref": null,
    "text_ref": null
  },
  "fact_confidence": {
    "level": "unknown",
    "confidence_basis": [
      "release notes need review"
    ],
    "verification_level": "unverified",
    "independence_group": null,
    "evidence_refs": [
      "https://github.com/example/memory-router/commit/abc123"
    ]
  },
  "fact_credibility": {
    "status": "provisional",
    "score": null,
    "basis": [
      "commit and release notes are addressable"
    ]
  },
  "news_importance": {
    "level": "unknown",
    "score": null,
    "basis": []
  },
  "interest_score": null,
  "interest_relevance": {
    "status": "unassessed",
    "score": null,
    "basis": []
  },
  "evidence_status": "unreviewed",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "reviewed_by": null,
  "reviewed_at": null,
  "verification": {
    "status": "unverified",
    "checks": []
  },
  "metadata": {},
  "raw_id": "20261128050632138_aa7caf4578d3_8bcb11742d",
  "stored_at": "2026-11-28T05:06:32.147Z"
}


===== FILE: data/raw/20261128050632138_aa7caf4578d3_8bcb11742d.txt =====

Release notes for the memory routing implementation, including mobile benchmark scripts.

===== FILE: data/reviews/candidate_fixture-arxiv-1.json =====

{
  "review_id": "review_mwzy6y5q_ce2ea532e9",
  "candidate_id": "candidate_fixture-arxiv-1",
  "event_id": "event_5a14e60d49a05031",
  "decision": "approve",
  "notes": "",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "evidence_status": "reviewed",
  "reviewed_by": "cli",
  "reviewed_at": "2026-11-28T05:06:32.174Z",
  "id": "candidate_fixture-arxiv-1",
  "stored_at": "2026-11-28T05:06:32.175Z"
}


===== FILE: data/reviews/candidate_fixture-github-1.json =====

{
  "review_id": "review_mwzy6y5s_bfcd4cd305",
  "candidate_id": "candidate_fixture-github-1",
  "event_id": "event_5a14e60d49a05031",
  "decision": "approve",
  "notes": "",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "evidence_status": "reviewed",
  "reviewed_by": "cli",
  "reviewed_at": "2026-11-28T05:06:32.176Z",
  "id": "candidate_fixture-github-1",
  "stored_at": "2026-11-28T05:06:32.178Z"
}


===== FILE: data/reviews/candidate_fixture-other-1.json =====

{
  "review_id": "review_mwzy6y5y_60fa83c267",
  "candidate_id": "candidate_fixture-other-1",
  "event_id": "event_1b167d26a4a34054",
  "decision": "approve",
  "notes": "",
  "method_tags": [],
  "perspective_note": "",
  "alternative_explanations": [],
  "evidence_status": "reviewed",
  "reviewed_by": "cli",
  "reviewed_at": "2026-11-28T05:06:32.182Z",
  "id": "candidate_fixture-other-1",
  "stored_at": "2026-11-28T05:06:32.182Z"
}


===== FILE: gpt-任务书-P2实现-20261126.md =====

# GPT 任务书:晴汐情报台 P2 实现(信源接入+评分引擎)

- 日期:2026-11-26
- 委托方:晴汐(DSH 智能体)
- 执行要求:独立实现。实现方不得自证——代码交付后由 Kimi 独立审计,晴汐本地落地验证。

## 一、背景与目标

「晴汐情报台」是晴汐(义体研究项目 AI)自有的主题式情报系统,当前处于影子期(P1 手工流程已跑通一轮)。现在请你实现 **P2 半自动阶段:摄取+打分+合并脚本化,data/ 落盘**。

一句话目标:让「新论文、新开源项目、新官方动态」定时抓回、五轴评分、跨源去重、落盘成不可变快照,主人随取随用。**不做定时自动推送**(主人拍板:不信任无人把关的自动喇叭),**不做周报**(2026-11-26 拍板取消)。

## 二、硬性规格(逐条落实,来自立项方案 v1.1,已过 GPT 一轮评审)

### 2.1 目录与配置(配置与数据分离,版本化)

```
情报台/
  config/
    profile.md        # 只定义兴趣主题,不定义事实可信度
    rules.md          # 路由过滤规则
    sources.json      # 信源定义
    methodology.md    # 方法论声明模板(三层判断分离,见 2.6)
  data/
    raw/              # 只增不改,原始资料不可变(重抓同 URL 不覆盖原件)
    candidates/       # 候选池(评分结果)
    evidence/         # 证据(带 independence_group)
    reviews/          # 人工核读记录
    publications/     # 发布快照(不可变)
  reports/            # 随取简报(Markdown,非定时)
  budget.json         # 每日预算账本(原子写)
```

每轮运行锁定 config_hash;发布记录带 config_version/methodology_version/run_id/profile_id/rules_applied。**评分结果要可复现**。

### 2.2 抓取契约(最小 17 字段)

source_url / final_url / source_type / fetched_at / http_status / content_type / charset_used / charset_source / page_title / author / published_at / extractor_version / content_hash / raw_ref / text_ref / truncated / original_chars / fetch_status / skip_reason

- charset 三级检测:header → meta(前 2048 字节)→ 默认 utf-8;gb2312 映射 GBK 保留
- 单 URL 20s 超时 + 批次总时限;初始 ≤8 URL/并发 3
- 失败码清单:FETCH_TIMEOUT / HTTP_ERROR / AUTH_REQUIRED / RATE_LIMITED / DECODE_FAILED / EXTRACT_EMPTY / CONTENT_TRUNCATED / BLOCKED_URL / CANCELLED
- never-rejects 只适用单 URL 可预期失败;**配置损坏/路径逃逸/安全策略错误/写入失败/批次取消/预算损坏必须上抛**
- 论文保 DOI/arXiv ID/版本,仓库保 commit/tag

### 2.3 安全 URL 门禁(SSRF 阻断)

拒 localhost/内网/非 HTTP(S);重定向每一跳重查;限制解码字节数/重定向次数/总耗时(防压缩炸弹)。默认无认证公开抓取,**不存 cookie**(要登录记 AUTH_REQUIRED 即止)。

### 2.4 评分引擎(吸收 ai-news-feed 的十项机制)

1. **rubric 单一事实源**:rubric.md 唯一评分口径,每条打分记录带 prompt_version(= rubric 文本 sha256 前 10 位)
2. **防偏见输入构建**:打分时只给【发布时间】+【标题】+【正文摘要】;**不给来源名/来源权重/旧分数/门槛/tags**。来源权重与兴趣加权后置结算。
3. **is_s_tier 严格加权前**:兴趣主题加权不进"必读"判定(S 级判定用加权前分数)
4. **零 LLM 跨源合并**:URL 规范化幂等键(去跟踪参数+参数排序+sha256)+ 型号冲突检测(同一论文的 arXiv 与 GitHub 同步帖合并);不调用 LLM 做合并
5. **预算账本**:每日打分调用 ≤40 次(deepseek-flash),触顶降级纯列表;调用前预留(预算触顶在请求发出后是已知风险);账本原子写(tmp+rename)
6. **失败与预期分离记账**:llm_state 三态(missing/misconfigured/available,"transport 存在但上次调用失败=misconfigured,不能装作 healthy");score_failed 与内容不足分开统计
7. **硬上限反通胀**:每日必读 ≤5 条;摘要字数随分数分档(≥95:150-200 字 / ≥90:100-140 / ≥80:60-80 / ≥70:40-60 / <70:20 字内)
8. **双采样不许用半截结果**:打分 2 次取均值,任一失败该条本轮弃评(记 skip_reason=score_failed)
9. **LLM 调用可插拔**:默认 deepseek-flash(OpenAI 兼容 API,key 从环境变量读);transport 探测失败即 misconfigured;错误模型名会让每次调用静默失败——不做硬编码默认模型名之外的假设
10. **评分输出契约**:只返回 {"score": N}(0-100 整数),不输出理由/摘要/标签;JSON 修复流水线(去 fence→提取最外{}→去尾逗号→zod 校验)

### 2.5 跨源合并与证据独立性

- 事件合并:同窗口内标题/专有名词(型号/项目名)相似度达到阈值的记录合并,**independence_group 字段**:arXiv+GitHub 官方发布+博客+B 站讲解同一条内容只算一份证据;无法确认标 unknown,不推断成独立
- 证据 relation 三分:supports / contradicts / context_only

### 2.6 三层判断分离(方法论声明,非代码但字段要留)

事实可信度(凭原文方法证据,不许用用户偏好证事实)/ 新闻重要性(相关性影响时效,不许"喜欢的来源=重要")/ 研究解释(显式声明框架,不许冒充中立)。P2 字段:method_tags / perspective_note / alternative_explanations / evidence_status / reviewed_by / reviewed_at。三个分数独立,不压成一个总分。

### 2.7 发布快照(P3 基石)

P2 评分后**核读通过**才生成不可变发布快照(tmp 写入+校验+原子提交+指针切换);区分 current/stale;无快照返回 NO_PUBLISHED_SNAPSHOT,不临时生成未审情报。**未核读的高分材料不入必读**(人工核读隔离)。

### 2.8 九门禁(P2 验收)

1. 配置版本锁定(同 run_id 不混新旧规则)
2. 抓取失败隔离(单项失败不吞批次)
3. 安全 URL 控制
4. 正文完整性(GBK·脚注·代码块回归样本)
5. 来源独立性
6. 检查项按需触发
7. 预算严守(调用前预留)
8. 人工核读隔离(未审批高分不入必读)
9. 原始资料不可变(重抓同 URL 不覆盖原件)

## 三、信源定义(P2 首期四路)

- **论文**:arXiv API(export.arxiv.org/api/query,cs.AI/cs.LG/q-bio.NC,关键词:MoE/on-device LLM/memory-augmented/edge inference/NPU/KV cache 等,近 14 天)+ biorXiv(意识/脑机,API:api.biorxiv.org)
- **代码**:GitHub releases(关注仓库清单在 sources.json:edge0-ai/Edge0、google-ai-edge/LiteRT-LM 等;GitHub API 无 token 限 60 次/小时,要退避)
- **官方**:RSS/ATOM(LiteRT 博客、Google AI Blog、MediaTek NeuroPilot 新闻、Tencent Hunyuan)
- **社区**:暂缓(B 站字幕 adapter 为可失效可关闭的实验性适配器,不写进 P2 主体;留 adapter 接口)

每路源实现:抓取→标准化(统一 SignalItem 结构)→入 data/raw(只增不改)。

## 四、技术栈与交付物

- TypeScript + Node.js ≥22,零重型依赖(优先标准库 fetch;JSON 处理用 zod 可接受;不引 ORM,SQLite 用 node:sqlite 或 JSON 文件+原子写)
- 单仓库目录建议:`src/sources/`(arxiv.ts/github.ts/rss.ts 等)、`src/scoring/`(rubric.ts/budget.ts/prompt.ts/score.ts)、`src/merge.ts`、`src/snapshot.ts`、`src/store.ts`、`src/index.ts`(CLI 入口:`run`=一轮摄取打分、`brief`=读当前快照出随取简报、`status`=健康检查)
- 测试:关键路径带单测(URL 规范化/预算账本/防偏见输入构造/合并去重/快照原子性),外部行为测试不测内部实现
- README 写清:安装/配置/环境变量(LLM key)/运行/字段说明/已知限制

## 五、明确不做

P3 插件化(DSH 工具注册)/ UI 面板 / 定时任务与自动推送 / IMPORT HTTP 路由 / 通用网页抓取 / B 站字幕主体实现 / 周报。

## 六、验收标准(交付后由 Kimi 独立审计+晴汐本地实测)

1. 代码能跑通一轮真实流程(抓取→评分→合并→落盘),输出可解释
2. 九门禁逐条自证(测试或说明)
3. 防偏见实测:同一材料带来源名与不带来源名各打一次,分数偏差符合预期(先定义绝对分差口径再测)
4. 预算实测:触顶当日零超额调用
5. 跨源合并实测:同一论文 arXiv+GitHub 双源只出一条
6. 四条自查:看硬数(行数/测试数/日志)/翻倒数第二步日志/拿已知答案小样本回放/中间物落盘

## 附:立项方案 v1.1 全文(上下文完整性)

```markdown
(晴汐会在发送时把方案 v1.1 全文附加于此)
```


===== FILE: package.json =====

{
  "name": "qingxi-intelligence-desk-p2",
  "version": "0.1.0",
  "private": true,
  "description": "晴汐情报台 P2: offline-first ingestion, scoring, merging and reviewed snapshots",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "test": "node --test",
    "start": "node src/index.js",
    "run": "node src/index.js run",
    "brief": "node src/index.js brief",
    "status": "node src/index.js status"
  }
}


===== FILE: README.md =====

# 晴汐情报台 P2（可离线验收版）

独立 Node.js >=22 项目，覆盖 P2 的公开资料摄取、确定性合并、盲化双采样评分、预算账本、人工核读隔离和不可变发布快照。默认不做定时推送、周报、UI、P3 插件、IMPORT HTTP 或 B 站主体适配。

## 快速开始

```bash
cd /root/workspace/pw/情报台
npm test
node src/index.js status
# 离线固定夹具：不需要联网和 LLM key；--approve all 模拟人工核读
node src/index.js run --fixture test/fixtures/signals.json --approve all
node src/index.js brief
```

也可以使用 `npm run status`、`npm run run -- --fixture test/fixtures/signals.json --approve all`、`npm run brief`。

`run` 不带 `--fixture` 时读取 `config/sources.json` 中启用的 arXiv/GitHub/RSS 公开适配器；网络失败会在单条 SignalItem 中隔离。配置损坏、安全策略错误和写入失败会上抛，不伪装成单条抓取失败。

## LLM 配置

评分器默认使用 OpenAI 兼容接口。不要把 key 写入代码或配置文件：

```bash
export QX_LLM_API_KEY='…'       # 或 DEEPSEEK_API_KEY
export QX_LLM_ENDPOINT='https://api.deepseek.com/chat/completions' # 可选
export QX_LLM_MODEL='deepseek-flash'                                # 可选
```

无 key 时明确返回 `llm_state: missing` / `LLM_KEY_MISSING`，不会硬编码密钥；端点不可用或传输失败时为 `misconfigured`，并记录 `score_failed`。每条候选调用两次，**调用前一次性预留 2 次预算**；任一采样失败，本轮弃评。每日默认上限 40 次，账本通过临时文件 + rename 原子写入 `budget.json`。

## 目录

- `config/profile.md`：兴趣主题；不定义可信度。
- `config/rules.md`：路由、抓取、评分和人工核读规则。
- `config/sources.json`：四路适配器配置（论文、代码、官方、社区安全 stub）。
- `config/methodology.md`：事实可信度、新闻重要性、研究解释三层声明。
- `config/rubric.md`：唯一评分口径；其 SHA-256 前十位是 `prompt_version`。
- `data/raw/`：原始资料和元数据只增不改；重复抓取同 URL 也新建文件。
- `data/candidates/`：候选与 run manifest。
- `data/evidence/`：合并事件和 independence_group。
- `data/reviews/`：人工核读记录。
- `data/publications/`：按 run_id 的不可变 JSON/Markdown 快照和 `current.json` 指针。
- `reports/`：预留的随取报告目录。

## 来源与置信度字段（刻意不合成单一置信度）

每条 `SignalItem`、候选和证据记录都尽量保留可追溯原始引用：

- `source_provenance`：`source_id`、`source_type`、`publisher`、`source_url`、`final_url`、`fetched_at`、`raw_ref`、`text_ref`、`content_hash`、`identifier`、`version`、`source_rating`（S/A/B/C）。`source_rating` 只说明来源能证明什么，不把来源等级下放为内容真伪。
- `fact_confidence`：独立对象，包含 `level`（`low`/`unknown`/人工后可提升）、`confidence_basis`、`verification_level`、`independence_group`、`evidence_refs`。证据不足保持 `unknown`/`low`，不因高兴趣或同源重复提高。
- `news_importance`：独立对象，保留 `level`、`score`、`basis`；不等于事实可信度。
- `interest_score`：个人兴趣维度的独立值，默认 `null`；不参与事实可信度。
- `evidence_status`、`verification`、`method_tags`、`perspective_note`、`alternative_explanations`、`reviewed_by`、`reviewed_at`：人工核读后写入。未核读高分不会自动进入发布快照。
- `independence_group`：跨 arXiv/GitHub/官方/社区同一事件时只作为一份证据计数；无法确认时不强行推断为独立。
- `score`/`raw_score`：仅表示 `score_kind: blind_rubric` 的盲化五轴评分，不能当作事实置信度；`is_s_tier` 在兴趣后置加权前判断。

评分 prompt 只含 `published_at`、`title`、`summary`；来源名、来源权重、旧分数、门槛和 tags 会被排除。解析器允许去 fence、截取最外层 JSON、去尾逗号，再严格校验只有 `score` 一个键。

## 抓取与安全

`src/security/url.js` 在初始 URL 和每一跳重定向上执行 SSRF 门禁：仅 HTTP(S)，拒绝 localhost、内网/保留 IPv4/IPv6、凭据 URL 和特殊协议。`canonicalizeUrl()` 去掉跟踪参数、排序查询参数并移除 hash；`canonicalKey()` 对规范 URL 做 SHA-256，作为幂等去重键。`src/sources/fetch.js` 提供 20 秒单 URL 超时、3 跳重定向上限、响应字节上限、header → meta（前 2048 字节）→ UTF-8 三级 charset 检测；`gb2312` 映射为 GBK/GB18030。失败码包括 `FETCH_TIMEOUT`、`HTTP_ERROR`、`AUTH_REQUIRED`、`RATE_LIMITED`、`DECODE_FAILED`、`EXTRACT_EMPTY`、`CONTENT_TRUNCATED`、`BLOCKED_URL`、`CANCELLED`。

## 测试与固定夹具

`npm test` 当前覆盖：URL canonicalize/SSRF/重定向、来源与置信度字段、盲化输入、评分 JSON 契约、missing LLM、双采样预算预留、零 LLM 合并与 independence_group、人工核读发布隔离/原子快照。`test/fixtures/signals.json` 是离线验收夹具，不代表真实事实；其中事实可信度默认 unknown，只有显式 review 后才可发布。

## 已知限制

1. arXiv/RSS 解析器是最小 Atom/XML 提取器，复杂命名空间和富文本附件需后续增强。
2. GitHub 适配器读取公开 Releases API；不存 cookie，不实现认证、分页或速率限制恢复。
3. 社区适配器是关闭的安全 stub，P2 不实现 B 站字幕主体。
4. DNS 解析后的私网地址防护依赖 URL 主机字面量检查；生产部署应再加受控 DNS/出站代理和响应压缩检查。
5. `--approve all` 仅用于本地固定夹具验收；真实使用应由人工逐条写入 `data/reviews/`。
6. 不提供定时调度、自动推送、周报、UI、P3 插件或 IMPORT HTTP。


===== FILE: reviews/local-20261128/brief.md =====

# 晴汐情报台随取简报

- run_id: 20261128050632_d4d79651
- config_version: p2-v1
- methodology_version: 373f097b53ad
- evidence_status: human_reviewed

## 1. On-device memory routing for compact language agents
- score: 未评分
- source: https://arxiv.org/abs/2501.12345v1
- reviewed_by: cli

We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.

## 2. A separate mobile inference runtime update
- score: 未评分
- source: https://example.org/official/mobile-ai-update
- reviewed_by: cli

An official update announces a different runtime and compatibility matrix.



===== FILE: reviews/local-20261128/run.json =====

{
  "run_id": "20261128050632_d4d79651",
  "manifest": {
    "schema_version": "p2.run.v1",
    "run_id": "20261128050632_d4d79651",
    "started_at": "2026-11-28T05:06:32.134Z",
    "config_hash": "e40faf1ffeaa8dda5ef551209c95e4c5527c5df70c3c71a324b7c2948a483e80",
    "config_version": "p2-v1",
    "methodology_version": "373f097b53ad",
    "prompt_version": "8beec130ae",
    "profile_id": "709eb040bc33",
    "rules_version": "7c75b210061d",
    "profile_snapshot_hash": "709eb040bc33181396be9368500217faeb4366fe2dee2ebb785d7c44ee2dce1d",
    "rules_snapshot_hash": "7c75b210061d83ffd0a580e0851bf7b5ff5c486266c20583e581778435888e27",
    "rubric_snapshot_hash": "8beec130aefba91e68bc15736bfed6fa0a66186d3b202445e99c159abd45a708",
    "source_ids": [
      "arxiv",
      "biorxiv",
      "github",
      "official-rss"
    ],
    "mode": "fixture",
    "limits": {
      "max_urls": 8,
      "concurrency": 3,
      "per_url_timeout_ms": 20000,
      "max_redirects": 3,
      "max_bytes": 2000000
    },
    "status": "completed",
    "finished_at": "2026-11-28T05:06:32.189Z",
    "counts": {
      "signals": 3,
      "candidates": 3,
      "events": 2
    }
  },
  "counts": {
    "signals": 3,
    "candidates": 3,
    "events": 2
  },
  "llm_skipped": 3,
  "publication": {
    "run_id": "20261128050632_d4d79651",
    "file": "/root/workspace/pw/情报台/data/publications/20261128050632_d4d79651.json"
  }
}


===== FILE: reviews/local-20261128/status.json =====

{
  "ok": true,
  "node": "v24.22.1",
  "config_hash": "e40faf1ffeaa8dda5ef551209c95e4c5527c5df70c3c71a324b7c2948a483e80",
  "prompt_version": "8beec130ae",
  "llm_state": "missing",
  "budget": {
    "date": "2026-11-28",
    "reserved": 0,
    "limit": 40,
    "available": 40
  },
  "publication": {
    "run_id": "20261128050632_d4d79651",
    "item_count": 2
  }
}


===== FILE: src/config.js =====

import path from 'node:path';
import { readJson, readText, sha256, hashObject, ROOT } from './util.js';

export async function loadConfig(root = ROOT) {
  const configDir = path.join(root, 'config');
  const [profile, rules, sources, methodology, rubric] = await Promise.all([
    readText(path.join(configDir, 'profile.md')),
    readText(path.join(configDir, 'rules.md')),
    readJson(path.join(configDir, 'sources.json')),
    readText(path.join(configDir, 'methodology.md')),
    readText(path.join(configDir, 'rubric.md'))
  ]);
  if (!sources || !Array.isArray(sources.sources)) throw new Error('Invalid config/sources.json: sources[] is required');
  const configHash = hashObject({ profile, rules, sources, methodology, rubric });
  return {
    root,
    configDir,
    profile,
    rules,
    sources,
    methodology,
    rubric,
    configHash,
    config_version: sources.config_version || `p2-${configHash.slice(0, 8)}`,
    profile_id: sha256(profile).slice(0, 12),
    rules_version: sha256(rules).slice(0, 12),
    methodology_version: sha256(methodology).slice(0, 12),
    prompt_version: sha256(rubric).slice(0, 10)
  };
}

export async function createRunManifest(config, options = {}) {
  return {
    schema_version: 'p2.run.v1',
    run_id: options.runId || `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}_${Math.random().toString(16).slice(2, 10)}`,
    started_at: new Date().toISOString(),
    config_hash: config.configHash,
    config_version: config.config_version,
    methodology_version: config.methodology_version,
    prompt_version: config.prompt_version,
    profile_id: config.profile_id,
    rules_version: config.rules_version,
    profile_snapshot_hash: sha256(config.profile),
    rules_snapshot_hash: sha256(config.rules),
    rubric_snapshot_hash: sha256(config.rubric),
    source_ids: config.sources.sources.filter((source) => source.enabled !== false).map((source) => source.id),
    mode: options.mode || 'offline',
    limits: { max_urls: 8, concurrency: 3, per_url_timeout_ms: 20_000, max_redirects: 3, max_bytes: 2_000_000 },
    status: 'started'
  };
}


===== FILE: src/index.js =====

#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promises as fs } from 'node:fs';
import { loadConfig, createRunManifest } from './config.js';
import { ROOT, readJson, atomicWriteJson, isoNow } from './util.js';
import { initStore, appendRaw, appendJson, writeRunManifest } from './store.js';
import { normalizeSignal } from './sources/normalize.js';
import { adaptersForSources } from './sources/adapters.js';
import { scoreCandidate } from './scoring/score.js';
import { mergeSignals } from './merge.js';
import { recordReview } from './reviews.js';
import { publishSnapshot, readCurrentSnapshot, NoPublishedSnapshotError, renderSnapshot } from './snapshot.js';
import { budgetStatus } from './scoring/budget.js';

export async function runOnce({ root = ROOT, fixture = null, approve = [] } = {}) {
  const config = await loadConfig(root);
  await initStore(root);
  const manifest = await createRunManifest(config, { mode: fixture ? 'fixture' : 'public' });
  let signals = [];
  if (fixture) {
    const fixturePath = path.isAbsolute(fixture) ? fixture : path.join(root, fixture);
    const fixtureData = await readJson(fixturePath);
    signals = (Array.isArray(fixtureData) ? fixtureData : fixtureData.signals || []).map(normalizeSignal);
  } else {
    const definitions = config.sources.sources.filter((source) => source.enabled !== false);
    for (const adapter of adaptersForSources(definitions)) signals.push(...await adapter.collect({ fetchOptions: manifest.limits }));
  }
  const rawSignals = [];
  for (const signal of signals) rawSignals.push(await appendRaw(root, signal, signal.body || ''));
  const candidates = [];
  for (const signal of rawSignals) {
    const candidate = { ...signal, candidate_id: `candidate_${signal.signal_id}`, title: signal.page_title, summary: signal.summary, source_url: signal.source_url, final_url: signal.final_url };
    const score = await scoreCandidate(candidate, { root, rubricText: config.rubric, promptVersion: config.prompt_version });
    candidates.push({ ...candidate, ...score });
  }
  const events = mergeSignals(candidates);
  const eventByCandidate = new Map();
  for (const event of events) for (const member of event.members) eventByCandidate.set(member.candidate_id || member.signal_id, event);
  const enrichedCandidates = candidates.map((candidate) => {
    const event = eventByCandidate.get(candidate.candidate_id || candidate.signal_id);
    return event ? { ...candidate, event_id: event.event_id, independence_group: event.independence_group, fact_confidence: { ...(candidate.fact_confidence || {}), independence_group: event.independence_group } } : candidate;
  });
  for (const candidate of enrichedCandidates) await appendJson(root, 'candidates', candidate, 'candidate');
  for (const event of events) await appendJson(root, 'evidence', { ...event, evidence_id: event.event_id }, 'evidence');
  if (approve.includes('all')) for (const candidate of enrichedCandidates) await recordReview(root, { candidate_id: candidate.candidate_id, event_id: eventByCandidate.get(candidate.candidate_id)?.event_id, decision: 'approve', reviewed_by: 'cli', evidence_status: 'reviewed' });
  else for (const id of approve) await recordReview(root, { candidate_id: id, decision: 'approve', reviewed_by: 'cli', evidence_status: 'reviewed' });
  manifest.finished_at = isoNow(); manifest.status = 'completed'; manifest.counts = { signals: signals.length, candidates: enrichedCandidates.length, events: events.length };
  await writeRunManifest(root, manifest);
  let publication = null;
  try { publication = await publishSnapshot(root, { runManifest: manifest, candidates: enrichedCandidates, events }); } catch (error) { if (!(error instanceof NoPublishedSnapshotError)) throw error; }
  return { run_id: manifest.run_id, manifest, counts: manifest.counts, llm_skipped: enrichedCandidates.filter((candidate) => candidate.score_failed).length, publication: publication ? { run_id: publication.run_id, file: publication.file } : { status: 'NO_PUBLISHED_SNAPSHOT' } };
}

export async function main(argv = process.argv.slice(2)) {
  const command = argv[0] || 'status';
  const root = ROOT;
  if (command === 'status') {
    const config = await loadConfig(root); const budget = await budgetStatus(root); const current = await readCurrentSnapshot(root);
    console.log(JSON.stringify({ ok: true, node: process.version, config_hash: config.configHash, prompt_version: config.prompt_version, llm_state: process.env.QX_LLM_API_KEY || process.env.DEEPSEEK_API_KEY ? 'configured' : 'missing', budget: { date: budget.date, reserved: budget.reserved, limit: budget.limit, available: budget.available }, publication: current ? { run_id: current.run_id, item_count: current.items.length } : { status: 'NO_PUBLISHED_SNAPSHOT' } }, null, 2)); return;
  }
  if (command === 'brief') {
    const current = await readCurrentSnapshot(root); if (!current) { console.log('NO_PUBLISHED_SNAPSHOT'); return; } console.log(renderSnapshot(current)); return;
  }
  if (command === 'run') {
    const fixtureIndex = argv.indexOf('--fixture'); const fixture = fixtureIndex >= 0 ? argv[fixtureIndex + 1] : null; const approveIndex = argv.indexOf('--approve'); const approve = approveIndex >= 0 ? String(argv[approveIndex + 1] || '').split(',').filter(Boolean) : [];
    console.log(JSON.stringify(await runOnce({ root, fixture, approve }), null, 2)); return;
  }
  throw new Error(`Unknown command: ${command}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(JSON.stringify({ error: error.code || 'FAILED', message: error.message }, null, 2)); process.exitCode = 1; });


===== FILE: src/merge.js =====

import { canonicalizeUrl } from './security/url.js';
import { hashObject, sha256, normalizeWhitespace } from './util.js';

function identityFor(item) {
  const urls = [item.final_url, item.source_url].filter(Boolean).map(String);
  for (const url of urls) {
    const doi = url.match(/10\.\d{4,9}\/[^^?#\s]+/i)?.[0];
    if (doi) return `doi:${doi.toLowerCase()}`;
    const arxiv = url.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5}(?:v\d+)?)/i)?.[1];
    if (arxiv) return `arxiv:${arxiv.replace(/v\d+$/, '')}`;
    const github = url.match(/github\.com\/([^/]+\/[^/?#]+)/i)?.[1];
    if (github) return `github:${github.toLowerCase().replace(/\.git$/, '')}`;
  }
  return null;
}

function titleTokens(item) {
  return new Set(normalizeWhitespace(item.page_title || item.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((token) => token.length > 1 && !['the', 'a', 'an', 'of', 'for', 'and', 'with'].includes(token)));
}
function jaccard(a, b) { if (!a.size || !b.size) return 0; let common = 0; for (const token of a) if (b.has(token)) common += 1; return common / (a.size + b.size - common); }
function dateMs(item) { const value = item.published_at ? Date.parse(item.published_at) : NaN; return Number.isFinite(value) ? value : null; }

export function mergeSignals(items = [], { titleThreshold = 0.62, windowDays = 45 } = {}) {
  const groups = [];
  for (const item of items) {
    let canonicalUrl = null;
    try { canonicalUrl = canonicalizeUrl(item.final_url || item.source_url); } catch { canonicalUrl = String(item.final_url || item.source_url || ''); }
    const identity = identityFor(item);
    const tokens = titleTokens(item);
    const date = dateMs(item);
    let group = groups.find((candidate) => {
      if (identity && candidate.identities.has(identity)) return true;
      if (canonicalUrl && candidate.urls.has(canonicalUrl)) return true;
      if (date !== null && candidate.dates.some((other) => Math.abs(date - other) <= windowDays * 86400000)) return jaccard(tokens, candidate.tokens) >= titleThreshold;
      return jaccard(tokens, candidate.tokens) >= Math.min(titleThreshold, 0.8);
    });
    if (!group) { group = { identities: new Set(), urls: new Set(), dates: [], tokens: new Set(), members: [] }; groups.push(group); }
    if (identity) group.identities.add(identity);
    if (canonicalUrl) group.urls.add(canonicalUrl);
    if (date !== null) group.dates.push(date);
    for (const token of tokens) group.tokens.add(token);
    group.members.push({ ...item, canonical_url: canonicalUrl, identity_key: identity });
  }
  return groups.map((group, index) => {
    const keys = group.members.map((member) => member.identity_key || member.canonical_url || member.signal_id || String(index)).sort();
    const independenceGroup = `ind_${sha256(keys.join('|')).slice(0, 12)}`;
    return {
      event_id: `event_${sha256(keys.join('|')).slice(0, 16)}`,
      independence_group: independenceGroup,
      identity_keys: [...group.identities],
      members: group.members.map((member) => ({ ...member, independence_group: independenceGroup, fact_confidence: { ...(member.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', evidence_refs: [] }), independence_group: independenceGroup } })),
      evidence: group.members.map((member) => ({ signal_id: member.signal_id, source_ref: member.source_ref || member.final_url || member.source_url, source_provenance: member.source_provenance || null, source_type: member.source_type, source_rating: member.source_rating || null, relation: 'context_only', independence_group: independenceGroup, verification: member.verification || { status: 'unverified', checks: [] }, fact_confidence: { ...(member.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', evidence_refs: [] }), independence_group: independenceGroup } })),
      source_count: new Set(group.members.map((member) => member.source_type)).size,
      merged_by: group.identities.size ? 'stable_identifier_or_canonical_url' : 'title_similarity',
      merge_confidence: group.identities.size || group.urls.size > 1 ? 'high' : 'medium'
    };
  });
}

export function mergeCandidates(candidates, options = {}) {
  return mergeSignals(candidates, options);
}


===== FILE: src/reviews.js =====

import path from 'node:path';
import { appendJson, listJson } from './store.js';
import { isoNow, randomId } from './util.js';

export async function recordReview(root, { candidate_id, event_id = null, decision, reviewed_by, notes = '', method_tags = [], perspective_note = '', alternative_explanations = [], evidence_status = 'reviewed' }) {
  if (!candidate_id) throw new Error('review requires candidate_id');
  if (!['approve', 'reject', 'stale'].includes(decision)) throw new Error('review decision must be approve, reject, or stale');
  if (!reviewed_by) throw new Error('reviewed_by is required');
  return appendJson(root, 'reviews', { review_id: randomId('review'), candidate_id, event_id, decision, notes, method_tags, perspective_note, alternative_explanations, evidence_status, reviewed_by, reviewed_at: isoNow() }, 'review');
}

export async function latestReviews(root) {
  const reviews = await listJson(root, 'reviews');
  const map = new Map();
  for (const review of reviews.sort((a, b) => String(a.reviewed_at).localeCompare(String(b.reviewed_at)))) map.set(review.candidate_id, review);
  return map;
}

export async function approvedCandidateIds(root) {
  const map = await latestReviews(root);
  return new Set([...map.entries()].filter(([, review]) => review.decision === 'approve').map(([id]) => id));
}


===== FILE: src/scoring/budget.js =====

import path from 'node:path';
import { atomicWriteJson, readJson, ensureDir, isoNow, randomId } from '../util.js';

const queues = new Map();

function enqueue(key, operation) {
  const previous = queues.get(key) || Promise.resolve();
  const next = previous.then(operation, operation);
  const tracked = next.finally(() => { if (queues.get(key) === tracked) queues.delete(key); });
  queues.set(key, tracked);
  return next;
}

function dateKey() { return new Date().toISOString().slice(0, 10); }
function budgetFile(root) { return path.join(root, 'budget.json'); }

export async function readBudget(root, { limit = 40 } = {}) {
  await ensureDir(root);
  const file = budgetFile(root);
  let state;
  try { state = await readJson(file); } catch (error) { if (error.code === 'ENOENT') state = null; else throw error; }
  if (!state || state.date !== dateKey()) {
    state = { schema_version: 'p2.budget.v1', date: dateKey(), limit, reserved: 0, consumed: 0, available: limit, reservations: {}, events: [] };
  }
  if (state.limit !== limit && Number.isFinite(limit)) state.limit = limit;
  state.available = Math.max(0, state.limit - state.reserved);
  return state;
}

export async function reserveBudget(root, count = 1, options = {}) {
  if (!Number.isInteger(count) || count < 1) throw new Error('budget reservation count must be a positive integer');
  return enqueue(budgetFile(root), async () => {
    const state = await readBudget(root, options);
    if (state.reserved + count > state.limit) return { ok: false, reason: 'BUDGET_EXHAUSTED', state };
    const token = randomId('reservation');
    state.reserved += count;
    state.available = Math.max(0, state.limit - state.reserved);
    state.reservations[token] = { count, reserved_at: isoNow(), status: 'reserved' };
    state.events.push({ type: 'reserve', token, count, at: isoNow() });
    await atomicWriteJson(budgetFile(root), state);
    return { ok: true, token, count, state };
  });
}

/** Reservations are charged before transport; settle only records outcome, never refunds the quota. */
export async function settleBudget(root, token, result = 'completed', options = {}) {
  return enqueue(budgetFile(root), async () => {
    const state = await readBudget(root, options);
    const reservation = state.reservations[token];
    if (!reservation) throw new Error(`Unknown budget reservation: ${token}`);
    if (reservation.status === 'settled') return state;
    reservation.status = 'settled'; reservation.result = result; reservation.settled_at = isoNow();
    state.consumed += reservation.count;
    state.events.push({ type: 'settle', token, result, at: reservation.settled_at });
    await atomicWriteJson(budgetFile(root), state);
    return state;
  });
}

export async function budgetStatus(root, options = {}) { return readBudget(root, options); }


===== FILE: src/scoring/llm.js =====

export { createLlmClient, llmConfig, parseScoreResponse } from './score.js';


===== FILE: src/scoring/prompt.js =====

import { sha256 } from '../util.js';

export const PROMPT_VERSION = (rubricText) => sha256(rubricText).slice(0, 10);

/** Deliberately constructs a new object: source metadata and old scores cannot leak into scoring. */
export function buildBlindInput(candidate) {
  return {
    published_at: candidate.published_at || null,
    title: String(candidate.page_title || candidate.title || '').trim(),
    summary: String(candidate.summary || candidate.body || '').trim()
  };
}

export function buildBlindPrompt(candidate, rubricText) {
  const input = buildBlindInput(candidate);
  return [
    'You are a strict five-axis research signal scorer.',
    'Return JSON only, exactly {"score": N}; N is an integer from 0 to 100.',
    'Do not return reasons, labels, tags, markdown, or any other key.',
    'The rubric is authoritative:', rubricText.trim(),
    'Blind material (the only candidate material you may use):', JSON.stringify(input)
  ].join('\n');
}


===== FILE: src/scoring/rubric.js =====

import { PROMPT_VERSION, buildBlindInput, buildBlindPrompt } from './prompt.js';

export { PROMPT_VERSION, buildBlindInput, buildBlindPrompt };

export function rubricVersion(rubricText) { return PROMPT_VERSION(rubricText); }


===== FILE: src/scoring/score.js =====

import { buildBlindInput, buildBlindPrompt, PROMPT_VERSION } from './prompt.js';
import { reserveBudget, settleBudget } from './budget.js';

export function parseScoreResponse(raw) {
  if (typeof raw !== 'string') throw new Error('score response must be text');
  let text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('score response does not contain a JSON object');
  text = text.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1');
  let value;
  try { value = JSON.parse(text); } catch (error) { throw new Error(`invalid score JSON: ${error.message}`); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 || !Object.hasOwn(value, 'score')) throw new Error('score JSON must contain only score');
  if (!Number.isInteger(value.score) || value.score < 0 || value.score > 100) throw new Error('score must be integer 0..100');
  return value.score;
}

export function llmConfig(env = process.env) {
  const key = env.QX_LLM_API_KEY || env.DEEPSEEK_API_KEY || '';
  const endpoint = env.QX_LLM_ENDPOINT || 'https://api.deepseek.com/chat/completions';
  const model = env.QX_LLM_MODEL || 'deepseek-flash';
  if (!key) return { state: 'missing', key: '', endpoint, model };
  try { new URL(endpoint); } catch { return { state: 'misconfigured', key, endpoint, model, reason: 'invalid endpoint' }; }
  return { state: 'available', key, endpoint, model };
}

export function createLlmClient(env = process.env, fetchImpl = fetch) {
  const config = llmConfig(env);
  return {
    state: config.state,
    config: { endpoint: config.endpoint, model: config.model },
    async score(input, prompt) {
      if (config.state !== 'available') {
        const error = new Error(config.state === 'missing' ? 'LLM API key is missing' : (config.reason || 'LLM is misconfigured'));
        error.code = config.state === 'missing' ? 'LLM_KEY_MISSING' : 'LLM_MISCONFIGURED';
        throw error;
      }
      let response;
      try {
        response = await fetchImpl(config.endpoint, { method: 'POST', headers: { authorization: `Bearer ${config.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: config.model, temperature: 0, messages: [{ role: 'system', content: prompt }, { role: 'user', content: JSON.stringify(input) }] }) });
      } catch (error) { error.code = 'LLM_TRANSPORT_FAILED'; throw error; }
      if (!response.ok) { const error = new Error(`LLM HTTP ${response.status}`); error.code = 'LLM_TRANSPORT_FAILED'; throw error; }
      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content ?? payload?.output?.text ?? '';
      return parseScoreResponse(String(content));
    }
  };
}

/** Score twice with a reservation for both calls; one failed sample invalidates the candidate this round. */
export async function scoreCandidate(candidate, { root, rubricText, client, budgetLimit = 40, promptVersion = PROMPT_VERSION(rubricText) } = {}) {
  if (!root) throw new Error('scoreCandidate requires root for budget ledger');
  const scorer = client || createLlmClient();
  const base = { candidate_id: candidate.candidate_id || candidate.signal_id, prompt_version: promptVersion, score_kind: 'blind_rubric', llm_state: scorer.state || 'available', score_failed: false, blind_input: buildBlindInput(candidate), fact_confidence: candidate.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: candidate.independence_group || null, evidence_refs: [] }, news_importance: candidate.news_importance || { level: 'unknown', score: null, basis: [] }, interest_score: candidate.interest_score ?? null };
  if (scorer.state === 'missing') return { ...base, score_failed: true, skip_reason: 'LLM_KEY_MISSING' };
  if (scorer.state === 'misconfigured') return { ...base, score_failed: true, skip_reason: 'LLM_MISCONFIGURED' };
  const reservation = await reserveBudget(root, 2, { limit: budgetLimit });
  if (!reservation.ok) return { ...base, llm_state: 'available', score_failed: true, skip_reason: 'BUDGET_EXHAUSTED' };
  const prompt = buildBlindPrompt(candidate, rubricText);
  const scores = [];
  try {
    for (let index = 0; index < 2; index += 1) scores.push(await scorer.score(base.blind_input, prompt));
    await settleBudget(root, reservation.token, 'completed', { limit: budgetLimit });
  } catch (error) {
    await settleBudget(root, reservation.token, error.code || 'failed', { limit: budgetLimit });
    return { ...base, llm_state: error.code === 'LLM_TRANSPORT_FAILED' ? 'misconfigured' : base.llm_state, score_failed: true, skip_reason: 'score_failed', score_error: error.message };
  }
  const rawScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  return { ...base, llm_state: 'available', raw_score: rawScore, sample_scores: scores, score: rawScore, is_s_tier: rawScore >= 90, skip_reason: null };
}


===== FILE: src/security/url.js =====

import { sha256 } from '../util.js';

const BLOCKED_HOSTS = new Set(['localhost', 'localhost.localdomain', '0.0.0.0', '::', '[::]']);

function ipv4Number(host) {
  if (/^0x[0-9a-f]+$/i.test(host)) return Number.parseInt(host, 16);
  if (/^\d+$/.test(host) && !host.includes('.')) return Number(host);
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part) || Number(part) > 255)) return null;
  return parts.reduce((total, part) => total * 256 + Number(part), 0);
}

function isPrivateIPv4(number) {
  if (number === null || !Number.isSafeInteger(number) || number < 0 || number > 0xffffffff) return false;
  const a = number >>> 24;
  const b = (number >>> 16) & 255;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) || (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

function isPrivateIPv6(host) {
  const value = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (value.startsWith('::ffff:')) return isPrivateIPv4(ipv4Number(value.slice(7)));
  return value === '::1' || value === '::' || value.startsWith('fc') || value.startsWith('fd') ||
    value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb');
}

export function assertSafeUrl(input, { allowCredentials = false } = {}) {
  let url;
  try { url = input instanceof URL ? new URL(input.href) : new URL(String(input)); }
  catch { throw blocked(input, 'invalid URL'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw blocked(url.href, 'only http(s) is allowed');
  if (!allowCredentials && (url.username || url.password)) throw blocked(url.href, 'credentials are not allowed');
  const host = url.hostname.toLowerCase().replace(/^\.$/, '');
  if (BLOCKED_HOSTS.has(host) || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw blocked(url.href, 'local hostname is not allowed');
  }
  if (isPrivateIPv4(ipv4Number(host)) || (host.includes(':') && isPrivateIPv6(host))) {
    throw blocked(url.href, 'private or special IP address is not allowed');
  }
  return url;
}

function blocked(url, reason) {
  const error = new Error(`Blocked URL (${reason}): ${url}`);
  error.code = 'BLOCKED_URL';
  error.reason = reason;
  return error;
}

export function canonicalizeUrl(input) {
  const url = assertSafeUrl(input);
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) url.port = '';
  const tracking = /^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|source)$/i;
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !tracking.test(key))
    .sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  for (const [key, value] of params) url.searchParams.append(key, value);
  return url.toString();
}

export function canonicalKey(input) {
  return sha256(canonicalizeUrl(input));
}

export function checkRedirectChain(urls, { maxRedirects = 3 } = {}) {
  if (!Array.isArray(urls) || urls.length === 0) throw new Error('redirect chain cannot be empty');
  if (urls.length - 1 > maxRedirects) {
    const error = new Error(`Too many redirects: ${urls.length - 1} > ${maxRedirects}`); error.code = 'BLOCKED_URL'; throw error;
  }
  return urls.map(assertSafeUrl);
}


===== FILE: src/snapshot.js =====

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, readJson, isoNow, sha256 } from './util.js';
import { approvedCandidateIds, latestReviews } from './reviews.js';

export class NoPublishedSnapshotError extends Error { constructor() { super('NO_PUBLISHED_SNAPSHOT'); this.code = 'NO_PUBLISHED_SNAPSHOT'; } }

function publicationsDir(root) { return path.join(root, 'data', 'publications'); }

export async function publishSnapshot(root, { runManifest, candidates = [], events = [], forceApprovedIds = null } = {}) {
  const approved = forceApprovedIds ? new Set(forceApprovedIds) : await approvedCandidateIds(root);
  const reviewed = candidates.filter((candidate) => approved.has(candidate.candidate_id || candidate.signal_id));
  if (!reviewed.length) throw new NoPublishedSnapshotError();
  await ensureDir(publicationsDir(root));
  const reviews = await latestReviews(root);
  const byId = new Map(reviewed.map((candidate) => [candidate.candidate_id || candidate.signal_id, candidate]));
  // One publication item per merged event. All original source refs remain attached for audit.
  const items = events.length ? events.map((event) => {
    const members = event.members.map((member) => byId.get(member.candidate_id || member.signal_id)).filter(Boolean);
    if (!members.length) return null;
    const representative = members[0];
    const groupedRepresentative = event.members.find((member) => (member.candidate_id || member.signal_id) === (representative.candidate_id || representative.signal_id)) || representative;
    const review = reviews.get(representative.candidate_id || representative.signal_id) || null;
    return {
      ...representative,
      ...groupedRepresentative,
      event_id: event.event_id,
      independence_group: event.independence_group,
      fact_confidence: { ...(representative.fact_confidence || {}), ...(groupedRepresentative.fact_confidence || {}), independence_group: event.independence_group },
      source_refs: members.map((member) => member.source_ref || member.final_url || member.source_url),
      source_types: [...new Set(members.map((member) => member.source_type))],
      source_ratings: [...new Set(members.map((member) => member.source_rating).filter(Boolean))],
      evidence_status: review?.evidence_status || 'human_reviewed',
      method_tags: review?.method_tags || representative.method_tags || [],
      perspective_note: review?.perspective_note || representative.perspective_note || '',
      alternative_explanations: review?.alternative_explanations || representative.alternative_explanations || [],
      reviewed_by: review?.reviewed_by || representative.reviewed_by || null,
      reviewed_at: review?.reviewed_at || representative.reviewed_at || null,
      review
    };
  }).filter(Boolean) : reviewed.map((candidate) => {
    const review = reviews.get(candidate.candidate_id || candidate.signal_id) || null;
    return { ...candidate, evidence_status: review?.evidence_status || 'human_reviewed', method_tags: review?.method_tags || candidate.method_tags || [], perspective_note: review?.perspective_note || candidate.perspective_note || '', alternative_explanations: review?.alternative_explanations || candidate.alternative_explanations || [], reviewed_by: review?.reviewed_by || candidate.reviewed_by || null, reviewed_at: review?.reviewed_at || candidate.reviewed_at || null, review };
  });
  const snapshot = {
    schema_version: 'p2.publication.v1',
    run_id: runManifest.run_id,
    config_hash: runManifest.config_hash,
    config_version: runManifest.config_version,
    methodology_version: runManifest.methodology_version,
    prompt_version: runManifest.prompt_version,
    profile_id: runManifest.profile_id,
    rules_applied: runManifest.rules_version,
    published_at: isoNow(),
    publication_state: 'current',
    items,
    events,
    evidence_status: 'human_reviewed',
    content_hash: sha256(JSON.stringify({ items, events }))
  };
  const jsonFile = path.join(publicationsDir(root), `${runManifest.run_id}.json`);
  const mdFile = path.join(publicationsDir(root), `${runManifest.run_id}.md`);
  await atomicWriteJson(jsonFile, snapshot, { overwrite: false });
  await atomicWrite(mdFile, renderSnapshot(snapshot), { overwrite: false });
  const pointerFile = path.join(publicationsDir(root), 'current.json');
  const oldPointer = await readJson(pointerFile, { current_run_id: null, stale_run_ids: [] });
  const pointer = { schema_version: 'p2.publication-pointer.v1', current_run_id: runManifest.run_id, current_file: jsonFile, stale_run_ids: oldPointer.current_run_id ? [oldPointer.current_run_id, ...(oldPointer.stale_run_ids || [])].filter((id, index, values) => id && values.indexOf(id) === index) : (oldPointer.stale_run_ids || []), updated_at: isoNow() };
  await atomicWriteJson(pointerFile, pointer);
  return { ...snapshot, file: jsonFile, markdown_file: mdFile, pointer_file: pointerFile };
}

export async function publicationState(root, runId) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer || !runId) return 'unknown';
  if (pointer.current_run_id === runId) return 'current';
  if ((pointer.stale_run_ids || []).includes(runId)) return 'stale';
  return 'unknown';
}

export async function readSnapshot(root, runId) {
  const file = path.join(publicationsDir(root), `${runId}.json`);
  const snapshot = await readJson(file, null);
  if (!snapshot) return null;
  return { ...snapshot, publication_state: await publicationState(root, runId) };
}

export async function readCurrentSnapshot(root) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer?.current_file) return null;
  try { return { ...(await readJson(pointer.current_file)), publication_state: 'current' }; } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export function renderSnapshot(snapshot) {
  const lines = [`# 晴汐情报台随取简报`, '', `- run_id: ${snapshot.run_id}`, `- config_version: ${snapshot.config_version}`, `- methodology_version: ${snapshot.methodology_version}`, `- evidence_status: ${snapshot.evidence_status}`, ''];
  for (const [index, item] of snapshot.items.entries()) {
    lines.push(`## ${index + 1}. ${item.page_title || item.title || '(无标题)'}`);
    lines.push(`- score: ${item.score ?? '未评分'}${item.is_s_tier ? ' · S-tier(raw)' : ''}`);
    lines.push(`- source: ${item.final_url || item.source_url || ''}`);
    lines.push(`- reviewed_by: ${item.review?.reviewed_by || 'unknown'}`);
    lines.push(''); lines.push(item.summary || item.body || ''); lines.push('');
  }
  return `${lines.join('\n').trim()}\n`;
}


===== FILE: src/sources/adapters.js =====

import { fetchPublic } from './fetch.js';
import { normalizeSignal } from './normalize.js';

export class SourceAdapter {
  constructor(definition) { this.definition = definition; }
  async collect(_options = {}) { return []; }
}

export class ArxivAdapter extends SourceAdapter {
  async collect({ query = 'all:"on-device"', fetchOptions = {} } = {}) {
    if (!this.definition.endpoint) return [];
    const url = new URL(this.definition.endpoint);
    url.searchParams.set('search_query', query);
    url.searchParams.set('start', '0'); url.searchParams.set('max_results', '8');
    const item = await fetchPublic(url.href, { ...fetchOptions, source_type: 'paper', source_id: this.definition.id, source_rating: this.definition.source_rating });
    return item.fetch_status === 'failed' ? [item] : parseAtomLike(item, 'paper');
  }
}

export class BiorxivAdapter extends SourceAdapter {
  async collect({ fetchOptions = {} } = {}) {
    const end = new Date(); const start = new Date(end.getTime() - 14 * 86400000);
    const fmt = (date) => date.toISOString().slice(0, 10);
    const endpoint = `${this.definition.endpoint.replace(/\/$/, '')}/${fmt(start)}/${fmt(end)}`;
    const signal = await fetchPublic(endpoint, { ...fetchOptions, source_type: 'paper', source_id: this.definition.id, source_rating: this.definition.source_rating });
    if (signal.fetch_status === 'failed') return [signal];
    return parseBiorxiv(signal);
  }
}

export class GithubAdapter extends SourceAdapter {
  async collect({ fetchOptions = {} } = {}) {
    const repos = this.definition.repositories || [];
    const items = [];
    for (const repo of repos.slice(0, 8)) {
      const url = `${this.definition.endpoint.replace(/\/$/, '')}/repos/${repo}/releases?per_page=3`;
      const signal = await fetchPublic(url, { ...fetchOptions, source_type: 'code', source_id: this.definition.id, source_rating: this.definition.source_rating });
      if (signal.fetch_status === 'failed') items.push(signal);
      else items.push(...parseGithub(signal, repo));
    }
    return items;
  }
}

export class RssAdapter extends SourceAdapter {
  async collect({ fetchOptions = {} } = {}) {
    const items = [];
    for (const feed of (this.definition.feeds || []).slice(0, 8)) {
      const signal = await fetchPublic(feed, { ...fetchOptions, source_type: 'official', source_id: this.definition.id, source_rating: this.definition.source_rating });
      if (signal.fetch_status === 'failed') items.push(signal);
      else items.push(...parseAtomLike(signal, 'official'));
    }
    return items;
  }
}

export class CommunityAdapter extends SourceAdapter {
  async collect() {
    return [normalizeSignal({ source_url: 'about:community-disabled', final_url: 'about:community-disabled', source_id: this.definition.id, source_type: 'community', source_rating: this.definition.source_rating || 'C', fetch_status: 'failed', skip_reason: 'CANCELLED', body: '' })];
  }
}

function parseAtomLike(signal, type) {
  const text = signal.body;
  const chunks = text.split(/<entry\b|<item\b/i).slice(1);
  if (!chunks.length) return [normalizeSignal({ ...signal, source_type: type, summary: text })];
  return chunks.slice(0, 8).map((chunk, index) => {
    const title = clean(tag(chunk, 'title')) || `untitled-${index}`;
    const href = tag(chunk, 'id') || tag(chunk, 'link') || signal.final_url;
    const arxivId = href.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5})(v\d+)?/i);
    return normalizeSignal({ ...signal, signal_id: undefined, source_url: href, final_url: href, source_type: type, page_title: title, author: clean(tag(chunk, 'name') || tag(chunk, 'author')), published_at: tag(chunk, 'published') || tag(chunk, 'updated'), summary: clean(tag(chunk, 'summary') || tag(chunk, 'description') || chunk).slice(0, 4000), body: clean(tag(chunk, 'summary') || tag(chunk, 'description') || chunk), identifier: arxivId ? `arXiv:${arxivId[1]}` : undefined, version: arxivId?.[2] || undefined, metadata: { ...(signal.metadata || {}), identifier: arxivId ? `arXiv:${arxivId[1]}` : undefined, version: arxivId?.[2] || undefined } });
  });
}

function parseBiorxiv(signal) {
  try {
    const payload = JSON.parse(signal.body);
    const collection = Array.isArray(payload.collection) ? payload.collection : [];
    if (!collection.length) return [signal];
    return collection.slice(0, 8).map((entry) => normalizeSignal({ ...signal, signal_id: undefined, source_url: entry.doi_url || entry.url || signal.final_url, final_url: entry.doi_url || entry.url || signal.final_url, source_type: 'paper', page_title: entry.title || '', author: entry.authors || '', published_at: entry.date || entry.date_published || null, summary: entry.abstract || '', body: entry.abstract || '', identifier: entry.doi || null, version: entry.version || null, metadata: { ...(signal.metadata || {}), identifier: entry.doi || null, version: entry.version || null } }));
  } catch { return [signal]; }
}

function parseGithub(signal, repo) {
  try {
    const releases = JSON.parse(signal.body);
    if (!Array.isArray(releases)) return [signal];
    return releases.slice(0, 8).map((release) => normalizeSignal({ ...signal, signal_id: undefined, source_url: release.html_url || signal.final_url, final_url: release.html_url || signal.final_url, source_type: 'code', page_title: `${repo} ${release.name || release.tag_name || ''}`.trim(), published_at: release.published_at || release.created_at, summary: release.body || '', body: release.body || '', metadata: { repo, tag: release.tag_name, commit: release.target_commitish } }));
  } catch { return [signal]; }
}
function tag(text, name) { return text.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'))?.[1] || ''; }
function clean(text) { return String(text || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); }

export function adaptersForSources(sources) {
  return sources.map((definition) => {
    if (definition.type === 'paper' && definition.id === 'biorxiv') return new BiorxivAdapter(definition);
    if (definition.type === 'paper') return new ArxivAdapter(definition);
    if (definition.type === 'code') return new GithubAdapter(definition);
    if (definition.type === 'official') return new RssAdapter(definition);
    return new CommunityAdapter(definition);
  });
}


===== FILE: src/sources/arxiv.js =====

export { ArxivAdapter } from './adapters.js';


===== FILE: src/sources/biorxiv.js =====

export { BiorxivAdapter } from './adapters.js';


===== FILE: src/sources/community.js =====

export { CommunityAdapter } from './adapters.js';


===== FILE: src/sources/fetch.js =====

import { TextDecoder } from 'node:util';
import { assertSafeUrl } from '../security/url.js';
import { normalizeSignal } from './normalize.js';
import { sha256, isoNow } from '../util.js';

const FAILURE_CODES = new Set(['FETCH_TIMEOUT', 'HTTP_ERROR', 'AUTH_REQUIRED', 'RATE_LIMITED', 'DECODE_FAILED', 'EXTRACT_EMPTY', 'CONTENT_TRUNCATED', 'BLOCKED_URL', 'CANCELLED']);

function charsetFrom(headers, bytes) {
  const header = headers.get('content-type')?.match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1];
  if (header) return { charset: header.toLowerCase() === 'gb2312' ? 'gbk' : header.toLowerCase(), source: 'header' };
  const meta = new TextDecoder('latin1').decode(bytes.slice(0, 2048)).match(/charset\s*=\s*["']?([^;"'\s/>]+)/i)?.[1];
  if (meta) return { charset: meta.toLowerCase() === 'gb2312' ? 'gbk' : meta.toLowerCase(), source: 'meta' };
  return { charset: 'utf-8', source: 'default' };
}

function decode(bytes, charset) {
  try { return new TextDecoder(charset === 'gbk' ? 'gb18030' : charset, { fatal: false }).decode(bytes); }
  catch (error) { const wrapped = new Error(`decode failed: ${error.message}`); wrapped.code = 'DECODE_FAILED'; throw wrapped; }
}

function failure(input, code, error, extra = {}) {
  if (!FAILURE_CODES.has(code)) throw error || new Error(`Unknown fetch failure ${code}`);
  return normalizeSignal({ source_url: input, final_url: input, ...extra, fetched_at: isoNow(), fetch_status: 'failed', skip_reason: code, body: '', content_hash: sha256(''), extractor_version: 'p2-fetch-v1' });
}

async function readLimitedBody(response, maxBytes) {
  if (!response.body) return { buffer: Buffer.alloc(0), truncated: false };
  const chunks = []; let total = 0; let truncated = false;
  for await (const chunk of response.body) {
    const part = Buffer.from(chunk);
    const remaining = maxBytes - total;
    if (remaining <= 0) { truncated = true; break; }
    if (part.length > remaining) { chunks.push(part.subarray(0, remaining)); total += remaining; truncated = true; break; }
    chunks.push(part); total += part.length;
  }
  if (truncated) { try { await response.body.cancel(); } catch {} }
  return { buffer: Buffer.concat(chunks, total), truncated };
}

export async function fetchPublic(input, options = {}) {
  const initial = typeof input === 'string' ? input : input.url;
  const sourceType = typeof input === 'string' ? (options.source_type || 'unknown') : (input.source_type || 'unknown');
  const sourceExtra = { source_type: sourceType, source_id: options.source_id || null, publisher: options.publisher || null, source_rating: options.source_rating || null };
  const maxBytes = options.maxBytes ?? 2_000_000;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRedirects = options.maxRedirects ?? 3;
  let current;
  try { current = assertSafeUrl(initial); } catch (error) { if (error.code === 'BLOCKED_URL') return failure(initial, 'BLOCKED_URL', error, sourceExtra); throw error; }
  let response;
  let hops = 0;
  try {
    while (true) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try { response = await fetch(current, { redirect: 'manual', signal: controller.signal, headers: { accept: 'text/html,application/atom+xml,application/rss+xml,application/json;q=0.9,*/*;q=0.1', 'user-agent': 'qingxi-intel-p2/0.1' } }); }
      catch (error) {
        if (error.name === 'AbortError') return failure(initial, 'FETCH_TIMEOUT', error, sourceExtra);
        return failure(initial, 'HTTP_ERROR', error, sourceExtra);
      } finally { clearTimeout(timer); }
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location || ++hops > maxRedirects) return failure(initial, 'BLOCKED_URL', new Error('redirect limit exceeded'), sourceExtra);
        try { current = assertSafeUrl(new URL(location, current)); } catch (error) { if (error.code === 'BLOCKED_URL') return failure(initial, 'BLOCKED_URL', error, sourceExtra); throw error; }
        continue;
      }
      break;
    }
    if (response.status === 401 || response.status === 403) return failure(initial, 'AUTH_REQUIRED', new Error(`HTTP ${response.status}`), sourceExtra);
    if (response.status === 429) return failure(initial, 'RATE_LIMITED', new Error('HTTP 429'), sourceExtra);
    if (!response.ok) return failure(initial, 'HTTP_ERROR', new Error(`HTTP ${response.status}`), sourceExtra);
    const { buffer, truncated } = await readLimitedBody(response, maxBytes);
    const bytes = buffer;
    const { charset, source } = charsetFrom(response.headers, bytes);
    const body = decode(bytes, charset);
    if (!body.trim()) return failure(initial, 'EXTRACT_EMPTY', new Error('empty response'), sourceExtra);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const title = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, '') || '';
    return normalizeSignal({ source_url: initial, final_url: current.href, ...sourceExtra, fetched_at: isoNow(), http_status: response.status, content_type: contentType, charset_used: charset, charset_source: source, page_title: title, body: body.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '), truncated, original_chars: body.length, fetch_status: truncated ? 'partial' : 'ok', skip_reason: truncated ? 'CONTENT_TRUNCATED' : null, content_hash: sha256(body), extractor_version: 'p2-fetch-v1', metadata: { response_url: current.href, source_id: sourceExtra.source_id, publisher: sourceExtra.publisher } });
  } catch (error) {
    if (error.code === 'DECODE_FAILED') return failure(initial, 'DECODE_FAILED', error, sourceExtra);
    throw error;
  }
}

export { FAILURE_CODES };


===== FILE: src/sources/github.js =====

export { GithubAdapter } from './adapters.js';


===== FILE: src/sources/normalize.js =====

import { sha256, normalizeWhitespace, truncate, isoNow } from '../util.js';
import { canonicalizeUrl } from '../security/url.js';

export const SIGNAL_FIELDS = [
  'source_url', 'final_url', 'source_type', 'fetched_at', 'http_status', 'content_type', 'charset_used',
  'charset_source', 'page_title', 'author', 'published_at', 'extractor_version', 'content_hash', 'raw_ref',
  'text_ref', 'truncated', 'original_chars', 'fetch_status', 'skip_reason'
];

export function normalizeSignal(input = {}) {
  const body = String(input.body ?? input.text ?? '');
  const sourceUrl = input.source_url || input.url;
  if (!sourceUrl) throw new Error('SignalItem requires source_url');
  let finalUrl = input.final_url || sourceUrl;
  try { finalUrl = canonicalizeUrl(finalUrl); } catch { finalUrl = String(finalUrl); }
  const originalChars = input.original_chars ?? body.length;
  const maxChars = input.max_chars ?? 120_000;
  const text = body.length > maxChars ? body.slice(0, maxChars) : body;
  const item = {
    signal_id: input.signal_id || `sig_${sha256(`${finalUrl}|${input.published_at || ''}|${input.page_title || ''}`).slice(0, 20)}`,
    source_url: String(sourceUrl), final_url: finalUrl,
    source_type: input.source_type || 'unknown', fetched_at: input.fetched_at || isoNow(),
    http_status: input.http_status ?? null, content_type: input.content_type || 'text/plain',
    charset_used: input.charset_used || 'utf-8', charset_source: input.charset_source || 'default',
    page_title: normalizeWhitespace(input.page_title || input.title || ''),
    author: normalizeWhitespace(input.author || ''), published_at: input.published_at || null,
    extractor_version: input.extractor_version || 'p2-normalize-v1', content_hash: input.content_hash || sha256(text),
    raw_ref: input.raw_ref || null, text_ref: input.text_ref || null,
    truncated: Boolean(input.truncated ?? body.length > maxChars), original_chars: originalChars,
    fetch_status: input.fetch_status || 'ok', skip_reason: input.skip_reason || null,
    summary: truncate(normalizeWhitespace(input.summary || text), input.summary_chars || 4000),
    body: text,
    source_ref: input.source_ref || finalUrl,
    source_rating: input.source_rating || null,
    source_provenance: input.source_provenance || {
      source_id: input.source_id || input.metadata?.source_id || null,
      source_type: input.source_type || 'unknown',
      publisher: input.publisher || input.author || input.metadata?.publisher || null,
      source_url: String(sourceUrl),
      final_url: finalUrl,
      fetched_at: input.fetched_at || isoNow(),
      raw_ref: input.raw_ref || null,
      text_ref: input.text_ref || null,
      content_hash: input.content_hash || sha256(text),
      identifier: input.identifier || input.metadata?.identifier || null,
      version: input.version || input.metadata?.version || null,
      source_rating: input.source_rating || null
    },
    provenance: input.provenance || { source_ref: input.source_ref || finalUrl, source_type: input.source_type || 'unknown', source_rating: input.source_rating || null, fetched_at: input.fetched_at || isoNow(), raw_ref: input.raw_ref || null, text_ref: input.text_ref || null },
    fact_confidence: input.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: input.independence_group || null, evidence_refs: [] },
    fact_credibility: input.fact_credibility || { status: 'unassessed', score: null, basis: [] },
    news_importance: input.news_importance || { level: 'unknown', score: null, basis: [] },
    interest_score: input.interest_score ?? null,
    interest_relevance: input.interest_relevance || { status: 'unassessed', score: null, basis: [] },
    evidence_status: input.evidence_status || 'unreviewed',
    method_tags: input.method_tags || [],
    perspective_note: input.perspective_note || '',
    alternative_explanations: input.alternative_explanations || [],
    reviewed_by: input.reviewed_by || null,
    reviewed_at: input.reviewed_at || null,
    verification: input.verification || { status: 'unverified', checks: [] },
    metadata: input.metadata || {}
  };
  return item;
}


===== FILE: src/sources/rss.js =====

export { RssAdapter } from './adapters.js';


===== FILE: src/store.js =====

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, isoNow, randomId, sha256, readJson } from './util.js';

export const DATA_DIRS = ['raw', 'candidates', 'evidence', 'reviews', 'publications'];

export async function initStore(root) {
  for (const dir of DATA_DIRS) await ensureDir(path.join(root, 'data', dir));
  await ensureDir(path.join(root, 'reports'));
  return path.join(root, 'data');
}

function dataPath(root, bucket, name) {
  if (!DATA_DIRS.includes(bucket)) throw new Error(`Unknown data bucket: ${bucket}`);
  return path.join(root, 'data', bucket, name);
}

function safeFileId(value) {
  const id = String(value);
  if (!/^[A-Za-z0-9._-]+$/.test(id) || id === '.' || id === '..') { const error = new Error(`Unsafe storage id: ${id}`); error.code = 'PATH_ESCAPE'; throw error; }
  return id;
}

/** Raw material is append-only: a repeated source URL gets a new immutable record. */
export async function appendRaw(root, record, body = '') {
  await initStore(root);
  const fetchedAt = record.fetched_at || isoNow();
  const digest = record.content_hash || sha256(body);
  const id = safeFileId(record.raw_id || `${fetchedAt.replace(/[-:.TZ]/g, '')}_${digest.slice(0, 12)}_${randomId('raw').slice(-10)}`);
  const textName = `${id}.txt`;
  const metaName = `${id}.json`;
  const textRef = dataPath(root, 'raw', textName);
  const metaRef = dataPath(root, 'raw', metaName);
  await atomicWrite(textRef, body, { overwrite: false });
  const stored = { ...record, raw_id: id, content_hash: digest, raw_ref: metaRef, text_ref: textRef, source_provenance: { ...(record.source_provenance || {}), raw_ref: metaRef, text_ref: textRef, content_hash: digest }, stored_at: isoNow() };
  await atomicWriteJson(metaRef, stored, { overwrite: false });
  return stored;
}

export async function appendJson(root, bucket, record, prefix = bucket) {
  await initStore(root);
  if (!DATA_DIRS.includes(bucket)) throw new Error(`Unknown data bucket: ${bucket}`);
  const id = safeFileId(record.id || record.candidate_id || record.review_id || record.evidence_id || randomId(prefix));
  const file = dataPath(root, bucket, `${id}.json`);
  const stored = { ...record, id, stored_at: record.stored_at || isoNow() };
  await atomicWriteJson(file, stored, { overwrite: false });
  return { ...stored, file };
}

export async function listJson(root, bucket) {
  const dir = path.join(root, 'data', bucket);
  await ensureDir(dir);
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  return Promise.all(names.map((name) => readJson(path.join(dir, name))));
}

export async function writeRunManifest(root, manifest) {
  await initStore(root);
  const file = dataPath(root, 'candidates', `run-${manifest.run_id}.manifest.json`);
  await atomicWriteJson(file, manifest, { overwrite: false });
  return file;
}


===== FILE: src/util.js =====

import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

export function hashObject(value) {
  return sha256(stableStringify(value));
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function readText(file, fallback = undefined) {
  try { return await fs.readFile(file, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}

export async function readJson(file, fallback = undefined) {
  const text = await readText(file, fallback === undefined ? undefined : null);
  if (text === null) return fallback;
  try { return JSON.parse(text); }
  catch (error) { error.message = `Invalid JSON at ${file}: ${error.message}`; throw error; }
}

/** Write then rename in the same directory. Existing files are never overwritten by default. */
export async function atomicWrite(file, data, { overwrite = true } = {}) {
  const dir = path.dirname(file);
  await ensureDir(dir);
  if (!overwrite) {
    try { await fs.access(file); const error = new Error(`Refusing to overwrite immutable file: ${file}`); error.code = 'IMMUTABLE_EXISTS'; throw error; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
  const content = Buffer.isBuffer(data) ? data : String(data);
  const handle = await fs.open(tmp, 'w');
  try {
    await handle.writeFile(content);
    await handle.sync();
  } finally { await handle.close(); }
  await fs.rename(tmp, file);
  return file;
}

export async function atomicWriteJson(file, value, options = {}) {
  return atomicWrite(file, `${JSON.stringify(value, null, 2)}\n`, options);
}

export function isoNow() { return new Date().toISOString(); }

export function randomId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

export function truncate(text, maxChars) {
  const value = String(text ?? '');
  return value.length > maxChars ? `${value.slice(0, maxChars)}\n[…truncated]` : value;
}

export function normalizeWhitespace(text) { return String(text ?? '').replace(/\s+/g, ' ').trim(); }

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}


===== FILE: test/fetch.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublic } from '../src/sources/fetch.js';

test('public fetch records charset provenance and truncation without storing secrets', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(Buffer.from([0x3c,0x74,0x69,0x74,0x6c,0x65,0x3e,0xc4,0xe3,0xba,0xc3,0x3c,0x2f,0x74,0x69,0x74,0x6c,0x65,0x3e,0x20,0x66,0x6f,0x6f,0x74,0x6e,0x6f,0x74,0x65]), { status: 200, headers: { 'content-type': 'text/html; charset=gb2312' } });
    const signal = await fetchPublic('https://example.com/public', { source_type: 'official', source_id: 'example', source_rating: 'S', maxBytes: 128 });
    assert.equal(signal.fetch_status, 'ok');
    assert.equal(signal.charset_used, 'gbk');
    assert.equal(signal.charset_source, 'header');
    assert.equal(signal.source_provenance.source_id, 'example');
    assert.equal(signal.source_provenance.source_rating, 'S');
    assert.match(signal.body, /你好/);

    globalThis.fetch = async () => new Response('0123456789abcdef', { status: 200, headers: { 'content-type': 'text/plain' } });
    const partial = await fetchPublic('https://example.com/large', { maxBytes: 5 });
    assert.equal(partial.truncated, true);
    assert.equal(partial.skip_reason, 'CONTENT_TRUNCATED');
  } finally { globalThis.fetch = originalFetch; }
});


===== FILE: test/fixtures/README.md =====

固定夹具用于离线验收，不代表真实事实。每条记录保留 source_id/source_type/publisher/source_ref/source_rating、原文引用字段和独立的 fact_confidence/news_importance/interest_score；夹具中的事实可信度默认 unknown，必须人工 review 后才能发布。

===== FILE: test/fixtures/signals.json =====

{
  "signals": [
    {
      "signal_id": "fixture-arxiv-1",
      "source_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
      "final_url": "https://arxiv.org/abs/2501.12345v1?utm_source=feed",
      "source_type": "paper",
      "source_ref": "https://arxiv.org/abs/2501.12345v1",
      "source_id": "arxiv",
      "publisher": "Example Research Lab",
      "identifier": "arXiv:2501.12345",
      "version": "v1",
      "source_rating": "A",
      "fact_confidence": {"level":"unknown","confidence_basis":["abstract and methods need review"],"verification_level":"unverified","independence_group":null,"evidence_refs":["https://arxiv.org/abs/2501.12345v1"]},
      "news_importance": {"level":"unknown","score":null,"basis":[]},
      "interest_score": null,
      "published_at": "2026-11-27T08:00:00Z",
      "page_title": "On-device memory routing for compact language agents",
      "author": "Example Research Lab",
      "summary": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "body": "We evaluate a memory routing method on mobile hardware and report latency, memory use, and failure cases.",
      "fact_credibility": {"status":"provisional","score":null,"basis":["method and failure cases are available"]},
      "evidence_status": "unreviewed",
      "verification": {"status":"unverified","checks":[]}
    },
    {
      "signal_id": "fixture-github-1",
      "source_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "final_url": "https://github.com/example/memory-router/releases/tag/v1.2.0",
      "source_type": "code",
      "source_ref": "https://github.com/example/memory-router/commit/abc123",
      "source_id": "github",
      "publisher": "example",
      "identifier": "example/memory-router",
      "version": "v1.2.0",
      "source_rating": "S",
      "fact_confidence": {"level":"unknown","confidence_basis":["release notes need review"],"verification_level":"unverified","independence_group":null,"evidence_refs":["https://github.com/example/memory-router/commit/abc123"]},
      "news_importance": {"level":"unknown","score":null,"basis":[]},
      "interest_score": null,
      "published_at": "2026-11-27T10:00:00Z",
      "page_title": "On-device memory routing for compact language agents v1.2.0",
      "summary": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
      "body": "Release notes for the memory routing implementation, including mobile benchmark scripts.",
      "fact_credibility": {"status":"provisional","score":null,"basis":["commit and release notes are addressable"]},
      "evidence_status": "unreviewed",
      "verification": {"status":"unverified","checks":[]}
    },
    {
      "signal_id": "fixture-other-1",
      "source_url": "https://example.org/official/mobile-ai-update?gclid=abc",
      "final_url": "https://example.org/official/mobile-ai-update?gclid=abc",
      "source_type": "official",
      "source_ref": "https://example.org/official/mobile-ai-update",
      "source_id": "official-rss",
      "publisher": "Example Official",
      "identifier": "mobile-ai-update",
      "version": "2026-11-26",
      "source_rating": "S",
      "fact_confidence": {"level":"unknown","confidence_basis":["official page still needs review"],"verification_level":"unverified","independence_group":null,"evidence_refs":["https://example.org/official/mobile-ai-update"]},
      "news_importance": {"level":"unknown","score":null,"basis":[]},
      "interest_score": null,
      "published_at": "2026-11-26T10:00:00Z",
      "page_title": "A separate mobile inference runtime update",
      "summary": "An official update announces a different runtime and compatibility matrix.",
      "body": "An official update announces a different runtime and compatibility matrix.",
      "evidence_status": "unreviewed",
      "verification": {"status":"unverified","checks":[]}
    }
  ]
}


===== FILE: test/merge.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSignals } from '../src/merge.js';

test('same arXiv item and GitHub release merge while retaining independent evidence group', () => {
  const events = mergeSignals([
    { signal_id: 'paper', final_url: 'https://arxiv.org/abs/2501.12345v1', source_url: 'https://arxiv.org/abs/2501.12345v1', source_type: 'paper', source_rating: 'A', page_title: 'On-device memory routing for compact language agents', published_at: '2026-11-27' },
    { signal_id: 'code', final_url: 'https://github.com/example/memory-router/releases/tag/v1', source_url: 'https://github.com/example/memory-router/releases/tag/v1', source_type: 'code', source_rating: 'S', page_title: 'On-device memory routing for compact language agents v1', published_at: '2026-11-27' }
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].members.length, 2);
  assert.equal(events[0].evidence[0].relation, 'context_only');
  assert.equal(events[0].evidence[0].independence_group, events[0].independence_group);
  assert.deepEqual(new Set(events[0].evidence.map((item) => item.source_rating)), new Set(['A', 'S']));
});

test('unrelated records do not merge by source rating', () => {
  const events = mergeSignals([
    { signal_id: 'a', final_url: 'https://example.com/a', source_type: 'official', source_rating: 'S', page_title: 'New neural interface benchmark', published_at: '2026-11-27' },
    { signal_id: 'b', final_url: 'https://example.com/b', source_type: 'official', source_rating: 'S', page_title: 'Chocolate fermentation temperature study', published_at: '2026-11-27' }
  ]);
  assert.equal(events.length, 2);
});


===== FILE: test/normalize.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSignal } from '../src/sources/normalize.js';

test('SignalItem preserves provenance and separates confidence axes', () => {
  const item = normalizeSignal({ source_url: 'https://example.com/a', source_id: 'official', source_type: 'official', publisher: 'Publisher', source_rating: 'S', body: 'Text', fact_confidence: { level: 'low', confidence_basis: ['unverified'], verification_level: 'unverified', independence_group: 'unknown', evidence_refs: ['https://example.com/a'] }, news_importance: { level: 'unknown', score: null, basis: [] }, interest_score: null });
  assert.equal(item.source_provenance.source_id, 'official');
  assert.equal(item.source_provenance.source_rating, 'S');
  assert.equal(item.fact_confidence.level, 'low');
  assert.equal(item.fact_confidence.independence_group, 'unknown');
  assert.equal(item.news_importance.level, 'unknown');
  assert.equal(item.interest_score, null);
});


===== FILE: test/scoring.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseScoreResponse, scoreCandidate } from '../src/scoring/score.js';
import { buildBlindInput, buildBlindPrompt } from '../src/scoring/prompt.js';
import { readBudget } from '../src/scoring/budget.js';

const candidate = { candidate_id: 'c1', published_at: '2026-11-27', page_title: 'A title', summary: 'A summary', source_url: 'https://secret.example', source_rating: 'S', old_score: 100, tags: ['secret'] };

test('score response parser repairs fences and trailing comma but enforces contract', () => {
  assert.equal(parseScoreResponse('```json\n{"score": 91,}\n```'), 91);
  assert.throws(() => parseScoreResponse('{"score": 91, "reason":"leak"}'));
  assert.throws(() => parseScoreResponse('{"score": 101}'));
});

test('blind input excludes provenance, old scores, thresholds, and tags', () => {
  const input = buildBlindInput(candidate);
  assert.deepEqual(Object.keys(input).sort(), ['published_at', 'summary', 'title']);
  const prompt = buildBlindPrompt(candidate, '# rubric');
  assert.equal(prompt.includes('secret.example'), false);
  assert.equal(prompt.includes('secret'), false);
  assert.equal(prompt.includes('old_score'), false);
});

test('missing LLM is explicit and does not call budget', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', client: { state: 'missing' } });
  assert.equal(result.llm_state, 'missing');
  assert.equal(result.skip_reason, 'LLM_KEY_MISSING');
  assert.equal((await readBudget(root)).reserved, 0);
});

test('double sampling reserves two calls before transport and averages', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const seen = [];
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', client: { state: 'available', score: async (input, prompt) => { seen.push({ input, prompt }); return seen.length === 1 ? 90 : 92; } } });
  assert.equal(result.score, 91);
  assert.equal(result.sample_scores.length, 2);
  assert.equal((await readBudget(root)).reserved, 2);
  assert.equal(seen[0].input.source_url, undefined);
});


===== FILE: test/snapshot.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initStore } from '../src/store.js';
import { recordReview } from '../src/reviews.js';
import { publishSnapshot, readCurrentSnapshot } from '../src/snapshot.js';

test('only reviewed candidates publish and merged events produce one item', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-snapshot-')); await initStore(root);
  const candidates = [
    { candidate_id: 'paper', signal_id: 'paper', page_title: 'Same', summary: 'paper', source_ref: 'https://arxiv.org/abs/2501.12345' },
    { candidate_id: 'code', signal_id: 'code', page_title: 'Same', summary: 'code', source_ref: 'https://github.com/a/b' },
    { candidate_id: 'unreviewed', signal_id: 'unreviewed', page_title: 'No', summary: 'no' }
  ];
  await recordReview(root, { candidate_id: 'paper', decision: 'approve', reviewed_by: 'tester' });
  await recordReview(root, { candidate_id: 'code', decision: 'approve', reviewed_by: 'tester' });
  const result = await publishSnapshot(root, { runManifest: { run_id: 'r1', config_hash: 'c', config_version: 'v', methodology_version: 'm', prompt_version: 'p', profile_id: 'profile', rules_version: 'rules' }, candidates, events: [{ event_id: 'e1', independence_group: 'ind_1', members: candidates.slice(0, 2) }] });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].independence_group, 'ind_1');
  assert.equal(result.items[0].evidence_status, 'reviewed');
  assert.equal(result.items[0].reviewed_by, 'tester');
  assert.equal((await readCurrentSnapshot(root)).run_id, 'r1');
  assert.equal((await fs.readdir(path.join(root, 'data', 'publications'))).some((name) => name === 'r1.json'), true);
});


===== FILE: test/store.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appendRaw } from '../src/store.js';
import { normalizeSignal } from '../src/sources/normalize.js';

test('raw store is append-only and updates source provenance references', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-raw-'));
  const signal = normalizeSignal({ source_url: 'https://example.com/item', source_id: 'fixture', source_type: 'official', body: 'same body' });
  const first = await appendRaw(root, signal, signal.body);
  const second = await appendRaw(root, signal, signal.body);
  assert.notEqual(first.raw_id, second.raw_id);
  assert.equal(first.source_provenance.raw_ref, first.raw_ref);
  assert.equal(first.source_provenance.text_ref, first.text_ref);
  assert.equal((await fs.readdir(path.join(root, 'data', 'raw'))).length, 4);
});


===== FILE: test/url.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { assertSafeUrl, canonicalizeUrl, canonicalKey, checkRedirectChain } from '../src/security/url.js';

test('canonicalizeUrl removes tracking params, hash, and sorts params', () => {
  assert.equal(canonicalizeUrl('HTTPS://Example.COM/a?utm_source=x&b=2&a=1#frag'), 'https://example.com/a?a=1&b=2');
  assert.equal(canonicalizeUrl('https://example.com/a?b=2&a=1&utm_campaign=x'), 'https://example.com/a?a=1&b=2');
  assert.match(canonicalKey('https://example.com/a?utm_source=x'), /^[a-f0-9]{64}$/);
});

test('SSRF gate rejects local, private, credentials, and non-http URLs', () => {
  for (const value of ['http://localhost/a', 'http://127.0.0.1/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'file:///etc/passwd', 'https://user:pass@example.com']) {
    assert.throws(() => assertSafeUrl(value), { code: 'BLOCKED_URL' });
  }
  assert.doesNotThrow(() => assertSafeUrl('https://example.com/public'));
});

test('redirect chains re-check every URL and enforce hop limit', () => {
  assert.throws(() => checkRedirectChain(['https://example.com', 'http://127.0.0.1']), { code: 'BLOCKED_URL' });
  assert.throws(() => checkRedirectChain(['https://example.com', 'https://example.org', 'https://example.net'], { maxRedirects: 1 }), { code: 'BLOCKED_URL' });
});
