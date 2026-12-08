import { sql, closeDb } from "../packages/backend/src/db.ts";

async function main() {
  console.log("==================================================");
  console.log("           QUANTARA 信源详细分类审计报告           ");
  console.log("==================================================\n");

  // 1. Kind breakdown
  const kindStats = await sql`
    SELECT
      kind,
      count(*)::int as total,
      count(*) FILTER (WHERE enabled IS TRUE)::int as enabled,
      count(*) FILTER (WHERE enabled IS TRUE AND health = 'healthy')::int as healthy,
      count(*) FILTER (WHERE enabled IS TRUE AND health = 'degraded')::int as degraded,
      count(*) FILTER (WHERE enabled IS TRUE AND health = 'failing')::int as failing
    FROM sources
    GROUP BY kind
    ORDER BY total DESC
  `;

  console.log("【1. 按信源类型 (kind) 分布统计】");
  for (const k of kindStats) {
    console.log(`  - 类型 [${k.kind.padEnd(12)}]: 总计 ${String(k.total).padStart(3)}, 启用 ${String(k.enabled).padStart(3)} (健康 ${String(k.healthy).padStart(3)}, 降级 ${String(k.degraded).padStart(3)}, 失败 ${String(k.failing).padStart(3)})`);
  }
  console.log("");

  // 2. Failure categorization for enabled sources
  const errorPatterns = await sql`
    SELECT
      CASE
        WHEN last_error LIKE '%Insufficient balance%' OR last_error LIKE '%402%' THEN 'SocialData 额度用尽 (HTTP 402 Insufficient balance)'
        WHEN last_error LIKE '%SOCIALDATA_API_KEY%' THEN 'SocialData API Key 未配置'
        WHEN last_error LIKE '%fetch failed%' THEN '网络/代理连接失败 (fetch failed)'
        WHEN last_error LIKE '%404%' THEN '上游 404 Not Found (页面或 Feed 地址失效)'
        WHEN last_error LIKE '%403%' THEN '上游 403 Forbidden (反爬/WAF拦截)'
        WHEN last_error LIKE '%no items matched%' THEN 'HTML 规则未匹配到内容 (选择器失效/页面改版)'
        WHEN last_error LIKE '%500%' OR last_error LIKE '%502%' OR last_error LIKE '%503%' OR last_error LIKE '%504%' THEN '上游 50x 服务端报错'
        WHEN last_error LIKE '%timeout%' OR last_error LIKE '%ETIMEDOUT%' THEN '网络超时'
        WHEN last_error IS NULL OR last_error = '' THEN '无错误信息 (仅降级/无最新数据)'
        ELSE substring(last_error from 1 for 50)
      END as category,
      count(*)::int as source_count,
      array_agg(id ORDER BY fail_count DESC) as source_ids
    FROM sources
    WHERE enabled IS TRUE AND (health IN ('failing', 'degraded') OR fail_count > 0)
    GROUP BY 1
    ORDER BY source_count DESC
  `;

  console.log("【2. 启用中异常信源的根因分类】");
  for (const ep of errorPatterns) {
    console.log(`\n▶ [${ep.source_count} 个信源] 原因: ${ep.category}`);
    console.log(`  涉及信源列表: ${ep.source_ids.slice(0, 15).join(", ")}${ep.source_ids.length > 15 ? ` ... 等共 ${ep.source_ids.length} 个` : ""}`);
  }
  console.log("\n");

  // 3. Inspect recent "fetch failed" in fetch_runs: are they still happening or was it temporary?
  const recentFetchFailed = await sql`
    SELECT
      source_id,
      started_at,
      status,
      error
    FROM fetch_runs
    WHERE error LIKE '%fetch failed%'
    ORDER BY started_at DESC
    LIMIT 10
  `;

  console.log("【3. 最近的 fetch failed 任务排查】");
  for (const r of recentFetchFailed) {
    console.log(`  - [${new Date(r.started_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}] ${r.source_id}: ${r.error}`);
  }
  console.log("");

  // 4. Non-SocialData failing sources detailed list
  const nonXFailing = await sql`
    SELECT
      s.id,
      s.name,
      s.kind,
      s.tier,
      s.health,
      s.fail_count,
      s.last_fetch_at,
      coalesce(s.config->>'feedUrl', s.config->>'url', s.config->>'target', '') as url,
      s.last_error
    FROM sources s
    WHERE s.enabled IS TRUE
      AND (s.health IN ('failing', 'degraded') OR s.fail_count > 0)
      AND (s.last_error NOT LIKE '%Insufficient balance%' AND s.last_error NOT LIKE '%402%')
    ORDER BY s.fail_count DESC, s.last_fetch_at DESC NULLS LAST
  `;

  console.log(`【4. 非 SocialData 异常信源逐一诊断 (共 ${nonXFailing.length} 个)】`);
  for (const s of nonXFailing) {
    console.log(`--------------------------------------------------`);
    console.log(`[${s.health.toUpperCase()}] ${s.name} (${s.id}) [${s.kind}] FailCount: ${s.fail_count}`);
    console.log(`  URL:  ${s.url}`);
    console.log(`  时间: ${s.last_fetch_at ? new Date(s.last_fetch_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) : "从未"}`);
    console.log(`  错误: ${(s.last_error || "无").trim().replace(/\n/g, " ")}`);
  }

  await closeDb();
}

main().catch(async (e) => {
  console.error(e);
  await closeDb().catch(() => {});
  process.exit(1);
});
