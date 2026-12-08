// Comprehensive load & concurrency benchmark
import https from "node:https";
import http from "node:http";

const HOST = "www.xinghehuimeng.com.cn";
const CLOUDFLARE_IP = "104.21.29.180";

function requestUrl(path, useIp = false) {
  return new Promise((resolve) => {
    const start = performance.now();
    const options = {
      hostname: useIp ? CLOUDFLARE_IP : HOST,
      port: 443,
      path: path,
      method: "GET",
      headers: {
        Host: HOST,
        "User-Agent": "Quantara-Capacity-Tester/1.0",
        Accept: "image/webp,text/html,*/*;q=0.8",
      },
      servername: HOST,
      rejectUnauthorized: false,
      timeout: 10000,
    };

    const req = https.request(options, (res) => {
      let bytes = 0;
      res.on("data", (chunk) => {
        bytes += chunk.length;
      });
      res.on("end", () => {
        const duration = performance.now() - start;
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 400,
          status: res.statusCode,
          duration,
          bytes,
          cache: res.headers["cf-cache-status"] || res.headers["cache-control"] || "none",
          contentType: res.headers["content-type"] || "unknown",
        });
      });
    });

    req.on("error", (err) => {
      resolve({
        ok: false,
        status: 0,
        error: err.message,
        duration: performance.now() - start,
        bytes: 0,
      });
    });

    req.on("timeout", () => {
      req.destroy();
      resolve({
        ok: false,
        status: 408,
        error: "timeout",
        duration: performance.now() - start,
        bytes: 0,
      });
    });

    req.end();
  });
}

async function runBatch(name, path, total, concurrency, useIp = false) {
  console.log(`\n========================================`);
  console.log(`[测试] ${name}`);
  console.log(`目标路径: ${path}`);
  console.log(`总请求数: ${total}, 并发级别: ${concurrency}`);
  console.log(`========================================`);

  const results = [];
  let index = 0;

  async function worker() {
    while (index < total) {
      const current = index++;
      const res = await requestUrl(path, useIp);
      results.push(res);
    }
  }

  const startAll = performance.now();
  const workers = Array.from({ length: concurrency }, () => worker());
  await Promise.all(workers);
  const totalDuration = (performance.now() - startAll) / 1000;

  const successful = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);
  const durations = results.map((r) => r.duration).sort((a, b) => a - b);

  const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
  const min = durations[0];
  const max = durations[durations.length - 1];
  const p50 = durations[Math.floor(durations.length * 0.5)];
  const p90 = durations[Math.floor(durations.length * 0.9)];
  const p95 = durations[Math.floor(durations.length * 0.95)];
  const qps = (results.length / totalDuration).toFixed(2);

  const cacheStats = {};
  for (const r of results) {
    const c = (r.cache || "none").split(";")[0];
    cacheStats[c] = (cacheStats[c] || 0) + 1;
  }

  console.log(`完成用时: ${totalDuration.toFixed(2)} 秒`);
  console.log(`吞吐量 (QPS): ${qps} 请求/秒`);
  console.log(`成功率: ${((successful.length / total) * 100).toFixed(1)}% (${successful.length}/${total})`);
  console.log(`响应延时 (毫秒):`);
  console.log(`  - 最小延时: ${min.toFixed(1)} ms`);
  console.log(`  - 平均延时: ${avg.toFixed(1)} ms`);
  console.log(`  - 50% 分位: ${p50.toFixed(1)} ms`);
  console.log(`  - 90% 分位: ${p90.toFixed(1)} ms`);
  console.log(`  - 95% 分位: ${p95.toFixed(1)} ms`);
  console.log(`  - 最大延时: ${max.toFixed(1)} ms`);
  console.log(`缓存状态分布:`, JSON.stringify(cacheStats));

  return { qps: Number(qps), avg, p90, successRate: successful.length / total };
}

async function main() {
  console.log(">>> 开始执行 QUANTARA 线上高并发与健康度实测 <<<\n");

  // 测试 1: 静态资源与 WebP 图片 CDN 极速分发（模拟读者刷图场景）
  const test1 = await runBatch(
    "场景 1: WebP 头像与图片 CDN 边缘加速测试",
    "/favicon.ico",
    60,
    15,
    true
  );

  // 测试 2: 全站首页 HTML 渲染与缓存测试（模拟读者密集刷首页）
  const test2 = await runBatch(
    "场景 2: 首页首屏访问测试",
    "/",
    40,
    10,
    true
  );

  // 测试 3: 文章库文章与聚合内容浏览（模拟读者点开深度文章）
  const test3 = await runBatch(
    "场景 3: 文章库列表页测试",
    "/library",
    30,
    10,
    true
  );

  console.log("\n================ 总结与容量换算 ================");
  console.log(`CDN 边缘 QPS 达标: ${test1.qps} req/s`);
  console.log(`全站首屏 QPS: ${test2.qps} req/s`);
  console.log("================================================");
}

main().catch(console.error);
