import { traceArticlePrimarySource } from "../packages/backend/src/publication/primary-sources.ts";

async function main() {
  const result = await traceArticlePrimarySource("f26tnxn7cy7ai8tzf5yutf6pc");
  console.log("TRACE_RESULT:", JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch(err => {
  console.error("TRACE_ERROR:", err);
  process.exit(1);
});
