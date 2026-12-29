// Recette CRM, défaut 5 : personne opposée. La console le montre ; l'apporteur reçoit un message neutre.
import { describe, expect, it } from "vitest";

import { construireEnvoisReponse } from "../reponse-presentation";

const DONNEES = {
  presentation: {
    id: "p1",
    denomination: "Entreprise Test",
    recueAt: new Date("2026-12-28T09:00:00Z"),
    personneNom: "Claire Témoin",
    personneEmail: "claire@exemple.test",
  },
  apporteur: { id: "a1", prenom: "Camille", nom: "Durand", email: "camille@exemple.test" },
};
const SANS = { civilite: "" as const, nomFamille: "" };

describe("« Sans suite »", () => {
  it("un seul e-mail, à l'apporteur : ni opposition, ni personne, ni raison inventée", () => {
    const envois = construireEnvoisReponse(DONNEES, "sans_suite", SANS);
    expect(envois.map((e) => e.destinataire)).toEqual(["camille@exemple.test"]);
    const texte = String(envois[0]!.payload["texteLibre"]);
    expect(texte).toContain("Entreprise Test");
    expect(texte).not.toMatch(/oppos|Claire|cliente|devis|attente/i);
  });
  it("un texte réécrit par l'équipe l'emporte", () => {
    const [e] = construireEnvoisReponse(DONNEES, "sans_suite", {
      ...SANS,
      textes: { "apporteur-presentation-refusee": "Mon texte." },
    });
    expect(e!.payload["texteLibre"]).toBe("Mon texte.");
  });
});
