/**
 * Pages carrières, usages et utilitaires (lot GEO et SEO du 25/12/2026) : métadonnées servies et rendu réel de chaque
 * page, au même endroit, pour les mesurer toutes avec les mêmes règles. Les bouchons (`vi.mock`) sont dans le test.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { Metadata } from "next";
import type { ReactElement, ReactNode } from "react";

import { CorpsAuditDemande2027 } from "../../../../src/app/[locale]/audit/demande/_v2027/Corps";
import { metaAuditDemande2027 } from "../../../../src/app/[locale]/audit/demande/_v2027/meta-2027";
import AccessibilitePage, {
  generateMetadata as metaAccessibilite,
} from "../../../../src/app/[locale]/accessibilite/page";
import { CorpsCasUsageHub2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/_v2027/Corps";
import { metaCasUsageHub2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/_v2027/meta-2027";
import { CorpsTableauDeBord2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/tableaux-de-bord-sans-excel/_v2027/Corps";
import { metaTableauDeBord2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/tableaux-de-bord-sans-excel/_v2027/meta-2027";
import { CorpsTriEmails2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/trier-les-e-mails/_v2027/Corps";
import { metaTriEmails2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/trier-les-e-mails/_v2027/meta-2027";
import { CorpsVeilleAppelsOffres2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/veille-appels-d-offres/_v2027/Corps";
import { metaVeilleAppelsOffres2027 } from "../../../../src/app/[locale]/ce-que-l-ia-fait/veille-appels-d-offres/_v2027/meta-2027";
import CarrieresPage, {
  generateMetadata as metaCarrieres,
} from "../../../../src/app/[locale]/carrieres/page";
import { CorpsCandidatureSpontanee2027 } from "../../../../src/app/[locale]/carrieres/candidature-spontanee/_v2027/Corps";
import { generateMetadata as metaSpontanee } from "../../../../src/app/[locale]/carrieres/candidature-spontanee/page";
import { CorpsCorrections2027 } from "../../../../src/app/[locale]/corrections/_v2027/Corps";
import { metaCorrections2027 } from "../../../../src/app/[locale]/corrections/_v2027/meta-2027";
import { CorpsDemandeDevis2027 } from "../../../../src/app/[locale]/demande-devis/_v2027/Corps";
import { metaDemandeDevis2027 } from "../../../../src/app/[locale]/demande-devis/_v2027/meta-2027";
import { CorpsDiagnostic2027 } from "../../../../src/app/[locale]/diagnostic/_v2027/Corps";
import { metaDiagnostic2027 } from "../../../../src/app/[locale]/diagnostic/_v2027/meta-2027";
import { CorpsAiAct2027 } from "../../../../src/app/[locale]/faq/_v2027/CorpsAiAct";
import { CorpsFiche2027 } from "../../../../src/app/[locale]/faq/_v2027/CorpsFiche";
import { CorpsHub2027 as CorpsFaq2027 } from "../../../../src/app/[locale]/faq/_v2027/CorpsHub";
import { CorpsThematique2027 } from "../../../../src/app/[locale]/faq/_v2027/CorpsThematique";
import { CorpsThematiques2027 } from "../../../../src/app/[locale]/faq/_v2027/CorpsThematiques";
import {
  QUESTIONS,
  THEMES,
  estFicheCorpus,
} from "../../../../src/app/[locale]/faq/_v2027/donnees-2027";
import * as metaFaq from "../../../../src/app/[locale]/faq/_v2027/meta-2027";
import { CorpsAnnonce2027 } from "../../../../src/app/[locale]/indeed/_v2027/Corps";
import { metaAnnonce2027 } from "../../../../src/app/[locale]/indeed/_v2027/meta-2027";
import { CorpsMemoIsere2027 } from "../../../../src/app/[locale]/memo-isere/_v2027/Corps";
import { metaMemoIsere2027 } from "../../../../src/app/[locale]/memo-isere/_v2027/meta-2027";
import { CorpsPlan2027 } from "../../../../src/app/[locale]/plan-du-site/_v2027/Corps";
import { metaPlan2027 } from "../../../../src/app/[locale]/plan-du-site/_v2027/meta-2027";
import { CorpsQuestionnaire2027 } from "../../../../src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/Corps";
import { metaQuestionnaire2027 } from "../../../../src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/meta-2027";
import { CorpsRecherche2027 } from "../../../../src/app/[locale]/recherche/_v2027/Corps";
import { metaRecherche2027 } from "../../../../src/app/[locale]/recherche/_v2027/meta-2027";
import { CorpsRetrouvez2027 } from "../../../../src/app/[locale]/retrouvez/_v2027/Corps";
import { metaRetrouvez2027 } from "../../../../src/app/[locale]/retrouvez/_v2027/meta-2027";
import { CorpsHub2027 as CorpsSecteurs2027 } from "../../../../src/app/[locale]/secteurs/_v2027/CorpsHub";
import { CorpsSecteur2027 } from "../../../../src/app/[locale]/secteurs/_v2027/CorpsSecteur";
import { SECTEURS_2027 } from "../../../../src/app/[locale]/secteurs/_v2027/contenu-2027";
import * as metaSecteurs from "../../../../src/app/[locale]/secteurs/_v2027/meta-2027";
import SousProcesseursPage, {
  generateMetadata as metaSousProcesseurs,
} from "../../../../src/app/[locale]/sous-processeurs/page";

export interface PageMesuree {
  chemin: string;
  meta: () => Promise<Metadata> | Metadata;
  corps: () => ReactNode | Promise<ReactNode>;
}

const params = Promise.resolve({ locale: "fr" });

export const PAGES: ReadonlyArray<PageMesuree> = [
  {
    chemin: "/carrieres",
    meta: () => metaCarrieres({ params }),
    corps: async () => {
      // La page rend un composant serveur asynchrone : on l'attend, le rendu statique ne sait pas le faire.
      const el = (await CarrieresPage({
        params,
        searchParams: Promise.resolve({}),
      })) as ReactElement<object, (p: object) => Promise<ReactNode>>;
      return el.type(el.props);
    },
  },
  {
    chemin: "/carrieres/candidature-spontanee",
    meta: () => metaSpontanee({ params }),
    corps: () => <CorpsCandidatureSpontanee2027>{null}</CorpsCandidatureSpontanee2027>,
  },
  { chemin: "/ce-que-l-ia-fait", meta: metaCasUsageHub2027, corps: CorpsCasUsageHub2027 },
  {
    chemin: "/ce-que-l-ia-fait/trier-les-e-mails",
    meta: metaTriEmails2027,
    corps: CorpsTriEmails2027,
  },
  {
    chemin: "/ce-que-l-ia-fait/veille-appels-d-offres",
    meta: metaVeilleAppelsOffres2027,
    corps: CorpsVeilleAppelsOffres2027,
  },
  {
    chemin: "/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
    meta: metaTableauDeBord2027,
    corps: CorpsTableauDeBord2027,
  },
  {
    chemin: "/accessibilite",
    meta: () => metaAccessibilite({ params }),
    corps: () => AccessibilitePage({ params }),
  },
  { chemin: "/corrections", meta: metaCorrections2027, corps: CorpsCorrections2027 },
  { chemin: "/plan-du-site", meta: metaPlan2027, corps: CorpsPlan2027 },
  { chemin: "/recherche", meta: metaRecherche2027, corps: () => CorpsRecherche2027({}) },
  { chemin: "/retrouvez", meta: metaRetrouvez2027, corps: CorpsRetrouvez2027 },
  { chemin: "/memo-isere", meta: metaMemoIsere2027, corps: CorpsMemoIsere2027 },
  {
    chemin: "/indeed",
    meta: () => metaAnnonce2027("indeed"),
    corps: () => <CorpsAnnonce2027 source="indeed" />,
  },
  {
    chemin: "/diagnostic",
    meta: metaDiagnostic2027,
    corps: () => <CorpsDiagnostic2027 dateMaj="19 décembre 2026" flux={null} />,
  },
  { chemin: "/demande-devis", meta: metaDemandeDevis2027, corps: () => <CorpsDemandeDevis2027 /> },
  { chemin: "/audit/demande", meta: metaAuditDemande2027, corps: CorpsAuditDemande2027 },
  {
    chemin: "/sous-processeurs",
    meta: () => metaSousProcesseurs({ params }),
    corps: () => SousProcesseursPage({ params }),
  },
  {
    chemin: "/questionnaire-barometre-ia-2027",
    meta: metaQuestionnaire2027,
    corps: () => <CorpsQuestionnaire2027 formulaire={null} ferme={null} retrait={null} />,
  },
  { chemin: "/faq", meta: metaFaq.metaHub, corps: CorpsFaq2027 },
  { chemin: "/faq/par-thematique", meta: metaFaq.metaThematiques, corps: CorpsThematiques2027 },
  { chemin: "/faq/ai-act", meta: metaFaq.metaAiAct, corps: CorpsAiAct2027 },
  ...THEMES.map((t) => ({
    chemin: `/faq/par-thematique/${t.slug}`,
    meta: () => metaFaq.metaThematique(t.slug),
    corps: () => <CorpsThematique2027 slug={t.slug} />,
  })),
  ...QUESTIONS.filter((q) => estFicheCorpus(q.id)).map((q) => ({
    chemin: `/faq/${q.id}`,
    meta: () => metaFaq.metaFiche(q),
    corps: () => <CorpsFiche2027 id={q.id} />,
  })),
  { chemin: "/secteurs", meta: metaSecteurs.metaHub, corps: CorpsSecteurs2027 },
  ...SECTEURS_2027.map((s) => ({
    chemin: `/secteurs/${s.slug}`,
    meta: () => metaSecteurs.metaSecteur(s.slug),
    corps: () => <CorpsSecteur2027 slug={s.slug} />,
  })),
];

const MARQUE = " · Axion-IA.com";
const decoder = (t: string) =>
  t
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
export const texteDe = (html: string): string =>
  decoder(
    html
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .trim();

/** Comparaison sans tenir compte des espaces : une balise au milieu d'une phrase en ajoute une. */
export const serre = (t: string): string => t.replace(/[\s\u00a0\u202f]+/g, "");

