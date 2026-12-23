import { describe, it, expect } from "vitest";
import { extractKeyFact, extractSources, sourcesToCitations, buildToc } from "./article-enrich";

describe("extractKeyFact", () => {
  it("extrait un pourcentage AVEC son unité (fact)", () => {
    const f = extractKeyFact({
      type: "fact",
      title: "L'Edge AI est adoptée par 19 % des implémentations industrielles en France.",
      excerpt: null,
    });
    expect(f?.value).toBe("19 %");
  });

  it("normalise '30%' collé en '30 %'", () => {
    const f = extractKeyFact({ type: "fact", title: "30% des PME", excerpt: null });
    expect(f?.value).toBe("30 %");
  });

  it("gère un multiplicateur préfixé (×4) et suffixé (3 fois)", () => {
    expect(extractKeyFact({ type: "fact", title: "Productivité ×4", excerpt: null })?.value).toBe(
      "×4",
    );
    expect(
      extractKeyFact({ type: "fact", title: "multiplié par 3 le ROI", excerpt: null })?.value,
    ).toBe("×3");
  });

  it("gère le monétaire avec échelle", () => {
    const f = extractKeyFact({
      type: "industry_use_case",
      title: "Un marché de 2,5 milliards d'euros en 2025.",
      excerpt: null,
    });
    expect(f?.value).toMatch(/2,5 milliards/);
  });

  it("détecte une source 'selon X' dans l'énoncé", () => {
    const f = extractKeyFact({
      type: "fact",
      title: "Le gain atteint 40 % selon McKinsey en 2024.",
      excerpt: null,
    });
    expect(f?.source).toContain("McKinsey");
  });

  it("privilégie l'excerpt comme phrase porteuse", () => {
    const f = extractKeyFact({
      type: "fact",
      title: "Titre sans chiffre",
      excerpt: "Réduction de 60 % du temps de traitement.",
    });
    expect(f?.value).toBe("60 %");
    expect(f?.context).toContain("60");
  });

  it("retourne null si type non éligible (anti-doorway)", () => {
    expect(extractKeyFact({ type: "guide", title: "73 % des gens", excerpt: null })).toBeNull();
  });

  it("retourne null si aucun chiffre détecté", () => {
    expect(
      extractKeyFact({ type: "fact", title: "Une affirmation sans chiffre.", excerpt: null }),
    ).toBeNull();
  });
});

describe("extractKeyFact : un grand chiffre doit avoir un sens seul", () => {
  const valeur = (excerpt: string) =>
    extractKeyFact({ type: "industry_use_case", title: "Titre sans chiffre", excerpt })?.value ??
    null;

  it("« 4 heure » (extrait coupé au milieu du mot) : aucun grand chiffre", () => {
    expect(valeur("L'après-midi, pendant 4 heure")).toBeNull();
    expect(valeur("Pendant 4 heures, vos équipes apprennent.")).toBe("4 heures");
  });

  it("accord : singulier sous 2, pluriel à partir de 2", () => {
    expect(valeur("Comptez 1 heure par semaine.")).toBe("1 heure");
    expect(valeur("Comptez 1 heures.")).toBeNull();
    expect(valeur("Comptez 1,5 heure.")).toBe("1,5 heure");
    expect(valeur("Un délai de 6 mois.")).toBe("6 mois");
  });

  it("points, pourcentage, euros, population", () => {
    expect(valeur("Une hausse de 8 pts en un an.")).toBe("8 pts");
    expect(valeur("Près de 35 % des entreprises.")).toBe("35 %");
    expect(valeur("Un budget de 1 500 € par an.")).toBe("1 500 €");
    expect(valeur("La ville compte 155 000 habitants.")).toBe("155 000 habitants");
    expect(valeur("Une équipe de 12 salariés.")).toBe("12 salariés");
    expect(valeur("Une équipe de 1 salarié.")).toBe("1 salarié");
  });

  it("nombre sans unité, année, borne, fréquence ou seuil : aucun grand chiffre", () => {
    for (const t of [
      "Titre sans chiffre",
      "Jusqu'à 1 000 documents.",
      "Selon Stanford AI Index 2024, des biais existent.",
      "Une métropole de 2,3 millions.",
      "Une formation de 1 à 3 jours.",
      "Un contrat de 6, 12 ou 24 mois.",
      "Une économie de 15-25 %.",
      "Mis à jour tous les 90 jours.",
      "Les entreprises de 10 salariés ou plus.",
      "Une PME (< 250 salariés).",
      "Une réunion 3 fois par semaine.",
    ]) {
      expect(valeur(t), t).toBeNull();
    }
  });

  it("passe au nombre suivant quand le premier est une fréquence ou un seuil", () => {
    expect(valeur("Mis à jour tous les 90 jours, en 2 semaines.")).toBe("2 semaines");
    expect(valeur("Une PME de moins de 250 salariés gagne 12 % de marge.")).toBe("12 %");
  });

  it("« depuis 30 ans » est une ancienneté, pas un grand chiffre", () => {
    expect(valeur("La ville grandit depuis 30 ans.")).toBeNull();
    expect(valeur("La ville grandit depuis près de 30 ans.")).toBeNull();
    expect(valeur("La ville compte 295 000 habitants et grandit depuis 30 ans.")).toBe(
      "295 000 habitants",
    );
  });

  it("un seuil ou une cible est écarté pour toutes les unités", () => {
    for (const t of [
      "Quatre dimensions : exactitude (>95 % visé), cohérence.",
      "Une exactitude de 95 % visée.",
      "Objectif : 95 % de réponses justes.",
      "Un objectif de 95 % de réponses justes.",
      "Plus de 60 % des entreprises.",
      "Moins de 5 000 € de budget.",
      "Conservation d'au moins 6 mois.",
      "Jusqu'à 3 fois plus rapide.",
      "Plus de 2 milliards d'euros.",
    ]) {
      expect(valeur(t), t).toBeNull();
    }
  });

  it("premier chiffre d'une phrase = fourchette : rien n'est pris à sa suite", () => {
    expect(valeur("La valeur client augmente de 15-25 % sur 24 mois.")).toBeNull();
    expect(valeur("Une formation de 1 à 3 jours, puis un point après 90 jours.")).toBeNull();
    expect(valeur("Comptez 15-25 % de gain. Le suivi dure 24 mois.")).toBeNull();
    // Un chiffre qui précède la fourchette garde son sens.
    expect(valeur("Le temps baisse de 75 % et le coût de 30-40 %.")).toBe("75 %");
    expect(valeur("Le temps baisse de 75 %. Le coût baisse de 30-40 %.")).toBe("75 %");
  });

  it("une année collée au nombre n'en fait pas partie", () => {
    expect(valeur("En 2021 135 salariés travaillaient ici.")).toBe("135 salariés");
    expect(valeur("En 2021 135 000 habitants.")).toBe("135 000 habitants");
    expect(valeur("Un budget de 1\u202f500\u00a0€.")).toBe("1 500 €");
    expect(valeur("Un budget de 1500 €.")).toBe("1500 €");
  });
});

