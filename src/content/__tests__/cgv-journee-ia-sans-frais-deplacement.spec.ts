/**
 * Journée IA : le prix comprend le déplacement, aucun frais de déplacement en supplément.
 *
 * Règle portée par la version du 5 décembre 2026 des CGV ; la version du 30 novembre 2026 reste
 * archivée à l'identique (`cgv-archives/`) pour les devis déjà signés.
 */
import { describe, it, expect } from "vitest";
import { getLegal } from "@/content/legal";

describe("CGV : article 47 (Journée en entreprise) sans frais de déplacement", () => {
  it("l'article 47 ne parle plus de frais de déplacement, hors la phrase de l'article 47.5", () => {
    const art47 = getLegal("conditions-generales").fr.sections.find((s) =>
      /^Article 47\. /.test(s.title),
    );
    const hors475 = (art47?.body ?? "").replace(
      "aucun frais de déplacement n'est facturé en supplément, y compris en cas d'annulation (article 46.2) ou d'accueil impossible (article 47.6)",
      "",
    );
    expect(hors475).not.toMatch(/frais de d[ée]placement/i);
  });

  it("l'article 47.5 pose la règle : déplacement compris, aucun supplément", () => {
    const art47 = getLegal("conditions-generales").fr.sections.find((s) =>
      /^Article 47\. /.test(s.title),
    );
    expect(art47?.body ?? "").toContain(
      "47.5 Déplacement et lieu. Le prix de la Journée IA comprend le déplacement ; aucun frais de déplacement n'est facturé en supplément, y compris en cas d'annulation (article 46.2) ou d'accueil impossible (article 47.6).",
    );
  });

  it("l'article 7.3 garde la règle générale et exclut la Journée IA", () => {
    const art7 = getLegal("conditions-generales").fr.sections.find((s) =>
      /^Article 7\. /.test(s.title),
    );
    expect(art7?.body ?? "").toMatch(
      /7\.3 Les frais de déplacement figurent au devis, sauf pour la Journée IA et pour toute intervention hors de France métropolitaine, dont le prix comprend le déplacement \(article 47\.5\)/,
    );
  });
});
