/**
 * Audit IA v2027 : hub et niveau (gabarit partagé par les trois adresses). La demande est dans `demande/_v2027/`
 * (route à part : son formulaire n'est pas chargé par le hub). Composants SERVEUR, aucun JavaScript client.
 * Rendu seulement si `pageNouvelle(...)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Décision de Will (19/12/2026) : la MAQUETTE fait référence (19-audit/maquette-audit-hub.html et
 * maquette-audit-niveau.html). Le balisage et les noms de classes sont ceux de la maquette ; la feuille
 * `public/refonte/pages/audit.css` est celle de la maquette, sous `.p27`. Écarts : la carte de France est la carte
 * UNIQUE du site (`CarteFranceUnique`, fiches lues dans la base) ; la maquette n'a pas de bloc « mise à jour » du JSON-LD.
 */
import Link from "next/link";
import { preload } from "react-dom";
import { Fragment, type CSSProperties } from "react";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import {
  Actions2027,
  FeuilleMaillage2027,
  Maillage2027,
} from "@/components/pages-2027/maillage/Maillage2027";
import { CLIENT_SECTORS } from "@/content/sectors";
import { termesPourOffre } from "@/content/maillage-glossaire";
import { getVillesCitablesMaillage } from "@/content/villes/core";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { lireMiniFichesCarte } from "@/lib/equipe/mini-fiche-carte";

import {
  CLE_HUB,
  CLE_NIVEAU,
  FICHE_NIVEAU,
  FIL_HUB,
  HUB,
  NIVEAUX,
  NIVEAU_COMMUN,
  ORDRE_NIVEAUX,
  PRIX_HT,
  type CleNiveau,
} from "./contenu-2027";
import { DOCS, ETAPES, GO2, SCHEMA_MARCHES, SERVICES, VOISINES } from "./icones";
import { jsonLdAuditHub2027, jsonLdAuditNiveau2027 } from "./jsonld-2027";
import { Appel, EnBref, FaqMq, Fil, Maj, Nuit } from "./pieces";

const FEUILLE = "audit";
const COULEURS_MARCHES = [
  "var(--color-terracotta-on-mocha)",
  "var(--color-terracotta)",
  "var(--color-mocha)",
];
/** « 1 490 € » : le montant lu dans `pricing.ts`, sans « HT » (la maquette le met en petit). */
const PRIX_MONTANT = PRIX_HT.replace(/\s+HT$/, "");

