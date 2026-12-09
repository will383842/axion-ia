// Faits de référence dans les e-mails clients (fiche corr-emails) : rendu seulement, aucun envoi.

import { describe, expect, it } from "vitest";

import { BRAND } from "@/lib/brand";
import { DELAI_AU_DEVIS_FR, DELAI_MISE_EN_PLACE_FR } from "@/content/faits-reference";
import { renderEmailTemplate } from "../index";

const BASE = { contactName: "Camille", submissionId: "sub-1", companyName: "Exemple SARL" };
const decoder = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");

describe("e-mails clients : faits lus à la source", () => {
  it("le pied reprend le slogan de BRAND (FR et EN)", async () => {
    const fr = await renderEmailTemplate("contact-confirmed", "fr", BASE);
    const en = await renderEmailTemplate("contact-confirmed", "en", BASE);
    expect(decoder(fr.html)).toContain(BRAND.sloganFr);
    expect(decoder(en.html)).toContain(BRAND.sloganEn);
  });

  it("implementation-confirmed : aucun délai chiffré, phrase de référence", async () => {
    for (const locale of ["fr", "en"] as const) {
      const { html } = await renderEmailTemplate("implementation-confirmed", locale, BASE);
      expect(html).not.toMatch(/\d+\s*(à|-|to)\s*\d+\s*(semaines|weeks)/i);
    }
    const fr = await renderEmailTemplate("implementation-confirmed", "fr", BASE);
    expect(decoder(fr.html)).toContain(DELAI_MISE_EN_PLACE_FR);
  });

  it("audit-confirmed : aucun délai chiffré, délai au devis", async () => {
    for (const locale of ["fr", "en"] as const) {
      const { html } = await renderEmailTemplate("audit-confirmed", locale, BASE);
      expect(html).not.toMatch(/\d+\s*(à|-|to)\s*\d+\s*(jours|days)/i);
    }
    const fr = await renderEmailTemplate("audit-confirmed", "fr", BASE);
    expect(decoder(fr.html)).toContain(DELAI_AU_DEVIS_FR);
  });
});
