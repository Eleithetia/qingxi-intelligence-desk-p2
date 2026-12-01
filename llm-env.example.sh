# 情报台 LLM 评分配置模板（百炼 token-plan）
# 用法：cp llm-env.example.sh llm-env.sh，填入真实 key 后
#       source llm-env.sh && node src/index.js run
export QX_LLM_API_KEY="在这里填你的百炼 API key"
export QX_LLM_ENDPOINT="https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions"
export QX_LLM_MODEL="qwen3.8-max"
export QX_BUDGET_LIMIT="${QX_BUDGET_LIMIT:-100}"
QX_LLM_TIMEOUT_MS=90000
