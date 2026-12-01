# P3 来源扩展方案（设计稿，不实现）

## 1. 目标与边界

面向“主题 + 模糊范围 + 启发式向心搜集”的插件场景，P3 不应只是继续增加几个 adapter。它需要先把模糊主题变成一个可审计的检索计划，再按同心层扩展，并在证据饱和或预算达到时停止。

本稿只描述来源与检索编排，不改 P2 运行代码；不加入定时推送、周报、B 站主体或 IMPORT HTTP。

## 2. P2 与 P3 的边界

P2 已有固定来源、抓取预算、五轴评分、跨源合并、人工 review 和发布门槛。P3 应复用这些安全边界：

- 公开 HTTP(S) 优先；登录源只记录 `AUTH_REQUIRED`，不保存 cookie。
- 来源等级不得进入盲化评分输入；评分后再用于证据分层。
- 不能确认独立性的结果标记 `independence_group=unknown`。
- 未核读、pending check、失败或 hash 不完整的内容不能进入必读发布。
- 每个 P3 query plan 自己有 URL、并发、LLM 和扩展深度预算。

P3 新增的是 `query_plan`、术语图和来源角色，不改变 P2 的发布安全语义。

## 3. 向心式检索计划

一个主题请求应先生成如下可持久化计划：

```text
seed_topic
ambiguity_candidates
canonical_terms
rings[]
required_evidence_roles
source_quota
stop_conditions
```

### Ring 0：定义与消歧

确认缩写、同义词、别名、领域和时间范围。以“DMN + AMN”为例：

- DMN 通常可展开为 Default Mode Network，但仍需由检索证据确认语境。
- AMN 不能默认展开；至少保留 Autobiographical Memory Network 等候选，直到标题、摘要、作者关键词或权威词表完成消歧。
- 同一缩写的不同展开必须分成不同 `concept_id`，不能因标题相似合并。

### Ring 1：机制与理论

从已确认概念扩展到机制词、任务范式、相关网络、测量指标和替代解释。例如：

- self-referential processing、autobiographical memory、mentalizing、social cognition；
- resting-state connectivity、functional connectivity、dynamic connectivity；
- neural synchrony、inter-brain coupling、hyperscanning；
- narrative self、shared attention 等相邻概念。

Ring 1 只回答“文献如何定义和测量”，不能直接把机制解释成“精神同步已被证明”。

### Ring 2：方法与数据

为每个机制词寻找原始方法、公开数据、分析流程和复现实验。记录 modality、样本、任务、预处理、指标、统计限制和数据许可证。

### Ring 3：应用映射

只有在 Ring 0–2 有足够证据时，才搜索与目标框架的工程映射：哪些变量可观测、哪些只是代理指标、哪些无法从现有实验推出。

### Ring 4：反证与边界

强制加入替代解释、失败复现、方法学批评、样本/任务限制和负结果。没有 Ring 4 的计划不得输出“可用”结论，只能输出“证据不足”。

## 4. 候选来源族

以下是 P3 的候选来源角色，不是已经批准的信源清单；正式启用前仍需逐条做 URL、权限、内容稳定性、评级理由和交叉验证。

### A. 文献发现与权威索引

- PubMed / NCBI E-utilities：医学与神经科学文献的主索引，适合定义、综述、原始研究和 PMID 追踪。
- Europe PMC REST：补充全文、摘要和开放获取状态，适合做可复核链接。
- Crossref：DOI、版本和出版元数据；只作为元数据/去重辅助，不替代正文证据。
- OpenAlex：广覆盖的发现与引用图；适合扩展候选，不单独作为事实证明。
- Semantic Scholar：发现和引用关系辅助；需显式处理限流与聚合误差。

### B. 官方与大型项目

- NIH / NIMH / BRAIN Initiative：术语、项目范围、官方研究背景。
- Human Connectome Project：连接组、脑网络和公开数据项目背景；具体数据访问条件要单独记录。
- Allen Brain Atlas：脑区、细胞类型和空间/解剖背景；不能自动推导心理或意识结论。
- ClinicalTrials.gov：若主题进入临床或干预方向，提供试验注册与状态核对。

### C. 公开数据与方法

- OpenNeuro：BIDS 神经影像数据集发现和复核入口。
- NeuroVault：统计图与结果复用入口；需记录原研究、分析方法和空间标准。
- MNE、Nilearn、fMRIPrep、BIDS 等项目文档/论文：工程可复现性和分析方法证据，不作为生物学结论的替代。
- Zenodo、Figshare 等 DOI 数据存档：适合作为具体数据附件或代码版本来源，必须回链原论文/机构和许可证；聚合搜索命中不能直接升级为高评级信源。

### D. 综述与反证

通过 PubMed/Crossref/OpenAlex 定向寻找系统综述、meta-analysis、方法学比较和复现研究。期刊名称可作为检索约束，但期刊名本身不等于某条结论成立。对 DMN/AMN/神经同步尤其要强制检索：

- 网络定义是否跨研究一致；
- 相关性是否被误读为因果性；
- hyperscanning 的共同刺激、运动、信号泄漏和分析自由度；
- 神经同步是否等同于心理状态同步；
- 样本量、任务范式、预注册和跨实验室复现。

## 5. 来源角色与配额

每个 query plan 不按“来源越多越好”停止，而按证据角色配额停止。建议默认配额：

- 至少 1 个权威定义/官方项目来源；
- 至少 2 个彼此独立的原始研究或系统综述；
- 至少 1 个方法或公开数据来源；
- 至少 1 个替代解释/反证来源；
- 同一 publisher、同一数据集或同一论文派生页面不得计作多个独立来源。

来源元数据应至少保留：`source_id`、`source_role`、`source_rating`、`publisher`、`access_kind`、`independence_group`、`license`、`last_checked_at`、`url_stability` 和 `evidence_scope`。

## 6. 停止条件

满足任一条件即可停止当前环：

1. 连续一环没有新的 canonical term、机制、方法或反证实体；
2. 角色配额已满足且新增结果只重复已有证据；
3. 达到 URL、并发、扩展深度或 LLM 预算；
4. 关键缩写仍有多个无法消歧的含义；此时输出“需人工澄清”，不得继续扩大搜索；
5. 证据只支持类比，无法形成工程映射；输出边界说明，不升级为“可用”。

## 7. 面向“精神同步”的结论格式

最终报告应分开写四种判断：

1. **概念可借用**：DMN/AMN 或神经同步概念可作为框架语言；
2. **机制有证据**：文献对网络、记忆、自我加工或人际同步的何种测量有重复证据；
3. **工程映射可行**：哪些可观测变量能映射到系统指标，映射的代理性质和误差是什么；
4. **只是类比**：哪些“精神同步”表述超过当前实验能支持的范围。

禁止把“脑网络之间有相关活动”直接改写成“两个主体精神状态已经同步”。

## 8. 建议的 P3 第一批来源适配顺序

1. PubMed / Europe PMC：先解决文献与摘要可复核性；
2. Crossref / OpenAlex：补 DOI、版本、引用和去重；
3. NIH/NIMH、HCP、Allen Brain Atlas：补官方项目和定义层；
4. OpenNeuro / NeuroVault：补方法与数据层；
5. DOI 数据存档和方法项目：按具体主题按需启用；
6. 反证检索作为每个 query plan 的强制分支，而不是最后可选步骤。

在真实实现前，应先用一组 DMN/AMN 主题样例做离线 query-plan 回放，检查消歧、环路配额、独立性归组和停止条件，再决定哪些 adapter 进入默认配置。