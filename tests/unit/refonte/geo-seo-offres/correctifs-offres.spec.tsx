/**
 * Audit GEO et SEO des pages d'offres (25/12/2026, relevé : docs/refonte/audit-geo-seo-offres-2026-12-25.md).
 * Un test par famille de correctifs, sur le rendu réel : titres et descriptions dans leurs bornes et uniques,
 * « En bref » de 2 à 4 phrases propre à chaque page, `speakable` qui désigne un élément rendu, liens entre offres.
 */
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CorpsFormationFiche2027 } from "@/app/[locale]/formations/_v2027/CorpsFiche";
import {
  EN_BREF_FICHES,
  EN_BREF_FORMAT,
  HUB,
  SEMINAIRE_SLUG,
} from "@/app/[locale]/formations/_v2027/contenu-2027";
import { listeSlugsFiches } from "@/app/[locale]/formations/_v2027/fiche-donnees";
import { metaFiche2027, metaFormations2027 } from "@/app/[locale]/formations/_v2027/meta-2027";
import { CorpsMetiers2027 } from "@/app/[locale]/formations/metiers/_v2027/CorpsMetiers";
import { metaMetiers2027 } from "@/app/[locale]/formations/metiers/_v2027/meta-2027";
import { CorpsSecteurs2027 } from "@/app/[locale]/formations/secteurs/_v2027/CorpsSecteurs";
import { metaSecteurs2027 } from "@/app/[locale]/formations/secteurs/_v2027/meta-2027";
import { FONCTIONS } from "@/app/[locale]/implementation/_v2027/contenu-2027";
import { metaFonction2027 } from "@/app/[locale]/implementation/_v2027/meta-2027";
import { CorpsAgents2027 } from "@/app/[locale]/implementation/agents/_v2027/Corps";
import { CorpsFonctionImp2027 } from "@/app/[locale]/implementation/par-fonction/[slug]/_v2027/Corps";
import { CorpsDecouverte2027 } from "@/app/[locale]/interventions/coaching-decouverte/_v2027/Corps";
import { CorpsDemande2027 } from "@/app/[locale]/interventions/demande/_v2027/CorpsDemande";
import { CorpsVision2027 } from "@/app/[locale]/interventions/dirigeant-vision-strategique/_v2027/Corps";
import { CorpsDirigeants2027 } from "@/app/[locale]/interventions/dirigeants/_v2027/Corps";
import { CorpsIndividuel2027 } from "@/app/[locale]/interventions/individuel/_v2027/Corps";
import { CorpsPour2027 } from "@/app/[locale]/pour/[public]/_v2027/CorpsPour";
import { PAGES_POUR } from "@/app/[locale]/pour/[public]/_v2027/contenu-2027";
import { HUB_BREF, PAGES } from "@/app/[locale]/sites-web-augmentes/_v2027/contenu-2027";
import { metaVisibilite2027 } from "@/app/[locale]/visibilite-entreprise/_v2027/meta-2027";

vi.mock("@/components/forms/UnifiedContactForm", () => ({ UnifiedContactForm: () => null }));

const rendre = (el: ReactElement) => renderToStaticMarkup(el);
const bref = (html: string) =>
  (/<(p|span)[^>]*data-en-bref[^>]*>([\s\S]*?)<\/\1>/.exec(html)?.[2] ?? "")
    .replace(/<[^>]+>/g, "")
    .trim();
const phrases = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
const titreServi = (m: Metadata) =>
  typeof m.title === "string"
    ? `${m.title} · Axion-IA.com`
    : (m.title as { absolute: string }).absolute;

