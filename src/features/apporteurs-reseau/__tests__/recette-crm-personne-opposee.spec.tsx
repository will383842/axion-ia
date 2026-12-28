// Recette CRM, défaut 5 : personne opposée. La console le montre ; l'apporteur reçoit un message neutre.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  apercuReponseAction: vi.fn(),
  repondreAction: vi.fn(),
}));

import { ReponsePresentation } from "@/components/admin/apporteurs/entreprises/ReponsePresentation";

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
  it("console : proposée seulement pour une personne opposée, sans « Bien reçu »", () => {
    const opposee = renderToStaticMarkup(
      <ReponsePresentation id="p1" nomFamilleSuggere="" opposee />,
    );
    expect(opposee).toContain("Sans suite");
    expect(opposee).not.toContain("Bien reçu");
    const autre = renderToStaticMarkup(<ReponsePresentation id="p1" nomFamilleSuggere="" />);
    expect(autre).not.toContain("Sans suite");
    expect(autre).toContain("Bien reçu");
  });
});
