/**
 * « Combien coûte un audit IA ? » v2027 : composant SERVEUR, aucun JavaScript client. Rendu seulement si
 * `pageNouvelle("prix-audit-ia", locale)`. Le seul prix affiché est celui de la Journée IA, lu dans `pricing.ts`.
 * Balisage et feuille de la MAQUETTE (`19-audit/maquette-prix-audit-ia.html`), feuille partagée `audit.css`, sous `.p27`.
 */
import Link from "next/link";
import type { CSSProperties } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import { Appel, EnBref, FaqMq, Fil, Maj, Nuit } from "../../audit/_v2027/pieces";
import {
  CLE_PAGE,
  DEVIS,
  DISQUE,
  EN_BREF,
  FAQ,
  FIL,
  FIN,
  PRIX_HT,
  PRIX_SEUL,
} from "./contenu-2027";
import { jsonLdPrixAuditIa2027 } from "./jsonld-2027";

export function CorpsPrixAuditIa2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="audit" />
      <section className="fm-fiche" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil items={FIL} />
            <h1 className="h1" id="hero-heading">
              Combien coûte un{" "}
              <span className="soul">
                <em className="acc">audit</em>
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
              IA ?
            </h1>
            <p className="appui">Un prix affiché ; le reste, chiffré après un premier échange.</p>
            <Appel depuis="prix-audit-ia-hero" />
            <EnBref titre="En bref" texte={EN_BREF} />
          </div>
          <figure className="h2l-vis">
            <img
              src="/refonte/pages/audit/carte-journee-ia.svg"
              alt=""
              aria-hidden="true"
              width="480"
              height="320"
              decoding="async"
              fetchPriority="high"
            />
            <div className="au-prix h2l-sur garde" role="img" aria-label={DISQUE.legende}>
              <span className="k">La Journée IA</span>
              <span className="big">{PRIX_SEUL}</span>
              <span className="ht">{DISQUE.ht}</span>
              <span className="s">Audit et formation compris</span>
            </div>
          </figure>
        </div>
      </section>
      <section className="band sable" id="devis" aria-labelledby="t-dev">
        <div className="in fm-split">
          <div>
            <div className="tete" style={{ margin: "0 0 var(--s-5)" }}>
              <h2 className="h2" id="t-dev">
                Les autres prestations, <em className="acc">chiffrées pour vous</em>
              </h2>
            </div>
            <p className="au-lead">
              Le prix dépend du nombre de services ou de sites, de la complexité, du format.
            </p>
            <nav className="fm-voisines" aria-label="Les prestations sur devis">
              <Link href="/fr/audit" prefetch={false}>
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
                L’audit approfondi
              </Link>
              <Link href="/fr/formations" prefetch={false}>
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
                Les formations
              </Link>
              <Link href="/fr/implementation" prefetch={false}>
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
                La mise en place
              </Link>
            </nav>
          </div>
          <div>
            <div className="au-echelle" role="img" aria-label={DEVIS.echelle.legende}>
              <div className="ech-fixe">
                <span className="ech-prix">{PRIX_HT}</span>
                <span className="ech-n">La Journée IA</span>
              </div>
              <div className="ech-l" style={{ "--w": "100%" } as CSSProperties}>
                <span className="ech-n">Audit approfondi</span>
                <span className="ech-trait">
                  <i className="ech-q" aria-hidden="true">
                    ?
                  </i>
                </span>
              </div>
              <div className="ech-l" style={{ "--w": "78%" } as CSSProperties}>
                <span className="ech-n">Formation</span>
                <span className="ech-trait">
                  <i className="ech-q" aria-hidden="true">
                    ?
                  </i>
                </span>
              </div>
              <div className="ech-l" style={{ "--w": "54%" } as CSSProperties}>
                <span className="ech-n">Mise en place</span>
                <span className="ech-trait">
                  <i className="ech-q" aria-hidden="true">
                    ?
                  </i>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              Questions sur <em className="acc">le prix</em>
            </h2>
          </div>
          <FaqMq questions={FAQ} />
          <p className="au-note" style={{ marginTop: "var(--s-5)" }}>
            Prix hors taxes ; la TVA au taux en vigueur s’ajoute.{" "}
            <Link href="/fr/journee-ia" prefetch={false}>
              Voir la Journée IA
            </Link>
          </p>
          <Maj />
        </div>
      </section>
      <Nuit
        titre={
          <>
            {FIN.titre.avant}
            <em className="acc">{FIN.titre.accent}</em>
            {FIN.titre.apres}
          </>
        }
        liens={FIN.liens}
        depuis="prix-audit-ia-fin"
      />
      <JsonLd graphe={[...jsonLdPrixAuditIa2027()]} />
    </CadrePage2027>
  );
}
