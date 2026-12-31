/**
 * Essai de garde : chaque type de contenu (`GABARIT_PAR_TYPE`) et chaque type de titre
 * (`MODELES_TITRE`) affiche les blocs de SON modèle, pas seulement ses couleurs. Chaque corps
 * d'exemple suit la consigne de forme du type. Un type ajouté sans attente déclarée fait échouer
 * l'essai. Aucun contrôle en production.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; className?: string; children?: ReactNode }) => (
    <a href={p.href} className={p.className}>
      {p.children}
    </a>
  ),
}));

import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { propsExempleArticle } from "@/app/[locale]/blog/apercu-gabarit/[gabarit]/exemple-article";
import {
  GABARIT_PAR_TYPE,
  gabaritPourJob,
  type GabaritArticle,
} from "@/server/content-gen/blog/gabarits";
import { MODELES_TITRE, type ModeleTitre } from "@/server/content-gen/plan-365/type-du-titre";
import { defautsAncres, morceauxPerdus } from "../../../../../tests/unit/blog/_sans-perte";

type TypeContenu = keyof typeof GABARIT_PAR_TYPE;

const long = (n: number) =>
  `<p>${Array.from({ length: 220 }, (_, i) => `mot${(i + n) % 89}`).join(" ")}</p>`;
const s = (id: string, titre: string, corps = "") =>
  `<h2 id="${id}">${titre}</h2>${long(3)}${corps}`;
const TABLE =
  "<table><caption>Synthèse</caption><thead><tr><th>Critère</th><th>Premier</th><th>Second</th></tr></thead>" +
  "<tbody><tr><th>Mise en place</th><td>Courte</td><td>Longue</td></tr>" +
  "<tr><th>Réglage</th><td>Oui</td><td>Non</td></tr></tbody></table>";

interface Modele {
  readonly gabarit: GabaritArticle;
  /** Feuille servie quand elle n'est pas celle du gabarit (repli voulu). */
  readonly feuille?: GabaritArticle;
  readonly titre: string;
  /** Corps conforme à la consigne de forme. */
  readonly corps: string;
  /** Marques des blocs propres, attendues dans l'article. */
  readonly blocs: ReadonlyArray<string>;
  /** Le même corps sans la donnée des blocs : l'essai doit alors rougir. */
  readonly sansBloc: string;
}

const SECTIONS_NUES = s("a", "Le contexte") + s("b", "La démarche") + s("c", "La suite");

const ANALYSE: Modele = {
  gabarit: "analyse",
  titre: "Comment une petite équipe s’organise avec l’IA",
  corps:
    SECTIONS_NUES +
    s(
      "d",
      "Notre lecture",
      "<ul><li>Un point.</li><li>Deux points.</li><li>Trois points.</li></ul>",
    ),
  blocs: ['class="g-trio"'],
  sansBloc: SECTIONS_NUES,
};

const GUIDE: Modele = {
  gabarit: "guide",
  titre: "Guide pour organiser le courrier",
  corps:
    long(1) +
    s("e1", "Étape 1 : lister les tâches") +
    s("e2", "Étape 2 : choisir un responsable") +
    s("e3", "Étape 3 : essayer avec l’équipe"),
  blocs: ['<ol class="g-et">', 'id="etape-3"'],
  sansBloc: long(1) + SECTIONS_NUES,
};

const GUIDE_PILIER: Modele = {
  gabarit: "guide",
  titre: "Le dossier complet du courrier",
  corps:
    long(1) +
    s("a", "Premier chapitre", "<ol><li>Lister.</li><li>Choisir.</li><li>Essayer.</li></ol>") +
    s("b", "Deuxième chapitre") +
    s("c", "Récapitulatif"),
  blocs: ['<ol class="g-et">'],
  sansBloc: long(1) + SECTIONS_NUES,
};