/** Phrases d'un bloc (« IA.com », « art. 5 » ne coupent pas : il faut une majuscule après l'espace). */
const phrases = (t: string): string[] =>
  t.split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÝÉÈ«“"(])/u).filter(Boolean);

export interface Mesure {
  chemin: string;
  titre: string;
  description: string;
  indexee: boolean;
  h1: string[];
  bref: string[];
  phrasesBref: number;
  noeuds: Array<Record<string, unknown>>;
  /** Images sans attribut `alt` ; SVG `role="img"` sans nom. */
  imagesMuettes: string[];
  liens: string[];
  questionsInvisibles: string[];
  texte: string;
  html: string;
}

const LIENS_HORS_CORPS = /^(?:#|mailto:|tel:)/;

export async function mesurer(p: PageMesuree): Promise<Mesure> {
  const meta = await p.meta();
  const t = meta.title;
  const titre =
    typeof t === "string" ? `${t}${MARQUE}` : ((t as { absolute?: string })?.absolute ?? "");
  const html = renderToStaticMarkup(<>{await p.corps()}</>);
  const noeuds = [
    ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ].flatMap((m) => {
    const o = JSON.parse(m[1]!) as Record<string, unknown>;
    return (o["@graph"] ?? [o]) as Array<Record<string, unknown>>;
  });
  const texte = texteDe(html);
  const visible = serre(texte);
  const bref = [
    ...html.matchAll(/<(\w+)[^>]*\sdata-en-bref(?:="[^"]*")?[^>]*>([\s\S]*?)<\/\1>/g),
  ].map((m) => texteDe(m[2]!));
  const robots = meta.robots as { index?: boolean } | undefined;
  const questionsInvisibles = noeuds
    .filter((n) => n["@type"] === "FAQPage")
    .flatMap((n) => n["mainEntity"] as Array<{ name: string; acceptedAnswer: { text: string } }>)
    .filter(
      (q) =>
        !visible.includes(serre(q.name)) ||
        !phrases(q.acceptedAnswer.text).every((ph) => visible.includes(serre(ph))),
    )
    .map((q) => q.name);
  return {
    chemin: p.chemin,
    titre,
    description: String(meta.description ?? ""),
    indexee: robots?.index !== false,
    h1: [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => texteDe(m[1]!)),
    bref,
    phrasesBref: phrases(bref.join(" ")).length,
    noeuds,
    imagesMuettes: [
      ...[...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]).filter((i) => !/\salt="/.test(i)),
      ...[...html.matchAll(/<svg\b[^>]*role="img"[^>]*>/g)]
        .map((m) => m[0])
        .filter((i) => !/aria-label(?:ledby)?="[^"]+"/.test(i)),
    ],
    liens: [
      ...new Set(
        [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)]
          .map((m) => decoder(m[1]!))
          .filter((h) => h.startsWith("/") && !LIENS_HORS_CORPS.test(h)),
      ),
    ],
    questionsInvisibles,
    texte,
    html,
  };
}
