import { describe, expect, it } from "vitest";

import {
  CASES_AVENANT,
  CLES_CASES_AVENANT,
  casesCompletesAvenant,
  casesConnuesAvenant,
  cleAvenantApporteur,
} from "../acceptation-regles";

describe("les 2 cases de l'article 7", () => {
  it("deux cases, deux clés distinctes", () => {
    expect(CASES_AVENANT).toHaveLength(2);
    expect(new Set(CASES_AVENANT.map((c) => c.cle)).size).toBe(2);
    expect(CLES_CASES_AVENANT).toHaveLength(2);
  });

  it("reprend mot pour mot les deux phrases de l'article 7 de l'avenant", () => {
    expect(CASES_AVENANT.map((c) => c.cle)).toEqual([
      "avenant_lu_moins_favorable",
      "avenant_accepte_2_8",
    ]);
    expect(CASES_AVENANT[0]!.texte).toBe(
      "J'ai lu le résumé des changements, y compris ce qui m'est moins favorable",
    );
    expect(CASES_AVENANT[1]!.texte).toBe(
      "J'accepte l'avenant n° 1 et la version 2.8 du contrat, annexes comprises",
    );
  });

  it("ne garde que les clés connues, dans l'ordre, sans doublon", () => {
    const cle2 = CASES_AVENANT[1]!.cle;
    expect(casesConnuesAvenant(["inconnue", cle2, cle2, CASES_AVENANT[0]!.cle])).toEqual([
      CASES_AVENANT[0]!.cle,
      cle2,
    ]);
  });

  it("les deux cases sont obligatoires", () => {
    expect(casesCompletesAvenant([])).toBe(false);
    expect(casesCompletesAvenant([CASES_AVENANT[0]!.cle])).toBe(false);
    expect(casesCompletesAvenant([...CLES_CASES_AVENANT])).toBe(true);
  });

  it("la clé R2 de l'avenant porte l'apporteur, l'empreinte et l'horodatage", () => {
    const cle = cleAvenantApporteur(
      "00000000-0000-4000-8000-000000000001",
      "a".repeat(64),
      new Date("2026-11-28T12:00:00.000Z"),
    );
    expect(cle).toBe(
      `apporteurs/00000000-0000-4000-8000-000000000001/avenant-2.8-${new Date(
        "2026-11-28T12:00:00.000Z",
      ).getTime()}-aaaaaaaa.pdf`,
    );
  });
});
