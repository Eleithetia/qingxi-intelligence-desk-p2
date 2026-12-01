# Opus Round7 中转协议

- 输入冻结包：`frozen-material-opus.md`
- 任务：`opus-task-round7.md`
- 输出接收目录：`opus-drop/`
- API 回执原文由 dispatch 脚本落盘为 `opus/content.md`，并同时落盘 `body.txt`、`thinking.md`、`meta.json`。
- `HANDOFF_COMPLETE` 不是本地验收通过；它只表示 Opus 已完成本次文件交接。Lead 必须把 FILE/PATCH 内容重建到隔离 worktree，再独立运行 syntax、focused、full regression、Round6 replay 和四条自查。
- 任何缺少 manifest、路径越界、hash/bytes 不匹配、半截 FILE block、未闭合 PATCH block 或没有 `HANDOFF_COMPLETE` 的输出均视为未交接。
- Opus 不得直接声称 P2 PASS；DNS transport pinning、真实网络/LLM/G6、kill/recovery 的边界必须继续显式保留。
- P3 本轮允许实现 query-plan、ring orchestration、source-role registry 和离线 replay；不得静默添加登录 cookie、定时推送、周报、B站主体或 IMPORT HTTP。
