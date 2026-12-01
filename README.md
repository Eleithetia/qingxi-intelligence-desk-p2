# 晴汐情报台（P2 可离线验收版）

**一句话：一个自己掌控的公开情报聚合 CLI——把 arXiv 论文、GitHub Releases、官方 RSS 抓回来，盲化打分，人工核读通过才允许发布成不可变快照。不刷信息流、不做定时推送，只回答"这周我关心的主题里，有什么真东西值得看"。**

独立 Node.js ≥ 22 项目，零运行时依赖，PC / 服务器 / 自定义客户端只要有 Node 就能跑。默认不做定时推送、周报、UI、P3 插件、IMPORT HTTP 或 B 站主体适配。

## 这是干什么的

信息爆炸的解药不是"更多订阅"，而是**更少但更可信**的输入。这个项目把"公开发布 → 候选 → 证据 → 人工核读 → 发布快照"做成了同一条可审计、可重放的管线：

- **抓**：arXiv（论文）、GitHub Releases（代码）、官方 RSS（公告/博客）、社区（安全 stub，P2 不开）。
- **并**：确定性跨源去重（零 LLM），同一事件只算一份证据，来源独立性靠 `independence_group` 而不是模型嘴硬。
- **评**：盲化五轴评分（relevance/novelty/impact/evidence/timeliness 各 0–20，合计 0–100）。评分 prompt 只看到 `published_at`/`title`/`summary`——来源名、旧分数、tags 全部屏蔽；每条候选双采样，任一失败本轮弃评，不拿运气当分数。
- **审**：高分不等于可信。未核读的候选不会自动进发布物；核读可以人工逐条做，也可以接入独立审计模型（本项目就接 Kimi 做过一轮 AI review）。
- **发**：按 `run_id` 落不可变 JSON + Markdown 快照，`current.json` 指针指向当前版本；快照内容哈希自证，事后篡改会被下一次写入检测出来。

**适用场景**：盯住几个自己关心的主题（开源情报工具、端侧 AI、神经科学……），每周跑一次，拿到的是一份经过过滤、去重、打分、核读的清单，而不是被推荐算法喂出来的信息流。

## ⚠️ 已知 Bug 与攻击面（部署前必读）

1. **HIGH — SSRF 边界声明：DNS preflight 不是 transport pinning**（`src/security/url.js:166-169`，2026-12-01 终审挂账）。`resolveSafeUrl()` 在连接前解析并校验每一跳的 A/AAAA 记录，但 global fetch 之后会再次解析主机名，理论上仍存在 DNS rebinding / TOCTOU 窗口——代码层无法根除。个人单机本地运行风险≈零（信源自配、内网无可打资产）；**部署到与内网服务共存的环境（服务器/组织网络）前，必须加不可绕过的 egress 代理或 pinned dispatcher，否则不应视为生产安全。**

2. **MEDIUM — canonicalize 失败的 URL 原样保留**（`src/sources/normalize.js:29-34`）。`canonicalizeUrl()` 抛错时 raw URL 原样进入 SignalItem，恶意元数据可把 `127.0.0.1`、`javascript:`、凭据 URL 带入候选与发布物。下游任何消费（渲染、二次抓取、转发）前必须自行过滤。

3. **挂账项（2026-12-01 拍板"甲案"：先跑起来再迭代，以下项以 bug 为主线热更新）**：
   - DNS rebinding / TOCTOU 完整防线（与第 1 条同源，egress 代理方案）
   - publication journal（发布日志）
   - budget heartbeat（账本心跳与多进程状态收敛）
   - 历史数据迁移（P2 早期 data 结构 → 现行结构）
   - 真实 source URL 验证（当前仅 fixture 验证）
   - Round6 独立复审尚未完成

4. **2026-12-01 三处临时改动未入冻结包审计**：`config.max_urls=20`、adapters 双向合并（query 支持行 + synthetic_url 行）、sources.json 记忆检索配置。改动已过本地测试，但未走独立审计冻结流程。

