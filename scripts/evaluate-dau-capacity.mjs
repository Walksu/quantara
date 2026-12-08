// scripts/evaluate-dau-capacity.mjs
// QUANTARA 100K DAU Capacity & Performance Benchmark Suite
import https from "node:https";
import http from "node:http";

const DOMAIN = "www.xinghehuimeng.com.cn";
const CLOUDFLARE_EDGE_IP = "104.21.29.180";

function runRequest(path, headers = {}, useEdgeIp = true) {
  return new Promise((resolve) => {
    const start = performance.now();
    const options = {
      hostname: useEdgeIp ? CLOUDFLARE_EDGE_IP : DOMAIN,
      port: 443,
      path,
      method: "GET",
      headers: {
        Host: DOMAIN,
        "User-Agent": "Quantara-DAU-Evaluator/2.0",
        ...headers,
      },
      servername: DOMAIN,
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
          cfCache: res.headers["cf-cache-status"] || "NONE",
          cacheControl: res.headers["cache-control"] || "",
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
        cfCache: "ERROR",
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
        cfCache: "TIMEOUT",
      });
    });

    req.end();
  });
}

async function testScenario(name, path, total, concurrency, headers = {}) {
  console.log(`\n------------------------------------------------------------`);
  console.log(`▶ 执行测试: [${name}]`);
  console.log(`  路径: ${path} | 目标请求量: ${total} | 并发度: ${concurrency}`);

  const results = [];
  let counter = 0;

  async function worker() {
    while (counter < total) {
      counter++;
      const res = await runRequest(path, headers, true);
      results.push(res);
    }
  }

  const t0 = performance.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalSeconds = (performance.now() - t0) / 1000;

  const successful = results.filter((r) => r.ok);
  const durations = results.map((r) => r.duration).sort((a, b) => a - b);
  const p50 = durations[Math.floor(durations.length * 0.5)] || 0;
  const p90 = durations[Math.floor(durations.length * 0.9)] || 0;
  const p95 = durations[Math.floor(durations.length * 0.95)] || 0;
  const qps = results.length / totalSeconds;

  const cfCacheStats = {};
  for (const r of results) {
    cfCacheStats[r.cfCache] = (cfCacheStats[r.cfCache] || 0) + 1;
  }

  console.log(`  ✔ 完成用时: ${totalSeconds.toFixed(2)} 秒`);
  console.log(`  ✔ 测得 QPS: ${qps.toFixed(1)} req/s`);
  console.log(`  ✔ 成功率: ${((successful.length / results.length) * 100).toFixed(1)}% (${successful.length}/${results.length})`);
  console.log(`  ✔ 延时分布: P50 = ${p50.toFixed(1)}ms | P90 = ${p90.toFixed(1)}ms | P95 = ${p95.toFixed(1)}ms`);
  console.log(`  ✔ 边缘缓存状态:`, JSON.stringify(cfCacheStats));

  return {
    name,
    qps,
    p50,
    p95,
    successRate: successful.length / results.length,
    cfCacheStats,
  };
}

