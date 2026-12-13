import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const ECRAN = "src/app/[locale]/(admin)/[adminPrefix]/content-gen/settings/llms-txt";

describe("écran console llms.txt : lecture seule", () => {
  const fichiers = [`${ECRAN}/page.tsx`, `${ECRAN}/_v2/LlmsTxtV2.tsx`].map(lire).join("\n");

  it("ne contient aucun champ modifiable ni bouton d'enregistrement", () => {
    expect(fichiers).not.toMatch(/<textarea|<input|<form|type="submit"|<button|"use server"/);
    expect(fichiers).not.toMatch(/Enregistrer/);
    expect(fichiers).not.toMatch(/getLlmsTxt|updateLlmsTxt/);
  });

  it("les routes publiques n'importent pas getLlmsTxt", () => {
    for (const f of [
      "src/app/llms.txt/route.ts",
      "src/app/llms-full.txt/route.ts",
      "src/app/_llms/llms-txt-court.ts",
    ]) {
      expect(lire(f), f).not.toMatch(/getLlmsTxt|updateLlmsTxt|content-gen\/policies/);
    }
  });
});
