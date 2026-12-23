// AUD-L37 — une seule formule « sur devis » : celle du guide de conviction.

import { describe, it, expect } from "vitest";

import { CONSIGNE_PRIX, FORMULE_SUR_DEVIS } from "@/server/content-gen/brand/consigne-prix";
import {
  CONSIGNE_CONVICTION,
  CONSIGNE_CONVICTION_COURTE,
} from "@/server/content-gen/brand/guide-conviction";

/** Les formules citées « … » qui disent que le prix est sur devis (au moins deux mots de plus). */
const formules = (texte: string): string[] =>
  [...texte.matchAll(/« (sur devis,[^»]*?) »/g)].map((m) => m[1]!);

describe("formule « sur devis » unique (AUD-L37)", () => {
  it.each([
    ["guide complet", CONSIGNE_CONVICTION],
    ["guide court", CONSIGNE_CONVICTION_COURTE],
    ["consigne de prix", CONSIGNE_PRIX],
  ])("%s : ne cite que la formule partagée", (_nom, texte) => {
    const citees = formules(texte);
    expect(citees.length).toBeGreaterThan(0);
    for (const f of citees) expect(f).toBe(FORMULE_SUR_DEVIS);
  });
});
