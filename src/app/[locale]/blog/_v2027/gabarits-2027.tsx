/**
 * Les sept gabarits d'article en v2027 (analyse, sélection, cas, comparatif, définition, FAQ, chiffres).
 *
 * Le texte de l'article est celui du générateur : il n'est jamais réécrit. Chaque gabarit ne fait que
 *  - marquer ou déplacer des blocs du corps (mêmes fonctions que l'ancien rendu : `marquerOptions`, tableau remonté…),
 *  - poser un bloc propre autour du corps (bandeau de neutralité, duel A / B, fiche « Contexte », termes liés…),
 *  - compléter le JSON-LD (ItemList, contentLocation, about, Dataset), comme l'ancien rendu.
 * Composants et fonctions SERVEUR : aucun JavaScript client. Les libellés sont écrits ici, en français, avec
 * « Axion-IA.com » (le gabarit d'avant écrivait « Axion-IA » sans « .com » dans ses phrases de neutralité).
 * Mise en forme : `public/refonte/pages/blog-gabarits.css` (blocs repris de 49-gabarits-articles, préfixe `g-`).
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { getGlossaryTermBySlug } from "@/content/glossary-extension";
import { slugify } from "@/lib/slug";
import { ROUTES } from "@/lib/routes";
import { extraireDuel, marquerCellules, remonterPremierTableau } from "@/lib/blog/comparatif";
import { ancreLibre, echapper, extrairePremierTableau, marquerOptions } from "@/lib/blog/selection";
import {
  ajouterNoeud,
  baserSurObservatoire,
  completerPrincipal,
  listeVisible,
  optionsAffichees,
  termesDefinis,
} from "@/lib/seo/gabarits-articles-jsonld";
import type { Releve } from "@/server/content-gen/blog/charger-releve";
import { analyserArticleCas, TYPE_CAS } from "@/server/content-gen/quality/controle-cas";
import { sanitizeFaqAnswer } from "@/server/content-gen/shared/faq-sanitizer";
import { buildFaqJsonLd } from "@/lib/seo";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { dateLongue } from "./commun";

/** Gabarits qui portent une mise en page propre ; « guide » et tout code inconnu retombent sur l'analyse. */
export const GABARITS_2027 = [
  "analyse",
  "selection",
  "cas",
  "comparatif",
  "definition",
  "faq",
  "chiffres",
] as const;
export type Gabarit2027 = (typeof GABARITS_2027)[number];

export function gabarit2027(code: GabaritArticle | string | null | undefined): Gabarit2027 {
  return (GABARITS_2027 as ReadonlyArray<string>).includes(code ?? "")
    ? (code as Gabarit2027)
    : "analyse";
}

/** Ce que la page sait de l'article et que les gabarits utilisent (rien n'est relu en base ici). */
export interface EntreeGabarit2027 {
  readonly code: Gabarit2027;
  readonly html: string;
  readonly sommaire: ReadonlyArray<{ anchor: string; title: string }>;
  readonly jsonLd: ReadonlyArray<Record<string, unknown>>;
  readonly titre: string;
  readonly pageUrl: string;
  readonly categorie: string;
  readonly tags: ReadonlyArray<string>;
  readonly ville: string | null;
  readonly releve: Releve | null;
  /** Questions de la FAQ à afficher (hors celles que le corps contient déjà). */
  readonly faqItems: ReadonlyArray<{ question: string; answer: string }>;
  /** Vrai : la page émet déjà son propre `FAQPage` unique. */
  readonly faqJsonLdParLaPage: boolean;
  readonly dateMaj: string;
}

export interface SortieGabarit2027 {
  readonly code: Gabarit2027;
  readonly html: string;
  readonly sommaire: ReadonlyArray<{ anchor: string; title: string }>;
  readonly jsonLd: ReadonlyArray<Record<string, unknown>>;
  /** Blocs rendus juste après « L'essentiel ». */
  readonly ouverture: ReactNode;
  /** Blocs rendus juste après le corps. */
  readonly apresCorps: ReactNode;
  /** Remplace la FAQ du bas (gabarit FAQ) ; `undefined` : la FAQ habituelle. */
  readonly faq: ReactNode | undefined;
  /** Style en ligne du conteneur (compteur du gabarit Sélection). */
  readonly total: number;
}

const SOMMAIRE_DEFINITION_MIN = 4;
const TERMES_MAX = 6;

function Neutralite({ sujet }: { sujet: "sélection" | "comparatif" }) {
  return (
    <p className="g-neutre" data-aeo="neutrality">
      <span>
        <strong>Notre méthode, en une phrase :</strong> cette{" "}
        {sujet === "sélection" ? "sélection" : "comparaison"} ne classe aucune offre d’Axion-IA.com
        et n’est financée par aucun éditeur.
      </span>
    </p>
  );
}

