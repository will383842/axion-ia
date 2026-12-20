/**
 * Page d'ensemble « Ce que l'IA fait pour vous », corps v2027 : composant SERVEUR, aucun JavaScript client.
 * Rendu seulement si `pageNouvelle("cas-usage-hub", locale)` (aperçu admin, ou clé à « nouvelle »).
 * Le balisage reprend la maquette (`44-cas-usage/maquette-hub.html`, ce qui est dans `<main>`) ; la feuille est
 * `public/refonte/pages/cas-usage-hub.css` (fichier statique, sous `.p27`). Prix, règle et micro-ligne viennent de `commun.tsx`.
 * Les contrôles que la maquette confie au script sont faits sans JavaScript : pause = case à cocher, repliables = CSS.
 */

import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import { CONDITION, MICRO_APPEL, MentionProduction, PRIX_HT, REGLE_COURTE } from "./commun";
import { SpriteHub } from "./sprites";
import { jsonLdCasUsageHub2027 } from "./jsonld-2027";

export function CorpsCasUsageHub2027() {
  return (
    <CadrePage2027 cle="cas-usage-hub">
      <FeuillePage2027 cle="cas-usage-hub" />
      <JsonLd graphe={jsonLdCasUsageHub2027()} />
      <SpriteHub />
      <nav className="hb-ar" aria-label="Fil d’Ariane">
        <div className="in">
          <ol>
            <li>
              <Link href="/fr" prefetch={false}>
                Accueil
              </Link>
            </li>
            <li className="hb-cur">
              <span aria-current="page">Ce que l’IA fait pour vous</span>
            </li>
          </ol>
        </div>
      </nav>
      <section className="hb-hero" aria-labelledby="hero-heading">
        <div className="in hb-hero-g">
          <div className="hb-hero-tx">
            <p className="chip hb-chip-h">
              {"Exemples types "}
              <i>·</i>
              {" tâche par tâche"}
            </p>
            <h1 className="hb-h1" id="hero-heading">
              {"Ce que l’IA fait pour vous, "}
              <em className="acc">et ce que vous y gagnez</em>
            </h1>
            <div className="hb-bref-d">
              <p className="hb-bref" data-en-bref>
                {
                  "Axion-IA.com montre, sur données fictives, ce que l’IA prépare pour les entreprises, associations et collectivités partout en France\u00a0: e-mails, appels d’offres, chiffres. Vous validez avant tout envoi. Trois cas à lire, tâche par tâche."
                }
              </p>
            </div>
            <div className="hb-act" id="hb-act-haut">
              <Link className="btn-p" href="/fr/appel?depuis=ce-que-l-ia-fait" prefetch={false}>
                {"Réserver un appel "}
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                >
                  <use href="#i-arrow" />
                </svg>
              </Link>
              <p className="hb-micro">{MICRO_APPEL}</p>
            </div>
          </div>
          <div className="hb-vis">
            <img
              className="hb-vis-m"
              src="/refonte/pages/cas-usage/hero-hub-mobile.svg"
              width="340"
              height="120"
              alt=""
            />
            <img
              className="hb-vis-d"
              src="/refonte/pages/cas-usage/hero-hub.svg"
              width="520"
              height="330"
              alt={
                "Schéma\u00a0: quatre tâches préparées par l’IA (e-mails triés, appels d’offres repérés, chiffres à jour, réponses préparées), chacune à valider par vous."
              }
            />
          </div>
        </div>
      </section>
      <section className="hb-sec hb-demo" id="demonstration" aria-labelledby="t-demo">
        <div className="in">
          <h2 className="hb-h2" id="t-demo">
            {"Comment l’IA prépare-t-elle une tâche\u00a0?"}
          </h2>
          <figure
            className="hb-dm"
            role="img"
            aria-label={
              "Démonstration animée sur données fictives\u00a0: un e-mail, un appel d’offres ou un fichier de chiffres arrive, l’IA prépare une réponse, une fiche ou un tableau, puis vous validez."
            }
          >
            <div className="hb-dm-h">
              <p className="hb-fic">Données fictives, démonstration</p>
              <label className="hb-pause">
                <input className="hb-pause-in" type="checkbox" />
                <span className="cu-sr">Mettre la démonstration en pause</span>
                <svg
                  className="hb-i-p"
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                >
                  <path
                    d="M8 5v14M16 5v14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
                <svg
                  className="hb-i-l"
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                >
                  <path d="M8 5l11 7-11 7z" fill="currentColor" />
                </svg>
              </label>
            </div>
            <ol className="hb-flux">
              <li className="hb-et hb-e1 hb-grand">
                <span className="hb-sw">
                  <span className="hb-v on">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="28"
                      height="28"
                    >
                      <use href="#t-mail" />
                    </svg>
                    <span className="hb-vt">
                      <b>E-mail reçu</b>
                      <small>{"Mme Durand\u00a0: relance de la facture 2026-118"}</small>
                    </span>
                  </span>
                  <span className="hb-v">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="28"
                      height="28"
                    >
                      <use href="#t-search" />
                    </svg>
                    <span className="hb-vt">
                      <b>Appel d’offres repéré</b>
                      <small>{"Mairie de Fictiville\u00a0: fournitures de bureau"}</small>
                    </span>
                  </span>
                  <span className="hb-v">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="28"
                      height="28"
                    >
                      <use href="#t-chart" />
                    </svg>
                    <span className="hb-vt">
                      <b>Fichier reçu</b>
                      <small>{"Ventes de novembre\u00a0: 42 lignes"}</small>
                    </span>
                  </span>
                </span>
              </li>
              <li className="hb-fl" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                >
                  <use href="#i-arrow" />
                </svg>
              </li>
              <li className="hb-et hb-e2">
                <span className="hb-v on">
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="28"
                    height="28"
                  >
                    <use href="#t-bolt" />
                  </svg>
                  <span className="hb-vt">
                    <b>L’IA prépare</b>
                  </span>
                </span>
              </li>
              <li className="hb-fl" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                >
                  <use href="#i-arrow" />
                </svg>
              </li>
              <li className="hb-et hb-e3 hb-grand">
                <span className="hb-sw">
                  <span className="hb-v on">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="28"
                      height="28"
                    >
                      <use href="#t-doc" />
                    </svg>
                    <span className="hb-vt">
                      <b>Réponse prête</b>
                      <small>{"Brouillon\u00a0: rappel courtois, échéance du 15"}</small>
                    </span>
                  </span>
                  <span className="hb-v">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="28"
                      height="28"
                    >
                      <use href="#t-clip" />
                    </svg>
                    <span className="hb-vt">
                      <b>Fiche prête</b>
                      <small>{"Avis\u00a0: à regarder, réponse avant le 3 mars"}</small>
                    </span>
                  </span>
                  <span className="hb-v">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="28"
                      height="28"
                    >
                      <use href="#t-calc" />
                    </svg>
                    <span className="hb-vt">
                      <b>Tableau à jour</b>
                      <small>{"Total du mois\u00a0: 18\u00a0450\u00a0€ de ventes"}</small>
                    </span>
                  </span>
                </span>
              </li>
              <li className="hb-fl" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                >
                  <use href="#i-arrow" />
                </svg>
              </li>
              <li className="hb-et hb-e4">
                <span className="hb-v on">
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="28"
                    height="28"
                  >
                    <use href="#t-shield" />
                  </svg>
                  <span className="hb-vt">
                    <b>Vous validez</b>
                  </span>
                </span>
              </li>
            </ol>
          </figure>
          <details className="hb-lire" data-ordi>
            <summary className="hb-sum">Voir le détail</summary>
            <div className="hb-lire-c">
              <p>
                {
                  "Une tâche arrive\u00a0: un e-mail, un appel d’offres ou un fichier de chiffres. L’IA en prépare le traitement\u00a0: un brouillon de réponse, une fiche de synthèse ou un tableau à jour. Vous relisez, corrigez ou refusez, et rien ne part sans votre accord. Cette démonstration utilise des données fictives (noms, dates et montants inventés)\u00a0: elle montre le principe, pas un résultat obtenu chez un client."
                }
              </p>
            </div>
          </details>
        </div>
      </section>
      <section className="hb-sec hb-casec" id="pour-commencer" aria-labelledby="t-cas">
        <div className="in">
          <span id="par-fonction"></span>
          <h2 className="hb-h2" id="t-cas">
            {"Quelles tâches l’IA prépare-t-elle\u00a0?"}
          </h2>
          <ul className="hb-tcs">
            <li className="hb-tc">
              <span className="hb-pic grand" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="40"
                  height="40"
                >
                  <use href="#t-mail" />
                </svg>
              </span>
              <div className="hb-tc-b">
                <h3 className="hb-tc-t">
                  <Link href="/fr/ce-que-l-ia-fait/trier-les-e-mails" prefetch={false}>
                    Trier vos e-mails
                  </Link>
                </h3>
                <p className="hb-tc-r">Messages classés, brouillons prêts.</p>
              </div>
              <span className="hb-tc-f" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                >
                  <use href="#i-arrow" />
                </svg>
              </span>
            </li>
            <li className="hb-tc">
              <span className="hb-pic grand" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="40"
                  height="40"
                >
                  <use href="#t-search" />
                </svg>
              </span>
              <div className="hb-tc-b">
                <h3 className="hb-tc-t">
                  <Link href="/fr/ce-que-l-ia-fait/veille-appels-d-offres" prefetch={false}>
                    Veille des appels d’offres
                  </Link>
                </h3>
                <p className="hb-tc-r">Appels triés chaque matin.</p>
              </div>
              <span className="hb-tc-f" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                >
                  <use href="#i-arrow" />
                </svg>
              </span>
            </li>
            <li className="hb-tc">
              <span className="hb-pic grand" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="40"
                  height="40"
                >
                  <use href="#t-chart" />
                </svg>
              </span>
              <div className="hb-tc-b">
                <h3 className="hb-tc-t">
                  <Link href="/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel" prefetch={false}>
                    Chiffres à jour, sans Excel
                  </Link>
                </h3>
                <p className="hb-tc-r">Une page de chiffres commentés.</p>
              </div>
              <span className="hb-tc-f" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                >
                  <use href="#i-arrow" />
                </svg>
              </span>
            </li>
          </ul>
          <details className="hb-lire hb-lire-soon hb-lire-keep" data-ordi>
            <summary className="hb-sum">{"En préparation\u00a0: 7 exemples, 9 fonctions"}</summary>
            <div className="hb-lire-c">
              <p className="hb-soon">
                {
                  "Assistant web, factures, congés, rendez-vous, concurrents, stocks, subventions. Exemples types, écrits à partir de situations courantes\u00a0: ce ne sont pas des cas de clients."
                }
              </p>
              <p>Ces fonctions n’ont pas encore d’exemple publié. Voici ce que l’IA y préparera.</p>
              <dl className="hb-dl">
                <div>
                  <dt>Service client</dt>
                  <dd>{"Répondre plus vite, à toute heure\u00a0: un assistant sur votre site."}</dd>
                </div>
                <div>
                  <dt>Marketing et communication</dt>
                  <dd>Des contenus et des campagnes préparés, que vous relisez.</dd>
                </div>
                <div>
                  <dt>Ressources humaines</dt>
                  <dd>Plannings, congés et accueil des équipes, proposés puis validés par vous.</dd>
                </div>
                <div>
                  <dt>Production et exploitation</dt>
                  <dd>Suivi, qualité et tournées, avec des alertes à vérifier.</dd>
                </div>
                <div>
                  <dt>Communication interne</dt>
                  <dd>Informer vos équipes simplement, avec des messages prêts à relire.</dd>
                </div>
                <div>
                  <dt>Comptabilité et finance</dt>
                  <dd>
                    Factures lues, rapprochements et subventions repérées, que vous contrôlez.
                  </dd>
                </div>
                <div>
                  <dt>Juridique et conformité</dt>
                  <dd>Contrats, règles à respecter et veille, présentés pour relecture.</dd>
                </div>
                <div>
                  <dt>Achats et approvisionnement</dt>
                  <dd>Fournisseurs, commandes et stocks, avec des propositions à valider.</dd>
                </div>
                <div>
                  <dt>Veille et décisions de direction</dt>
                  <dd>Surveiller vos concurrents et votre marché, puis décider.</dd>
                </div>
              </dl>
            </div>
          </details>
        </div>
      </section>
      <section className="hb-sec hb-orgs" aria-labelledby="t-orgs">
        <div className="in">
          <h2 className="hb-h2" id="t-orgs">
            Ce que l’IA prépare selon votre organisation
          </h2>
          <details className="hb-lire" data-ordi>
            <summary className="hb-sum">Par organisation</summary>
            <div className="hb-lire-c">
              <ul className="hb-orgt">
                <li>Pour les TPE, moins d’administratif, plus de temps pour vos clients.</li>
                <li>
                  Pour les PME, des tâches qui reviennent chaque semaine, préparées pour vous.
                </li>
                <li>Pour les ETI, plusieurs équipes, des tâches communes à alléger.</li>
                <li>Pour les grands groupes, des tâches précises, validées par vos équipes.</li>
                <li>Pour les associations, plus de temps pour votre mission.</li>
                <li>Pour les collectivités, plannings, appels d’offres et accueil du public.</li>
              </ul>
            </div>
          </details>
          <p className="hb-suite">
            <Link className="lien-fl" href="/fr/contact" prefetch={false}>
              {"Décrivez-nous votre tâche "}
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </p>
        </div>
      </section>
      <section className="hb-sec mocha hb-sect" id="par-secteur" aria-labelledby="t-sect">
        <div className="in">
          <h2 className="hb-h2 hb-h2-c" id="t-sect">
            Ce que l’IA prépare dans votre secteur
          </h2>
          <ul className="hb-chips">
            <li>
              <Link className="hb-ch" href="/fr/secteurs/comptabilite-finance" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-calc" />
                  </svg>
                </span>
                <span>Comptabilité</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/btp-immobilier" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-helmet" />
                  </svg>
                </span>
                <span>BTP</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/restauration-hotellerie" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-cart" />
                  </svg>
                </span>
                <span>Restauration</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/sante-medecine" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-shield" />
                  </svg>
                </span>
                <span>Santé</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/juridique" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-contract" />
                  </svg>
                </span>
                <span>Juridique</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/commerce-retail" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-bill" />
                  </svg>
                </span>
                <span>Commerce</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/industrie-logistique" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-truck" />
                  </svg>
                </span>
                <span>Industrie</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/artisanat-services" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-pen" />
                  </svg>
                </span>
                <span>Artisanat</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/rh-recrutement" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-clip" />
                  </svg>
                </span>
                <span>RH</span>
              </Link>
            </li>
            <li>
              <Link className="hb-ch" href="/fr/secteurs/collectivites-public" prefetch={false}>
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    className=""
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                  >
                    <use href="#t-flag" />
                  </svg>
                </span>
                <span>Collectivités et secteur public</span>
              </Link>
            </li>
          </ul>
          <p className="hb-suite">
            <Link className="lien-fl" href="/fr/secteurs" prefetch={false}>
              {"Tous les secteurs "}
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </p>
        </div>
      </section>
      <section className="hb-sec hb-start" id="par-ou-commencer" aria-labelledby="t-start">
        <div className="in">
          <h2 className="hb-h2" id="t-start">
            {"Par où commencer avec l’IA\u00a0?"}
          </h2>
          <div className="hb-start-g">
            <article className="hb-j">
              <h3 className="hb-h3 hb-j-t">La Journée IA</h3>
              <p className="hb-j-p">
                <b>{PRIX_HT}</b>
              </p>
              <div className="hb-j-g">
                <span className="hb-pic" aria-hidden="true">
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="30"
                    height="30"
                  >
                    <use href="#t-shield" />
                  </svg>
                </span>
                <p className="hb-j-r">{REGLE_COURTE}</p>
              </div>
              <p className="hb-vcond">
                {CONDITION}{" "}
                <Link href="/fr/conditions-generales#article-47" prefetch={false}>
                  {"Conditions\u00a0: CGV art. 47"}
                </Link>
                .
              </p>
              <Link className="btn-p clair" href="/fr/journee-ia" prefetch={false}>
                {"Voir la Journée IA "}
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                >
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </article>
            <article className="hb-mep">
              <h3 className="hb-h3 hb-mep-t">Mise en place</h3>
              <p className="hb-mep-p">
                <b>Sur devis écrit</b>, après la Journée IA.
              </p>
            </article>
            <details className="hb-lire hb-lire-aut" data-ordi>
              <summary className="hb-sum">Aller plus loin</summary>
              <div className="hb-aut-g">
                <article className="hb-aut">
                  <span className="hb-pic" aria-hidden="true">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="26"
                      height="26"
                    >
                      <use href="#i-calc" />
                    </svg>
                  </span>
                  <div>
                    <h3 className="hb-h3">
                      <Link href="/fr/roi" prefetch={false}>
                        Simulateur de gains
                      </Link>
                    </h3>
                    <p className="hb-d">Le temps que vous pourriez récupérer.</p>
                  </div>
                </article>
                <article className="hb-aut">
                  <span className="hb-pic" aria-hidden="true">
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 24 24"
                      width="26"
                      height="26"
                    >
                      <use href="#i-book" />
                    </svg>
                  </span>
                  <div>
                    <h3 className="hb-h3">
                      <Link href="/fr/guide-ia" prefetch={false}>
                        Guide IA entreprise
                      </Link>
                    </h3>
                    <p className="hb-d">Par où commencer, étape par étape.</p>
                  </div>
                </article>
              </div>
            </details>
          </div>
        </div>
      </section>
      <section className="hb-sec faq hb-faq" id="questions" aria-labelledby="t-faq">
        <div className="in hb-faq-g">
          <h2 className="hb-h2" id="t-faq">
            Questions sur les tâches confiées à l’IA
          </h2>
          <div className="qs">
            <details name="faq-hub" open>
              <summary>
                <span className="hb-qn" aria-hidden="true"></span>
                <span className="hb-qt">{"Que fait l’IA pour mon entreprise\u00a0?"}</span>
              </summary>
              <div className="reponse">
                <p>
                  {
                    "Pour votre entreprise, l’IA prépare des tâches précises\u00a0: un brouillon de réponse, une fiche de synthèse ou un tableau à jour. Vous relisez, corrigez ou refusez, et rien ne part sans votre accord. Trois exemples types, sur données fictives, le montrent."
                  }
                </p>
              </div>
            </details>
            <details name="faq-hub">
              <summary>
                <span className="hb-qn" aria-hidden="true"></span>
                <span className="hb-qt">{"Ces exemples sont-ils réels\u00a0?"}</span>
              </summary>
              <div className="reponse">
                <p>
                  Non, ce sont des exemples types, écrits à partir de situations courantes, avec des
                  données fictives annoncées comme telles. Les noms, comme la facture 2026-118 ou la
                  mairie de Fictiville, sont inventés. Aucun témoignage n’est inventé, et un exemple
                  n’est jamais une promesse de résultat chez vous.
                </p>
              </div>
            </details>
            <details name="faq-hub">
              <summary>
                <span className="hb-qn" aria-hidden="true"></span>
                <span className="hb-qt">{"L’IA décide-t-elle à ma place\u00a0?"}</span>
              </summary>
              <div className="reponse">
                <p>
                  {
                    "Non, l’IA ne décide pas à votre place\u00a0: elle prépare, vous validez. Un brouillon, une fiche ou un tableau vous est présenté, et rien ne part sans votre accord. Vous pouvez corriger, refuser ou demander une autre version. Les décisions, les envois et les engagements restent toujours les vôtres."
                  }
                </p>
              </div>
            </details>
            <details name="faq-hub">
              <summary>
                <span className="hb-qn" aria-hidden="true"></span>
                <span className="hb-qt">{"Combien coûte la mise en place\u00a0?"}</span>
              </summary>
              <div className="reponse">
                <p>
                  {"La mise en place de l’IA commence par la Journée IA, à "}
                  {PRIX_HT}
                  {
                    ". Sa règle de remboursement et sa condition figurent dans le bloc «\u00a0Par où commencer\u00a0» de cette page. Chaque tâche est ensuite mise en place sur devis écrit, selon vos outils, le volume traité et vos règles de validation. Voir les "
                  }
                  <Link href="/fr/tarifs" prefetch={false}>
                    tarifs
                  </Link>
                  .
                </p>
              </div>
            </details>
          </div>
        </div>
      </section>
      <section className="hb-sec brique hb-appel" id="appel" aria-labelledby="t-appel">
        <div className="in hb-appel-i">
          <h2 className="hb-h2 hb-h2-c" id="t-appel">
            Parlons de votre tâche
          </h2>
          <p className="hb-gain">L’IA prépare, vous validez.</p>
          <Link className="btn-p clair" href="/fr/appel?depuis=ce-que-l-ia-fait" prefetch={false}>
            {"Réserver un appel "}
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20">
              <use href="#i-arrow" />
            </svg>
          </Link>
          <p className="micro">{MICRO_APPEL}</p>
          <p className="hb-nous">
            {"Une question\u00a0? "}
            <Link href="/fr/contact" prefetch={false}>
              Nous écrire
            </Link>
            .
          </p>
        </div>
      </section>
      <MentionProduction v="hb" />
    </CadrePage2027>
  );
}
