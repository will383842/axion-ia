// S4 — l'e-mail de l'assistant et celui du rappel téléphonique ne promettent plus de délai.
import { describe, expect, it } from "vitest";
import { renderEmailTemplate } from "../index";
import { preEnTete } from "./regles-chassis";

const DELAI = /jours? ouvr|sous (deux|2|48)|working days?|within/i;

const CAS = [
  ["chatbot-demande-transmise", { contexte: "rappel" }],
  ["chatbot-demande-transmise", { contexte: "question" }],
  ["rappel-confirme", { prenom: "Camille", telephone: "01 99 00 00 00" }],
] as const;

describe("aucun délai promis", () => {
  describe.each(CAS)("%s %j", (nom, charge) => {
    it.each(["fr", "en"] as const)("%s : ni le corps ni l'aperçu", async (locale) => {
      const r = await renderEmailTemplate(nom, locale, { ...charge });
      expect(r.text.replace(/\s+/g, " ")).not.toMatch(DELAI);
      expect(preEnTete(r.html)).not.toBeNull();
      expect(preEnTete(r.html)).not.toMatch(DELAI);
    });
  });

  it.each([
    ["rappel", "Bonjour, vous avez demandé à être recontacté"],
    ["question", "Bonjour, votre question a été transmise"],
  ])("assistant (%s) : la salutation ouvre la phrase", async (contexte, debut) => {
    const r = await renderEmailTemplate("chatbot-demande-transmise", "fr", { contexte });
    expect(r.text.replace(/\s+/g, " ")).toContain(debut);
  });
});
