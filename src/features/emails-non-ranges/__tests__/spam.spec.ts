// Ce que « Spam à vérifier » garde, mesuré sur les exemples fictifs de `spam-corpus.ts`.
import { describe, expect, it } from "vitest";

import { normaliserEntetes } from "@/lib/commercial-application/reponse-entrante";
import { aRetenirDuSpam, classer, type MessageATrier } from "../classer";
import {
  DEMARCHAGES,
  PERSONNES,
  PERSONNES_SANS_MOT_RECONNU,
  PUBLICITES,
  type ExempleSpam,
} from "./spam-corpus";

/** Le même enchaînement que le relevé : la règle du Spam, puis le tri avec les en-têtes. */
function garde(x: ExempleSpam): boolean {
  const m: MessageATrier = {
    fromAddress: "alice@exemple-fictif.fr",
    toAddress: "contact@axion-ia.com",
    subject: x.subject,
    summary: x.summary ?? "",
  };
  return aRetenirDuSpam(m) && "garde" in classer(m, normaliserEntetes(x.entetes ?? {}), "spam");
}
const gardes = (liste: readonly ExempleSpam[]): string[] =>
  liste.filter(garde).map((x) => x.subject);

describe("Spam : clients, prospects, partenaires et presse", () => {
  it.each(PERSONNES)("visible : $subject", (x) => expect(garde(x)).toBe(true));

  it.each(PUBLICITES)("publicité ou lettre, seulement comptée : $subject", (x) =>
    expect(garde(x)).toBe(false),
  );

  it.each(PERSONNES_SANS_MOT_RECONNU)("sans mot reconnu, visible aussi : $subject", (x) =>
    expect(garde(x)).toBe(true),
  );

  it("mesure : les démarchages sans marque de publicité sont inscrits eux aussi", () => {
    expect(gardes(DEMARCHAGES)).toEqual(DEMARCHAGES.map((x) => x.subject));
  });

  it("une réponse, une candidature, une demande réservée : la règle des publicités ne s'applique pas", () => {
    expect(garde({ subject: "Re: -50 % sur votre devis" })).toBe(true);
    expect(garde({ subject: "Ma candidature", summary: "Se désabonner" })).toBe(true);
  });
});