describe("extractSources", () => {
  it("extrait les liens externes (pas Axion-IA, pas relatifs)", () => {
    const body =
      '<p>Voir <a href="https://insee.fr/etude">INSEE</a> et ' +
      '<a href="/interne">interne</a> et ' +
      '<a href="https://axion-ia.com/blog">nous</a>.</p>';
    const s = extractSources(body);
    expect(s).toHaveLength(1);
    expect(s[0]?.href).toBe("https://insee.fr/etude");
    expect(s[0]?.label).toBe("INSEE");
  });

  it("extrait une mention 'Source :' textuelle (sans href)", () => {
    const body = "<p><em>Source : Syntec Numérique — rapport 2024</em></p>";
    const s = extractSources(body);
    expect(s[0]?.label).toContain("Syntec Numérique");
    expect(s[0]?.href).toBeNull();
  });

  it("dédoublonne par href", () => {
    const body = '<a href="https://x.org">A</a><a href="https://x.org">A bis</a>';
    expect(extractSources(body)).toHaveLength(1);
  });

  it("retourne [] sans source (anti-doorway)", () => {
    expect(extractSources("<p>Texte sans lien ni source.</p>")).toEqual([]);
  });

  it("ignore une fausse mention 'Source :' en prose (faux positif)", () => {
    expect(extractSources("<p>Source : voir ci-dessous pour le détail.</p>")).toEqual([]);
  });

  it("garde une 'Source :' textuelle crédible (nom propre / année)", () => {
    expect(extractSources("<p>Source : Gartner 2024</p>")[0]?.label).toContain("Gartner");
    expect(extractSources("<p>Référence : étude INSEE</p>")[0]?.label).toContain("INSEE");
  });

  it("sourcesToCitations ne garde que les sources liées", () => {
    const c = sourcesToCitations([
      { label: "INSEE", href: "https://insee.fr" },
      { label: "Rapport interne", href: null },
    ]);
    expect(c).toEqual([{ url: "https://insee.fr", title: "INSEE" }]);
  });
});

describe("buildToc", () => {
  const guide =
    "<h2>Comprendre l'enjeu</h2><p>...</p>" +
    "<h2>Mettre en œuvre</h2><p>...</p>" +
    "<h2>Mesurer l'impact</h2><p>...</p>";

  it("injecte id + data-speakable et renvoie le sommaire (≥ 3 h2)", () => {
    const { html, toc } = buildToc(guide);
    expect(toc).toHaveLength(3);
    expect(toc[0]).toEqual({ id: "comprendre-l-enjeu", text: "Comprendre l'enjeu" });
    expect(html).toContain('<h2 id="comprendre-l-enjeu" data-speakable="true">');
    expect(html).toContain('<h2 id="mesurer-l-impact" data-speakable="true">');
  });

  it("ne touche RIEN si < 3 h2 (entrée courte → pas de TOC)", () => {
    const short = "<h2>Un seul titre</h2><p>corps</p>";
    const { html, toc } = buildToc(short);
    expect(toc).toEqual([]);
    expect(html).toBe(short);
  });

  it("dédoublonne les ancres de titres identiques", () => {
    const dup = "<h2>Étapes</h2><h2>Étapes</h2><h2>Étapes</h2>";
    const { toc } = buildToc(dup);
    expect(new Set(toc.map((t) => t.id)).size).toBe(3);
    expect(toc.map((t) => t.id)).toEqual(["etapes", "etapes-2", "etapes-3"]);
  });
});
