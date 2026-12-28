/**
 * Pages « L'IA pour <public> » v2027 : valeurs interdites, aucun délai de rapport, un seul H1, title et description
 * dans leurs bornes, FAQPage = texte visible, prix et règle lus des sources, liens sur disque, texte propre à chaque
 * page (aucune page pauvre, aucun doublon), interrupteurs éteints, aucun JavaScript client.
 */
import { CLIENT_SECTOR_SLUGS } from "@/content/sectors";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { REFONTE } from "@/lib/refonte/pages";

import { PAGES_POUR } from "../contenu-2027";
import { EXEMPLES } from "../exemples-2027";
import { SLUGS_POUR } from "../../cles";
import { clePour } from "../../cles";
import { CorpsPour2027 } from "../CorpsPour";
import { texteTitre } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
const texteGarde = (html: string) =>
  texteDe(html.replace(/<\/(?:p|li|h[1-6]|summary|div|span|b)>/g, ". "));
const jsonLd = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const o = JSON.parse(m[1]!.replace(/&quot;/g, '"')) as unknown;
      const g = (o as { "@graph"?: unknown[] })["@graph"];
      return (g ?? [o]) as Array<Record<string, unknown>>;
    },
  );
const sansPrix = (l: string[]) => l.filter((n) => !n.includes("1 490"));
const norm = (x: string) => x.replace(/\s+/g, "");
const mots = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}’'-]+/gu) ?? [];
const suites = (t: string, n = 5) => {
  const m = mots(t);
  const s = new Set<string>();
  for (let i = 0; i + n <= m.length; i++) s.add(m.slice(i, i + n).join(" "));
  return s;
};

const pages = PAGES_POUR.map((p) => ({
  p,
  html: renderToStaticMarkup(<CorpsPour2027 slug={p.slug} />),
}));

