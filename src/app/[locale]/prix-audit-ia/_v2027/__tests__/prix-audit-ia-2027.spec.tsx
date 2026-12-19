/**
 * « Combien coûte un audit IA ? » v2027 : prix lu de pricing.ts, aucun autre montant, limite de 15 rattachée à la
 * formation, FAQ visible = FAQPage, interrupteur dans page.tsx, aucun JavaScript client.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import * as contenu from "../contenu-2027";
import { jsonLdPrixAuditIa2027 } from "../jsonld-2027";
import { CorpsPrixAuditIa2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const rendu = () => renderToStaticMarkup(<CorpsPrixAuditIa2027 />);
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));

describe("source du texte", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(20);
    for (const c of chaines) expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun prix tapé, aucun « use client », ancien contenu non lu", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/1[\s\u00a0\u202f]?[46]90/);
      expect(lire(f), f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/from\s+["']\.\.\/contenu["']|from\s+["']\.\.\/jsonld["']/);
    }
  });
});

describe("rendu", () => {
  it("un seul H1 avec le mot-clé, marqueur, pas de main imbriqué", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])).toContain("Combien coûte un audit IA");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="prix-audit-ia"');
    expect(html).not.toContain("<" + "main");
  });

  it("le seul montant est le prix de la Journée IA, lu de pricing.ts ; aucun prix hors métropole", () => {
    const t = texteDe(rendu());
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    expect(t).toContain(prix);
    const montants = (t.match(/\d[\d\s]*€/g) ?? []).map((m) => m.replace(/\s+/g, " ").trim());
    expect(montants.filter((m) => !prix.startsWith(m))).toEqual([]);
    expect(t).not.toMatch(/outre-mer|étranger|1[\s\u00a0\u202f]?690|prix unique|prix ferme/i);
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
  });

  it("aucune heure, durée ni « Diagnostic IA » ; la limite de 15 est celle du prix de groupe (présents) ou de la formation", () => {
    const t = texteDe(rendu());
    expect(t).not.toMatch(/\d+\s?h\b|\d\s?min\b|minutes|Diagnostic IA/i);
    for (const m of t.matchAll(/jusqu.{1,3}à\s?15\b/gi)) {
      const avant = t.slice(Math.max(0, (m.index ?? 0) - 90), m.index ?? 0);
      const apres = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 14);
      expect(avant + apres).toMatch(/formation|présents|personnes/i);
    }
  });

  it("le prix n'est répondu que sur cette page : la FAQ de prix y est (5 questions) ; un seul appel par bloc", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).trim(),
    );
    expect(visibles).toHaveLength(5);
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]!);
    const noeuds = blocs
      .map((b) => JSON.parse(b))
      .flatMap(
        (j) => (j["@graph"] ?? [j]) as { "@type": string; mainEntity?: { name: string }[] }[],
      );
    const faq = noeuds.find((n) => n["@type"] === "FAQPage");
    const sans = (x: string) => x.replace(/\s+/g, "");
    expect(faq?.mainEntity?.map((q) => sans(q.name))).toEqual(visibles.map(sans));
    const types = noeuds.map((n) => n["@type"]);
    for (const t of ["Service", "WebPage", "FAQPage", "BreadcrumbList"]) expect(types).toContain(t);
    expect(types).not.toContain("Organization");
    expect(types).not.toContain("AggregateRating");
    expect(jsonLdPrixAuditIa2027()).toHaveLength(2);
  });

  it("chaque lien interne est une page sur disque ou une redirection ; appels vers /fr/appel?depuis=", () => {
    const html = rendu();
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    for (const h of hrefs.filter((x) => x.startsWith("/"))) {
      expect(lienResolu(h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/"), h).toBe(true);
    }
    for (const h of hrefs.filter((x) => x.startsWith("/fr/appel")))
      expect(h).toMatch(/^\/fr\/appel\?depuis=prix-audit-ia-/);
    for (const cible of [
      "/fr/audit",
      "/fr/formations",
      "/fr/implementation",
      "/fr/tarifs",
      "/fr/journee-ia",
    ])
      expect(html).toContain(`href="${cible}"`);
  });
});

describe("métadonnées et interrupteur", () => {
  it("titre ≤ 48, description 100 à 160, mot-clé « audit IA »", () => {
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(48);
    expect(contenu.DESCRIPTION_META.length).toBeGreaterThanOrEqual(100);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
    expect(contenu.TITRE_META).toContain("audit IA");
  });

  it('page.tsx : deux blocs pageNouvelle("prix-audit-ia"…), import dynamique seulement', () => {
    const src = sansCommentaires(readFileSync(resolve(DOSSIER, "../page.tsx"), "utf8"));
    expect(src.match(/pageNouvelle\("prix-audit-ia"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("héros illustré, bloc de prix lu de pricing.ts, appel final illustré et « Nous écrire »", () => {
    const html = rendu();
    expect(html).toContain("/refonte/pages/audit/carte-journee-ia.svg");
    expect(html).toContain("/refonte/pages/audit/nuit-d.svg");
    expect(html).toContain("/refonte/pages/audit/nuit-m.svg");
    const t = texteDe(html);
    expect(t).toContain("HT · jusqu’à 15 personnes");
    expect(t).toContain("Les autres prestations, chiffrées pour vous");
    expect(t).toContain("Savoir ce que l’IA vous rapporte");
    expect(t).toContain("Nous écrire");
    expect(t).toContain("gratuit et sans engagement");
    expect(t).toContain("19 décembre 2026");
    expect(html.match(/Réserver un appel/g)).toHaveLength(2);
  });
});
