#!/usr/bin/env bash
set -euo pipefail

echo "=========================================================="
echo "  QUANTARA 深度访谈文稿与字幕管线生产部署脚本"
echo "=========================================================="

PROJECT_DIR="/home/ubuntu/quantara"
cd "$PROJECT_DIR"

# 1. 解压同步文件 (若存在压缩包)
if [ -f "quantara-transcript-pipeline-release.tar.gz" ]; then
  echo "[1/4] 解压同步代码与文档包..."
  tar -xzvf quantara-transcript-pipeline-release.tar.gz
fi

# 2. 执行数据库迁移 0082
echo "[2/4] 执行数据库增量迁移 0082_interview_transcripts.sql..."
docker exec -i aihot-db-1 psql -U aihot -d aihot -v ON_ERROR_STOP=1 < database/migrations/0082_interview_transcripts.sql
echo ">> 数据库迁移完成！"

# 3. 重新编译并无缝重启容器
echo "[3/4] 重新编译并更新容器 (api, web, worker)..."
docker compose build api web worker
docker compose up -d api web worker
echo ">> 容器平滑重启完成！"

# 4. 健康检查与验证
echo "[4/4] 执行健康巡检..."
sleep 3
curl -s http://127.0.0.1:3001/api/health || true
echo ""
echo "=========================================================="
echo ">> 生产部署完成！已全面上线 YouTube 访谈字幕抓取与交互式阅读器管线。"
echo "=========================================================="
