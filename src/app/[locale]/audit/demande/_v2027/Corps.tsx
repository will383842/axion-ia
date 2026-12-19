/**
 * Audit IA v2027, page de demande : composant SERVEUR, aucun JavaScript client nouveau. Le formulaire est le composant
 * EXISTANT `UnifiedContactForm` (déjà chargé par l'ancienne page de cette route) : mêmes champs, même Server Action,
 * aucune modification d'action. CSS : `public/refonte/pages/audit.css` (partagée avec les autres pages de l'audit).
 */
import type { ReactNode } from "react";

import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { Carte, EnBref } from "../../_v2027/composants";
import { ECHANGE_GRATUIT, FinIllustree, MiseAJour19 } from "../../_v2027/niveau-2027";
import {
  CHEMIN_DEMANDE,
  CLE_DEMANDE,
  DEMANDE,
  FIL_HUB,
  NIVEAU_COMMUN,
} from "../../_v2027/contenu-2027";
import { jsonLdAuditDemande2027 } from "./jsonld-2027";

const FEUILLE = "audit";

/** Réassurance de la maquette, sous le formulaire (les pastilles du composant de contact sont masquées par `audit.css`). */
const MICRO_FORMULAIRE =
  "Vos coordonnées servent uniquement à vous répondre. Rien à payer en ligne.";

export function CorpsAuditDemande2027(): ReactNode {
  const fil = [...FIL_HUB, { nom: "Demande", href: CHEMIN_DEMANDE }];
  return (
    <CadrePage2027 cle={CLE_DEMANDE}>
      <FeuillePage2027 cle={FEUILLE} />
      <section className="au-hero au-hero--demande" aria-labelledby="hero-heading">
        <div className="p27-in au-hero-in">
          <div className="au-hero-t">
            <FilAriane items={fil} />
            <Titre niveau={1} texte={DEMANDE.h1} id="hero-heading" />
            <p className="au-appui">{DEMANDE.appui}</p>
            <EnBref titre={NIVEAU_COMMUN.enBrefTitre} texte={DEMANDE.enBref} />
          </div>
          <div className="au-formulaire" id="demande">
            <h2 className="au-form-t" id="t-form">
              {DEMANDE.carte}
            </h2>
            <UnifiedContactForm
              defaultType="audit"
              lockType
              advancedOpenByDefault
              source={CHEMIN_DEMANDE}
            />
            <p className="p27-micro au-micro">{MICRO_FORMULAIRE}</p>
          </div>
        </div>
      </section>

      <Section fond="sable" id="alternative" etiquette="t-alt">
        <div className="au-split">
          <Titre niveau={2} texte={DEMANDE.alternative.titre} id="t-alt" />
          <Carte
            href={DEMANDE.alternative.href}
            k={DEMANDE.alternative.k}
            titre={DEMANDE.alternative.carte}
            texte={ECHANGE_GRATUIT}
            fond="clair"
          />
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} large texte={DEMANDE.faqTitre} id="t-faq" />
        <Faq id="faq-audit-demande" questions={DEMANDE.faq} />
        <MiseAJour19 />
      </Section>

      <FinIllustree
        titre={DEMANDE.fin.titre}
        liens={DEMANDE.fin.liens}
        depuis="audit-demande-fin"
      />
      <JsonLd graphe={[...jsonLdAuditDemande2027()]} />
    </CadrePage2027>
  );
}
