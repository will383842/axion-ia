import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AVENANT_RECOMPENSES } from "./avenant-2-textes";
import { MANDAT_AUTOFACTURATION_OBJET } from "./mandat-autofacturation-textes";
import { REGLEMENT_RECOMPENSES } from "./reglement-challenges-textes";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

const EMPREINTES_REGLEMENT: Record<string, string> = {
  R1: "1bbf2d09c56c008d3d9ee0c22a0b798eb4ec6a37d4f540d2d01d9ce1eb71965a",
  R2: "70f5d5d3b6ab4b29e383f26011305c28b4cd1fbeb2e1a2f8cd3017a94fe86231",
  R3: "cc0b557bd4fe9524d5b1f799f023d9db1b2edca9bb03ec32c0900e5d8b51fc86",
  R4: "79e1c273490cbadcdd90d4afb3dd562cc4803b846e1278727ed5bdc63d9a9149",
  R5: "a79db51880e1bbb269259703089ad3bb130b7791ed7d7c95ef88b3eb4d443455",
  R6: "d05e146773120416568ad940a338af9e9f01f3e37700dccbc1e941add0bd9969",
  R7: "a4f924af63390e0536e92cabba7978d248111e21d7663e644d5c834376d6463b",
  R8: "a60b78feff75ca743c9b0d3703092e9b7257f06754dad0999a93e6bf6ee0f319",
  R9: "d2ebba870eb7c9463d120dd3565d7b4c5b1d00b329ec72165d62fb9bdd817469",
  R10: "7bca8a439ddd03e046ce59b0aba8bbd69f87edb6455d8ce64384e5dd3dbb9c90",
};
const EMPREINTES_AVENANT = [
  "0474f606e9453a8b3320bf33cc8e87d13f1a4a9b88659dfe7344a2cf6bd6d7ba",
  "6d20dd5e4b770927cef5363fa92f03a5bc8abdd9e2202110f0bd574693563fda",
  "d219df44e1404ed0d4825d27182caff71c52519afeff1060c9205edfc3687e1d",
  "0709099b4b50bd12871ed53649754296f6a66fad3af370b4b297b778f62dceb8",
];
const EMPREINTE_MANDAT = "74f2a7fb7a11fdf0871c38d5ce9f1e20fe5be886dc5b652984c132f2976b04df";

const TOUS = [
  ...REGLEMENT_RECOMPENSES.map((a) => `${a.titre}. ${a.texte}`),
  ...AVENANT_RECOMPENSES.map((a) => `${a.titre}. ${a.texte}`),
  MANDAT_AUTOFACTURATION_OBJET,
];

describe("textes juridiques des récompenses en nature", () => {
  it("le règlement compte 10 articles R1 à R10, dans l'ordre", () => {
    expect(REGLEMENT_RECOMPENSES.map((a) => a.numero)).toEqual(
      Array.from({ length: 10 }, (_, i) => `R${i + 1}`),
    );
  });

  it("l'avenant compte 4 articles dans l'ordre", () => {
    expect(AVENANT_RECOMPENSES.map((a) => a.numero)).toEqual([1, 2, 3, 4]);
  });

  it("R7 est exactement « Boissons alcooliques » et exclut l'alcool", () => {
    const r7 = REGLEMENT_RECOMPENSES[6]!;
    expect(r7.titre).toBe("Boissons alcooliques");
    expect(r7.texte).toBe("Aucune récompense ne comprend de boisson alcoolique.");
  });

  it("R8 ne contient pas de crochets", () => {
    const r8 = REGLEMENT_RECOMPENSES[7]!;
    expect(r8.texte).not.toMatch(/[[\]]/);
    expect(r8.texte).toContain("le premier à atteindre le palier");
  });

  it("aucun point d'exclamation", () => {
    for (const t of TOUS) expect(t).not.toContain("!");
  });

  it("jamais « garanti » (le mot « garanties » du texte de R6 est autorisé)", () => {
    for (const t of TOUS) expect(t).not.toMatch(/\bgaranti\b/i);
  });

  it("jamais « Axion-IA » seul (AXION IA SAS est la dénomination autorisée)", () => {
    for (const t of TOUS) expect(t).not.toMatch(/axion-ia/i);
  });

  it("aucune boisson alcoolique offerte (hors la clause R7 qui l'exclut)", () => {
    const motif =
      /\b(alcool\w*|vins?|champagnes?|bi[èe]res?|whisky|spiritueux|cidres?|cocktails?|rhum|vodka)\b/i;
    for (const a of REGLEMENT_RECOMPENSES) {
      if (a.numero === "R7") continue;
      expect(a.texte).not.toMatch(motif);
    }
    for (const a of AVENANT_RECOMPENSES) expect(a.texte).not.toMatch(motif);
    expect(MANDAT_AUTOFACTURATION_OBJET).not.toMatch(motif);
  });

  it("empreintes figées du règlement", () => {
    for (const a of REGLEMENT_RECOMPENSES)
      expect(sha(a.texte)).toBe(EMPREINTES_REGLEMENT[a.numero]);
  });

  it("empreintes figées de l'avenant et du mandat", () => {
    expect(AVENANT_RECOMPENSES.map((a) => sha(a.texte))).toEqual(EMPREINTES_AVENANT);
    expect(sha(MANDAT_AUTOFACTURATION_OBJET)).toBe(EMPREINTE_MANDAT);
  });
});
