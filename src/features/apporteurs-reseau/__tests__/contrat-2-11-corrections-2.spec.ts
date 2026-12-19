import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { TEXTE_AVENANT_2_11, TEXTE_AVENANT_2_11_SHA256 } from "../avenant/texte-avenant-2-11";
import { resumeCeQuiChange } from "../avenant/resume-changements";
import { CONTRAT_V2_11_MARKDOWN as C } from "../contrat-v2-11";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const R = (resumeCeQuiChange("2.11") ?? []).join("\n");

const CONTRAT: readonly string[] = [
  "; (d) l'article 12.1 bis s'applique aussi aux réservations provisoires et aux attributions nées de déclarations enregistrées avant la prise d'effet.",
  "est régi, avec l'attribution qui en naît, par les articles 3.2, 3.4, 3.7 et 4.5 bis de la présente version",
  "dans l'ordre des déclarations, sans dépasser le délai d'un mois de l'article 7.2.",
  "Pour l'application de l'article 12.4, la commission ainsi versée est comprise dans la limite prévue à cet article.",
  "de la fin de la réservation ou de l'attribution ou, si aucune n'est née, de l'enregistrement de la déclaration",
];
const AVENANT: readonly string[] = [
  "(article 3 du présent avenant et article 13.5 de la version 2.11) et sous réserve de l'article 12.1 bis de la version 2.11, qui s'applique aussi à ces déclarations.",
  "L'avenant « Demandes reçues par votre page », si vous l'avez accepté et qu'il n'a pas été remplacé, reste aussi en vigueur.",
  "(articles 3.2, 3.4, 3.7 et 4.5 bis de la\nversion 2.11)",
  "même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (article 3.2 ; moins favorable).",
  "même depuis votre page (article 4.5 ter ; moins favorable). Une commission déjà versée à ce titre est reprise, dans les vingt-quatre mois de son versement (moins favorable).",
  "sinon aucune commission n'est due sur l'affaire, et une commission déjà versée est reprise (articles 3.7 et 4.5 bis ; moins favorable)",
];
const RESUME: readonly string[] = [
  "même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (moins favorable).",
  "même depuis votre page. Une commission déjà versée à ce titre est reprise, dans les vingt-quatre mois de son versement (moins favorable).",
  "sinon aucune commission n'est due sur l'affaire, et une commission déjà versée est reprise (moins favorable). Une réservation faite ou provoquée sans l'accord de l'entreprise peut aussi entraîner une suspension",
];

describe("corrections de texte 2.11 (contrat assemblé, avenant n° 2, résumé)", () => {
  it.each(CONTRAT)("contrat 2.11 assemblé porte : %s", (p) => {
    expect(C).toContain(p);
  });
  it.each(AVENANT)("avenant n° 2 porte : %s", (p) => {
    expect(TEXTE_AVENANT_2_11).toContain(p);
  });
  it.each(RESUME)("résumé 2.11 porte : %s", (p) => {
    expect(R).toContain(p);
  });
  it("anciennes formulations disparues", () => {
    expect(C).not.toContain("régi par l'article 3.2 de la présente version");
    expect(R).not.toContain("Elle peut aussi entraîner");
    expect(TEXTE_AVENANT_2_11).not.toContain("(article 3.2 de la\nversion 2.11)");
  });
  it("empreinte de l'avenant n° 2 FIGÉE en dur", () => {
    expect(TEXTE_AVENANT_2_11_SHA256).toBe(
      "8865bc88de803a6180e704ff87027dacb478bda4bf60efe50e8cf9bbb5cbddb7",
    );
    expect(sha(TEXTE_AVENANT_2_11)).toBe(TEXTE_AVENANT_2_11_SHA256);
  });
});
