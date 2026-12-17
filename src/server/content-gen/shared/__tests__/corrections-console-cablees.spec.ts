import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Les aides sont testées à part ; ce témoin vérifie qu'elles sont BRANCHÉES sur l'écran.
const lire = (f: string) => readFileSync(f, "utf8");
const ADMIN = "src/app/[locale]/(admin)/[adminPrefix]/content-gen";

describe("corrections de la console : câblage", () => {
  it.each([
    "src/server/actions/content-gen/rss-sources.ts",
    "src/server/actions/content-gen/rss.ts",
  ])("%s refuse une adresse de flux non publique", (f) =>
    expect(lire(f)).toMatch(/superRefine[\s\S]*?motifRefusUrlFluxRss\(/),
  );

  it("réglages : un champ vide ne vaut plus 0", () => {
    const src = lire(`${ADMIN}/settings/policies/_v2/PoliciesV2.tsx`);
    expect(src).toMatch(/lireChampNumerique\(/);
    expect(src).not.toMatch(/Number\(formData\.get\(/);
  });

  it("relecture : les boutons d'envoi se désactivent pendant l'envoi", () => {
    const src = lire(`${ADMIN}/review-queue/[id]/_v2/ReviewDetailV2.tsx`);
    expect(src).not.toMatch(/<button type="submit"/);
    expect(src.match(/<SubmitButton /g)?.length ?? 0).toBeGreaterThanOrEqual(5);
  });
});
