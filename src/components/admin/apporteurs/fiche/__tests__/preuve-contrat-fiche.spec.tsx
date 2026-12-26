/** Fiche, onglet Contrat : ce qu'on dit quand la preuve du contrat manque. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import { BandeauPreuveContrat } from "../BandeauPreuveContrat";

const rendre = (o: Partial<Parameters<typeof BandeauPreuveContrat>[0]> = {}) =>
  renderToStaticMarkup(
    <BandeauPreuveContrat
      statut="signe"
      signature={null}
      aContratSigne={false}
      noteInterne={null}
      peutLire
      {...o}
    />,
  );

describe("bandeau de preuve du contrat", () => {
  it("vrai dossier sans preuve", () => {
    expect(rendre()).toContain("La preuve du contrat manque dans ce dossier.");
  });
  it("résilié sans PDF contresigné", () => {
    expect(rendre({ statut: "resilie", signature: { version: "2.6" } })).toContain("preuve");
  });
  it("dossier d'essai", () => {
    const html = rendre({ noteInterne: NOTE_ESSAI });
    expect(html).toContain("aucun contrat n&#x27;a été signé");
    expect(html).not.toContain("La preuve du contrat manque");
  });
  it.each([
    ["dossier complet", { signature: { version: "2.11" }, aContratSigne: true }],
    ["dossier pas encore contresigné", { statut: "a_verifier" }],
    ["rôle sans le droit de lire le contrat", { peutLire: false }],
  ])("rien : %s", (_n, o) => {
    expect(rendre(o)).toBe("");
  });
});
