/**
 * Cas « Votre veille d’appels d’offres faite par l’IA, les bons marchés repérés à temps », corps v2027 : composant SERVEUR, aucun JavaScript client.
 * Rendu seulement si `pageNouvelle("cas-usage", locale)` (aperçu admin, ou clé à « nouvelle »).
 * Le balisage reprend la maquette (`44-cas-usage/maquette-cas-veille-appels-offres.html`, ce qui est dans `<main>`) ; la feuille est
 * `public/refonte/pages/cas-usage-veille.css` (fichier statique, sous `.p27`). Prix, règle et micro-ligne viennent de `commun.tsx`.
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
import { SpriteVeille } from "./sprite";
import { jsonLdVeilleAppelsOffres2027 } from "./jsonld-2027";

export function CorpsVeilleAppelsOffres2027() {
  return (
    <CadrePage2027 cle="cas-usage">
      <FeuillePage2027 cle="cas-usage-veille" />
      <JsonLd graphe={jsonLdVeilleAppelsOffres2027()} />
      <SpriteVeille />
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
                <span className="cu-bc__long">Ce que l’IA fait pour vous</span>
                <span className="cu-bc__court">Exemples</span>
              </Link>
            </li>
            <li>
              <span aria-current="page">Veille des appels d’offres</span>
            </li>
          </ol>
        </div>
      </nav>
      <section className="cu-hero" aria-labelledby="hero-heading">
        <div className="cu-in cu-hero__g">
          <div className="cu-hero__tx">
            <p className="cu-chip cu-d">
              <Link href="/fr/ce-que-l-ia-fait#par-fonction" prefetch={false}>
                Ventes et prospection
              </Link>
            </p>
            <h1 className="cu-h1" id="hero-heading">
              {"Votre veille d’appels d’offres faite par l’IA, "}
              <span className="cu-acc">les bons marchés repérés à temps</span>
            </h1>
            <div className="cu-bref">
              <p data-en-bref>
                {
                  "Axion-IA.com met en place, pour les entreprises partout en France, une veille\u00a0: chaque jour, elle garde les appels d’offres de votre activité. Chacun arrive avec un premier avis, à regarder ou à écarter. Vous lisez le dossier et vous décidez."
                }
              </p>
            </div>
            <div className="cu-act">
              <Link
                className={`cu-btn ${classeEvenementAppel("cas-veille-appels-offres")}`}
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
                srcSet="/refonte/pages/cas-usage/hero-veille-mobile.svg"
                width="288"
                height="250"
              />
              <source type="image/svg+xml" srcSet="/refonte/pages/cas-usage/hero-veille-1200.svg" />
              <img
                src="/refonte/pages/cas-usage/veille-appels-d-offres-1200x630.jpg"
                width="1200"
                height="630"
                alt={
                  "Schéma\u00a0: des avis publiés passent par une veille et ressortent en une note, avec pour chacun un premier avis\u00a0: à regarder ou à écarter."
                }
                fetchPriority="high"
              />
            </picture>
          </figure>
        </div>
      </section>
      <section className="cu-sec cu-ec cu-sec--sable" aria-labelledby="h-demo" id="verifie">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-demo">
              {"Que contient la note du "}
              <span className="cu-acc">matin</span>
              {"\u00a0?"}
            </h2>
          </div>
          <figure
            className="cu-demo cu-demo--l"
            id="demo"
            role="group"
            aria-label={
              "Démonstration animée, données fictives\u00a0: deux avis triés avec leur raison, puis validés par vous"
            }
          >
            <div className="cu-demo__ruban">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-info" />
              </svg>
              <span>Données fictives, démonstration</span>
              <label className="cu-demo__pause cu-pause">
                <input className="cu-pause-in" type="checkbox" />
                <span className="cu-pause-off">Pause</span>
                <span className="cu-pause-reprise">Reprendre</span>
              </label>
            </div>
            <div className="cu-demo__ecran">
              <div className="cu-demo__l" style={{ "--i": 0 } as CSSProperties}>
                <span>
                  École, lot peinture<small className="cu-demo__s">Limite dans 18 jours</small>
                </span>
                <span className="cu-demo__t">À regarder</span>
              </div>
              <div className="cu-demo__l" style={{ "--i": 1 } as CSSProperties}>
                <span>
                  Voirie, enrobés<small className="cu-demo__s">Hors métier</small>
                </span>
                <span className="cu-demo__t cu-demo__t--non">À écarter</span>
              </div>
              <div className="cu-demo__v">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-check" />
                </svg>
                {"Votre décision\u00a0: vous validez"}
              </div>
            </div>
          </figure>
        </div>
      </section>
      <section className="cu-sec cu-ec cu-mocha" aria-labelledby="h-ia">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ia">
              Que fait l’<span className="cu-acc">IA</span>
              {", que validez-vous\u00a0?"}
            </h2>
          </div>
          <ul className="cu-cc cu-cc--l cu-cc--ph">
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-search" />
                </svg>
              </span>
              <span className="cu-cc__t">
                Elle parcourt vos sources, et vous validez leur liste.
              </span>
            </li>
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-filter" />
                </svg>
              </span>
              <span className="cu-cc__t">
                Elle trie selon vos critères, que vous validez avant.
              </span>
            </li>
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-doc" />
                </svg>
              </span>
              <span className="cu-cc__t">Elle résume chaque avis, et vous lisez l’original.</span>
            </li>
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-flag" />
                </svg>
              </span>
              <span className="cu-cc__t">Elle propose un premier avis, et vous tranchez.</span>
            </li>
          </ul>
        </div>
      </section>
      <section className="cu-sec cu-ec cu-mocha" aria-labelledby="h-lim">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-lim">
              {"Quelles limites pour la "}
              <span className="cu-acc">veille</span>
              {" d’appels d’offres\u00a0?"}
            </h2>
          </div>
          <ul className="cu-cc cu-cc--l cu-cc--ph">
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-eye" />
                </svg>
              </span>
              <span className="cu-cc__t">Elle ne repère que les avis publiés.</span>
            </li>
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-shield" />
                </svg>
              </span>
              <span className="cu-cc__t">
                Le règlement européen sur l’IA (AI Act) est examiné avec vous avant.
              </span>
            </li>
          </ul>
        </div>
      </section>
      <section className="cu-sec cu-ec cu-sec--soft" aria-labelledby="h-mep">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-mep">
              {"Combien coûte la mise en "}
              <span className="cu-acc">place</span>
              {"\u00a0?"}
            </h2>
          </div>
          <div className="cu-prixc">
            <p className="cu-prixc__l">Journée IA</p>
            <p className="cu-prixc__p">
              <strong>{PRIX_HT_AFFICHE}</strong>
            </p>
            <p className="cu-prixc__r">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-shield" />
              </svg>
              {REGLE_COURTE}
            </p>
            <p className="cu-txt">
              {CONDITION}{" "}
              <Link href="/fr/conditions-generales" prefetch={false}>
                {"Conditions\u00a0: CGV art. 47"}
              </Link>
              .
            </p>
            <p className="cu-prixc__l">{"Veille\u00a0: sur devis écrit, après la Journée IA."}</p>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-ec cu-sec--blanc" aria-labelledby="h-clair">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-clair">
              {"Le détail de la "}
              <span className="cu-acc">veille</span>
            </h2>
          </div>
          <details className="cu-plus">
            <summary>Voir le détail</summary>
            <div className="cu-plus__c">
              <h3 className="cu-h3">{"Que montre la démonstration\u00a0?"}</h3>
              <p className="cu-txt">
                {
                  "Elle est fictive. Elle montre la forme de la note envoyée chaque matin\u00a0: un avis par ligne, sa raison, puis votre décision après lecture du dossier d’origine. L’avis écarté (voirie, hors métier) montre qu’un avis hors activité est mis de côté dès le premier tri."
                }
              </p>
              <h3 className="cu-h3">{"Qu’est-ce qui change au quotidien\u00a0?"}</h3>
              <p className="cu-txt">
                {
                  "Les appels d’offres sont publiés sur plusieurs sites, sous des formats différents. À la main, les suivre prend du temps\u00a0: l’essentiel est parfois en annexe, et un bon marché est repéré trop tard. Avec la veille, vous passez de plusieurs sites à une note, de tout lire à une fiche courte. Vous avez un premier avis motivé. Le tri est prêt avant votre arrivée."
                }
              </p>
              <h3 className="cu-h3">{"Qui fait quoi, de la source à la décision\u00a0?"}</h3>
              <p className="cu-txt">
                {
                  "L’IA parcourt vos sources chaque jour\u00a0: vous validez la liste des sources. Elle garde les avis de vos métiers et de vos zones\u00a0: vous validez critères et mots exclus. Elle lit chaque avis et en tire l’essentiel\u00a0: vous lisez le dossier d’origine. Elle propose un premier avis avec ses raisons\u00a0: vous tranchez. Elle vous envoie une note courte par e-mail\u00a0: vous choisissez le rythme."
                }
              </p>
              <h3 className="cu-h3">
                {"À quoi ressemble le cas fictif d’une entreprise de rénovation\u00a0?"}
              </h3>
              <p className="cu-txt">
                {
                  "Une entreprise imaginaire de rénovation, en Gironde, avec douze salariés. Vous décrivez votre activité\u00a0; l’IA écarte les avis hors métier, résume chaque avis gardé et propose un premier avis. Ici, un avis est gardé\u00a0: le lot peinture d’une école, avec une date limite dans dix-huit jours. Vous lisez la note et vous choisissez."
                }
              </p>
              <h3 className="cu-h3">{"De quoi se compose la veille\u00a0?"}</h3>
              <p className="cu-txt">
                {
                  "Des sources publiques\u00a0: les sites où les marchés sont publiés. Un assistant d’IA\u00a0: il lit, trie et résume les avis. Des alertes\u00a0: une note par e-mail, à votre rythme."
                }
              </p>
              <h3 className="cu-h3">{"Que ne fait pas la veille\u00a0?"}</h3>
              <p className="cu-txt">
                {
                  "Elle ne repère que ce qui est publié\u00a0: un marché absent de vos sources n’est pas repéré. Elle donne un avis, pas une décision\u00a0: le premier avis peut se tromper, lisez le dossier officiel. Elle n’a pas besoin que vous lui confiiez de données personnelles. Le règlement européen sur l’IA (AI Act) sera examiné avec vous avant toute mise en place."
                }
              </p>
              <h3 className="cu-h3">{"Et pour mon secteur\u00a0?"}</h3>
              <p className="cu-txt">
                <b>Bâtiment et travaux.</b>
                {
                  " Les marchés de travaux de votre zone. L’IA lit les avis de consultation (travaux, lots, délais d’exécution) et écarte ceux qui demandent des qualifications que vous n’avez pas. Un même avis peut contenir un lot pour vous et plusieurs lots hors métier\u00a0: il demande une lecture attentive. "
                }
                <Link className="cu-lien" href="/fr/secteurs/btp_immobilier" prefetch={false}>
                  Voir le secteur bâtiment et immobilier
                </Link>
              </p>
              <p className="cu-txt">
                <b>Conseil et formation.</b>
                {
                  " L’intitulé dit rarement tout. L’IA lit l’objet et le périmètre, et signale les marchés de conseil, d’étude ou de formation proches de vos domaines. Vous précisez vos thématiques\u00a0; elle propose, vous retenez."
                }
              </p>
              <h3 className="cu-h3">{"Combien coûtent la Journée IA et la veille\u00a0?"}</h3>
              <p className="cu-txt">
                {"La Journée IA coûte "}
                {PRIX_HT_AFFICHE}
                {
                  "\u00a0: audit le matin, formation l’après-midi. Sa règle de remboursement et sa condition figurent dans "
                }
                <a href="#h-mep">le bloc des prix</a>
                {
                  ". La veille se met en place sur devis écrit, après la Journée IA. Le devis dépend des sources suivies, des critères de tri et du rythme des notes. "
                }
                <Link className="cu-lien" href="/fr/journee-ia" prefetch={false}>
                  {"Voir la Journée IA "}
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </Link>{" "}
                <Link className="cu-lien" href="/fr/implementation" prefetch={false}>
                  {"Voir la mise en place de l’IA "}
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </Link>
              </p>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec cu-ec" aria-labelledby="h-autres">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-autres">
              Quels autres travaux confier à l’<span className="cu-acc">IA</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-cc cu-cc--l cu-cc--2">
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-mail" />
                </svg>
              </span>
              <Link
                className="cu-cc__t"
                href="/fr/ce-que-l-ia-fait/trier-les-e-mails"
                prefetch={false}
              >
                Trier vos e-mails
              </Link>
            </li>
            <li>
              <span className="cu-cc__p" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-chart" />
                </svg>
              </span>
              <Link
                className="cu-cc__t"
                href="/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel"
                prefetch={false}
              >
                Tableau de bord
              </Link>
            </li>
          </ul>
          <p className="cu-tous">
            <Link className="cu-lien" href="/fr/ce-que-l-ia-fait" prefetch={false}>
              {"Voir tous les exemples "}
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-arrow" />
              </svg>
            </Link>
          </p>
        </div>
      </section>
      <section className="cu-sec cu-ec cu-sec--sable" aria-labelledby="h-faq">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-faq">
              {"Vos questions sur la "}
              <span className="cu-acc">veille</span>
            </h2>
          </div>
          <div className="cu-faq">
            <details className="cu-q" name="faq" open>
              <summary>{"Quels sites la veille lit-elle\u00a0?"}</summary>
              <p className="cu-q__r">
                La veille lit les sites publics où les acheteurs publient leurs marchés, comme le
                BOAMP. Les sources à suivre sont à définir avec vous, dans votre fiche d’activité.
                Un marché publié ailleurs n’est pas repéré. Vous validez cette liste avant la mise
                en place.
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>{"L’IA candidate-t-elle à ma place\u00a0?"}</summary>
              <p className="cu-q__r">
                {
                  "Non, la veille ne candidate pas à votre place\u00a0: elle s’arrête au repérage. Elle propose un premier avis, «\u00a0à regarder\u00a0» ou «\u00a0à écarter\u00a0», avec ses raisons. Vous lisez le dossier d’origine, vous tranchez, et la candidature reste votre décision. La préparation de la réponse est un autre sujet, qui se traite à part."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>
                <span>
                  {"Quelles données "}
                  <span className="cu-ins">dois-je</span>
                  {" partager\u00a0?"}
                </span>
              </summary>
              <p className="cu-q__r">
                {
                  "Les avis publics et votre fiche d’activité suffisent en principe\u00a0: vous n’avez pas à nous confier de données personnelles. La fiche d’activité décrit votre métier, vos zones et vos mots-clés, pas des personnes ni des chiffres internes. Si vous souhaitez ajouter vos références, nous en parlons ensemble avant\u00a0: elles ne sont jamais nécessaires."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>{"Combien coûte la veille\u00a0?"}</summary>
              <p className="cu-q__r">
                {"La veille se met en place sur devis écrit, après la Journée IA, qui coûte "}
                {PRIX_HT}
                {
                  ". Ce prix ne comprend pas la veille\u00a0: son devis dépend des sources suivies, des critères de tri et du rythme des notes. Le devis est écrit avant de commencer."
                }
              </p>
            </details>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-brique-sec cu-fin" aria-labelledby="h-fin">
        <div className="cu-in">
          <p className="cu-h2" id="h-fin">
            {"Des marchés repérés à "}
            <span className="cu-acc">temps</span>
            {"\u00a0?"}
          </p>
          <Link
            className={`cu-btn cu-btn--clair ${classeEvenementAppel("cas-veille-appels-offres")}`}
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
            <Link className="cu-fin__ec" href="/fr/contact" prefetch={false}>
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