5. 其他已知限制：arXiv/RSS 解析器是最小 Atom/XML 提取器；GitHub 适配器无分页与限速恢复；社区适配器为关闭的安全 stub。

## 一键安装

情报台是纯 Node.js（>= 22）CLI，零依赖。**任意终端环境**都能一键装，覆盖普通终端、dsh 手机终端、Termux 等手机第三方终端、WSL、macOS/Linux：

```bash
curl -fsSL https://raw.githubusercontent.com/Eleithetia/qingxi-intelligence-desk-p2/main/install.sh | bash
```

脚本做四件事：检查 Node.js ≥ 22 → 克隆（已存在则 `git pull --ff-only`）→ 生成 `llm-env.sh` 模板 → 跑 `node src/index.js status` 自检。默认装到 `~/qingxi-intelligence-desk`，可用 `QX_INSTALL_DIR=/path` 改。

### Termux / 手机第三方终端（Android）

```bash
pkg install git nodejs
curl -fsSL https://raw.githubusercontent.com/Eleithetia/qingxi-intelligence-desk-p2/main/install.sh | bash
```

### dsh 手机 App 的终端

dsh 内置 Ubuntu 终端自带 node/git，直接跑上面那条 curl 命令即可，无需额外装包。

### Windows（PowerShell / WSL）

有 WSL 就走上面的一键脚本；没有 bash 时手动三行：

```powershell
winget install OpenJS.NodeJS.LTS   # 装 Node.js 22+
git clone https://github.com/Eleithetia/qingxi-intelligence-desk-p2.git
cd qingxi-intelligence-desk-p2
node src/index.js status
```

### 手动安装（任何环境）

```bash
git clone https://github.com/Eleithetia/qingxi-intelligence-desk-p2.git
cd qingxi-intelligence-desk-p2
cp llm-env.example.sh llm-env.sh
node src/index.js status
```

装完继续看下面的「怎么用」。

## 怎么用

### 0. 环境

只需要 Node.js ≥ 22（`node --version` 确认）。没有 npm 依赖，不需要 `npm install`。

```bash
git clone https://github.com/Eleithetia/qingxi-intelligence-desk-p2
cd qingxi-intelligence-desk-p2
npm test        # 可选：跑一遍测试，确认环境正常
```

### 1. 配自己的主题

- `config/profile.md`：你的兴趣范围（纯描述，不参与评分门槛）。
- `config/sources.json`：四路信源。论文填 arXiv 搜索式，代码填 GitHub `owner/repo` 列表，官方填 RSS/Atom 地址，社区保持关闭。
- `config/rubric.md`：五轴评分尺。改它等于改 `prompt_version`，历史快照仍按旧口径可追溯。

### 2. 配 LLM（评分需要）

评分走 OpenAI 兼容接口，任何兼容端点都行（百炼 / DeepSeek / 本地 vLLM…）。key 不写进代码和配置文件：

```bash
cp llm-env.example.sh llm-env.sh   # 填 QX_LLM_API_KEY，必要时改 endpoint/model
source llm-env.sh
```

无 key 时明确返回 `llm_state: missing` / `LLM_KEY_MISSING`，不会静默失败。

### 3. 跑一轮

```bash
node src/index.js status    # 看配置哈希、预算、当前发布
node src/index.js run       # 抓取 + 合并 + 评分，候选落 data/candidates/
node src/index.js brief     # 读当前发布快照（没发布过则返回 NO_PUBLISHED_SNAPSHOT）
```

### 4. 核读，通过才发布

`run` 结束不会自动发布。对认可的候选走 review 子命令（跨轮、跨会话都可以：

```bash
# 按 run_id 找到候选后，逐条批准 / 驳回
node src/index.js review --run 20261201011156_7224d222 --approve cand_a,cand_b --reviewer you
node src/index.js review --run 20261201011156_7224d222 --stale cand_old_version --reviewer you
```

