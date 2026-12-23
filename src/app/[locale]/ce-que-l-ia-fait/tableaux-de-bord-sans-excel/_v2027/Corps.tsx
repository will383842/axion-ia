/**
 * Cas « Vos chiffres à jour, sans recopier Excel », corps v2027 : composant SERVEUR, aucun JavaScript client.
 * Rendu seulement si `pageNouvelle("cas-usage", locale)` (aperçu admin, ou clé à « nouvelle »).
 * Le balisage reprend la maquette (`44-cas-usage/maquette-cas-tableau-de-bord.html`, ce qui est dans `<main>`) ; la feuille est
 * `public/refonte/pages/cas-usage-tableau.css` (fichier statique, sous `.p27`). Prix, règle et micro-ligne viennent de `commun.tsx`.
 * Les contrôles que la maquette confie au script sont faits sans JavaScript : pause = case à cocher, repliables = CSS.
 */
import type { CSSProperties } from "react";
import Link from "next/link";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  CONDITION,
  MICRO_APPEL,
  MentionProduction,
  PRIX_HT,
  PRIX_HT_AFFICHE,
  REGLE_COURTE,
} from "../../_v2027/commun";
import { SpriteTableau } from "./sprite";
import { jsonLdTableauDeBord2027 } from "./jsonld-2027";

