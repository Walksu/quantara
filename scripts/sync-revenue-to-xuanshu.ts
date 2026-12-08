// Synchronizes historical Quantara payment orders to XUANSHU revenue central platform.
// Safe and idempotent.
import { closeDb } from "@aihot/backend/db";
import { syncHistoricalRevenueToXuanshu, xuanshuConfig } from "@aihot/backend/revenue/xuanshu";

async function main() {
  const cfg = xuanshuConfig();
  console.log(`[sync-revenue] Checking XUANSHU integration configuration...`);
  console.log(`  Base URL:    ${cfg.baseUrl || "(not set)"}`);
  console.log(`  Product Key: ${cfg.productKey}`);
  console.log(`  API Key:     ${cfg.apiKey ? `${cfg.apiKey.slice(0, 10)}...` : "(not set)"}`);
  console.log(`  Enabled:     ${cfg.enabled}`);

  if (!cfg.enabled) {
    console.error(`[sync-revenue] Error: XUANSHU_REVENUE_URL or XUANSHU_REVENUE_KEY is missing in environment variables.`);
    process.exit(1);
  }

  console.log(`[sync-revenue] Querying paid/refunded orders from Quantara database...`);
  const result = await syncHistoricalRevenueToXuanshu();
  console.log(`[sync-revenue] Scanned orders:`);
  console.log(`  PayPal captured/refunded orders:   ${result.paypalCount}`);
  console.log(`  Domestic (WeChat/Alipay) orders:   ${result.cnCount}`);
  console.log(`[sync-revenue] Batch report response from XUANSHU:`);
  console.log(`  Accepted:   ${result.batchResult.accepted}`);
  console.log(`  Duplicated: ${result.batchResult.duplicated}`);
  console.log(`  Failed:     ${result.batchResult.failedCount}`);

  await closeDb();
  console.log(`[sync-revenue] Synchronization completed successfully.`);
}

main().catch(async (err) => {
  console.error(`[sync-revenue] Synchronization failed:`, err);
  await closeDb().catch(() => {});
  process.exit(1);
});