// ── Hub ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function CorpsAuditHub2027() {
  // « Manrope 2027 » (`@font-face` de la feuille de la page) n'est découverte qu'avec la feuille : sans ce préchargement
  // elle arrive après le premier affichage et le haut de page glisse au changement de police (CLS mesuré en local).
  // Même fichier que celui du site : aucun octet de plus. Même modèle que la page contact.
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  const { fiches } = await lireCarteCollaborateurs();
  const miniFiches = await lireMiniFichesCarte();
  return (
    <CadrePage2027 cle={CLE_HUB}>
      <FeuillePage2027 cle={FEUILLE} />
      <section className="fm-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil items={FIL_HUB} />
            <h1 className="h1" id="hero-heading">
              Audit IA en entreprise : où{" "}
              <span className="soul">
                <em className="acc">gagner</em>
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
              </span>{" "}
              du temps.
            </h1>
            <p className="appui">Les tâches que l’IA peut prendre, chiffrées.</p>
            <Appel depuis="audit-hero" />
            <EnBref titre={HUB.enBrefTitre} texte={HUB.enBref} />
          </div>
          <figure className="h2l-vis">
            <img
              src="/refonte/pages/audit/carte-audit.svg"
              alt=""
              aria-hidden="true"
              width="480"
              height="320"
              decoding="async"
              fetchPriority="high"
            />
            <div
              className="au-fiche h2l-sur"
              role="img"
              aria-label="Exemple de fiche d’opportunité : tâche, gain estimé, complexité, outil pressenti, cadre RGPD"
            >
              <span className="k">Fiche d’opportunité</span>
              <b>Une tâche de votre service</b>
              <div className="r">
                <i>Gain estimé</i>
                <span className="bar" style={{ "--w": "78%" } as CSSProperties} />
              </div>
              <div className="r">
                <i>Complexité</i>
                <span className="bar o" style={{ "--w": "34%" } as CSSProperties} />
              </div>
              <div className="r">
                <i>Outil pressenti</i>
                <span className="tag">à choisir avec vous</span>
              </div>
              <div className="r">
                <i>Cadre RGPD</i>
                <span className="tag ok">vérifié</span>
              </div>
            </div>
          </figure>
        </div>
      </section>
      <section className="band brique serre" id="commencer" aria-labelledby="t-com">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-com">
              Deux façons de <em className="acc">commencer</em> à gagner
            </h2>
          </div>
          <div className="au-portes">
            <div className="au-p a">
              <span className="big">
                {PRIX_MONTANT} <small>HT</small>
              </span>
              <h3 className="t">
                <Link href="/fr/journee-ia" className="cov" prefetch={false}>
                  La Journée IA
                </Link>
              </h3>
              <p className="d">Audit et formation, chez vous.</p>
              <span className="go2" aria-hidden="true">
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
            <div className="au-p b">
              <span className="big">Sur devis</span>
              <h3 className="t">
                <a className="cov" href="#niveaux">
                  L’audit approfondi
                </a>
              </h3>
              <p className="d">Après un échange.</p>
              <span className="go2" aria-hidden="true">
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
      <section className="band sable" id="methode" aria-labelledby="t-met">
        <div className="in fm-split">
          <div>
            <div className="tete" style={{ margin: "0 0 var(--s-5)" }}>
              <h2 className="h2" id="t-met">
                Vos gains, <em className="acc">repérés et chiffrés</em>
              </h2>
            </div>
            <p className="au-lead">Trois gestes, dans cet ordre.</p>
            <ol className="au-trio">
              <li>
                <b>1</b>Service par service
              </li>
              <li>
                <b>2</b>Par rentabilité
              </li>
              <li>
                <b>3</b>En heures et en euros
              </li>
            </ol>
          </div>
          <div>
            <svg
              className="au-ill"
              viewBox="0 0 520 330"
              role="img"
              aria-label="Des tâches classées de la plus rentable à la moins rentable : les trois premières, en orange, sont les priorités à lancer."
            >
              <rect
                x="4"
                y="4"
                width="512"
                height="322"
                rx="26"
                fill="var(--color-paper)"
                stroke="var(--color-sand-deep)"
                strokeWidth="2"
              />
              <circle cx="38" cy="48" r="13" fill="var(--color-mocha)" />
              <rect x="64" y="34" width="349" height="28" rx="14" fill="var(--color-terracotta)" />
              <circle cx="399" cy="48" r="9" fill="var(--color-pep-safran)" />
              <path
                d="M395 48l3 3 6-7"
                fill="none"
                stroke="var(--color-mocha)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="38" cy="94" r="13" fill="var(--color-mocha)" />
              <rect x="64" y="80" width="296" height="28" rx="14" fill="var(--color-terracotta)" />
              <circle cx="346" cy="94" r="9" fill="var(--color-pep-safran)" />
              <path
                d="M342 94l3 3 6-7"
                fill="none"
                stroke="var(--color-mocha)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="38" cy="140" r="13" fill="var(--color-mocha)" />
              <rect x="64" y="126" width="239" height="28" rx="14" fill="var(--color-terracotta)" />
              <circle cx="289" cy="140" r="9" fill="var(--color-pep-safran)" />
              <path
                d="M285 140l3 3 6-7"
                fill="none"
                stroke="var(--color-mocha)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="38" cy="186" r="13" fill="var(--color-hm-sable-clair)" />
              <rect
                x="64"
                y="172"
                width="167"
                height="28"
                rx="14"
                fill="var(--color-hm-sable-clair)"
              />
              <circle cx="38" cy="232" r="13" fill="var(--color-hm-sable-clair)" />
              <rect
                x="64"
                y="218"
                width="114"
                height="28"
                rx="14"
                fill="var(--color-hm-sable-clair)"
              />
              <circle cx="38" cy="278" r="13" fill="var(--color-hm-sable-clair)" />
              <rect
                x="64"
                y="264"
                width="68"
                height="28"
                rx="14"
                fill="var(--color-hm-sable-clair)"
              />
              <path
                d="M468 36v128"
                stroke="var(--color-mocha)"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M458 36h10M458 164h10"
                stroke="var(--color-mocha)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
            <ul className="au-cle" aria-hidden="true">
              <li style={{ "--c": "var(--color-terracotta)" } as CSSProperties}>
                Les trois priorités à lancer
              </li>
              <li style={{ "--c": "var(--color-hm-sable-clair)" } as CSSProperties}>
                Les suivantes
              </li>
              <li className="sens">De haut en bas : du plus au moins rentable</li>
            </ul>
          </div>
        </div>
      </section>
      <section className="band" id="niveaux" aria-labelledby="t-niv">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-niv">
              Un audit à la mesure de <em className="acc">vos enjeux</em>
            </h2>
          </div>
          <div className="au-niveaux">
            <div
              className="au-n"
              style={{ "--bar": "var(--color-terracotta)", "--h": "250px" } as CSSProperties}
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
                    <circle cx="10.500" cy="10.500" r="6" />
                    <path d="M15 15l5.5 5.5M8.5 10.5h4" />
                  </g>
                  <circle className="ac" cx="10.5" cy="10.5" r="2" />
                </svg>
              </span>
              <span className="pill">Un service</span>
              <h3 className="n">
                <Link href="/fr/audit/cible" className="cov" prefetch={false}>
                  Audit ciblé
                </Link>
              </h3>
              <p className="b">Un service passé au crible.</p>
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
              className="au-n"
              style={{ "--bar": "var(--color-mocha)", "--h": "290px" } as CSSProperties}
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
                    <path d="M4 4v16h16M8 15l3.5-4.5 3 3L19 8" />
                  </g>
                  <circle className="ac" cx="19" cy="8" r="2" />
                </svg>
              </span>
              <span className="pill">Plusieurs services</span>
              <h3 className="n">
                <Link href="/fr/audit/strategique-pme" className="cov" prefetch={false}>
                  Audit stratégique
                </Link>
              </h3>
              <p className="b">Plusieurs services, un plan.</p>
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
              className="au-n"
              style={{ "--bar": "var(--color-pep-safran)", "--h": "330px" } as CSSProperties}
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
                    <path d="M5 21V4M5 4h12l-2 4 2 4H5" />
                  </g>
                  <circle className="ac" cx="17" cy="4" r="2" />
                </svg>
              </span>
              <span className="pill">Toute l’organisation</span>
              <h3 className="n">
                <Link href="/fr/audit/strategique-eti" className="cov" prefetch={false}>
                  Audit ETI et grands groupes
                </Link>
              </h3>
              <p className="b">Plusieurs sites, des règles communes.</p>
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
      <section className="band mocha" id="remis" aria-labelledby="t-rem">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-rem">
              Ce que vous <em className="acc">recevez</em>
            </h2>
          </div>
          <ul className="au-docs">
            <li className="au-doc">
              <svg
                className="au-doc-ill"
                viewBox="0 0 240 170"
                aria-hidden="true"
                focusable="false"
              >
                <rect x="14" y="8" width="212" height="154" rx="14" fill="var(--color-paper)" />
                <circle cx="120" cy="44" r="15" fill="var(--color-mocha)" />
                <path
                  d="M120 59v20M120 79H62M120 79h58M62 79v18M120 79v18M178 79v18"
                  stroke="var(--color-mocha)"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                />
                <rect x="38" y="97" width="48" height="26" rx="8" fill="var(--color-terracotta)" />
                <rect x="96" y="97" width="48" height="26" rx="8" fill="var(--color-pep-safran)" />
                <rect
                  x="154"
                  y="97"
                  width="48"
                  height="26"
                  rx="8"
                  fill="var(--color-terracotta-on-mocha)"
                />
                <rect
                  x="38"
                  y="132"
                  width="164"
                  height="7"
                  rx="3.5"
                  fill="var(--color-hm-sable-clair)"
                />
              </svg>
              <span className="n">La carte des tâches</span>
            </li>
            <li className="au-doc">
              <svg
                className="au-doc-ill"
                viewBox="0 0 240 170"
                aria-hidden="true"
                focusable="false"
              >
                <rect x="14" y="8" width="212" height="154" rx="14" fill="var(--color-paper)" />
                <rect x="34" y="26" width="150" height="16" rx="8" fill="var(--color-terracotta)" />
                <circle cx="198" cy="34" r="7" fill="var(--color-mocha)" />
                <rect x="34" y="52" width="116" height="16" rx="8" fill="var(--color-terracotta)" />
                <circle cx="164" cy="60" r="7" fill="var(--color-mocha)" />
                <rect x="34" y="78" width="84" height="16" rx="8" fill="var(--color-pep-safran)" />
                <circle cx="132" cy="86" r="7" fill="var(--color-mocha)" />
                <rect
                  x="34"
                  y="104"
                  width="52"
                  height="16"
                  rx="8"
                  fill="var(--color-hm-sable-clair)"
                />
                <circle cx="100" cy="112" r="7" fill="var(--color-mocha)" />
                <rect
                  x="34"
                  y="130"
                  width="30"
                  height="16"
                  rx="8"
                  fill="var(--color-hm-sable-clair)"
                />
                <circle cx="78" cy="138" r="7" fill="var(--color-mocha)" />
              </svg>
              <span className="n">Le classement</span>
            </li>
            <li className="au-doc">
              <svg
                className="au-doc-ill"
                viewBox="0 0 240 170"
                aria-hidden="true"
                focusable="false"
              >
                <rect x="14" y="8" width="212" height="154" rx="14" fill="var(--color-paper)" />
                <path
                  d="M34 124h172"
                  stroke="var(--color-mocha)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx="52" cy="124" r="8" fill="var(--color-terracotta)" />
                <circle cx="104" cy="124" r="8" fill="var(--color-pep-safran)" />
                <circle cx="156" cy="124" r="8" fill="var(--color-terracotta-on-mocha)" />
                <circle cx="204" cy="124" r="8" fill="var(--color-mocha)" />
                <rect x="38" y="36" width="44" height="64" rx="8" fill="var(--color-terracotta)" />
                <rect x="92" y="54" width="44" height="46" rx="8" fill="var(--color-pep-safran)" />
                <rect
                  x="146"
                  y="70"
                  width="44"
                  height="30"
                  rx="8"
                  fill="var(--color-terracotta-on-mocha)"
                />
                <circle
                  cx="60"
                  cy="80"
                  r="11"
                  fill="none"
                  stroke="var(--color-paper)"
                  strokeWidth="4"
                />
              </svg>
              <span className="n">Le plan chiffré</span>
            </li>
          </ul>
        </div>
      </section>
      <section className="band safran serre" id="deroule" aria-labelledby="t-der">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-der">
              Du premier échange à <em className="acc">votre plan chiffré</em>
            </h2>
          </div>
          <ol className="au-etapes">
            <li className="au-e">
              <b aria-hidden="true">1</b>
              <span className="pic">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 4v-4H6a2 2 0 0 1-2-2z" />
                    <path d="M8.5 9h7M8.5 12h4" />
                  </g>
                  <circle className="ac" cx="17" cy="12" r="2" />
                </svg>
              </span>
              <span className="t">Un échange</span>
            </li>
            <li className="au-e">
              <b aria-hidden="true">2</b>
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
              <span className="t">Un devis écrit</span>
            </li>
            <li className="au-e">
              <b aria-hidden="true">3</b>
              <span className="pic">
                <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 15.5h6M9 19h3" />
                  </g>
                  <circle className="ac" cx="16" cy="5" r="2" />
                </svg>
              </span>
              <span className="t">L’audit, puis le plan</span>
            </li>
          </ol>
          <p className="au-note">Vous réglez sur devis écrit.</p>
          <p className="au-note">
            Chaque audit part de ce qui compte pour vous : un service, un projet de croissance, la
            conformité, ou vos comptes (marge, trésorerie, coûts).
          </p>
        </div>
      </section>
      <section className="band sable" id="france" aria-labelledby="t-fr">
        <div className="in fm-france">
          {fiches.length > 0 ? (
            <div className="au-carte-fr">
              <CarteFranceUnique usage="collaborateurs" fiches={fiches} miniFiches={miniFiches} />
            </div>
          ) : (
            <img
              src="/refonte/pages/audit/carte-france-fond.svg"
              alt=""
              width="1000"
              height="1215"
              loading="lazy"
            />
          )}
          <div>
            <h2 className="h2" id="t-fr">
              Partout en <em className="acc">France</em>
            </h2>
            <p className="au-lead">Sur site ou à distance, partout en France.</p>
            <p>
              <Link href="/fr/implantations" className="btn-p" prefetch={false}>
                Voir les villes{" "}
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
        </div>
      </section>
      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              Avant de <em className="acc">demander</em> un audit
            </h2>
          </div>
          <FaqMq questions={HUB.faq} />
          <Maj />
        </div>
      </section>
      <Nuit
        titre={
          <>
            Du temps rendu, des coûts <em className="acc">mieux pilotés</em> ?
          </>
        }
        liens={HUB.fin.liens}
        depuis="audit-fin"
      />
      <JsonLd graphe={[...jsonLdAuditHub2027()]} />
    </CadrePage2027>
  );
}

