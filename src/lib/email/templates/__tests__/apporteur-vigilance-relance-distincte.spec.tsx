/**
 * La relance de vigilance se distingue de la demande (défaut n° 10 de la campagne du 2026-12-04) :
 * objet « Petit rappel : … », phrase d'ouverture de rappel, MÊMES montants, documents et conditions.
 */
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["DATABASE_URL"] ??= "postgresql://stub:stub@stub.invalid:5432/stub";
  process.env["REDIS_URL"] ??= "redis://stub.invalid:6379";
});

import { renderEmailTemplate } from "@/lib/email/templates";

const BASE = {
  contactName: "Camille Essai",
  dossierUrl: "https://axion-ia.com/apporteur/dossier/x/y",
  variante: "premiere",
};

describe("apporteur-vigilance — relance", () => {
  it("la demande garde son objet", async () => {
    const r = await renderEmailTemplate("apporteur-vigilance", "fr", BASE);
    expect(r.subject).toBe("Deux documents pour vos commissions");
    expect(r.text).not.toContain("Petit rappel");
  });

  it("la relance a un autre objet et un autre texte d'ouverture", async () => {
    const demande = await renderEmailTemplate("apporteur-vigilance", "fr", BASE);
    for (const n of [1, 2, 3]) {
      const r = await renderEmailTemplate("apporteur-vigilance", "fr", { ...BASE, relance: n });
      expect(r.subject).toBe("Petit rappel : deux documents pour vos commissions");
      expect(r.text).toContain("Petit rappel");
      expect(r.text).not.toBe(demande.text);
    }
  });

  it("la relance garde montant, base légale, pièces et assurance de la demande", async () => {
    const d = await renderEmailTemplate("apporteur-vigilance", "fr", BASE);
    const r = await renderEmailTemplate("apporteur-vigilance", "fr", { ...BASE, relance: 1 });
    for (const m of [
      "5 000 €",
      "L.8222-1",
      "D.8222-5",
      "moins de 6 mois",
      "moins de 3 mois",
      "avis SIRENE suffit pour une entreprise individuelle",
      "Vos commissions restent acquises",
    ]) {
      expect(d.text).toContain(m);
      expect(r.text).toContain(m);
    }
  });
});
