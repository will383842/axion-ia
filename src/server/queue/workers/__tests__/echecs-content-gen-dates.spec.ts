/** Chaque écriture d'un échec de contenu pose sa date : la cloche s'en sert. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) =>
  readFileSync(join(process.cwd(), "src/server/queue/workers", f), "utf8");

/** Les objets `{ … }` (sans accolade imbriquée) qui posent un statut d'échec avec ces mots. */
const ecritures = (source: string, motif: RegExp) =>
  (source.match(/\{[^{}]*\}/g) ?? []).filter((bloc) => motif.test(bloc));

describe("date des échecs de contenu", () => {
  it.each([
    ["content-publish-worker.ts", /status: "failed", errorMessage: errMsg/],
    ["content-publish-worker.ts", /status: "quarantined_factcheck",\s*errorMessage/],
    ["content-fact-check-worker.ts", /status: "quarantined_factcheck"/],
    ["content-gen-worker.ts", /status: "failed", errorMessage: err\.message/],
  ])("%s : %s", (fichier, motif) => {
    const blocs = ecritures(lire(fichier), motif);
    expect(blocs.length).toBeGreaterThan(0);
    for (const bloc of blocs) expect(bloc).toContain("completedAt: new Date()");
  });
});
