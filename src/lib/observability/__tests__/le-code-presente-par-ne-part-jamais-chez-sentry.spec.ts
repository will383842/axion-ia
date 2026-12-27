// Le code « présenté par » de l'adresse de candidature ne part jamais chez Sentry.
import { describe, expect, it } from "vitest";

import { piiScrubBeforeSend, piiScrubBeforeSendTransaction } from "../sentry-pii-scrub";

const CODE = "abcdefghjk";
const PAGE = "https://axion-ia.com/fr/devenir-commercial-ia/candidature";
const URL_SEULE = `${PAGE}?presente-par=${CODE}`;
const URL_SUIVIE = `${PAGE}?utm_source=x&presente-par=${CODE}#haut`;

describe("code « présenté par »", () => {
  it("erreur : adresse, referer, requête, message et fil d'Ariane sont masqués", () => {
    const out = piiScrubBeforeSend({
      request: {
        url: URL_SEULE,
        headers: { referer: URL_SUIVIE },
        query_string: `presente-par=${CODE}`,
      },
      exception: { values: [{ type: "Error", value: `Échec sur ${URL_SUIVIE}` }] },
      breadcrumbs: [{ data: { from: URL_SEULE, "url.query": `?presente-par=${CODE}` } }],
    } as never);
    const s = JSON.stringify(out);
    expect(s).not.toContain(CODE);
    expect(s).toContain("presente-par=[TOKEN]");
    expect(s).toContain("utm_source=x");
  });

  it("transaction : adresse, mesures et contexte de trace sont masqués", () => {
    const out = piiScrubBeforeSendTransaction({
      type: "transaction",
      transaction: `GET /fr/devenir-commercial-ia/candidature?presente-par=${CODE}`,
      request: { url: URL_SEULE, query_string: `presente-par=${CODE}` },
      spans: [{ description: `GET ${URL_SEULE}`, data: { "url.full": URL_SUIVIE } }],
      contexts: { trace: { data: { "http.target": `/x?presente-par=${CODE}` } } },
    } as never);
    expect(JSON.stringify(out)).not.toContain(CODE);
  });
});
