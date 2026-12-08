# Quantara 生产环境正式上线与运维部署指南 (Production Launch Guide)

本文档为 **Quantara** 全系统正式上线生产服务器的端到端操作指南。系统采用三进程架构（Web SSR + Fastify API + 常驻后台 Worker），通过 Nginx 反向代理统一对外提供高可用 HTTPS 服务。

---

## 1. 生产架构概览

```mermaid
flowchart TD
    Client["🌐 终端用户浏览器 / 移动端"] -->|HTTPS 443| Nginx["Nginx 网关 (反向代理 + SSL + Gzip)"]
    
    subgraph QuantaraCluster ["生产主机 (Node.js 24 + PM2 守护)"]
        Nginx -->|"/* (静态资源 / SSR 页面)"| Web["quantara-web (Port 3000)<br/>React Router v7 SSR"]
        Nginx -->|"/api/* (接口请求)"| API["quantara-api (Port 3001)<br/>Fastify 高性能 API"]
        
        Worker["quantara-worker (常驻 Daemon)<br/>信源采集 · LLM 处理 · 自动发文"]
    end
    
    subgraph DataLayer ["数据与持久化层"]
        API --> PG[("PostgreSQL 16+ 数据库")]
        Worker --> PG
        Worker --> ExtSources["外部 256+ 信源 (RSS / CASP / X / Web)"]
    end

    subgraph AuthLayer ["第三方认证"]
        Web <--> GoogleOAuth["Google OAuth 2.0 (正式域名回调)"]
        API <--> GoogleOAuth
    end
```

---

## 2. 云服务器基础环境准备 (以 Ubuntu 22.04 / 24.04 为例)

### 2.1 安装 Node.js 24.x LTS 与构建工具
```bash
# 1. 导入 Node.js 24 源
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -

# 2. 安装 Node.js 与 Git、编译工具
sudo apt-get update
sudo apt-get install -y nodejs git build-essential

# 3. 验证版本 (需要 >= 24.11)
node -v
npm -v

# 4. 全局安装 PM2 进程守护工具
sudo npm install -g pm2
```

### 2.2 安装并配置 PostgreSQL
```bash
sudo apt-get install -y postgresql postgresql-contrib

# 创建专属业务数据库与用户
sudo -u postgres psql -c "CREATE USER quantara WITH PASSWORD '设置你的高强度密码';"
sudo -u postgres psql -c "CREATE DATABASE quantara_prod OWNER quantara;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE quantara_prod TO quantara;"
```

### 2.3 安装 Nginx 与 Certbot (SSL 证书)
```bash
sudo apt-get install -y nginx certbot python3-certbot-nginx
```

---

## 3. 代码拉取与生产环境配置

### 3.1 克隆代码与目录初始化
```bash
# 推荐部署目录
sudo mkdir -p /var/www/quantara
sudo chown -R $USER:$USER /var/www/quantara
cd /var/www/quantara

git clone <你的Git仓库地址> .
```

### 3.2 配置生产环境变量 (.env)
复制模板并编辑：
```bash
cp .env.production.example .env
nano .env
```

**关键必填项检查清单**（已为您预填在 `.env.production` 中）：
| 变量名 | 说明 | 您的实际生产值 |
|---|---|---|
| `SITE_URL` | 正式公网访问域名（无末尾斜杠） | `https://www.xinghehuimeng.com.cn` |
| `DATABASE_URL` | 生产 PostgreSQL 连接串 | `postgres://postgres:<POSTGRES_PASSWORD>@127.0.0.1:5432/myhot?sslmode=prefer` |
| `SESSION_SECRET` | Cookie 会话签名秘钥（强随机） | 使用 `openssl rand -hex 32` 生成 64 位安全 Hex 字符 |
| `ADMIN_PASSWORD` | 管理后台独立密码（≥12位） | `<ADMIN_PASSWORD>` |
| `GOOGLE_CLIENT_ID` | Google OAuth 客户端 ID | `<GOOGLE_CLIENT_ID>.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 密钥 | `<GOOGLE_CLIENT_SECRET>` |
| `GOOGLE_REDIRECT_URI` | 生产回调地址 | `https://www.xinghehuimeng.com.cn/auth/callback/google` |

> [!IMPORTANT]
> **Google OAuth 控制台配置核对**：
> 您的 Google Cloud 凭证文件中已成功配置了 `https://www.xinghehuimeng.com.cn/auth/callback/google`，线上部署后可直接免配置登录！

---

## 4. 一键自动化部署

代码仓库已内置一键部署脚本 `deploy/deploy.sh`，执行以下命令即可全自动完成依赖安装、TS 类型检查、数据库 Migration、前端 SSR 编译以及 PM2 无停机重载：

```bash
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

### 查看服务状态
```bash
pm2 status
```
正常应显示 3 个进程在线：
- `quantara-web` (online, port 3000)
- `quantara-api` (online, port 3001)
- `quantara-worker` (online, 常驻抓取)

配置服务器开机自启：
```bash
pm2 startup
pm2 save
```

---

## 5. Nginx 网关与 HTTPS 证书生效

### 5.1 配置 Nginx 反向代理
复制项目预置配置（已填好您的域名）：
```bash
sudo cp deploy/nginx/quantara.conf /etc/nginx/sites-available/quantara.conf

# 启用站点并测试
sudo ln -sf /etc/nginx/sites-available/quantara.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 5.2 自动申领 Let's Encrypt 免费 SSL 证书
```bash
sudo certbot --nginx -d www.xinghehuimeng.com.cn -d xinghehuimeng.com.cn
```
Certbot 会自动验证域名并配置好 HTTPS 自动续期。

---

## 6. 日常运维与监控

### 6.1 查看日志
```bash
# 实时聚合滚动日志
pm2 logs

# 单独查看后台抓取采集工作流日志
pm2 logs quantara-worker

# 查看 API 报错日志
pm2 logs quantara-api --err
```

### 6.2 后续代码热更新
日常代码更新仅需在生产服务器执行：
```bash
git pull
./deploy/deploy.sh
```
PM2 将使用 reload 模式平滑更新，终端用户访问不受中断。

---

## 7. 零重启大模型在线切换与 API Key 运维管理

部署上线后，**无需登录服务器手动打开 `.env` 修改密钥**，您可以在后台界面直接可视化管理：

1. 打开浏览器访问：`https://www.xinghehuimeng.com.cn/admin/models`
2. 页面顶部内置「🤖 全局核心大模型与 API Key 配置」控制台：
   - **预设服务商一键切换**：支持 Command Code (GOAT 套餐)、OpenCode (Go 套餐 / Zen 网关)、DeepSeek 官方、阿里云百炼 (通义千问)、智谱清言、OpenAI 官方、自定义兼容端点等；
   - **即时替换 API Key**：支持实时修改，密钥经过加密存储并在界面脱敏保护（`user_8W••••3ETQ`），留空时自动保留原密钥；
   - **快捷模型推荐标签**：点击常用模型标签（如 `qwen3.8-flash`、`deepseek-flash`、`Qwen/Qwen3.8-Flash`、`deepseek-chat` 等）快速填入；
   - **⚡ 连通性测试 (Ping)**：保存前可点击一键测试，实时反馈与大模型服务商的通信延迟与回复状态；
   - **💾 零重启热生效**：点击「保存并立即生效」，系统直接热重载内存环境变量并持久化存储，无需重启 PM2 进程，后续全站文章打分、摘要总结、观点提炼即刻使用新模型！

