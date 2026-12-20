/**
 * Coaching IA v2027 (/fr/un-a-un) : composant SERVEUR, aucun JavaScript client. Balisage et feuille de la MAQUETTE
 * (`21-coaching/maquette-coaching.html`, décision de Will du 19/12/2026), feuille `coaching.css` sous `.p27`.
 * La carte de France est la carte partagée `CarteFranceUnique` (membres publiés seulement) ; sans fiche publiée,
 * l'image de la maquette tient sa place.
 */
import Link from "next/link";
import type { CSSProperties } from "react";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";

import { ECHANGE_GRATUIT, FaqMq } from "../../audit/_v2027/pieces";
import { CLE_PAGE, FAQ_VISIBLES, FIL, PRIX_JOURNEE_HT } from "./contenu-2027";
import { jsonLdCoaching2027 } from "./jsonld-2027";

export async function CorpsCoaching2027() {
  const { fiches } = await lireCarteCollaborateurs();

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <section className="hero c-hero" aria-labelledby="hero-heading">
        <div className="in c-grid">
          <div className="c-txt">
            <FilAriane items={FIL} classe="fil" />
            <h1 className="h1 c-h1" id="hero-heading">
              {"Coaching IA\u00a0: en une journée, vos tâches"}{" "}
              <span className="soul">
                <em className="acc">allégées</em>
                <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M3 9C30 3 60 12 100 6S170 4 197 8"
                    fill="none"
                    stroke="var(--color-pep-braise)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
              .
            </h1>
            <div className="hero-act">
              <Link
                href="/fr/appel?depuis=coaching-hero"
                className="btn-p plausible-event-name=Appel+clic"
                prefetch={false}
              >
                Réserver un appel{" "}
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
              <p className="micro">{ECHANGE_GRATUIT}</p>
            </div>
            <details className="plie pl-bref">
              <summary className="s-bt">En bref</summary>
              <p className="bref reponse" data-en-bref="">
                Le Coaching IA d’Axion-IA.com est une journée de travail en tête-à-tête avec un
                expert, pour un dirigeant ou un collaborateur, sur ses vraies tâches, chez vous ou à
                distance. Elle donne un livrable écrit à son nom. Sur devis.
              </p>
            </details>
          </div>
          <figure className="c-vis h2l-vis" aria-hidden="true">
            <img
              src="/refonte/pages/coaching/carte-coaching-ia.svg"
              alt=""
              width="480"
              height="320"
              decoding="async"
              fetchPriority="high"
            />
          </figure>
        </div>
      </section>
      <section className="band mocha profils" id="profils" aria-labelledby="t-profils">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-profils">
              {"Dirigeant ou collaborateur\u00a0:"} <em className="acc">du temps rendu</em>
            </h2>
          </div>
          <div className="duo-cartes">
            <article className="pf pf-d" data-anime="">
              <h3>Le dirigeant</h3>
              <div className="ag" aria-hidden="true">
                <span>L</span>
                <span>M</span>
                <span>M</span>
                <span>J</span>
                <span>V</span>
                <i className="a m" />
                <i className="a r" />
                <i className="a m" />
                <i className="a ia" />
                <i className="a r" />
                <i className="a r" />
                <i className="a ia" />
                <i className="a m" />
                <i className="a m" />
                <i className="a ia" />
              </div>
              <p className="pf-l">Il repart avec une note de cadrage.</p>
            </article>
            <article className="pf pf-c" data-anime="">
              <h3>Le collaborateur clé</h3>
              <div className="ag" aria-hidden="true">
                <span>L</span>
                <span>M</span>
                <span>M</span>
                <span>J</span>
                <span>V</span>
                <i className="a t" />
                <i className="a ia" />
                <i className="a t" />
                <i className="a ia" />
                <i className="a t" />
                <i className="a ia" />
                <i className="a t" />
                <i className="a ia" />
                <i className="a ia" />
                <i className="a t" />
              </div>
              <p className="pf-l">Il repart avec un cahier de consignes.</p>
              <Link
                href="/fr/interventions/coaching-decouverte"
                className="lien-fl"
                prefetch={false}
              >
                Le format collaborateur{" "}
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </article>
          </div>
          <p className="legende-ag" aria-hidden="true">
            <i className="a ia" /> tâche préparée par l’IA
          </p>
        </div>
      </section>
      <section className="band deroule" id="deroule" aria-labelledby="t-deroule">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-deroule">
              Quatre temps pour <em className="acc">reprendre la main</em>
            </h2>
          </div>
          <ol className="tel-c etapes" data-anime="" tabIndex={0}>
            <li className="etape" style={{ "--k": "0" } as CSSProperties}>
              <span className="jal" aria-hidden="true">
                1
              </span>
              <h3>On prépare</h3>
              <p>Votre poste, vos outils.</p>
            </li>
            <li className="etape" style={{ "--k": "1" } as CSSProperties}>
              <span className="jal" aria-hidden="true">
                2
              </span>
              <h3>On choisit</h3>
              <p>Un échange, en visio ou par téléphone, pour choisir les dossiers.</p>
            </li>
            <li className="etape" style={{ "--k": "2" } as CSSProperties}>
              <span className="jal" aria-hidden="true">
                3
              </span>
              <h3>On travaille</h3>
              <p>Une journée à deux, sur du réel.</p>
            </li>
            <li className="etape dern" style={{ "--k": "3" } as CSSProperties}>
              <span className="jal" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path
                    d="M5 12.5l4.5 4.5L19 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <h3>Vous recevez</h3>
              <p>Un livrable écrit.</p>
            </li>
          </ol>
        </div>
      </section>
      <section className="band peche recoit" id="livrable" aria-labelledby="t-livrable">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-livrable">
              Ce que le Coaching IA vous <em className="acc">remet</em>
            </h2>
          </div>
          <div className="docs">
            <figure className="doc d1" data-anime="">
              <figcaption>
                <span className="tag">Dirigeant</span>
                <b>Note de cadrage</b>
              </figcaption>
              <div
                className="bars"
                role="img"
                aria-label="Exemple : cinq leviers classés du plus fort au plus faible impact"
              >
                <i style={{ "--w": "96%" } as CSSProperties}>
                  <span>Veille</span>
                </i>
                <i style={{ "--w": "78%" } as CSSProperties}>
                  <span>Appels d’offres</span>
                </i>
                <i style={{ "--w": "61%" } as CSSProperties}>
                  <span>Planning</span>
                </i>
                <i style={{ "--w": "46%" } as CSSProperties}>
                  <span>Stocks</span>
                </i>
                <i style={{ "--w": "34%" } as CSSProperties}>
                  <span>E-mails</span>
                </i>
              </div>
              <p className="lg">Exemple de leviers, classés.</p>
            </figure>
            <figure className="doc d2" data-anime="">
              <figcaption>
                <span className="tag">Collaborateur</span>
                <b>Cahier de consignes</b>
              </figcaption>
              <ul className="coches">
                <li>
                  <span>Trier les e-mails</span>
                </li>
                <li>
                  <span>Préparer les réunions</span>
                </li>
                <li>
                  <span>Suivre les commandes</span>
                </li>
              </ul>
              <p className="lg">Exemple de méthodes, testées sur vos dossiers.</p>
            </figure>
          </div>
        </div>
      </section>
      <section className="band sable choix" id="choix" aria-labelledby="t-choix">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-choix">
              Une personne, ou toute l’<em className="acc">équipe</em> ?
            </h2>
          </div>
          <div className="tel-c cmp" tabIndex={0}>
            <article className="cm cm-ici">
              <span className="ici">Cette page</span>
              <span className="pts un" aria-hidden="true">
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
              </span>
              <h3>Coaching IA</h3>
              <p className="qui">1 personne</p>
              <p className="pr">Sur devis</p>
            </article>
            <article className="cm">
              <span className="ici vide">{"\u00a0"}</span>
              <span className="pts quinze" aria-hidden="true">
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
              </span>
              <h3>La Journée IA</h3>
              <p className="qui">Jusqu’à 15 personnes</p>
              <p className="pr">{PRIX_JOURNEE_HT}</p>
              <Link href="/fr/journee-ia" className="lien-fl" prefetch={false}>
                Voir la Journée IA{" "}
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </article>
            <article className="cm">
              <span className="ici vide">{"\u00a0"}</span>
              <span className="pts groupe" aria-hidden="true">
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
                <svg viewBox="0 0 20 28" aria-hidden="true" focusable="false">
                  <circle cx="10" cy="7" r="6" />
                  <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
                </svg>
              </span>
              <h3>La formation</h3>
              <p className="qui">Un groupe</p>
              <p className="pr">Sur devis</p>
              <Link href="/fr/formations" className="lien-fl" prefetch={false}>
                Voir les formations{" "}
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </article>
          </div>
        </div>
      </section>
      <section className="band brique regulier" id="regulier" aria-labelledby="t-regulier">
        <div className="in c-flex">
          <div>
            <h2 className="h2" id="t-regulier">
              {"Pour durer\u00a0: le Coaching IA"} <em className="acc">régulier</em>
            </h2>
            <p className="st">Un rendez-vous qui revient, sur devis.</p>
            <Link
              href="/fr/contact"
              className="lien-f"
              style={{
                color: "inherit",
                display: "inline-flex",
                alignItems: "center",
                minHeight: "44px",
              }}
              prefetch={false}
            >
              Nous écrire
            </Link>
          </div>
          <div className="calw">
            <div className="cal" aria-hidden="true">
              <b>L</b>
              <b>M</b>
              <b>M</b>
              <b>J</b>
              <b>V</b>
              <b>S</b>
              <b>D</b>
              <i className="" />
              <i className="" />
              <i className="on" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="on" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="on" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="on" />
              <i className="" />
              <i className="" />
              <i className="" />
              <i className="" />
            </div>
            <p className="cal-l" aria-hidden="true">
              <i className="on" /> un rendez-vous
            </p>
          </div>
        </div>
      </section>
      <section className="band partout" id="partout" aria-labelledby="t-partout">
        <div className="in c-flex r">
          <div className="carte-c">
            {fiches.length > 0 ? (
              <CarteFranceUnique usage="collaborateurs" fiches={fiches} />
            ) : (
              <img
                src="/refonte/pages/coaching/carte-unique-axion.svg"
                alt="Carte de France des personnes d’Axion-IA.com"
                width="1000"
                height="1215"
                loading="lazy"
                decoding="async"
              />
            )}
          </div>
          <div>
            <h2 className="h2" id="t-partout">
              Partout en France, ou à <em className="acc">distance</em>
            </h2>
            <p className="st2">Chez vous ou en visio.</p>
            <Link href="/fr/implantations" className="lien-fl" prefetch={false}>
              Toutes nos régions{" "}
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                <path
                  d="M5 12h14M13 6l6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </div>
        </div>
      </section>
      <section className="band faq" id="faq" aria-labelledby="t-faq">
        <div className="in b12-g">
          <div className="b12-t">
            <h2 className="h2 large" id="t-faq">
              Vos questions sur le Coaching <em className="acc">IA</em>
            </h2>
            <p className="maj">
              Mise à jour le <time dateTime="2026-12-19">19 décembre 2026</time>
            </p>
          </div>
          <div className="b12-l">
            <FaqMq plie jsonLd={false} variante="qs" questions={FAQ_VISIBLES} />
          </div>
        </div>
      </section>
      <section className="nuit fin-c" id="appel-final" aria-labelledby="t-final">
        <div className="in c-flex" data-anime="">
          <div className="fc-t">
            <h2 className="h2" id="t-final">
              Quelle tâche allégeons-nous en <em className="acc">premier</em> ?
            </h2>
            <div className="actions">
              <Link href="/fr/appel?depuis=coaching-fin" className="btn-p" prefetch={false}>
                Réserver un appel{" "}
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
              <Link href="/fr/contact" className="l lien-f" prefetch={false}>
                Nous écrire
              </Link>
            </div>
          </div>
          <div className="taches" aria-hidden="true">
            <p>
              <i className="ck on" />
              <span>Factures</span>
            </p>
            <p>
              <i className="ck" />
              <span>Planning</span>
            </p>
            <p>
              <i className="ck" />
              <span>Veille</span>
            </p>
          </div>
        </div>
        <picture>
          <source
            media="(max-width:767px)"
            srcSet="/refonte/pages/coaching/nuit-m.svg"
            width="390"
            height="200"
          />
          <img
            className="fen"
            src="/refonte/pages/coaching/nuit-d.svg"
            alt=""
            width="1440"
            height="300"
            loading="lazy"
            decoding="async"
          />
        </picture>
      </section>
      <JsonLd graphe={jsonLdCoaching2027()} />
    </CadrePage2027>
  );
}
