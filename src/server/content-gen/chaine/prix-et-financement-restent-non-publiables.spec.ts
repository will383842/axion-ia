/** Prix faux, financement et source mal citée : brouillon déposé, jamais publiable seul. */
import { describe, expect, it } from "vitest";

import { publicationAutorisee, type ResultatAppelPorte } from "./contrat-porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";

describe("un critère grave en échec n'autorise jamais la publication", () => {
  it.each(["B01", "B02", "B03", "B06", "B14", "B15"] as const)("%s", (id) => {
    const porte: ResultatAppelPorte = {
      etat: "ok",
      sortie: {
        versionPorte: "v1",
        verdict: "publiable",
        note: 99,
        criteres: CRITERES_BLOQUANTS.map((b) => ({
          id: b,
          etat: b === id ? ("echec" as const) : ("ok" as const),
          preuve: "",
          raison: "",
        })),
      },
    };
    expect(publicationAutorisee(porte)).toBe(false);
  });
});
