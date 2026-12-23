/**
 * LES LIENS PERSONNELS DE L'ÉQUIPE NE PARTENT JAMAIS CHEZ SENTRY (fiche A2).
 *
 * `/equipe/questionnaire/<jeton>` et `/equipe/retrait/<jeton>` portent un jeton
 * base64url de 43 caractères, ni hexadécimal ni à point : aucun motif générique
 * ne le reconnaît. Les pages publiques `/equipe/<slug>` restent inchangées.
 */

import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  estRouteARequeteSecrete,
  piiScrubBeforeSend,
  piiScrubBeforeSendTransaction,
} from "../sentry-pii-scrub";

const JETON = randomBytes(32).toString("base64url");
const REPONSE = "Une réponse libre du titulaire";

describe("liens à jeton de l'équipe", () => {
  it("le jeton du test fait 43 caractères base64url", () => {
    expect(JETON).toHaveLength(43);
    expect(JETON).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("(a) l'URL de retrait est masquée dans tout l'événement", () => {
    const url = `https://axion-ia.com/fr/equipe/retrait/${JETON}`;
    const out = piiScrubBeforeSend({
      request: {
        url,
        method: "POST",
        headers: { referer: url },
        data: REPONSE,
      },
    } as never);
    const s = JSON.stringify(out);
    expect(s).not.toContain(JETON);
    expect(s).not.toContain(REPONSE);
    expect(s).toContain("[TOKEN]");
  });

  it("(b) le jeton d'un message d'erreur texte est masqué", () => {
    const out = piiScrubBeforeSend({
      request: { url: "https://axion-ia.com/fr/equipe/questionnaire/x" },
      exception: {
        values: [{ type: "Error", value: `Échec sur /fr/equipe/questionnaire/${JETON}` }],
      },
    } as never);
    const s = JSON.stringify(out);
    expect(s).not.toContain(JETON);
    expect(s).toContain("[TOKEN]");
  });

  it("(c) la requête POST du questionnaire est une route à requête secrète", () => {
    expect(estRouteARequeteSecrete(`POST /fr/equipe/questionnaire/${JETON}`)).toBe(true);
    expect(estRouteARequeteSecrete(`/equipe/retrait/${JETON}`)).toBe(true);
  });

  it("(d) une page publique de l'équipe est inchangée", () => {
    expect(estRouteARequeteSecrete("/fr/equipe/camille-lyon")).toBe(false);
    const url = "https://axion-ia.com/fr/equipe/camille-lyon";
    const out = piiScrubBeforeSend({ request: { url } } as never);
    expect(JSON.stringify(out)).toContain("/fr/equipe/camille-lyon");
    expect(JSON.stringify(out)).not.toContain("[TOKEN]");
  });

  it("(e) le nom de transaction ne porte plus le jeton", () => {
    const url = `https://axion-ia.com/fr/equipe/retrait/${JETON}`;
    const out = piiScrubBeforeSendTransaction({
      type: "transaction",
      transaction: `GET /fr/equipe/retrait/${JETON}`,
      request: { url },
    } as never);
    expect(JSON.stringify(out)).not.toContain(JETON);
  });
});
