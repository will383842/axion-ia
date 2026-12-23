/**
 * S5 — un accusé de demande sur les données, l'accusé et la réponse d'une réclamation
 * ne proposent jamais « Ne plus recevoir de sollicitations » : ni dans le corps, ni par
 * l'en-tête (le worker ne le pose pas en famille A).
 */

import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { renderEmailTemplate } from "../index";

const GABARITS = ["rgpd-demande-recue", "reclamation-accuse", "reclamation-reponse"] as const;

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
});

describe.each(["fr", "en"] as const)("droits et réclamations (%s)", (locale) => {
  it.each(GABARITS)("%s : famille A, aucun lien d'opposition", async (nom) => {
    const { html, text, famille } = await renderEmailTemplate(nom, locale, PAYLOAD_EXEMPLE, {
      destinataire: "personne@client-test.fr",
    });
    expect(famille).toBe("A");
    expect(html).not.toContain("/api/unsubscribe");
    expect(text).not.toContain("/api/unsubscribe");
  });
});