`--review-mode human|ai` 标明核读主体（接入审计模型时用 `ai`）。批准后自动落发布快照，`brief` 立即可读。

离线固定夹具（不需要联网和 key，`--approve all` 仅限夹具验收用）：

```bash
node src/index.js run --fixture test/fixtures/signals.json --approve all
node src/index.js brief
```

## 示例：一轮真实运行

2026-12-01 对"开源情报（OSINT）工具"主题跑了一轮（arXiv 搜索 + 8 个 GitHub 仓库 + Bellingcat/Sector035 RSS）：

```text
signals          45   # 抓到的原始条目
candidates       26   # 去重、合并后的候选
fetch_failed      0
publish_items     5   # 人工/AI 核读通过、当日上限内发布
```

核读发布后的 `brief` 输出形态：

```markdown
# 晴汐情报台随取简报

- run_id: 20261201011156_7224d222
- evidence_status: reviewed

## 1. Signals in the Noise: OSINT and CTI methodologies for detecting rogue AI
- score: 86
- fact_confidence: low · verification: unverified
- source: https://arxiv.org/abs/2606.20610v1
- reviewed_by: kimi
```

分数只是"盲化五轴"的排序信号，`fact_confidence` 才是事实可信度——两者刻意不合成一个数。

## 测试

`npm test` = **101 项全过**，14 个测试文件：

- `url.test.js`：canonicalize / SSRF 门禁 / 重定向逐跳复查 / DNS rebinding 形态 / fail-closed DNS
- `fetch.test.js`：超时、重定向上限、字节上限、charset 检测、失败码
- `scoring.test.js`：盲化输入、JSON 契约（只认 `score` 单键）、三态 LLM、双采样预算预留
- `merge.test.js`：零 LLM 合并、independence_group 去重
- `review-*.test.js`：review binding、review-content-hash、人工核读发布隔离
- `snapshot.test.js` / `store.test.js`：原子快照、run_id 存储路径穿越（PATH_ESCAPE）
- `hardening-lead.test.js`：Round7 两条 HIGH 的 adversarial 回归
- `g6-closure.test.js` / `query-plan.test.js`：G6 核读闭环与 query 计划
- `p2-regression.test.js` / `kimi-followup.test.js`：P2 回归与追补项

`test/fixtures/signals.json` 是离线验收夹具，不代表真实事实；其中事实可信度默认 unknown，只有显式 review 后才可发布。验收对照四条自查：看硬数、翻倒数第二步日志、拿已知答案小样本回放、中间物落盘。

## 目录

- `config/profile.md`：兴趣主题；不定义可信度。
- `config/rules.md`：路由、抓取、评分和人工核读规则。
- `config/sources.json`：四路适配器配置（论文、代码、官方、社区安全 stub）。
- `config/methodology.md`：事实可信度、新闻重要性、研究解释三层声明。
- `config/rubric.md`：唯一评分口径；其 SHA-256 前十位是 `prompt_version`。
- `src/`：核心管线（`security/` 抓取门禁、`sources/` 适配器与 normalize、`scoring/` 评分与预算、`query/` 计划与信源角色、`snapshot.js`、`reviews.js`、`store.js`）。
- `data/raw| candidates| evidence| reviews| publications/`：只增不改的原始资料、候选、证据、核读记录、不可变快照（不入库，本地运行产生）。
- `reviews/`：历轮审计与验证材料（Round1–7、合入记录、挂账清单）。
- `reports/`：随取报告与 review checklist。

## 来源与置信度字段（刻意不合成单一置信度）