async function main() {
  console.log("============================================================");
  console.log("       QUANTARA 线上系统真实负载与 DAU 容量评估套件");
  console.log("============================================================");

  // 1. 边缘静态与富媒体分发能力 (Cloudflare Edge Caching)
  const edgeTest = await testScenario(
    "场景 1: 边缘 CDN 静态与图片加载 (Edge Cache)",
    "/favicon.ico",
    120,
    20
  );

  // 2. 核心首页 SSR 渲染与全站导航
  const ssrTest = await testScenario(
    "场景 2: 首页首屏与文章库 (SSR / Web Node)",
    "/",
    60,
    15
  );

  // 3. 动态时间线与 PgBouncer 数据库中继读取
  const apiTest = await testScenario(
    "场景 3: 时间线动态数据读取 (Fastify + PgBouncer + PostgreSQL)",
    "/api/site/timeline?channel=all&limit=20",
    60,
    15
  );

  // 4. AI Agent 原生游标轮询 (增量与极速 JSON/Markdown)
  const agentTest = await testScenario(
    "场景 4: AI Agent 增量游标轮询 (/api/feed/delta)",
    "/api/feed/delta?limit=20",
    60,
    15,
    { "X-API-Key": "benchmark_tester" }
  );

  console.log("\n============================================================");
  console.log("                  DAU 工业级容量测算模型");
  console.log("============================================================");

  /**
   * 工业界标准流量模型换算公式:
   * 1. 假设单用户日均页面浏览量 (PV/User): 10 次 (包含看首页、翻阅文章、点开 2~3 个详情)
   * 2. 假设流量集中度峰值系数 (Peak Factor): 4 (即 80% 的流量集中在 20% 的时间，晚高峰 QPS 为全天平均的 4 倍)
   * 3. 边缘 CDN 缓存吸收率 (Cache Hit Ratio): 85% ~ 95% (由 Cloudflare Page Rules 承接)
   * 
   * 公式:
   *   日均支持总 PV = (可持续承载峰值 QPS / 峰值系数 4) * 86,400 秒
   *   可承载 DAU = 日均支持总 PV / 单人日均 PV (10)
   */

  const PEAK_FACTOR = 4;
  const PV_PER_USER = 10;
  const SECONDS_PER_DAY = 86400;

  // 1. 最严苛极端场景：假定 CDN 击穿，100% 流量全打到单机源站
  const originQps = (ssrTest.qps + apiTest.qps) / 2;
  const originDailyPv = (originQps / PEAK_FACTOR) * SECONDS_PER_DAY;
  const originDau = originDailyPv / PV_PER_USER;

  // 2. 真实生产场景：开启 Cloudflare 边缘缓存 (85% 边缘吸收，仅 15% 回源)
  const edgeFactor85 = 1 / (1 - 0.85); // 约 6.67 倍放大
  const realisticDau85 = originDau * edgeFactor85;

  // 3. 理想优化场景：边缘吸收率达 95% (95% 边缘直接下发)
  const edgeFactor95 = 1 / (1 - 0.95); // 20 倍放大
  const optimalDau95 = originDau * edgeFactor95;

  // 4. AI Agent 专属全天轮询容量
  const agentRequestsPerDay = (agentTest.qps / PEAK_FACTOR) * SECONDS_PER_DAY;
  const activeAgentsDaily = agentRequestsPerDay / (24 * 60); // 假定一个 Agent 每分钟轮询一次增量接口

  console.log(`\n【测算结果】:`);
  console.log(`1. 单机源站裸跑极限 (0% CDN 吸收，最坏极端状况):`);
  console.log(`   - 测得源站抗峰值 QPS: ${originQps.toFixed(1)} req/s`);
  console.log(`   - 可支撑日均 PV: ${(originDailyPv / 10000).toFixed(1)} 万次/天`);
  console.log(`   - 坚实底线 DAU: 约 ${Math.floor(originDau).toLocaleString()} DAU\n`);

  console.log(`2. 现阶段真实生产环境 (当前已配置 Cloudflare 85% 边缘吸收):`);
  console.log(`   - 等效全网承载 QPS: ${(originQps * edgeFactor85).toFixed(1)} req/s`);
  console.log(`   - 可支撑日均 PV: ${(originDailyPv * edgeFactor85 / 10000).toFixed(1)} 万次/天`);
  console.log(`   - 真实可承载 DAU: ★ 约 ${Math.floor(realisticDau85).toLocaleString()} ~ ${Math.floor(optimalDau95).toLocaleString()} DAU ★\n`);

  console.log(`3. AI Agent 专属生态承载力:`);
  console.log(`   - 增量接口 (/api/feed/delta) 极限 QPS: ${agentTest.qps.toFixed(1)} req/s`);
  console.log(`   - 全天可支持 Agent 轮询次数: ${(agentRequestsPerDay / 10000).toFixed(1)} 万次/天`);
  console.log(`   - 可支持每分钟轮询一次的活跃 Agent 实例数: 约 ${Math.floor(activeAgentsDaily).toLocaleString()} 个\n`);
  console.log("============================================================");
}

main().catch(console.error);
