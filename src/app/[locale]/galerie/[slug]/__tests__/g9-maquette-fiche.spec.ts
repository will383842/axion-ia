/**
 * G9 — la fiche suit la maquette validée (docs/image-bank/maquette-fiche.html).
 * Garde statique : mobile d'abord, couleurs du thème, FAQ native, pas de JS client,
 * CTA vers /contact et /journee-ia (jamais /appel), un seul FAQPage.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = readFileSync(
  path.join(process.cwd(), "src/app/[locale]/galerie/[slug]/page.tsx"),
  "utf8",
);

describe("fiche galerie — maquette validée", () => {
  it("aucune couleur en dur : variables du thème uniquement", () => {
    expect(SRC).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(SRC).not.toMatch(/(?:bg|text|border)-(?:gray|black|white|slate|zinc)\b/);
    expect(SRC).not.toMatch(/\[#/);
  });

  it("texte ≥ 16 px : aucune classe de taille sous `text-base`", () => {
    // Seule exception, demandée par le fondateur le 03/12 : la mention
    // « Mise en situation » en tête de légende, en tout petit.
    const MENTION = "text-fg-soft font-sans text-xs not-italic";
    expect(SRC.split(MENTION)).toHaveLength(2);
    expect(SRC.replace(MENTION, "")).not.toMatch(/\btext-(?:xs|sm)\b/);
    expect(SRC).not.toMatch(/text-\[\d+px\]/);
  });

  it("zones tactiles ≥ 44 px sur les liens et boutons", () => {
    expect(SRC).toContain("min-h-11");
  });

  it("aucun JavaScript client ajouté", () => {
    expect(SRC).not.toMatch(/["']use client["']/);
    expect(SRC).not.toMatch(/\buse(?:State|Effect|Ref)\b/);
    expect(SRC).not.toMatch(/\bon(?:Click|Change|Toggle)=/);
  });

  it("FAQ en <details> natifs, tirée de la liste qui nourrit le FAQPage", () => {
    expect(SRC).toContain("<details");
    expect(SRC).toContain("faqItems.map");
    expect(SRC.match(/buildImageFaqJsonLd\(/g)).toHaveLength(1);
    expect(SRC).not.toContain('<dl className="space-y-4">');
  });

  it("CTA vers /contact et /journee-ia ; jamais /appel dans la page", () => {
    expect(SRC).toContain("/${locale}/contact");
    expect(SRC).toContain("/${locale}/journee-ia");
    expect(SRC.replace(/\{\/\*[\s\S]*?\*\/\}/g, "")).not.toMatch(/\/appel/);
  });

  it("JSON-LD inchangé : même graphe + FAQPage, échappement conservé", () => {
    expect(SRC).toContain('"@graph": [...graph["@graph"], faqJsonLd]');
    expect(SRC).toContain('JSON.stringify(pageGraph).replace(/</g, "\\\\u003c")');
  });

  it("garde les deux téléchargements en nofollow et l'image LCP en haute priorité", () => {
    expect(SRC.match(/\bdownload\b\s*\n?\s*rel="nofollow"/g)).toHaveLength(2);
    expect(SRC).toContain('fetchPriority="high"');
  });
});