const COMPARATIF: Modele = {
  gabarit: "comparatif",
  titre: "Chatbot du site ou assistant de messagerie",
  corps:
    long(1) +
    s("a", "Ce qui les distingue", TABLE) +
    s("b", "Quand choisir l’un, quand choisir l’autre") +
    s("c", "Ce qu’il faut retenir"),
  blocs: ['class="cmp-duel"', 'class="cmp-synthese"', 'class="cmp-tab"'],
  sansBloc: long(1) + SECTIONS_NUES,
};

const SELECTION: Modele = {
  gabarit: "selection",
  titre: "Les outils d’écriture à regarder",
  corps:
    long(1) +
    s("k", "Critères de choix") +
    s("un", "L’assistant de conversation") +
    s("deux", "L’outil de messagerie") +
    s("trois", "L’outil sur mesure") +
    `<h2 id="t">Le tableau récapitulatif des options</h2><p data-aeo='answer'>Les mêmes critères.</p>${TABLE}`,
  blocs: ["<small>1 sur 3</small>", 'class="g-synthese"'],
  sansBloc: long(1) + SECTIONS_NUES.replace(/<\/h2>/g, " ?</h2>"),
};

const CAS: Modele = {
  gabarit: "cas",
  titre: "Introduire l’IA dans un cabinet",
  corps:
    long(1) +
    SECTIONS_NUES +
    s("d", "Ce que l’équipe a appris", "<ul><li>Commencer petit.</li></ul>"),
  blocs: ['class="g-ctx"', 'class="g-coches"'],
  sansBloc: "<p>Seul.</p>",
};

const DEFINITION: Modele = {
  gabarit: "definition",
  titre: "Qu’est-ce qu’un prompt ?",
  corps:
    "<p>Un prompt est la consigne écrite que l’on donne à une IA.</p>" +
    s("a", "Dans quel contexte") +
    s("b", "Un exemple") +
    s("c", "Pour une PME") +
    '<h2 id="t">Les termes liés à connaître</h2><ul><li>Hallucination</li><li>IA générative</li></ul>',
  blocs: ['class="g-def"', 'class="g-lies"'],
  sansBloc: SECTIONS_NUES,
};

const FAQ: Modele = {
  gabarit: "faq",
  titre: "Vos questions sur l’IA au bureau",
  corps: long(1) + s("a", "Par où commencer ?") + s("b", "Qui relit ?") + s("c", "Que garder ?"),
  blocs: ['class="g-qs"', "Les 3 questions"],
  sansBloc: long(1) + SECTIONS_NUES,
};

/** Avec relevé (`barometer_insight`). */
const CHIFFRES: Modele = {
  gabarit: "chiffres",
  titre: "Ce que dit le relevé",
  corps: long(1) + SECTIONS_NUES,
  blocs: ['class="g-band"', 'class="g-big"'],
  sansBloc: long(1) + SECTIONS_NUES,
};

/** Un titre du plan en « chiffres » n'a jamais de relevé : mise en page Analyse, rien de fabriqué. */
const CHIFFRES_SANS_RELEVE: Modele = {
  ...CHIFFRES,
  feuille: "analyse",
  blocs: ['class="a-sec'],
  sansBloc: "<p>Seul.</p>",
};

const PAR_TYPE: Record<TypeContenu, Modele> = {
  blog_article: ANALYSE,
  blog_from_keywords: ANALYSE,
  blog_from_title: ANALYSE,
  long_tail_keyword: ANALYSE,
  pain_point_solution: ANALYSE,
  landing_ville: ANALYSE,
  blog_from_rss: ANALYSE,
  how_to_x_in_y: GUIDE,
  calculator_roi: GUIDE,
  guide_pilier: GUIDE,
  comparison: COMPARATIF,
  vs_comparator: COMPARATIF,
  alternative_to: COMPARATIF,
  top_x_in_y: SELECTION,
  best_for_x_in_y: SELECTION,
  case_study_local: CAS,
  what_is_x: DEFINITION,
  glossary_term: DEFINITION,
  faq_standalone: FAQ,
  faq_geo: FAQ,
  qa_derived: FAQ,
  barometer_insight: CHIFFRES,
};