export function CorpsTableauDeBord2027() {
  return (
    <CadrePage2027 cle="cas-usage">
      <FeuillePage2027 cle="cas-usage-tableau" />
      <JsonLd graphe={jsonLdTableauDeBord2027()} />
      <SpriteTableau />
      <nav className="cu-bc" aria-label="Fil d’Ariane">
        <div className="cu-in">
          <ol>
            <li>
              <Link href="/fr" prefetch={false}>
                Accueil
              </Link>
            </li>
            <li>
              <Link href="/fr/ce-que-l-ia-fait" prefetch={false}>
                Ce que l’IA fait pour vous
              </Link>
            </li>
            <li>
              <span aria-current="page">Chiffres à jour sur une page</span>
            </li>
          </ol>
        </div>
      </nav>
      <section className="cu-hero" aria-labelledby="hero-heading">
        <div className="cu-in cu-hero__g">
          <div className="cu-hero__tx">
            <p className="cu-chip cu-d cu-tb-chip">
              <Link href="/fr/ce-que-l-ia-fait#par-fonction" prefetch={false}>
                Données et tableaux de bord
              </Link>
            </p>
            <h1 className="cu-h1" id="hero-heading">
              {"Vos chiffres à jour, sans recopier "}
              <span className="cu-acc">Excel</span>
            </h1>
            <div className="cu-bref">
              <p data-en-bref>
                {
                  "Pour les entreprises, partout en France, Axion-IA.com relie vos fichiers Excel et affiche vos chiffres à jour sur une page. Vous validez au départ les règles de calcul et le modèle de commentaire\u00a0; ensuite, la page est mise à jour depuis vos fichiers."
                }
              </p>
            </div>
            <div className="cu-act">
              <Link
                className={`cu-btn ${classeEvenementAppel("cas-tableau-de-bord")}`}
                href="/fr/appel"
                prefetch={false}
              >
                {"Réserver un appel "}
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-arrow" />
                </svg>
              </Link>
              <p className="cu-micro">{MICRO_APPEL}</p>
            </div>
          </div>
          <figure className="cu-hero__vis">
            <picture>
              <source
                media="(max-width:767px)"
                srcSet="/refonte/pages/cas-usage/hero-tableau-mobile.svg"
                width="780"
                height="720"
              />
              <img
                src="/refonte/pages/cas-usage/hero-tableau-1200.svg"
                width="1200"
                height="630"
                alt={
                  "Schéma\u00a0: plusieurs fichiers de tableur sont reliés à une page unique qui affiche des courbes, des barres, un anneau et un commentaire."
                }
                fetchPriority="high"
              />
            </picture>
          </figure>
        </div>
      </section>
      <section className="cu-sec cu-sec--sable" aria-labelledby="h-sit">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-sit">
              {"Vos chiffres sont-ils à "}
              <span className="cu-acc">jour</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-tb-tu">
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-doc" />
                </svg>
              </span>
              {"«\u00a0Final\u00a0», «\u00a0final 2\u00a0»\u00a0: lequel fait foi\u00a0?"}
            </li>
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-clock" />
                </svg>
              </span>
              Le point du lundi, recopié à la main depuis plusieurs fichiers.
            </li>
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-layers" />
                </svg>
              </span>
              Un chiffre change dans un fichier, pas dans l’autre.
            </li>
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-alert" />
                </svg>
              </span>
              Vous apprenez en fin de mois ce qui s’est passé au début.
            </li>
          </ul>
        </div>
      </section>
      <section className="cu-sec cu-mocha" aria-labelledby="h-ia">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ia">
              {"Que fait l’IA avec vos "}
              <span className="cu-acc">fichiers</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-tb-flux" aria-label="Le principe en trois temps">
            <li>
              <span className="cu-action__n" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-table" />
                </svg>
              </span>
              Lit vos fichiers et calcule les indicateurs choisis.
            </li>
            <li className="cu-tb-fl" aria-hidden="true">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-arrow" />
              </svg>
            </li>
            <li>
              <span className="cu-action__n" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-chart" />
                </svg>
              </span>
              Écrit un commentaire sous les chiffres.
            </li>
            <li className="cu-tb-fl" aria-hidden="true">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-arrow" />
              </svg>
            </li>
            <li className="cu-tb-ok">
              <span className="cu-action__n" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-check" />
                </svg>
              </span>
              Vous validez au départ les règles et le modèle de commentaire.
            </li>
          </ul>
          <details className="cu-plus cu-tb-mocha-det">
            <summary>Les cinq actions</summary>
            <div className="cu-plus__c">
              <ul className="cu-actions cu-rail">
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-table" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Lit vos fichiers existants</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" le lien entre chaque colonne et chaque indicateur."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-layers" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Rapproche ce qui s’écrit de plusieurs façons</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" la liste des regroupements proposés."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-calc" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Calcule les indicateurs choisis</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" chaque formule, écrite en français."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-chat" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Écrit un commentaire sous les chiffres</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" le modèle de commentaire, au départ, sans cause inventée."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-alert" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Signale une donnée manquante ou étrange</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" la suite\u00a0: corriger la source ou l’ignorer."}
                    </span>
                  </p>
                </li>
              </ul>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec cu-verif" aria-labelledby="h-ver">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ver">
              {"Comment fonctionne le tableau de "}
              <span className="cu-acc">bord</span>
              {"\u00a0?"}
            </h2>
          </div>
          <div className="cu-tb-vg">
            <figure
              className="cu-tb-demo"
              data-demo
              role="group"
              aria-label={
                "Démonstration animée sur des données fictives\u00a0: trois fichiers alimentent une page de chiffres"
              }
            >
              <div className="cu-tb-demo__rub">
                <span>Données fictives, démonstration</span>
                <label className="cu-tb-pause cu-pause">
                  <input className="cu-pause-in" type="checkbox" />
                  <span className="cu-pause-off">Pause</span>
                  <span className="cu-pause-reprise">Reprendre</span>
                </label>
              </div>
              <div className="cu-tb-demo__zone">
                <ul
                  className="cu-tb-fs"
                  role="list"
                  aria-label={"Trois fichiers fictifs\u00a0: commandes, encaissements, clients"}
                >
                  <li className="cu-tb-f" style={{ "--n": 0 } as CSSProperties}>
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-table" />
                    </svg>
                  </li>
                  <li className="cu-tb-f" style={{ "--n": 1 } as CSSProperties}>
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-table" />
                    </svg>
                  </li>
                  <li className="cu-tb-f" style={{ "--n": 2 } as CSSProperties}>
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-table" />
                    </svg>
                  </li>
                </ul>
                <p className="cu-tb-ar" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </p>
                <ul className="cu-tb-ts">
                  <li className="cu-tb-t" style={{ "--n": 0 } as CSSProperties}>
                    <div>
                      <p className="cu-tb-n">Commandes</p>
                      <span className="cu-pastille cu-pastille--non">Stable</span>
                    </div>
                    <svg
                      className="cu-tb-sp"
                      viewBox="0 0 100 30"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        pathLength="1"
                        d="M2 20 C16 10 30 24 48 15 S80 10 98 13"
                        fill="none"
                        stroke="var(--color-terracotta)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </li>
                  <li className="cu-tb-t" style={{ "--n": 1 } as CSSProperties}>
                    <div>
                      <p className="cu-tb-n">Encaissements</p>
                      <span className="cu-pastille cu-pastille--oui">En hausse</span>
                    </div>
                    <svg
                      className="cu-tb-sp"
                      viewBox="0 0 100 30"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        pathLength="1"
                        d="M2 26 C25 22 40 17 60 11 S85 6 98 4"
                        fill="none"
                        stroke="color-mix(in srgb, var(--color-pep-vert) 50%, var(--color-pep-vert-light))"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </li>
                  <li className="cu-tb-t" style={{ "--n": 2 } as CSSProperties}>
                    <div>
                      <p className="cu-tb-n">Retards</p>
                      <span className="cu-pastille cu-pastille--peut">À surveiller</span>
                    </div>
                    <svg
                      className="cu-tb-sp"
                      viewBox="0 0 100 30"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        pathLength="1"
                        d="M2 27 C25 23 40 16 60 11 S85 6 98 4"
                        fill="none"
                        stroke="var(--color-warning)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </li>
                </ul>
                <p className="cu-tb-co">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-chat" />
                  </svg>
                  <span>Plus de retards que la semaine dernière.</span>
                </p>
                <p className="cu-tb-v">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-check" />
                  </svg>
                  Vous validez.
                </p>
              </div>
            </figure>
            <details className="cu-plus">
              <summary>Limites</summary>
              <div className="cu-plus__c">
                <dl className="cu-meta">
                  <div>
                    <dt>Données</dt>
                    <dd>{"Fictives\u00a0: fichiers de gestion inventés"}</dd>
                  </div>
                </dl>
                <div className="cu-bilan">
                  <div className="cu-bilan__c cu-bilan__c--ok">
                    <h3 className="cu-h3">
                      <svg aria-hidden="true" focusable="false">
                        <use href="#ic-check" />
                      </svg>
                      Ce que la démonstration montre
                    </h3>
                    <p>
                      Trois fichiers fictifs, trois indicateurs calculés, un commentaire sous les
                      chiffres, puis votre validation.
                    </p>
                  </div>
                  <div className="cu-bilan__c cu-bilan__c--rep">
                    <h3 className="cu-h3">
                      <svg aria-hidden="true" focusable="false">
                        <use href="#ic-pen" />
                      </svg>
                      Ce qui peut demander une reprise
                    </h3>
                    <p>
                      {
                        "Un client écrit de deux façons\u00a0: regroupement à soumettre à votre accord. Un commentaire qui devinerait une cause\u00a0: à limiter aux chiffres."
                      }
                    </p>
                  </div>
                </div>
              </div>
            </details>
          </div>
        </div>
      </section>
      <section className="cu-sec" aria-labelledby="h-ex">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ex">
              {"À quoi ressemble un premier "}
              <span className="cu-acc">tableau</span>
              {"\u00a0?"}
            </h2>
            <p className="cu-pasclient">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-flag" />
              </svg>
              Exemple type, pas un client
            </p>
          </div>
          <div className="cu-tb-cas">
            <ol className="cu-etapes">
              <li className="cu-etape">
                <span className="cu-etape__n" aria-hidden="true"></span>
                <div className="cu-etape__c">
                  <p className="cu-etape__t">
                    {"Trois fichiers de gestion\u00a0: commandes, encaissements, clients."}
                  </p>
                </div>
              </li>
              <li className="cu-etape">
                <span className="cu-etape__n" aria-hidden="true"></span>
                <div className="cu-etape__c">
                  <p className="cu-etape__t">
                    Trois à six indicateurs, tirés de vos questions de direction.
                  </p>
                </div>
              </li>
              <li className="cu-etape">
                <span className="cu-etape__n" aria-hidden="true"></span>
                <div className="cu-etape__c">
                  <p className="cu-etape__t">
                    {
                      "L’IA bâtit la page\u00a0: une courbe par indicateur et un commentaire sous les chiffres."
                    }
                  </p>
                </div>
              </li>
              <li className="cu-etape">
                <span className="cu-etape__n" aria-hidden="true"></span>
                <div className="cu-etape__c">
                  <p className="cu-etape__t">
                    {
                      "Plus de recopie\u00a0: le temps gagné se mesure sur vos fichiers, pendant la Journée IA."
                    }
                  </p>
                </div>
              </li>
            </ol>
            <div className="cu-tb-cas__d">
              <ul className="cu-tb-av">
                <li>{"Avant, les chiffres sont recopiés\u00a0; après, ils sont à jour."}</li>
                <li>
                  {
                    "Avant, la formule est cachée\u00a0; après, un commentaire lisible l’accompagne."
                  }
                </li>
                <li>{"Avant, l’erreur arrive tard\u00a0; après, elle est signalée."}</li>
              </ul>
              <details data-ouvert-ordi className="cu-plus">
                <summary>Ce que vous gagnez</summary>
                <div className="cu-plus__c cu-tb-ex">
                  <p className="cu-txt">
                    Une vue d’ensemble sur une page et une seule version des chiffres. Le point de
                    direction est plus rapide. Les règles de calcul sont écrites, et ne reposent
                    plus sur une seule personne.
                  </p>
                  <p className="cu-txt">
                    {
                      "Vous validez au départ les règles de calcul et le modèle de commentaire\u00a0; ensuite, la page est mise à jour à partir de vos fichiers."
                    }
                  </p>
                </div>
              </details>
              <details className="cu-plus cu-tb-out">
                <summary>{"Quels outils faut-il\u00a0?"}</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    <b>Vos fichiers.</b>
                    {
                      " Tableurs, logiciel de gestion, CRM, exports\u00a0: ce que vous utilisez déjà."
                    }
                  </p>
                  <p className="cu-txt">
                    <b>Un espace de données.</b>
                    {" Une base qui rassemble les chiffres de vos fichiers."}
                  </p>
                  <p className="cu-txt">
                    <b>Un outil de tableau.</b>
                    {
                      " L’affichage des indicateurs, avec un modèle de langage qui rédige les commentaires, par exemple ChatGPT, Claude ou Mistral."
                    }
                  </p>
                </div>
              </details>
            </div>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-mocha" aria-labelledby="h-lim">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-lim">
              {"Le tableau de bord est-il "}
              <span className="cu-acc">fiable</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-tb-lim">
            <li>
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-alert" />
              </svg>
              <span>
                {"Il reflète ses données\u00a0: si un fichier est faux, le tableau l’est aussi."}
              </span>
            </li>
            <li>
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-calc" />
              </svg>
              <span>
                {
                  "Il n’est pas la comptabilité\u00a0: pour les chiffres officiels, votre comptable fait foi."
                }
              </span>
            </li>
          </ul>
          <details className="cu-plus cu-tb-mocha-det">
            <summary>Détails</summary>
            <div className="cu-plus__c cu-tb-det cu-tb-det--m">
              <p>
                <b>Il reflète ses données.</b>
                {
                  " Si un fichier est faux, le tableau l’est aussi\u00a0: d’où la validation et les alertes."
                }
              </p>
              <p>
                <b>Pas la comptabilité.</b>
                {" Pour les chiffres officiels, la référence reste votre comptable."}
              </p>
              <p>
                <b>Noms de clients.</b>
                {
                  " Un fichier de commandes en contient\u00a0: le tableau garde les colonnes utiles. "
                }
                <Link
                  className="cu-lien cu-lien--sf cu-lien--in"
                  href="/fr/sous-processeurs"
                  prefetch={false}
                >
                  Voir les sous-traitants
                </Link>
                .
              </p>
              <p>
                <b>AI Act.</b>
                {
                  " Former les personnes qui utilisent une IA au travail\u00a0: c’est l’objet de l’après-midi de la Journée IA. "
                }
                <Link
                  className="cu-lien cu-lien--sf cu-lien--in"
                  href="/fr/faq/ai-act-2026"
                  prefetch={false}
                >
                  Voir la FAQ AI Act
                </Link>
                .
              </p>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec" aria-labelledby="h-sect">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-sect">
              {"Le tableau de bord dans votre "}
              <span className="cu-acc">secteur</span>
            </h2>
          </div>
          <div className="cu-tb-sc">
            <article>
              <h3 className="cu-h3">
                <Link className="cu-tb-hl" href="/fr/secteurs/commerce_retail" prefetch={false}>
                  Commerce
                </Link>
              </h3>
              <details className="cu-plus">
                <summary>Détails</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    {
                      "Ventes par boutique ou par canal, produits qui tournent, ruptures à surveiller. Le tableau relie la caisse, la boutique en ligne et vos fichiers de commandes. Vigilance\u00a0: remises et retours sont souvent saisis différemment selon les points de vente\u00a0; un regroupement validé avec vous précède l’affichage d’une marge."
                    }
                  </p>
                </div>
              </details>
            </article>
            <article>
              <h3 className="cu-h3">
                <Link className="cu-tb-hl" href="/fr/secteurs/btp_immobilier" prefetch={false}>
                  BTP et immobilier
                </Link>
              </h3>
              <details className="cu-plus">
                <summary>Détails</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    {
                      "Avancement par chantier, achats engagés, factures à venir. Le tableau relie vos fichiers de chantier et vos exports de facturation. Vigilance\u00a0: un chantier est souvent décrit dans plusieurs fichiers par plusieurs personnes\u00a0; il faut décider quel fichier fait foi pour chaque indicateur."
                    }
                  </p>
                </div>
              </details>
            </article>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-sec--soft" aria-labelledby="h-mep">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-mep">
              {"Combien coûte un tableau de "}
              <span className="cu-acc">bord</span>
              {"\u00a0?"}
            </h2>
          </div>
          <div className="cu-tb-px">
            <div className="cu-tb-px__c cu-tb-px__c--p">
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-cal" />
                </svg>
              </span>
              <p className="cu-tb-px__t">
                <Link href="/fr/journee-ia" prefetch={false}>
                  Journée IA
                </Link>
              </p>
              <p className="cu-tb-px__prix">
                <b>{PRIX_HT_AFFICHE}</b>
              </p>
            </div>
            <div className="cu-tb-px__c">
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-chart" />
                </svg>
              </span>
              <p className="cu-tb-px__t">Mise en place</p>
              <p className="cu-tb-px__dv">Sur devis écrit, après la Journée IA</p>
            </div>
          </div>
          <p className="cu-tb-gar">
            <svg aria-hidden="true" focusable="false">
              <use href="#ic-shield" />
            </svg>
            <span>{REGLE_COURTE}</span>
          </p>
          <p className="cu-txt cu-tb-cond">
            {CONDITION}{" "}
            <Link href="/fr/conditions-generales" prefetch={false}>
              {"Conditions\u00a0: CGV art. 47"}
            </Link>
            .
          </p>
          <details className="cu-voir">
            <summary>{"Comment se fait le devis\u00a0?"}</summary>
            <div className="cu-voir__c">
              <p className="cu-txt">
                {
                  "La mise en place de ce cas se fait sur devis écrit, remis après la Journée IA, avant de commencer. Le devis varie selon le nombre de fichiers à relier, le nombre d’indicateurs et les accès à prévoir. Délai précisé au devis. "
                }
                <Link className="cu-lien" href="/fr/implementation/structuration" prefetch={false}>
                  Voir la mise en place, structuration des données
                </Link>
                .
              </p>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec" aria-labelledby="h-aut">
        <div className="cu-in">
          <nav aria-labelledby="h-aut">
            <div className="cu-tete">
              <h2 className="cu-h2" id="h-aut">
                D’autres tâches confiées à l’<span className="cu-acc">IA</span>
              </h2>
            </div>
            <div className="cu-tb-au">
              <Link
                className="cu-autre"
                href="/fr/ce-que-l-ia-fait/veille-appels-d-offres"
                prefetch={false}
              >
                <span className="cu-card__pic" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-search" />
                  </svg>
                </span>
                <h3 className="cu-h3">Veille d’appels d’offres</h3>
                <span className="cu-lien" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </span>
              </Link>
              <Link
                className="cu-autre"
                href="/fr/ce-que-l-ia-fait/trier-les-e-mails"
                prefetch={false}
              >
                <span className="cu-card__pic" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-mail" />
                  </svg>
                </span>
                <h3 className="cu-h3">E-mails triés</h3>
                <span className="cu-lien" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </span>
              </Link>
            </div>
            <details className="cu-plus">
              <summary>Bientôt</summary>
              <div className="cu-plus__c">
                <p className="cu-txt">
                  {
                    "Exemples en préparation, pas encore en ligne\u00a0: réapprovisionnement\u00a0; planning des congés\u00a0; surveillance des concurrents\u00a0; factures fournisseurs."
                  }
                </p>
              </div>
            </details>
            <p className="cu-nous">
              <Link className="cu-lien" href="/fr/ce-que-l-ia-fait" prefetch={false}>
                {"Voir tous les exemples "}
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-arrow" />
                </svg>
              </Link>
            </p>
          </nav>
        </div>
      </section>
      <section className="cu-sec cu-sec--sable" aria-labelledby="h-faq">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-faq">
              {"Vos questions sur ce tableau de "}
              <span className="cu-acc">bord</span>
            </h2>
          </div>
          <div className="cu-faq">
            <details className="cu-q" name="faq" open>
              <summary>{"Excel est-il remplacé par le tableau\u00a0?"}</summary>
              <p className="cu-q__r">
                {
                  "Non, le tableau ne remplace pas Excel\u00a0: vos fichiers restent la source et il les lit sans les modifier. Vous continuez à saisir vos chiffres dans vos tableurs. Le tableau relie ces fichiers et affiche les indicateurs choisis sur une page à jour."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>{"Qui voit mes chiffres\u00a0?"}</summary>
              <p className="cu-q__r">
                Les personnes que vous désignez voient vos chiffres dans le tableau, chacune avec
                son propre compte ; l’étendue des droits se décide avec vous. Un chiffre sensible,
                comme la paie, peut rester hors du tableau. Les accès sont décidés avec vous au
                départ, notés dans la liste des accès écrite au devis, puis modifiables à tout
                moment.
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>
                <span>
                  {"Le commentaire écrit par l’IA "}
                  <span className="cu-ins">est-il</span>
                  {" fiable\u00a0?"}
                </span>
              </summary>
              <p className="cu-q__r">
                {
                  "Le commentaire décrit ce que vos fichiers Excel montrent, sans deviner les causes. Vous validez au départ les règles de calcul et le modèle de commentaire\u00a0; ensuite, la page est mise à jour à partir de vos fichiers. Si une donnée manque, il le dit au lieu de combler le vide. Il peut se tromper, et vous gardez le dernier mot."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>{"Combien coûte ce tableau de bord\u00a0?"}</summary>
              <p className="cu-q__r">
                {"Un tableau de bord se met en place sur devis écrit, après la Journée IA à "}
                {PRIX_HT}
                {
                  ". Cette journée sert à repérer vos gains\u00a0; sa règle de remboursement et sa condition figurent dans le bloc des prix de cette page. Le devis est remis avant de commencer\u00a0: le seul prix public est celui de la Journée IA."
                }
              </p>
            </details>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-brique-sec cu-fin" aria-label="Réserver un appel">
        <div className="cu-in">
          <p className="cu-h2">Une seule version de vos chiffres, à jour.</p>
          <Link
            className={`cu-btn cu-btn--clair ${classeEvenementAppel("cas-tableau-de-bord")}`}
            href="/fr/appel"
            prefetch={false}
          >
            {"Réserver un appel "}
            <svg aria-hidden="true" focusable="false">
              <use href="#ic-arrow" />
            </svg>
          </Link>
          <p className="cu-micro">{MICRO_APPEL}</p>
          <p className="cu-micro">
            {"Une question\u00a0? "}
            <Link href="/fr/contact" prefetch={false}>
              Nous écrire
            </Link>
            .
          </p>
        </div>
      </section>
      <MentionProduction v="cu" />
    </CadrePage2027>
  );
}
