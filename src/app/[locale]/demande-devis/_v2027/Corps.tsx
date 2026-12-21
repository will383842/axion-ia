import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { ConfirmationGabarit } from "@/components/pages-2027/formulaires/ConfirmationGabarit";
import {
  FaqSection,
  Frise,
  HeroFormulaire,
  TuilesSection,
} from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import * as c from "./contenu-2027";
import { jsonLdDemandeDevis2027 } from "./jsonld-2027";

/**
 * « Demande de devis » v2027. Serveur, aucun JavaScript client nouveau : le formulaire est `UnifiedContactForm`, le MÊME
 * composant, avec les MÊMES props que l'ancienne page (type « devis », source, sous-type `?intervention=`) : champs,
 * Server Action, consentement et envoi inchangés.
 */
export function CorpsDemandeDevis2027({
  defaultIntervention,
}: {
  defaultIntervention?: string | undefined;
}) {
  return (
    <CadrePage2027 cle="demande-devis">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <JsonLd graphe={[jsonLdDemandeDevis2027()]} />
      <HeroFormulaire
        fil={c.FIL}
        h1={c.H1}
        appui={c.APPUI}
        enBref={c.EN_BREF}
        titreCarte={c.TITRE_FORMULAIRE}
        carte={
          <UnifiedContactForm
            defaultType="devis"
            advancedOpenByDefault
            source="/demande-devis"
            {...(defaultIntervention ? { defaultSubType: defaultIntervention } : {})}
          />
        }
        apres={<Frise etiquette="Les trois temps" etapes={c.FRISE} />}
      />
      <TuilesSection
        fond="sable"
        etiquette="t-avant"
        titre={c.TITRE_AVANT}
        tuiles={c.TUILES}
        deux
      />
      <FaqSection
        titre={c.TITRE_FAQ}
        id={c.FAQ_ID}
        questions={c.FAQ}
        dateIso={c.DATE_MAJ_ISO}
        dateLisible={c.DATE_MAJ_LISIBLE}
        liens={c.LIENS_FAQ}
      />
    </CadrePage2027>
  );
}

/** Confirmation de la demande : gabarit unique des confirmations, sans JSON-LD (fiche § 5). */
export function CorpsConfirmationDevis2027() {
  const k = c.CONFIRMATION;
  return (
    <ConfirmationGabarit
      cle="demande-devis"
      fil={k.fil}
      titre={k.titre}
      appui={k.appui}
      etapes={k.etapes}
      icones={k.icones}
      presse={k.presse}
      titreAttendant={k.titreAttendant}
      tuiles={k.tuiles}
      retour={k.retour}
    />
  );
}