describe("titres et descriptions : bornes et unicité", () => {
  it("formations, mise en place par fonction, visibilité : 45 à 62 et 130 à 160 caractères, tous différents", async () => {
    const metas = await Promise.all([
      metaFormations2027(),
      metaMetiers2027(),
      metaSecteurs2027(),
      ...listeSlugsFiches().map(metaFiche2027),
      ...FONCTIONS.map((f) => metaFonction2027(f.slug)),
      metaVisibilite2027(),
    ]);
    const titres = metas.map(titreServi);
    const descriptions = metas.map((m) => String(m.description));
    for (const t of titres) {
      expect(t.length, t).toBeGreaterThanOrEqual(45);
      expect(t.length, t).toBeLessThanOrEqual(62);
      expect(t.match(/Axion-IA\.com/g), t).toHaveLength(1);
    }
    for (const d of descriptions) {
      expect(d.length, d).toBeGreaterThanOrEqual(130);
      expect(d.length, d).toBeLessThanOrEqual(160);
      expect(d).not.toMatch(/…$/);
    }
    expect(new Set(titres).size).toBe(titres.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });
});

describe("« En bref » : 2 à 4 phrases, propres à la page", () => {
  it("chaque fiche de formation dit ce que l'équipe apprend, puis le format ; aucun texte commun à deux fiches", () => {
    const slugs = listeSlugsFiches();
    const textes = slugs.map((s) => bref(rendre(<CorpsFormationFiche2027 slug={s} />)));
    textes.forEach((t, i) => {
      expect(phrases(t), `${slugs[i]} : ${t}`).toBeGreaterThanOrEqual(2);
      expect(phrases(t), `${slugs[i]} : ${t}`).toBeLessThanOrEqual(4);
      expect(t, slugs[i]).toContain("Axion-IA.com");
      expect(t, slugs[i]).not.toMatch(/—|'|&#x27;|&#39;/);
    });
    expect(new Set(textes).size).toBe(slugs.length);
  });

  it("les textes propres couvrent le catalogue, sauf RH et séminaire (surcouche)", () => {
    const attendus = listeSlugsFiches().filter(
      (s) => s !== "ia-pour-les-rh" && s !== SEMINAIRE_SLUG,
    );
    expect(Object.keys(EN_BREF_FICHES).sort()).toEqual([...attendus].sort());
    expect(EN_BREF_FORMAT).toMatch(/Sur devis\.$/);
  });

  it("hub des formations et pages « sites web IA »", () => {
    for (const t of [HUB.enBref, HUB_BREF, ...Object.values(PAGES).map((p) => p.bref)]) {
      expect(phrases(t), t).toBeGreaterThanOrEqual(2);
      expect(phrases(t), t).toBeLessThanOrEqual(4);
    }
  });
});

describe("speakable : le titre et « En bref », tous deux rendus", () => {
  const PAGES_LUES: ReadonlyArray<readonly [string, ReactElement]> = [
    ["formations par métier", <CorpsMetiers2027 key="m" />],
    ["formations par secteur", <CorpsSecteurs2027 key="s" />],
    ["coaching découverte", <CorpsDecouverte2027 key="d" />],
    ["vision stratégique", <CorpsVision2027 key="v" />],
    ["dirigeants", <CorpsDirigeants2027 key="di" />],
    ["individuel", <CorpsIndividuel2027 key="i" />],
    ["demande", <CorpsDemande2027 key="de" formulaire={{}} />],
  ];
  it.each(PAGES_LUES)("%s", (_nom, el) => {
    const html = rendre(el);
    const listes = [...html.matchAll(/"cssSelector":\[((?:"(?:\\.|[^"\\])*",?)+)\]/g)].map(
      (m) => m[1]!,
    );
    const brut = listes.find((l) => l.includes("[data-en-bref]")) ?? "";
    expect(brut, listes.join(" | ")).not.toBe("");
    expect(html.match(/data-en-bref/g)?.length).toBeGreaterThanOrEqual(2);
    if (brut.includes("#hero-heading")) expect(html).toContain('id="hero-heading"');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });
});

describe("liens entre offres", () => {
  it("chaque fonction mène à la Journée IA, à l'audit et aux formations", () => {
    for (const f of FONCTIONS) {
      const html = rendre(<CorpsFonctionImp2027 slug={f.slug} />);
      for (const h of ["journee-ia", "audit", "formations"])
        expect(html, f.slug).toContain(`href="/fr/${h}"`);
    }
  });
  it("une fiche brique mène aux trois offres, sans répéter l'audit au pied", () => {
    const html = rendre(<CorpsAgents2027 />);
    expect(html).toContain('href="/fr/journee-ia"');
    expect(html).toContain('href="/fr/formations"');
    expect(html.match(/href="\/fr\/audit"/g)).toHaveLength(1);
  });
  it("listes de formations → Journée IA ; pages « pour » → formations et mise en place", () => {
    for (const el of [<CorpsMetiers2027 key="m" />, <CorpsSecteurs2027 key="s" />])
      expect(rendre(el)).toContain('href="/fr/journee-ia"');
    for (const p of PAGES_POUR) {
      const html = rendre(<CorpsPour2027 slug={p.slug} />);
      expect(html, p.slug).toContain('href="/fr/formations"');
      expect(html, p.slug).toContain('href="/fr/implementation"');
    }
  });
});
