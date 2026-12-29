// Recette CRM, défaut 5 : personne opposée. La console le montre ; l'apporteur est prévenu avec la catégorie du refus.
import { render } from "@react-email/components";
import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { ApporteurPresentationRefuseeEmail } from "@/lib/email/templates/apporteur-demarrage";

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
  it("un seul e-mail, à l'apporteur : la catégorie du refus, jamais le nom de la personne", () => {
    const envois = construireEnvoisReponse(DONNEES, "sans_suite", SANS);
    expect(envois.map((e) => e.destinataire)).toEqual(["camille@exemple.test"]);
    const texte = String(envois[0]!.payload["texteLibre"]);
    expect(texte).toContain("Entreprise Test");
    expect(texte).toContain("registre d'opposition au démarchage");
    expect(texte).not.toMatch(/Claire|cliente|devis|attente/i);
    expect(envois[0]!.payload["opposition"]).toBe(true);
  });
  it("l'e-mail rendu : titre accordé au texte, jamais « pas disponible »", async () => {
    const [e] = construireEnvoisReponse(DONNEES, "sans_suite", SANS);
    const html = await render(
      createElement(ApporteurPresentationRefuseeEmail, { locale: "fr", payload: e!.payload }),
    );
    expect(html).toContain("Nous ne pouvons pas y donner suite");
    expect(html).not.toMatch(/pas disponible|vous la réserver/);
  });
  it("un texte réécrit par l'équipe l'emporte", () => {
    const [e] = construireEnvoisReponse(DONNEES, "sans_suite", {
      ...SANS,
      textes: { "apporteur-presentation-refusee": "Mon texte." },
    });
    expect(e!.payload["texteLibre"]).toBe("Mon texte.");
  });
});
