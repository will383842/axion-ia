/**
 * Audit IA v2027, page de demande : composant SERVEUR, aucun JavaScript client nouveau. Le formulaire est le composant
 * EXISTANT `UnifiedContactForm` (déjà chargé par l'ancienne page de cette route) : mêmes champs, même Server Action,
 * aucune modification d'action (la maquette l'annonce : « à l'implantation, le composant existant »). Balisage et
 * feuille de la MAQUETTE, feuille partagée `public/refonte/pages/audit.css`, sous `.p27`.
 */
import Link from "next/link";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import type { ReactNode } from "react";

import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import { CHEMIN_DEMANDE, CLE_DEMANDE, DEMANDE, FIL_HUB } from "../../_v2027/contenu-2027";
import { EnBref, FaqMq, Fil, Maj, Nuit } from "../../_v2027/pieces";
import { jsonLdAuditDemande2027 } from "./jsonld-2027";
import { SixQuestions } from "./visuel";

export function CorpsAuditDemande2027(): ReactNode {
  const fil = [...FIL_HUB, { nom: "Demande", href: CHEMIN_DEMANDE }];
  return (
    <CadrePage2027 cle={CLE_DEMANDE}>
      <FeuillePage2027 cle="audit" />
      <FeuillePage2027 cle="audit-demande" />
      <section className="fm-fiche au-dem" aria-labelledby="hero-heading">
        <div className="in">
          <div className="ad-t">
            <Fil items={fil} />
            <h1 className="h1" id="hero-heading">
              {"Votre audit IA\u202f:"}{" "}
              <span className="soul">
                <em className="acc">dites-nous ce que vous voulez gagner</em>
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
            </h1>
            <SixQuestions />
            <p className="appui">Six questions, et un spécialiste vous répond.</p>
            <EnBref titre="En bref" texte={DEMANDE.enBref} />
          </div>
          <div className="au-carte">
            <h2 className="h2 petit" id="t-form">
              Votre demande, en six questions
            </h2>
            <UnifiedContactForm
              defaultType="audit"
              lockType
              advancedOpenByDefault
              source={CHEMIN_DEMANDE}
            />
            <p className="micro">
              Vos coordonnées servent uniquement à vous répondre. Rien à payer en ligne.
            </p>
          </div>
        </div>
      </section>
      <section className="band sable serre" id="alternative" aria-labelledby="t-alt">
        <div className="in fm-split">
          <div className="tete" style={{ margin: "0" }}>
            <h2 className="h2" id="t-alt">
              Plutôt en <em className="acc">parler</em> ?
            </h2>
          </div>
          <div className="fm-etape b">
            <span className="k">Au téléphone ou en visio</span>
            <h3 className="t">
              <Link
                href="/fr/appel"
                className={`cov ${classeEvenementAppel("audit-demande-alternative")}`}
                prefetch={false}
              >
                Réserver un appel
              </Link>
            </h3>
            <p className="d">Un échange, en visio ou par téléphone, gratuit et sans engagement.</p>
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
      </section>
      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              Avant <em className="acc">d’envoyer</em>
            </h2>
          </div>
          <FaqMq questions={DEMANDE.faq} />
          <Maj />
        </div>
      </section>
      <Nuit
        titre={
          <>
            {DEMANDE.fin.titre.avant}
            <em className="acc">{DEMANDE.fin.titre.accent}</em>
            {DEMANDE.fin.titre.apres}
          </>
        }
        liens={DEMANDE.fin.liens}
        depuis="audit-demande-fin"
      />
      <JsonLd graphe={[...jsonLdAuditDemande2027()]} />
    </CadrePage2027>
  );
}
