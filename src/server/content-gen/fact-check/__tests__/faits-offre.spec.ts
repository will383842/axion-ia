/** Faits de référence de l'offre : dérivés de la source unique, jamais écrits en dur. */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
  SEUIL_REMBOURSEMENT_EUR,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { MAX_CARACTERES_FICHE } from "../fidelite-llm";
import { faitsReferenceOffre, ID_FAITS_OFFRE } from "../faits-offre";

afterEach(() => {
  vi.doUnmock("@/content/pricing");
  vi.resetModules();
});

describe("faitsReferenceOffre", () => {
  it("porte prix, garantie, condition, format, zone et déplacement, tirés des constantes", () => {
    const f = faitsReferenceOffre();
    expect(f.id).toBe(ID_FAITS_OFFRE);
    expect(f.texte).toContain(formatTierPrice(JOURNEE_IA_TIER, "fr"));
    expect(f.texte.replace(/[\s\u202f\u00a0]/g, "")).toContain(String(SEUIL_REMBOURSEMENT_EUR));
    expect(f.texte).not.toMatch(/\d fois le prix/);
    expect(f.texte).toContain(GARANTIE_PHRASE);
    expect(f.texte).toContain(CONDITION_GARANTIE);
    expect(f.texte).toMatch(/présentiel/);
    expect(f.texte).toMatch(/partout en France/);
    expect(f.texte).toMatch(/Déplacement : sujet interdit/);
    expect(f.texte).toContain("dans vos locaux, partout en France");
    expect(f.texte).toMatch(/acompte/);
    expect(f.texte).not.toContain("{{");
    expect(f.texte.length).toBeLessThanOrEqual(MAX_CARACTERES_FICHE);
  });

  it("le sujet des frais de déplacement est interdit : aucune règle de frais dans les faits", () => {
    const t = faitsReferenceOffre().texte;
    expect(t).not.toMatch(/Auvergne/i);
    // Seule mention du devis admise : celle de l'acompte.
    expect(t.replace("(sujet du devis)", "")).not.toMatch(/devis/i);
    expect(t).not.toContain("47.5");
    expect(t).toMatch(/Toute mention est une contradiction/);
  });

  it("Grenoble (le siège) peut être citée, jamais comme seule zone d'action", () => {
    const t = faitsReferenceOffre().texte;
    expect(t).not.toMatch(/« Grenoble » ne s'écrit jamais/);
    expect(t).toMatch(/Grenoble \(le siège\) peut être citée/);
    expect(t).not.toMatch(/n'en est pas une/);
  });

  it("acompte : en parler est une simple remarque, taux et montant interdits", () => {
    const t = faitsReferenceOffre().texte;
    expect(t).toMatch(/Aucun montant ni taux d'acompte/);
    expect(t).toContain("s'il le fait, c'est une simple remarque, PAS une contradiction");
    expect(t).not.toMatch(/caractère systématique/);
    expect(t.replace("(sujet du devis)", "")).not.toMatch(/devis/i);
  });

  it("lève si le prix est illisible", async () => {
    vi.resetModules();
    vi.doMock("@/content/pricing", async (orig) => {
      const m = await orig<typeof import("@/content/pricing")>();
      return { ...m, JOURNEE_IA_TIER: { ...m.JOURNEE_IA_TIER, priceFlat: null } };
    });
    // Illisible : soit l'import de la fiche lève déjà (seuil incalculable), soit l'appel.
    await expect(
      import("../faits-offre").then((mod) => mod.faitsReferenceOffre()),
    ).rejects.toThrow();
  });
});
