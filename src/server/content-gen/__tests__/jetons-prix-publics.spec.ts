/**
 * Aucun code `{{price:…}}` ne doit atteindre un lecteur. Le 28/12/2026, huit pages publiées en
 * montraient : lien posé dans le jeton, identifiant disparu, champ jamais résolu.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn() },
    articleTranslation: { findFirst: vi.fn() },
    contentCitation: { findMany: vi.fn(async () => []) },
  },
}));

import { prisma } from "@/lib/prisma";
import { resoudreJetonsPublics, resolvePriceTokens } from "@/content/pricing-tokens";
import { loadGuideForView } from "@/server/content-gen/guides/loader";
import { parseFaqItems } from "@/server/content-gen/shared/faq-items";

describe("resoudreJetonsPublics", () => {
  it.each([
    [
      '<td>{{price:<a href="/fr/formations">intervention</a>-dirigeants|flat}}</td>',
      "<td>{{price:intervention-dirigeants|flat}}</td>",
    ],
    ["<td>{{price: intervention -4h|flat}}</td>", "<td>{{price:intervention-4h|flat}}</td>"],
  ])("un jeton abîmé se lit comme le jeton intact : %s", (abime, intact) => {
    expect(resoudreJetonsPublics(abime)).toBe(resolvePriceTokens(intact));
    expect(resoudreJetonsPublics(abime)).not.toMatch(/\{\{|formations/);
  });

  it("un identifiant inconnu devient « sur devis », sans préposition orpheline", () => {
    expect(
      resoudreJetonsPublics(
        "<p>Le tarif dépend du coaching, avec un coût de base à partir de {{price:un-a-un|flat}}.</p>",
      ),
    ).toBe("<p>Le tarif dépend du coaching, avec un coût de base sur devis.</p>");
  });

  it("« compris entre » suivi d'une seule fourchette reste une phrase correcte", () => {
    expect(
      resoudreJetonsPublics("avec un tarif compris entre {{price:audit-cible|range}}, et"),
    ).toBe("avec un tarif sur devis, et");
  });

  it("un mode inconnu et un jeton vide ne laissent rien de brut", () => {
    expect(resoudreJetonsPublics("Prix : {{price:audit-flash|toto}}")).not.toContain("{{");
    expect(resoudreJetonsPublics("Prix : {{price:}}")).not.toContain("{{");
  });

  it("la phrase « tarifs publics » tombe seule, sans casser la liste ni le lien voisins", () => {
    const html =
      "<ul><li>Audit : {{price:audit-flash|flat}}</li><li>Équipe</li></ul>" +
      '<p>Pour voir notre grille tarifaire, écrivez à <a href="mailto:contact@axion-ia.com">contact@axion-ia.com</a>.</p>' +
      "<h3>Combien de temps ?</h3><p>Deux jours. Nos tarifs sont publics. On commence vite.</p>";
    expect(resoudreJetonsPublics(html)).toBe(
      "<ul><li>Audit sur devis</li><li>Équipe</li></ul>" +
        "<h3>Combien de temps ?</h3><p>Deux jours. On commence vite.</p>",
    );
  });

  it("la proposition « grille tarifaire » emporte son lien, sans laisser « page Tarifs » seul", () => {
    expect(
      resoudreJetonsPublics(
        '<p>Il est établi {{price:audit-flash|flat}} — Axion-IA propose une grille tarifaire transparente consultable sur la <a href="/tarifs">page Tarifs</a>.</p>',
      ),
    ).toBe("<p>Il est établi sur devis.</p>");
  });

  it("un texte sans jeton est rendu à l'identique", () => {
    const t = "<p>Entre 10 et 20 personnes, à partir de lundi.</p>";
    expect(resoudreJetonsPublics(t)).toBe(t);
  });
});

describe("champs affichés", () => {
  it("guide : corps, chapô, point clé et questions sans code brut", async () => {
    vi.mocked(prisma.articleTranslation.findFirst).mockResolvedValue({
      slug: "guide-audit",
      title: "Guide",
      metaDescription: "Audit à {{price:audit-flash|flat}}.",
      body: "<p>Ce service est proposé à {{price:audit-flash|flat}} et rapide.</p>",
      bodyText: null,
      updatedAt: new Date("2026-06-26"),
      article: {
        id: "a1",
        status: "published",
        templateVariant: "guide-pilier",
        publishedAt: new Date("2026-06-26"),
        createdAt: new Date("2026-06-26"),
        keyTakeaway: "Un audit débute à {{price:audit-flash|flat}} et fait gagner du temps.",
        faqJson: [{ question: "Quel coût ?", answer: "À partir de {{price:un-a-un|flat}}." }],
      },
    } as never);
    const guide = await loadGuideForView("guide-audit", "fr");
    expect(guide).not.toBeNull();
    expect(JSON.stringify(guide)).not.toContain("{{");
    expect(guide!.body).toBe("<p>Ce service est sur devis et rapide.</p>");
    expect(guide!.keyTakeaway).toBe("Un audit est sur devis et fait gagner du temps.");
  });

  it("le contrôle avant publication garde le jeton inconnu, pour le refuser", () => {
    const brut = [
      {
        question: "Quel est le coût du coaching ?",
        answer: `Le coût démarre à {{price:un-a-un|flat}} ${"selon le besoin ".repeat(8)}.`,
      },
    ];
    expect(parseFaqItems(brut, { strict: true })).toHaveLength(0);
    expect(parseFaqItems(brut)[0]!.answer).not.toContain("{{");
  });
});