const sansEntree = (e: EntreeGabarit2027): SortieGabarit2027 => ({
  code: e.code,
  html: e.html,
  sommaire: e.sommaire,
  jsonLd: e.jsonLd,
  ouverture: null,
  apresCorps: null,
  faq: undefined,
  total: 0,
});

function selection(e: EntreeGabarit2027): SortieGabarit2027 {
  const bandeau = `<aside class="g-par sans" aria-labelledby="par-ou-titre"><b id="par-ou-titre">${echapper("Par où commencer ?")}</b><p>${echapper("Inutile de tout essayer : choisissez une option, testez-la sur une tâche réelle de votre équipe, puis décidez.")}</p></aside>`;
  const options = marquerOptions(e.html, { libelleSur: "sur", bandeau });
  const synthese = extrairePremierTableau(options.html);
  const ancre = ancreLibre("tableau-de-synthese", e.html, e.sommaire as never);
  const classement = listeVisible({
    pageUrl: e.pageUrl,
    ancre: "classement",
    nom: e.titre,
    elements: optionsAffichees(options.html),
  });
  // La phrase promet « aucune offre classée » : pas affichée si le corps présente Axion-IA.com comme option.
  const parleDAxion = /axion[-\s\u00a0]?ia/i.test(e.html);
  return {
    ...sansEntree(e),
    html: synthese ? synthese.reste : options.html,
    sommaire: synthese
      ? [
          ...e.sommaire.filter((i) => i.anchor !== synthese.titreRetire),
          { anchor: ancre, title: "Tableau de synthèse" },
        ]
      : e.sommaire,
    jsonLd: ajouterNoeud(e.jsonLd, classement) as SortieGabarit2027["jsonLd"],
    ouverture: parleDAxion ? null : <Neutralite sujet="sélection" />,
    total: options.total,
    apresCorps: synthese ? (
      <section id={ancre} className="g-sect" aria-labelledby={`${ancre}-titre`}>
        <h2 className="g-sect-t" id={`${ancre}-titre`}>
          Tableau de synthèse
        </h2>
        <div className="g-tab">
          <div
            className="g-tab-d"
            role="region"
            tabIndex={0}
            aria-labelledby={`${ancre}-titre`}
            dangerouslySetInnerHTML={{ __html: synthese.tableau }}
          />
        </div>
      </section>
    ) : null,
  };
}

function cas(e: EntreeGabarit2027): SortieGabarit2027 {
  const note = analyserArticleCas(e.html, TYPE_CAS).problemes.length === 0;
  return {
    ...sansEntree(e),
    jsonLd: (e.ville
      ? completerPrincipal(e.jsonLd, { contentLocation: { "@type": "Place", name: e.ville } })
      : e.jsonLd) as SortieGabarit2027["jsonLd"],
    ouverture: (
      <>
        <p className="g-tampon">Démarche concrète</p>
        <div className="g-ctx">
          <h2>Contexte</h2>
          <dl>
            <div>
              <dt>Rubrique</dt>
              <dd>{e.categorie}</dd>
            </div>
            {e.ville ? (
              <div>
                <dt>Ville</dt>
                <dd>{e.ville}</dd>
              </div>
            ) : null}
          </dl>
        </div>
        {note && e.html ? (
          <p className="g-note">
            Guide d’expert fondé sur des sources publiques citées dans le texte. Aucun client cité,
            aucune citation inventée.
          </p>
        ) : null}
      </>
    ),
  };
}

