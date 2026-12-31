/** Les refus d'avoir disent les montants en euros, pas en centimes. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/server/qualiopi/financements/facture-libre.ts", "utf8");

describe("refus d'avoir", () => {
  it("aucun message n'annonce des centimes", () => {
    expect(source).not.toMatch(/\} centimes (HT|TTC)/);
    expect(source).toContain("restant rectifiable : ${eurosFr(restantHtCents)} HT");
  });
});
