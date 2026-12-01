# Round 4 本地验收记录（Lead 侧）

## 结论

Round3 阻断项已完成定向修复；本地全套 Node 测试 **35/35 通过**。实现方不把这份记录当作独立审计结论；仍需按协作协议由晴汐复核。

## 验证命令

- `for f in src/*.js src/security/*.js src/scoring/*.js src/sources/*.js test/*.js; do node --check "$f" || exit 1; done`：通过。
- `npm test`：35 tests，35 pass，0 fail。
- `node src/index.js status`：退出码 0；Node v24.22.1；`prompt_template_version=d856403cbd`；当前 publication 可读，`evidence_status=reviewed`。
- 夹具回放：在临时 root 复制 `config/`，运行两次 `runOnce({ fixture:'fixture.json', approve:['all'] })` / 无审批，LLM 环境变量为空；输出保存在本次临时回放的控制台记录中，关键值如下。

## 四条自查

1. **硬数**：每次回放 `signals=2`、`candidates=2`、`events=1`、`fetch_failed=1`、`score_skipped=2`、`checks_triggered=2`；由于候选含 pending 人工检查，`publish_candidates=0`、`publish_items=0`，返回 `NO_PUBLISHED_SNAPSHOT`。没有把未核读条目静默发布。
2. **倒数第二步日志**：manifest `status_history` 明确记录 `null -> started` 后 `started -> completed`，说明 started manifest 在采集前落盘、最终状态受控更新；发布统计写回最终 manifest。
3. **已知答案回放**：两次 run_id 不同；同一 causal 夹具稳定得到 `skip_reason=LLM_KEY_MISSING`、`score_skip_reason=LLM_KEY_MISSING`，checks 固定为 `concept_history` 与 `counterfactual`；当前快照保持 `null`，pending check 没有旁路。
4. **中间物落盘**：临时 root 中存在 raw=8、candidate JSON=6（含 2 manifest）、evidence=2、reviews=0；失败信号、候选、事件、run manifest 均在发布前可审计。reviews=0 是预期，因为 `--approve all` 也跳过 pending checks。

## 本轮范围外/未做

- 未做 P3 UI、定时推送、周报、B站主体、IMPORT HTTP。
- 未以 `/root/workspace` 执行 git diff：该目录不是 git 仓库；之前精确错误为 `fatal: not a git repository (or any of the parent directories): .git`。