function comparatif(e: EntreeGabarit2027): SortieGabarit2027 {
  const duel = extraireDuel(e.titre);
  const extrait = e.html ? remonterPremierTableau(e.html) : null;
  let ancre = "tableau-recapitulatif";
  for (let n = 2; ; n += 1) {
    const prise =
      e.sommaire.some((i) => i.anchor === ancre) ||
      e.html.includes(`id="${ancre}"`) ||
      e.html.includes(`id="${ancre}-titre"`);
    if (!prise) break;
    ancre = `tableau-recapitulatif-${n}`;
  }
  const liste =
    duel && extrait
      ? listeVisible({
          pageUrl: e.pageUrl,
          ancre: "comparatif",
          nom: e.titre,
          elements: [{ nom: duel.a }, { nom: duel.b }],
        })
      : null;
  // Le titre du tableau resté seul dans le corps (le tableau est remonté) est retiré, avec son entrée de sommaire.
  let reste = extrait ? extrait.reste : e.html;
  let sommaireCorps = e.sommaire;
  const orphelin = /<h2\b([^>]*)>\s*tableau[^<]*<\/h2>\s*(?=<h2\b|$)/i.exec(reste);
  if (extrait && orphelin) {
    reste = reste.replace(orphelin[0], "");
    const id = /\bid\s*=\s*"([^"]+)"/i.exec(orphelin[1] ?? "")?.[1];
    if (id) sommaireCorps = sommaireCorps.filter((i) => i.anchor !== id);
  }
  return {
    ...sansEntree(e),
    html: reste,
    sommaire: extrait
      ? [{ anchor: ancre, title: "Tableau récapitulatif" }, ...sommaireCorps]
      : e.sommaire,
    jsonLd: (extrait ? ajouterNoeud(e.jsonLd, liste) : e.jsonLd) as SortieGabarit2027["jsonLd"],
    ouverture: (
      <>
        <Neutralite sujet="comparatif" />
        {duel ? (
          <div className="g-duel" role="group" aria-label="Les deux options en un coup d’œil">
            <p className="g-cote">
              <i aria-hidden="true">A</i>
              <span>{duel.a}</span>
            </p>
            <p className="g-ou" aria-hidden="true">
              ou
            </p>
            <p className="g-cote b">
              <i aria-hidden="true">B</i>
              <span>{duel.b}</span>
            </p>
          </div>
        ) : null}
        {extrait ? (
          <section id={ancre} className="g-sect" aria-labelledby={`${ancre}-titre`}>
            <h2 className="g-sect-t" id={`${ancre}-titre`}>
              Tableau récapitulatif
            </h2>
            <div className="g-tab g-tab--comparo">
              <div
                className="g-tab-d"
                role="region"
                tabIndex={0}
                aria-labelledby={`${ancre}-titre`}
                dangerouslySetInnerHTML={{ __html: marquerCellules(extrait.tableau) }}
              />
              <p className="g-tab-n">
                Grille de lecture éditoriale : à vérifier sur l’outil que vous envisagez.
              </p>
            </div>
          </section>
        ) : null}
      </>
    ),
  };
}

