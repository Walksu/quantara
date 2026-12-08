// Manual trigger for Source Discovery Scout Agent
import { runSourceScoutAgent } from "@aihot/backend/agent/personas/source-scout";

async function main() {
  console.log("==================================================");
  console.log("🚀 Starting Verbose Run: Source Discovery Scout");
  console.log("==================================================");

  const res = await runSourceScoutAgent();
  console.log("Success:", res.success);
  console.log("Iterations:", res.iterations);
  for (const trace of res.traces) {
    console.log(`\n--- Step ${trace.step} ---`);
    if (trace.thought) console.log("Thought:", trace.thought);
    for (const tc of trace.toolCalls) {
      console.log(`Tool: ${tc.name}`);
      console.log(`Args:`, JSON.stringify(tc.arguments, null, 2));
      console.log(`Output:`, JSON.stringify(tc.output, null, 2).slice(0, 500));
    }
  }

  process.exit(res.success ? 0 : 1);
}

main().catch((err) => {
  console.error("Execution failed:", err);
  process.exit(1);
});
