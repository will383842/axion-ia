/**
 * Des fonctions internes, sans contrôle de session, ne doivent pas être des Server Actions.
 * Les modules suivis par la garde du worker ne peuvent pas importer `server-only` (cf.
 * `tests/unit/ci/aucun-module-du-worker-nimporte-server-only.spec.ts`).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(resolve(__dirname, "../../..", f), "utf8");

const RESERVES_AU_SERVEUR = [
  "src/server/actions/knowledge/annotations.ts",
  "src/server/actions/knowledge/collections.ts",
];
const SUIVIS_PAR_LE_WORKER = [
  "src/server/content-gen/shared/activity-log.ts",
  "src/server/content-gen/audit-log.ts",
  "src/server/actions/content-gen/_settings.ts",
];

describe("fonctions internes", () => {
  it.each([...RESERVES_AU_SERVEUR, ...SUIVIS_PAR_LE_WORKER])("%s n'est pas « use server »", (f) => {
    expect(lire(f)).not.toMatch(/^\s*["']use server["']/m);
  });

  it.each(RESERVES_AU_SERVEUR)("%s est réservé au serveur", (f) => {
    expect(lire(f)).toMatch(/^import "server-only";/m);
  });
});