function definition(e: EntreeGabarit2027): SortieGabarit2027 {
  const vus = new Set<string>();
  const lies = e.tags
    .flatMap((tag) => {
      const t = getGlossaryTermBySlug(slugify(tag));
      if (!t || vus.has(t.slug)) return [];
      vus.add(t.slug);
      return [t];
    })
    .slice(0, TERMES_MAX);
  return {
    ...sansEntree(e),
    sommaire: e.sommaire.length < SOMMAIRE_DEFINITION_MIN ? [] : e.sommaire,
    jsonLd: (lies.length > 0
      ? completerPrincipal(e.jsonLd, { about: termesDefinis(e.pageUrl, "fr", lies) })
      : e.jsonLd) as SortieGabarit2027["jsonLd"],
    ouverture:
      lies.length > 0 ? (
        <nav className="g-lies" aria-label="Termes liés">
          <h2 className="g-sect-t">Termes liés</h2>
          <ul>
            {lies.map((t) => (
              <li key={t.slug}>
                <Link href={`/fr${ROUTES.glossary}/${t.slug}`} prefetch={false}>
                  {t.term}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null,
    apresCorps: (
      <p className="g-lies">
        <Link className="bl-lien" href={`/fr${ROUTES.glossary}`} prefetch={false}>
          Le glossaire complet
        </Link>
      </p>
    ),
  };
}

/** FAQ : sommaire des questions, puis cartes numérotées repliables (la première ouverte). Un seul `FAQPage`. */
function faq(e: EntreeGabarit2027): SortieGabarit2027 {
  const questions = e.faqItems
    .map((it) => {
      const propre = sanitizeFaqAnswer(it.answer);
      const question = it.question.trim();
      return propre.skip || !question
        ? null
        : {
            question,
            html: propre.html,
            texte: it.answer
              .replace(/<[^>]+>/g, " ")
              .replace(/\s+/g, " ")
              .trim(),
          };
    })
    .filter((q): q is NonNullable<typeof q> => q !== null);
  if (questions.length === 0) return sansEntree(e);
  return {
    ...sansEntree(e),
    faq: (
      <section
        className="p27-sec p27-sec--sable"
        aria-labelledby="g-faq-t"
        data-aeo="people-also-ask"
      >
        <div className="p27-in">
          <nav className="g-qs" aria-label="Toutes les questions">
            <h2 id="g-faq-t">
              {questions.length > 1 ? `Les ${questions.length} questions` : "La question"}, d’un
              coup d’œil
            </h2>
            <ol>
              {questions.map((q, i) => (
                <li key={q.question}>
                  <a href={`#q-${i + 1}`}>{q.question}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="g-qn">
            {questions.map((q, i) => (
              <details key={q.question} id={`q-${i + 1}`} open={i === 0 || undefined}>
                <summary data-faq-q>{q.question}</summary>
                <div className="r" data-faq-a dangerouslySetInnerHTML={{ __html: q.html }} />
              </details>
            ))}
          </div>
          <aside className="g-enc">
            <b>Votre question n’est pas là ?</b>
            <p>Écrivez-nous : chaque message est lu par un consultant senior.</p>
            <Link href="/fr/contact" prefetch={false}>
              Écrire un message
            </Link>
          </aside>
          {e.faqJsonLdParLaPage ? null : (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(
                  buildFaqJsonLd({
                    items: questions.map((q) => ({ question: q.question, answer: q.texte })),
                    dateModified: e.dateMaj,
                    authorId: FOUNDER_PERSON_ID,
                  }),
                ).replace(/</g, "\\u003c"),
              }}
            />
          )}
        </div>
      </section>
    ),
  };
}

const LIBELLES_CONSTATS: Record<string, string> = {
  competitors_use_ai: "pensent que leurs concurrents utilisent déjà l’IA",
  no_formal_strategy: "n’ont pas de stratégie IA formalisée",
  rgpd_concern: "sont préoccupées par la souveraineté de leurs données",
  investment_intent: "prévoient d’augmenter leur budget IA",
};
const LIBELLES_MATURITE: Record<string, string> = {
  none: "Aucune démarche",
  exploration: "Veille ou exploration",
  poc: "Premiers tests",
  production: "En production",
  scaled: "Déployée à l’échelle",
};
const pct = (n: number) => `${n}\u202f%`;

/** Chiffres : tout vient du relevé, jamais du HTML ; sans relevé, la mise en page de l'analyse. */
function chiffres(e: EntreeGabarit2027): SortieGabarit2027 {
  const r = e.releve;
  if (!r) return sansEntree(e);
  const niveaux = r.maturite.filter((m) => m.valeur in LIBELLES_MATURITE);
  return {
    ...sansEntree(e),
    jsonLd: baserSurObservatoire(e.jsonLd, e.pageUrl, "fr") as SortieGabarit2027["jsonLd"],
    ouverture: (
      <>
        <p className="g-band">
          <span>
            Données au <time dateTime={r.dateIso}>{dateLongue(r.dateIso)}</time>
          </span>
          <Link href="/fr/observatoire-ia" prefetch={false}>
            Voir l’Observatoire
          </Link>
        </p>
        {r.constats.length > 0 ? (
          <>
            <h2 className="g-bars-t">Les chiffres du relevé</h2>
            <ul className="g-big">
              {r.constats.slice(0, 3).map((k) => (
                <li key={k.cle}>
                  <b>{pct(k.pct)}</b>
                  <span>{LIBELLES_CONSTATS[k.cle]}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {niveaux.length > 0 ? (
          <>
            <h2 className="g-bars-t">Où en sont les entreprises dans l’adoption de l’IA</h2>
            <p className="g-note">Part des répondants, en pourcentage.</p>
            <ul className="g-bars" aria-label="Répartition par niveau d’adoption">
              {niveaux.map((m) => (
                <li key={m.valeur}>
                  <span className="l">
                    <span>{LIBELLES_MATURITE[m.valeur]}</span>
                    <span>{pct(m.pct)}</span>
                  </span>
                  <span className="p" aria-hidden="true">
                    <i style={{ width: `${m.pct}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </>
    ),
    apresCorps: (
      <section className="g-lire" aria-labelledby="g-lire-t">
        <h2 id="g-lire-t">Comment lire ces chiffres</h2>
        <dl>
          <div>
            <dt>Champ</dt>
            <dd>Les entreprises françaises ayant répondu à l’Observatoire.</dd>
          </div>
          <div>
            <dt>Période</dt>
            <dd>Relevé arrêté au {dateLongue(r.dateIso)}.</dd>
          </div>
          <div>
            <dt>Échantillon</dt>
            <dd>{r.total} répondants.</dd>
          </div>
        </dl>
      </section>
    ),
  };
}

/** Point d'entrée : un gabarit inconnu ou « analyse » ne change rien (l'article reste tel que la page l'a chargé). */
export function adapterGabarit2027(e: EntreeGabarit2027): SortieGabarit2027 {
  switch (e.code) {
    case "selection":
      return selection(e);
    case "cas":
      return cas(e);
    case "comparatif":
      return comparatif(e);
    case "definition":
      return definition(e);
    case "faq":
      return faq(e);
    case "chiffres":
      return chiffres(e);
    default:
      return sansEntree(e);
  }
}
