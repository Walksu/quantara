/**
 * QUANTARA - PM2 生产环境多进程守护配置 (ecosystem.config.cjs)
 * 启动命令：pm2 start ecosystem.config.cjs
 * 重启命令：pm2 reload ecosystem.config.cjs
 * 状态查看：pm2 status
 * 日志监控：pm2 logs
 */

module.exports = {
  apps: [
    // 1. Web 渲染层 (React Router SSR, Port 3000)
    {
      name: "quantara-web",
      script: "apps/web/server.ts",
      interpreter: "node",
      node_args: "--env-file-if-exists=.env.production --env-file-if-exists=.env",
      instances: 1, // 可按 CPU 核心数调节为 "max" 或具体数字
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        WEB_PORT: 3000,
      },
      error_file: "logs/web-error.log",
      out_file: "logs/web-out.log",
      merge_logs: true,
      time: true,
    },

    // 2. 核心 API 服务层 (Fastify API, Port 3001)
    {
      name: "quantara-api",
      script: "apps/api/src/main.ts",
      interpreter: "node",
      node_args: "--env-file-if-exists=.env.production --env-file-if-exists=.env",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        API_PORT: 3001,
      },
      error_file: "logs/api-error.log",
      out_file: "logs/api-out.log",
      merge_logs: true,
      time: true,
    },

    // 3. 常驻后台工作进程 (信源抓取、AI 处理流水线、定时发布)
    {
      name: "quantara-worker",
      script: "apps/worker/src/main.ts",
      interpreter: "node",
      node_args: "--env-file-if-exists=.env.production --env-file-if-exists=.env",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "1.5G",
      restart_delay: 5000, // 异常退出时延迟 5 秒重启，防止因外网连通性瞬断频繁循环
      env: {
        NODE_ENV: "production",
      },
      error_file: "logs/worker-error.log",
      out_file: "logs/worker-out.log",
      merge_logs: true,
      time: true,
    },
  ],
};
