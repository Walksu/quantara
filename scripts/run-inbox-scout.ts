// Manual trigger for Inbox Intelligence Scout Agent
import { executeInboxScoutRun } from "@aihot/backend/agent/inbox/runner";

async function main() {
  console.log("==================================================");
  console.log("🚀 Starting Manual Run: Inbox Intelligence Scout");
  console.log("==================================================");

  const res = await executeInboxScoutRun();
  console.log("Result:", JSON.stringify(res, null, 2));

  process.exit(res.success ? 0 : 1);
}

main().catch((err) => {
  console.error("Execution failed:", err);
  process.exit(1);
});
