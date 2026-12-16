// Verrou : `funnel-event-noms.ts` est lu par du code CLIENT (funnel-beacon ← tracking).
// S'il importait zod ou l'env, ils entreraient dans le First Load JS de toutes les pages.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FUNNEL_EVENT_NAMES, FUNNEL_KEYS } from "@/lib/schemas/funnel-event-noms";
import * as schema from "@/lib/schemas/funnel-event-schema";

describe("funnel-event-noms", () => {
  const source = readFileSync(join(process.cwd(), "src/lib/schemas/funnel-event-noms.ts"), "utf8");
  const importsReels = source
    .split("\n")
    .filter((l) => /^\s*(import|export)\b.*\bfrom\b|^\s*import\s+["']/.test(l));

  it("n'importe ni zod ni l'env", () => {
    for (const l of importsReels) {
      expect(l).not.toMatch(/["']zod["']|@\/env|\/env["']/);
    }
  });

  it("n'importe rien d'autre que des types", () => {
    for (const l of importsReels) expect(l).toMatch(/import\s+type\b/);
  });

  it("le schéma serveur ré-exporte les mêmes listes", () => {
    expect(schema.FUNNEL_KEYS).toBe(FUNNEL_KEYS);
    expect(schema.FUNNEL_EVENT_NAMES).toBe(FUNNEL_EVENT_NAMES);
  });
});
