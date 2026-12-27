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
    expect(rendre()).toContain("Aucune autofacture ne part");
  });
  it("version manquante : les commissions déjà calculées sont facturées", () => {
    const html = rendre({ signature: { nom: "x" }, aContratSigne: true });
    expect(html).toContain("sont facturées normalement");
    expect(html).not.toContain("Aucune autofacture");
  });
  it("PDF manquant seulement : rien n'attend", () => {
    const html = rendre({ signature: { version: "2.6" } });
    expect(html).toContain("suivent leur cours");
    expect(html).not.toContain("attendent");
  });
  it("essai signé sans PDF : ne dit pas qu'aucun contrat n'a été signé", () => {
    const html = rendre({ noteInterne: NOTE_ESSAI, signature: { version: "2.6" } });
    expect(html).toContain("Dossier d&#x27;essai");
    expect(html).not.toContain("aucun contrat");
  });
  it("essai signé sans version : dit la version, pas l'absence de contrat", () => {
    const html = rendre({ noteInterne: NOTE_ESSAI, signature: { nom: "x" }, aContratSigne: true });
    expect(html).toContain("la version du contrat signé n&#x27;est pas enregistrée");
    expect(html).not.toContain("aucun contrat");
  });
  it("résilié sans PDF contresigné", () => {
    expect(rendre({ statut: "resilie", signature: { version: "2.6" } })).toContain("pas rangé");
  });
  it("dossier d'essai", () => {
    const html = rendre({ noteInterne: NOTE_ESSAI });
    expect(html).toContain("aucun contrat n&#x27;a été signé");
    expect(html).not.toContain("Aucune signature");
  });
  it.each([
    ["dossier complet", { signature: { version: "2.11" }, aContratSigne: true }],
    ["dossier pas encore contresigné", { statut: "a_verifier" }],
    ["rôle sans le droit de lire le contrat", { peutLire: false }],
  ])("rien : %s", (_n, o) => {
    expect(rendre(o)).toBe("");
  });
});