describe("pages Pour v2027", () => {
  it("cinq pages, cinq clés d'interrupteur, toutes allumées", () => {
    expect(SLUGS_POUR).toEqual(PAGES_POUR.map((p) => p.slug));
    expect(PAGES_POUR.map((p) => p.slug)).toEqual([
      "tpe",
      "pme",
      "associations",
      "administrations",
      "federations",
    ]);
    for (const p of PAGES_POUR) expect(REFONTE.pages[clePour(p.slug)]).toBe("nouvelle");
  });

  it("aucune valeur interdite dans le texte rendu, les données ni les sources", () => {
    const reste = pages.flatMap(({ p, html }) =>
      sansPrix(trouverInterdits(texteGarde(html))).map((v) => `${p.slug}: ${v}`),
    );
    expect(reste).toEqual([]);
    for (const { p, html } of pages) {
      expect(
        sansPrix(trouverInterdits(textesDe(jsonLd(html)).join(". "))),
        `${p.slug} json-ld`,
      ).toEqual([]);
    }
    for (const f of readdirSync(DOSSIER).filter((x) => /\.tsx?$/.test(x))) {
      expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
    }
  });

  it("mots interdits de la demande : qualiopi, certifié, « Axion-IA » sans .com, délai de rapport", () => {
    for (const { p, html } of pages) {
      const t = texteGarde(html) + JSON.stringify(jsonLd(html)) + JSON.stringify(p);
      expect(t, p.slug).not.toMatch(/qualiopi|certifi|diagnostic ia|garanti|offert/i);
      expect(t, p.slug).not.toMatch(/axion-ia(?!\.com)/i);
      expect(t, p.slug).not.toMatch(/jours? ouvr|sous \d+ jours|délai de remise|sous 10/i);
    }
  });

  it("un seul h1, title de 30 à 60 caractères, description de 120 à 155", () => {
    for (const { p, html } of pages) {
      expect(html.match(/<h1[ >]/g)?.length, p.slug).toBe(1);
      expect(p.titreMeta.length, p.slug).toBeGreaterThanOrEqual(30);
      expect(p.titreMeta.length, p.slug).toBeLessThanOrEqual(60);
      expect(p.descriptionMeta.length, p.slug).toBeGreaterThanOrEqual(120);
      expect(p.descriptionMeta.length, p.slug).toBeLessThanOrEqual(155);
      expect(p.titreMeta.endsWith("Axion-IA.com"), p.slug).toBe(true);
    }
    expect(new Set(PAGES_POUR.map((p) => p.titreMeta)).size).toBe(5);
    expect(new Set(PAGES_POUR.map((p) => p.descriptionMeta)).size).toBe(5);
  });

  it("réponse citable visible (≤ 60 mots) dans le héros, repérée par data-en-bref", () => {
    for (const { p, html } of pages) {
      expect(html, p.slug).toContain("data-en-bref");
      expect(mots(p.bref).length, p.slug).toBeLessThanOrEqual(60);
      expect(texteDe(html), p.slug).toContain(p.bref.split("Axion-IA.com")[0]!.trim());
    }
  });

  it("FAQPage = texte visible ; WebPage, Service, ItemList, Breadcrumb présents ; renvois #organization / #website", () => {
    for (const { p, html } of pages) {
      const g = jsonLd(html);
      const type = (t: string) => g.filter((n) => n["@type"] === t);
      expect(type("FAQPage"), p.slug).toHaveLength(1);
      const q = (type("FAQPage")[0]!["mainEntity"] as Array<{ name: string }>).map((x) => x.name);
      expect(q, p.slug).toEqual(p.faq.map((x) => x.q));
      const visible = texteDe(html);
      for (const x of p.faq) {
        expect(visible, p.slug).toContain(x.q.replace(/[\u00a0\u202f]/g, " "));
        expect(visible, p.slug).toContain(x.r.slice(0, 40).replace(/[\u00a0\u202f]/g, " "));
      }
      for (const t of ["WebPage", "Service", "ItemList", "BreadcrumbList"])
        expect(type(t).length, `${p.slug} ${t}`).toBe(1);
      const s = JSON.stringify(g);
      expect(s).toContain("/#organization");
      expect(s).toContain(`/fr/pour/${p.slug}`);
      expect(s).toContain(`/og/pour/${p.slug}.jpg`);
      expect(s).toContain("2026-12-20");
    }
  });

  it("le prix et la règle de remboursement sont LUS des sources", () => {
    const prix = norm(formatTierPrice(JOURNEE_IA_TIER));
    for (const { p, html } of pages) {
      const t = norm(texteDe(html));
      expect(t, p.slug).toContain(prix);
      expect(t, p.slug).toContain(norm(REGLE_REMBOURSEMENT.phrase));
      expect(t, p.slug).toContain(norm(REGLE_REMBOURSEMENT.condition));
      expect(html, p.slug).toContain('href="/fr/conditions-generales#article-47"');
    }
  });

  it("chaque page porte six tâches, cinq gains, trois enjeux, trois étapes, au moins quatre questions", () => {
    for (const { p } of pages) {
      expect(p.taches, p.slug).toHaveLength(6);
      expect(p.gains, p.slug).toHaveLength(5);
      expect(p.enjeux, p.slug).toHaveLength(3);
      expect(p.etapes, p.slug).toHaveLength(3);
      expect(p.faq.length, p.slug).toBeGreaterThanOrEqual(4);
      expect(texteTitre(p.h1).length, p.slug).toBeGreaterThan(20);
    }
  });

  it("aucune page pauvre : au moins 900 mots rendus, et au plus 40 % de suites de mots communes avec une autre", () => {
    const sh = pages.map(({ p, html }) => ({ p, t: texteDe(html), s: suites(texteDe(html)) }));
    for (const a of sh) {
      expect(mots(a.t).length, a.p.slug).toBeGreaterThanOrEqual(900);
      for (const b of sh) {
        if (a === b) continue;
        let commun = 0;
        for (const x of a.s) if (b.s.has(x)) commun++;
        expect(commun / a.s.size, `${a.p.slug} ~ ${b.p.slug}`).toBeLessThan(0.4);
      }
    }
  });

  it("liens internes : tous résolus sur disque, aucun lien vers une fiche absente, une seule adresse d'appel", () => {
    for (const { p, html } of pages) {
      const hrefs = [...html.matchAll(/href="(\/fr[^"#?]*)(?:[#?][^"]*)?"/g)].map((m) => m[1]!);
      for (const h of new Set(hrefs)) {
        if (h.startsWith("/fr/pour/")) {
          expect(
            PAGES_POUR.map((x) => `/fr/pour/${x.slug}`),
            `${p.slug} → ${h}`,
          ).toContain(h);
          continue;
        }
        expect(lienResolu(h.replace(/^\/fr/, "") || "/"), `${p.slug} → ${h}`).toBe(true);
      }
      // « Voir l'exemple » : un bouton par tâche qui a un exemple publié, aucun pour les autres
      expect([...html.matchAll(/Voir l’exemple/g)].length, p.slug).toBe(
        p.taches.filter((t) => t.fiche in EXEMPLES).length,
      );
      // les six autres publics, chacun une fois
      for (const x of PAGES_POUR.filter((y) => y.slug !== p.slug))
        expect(html, p.slug).toContain(`href="/fr/pour/${x.slug}"`);
      expect(html, p.slug).not.toContain(`href="/fr/pour/${p.slug}"`);
      expect(html, p.slug).toContain('href="/fr/journee-ia"');
      expect(html, p.slug).toContain('href="/fr/secteurs"');
    }
    const admin = pages.find((x) => x.p.slug === "administrations")!.html;
    // Le lien « Collectivités locales » vise une fiche qui existe : son identifiant est celui de la liste des
    // secteurs (`collectivites_public`), pas une variante à tiret, qui rendait une 404 (audit GEO du 22/12/2026).
    expect(admin).toContain('href="/fr/secteurs/collectivites_public"');
    expect(admin).not.toContain("collectivites-public");
    for (const { p, html } of pages) {
      for (const m of html.matchAll(/href="\/fr\/secteurs\/([^"#?]+)"/g))
        expect(CLIENT_SECTOR_SLUGS, `${p.slug} → /fr/secteurs/${m[1]}`).toContain(m[1]);
    }
    expect(pages.find((x) => x.p.slug === "tpe")!.html).not.toContain(
      'href="/fr/audit/tpe-1-jour"',
    );
  });

  it("accessibilité : images décoratives vides, illustration décrite, aucun JavaScript client", () => {
    for (const { p, html } of pages) {
      expect(html, p.slug).toContain(`alt="${p.illAlt.replace(/’/g, "’")}"`);
      expect(html, p.slug).not.toMatch(/<script(?![^>]*ld\+json)/);
      expect(html, p.slug).not.toMatch(/onclick=|onload=/);
    }
    for (const f of readdirSync(DOSSIER).filter((x) => /\.tsx?$/.test(x)))
      expect(lire(f), f).not.toMatch(/["']use client["']/);
  });
});
