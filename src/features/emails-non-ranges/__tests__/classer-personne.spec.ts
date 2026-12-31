/** Une vraie personne n'est pas rangée comme automate parce que son adresse dit « noreply ». Données fictives. */
import { describe, expect, it } from "vitest";

import { classer, type MessageATrier, type Tri } from "../classer";

const msg = (p: Partial<MessageATrier> = {}): MessageATrier => ({
  fromAddress: "donotreply@exemple-fictif.fr",
  sender: "",
  toAddress: "contact@axion-ia.com",
  ccAddress: "",
  subject: "Bonjour",
  summary: "Un message fictif.",
  ...p,
});
const rangement = (t: Tri) => {
  if (!("garde" in t)) throw new Error(`écarté : ${t.exclu}`);
  return t.garde.rangement;
};

describe("adresse « noreply » : une demande de personne reste à traiter", () => {
  it.each([
    [
      "candidature avec CV",
      { summary: "Veuillez trouver ma candidature.", aPieceJointe: true as const },
    ],
    ["client avec pièce jointe", { summary: "Je souhaite un audit.", aPieceJointe: true as const }],
    ["objet de candidature", { subject: "Candidature au poste de formateur" }],
    ["candidature spontanée", { subject: "Ma candidature spontanée" }],
    ["demande de stage", { subject: "Demande de stage de six mois" }],
    ["recherche d'alternance", { subject: "Recherche d'alternance" }],
    ["demande de devis", { subject: "Demande de devis" }],
    ["devis, en réponse", { subject: "Re: Devis pour notre équipe" }],
  ])("%s", (_cas, p) => {
    expect(rangement(classer(msg(p), {}))).toBeNull();
  });

  it("aussi quand les en-têtes disent « auto-generated » ou sont illisibles", () => {
    const m = msg({ subject: "Candidature", aPieceJointe: true });
    expect(rangement(classer(m, { "auto-submitted": ["auto-generated"] }))).toBeNull();
    expect(rangement(classer(m, null))).toBeNull();
  });

  it("dans le Spam, elle est gardée", () => {
    expect(classer(msg({ subject: "Demande de stage" }), {}, "spam")).toHaveProperty("garde");
  });
});

describe("restent rangés", () => {
  const candidature = { subject: "Candidature", aPieceJointe: true as const };

  it.each([
    ["sans pièce jointe ni objet de demande", msg({ summary: "Votre candidature, un audit." })],
    ["« autre » avec pièce jointe", msg({ subject: "Votre relevé", aPieceJointe: true })],
    ["grand service connu", msg({ ...candidature, fromAddress: "noreply@linkedin.com" })],
    [
      "réponse automatique par l'objet",
      msg({ ...candidature, subject: "Réponse automatique : Candidature" }),
    ],
  ])("%s", (_cas, m) => {
    expect(rangement(classer(m, {}))).toBe("message-automatique");
  });

  it.each([
    ["liste", { "list-unsubscribe": ["<mailto:x@exemple-fictif.fr>"] }],
    ["réponse d'absence", { "auto-submitted": ["auto-replied"] }],
    ["x-autoreply", { "x-autoreply": ["yes"] }],
  ])("en-têtes : %s", (_cas, entetes) => {
    expect(rangement(classer(msg(candidature), entetes))).toBe("message-automatique");
  });

  it("code de connexion", () => {
    const m = msg({ ...candidature, summary: "Votre code de connexion : 482913" });
    expect(rangement(classer(m, {}))).toBe("code-connexion");
  });

  it("adresse ordinaire : une réponse automatique par en-têtes reste rangée", () => {
    const m = msg({ ...candidature, fromAddress: "a@exemple-fictif.fr" });
    expect(rangement(classer(m, { "auto-submitted": ["auto-generated"] }))).toBe(
      "message-automatique",
    );
  });
});
