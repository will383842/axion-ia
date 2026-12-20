/**
 * Hub /fr/formations v2027 : composant SERVEUR, aucun JavaScript client. Balisage et feuille de la MAQUETTE
 * (`20-formations/maquette-formations-hub.html`, décision de Will du 19/12/2026), feuille `formations.css` sous `.p27`.
 */
import Link from "next/link";
import type { CSSProperties } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import { ECHANGE_GRATUIT, FaqMq, Fil } from "../../audit/_v2027/pieces";
import { FAQ_HUB, HUB } from "./contenu-2027";
import { grapheHub2027 } from "./jsonld-2027";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: HUB.nom, href: "/formations" },
] as const;

export function CorpsFormations2027() {
  return (
    <CadrePage2027 cle="formations">
      <FeuillePage2027 cle="formations" />
      <section className="fm-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil items={FIL} />
            <h1 className="h1" id="hero-heading">
              {"Formation IA en entreprise\u00a0: des équipes plus"}{" "}
              <span className="soul">
                <em className="acc">productives</em>
                <svg viewBox="0 0 200 14" aria-hidden="true">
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
            <p className="appui">Sur leurs propres dossiers, par métier ou par secteur.</p>
            <p className="appui-long" data-en-bref="">
              Axion-IA.com forme vos équipes à l’IA sur leurs propres dossiers : 21 formations,
              générales, par métier ou par secteur, pour 2 à 15 personnes, sur site partout en
              France ou à distance, sur devis.
            </p>
            <div className="fm-act">
              <Link href="/fr/appel?depuis=formations" className="btn-p" prefetch={false}>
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
          </div>
          <figure className="h2l-vis">
            <img
              src="/refonte/pages/formations/carte-formations.svg"
              alt=""
              aria-hidden="true"
              width="480"
              height="320"
              decoding="async"
              fetchPriority="high"
            />
            <nav className="fm-fan h2l-sur" aria-label="Les trois familles de formations">
              <a href="#generales">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />
                  </g>
                  <circle className="ac" cx="12" cy="12" r="2" />
                </svg>
                <div>
                  <b>4</b>
                  <br />
                  <span>Générales</span>
                </div>
              </a>
              <a href="#metiers">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
                    <path d="M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5" />
                  </g>
                  <circle className="ac" cx="9" cy="8" r="2" />
                </svg>
                <div>
                  <b>9</b>
                  <br />
                  <span>Métiers</span>
                </div>
              </a>
              <a href="#secteurs">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M13 3L5 14h6l-1 7 8-11h-6z" />
                  </g>
                  <circle className="ac" cx="17" cy="6" r="2" />
                </svg>
                <div>
                  <b>8</b>
                  <br />
                  <span>Secteurs</span>
                </div>
              </a>
            </nav>
          </figure>
        </div>
      </section>
      <section className="band serre" id="commencer" aria-labelledby="t-com">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-com">
              Par où <em className="acc">commencer</em> ?
            </h2>
          </div>
          <div className="fm-voie">
            <div className="fm-etape a">
              <span className="k">D’abord</span>
              <h3 className="t">
                <Link href="/fr/journee-ia" className="cov" prefetch={false}>
                  La Journée IA
                </Link>
              </h3>
              <p className="d">Audit, puis formation.</p>
              <p className="fm-mini">
                <span>Matin · audit</span>
                <span>Après-midi · formation</span>
              </p>
            </div>
            <span className="fm-fleche" aria-hidden="true">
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
            </span>
            <div className="fm-etape b">
              <span className="k">Ensuite</span>
              <h3 className="t">
                <a className="cov" href="#generales">
                  Votre formation
                </a>
              </h3>
              <p className="d">Une par besoin.</p>
            </div>
          </div>
        </div>
      </section>
      <section className="band sable serre" id="generales" aria-labelledby="t-gen">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-gen">
              Quatre formations pour <em className="acc">tous</em>
            </h2>
          </div>
          <div className="tel-c fm-grid4" tabIndex={0}>
            <div className="fm-g" style={{ "--bar": "var(--color-terracotta)" } as CSSProperties}>
              <span className="pic">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />
                  </g>
                  <circle className="ac" cx="12" cy="12" r="2" />
                </svg>
              </span>
              <span className="pill">Pour débuter</span>
              <h3 className="n">
                <Link href="/fr/formations/ia-pour-bien-commencer" className="cov" prefetch={false}>
                  IA pour bien commencer
                </Link>
              </h3>
              <p className="b">Comprendre, puis utiliser.</p>
              <span className="go" aria-hidden="true">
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
              </span>
            </div>
            <div className="fm-g" style={{ "--bar": "var(--color-pep-safran)" } as CSSProperties}>
              <span className="pic">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3" />
                  </g>
                  <circle className="ac" cx="6" cy="18" r="2" />
                </svg>
              </span>
              <span className="pill">En pratique</span>
              <h3 className="n">
                <Link
                  href="/fr/formations/ia-pour-bien-commencer-journee"
                  className="cov"
                  prefetch={false}
                >
                  IA pour bien commencer, en pratique
                </Link>
              </h3>
              <p className="b">Pratiquer sur ses tâches.</p>
              <span className="go" aria-hidden="true">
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
              </span>
            </div>
            <div className="fm-g" style={{ "--bar": "var(--color-mocha)" } as CSSProperties}>
              <span className="pic">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
                    <path d="M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5" />
                  </g>
                  <circle className="ac" cx="9" cy="8" r="2" />
                </svg>
              </span>
              <span className="pill">En équipe</span>
              <h3 className="n">
                <Link href="/fr/formations/ia-pour-les-equipes" className="cov" prefetch={false}>
                  IA pour les équipes
                </Link>
              </h3>
              <p className="b">Une pratique commune.</p>
              <span className="go" aria-hidden="true">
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
              </span>
            </div>
            <div
              className="fm-g"
              style={{ "--bar": "var(--color-terracotta-on-mocha)" } as CSSProperties}
            >
              <span className="pic">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M13 3L5 14h6l-1 7 8-11h-6z" />
                  </g>
                  <circle className="ac" cx="17" cy="6" r="2" />
                </svg>
              </span>
              <span className="pill">Automatisation</span>
              <h3 className="n">
                <Link
                  href="/fr/formations/ia-pour-l-automatisation"
                  className="cov"
                  prefetch={false}
                >
                  IA pour l’automatisation
                </Link>
              </h3>
              <p className="b">Premières automatisations.</p>
              <span className="go" aria-hidden="true">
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
              </span>
            </div>
          </div>
        </div>
      </section>
      <section className="band mocha" id="metiers" aria-labelledby="t-met">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-met">
              Une formation IA par <em className="acc">métier</em>
            </h2>
          </div>
          <ul className="fm-ronds">
            <li>
              <Link href="/fr/formations/ia-pour-les-rh" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="9" cy="8" r="3" />
                      <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
                      <path d="M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5" />
                    </g>
                    <circle className="ac" cx="9" cy="8" r="2" />
                  </svg>
                </span>
                <span className="n">RH</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-le-marketing" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 10v4h3l8 4V6L7 10zM18.5 9a4 4 0 0 1 0 6" />
                    </g>
                    <circle className="ac" cx="18.5" cy="12" r="2" />
                  </svg>
                </span>
                <span className="n">Marketing</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-les-commerciaux" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 12l5-4 4 1.5L16 8l5 4M8 8l-5 4 5 5M16 8l5 4-5 5M10 17l2 2 2-2" />
                    </g>
                    <circle className="ac" cx="12" cy="12" r="2" />
                  </svg>
                </span>
                <span className="n">Commercial</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-la-finance" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="5" y="3" width="14" height="18" rx="2" />
                      <path d="M8 7.5h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" />
                    </g>
                    <circle className="ac" cx="16" cy="16" r="2" />
                  </svg>
                </span>
                <span className="n">Finance</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-le-juridique" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 15h4" />
                      <circle cx="16" cy="17.500" r="1.800" />
                    </g>
                    <circle className="ac" cx="16" cy="17.5" r="2" />
                  </svg>
                </span>
                <span className="n">Juridique</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-la-production" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 16a8 8 0 0 1 16 0M2.5 16h19M12 8V12M9 8.8 12 7.5l3 1.3" />
                    </g>
                    <circle className="ac" cx="12" cy="5.5" r="2" />
                  </svg>
                </span>
                <span className="n">Production</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-les-achats" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 4h3l2 11h10l2-8H7" />
                      <circle cx="10" cy="19.500" r="1.200" />
                      <circle cx="17" cy="19.500" r="1.200" />
                    </g>
                    <circle className="ac" cx="12" cy="9" r="2" />
                  </svg>
                </span>
                <span className="n">Achats</span>
              </Link>
            </li>
            <li>
              <Link
                href="/fr/formations/ia-pour-la-relation-client"
                className="fm-r"
                prefetch={false}
              >
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 13v-1a7 7 0 0 1 14 0v1M5 13h2v4H5zM17 13h2v4h-2zM17 17c0 2-2 3-5 3" />
                    </g>
                    <circle className="ac" cx="12" cy="5.5" r="2" />
                  </svg>
                </span>
                <span className="n">Relation client</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-l-it" className="fm-r" prefetch={false}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <g
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="4" width="18" height="12" rx="2" />
                      <path d="M8 20h8M12 16v4" />
                    </g>
                    <circle className="ac" cx="17" cy="8" r="2" />
                  </svg>
                </span>
                <span className="n">IT</span>
              </Link>
            </li>
          </ul>
          <p className="fm-tous">
            <Link href="/fr/formations/metiers" className="btn-p clair" prefetch={false}>
              Tous les métiers{" "}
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
          </p>
        </div>
      </section>
      <section className="band safran" id="secteurs" aria-labelledby="t-sec">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-sec">
              Une formation IA par <em className="acc">secteur</em>
            </h2>
          </div>
          <ul className="fm-tags">
            <li>
              <Link href="/fr/formations/ia-pour-la-sante" className="fm-tag" prefetch={false}>
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" />
                    <path d="M9 12l2.2 2.2L15.5 10" />
                  </g>
                  <circle className="ac" cx="12" cy="3" r="2" />
                </svg>
                <span>Santé</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-le-btp" className="fm-tag" prefetch={false}>
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 16a8 8 0 0 1 16 0M2.5 16h19M12 8V12M9 8.8 12 7.5l3 1.3" />
                  </g>
                  <circle className="ac" cx="12" cy="5.5" r="2" />
                </svg>
                <span>BTP</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-l-immobilier" className="fm-tag" prefetch={false}>
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 21V4M5 4h12l-2 4 2 4H5" />
                  </g>
                  <circle className="ac" cx="17" cy="4" r="2" />
                </svg>
                <span>Immobilier</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-le-commerce" className="fm-tag" prefetch={false}>
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 4h3l2 11h10l2-8H7" />
                    <circle cx="10" cy="19.500" r="1.200" />
                    <circle cx="17" cy="19.500" r="1.200" />
                  </g>
                  <circle className="ac" cx="12" cy="9" r="2" />
                </svg>
                <span>Commerce</span>
              </Link>
            </li>
            <li>
              <Link
                href="/fr/formations/ia-pour-l-hotellerie-restauration"
                className="fm-tag"
                prefetch={false}
              >
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 0 0 4 0" />
                  </g>
                  <circle className="ac" cx="17" cy="6" r="2" />
                </svg>
                <span>Hôtellerie, restauration</span>
              </Link>
            </li>
            <li>
              <Link href="/fr/formations/ia-pour-l-industrie" className="fm-tag" prefetch={false}>
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M13 3L5 14h6l-1 7 8-11h-6z" />
                  </g>
                  <circle className="ac" cx="17" cy="6" r="2" />
                </svg>
                <span>Industrie</span>
              </Link>
            </li>
            <li>
              <Link
                href="/fr/formations/ia-pour-le-transport-logistique"
                className="fm-tag"
                prefetch={false}
              >
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
                    <circle cx="7" cy="17.500" r="1.800" />
                    <circle cx="17" cy="17.500" r="1.800" />
                  </g>
                  <circle className="ac" cx="8" cy="11" r="2" />
                </svg>
                <span>Transport, logistique</span>
              </Link>
            </li>
            <li>
              <Link
                href="/fr/formations/ia-pour-la-banque-assurance"
                className="fm-tag"
                prefetch={false}
              >
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M15.5 8.5a4.5 4.5 0 1 0 0 7M7.5 11h6M7.5 13.5h6" />
                  </g>
                  <circle className="ac" cx="17" cy="7" r="2" />
                </svg>
                <span>Banque, assurance</span>
              </Link>
            </li>
          </ul>
          <p className="fm-tous">
            <Link href="/fr/formations/secteurs" className="btn-p" prefetch={false}>
              Tous les secteurs{" "}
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
          </p>
        </div>
      </section>
      <section className="band brique" id="duree" aria-labelledby="t-dur">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-dur">
              Séminaire et <span className="nw">rendez-vous</span>{" "}
              <em className="acc">réguliers</em>
            </h2>
          </div>
          <div className="fm-duo">
            <div className="fm-d">
              <span className="big">
                50 <small>personnes</small>
              </span>
              <h3 className="n">
                <Link
                  href="/fr/formations/seminaire-ia-toute-l-entreprise-1j"
                  className="cov"
                  prefetch={false}
                >
                  Le séminaire
                </Link>
              </h3>
              <p className="d">Toute l’entreprise réunie, en présentiel. Sur devis.</p>
              <span className="go" aria-hidden="true">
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
              </span>
            </div>
            <div className="fm-d reg">
              <span className="big">Régulier</span>
              <h3 className="n">
                Le <span className="nw">rendez-vous</span> régulier
              </h3>
              <p className="d">
                Un <span className="nw">rendez-vous</span> à rythme régulier, choisi avec vous, pour
                garder le cap. Sur devis.
              </p>
              <Link href="/fr/appel?depuis=formations-regulier" className="go" prefetch={false}>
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
            </div>
          </div>
        </div>
      </section>
      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              Vos questions sur les <em className="acc">Formations IA</em>
            </h2>
          </div>
          <FaqMq plie questions={FAQ_HUB} />
          <p className="fm-maj">
            Page mise à jour le <time dateTime="2026-12-19">19 décembre 2026</time> ·{" "}
            <Link href="/fr/equipe/williams" prefetch={false}>
              Williams Jullin
            </Link>
            , fondateur d’Axion-IA.com
          </p>
        </div>
      </section>
      <section className="nuit" id="appel-final" aria-labelledby="t-fin">
        <div className="in">
          <h2 className="h2" id="t-fin">
            Des équipes plus <em className="acc">productives</em>
            {"\u00a0?"}
          </h2>
          <p className="st">Parlons-en. {ECHANGE_GRATUIT}</p>
          <div className="actions">
            <Link href="/fr/appel?depuis=formations-fin" className="btn-p clair" prefetch={false}>
              Réserver un appel{" "}
              <svg aria-hidden="true" viewBox="0 0 24 24">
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
              {"Une question\u00a0? Nous écrire"}
            </Link>
          </div>
          <nav className="liens" aria-label="Pour aller plus loin">
            <Link href="/fr/journee-ia" prefetch={false}>
              La Journée IA
            </Link>
            <Link href="/fr/tarifs" prefetch={false}>
              Les tarifs
            </Link>
            <Link href="/fr/faq/ai-act-2026" prefetch={false}>
              AI Act : former vos équipes
            </Link>
          </nav>
        </div>
        <picture>
          <source
            media="(max-width:767px)"
            srcSet="/refonte/pages/formations/nuit-m.svg"
            width="390"
            height="200"
          />
          <img
            className="fen"
            src="/refonte/pages/formations/nuit-d.svg"
            alt=""
            width="1440"
            height="300"
            loading="lazy"
            decoding="async"
          />
        </picture>
      </section>
      <JsonLd graphe={[...grapheHub2027()]} />
    </CadrePage2027>
  );
}