const PAR_MODELE: Record<ModeleTitre, Modele> = {
  guide: GUIDE,
  "guide-pilier": GUIDE_PILIER,
  analyse: ANALYSE,
  comparatif: COMPARATIF,
  faq: FAQ,
  definition: DEFINITION,
  chiffres: CHIFFRES_SANS_RELEVE,
  selection: SELECTION,
  actualite: ANALYSE,
};

/** Ce qui manque à l'écran pour que le type soit servi par son modèle (liste vide = servi). */
function defauts(m: Modele, gabarit: GabaritArticle, corps: string, avecReleve: boolean): string[] {
  const exemple = propsExempleArticle(gabarit);
  const h = renderToStaticMarkup(
    <CorpsArticle2027
      {...exemple}
      gabarit={gabarit}
      titre={m.titre}
      html={corps}
      sommaire={[]}
      essentiel={null}
      faqItems={[]}
      complements={null}
      releve={avecReleve ? (exemple.releve ?? null) : null}
      villeNom={gabarit === "cas" ? "Grenoble" : null}
      maintenant={new Date("2026-12-20T12:00:00Z")}
    />,
  );
  const article = /<article[\s\S]*<\/article>/.exec(h)?.[0] ?? "";
  const attendu = m.feuille ?? m.gabarit;
  const sponsorInterdit = m.gabarit === "comparatif" || m.gabarit === "selection";
  const compte = (motif: string) => h.split(motif).length - 1;
  const out: string[] = [];
  if (gabarit !== m.gabarit) out.push(`gabarit ${gabarit}, attendu ${m.gabarit}`);
  if (compte(`data-feuille="/refonte/pages/blog-gabarit-${attendu}.css"`) !== 1)
    out.push(`feuille ${attendu}`);
  for (const b of m.blocs) if (!article.includes(b)) out.push(`bloc ${b}`);
  if (compte('class="sy-enc"') !== (sponsorInterdit ? 0 : 1)) out.push("encart Systeme.io");
  if (compte('class="pa-fin"') !== 1) out.push("carte de fin parrainage");
  if (morceauxPerdus(corps, h).length > 0)
    out.push(`texte perdu : ${morceauxPerdus(corps, h).join(" | ")}`);
  const ancres = defautsAncres(h);
  if (ancres.orphelins.length + ancres.doublons.length > 0)
    out.push(`ancres ${JSON.stringify(ancres)}`);
  return out;
}

it("aucun type de contenu ni type de titre sans attente déclarée", () => {
  expect(Object.keys(PAR_TYPE).sort()).toEqual(Object.keys(GABARIT_PAR_TYPE).sort());
  expect(Object.keys(PAR_MODELE).sort()).toEqual([...MODELES_TITRE].sort());
});

describe.each(Object.keys(GABARIT_PAR_TYPE) as TypeContenu[])("type de contenu %s", (type) => {
  const m = PAR_TYPE[type];
  const gabarit = (corps: string) => gabaritPourJob({ contentType: type }, corps, m.titre);
  const releve = type === "barometer_insight";

  it("sert son modèle : gabarit, feuille, blocs, encarts, texte, ancres", () => {
    expect(defauts(m, gabarit(m.corps), m.corps, releve)).toEqual([]);
  });

  it("rougit quand la donnée des blocs est retirée", () => {
    expect(defauts(m, gabarit(m.sansBloc), m.sansBloc, false)).not.toEqual([]);
  });
});

describe.each(MODELES_TITRE)("type de titre %s", (modele) => {
  const m = PAR_MODELE[modele];
  const gabarit = gabaritPourJob(
    {
      contentType: "blog_from_title",
      inputPayload: { plan365: { modele, typeDuTitre: 1 } },
    },
    m.corps,
    m.titre,
  );

  it("sert son modèle (un titre du plan n'a jamais de relevé)", () => {
    expect(defauts(m, gabarit, m.corps, false)).toEqual([]);
  });

  it("rougit quand la donnée des blocs est retirée", () => {
    expect(defauts(m, gabarit, m.sansBloc, false)).not.toEqual([]);
  });
});
