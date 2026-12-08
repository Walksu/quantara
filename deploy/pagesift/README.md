# PageSift 本地高性能提取引擎 (YOLOW92/pagesift)

PageSift 是 Quantara 的底层网页正文抓取与清洗引擎，采用纯 Rust 编写、NUMA 本地化网络反应堆与内存受限设计（Zero OOM）。

## 核心特性
- **性能与内存安全**：手写 HTTP/1.1 reactor，受 systemd / cgroup 1GB 内存配额约束，绝不发生内存泄漏或 OOM 崩溃。
- **协议兼容**：原生兼容 Firecrawl v1/v2 API 与 Jina Reader API，支持一键热切换与平滑回退。
- **出海代理整合**：通过 `proxy = "http://172.18.0.4:7890"` 路由出海流量，兼顾国内外部署环境。
- **纯净 Markdown**：内置噪音消除、真实代码块保护与反爬状态检测。

## 运行与运维命令
- 查看服务运行状态：`sudo systemctl status pagesift`
- 查看实时运行日志：`sudo journalctl -u pagesift -f`
- 重启服务：`sudo systemctl restart pagesift`
- 服务监听端口：`http://0.0.0.0:3002`（容器内通过 `http://172.18.0.1:3002` 访问）
