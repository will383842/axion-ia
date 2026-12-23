import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SOURCE_TYPES } from "@/server/image-bank/constants";

const lire = (p: string) => readFileSync(p, "utf8");
const reception = lire("src/server/epingles/reception.ts");
const code = (s: string) =>
  s
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");

describe("aucune mention IA sur les images d'épingle (plan § 2.7)", () => {
  it("sourceType 'epingle' existe et n'est jamais 'ai_generated'", () => {
    expect(SOURCE_TYPES).toContain("epingle");
    expect(code(reception)).toContain('sourceType: "epingle"');
    expect(code(reception)).not.toMatch(/ai_generated/);
  });
  it("isAiGenerated est écrit faux, jamais vrai", () => {
    expect(code(reception)).toContain("isAiGenerated: false");
    expect(code(reception)).not.toMatch(/isAiGenerated:\s*true/);
  });
  it("aucun modèle d'IA ni DigitalSourceType écrit", () => {
    const c = code(reception) + code(lire("src/server/epingles/xmp.ts"));
    expect(c).not.toMatch(/aiModel|DigitalSourceType|isBasedOn/i);
  });
  it("reception.ts n'importe ni la file ni image-bank.service (pas d'enrichissement IA)", () => {
    const imports = reception
      .split("\n")
      .filter((l) => /^\s*import\b|from "/.test(l))
      .join("\n");
    expect(imports).not.toMatch(/@\/server\/queue/);
    expect(imports).not.toMatch(/image-bank\.service/);
    expect(imports).not.toMatch(/bullmq/i);
    expect(code(reception)).not.toMatch(/imageBankService/);
  });
  it("aucun fichier de S-2 ne touche la file BullMQ", () => {
    for (const f of [
      "src/server/epingles/apres-reception.ts",
      "src/server/epingles/telechargement.ts",
      "src/app/api/interne/epingles/route.ts",
      "src/app/api/interne/epingles/etat/route.ts",
    ]) {
      expect(code(lire(f)), f).not.toMatch(/@\/server\/queue|bullmq/i);
    }
  });
});
