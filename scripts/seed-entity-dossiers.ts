import { sql, closeDb } from "@aihot/backend/db";
import { seedEntityDossiers } from "@aihot/backend/entities/seed-dossiers";

async function main() {
  console.log("Seeding living entity dossiers and evolution timelines...");
  await seedEntityDossiers();
  console.log("Living entity dossiers and evolution timelines seeded successfully!");
  await closeDb();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