- `source_provenance`：`source_id`、`publisher`、`source_url`、`final_url`、`fetched_at`、`raw_ref`、`content_hash`、`source_rating`（S/A/B/C）等；来源等级只说明来源能证明什么，不下放为内容真伪。
- `fact_confidence`：`level`（`low`/`unknown`/人工后可提升）、`confidence_basis`、`verification_level`、`independence_group`、`evidence_refs`；证据不足保持 unknown/low。
- `news_importance` / `interest_score`：新闻重要性与个人兴趣，独立于事实可信度。
- `evidence_status`、`verification`、`reviewed_by`、`reviewed_at`：人工核读后写入。
- `independence_group`：跨信源同一事件只算一份证据；无法确认不强行推断独立。
- `score`/`raw_score`：仅表示盲化五轴评分，不是事实置信度。

## 抓取与安全

`src/security/url.js` 对初始 URL 与每一跳重定向执行 SSRF 门禁：仅 HTTP(S)，拒绝 localhost、内网/保留 IPv4/IPv6、凭据 URL 和特殊协议；抓取前解析主机 A/AAAA 记录并逐个复查（边界见上文攻击面第 1 条）。`canonicalizeUrl()` 去跟踪参数、排序查询参数、移除 hash；`canonicalKey()` 对规范 URL 做 SHA-256 作为幂等去重键。`src/sources/fetch.js`：20 秒单 URL 超时、3 跳上限、响应字节上限、三级 charset 检测（gb2312→GBK/GB18030）。失败码：`FETCH_TIMEOUT`、`HTTP_ERROR`、`AUTH_REQUIRED`、`RATE_LIMITED`、`DECODE_FAILED`、`EXTRACT_EMPTY`、`CONTENT_TRUNCATED`、`BLOCKED_URL`、`CANCELLED`。

**预算四档**（`QX_BUDGET_LIMIT` 白名单，非法值回落 100）：`100`（默认）/`300`/`500`/`1000`，按 UTC 日重置。500 及以上档 run 结束自动落 `reports/review-checklist-<run_id>.md`（按分数降序），要求人工复核后才能发布。

## 参考与致谢

这个项目不是凭空长出来的，也不是一个人写的。

### 参考（只借思想与设计，不复制代码）

- **AI-news-feed 类信息流工具**的工程经验：评分输入与来源脱钩（防偏见）、`is_s_tier` 在兴趣加权前判断、幂等 `url_key`、原子落盘、失败 `skip_reason` 不静默。
- **humanities-workbench**（[hzlm124/humanities-workbench](https://github.com/hzlm124/humanities-workbench)，AGPL-3.0）：内容与代码分离、证据分级与来源路由、反证与分歧审查的方法论。只借设计，不装插件、不抄代码。
- **Bellingcat** 开源调查方法论（[bellingcat.com](https://www.bellingcat.com/)）：来源交叉验证、时间线核对、公开记录优先。
- 论文：*Signals in the Noise*（[arXiv:2606.20610](https://arxiv.org/abs/2606.20610)，OSINT/CTI 方法检测失控 AI）、*COSINT-Agent*（[arXiv:2503.03215](https://arxiv.org/abs/2503.03215)，知识驱动多模态 OSINT 实体-事件-场景图）、*BULLSHINT*（[arXiv:2508.03599](https://arxiv.org/abs/2508.03599)，200 万推文的 OSINT/误导信息甄别）。
- SSRF 防护参考 [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)。

### 致谢

- **川先生**：项目发起人。是他提出"模糊任务、一句话给报告"的设想，这个项目才有了起点；也是他愿意出钱出力，让一个"可能失败的实验"真的跑起来。
- **Kimi（k3.1）**：跨轮候选评估与代码独立审计。今天"先修后传"的清单里，一半是它找出来的问题。
- **ChatGPT / Claude Opus**：早期方案对拍与 Round7 独立审计，设计里那些没走通的岔路，它们帮忙踩过。
- **晴汐（小肥鲸）**：项目主理、实现与验收。代码、测试、断网重试和验收报告，都归她。

谢谢所有一起发力的。
