#!/usr/bin/env bash
# 情报台一键安装 —— Linux / macOS / WSL / Termux / dsh 手机终端
# 用法: curl -fsSL https://raw.githubusercontent.com/Eleithetia/qingxi-intelligence-desk-p2/main/install.sh | bash
# 可选环境变量: QX_INSTALL_DIR（安装目录，默认 ~/qingxi-intelligence-desk）、QX_REPO_URL（仓库地址）
set -euo pipefail

REPO_URL="${QX_REPO_URL:-https://github.com/Eleithetia/qingxi-intelligence-desk-p2.git}"
TARGET="${QX_INSTALL_DIR:-$HOME/qingxi-intelligence-desk}"
NODE_MIN=22

say() { printf '%s\n' "$*"; }
die() { printf '错误: %s\n' "$*" >&2; exit 1; }

# 0. 手机环境提示（Termux / Android）
if [ -n "${PREFIX:-}" ] && printf '%s' "$PREFIX" | grep -qi termux; then
  say "检测到 Termux。若下面报缺包，先执行: pkg install git nodejs"
fi

# 1. 依赖检查
command -v git >/dev/null 2>&1 || die "缺少 git。Debian/Ubuntu: sudo apt install git；Termux: pkg install git；macOS: xcode-select --install"
command -v node >/dev/null 2>&1 || die "缺少 Node.js >= $NODE_MIN。https://nodejs.org/ ；Termux: pkg install nodejs"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge "$NODE_MIN" ] || die "Node.js 版本过低（当前 $(node -v)），需要 >= v$NODE_MIN"

# 2. 克隆或更新
if [ -d "$TARGET/.git" ]; then
  say "已存在安装，更新中: $TARGET"
  git -C "$TARGET" pull --ff-only
else
  say "克隆到: $TARGET"
  git clone --depth 1 "$REPO_URL" "$TARGET"
fi
cd "$TARGET"

# 3. 生成环境模板（不覆盖已有配置）
if [ ! -f llm-env.sh ]; then
  cp llm-env.example.sh llm-env.sh
  say "已生成 llm-env.sh —— 填入 QX_LLM_API_KEY 后评分才可用"
fi

# 4. 自检
say "运行自检: node src/index.js status"
node src/index.js status

# 5. 下一步
say ""
say "安装完成: $TARGET"
say "下一步:"
say "  1. 编辑 $TARGET/llm-env.sh 填入 QX_LLM_API_KEY"
say "  2. cd $TARGET && node src/index.js run    # 抓取一轮（会消耗 LLM 预算）"
say "  3. node src/index.js brief                # 看简报"
say "  4. node src/index.js review --run <run_id> --approve <ids> --reviewer me  # 审核发布"