// ── Niveau ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const SOUL = (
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
);

export function CorpsAuditNiveau2027({ cle }: { cle: CleNiveau }) {
  const n = NIVEAUX[cle];
  const autres = ORDRE_NIVEAUX.filter((c) => c !== cle).map((c) => NIVEAUX[c]);
  const fil = [...FIL_HUB, { nom: n.nomCourt, href: n.chemin }];
  const liensFin = [
    { nom: "La Journée IA", href: "/fr/journee-ia" },
    { nom: "Demander un audit", href: n.hrefDemande },
  ];
  return (
    <CadrePage2027 cle={CLE_NIVEAU}>
      <FeuillePage2027 cle={FEUILLE} />
      <section className="fm-fiche" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil items={fil} />
            <h1 className="h1" id="hero-heading">
              {n.h1.avant}
              <span className="soul">
                <em className="acc">{n.h1.accent}</em>
                {SOUL}
              </span>
              {n.h1.apres}
            </h1>
            <p className="appui">{n.appui}</p>
            <ul className="fm-pills">
              {n.pastilles.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Appel depuis={`audit-${cle}-hero`} />
            <EnBref titre={NIVEAU_COMMUN.enBrefTitre} texte={n.enBref} />
          </div>
          <figure className="h2l-vis" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de la maquette, dimensions réservées */}
            <img
              src="/refonte/pages/audit/carte-audit.svg"
              alt=""
              width="480"
              height="320"
              decoding="async"
              fetchPriority="high"
            />
          </figure>
        </div>
      </section>

      <section className="band sable serre" id="services" aria-labelledby="t-srv">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-srv">
              {n.choix.titre.avant}
              <em className="acc">{n.choix.titre.accent}</em>
            </h2>
          </div>
          <ul className="fm-cas">
            {n.choix.elements.map((e, i) => {
              const Ico = SERVICES[i % SERVICES.length] ?? SERVICES[0];
              return (
                <li className="fm-c" key={e}>
                  <span className="pic">{Ico ? <Ico /> : null}</span>
                  <span className="n">{e}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="band mocha" id="remis" aria-labelledby="t-rem">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-rem">
              {NIVEAU_COMMUN.remisTitre.avant}
              <em className="acc">{NIVEAU_COMMUN.remisTitre.accent}</em>
            </h2>
          </div>
          <div className="au-fiche-wrap">
            <div className="au-fiche" role="img" aria-label={FICHE_NIVEAU.legende}>
              <span className="k">{FICHE_NIVEAU.k}</span>
              <b>{FICHE_NIVEAU.titre}</b>
              {HUB.fiche.lignes.map((l) => (
                <div className="r" key={l.i}>
                  <i>{l.i}</i>
                  <span
                    className={l.orange ? "bar o" : "bar"}
                    style={{ "--w": `${l.barre}%` } as CSSProperties}
                  />
                </div>
              ))}
              {HUB.fiche.tags.map((t) => (
                <div className="r" key={t.i}>
                  <i>{t.i}</i>
                  <span className={t.ok ? "tag ok" : "tag"}>{t.t}</span>
                </div>
              ))}
            </div>
            <ul className="au-mini">
              {n.remis.pieces.map((p, i) => {
                const Ico = DOCS[i] ?? DOCS[0];
                return (
                  <li className="au-doc" key={p}>
                    {Ico ? <Ico /> : null}
                    <span className="n">{p}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="fm-plus" style={{ marginTop: "var(--s-5)" }}>
            <details>
              <summary>{NIVEAU_COMMUN.detailResume}</summary>
              <dl>
                {n.remis.detail.map((d) => (
                  <Fragment key={d.terme}>
                    <dt>{d.terme}</dt>
                    <dd>{d.def}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
          </div>
        </div>
      </section>

      {n.profondeur ? (
        <section className="band" id="niveaux" aria-labelledby="t-mar">
          <div className="in fm-split">
            <div>
              <div className="tete" style={{ margin: "0 0 var(--s-5)" }}>
                <h2 className="h2" id="t-mar">
                  {n.profondeur.titre.avant}
                  <em className="acc">{n.profondeur.titre.accent}</em>
                </h2>
              </div>
              <p className="au-lead">{n.profondeur.lead}</p>
            </div>
            <div>
              {SCHEMA_MARCHES[0] ? SCHEMA_MARCHES[0]() : null}
              <ul className="au-legende">
                {n.profondeur.marches.map((m, i) => (
                  <li key={m.nom} style={{ "--c": COULEURS_MARCHES[i] } as CSSProperties}>
                    <b>{m.nom}</b> {m.texte}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      <section className="band sable serre" id="deroule" aria-labelledby="t-der">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-der">
              {n.etapes.titre.avant}
              <em className="acc">{n.etapes.titre.accent}</em>
            </h2>
          </div>
          <ol className="au-etapes">
            {n.etapes.liste.map((t, i) => {
              const Ico = ETAPES[i] ?? ETAPES[0];
              return (
                <li className="au-e" key={t}>
                  <b aria-hidden="true">{i + 1}</b>
                  <span className="pic">{Ico ? <Ico /> : null}</span>
                  <span className="t">{t}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="band brique serre" id="renvoi" aria-labelledby="t-ren">
        <div className="in fm-split">
          <div className="tete" style={{ margin: 0 }}>
            <h2 className="h2" id="t-ren">
              {NIVEAU_COMMUN.renvoi.titre.avant}
              <em className="acc">{NIVEAU_COMMUN.renvoi.titre.accent}</em>
              {"\u202f?"}
            </h2>
          </div>
          <div className="fm-etape b">
            <span className="k">{NIVEAU_COMMUN.renvoi.k}</span>
            <h3 className="t">
              <Link className="cov" href={NIVEAU_COMMUN.renvoi.href} prefetch={false}>
                {NIVEAU_COMMUN.renvoi.carte}
              </Link>
            </h3>
            <p className="d">{NIVEAU_COMMUN.renvoi.texte}</p>
            <span className="go2" aria-hidden="true">
              {GO2[0] ? GO2[0]() : null}
            </span>
          </div>
        </div>
      </section>

      {/* Une seule feuille « maillage » pour les deux blocs (elle n'est plus dédoublonnée par React). */}
      <FeuilleMaillage2027 />
      <Actions2027
        feuille={false}
        id="t-formats"
        titre={{ avant: "Choisir un ", accent: "format" }}
        actions={n.formats.map((f) => ({
          nom: f.nom,
          libelle: f.libelle,
          href: `/fr/audit/demande?objet=${encodeURIComponent(f.objet)}`,
        }))}
      />

      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              {n.faqTitre.avant}
              <em className="acc">{n.faqTitre.accent}</em>
            </h2>
          </div>
          <FaqMq questions={n.faq} />
          <div className="fm-plus" style={{ marginTop: "var(--s-3)" }}>
            <details>
              <summary>{NIVEAU_COMMUN.pourQuiResume}</summary>
              <dl>
                {n.pourQui.map((d) => (
                  <Fragment key={d.terme}>
                    <dt>{d.terme}</dt>
                    <dd>{d.def}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
          </div>
          <Maj />
        </div>
      </section>

      <section className="band serre" id="voisines" aria-labelledby="t-v">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-v">
              {NIVEAU_COMMUN.voisinesTitre.avant}
              <em className="acc">{NIVEAU_COMMUN.voisinesTitre.accent}</em>
            </h2>
          </div>
          <nav className="fm-voisines" aria-label="Autres niveaux d’audit">
            {autres.map((a, i) => {
              const Ico = VOISINES[i] ?? VOISINES[0];
              return (
                <Link key={a.chemin} href={`/fr${a.chemin}`} prefetch={false}>
                  {Ico ? <Ico /> : null}
                  {a.nomCourt}
                </Link>
              );
            })}
            <Link href={NIVEAU_COMMUN.tousLesAudits.href} prefetch={false}>
              {NIVEAU_COMMUN.tousLesAudits.nom}
            </Link>
            <Link href={NIVEAU_COMMUN.voisinesGlossaire.href} prefetch={false}>
              {NIVEAU_COMMUN.voisinesGlossaire.nom}
            </Link>
          </nav>
        </div>
      </section>

      <Maillage2027
        feuille={false}
        termes={termesPourOffre("audit", n.glossaire)}
        secteurs={CLIENT_SECTORS}
        villes={getVillesCitablesMaillage().slice(0, 48)}
      />

      <Nuit
        titre={
          <>
            {n.fin.avant}
            <em className="acc">{n.fin.accent}</em>
            {n.fin.apres}
          </>
        }
        liens={liensFin}
        depuis={`audit-${cle}-fin`}
      />
      <JsonLd graphe={[...jsonLdAuditNiveau2027(cle)]} />
    </CadrePage2027>
  );
}
