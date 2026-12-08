#!/usr/bin/env bash
# ==============================================================================
# Quantara 生产环境海外代理（Mihomo）订阅自动化同步与热重载脚本
# Crontab 调度：每日凌晨 04:30 自动拉取更新
# 30 4 * * * /bin/bash /home/ubuntu/quantara/deploy/proxy/update-subscription.sh >> /home/ubuntu/quantara/deploy/proxy/update.log 2>&1
# ==============================================================================
set -e

PROXY_DIR="${PROXY_DIR:-/home/ubuntu/quantara/deploy/proxy}"
SUB_URL="${PROXY_SUBSCRIPTION_URL:?Set PROXY_SUBSCRIPTION_URL environment variable}"
CONFIG_FILE="$PROXY_DIR/config.yaml"
TEMP_FILE="$PROXY_DIR/config.yaml.tmp"
LOG_DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$LOG_DATE] Starting proxy subscription update..."

# 1. 携带 ClashMeta User-Agent 请求订阅接口，确保机场返回 YAML 配置格式（避免返回 base64 裸节点）
if ! curl -sSL -m 30 -H "User-Agent: clash.meta" "$SUB_URL" -o "$TEMP_FILE"; then
    echo "[$LOG_DATE] Error: Failed to download subscription from $SUB_URL"
    rm -f "$TEMP_FILE"
    exit 1
fi

# 2. 基础合法性校验（防止拉取到空文件或错误提示页）
FILE_SIZE=$(wc -c "$TEMP_FILE" | awk '{print $1}')
if [ "$FILE_SIZE" -lt 1024 ]; then
    echo "[$LOG_DATE] Error: Downloaded config is too small ($FILE_SIZE bytes). Aborting."
    rm -f "$TEMP_FILE"
    exit 1
fi

if ! grep -q "proxies:" "$TEMP_FILE"; then
    echo "[$LOG_DATE] Error: Downloaded config does not contain 'proxies:' key. Aborting."
    rm -f "$TEMP_FILE"
    exit 1
fi

# 3. 确保 allow-lan: true 与 bind-address: '*'，允许 Docker 容器网络互相访问代理出口
if grep -q "^allow-lan:" "$TEMP_FILE"; then
    sed -i 's/^allow-lan:.*/allow-lan: true/' "$TEMP_FILE"
else
    sed -i '1s/^/allow-lan: true\n/' "$TEMP_FILE"
fi

if ! grep -q "^bind-address:" "$TEMP_FILE"; then
    sed -i '2s/^/bind-address: "*"\n/' "$TEMP_FILE"
fi

# 4. 自动备份历史配置，并保留最近 7 份版本
if [ -f "$CONFIG_FILE" ]; then
    BACKUP_FILE="$PROXY_DIR/config.yaml.bak.$(date '+%Y%m%d_%H%M%S')"
    cp "$CONFIG_FILE" "$BACKUP_FILE"
    echo "[$LOG_DATE] Backed up current config to $BACKUP_FILE"
    
    ls -t $PROXY_DIR/config.yaml.bak.* 2>/dev/null | tail -n +8 | xargs -r rm -f
fi

# 5. 原子替换生效
mv "$TEMP_FILE" "$CONFIG_FILE"
chmod 644 "$CONFIG_FILE"
echo "[$LOG_DATE] Updated $CONFIG_FILE successfully."

# 6. 重启 Mihomo 代理容器
if sudo docker restart aihot-proxy-1 >/dev/null 2>&1; then
    echo "[$LOG_DATE] aihot-proxy-1 restarted successfully."
elif docker restart aihot-proxy-1 >/dev/null 2>&1; then
    echo "[$LOG_DATE] aihot-proxy-1 restarted successfully."
else
    echo "[$LOG_DATE] Warning: Failed to restart aihot-proxy-1."
fi

echo "[$LOG_DATE] Subscription update finished."
