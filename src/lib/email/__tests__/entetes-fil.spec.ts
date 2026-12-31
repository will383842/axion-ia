import { describe, expect, it } from "vitest";
import {
  composerEnTetesFil,
  identifiantEntete,
  messageIdReponse,
  NOM_EXPEDITEUR_REPONSE,
} from "../entetes-fil";

describe("en-têtes de fil (lot L4f)", () => {
  it("Message-ID calculé à partir de l'identifiant de la réponse", () => {
    expect(messageIdReponse("abc")).toBe("<reponse-abc@axion-ia.com>");
  });

  it("garde les chevrons existants, en ajoute sinon, refuse le vide", () => {
    expect(identifiantEntete("<a@b>")).toBe("<a@b>");
    expect(identifiantEntete("a@b")).toBe("<a@b>");
    expect(identifiantEntete(" ")).toBeNull();
    expect(identifiantEntete(null)).toBeNull();
  });

  it("retire les sauts de ligne (pas d'injection d'en-tête)", () => {
    expect(identifiantEntete("a\r\nb")).not.toMatch(/[\r\n]/);
  });

  it("sans message reçu : pas d'In-Reply-To, References porte notre identifiant", () => {
    const e = composerEnTetesFil("r1", null);
    expect(e).toEqual({
      messageId: "<reponse-r1@axion-ia.com>",
      references: "<reponse-r1@axion-ia.com>",
      fromName: NOM_EXPEDITEUR_REPONSE,
    });
  });

  it("avec un message reçu : notre identifiant en tête de References, puis le parent", () => {
    const e = composerEnTetesFil("r1", "<x@y>");
    expect(e.inReplyTo).toBe("<x@y>");
    expect(e.references).toBe("<reponse-r1@axion-ia.com> <x@y>");
  });
});
