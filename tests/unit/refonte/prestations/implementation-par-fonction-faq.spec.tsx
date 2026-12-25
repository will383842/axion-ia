/**
 * `/fr/implementation/par-fonction` : cinq questions visibles, et UN seul FAQPage qui les reprend mot pour mot.
 * Verrouille aussi le texte : longueur des réponses, mots interdits, aucun prix, aucune durée.
 */
import { describe, expect, it } from "vitest";

import { FAQ_FONCTION } from "@/app/[locale]/implementation/_v2027/contenu-briques-2027";
import { CorpsParFonction2027 } from "@/app/[locale]/implementation/par-fonction/_v2027/Corps";

import { rendu } from "../outils/eteint-allume";
import { trouverInterdits } from "../outils/garde-valeurs";

interface Noeud {
  "@type"?: string;
  "@graph"?: Noeud[];
  mainEntity?: Array<{ name: string; acceptedAnswer: { text: string } }>;
}

const html = rendu(<CorpsParFonction2027 />);
const doc = new DOMParser().parseFromString(html, "text/html");
const textes = (selecteur: string) =>
  [...doc.querySelectorAll(selecteur)].map((e) => e.textContent ?? "");
const faqPages = [...doc.querySelectorAll('script[type="application/ld+json"]')]
  .map((s) => JSON.parse(s.textContent ?? "{}") as Noeud)
  .flatMap((b) => b["@graph"] ?? [b])
  .filter((n) => n["@type"] === "FAQPage");

describe("FAQ de la page « par fonction »", () => {
  it("les 5 questions et leurs réponses sont dans la page, avant l'appel final", () => {
    expect(FAQ_FONCTION).toHaveLength(5);
    expect(textes("#faq-par-fonction [data-faq-q]")).toEqual(FAQ_FONCTION.map((x) => x.q));
    expect(textes("#faq-par-fonction [data-faq-a]")).toEqual(FAQ_FONCTION.map((x) => x.r));
    expect(html.indexOf('id="fonctions"')).toBeLessThan(html.indexOf('id="questions"'));
    expect(html.indexOf('id="questions"')).toBeLessThan(html.indexOf('id="appel-final"'));
  });

  it("un seul FAQPage, 5 entrées identiques au texte visible", () => {
    expect(faqPages).toHaveLength(1);
    const entrees = faqPages[0]?.mainEntity ?? [];
    expect(entrees).toHaveLength(5);
    expect(entrees.map((e) => e.name)).toEqual(textes("#faq-par-fonction [data-faq-q]"));
    expect(entrees.map((e) => e.acceptedAnswer.text)).toEqual(
      textes("#faq-par-fonction [data-faq-a]"),
    );
  });

  it("réponses de 40 à 70 mots, sans mot interdit, sans prix ni durée", () => {
    for (const { q, r } of FAQ_FONCTION) {
      const mots = r.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
      expect(mots, q).toBeGreaterThanOrEqual(40);
      expect(mots, q).toBeLessThanOrEqual(70);
      const t = `${q}\n${r}`;
      expect(trouverInterdits(t), q).toEqual([]);
      expect(t).not.toMatch(/Axion-IA(?!\.com)|\bETI\b|qualiopi|certifi|interlocuteur|start-up|—/i);
      expect(t).not.toMatch(/\d|€|abonnement|forfait|tarif|prix/i);
    }
  });
});
