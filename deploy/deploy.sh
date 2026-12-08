#!/usr/bin/env bash
# ==============================================================================
# QUANTARA 一键自动化部署脚本 (deploy.sh)
# 用法：./deploy/deploy.sh
# ==============================================================================

set -e # 遇到错误立即中断

echo "=================================================="
echo "🚀 开始部署 QUANTARA 生产服务..."
echo "时间: $(date '+%Y-%m-%d %H:%M:%S')"
echo "=================================================="

# 1. 确保目录为项目根目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${ROOT_DIR}"

# 2. 检查 .env 生产环境变量文件是否存在
if [ ! -f ".env" ]; then
  echo "❌ 错误: 根目录下未检测到 .env 生产配置文件！"
  echo "请先从 .env.production.example 复制并填写必要秘钥：cp .env.production.example .env"
  exit 1
fi

# 3. 创建日志目录
mkdir -p logs

# 4. 安装/同步依赖
echo "📦 [1/5] 安装与更新 npm 依赖..."
npm install --include=dev

# 5. 执行全系统类型检查
echo "🔍 [2/5] 执行 TypeScript 静态类型检查..."
npm run typecheck

# 6. 执行数据库迁移 (0001 -> 最新)
echo "🗄️ [3/5] 执行数据库迁移 (db:migrate)..."
npm run db:migrate

# 7. 打包前端生产构建 (React Router SSR & Assets)
echo "⚡ [4/5] 打包前端生产资源 (npm run build)..."
npm run build

# 8. PM2 无停机重载 / 启动
echo "🔄 [5/5] PM2 重载服务进程..."
if command -v pm2 &> /dev/null; then
  pm2 reload ecosystem.config.cjs || pm2 start ecosystem.config.cjs
  pm2 save
  echo "✅ 进程状态如下："
  pm2 status
else
  echo "⚠️ 提示: 未检测到全局 pm2 命令。可通过 'npm install -g pm2' 安装后守护运行。"
  echo "你可以手动使用 node 启动：npm run start:web / npm run start:api / npm run start:worker"
fi

echo "=================================================="
echo "🎉 QUANTARA 生产部署成功完成！"
echo "=================================================="
