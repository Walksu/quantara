// Sets the file directory before @aihot/backend/config is imported. Import this first.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "aihot-library-"));
process.env.AIHOT_DATA_DIR = dir;

export const libraryDataDir = dir;
