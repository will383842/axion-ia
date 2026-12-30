// Router des templates email × 2 locales (Sprint 15 / M8 step 4).
//
// Chaque template est un composant qui prend `locale` + `payload`. Le router
// `renderEmailTemplate(name, locale, payload)` retourne { subject, html, text }.

import { render } from "@react-email/render";
import { avecDonneesRendu, type FamilleEmail } from "./_layout";
import { habillageApporteur } from "../famille-apporteur";
import { chassisAlternatifPour } from "../v2027/brancher";
import { urlOpposition } from "@/server/email/opposition-jeton";
import type { ReactElement } from "react";
import type { EmailJobName } from "@/server/queue/types";
import type { Locale } from "../../../../prisma/generated/client";
import { getPublishedReviewStats } from "../review-stats";
import { setReviewStats } from "./_layout";
import { AuditConfirmedEmail, auditConfirmedSubject } from "./audit-confirmed";
import {
  ImplementationConfirmedEmail,
  implementationConfirmedSubject,
} from "./implementation-confirmed";
import {
  NewsletterConfirmOptinEmail,
  newsletterConfirmOptinSubject,
} from "./newsletter-confirm-optin";
import { GuideIaEnvoiEmail, guideIaEnvoiSubject } from "./guide-ia-envoi";
import { ReclamationAccuseEmail, reclamationAccuseSubject } from "./reclamation-accuse";
import { ReclamationReponseEmail, reclamationReponseSubject } from "./reclamation-reponse";
import { ContactConfirmedEmail, contactConfirmedSubject } from "./contact-confirmed";
import { RoiReportEmail, roiReportSubject } from "./roi-report";
import { GdprExportLinkEmail, gdprExportLinkSubject } from "./gdpr-export-link";
import { RgpdDemandeRecueEmail, rgpdDemandeRecueSubject } from "./rgpd-demande-recue";
import {
  RgpdEffacementConfirmeEmail,
  rgpdEffacementConfirmeSubject,
} from "./rgpd-effacement-confirme";
import { PodcastDemandeRecueEmail, podcastDemandeRecueSubject } from "./podcast-demande-recue";
import { RappelConfirmeEmail, rappelConfirmeSubject } from "./rappel-confirme";
import { AppelRappelEmail, appelRappelSubject } from "./appel-rappel";
import { ApporteurEchangeEmail, apporteurEchangeSubject } from "./apporteur-echange";
import { RdvSalonEmail, rdvSalonSubject } from "./rdv-salon";
import {
  ChatbotDemandeTransmiseEmail,
  chatbotDemandeTransmiseSubject,
} from "./chatbot-demande-transmise";
import { CandidatureRecueEmail, candidatureRecueSubject } from "./candidature-recue";
import { AvisRecuEmail, avisRecuSubject } from "./avis-recu";
import { QuoteRequestReceivedEmail, quoteRequestReceivedSubject } from "./quote-request-received";
import { PaymentLinkEmail, paymentLinkSubject } from "./payment-link";
import { PaymentReceiptEmail, paymentReceiptSubject } from "./payment-receipt";
import { PaymentFailedEmail, paymentFailedSubject } from "./payment-failed";
import { ForceMajeureNoticeEmail, forceMajeureNoticeSubject } from "./force-majeure-notice";
import {
  CancellationConfirmedByUserEmail,
  cancellationConfirmedByUserSubject,
} from "./cancellation-confirmed-by-user";
import { SubmissionReplyEmail, submissionReplySubject } from "./submission-reply";
import { CandidatureReponseEmail, candidatureReponseSubject } from "./candidature-reponse";
import { EmailManuelEmail, emailManuelSubject } from "./email-manuel";
import {
  CandidatureEntretienRappelEmail,
  candidatureEntretienRappelSubject,
} from "./candidature-entretien-rappel";
// T15 — emails auto Qualiopi lifecycle
import { QualiopiConvocationEmail, qualiopiConvocationSubject } from "./qualiopi-convocation";
import { QualiopiRappelJ7Email, qualiopiRappelJ7Subject } from "./qualiopi-rappel-j7";
import { QualiopiRappelJ1Email, qualiopiRappelJ1Subject } from "./qualiopi-rappel-j1";
import {
  QualiopiSatisfactionJ1Email,
  qualiopiSatisfactionJ1Subject,
} from "./qualiopi-satisfaction-j1";
import { QualiopiSuiviJ30Email, qualiopiSuiviJ30Subject } from "./qualiopi-suivi-j30";
import {
  QualiopiPositionnementEmail,
  qualiopiPositionnementSubject,
} from "./qualiopi-positionnement";
import {
  QualiopiQuestionnaireRelanceEmail,
  qualiopiQuestionnaireRelanceSubject,
} from "./qualiopi-questionnaire-relance";
import {
  QualiopiEnqueteEntrepriseEmail,
  qualiopiEnqueteEntrepriseSubject,
} from "./qualiopi-enquete-entreprise";
import {
  QualiopiListeStagiairesEmail,
  qualiopiListeStagiairesSubject,
} from "./qualiopi-liste-stagiaires";
import {
  QualiopiAdaptationStagiaireEmail,
  qualiopiAdaptationStagiaireSubject,
} from "./qualiopi-adaptation-stagiaire";
import {
  QualiopiAdaptationFormateurEmail,
  qualiopiAdaptationFormateurSubject,
} from "./qualiopi-adaptation-formateur";
import { QualiopiPortailAccesEmail, qualiopiPortailAccesSubject } from "./qualiopi-portail-acces";
import {
  EspaceClientInvitationEmail,
  EspaceClientLienEmail,
  espaceClientInvitationSubject,
  espaceClientLienSubject,
} from "./espace-client-acces";
import {
  QualiopiEmargementLienEmail,
  qualiopiEmargementLienSubject,
} from "./qualiopi-emargement-lien";
import {
  QualiopiPresenceConfirmationEmail,
  qualiopiPresenceConfirmationSubject,
} from "./qualiopi-presence-confirmation";
import {
  QualiopiPresenceEntrepriseEmail,
  qualiopiPresenceEntrepriseSubject,
} from "./qualiopi-presence-entreprise";
import {
  QualiopiAttestationDisponibleEmail,
  qualiopiAttestationDisponibleSubject,
} from "./qualiopi-attestation-disponible";
import {
  QualiopiRelanceImpayeeEmail,
  qualiopiRelanceImpayeeSubject,
} from "./qualiopi-relance-impayee";
import { RelanceDevisClientEmail, relanceDevisClientSubject } from "./relance-devis-client";
import {
  QualiopiAlerteInterneEmail,
  qualiopiAlerteInterneSubject,
} from "./qualiopi-alerte-interne";
import {
  DocumentsNouvelleVersionEmail,
  documentsNouvelleVersionSubject,
} from "./documents-nouvelle-version";
import { FormateurMagicLinkEmail, formateurMagicLinkSubject } from "./formateur-magic-link";
import {
  FormateurContratTravailEmail,
  formateurContratTravailSubject,
} from "./formateur-contrat-travail";
import {
  FormateurMissionProposeeEmail,
  formateurMissionProposeeSubject,
} from "./formateur-mission-proposee";
import {
  FormateurConvocationJ7Email,
  formateurConvocationJ7Subject,
} from "./formateur-convocation-j7";
import { FormateurRappelJ1Email, formateurRappelJ1Subject } from "./formateur-rappel-j1";
import {
  FormateurContresignatureEmail,
  formateurContresignatureSubject,
} from "./formateur-contresignature";
import { RessourcesMagicLinkEmail, ressourcesMagicLinkSubject } from "./ressources-magic-link";
import { DevisEnvoiEmail, devisEnvoiSubject } from "./devis-envoi";
import {
  DevisCommandeConfirmationEmail,
  devisCommandeConfirmationSubject,
} from "./devis-commande-confirmation";
import { DevisCodeSignatureEmail, devisCodeSignatureSubject } from "./devis-code-signature";
import {
  CandidatureCommercialConfirmeeEmail,
  candidatureCommercialConfirmeeSubject,
} from "./candidature-commercial-confirmee";
import {
  CandidatureCommercialRecapEmail,
  candidatureCommercialRecapSubject,
} from "./candidature-commercial-recap";
import { leadApporteurRecuSubject, LeadApporteurRecuEmail } from "./lead-apporteur-recu";
import { leadApporteurRelanceSubject, LeadApporteurRelanceEmail } from "./lead-apporteur-relance";
import {
  apporteurInvitationAppelSubject,
  ApporteurInvitationAppelEmail,
} from "./apporteur-invitation-appel";
import {
  apporteurInvitationRelanceSubject,
  ApporteurInvitationRelanceEmail,
} from "./apporteur-invitation-relance";
import {
  apporteurApresEchangeSubject,
  ApporteurApresEchangeEmail,
} from "./apporteur-apres-echange";
import {
  apporteurIssueAbsentSubject,
  ApporteurIssueAbsentEmail,
  apporteurIssueRetenuSubject,
  ApporteurIssueRetenuEmail,
  apporteurIssueNonRetenuSubject,
  ApporteurIssueNonRetenuEmail,
} from "./apporteur-issue-echange";
import {
  apporteurDossierLienSubject,
  ApporteurDossierLienEmail,
  apporteurDossierACompleterSubject,
  apporteurPiecesARenvoyerSubject,
  ApporteurDossierACompleterEmail,
  apporteurKbisADeposerSubject,
  ApporteurKbisADeposerEmail,
  objetLibrePourGabarit,
  ApporteurPiecesARenvoyerEmail,
  apporteurDossierRefuseSubject,
  ApporteurDossierRefuseEmail,
  apporteurDossierAVerifierSubject,
  ApporteurDossierAVerifierEmail,
  apporteurContratSigneSubject,
  ApporteurContratSigneEmail,
  apporteurPresentationRecueSubject,
  ApporteurPresentationRecueEmail,
  apporteurPresentationRefuseeSubject,
  ApporteurPresentationRefuseeEmail,
  entrepriseConfirmationApporteurSubject,
  EntrepriseConfirmationApporteurEmail,
  apporteurVigilanceSubject,
  ApporteurVigilanceEmail,
  apporteurCommandeSigneeSubject,
  apporteurCommandeNonAttribueeSubject,
  ApporteurCommandeSigneeEmail,
  ApporteurCommandeNonAttribueeEmail,
  apporteurReleveSubject,
  ApporteurReleveEmail,
  apporteurVirementFaitSubject,
  apporteurDossierRecuSubject,
  ApporteurDossierRecuEmail,
  apporteurCommissionSuspensionSubject,
  apporteurRegimeTvaSubject,
  ApporteurRegimeTvaEmail,
  apporteurCommissionAvoirClientSubject,
  apporteurNonCommissionneSubject,
  ApporteurNonCommissionneEmail,
  ApporteurCommissionSuspensionEmail,
  ApporteurCommissionAvoirClientEmail,
  apporteurManquementSubject,
  ApporteurManquementEmail,
  ApporteurVirementFaitEmail,
} from "./apporteur-demarrage";
import {
  apporteurPresentationRecueRendezVousSubject,
  ApporteurPresentationRecueRendezVousEmail,
} from "./apporteur-presentation-recue-rendez-vous";
import {
  ApporteurReleveMensuelEmail,
  apporteurReleveMensuelSubject,
} from "./apporteur-releve-mensuel";
import { ApporteurFileAttenteEmail, apporteurFileAttenteSubject } from "./apporteur-file-attente";
import {
  ApporteurAvenantAppelEnregistreEmail,
  apporteurAvenantAppelEnregistreSubject,
  ApporteurAvenantEnregistreEmail,
  ApporteurAvenantProposeEmail,
  ApporteurAvenantRelanceEmail,
  apporteurAvenantEnregistreSubject,
  apporteurAvenantProposeSubject,
  apporteurAvenantRelanceSubject,
} from "./apporteur-avenant";
import {
  ApporteurChallengeAnnonceEmail,
  apporteurChallengeAnnonceSubject,
} from "./apporteur-challenge-annonce";
import {
  ApporteurPrimeValideeEmail,
  apporteurPrimeValideeSubject,
} from "./apporteur-prime-validee";
import {
  ApporteurDeclarationAccuseEmail,
  apporteurDeclarationAccuseSubject,
  ApporteurReservationJ10Email,
  apporteurReservationJ10Subject,
  ApporteurReservationTermineeEmail,
  apporteurReservationTermineeSubject,
} from "./apporteur-reservation";
import { ApporteurDemandeAvisEmail, apporteurDemandeAvisSubject } from "./apporteur-demande-avis";
import { ApporteurAccueilEmail, apporteurAccueilSubject } from "./apporteur-accueil";
import { ApporteurLienEspaceEmail, apporteurLienEspaceSubject } from "./apporteur-lien-espace";
import { AvisDemandeClientEmail, avisDemandeClientSubject } from "./avis-demande-client";
import { AvisPublieEmail, avisPublieSubject } from "./avis-publie";
import { AvisRefuseEmail, avisRefuseSubject } from "./avis-refuse";
import {
  ApporteurCompteAConfirmerEmail,
  ApporteurCompteChangeEmail,
  ApporteurCompteDemandeBloqueeEmail,
  ApporteurCompteExpireEmail,
  ApporteurCompteRefuseEmail,
  apporteurCompteAConfirmerSubject,
  apporteurCompteChangeSubject,
  apporteurCompteDemandeBloqueeSubject,
  apporteurCompteExpireSubject,
  apporteurCompteRefuseSubject,
} from "./apporteur-compte";
import {
  ApporteurCoordonneesCorrigeesEmail,
  apporteurCoordonneesSubject,
} from "./apporteur-coordonnees";
import {
  ApporteurEmailAConfirmerEmail,
  ApporteurEmailAlerteAncienneEmail,
  ApporteurEmailChangeEmail,
  ApporteurEmailDejaUtiliseeEmail,
  ApporteurEmailDemandeBloqueeEmail,
  apporteurEmailAConfirmerSubject,
  apporteurEmailAlerteAncienneSubject,
  apporteurEmailChangeSubject,
  apporteurEmailDejaUtiliseeSubject,
  apporteurEmailDemandeBloqueeSubject,
} from "./apporteur-email";
import { ApporteurPageEnLigneEmail, apporteurPageEnLigneSubject } from "./apporteur-page-en-ligne";
import {
  ApporteurPageInvitationEmail,
  apporteurPageInvitationSubject,
} from "./apporteur-page-invitation";
import { ApporteurPhotoARefaireEmail, apporteurPhotoARefaireSubject } from "./apporteur-photo";
import { ApporteurPageRefuseeEmail, apporteurPageRefuseeSubject } from "./apporteur-page-refusee";
import {
  ApporteurPagePrecisionsEmail,
  apporteurPagePrecisionsSubject,
} from "./apporteur-page-precisions";
import {
  EntrepriseDemandePageRelanceEmail,
  entrepriseDemandePageRelanceSubject,
} from "./entreprise-demande-page-relance";
import {
  ApporteurGardeAnnuleeEmail,
  ApporteurGardeArriveeEmail,
  ApporteurGardeCreneauEmail,
  ApporteurGardeDerogationEmail,
  ApporteurGardeRappelEmail,
  ApporteurGardeRepriseEmail,
  ClientGardeMessageEmail,
  ClientGardeTemoinEmail,
  apporteurGardeAnnuleeSubject,
  apporteurGardeArriveeSubject,
  apporteurGardeCreneauSubject,
  apporteurGardeDerogationSubject,
  apporteurGardeRappelSubject,
  apporteurGardeRepriseSubject,
  clientGardeMessageSubject,
  clientGardeTemoinSubject,
} from "./demande-garde";
import {
  DemandeAppelAttribueeEmail,
  DemandeAppelClientEssaiEmail,
  DemandeAppelCoordonneesEmail,
  DemandeAppelDecisionDeclarationEmail,
  DemandeAppelDelaiFiniEmail,
  DemandeAppelOffreEmail,
  DemandeAppelQuestionDeclarationEmail,
  DemandeAppelRappelOffreEmail,
  DemandeAppelRappelerEmail,
  DemandeAppelReponseEmail,
  DemandeAppelReserveeEmail,
  demandeAppelAttribueeSubject,
  demandeAppelClientEssaiSubject,
  demandeAppelCoordonneesSubject,
  demandeAppelDecisionDeclarationSubject,
  demandeAppelDelaiFiniSubject,
  demandeAppelOffreSubject,
  demandeAppelQuestionDeclarationSubject,
  demandeAppelRappelOffreSubject,
  demandeAppelRappelerSubject,
  demandeAppelReponseSubject,
  demandeAppelReserveeSubject,
} from "./demande-appel";
import {
  ApporteurDemandeViaPageEmail,
  apporteurDemandeViaPageSubject,
} from "./apporteur-demande-via-page";
import {
  EquipePageEnLigneEmail,
  EquipeQuestionnaireInvitationEmail,
  equipePageEnLigneSubject,
  equipeQuestionnaireInvitationSubject,
} from "./equipe-collaborateur";
import {
  ApporteurResiliationEffectiveEmail,
  apporteurResiliationEffectiveSubject,
} from "./apporteur-resiliation-effective";
import {
  ApporteurResiliationNotifieeEmail,
  apporteurResiliationNotifieeSubject,
} from "./apporteur-resiliation-notifiee";
import { ENTREES_FORMATEUR_INDEPENDANT } from "./_formateur-independant";
import { estGabaritFormateurIndependant } from "./formateur-independant-textes";
import {
  apporteurAttributionConfirmeeSubject,
  ApporteurAttributionConfirmeeEmail,
} from "./apporteur-attribution-confirmee";
import {
  apporteurPresentationNonRetenueSubject,
  ApporteurPresentationNonRetenueEmail,
} from "./apporteur-presentation-non-retenue";
import {
  apporteurPropositionEcarteSubject,
  ApporteurPropositionEcarteEmail,
} from "./apporteur-proposition-ecartee";
import { VivierInformationEmail, vivierInformationSubject } from "./vivier-information";
import { ConventionEnvoiEmail, conventionEnvoiSubject } from "./convention-envoi";
import { PieceExemplaireSigneEmail, pieceExemplaireSigneSubject } from "./piece-exemplaire-signe";
import { FactureEnvoiEmail, factureEnvoiSubject } from "./facture-envoi";
import {
  FacturePiecesRemboursementOpcoEmail,
  facturePiecesRemboursementOpcoSubject,
} from "./facture-pieces-remboursement-opco";
import {
  AutofactureTransmissionEmail,
  autofactureTransmissionSubject,
} from "./autofacture-transmission";
import { PreavisSousTraitantsEmail, preavisSousTraitantsSubject } from "./preavis-sous-traitants";
import { RencontreInvitationEmail, rencontreInvitationSubject } from "./rencontre-invitation";
import { VisioEmailSuiviEmail, visioEmailSuiviSubject } from "./visio-email-suivi";
import {
  DevisSigneAContresignerEmail,
  devisSigneAContresignerSubject,
} from "./devis-signe-a-contresigner";
import { AlerteDemandeClientEmail, alerteDemandeClientSubject } from "./alerte-demande-client";
import { RecapDemandesClientsEmail, recapDemandesClientsSubject } from "./recap-demandes-clients";
import {
  QuestionnaireReponsesRecuesEmail,
  questionnaireReponsesRecuesSubject,
} from "./questionnaire-reponses-recues";
import {
  QuestionnaireCadrageRecuEmail,
  questionnaireCadrageRecuSubject,
} from "./questionnaire-cadrage-recu";
import {
  SessionChangementEntrepriseEmail,
  SessionChangementStagiaireEmail,
  sessionChangementSubject,
} from "./session-changement";
import {
  QuestionnaireAvantAuditEmail,
  questionnaireAvantAuditSubject,
} from "./questionnaire-avant-audit";
import {
  QuestionnaireAvantAuditRelanceEmail,
  questionnaireAvantAuditRelanceSubject,
} from "./questionnaire-avant-audit-relance";
import {
  QuestionnaireRelanceEquipeEmail,
  questionnaireRelanceEquipeSubject,
} from "./questionnaire-relance-equipe";
import {
  QuestionnaireAvantAuditConfirmationEmail,
  questionnaireAvantAuditConfirmationSubject,
} from "./questionnaire-avant-audit-confirmation";
import { OpcoSuiviEntrepriseEmail, opcoSuiviEntrepriseSubject } from "./opco-suivi-entreprise";
import { RecueilBesoinEmail, recueilBesoinSubject } from "./recueil-besoin";
import {
  ApporteurDeclarationRecueEmail,
  apporteurDeclarationRecueSubject,
} from "./apporteur-declaration-recue";

type TemplateMap = {
  [K in EmailJobName]: {
    subject: (locale: Locale, payload: Record<string, unknown>) => string;
    component: (props: { locale: Locale; payload: Record<string, unknown> }) => ReactElement;
  };
};

const TEMPLATES: TemplateMap = {
  "audit-confirmed": {
    subject: auditConfirmedSubject,
    component: AuditConfirmedEmail,
  },
  "implementation-confirmed": {
    subject: implementationConfirmedSubject,
    component: ImplementationConfirmedEmail,
  },
  "newsletter-confirm-optin": {
    subject: newsletterConfirmOptinSubject,
    component: NewsletterConfirmOptinEmail,
  },
  // Lot L2 (2026-09-24) — le guide IA, envoyé à la demande ; porte aussi la
  // confirmation de la lettre quand la case facultative était cochée.
  "guide-ia-envoi": {
    subject: guideIaEnvoiSubject,
    component: GuideIaEnvoiEmail,
  },
  "contact-confirmed": {
    subject: contactConfirmedSubject,
    component: ContactConfirmedEmail,
  },
  "roi-report": {
    subject: roiReportSubject,
    component: RoiReportEmail,
  },
  "gdpr-export-link": {
    subject: gdprExportLinkSubject,
    component: GdprExportLinkEmail,
  },
  "rgpd-demande-recue": {
    subject: rgpdDemandeRecueSubject,
    component: RgpdDemandeRecueEmail,
  },
  "rgpd-effacement-confirme": {
    subject: rgpdEffacementConfirmeSubject,
    component: RgpdEffacementConfirmeEmail,
  },
  "podcast-demande-recue": {
    subject: podcastDemandeRecueSubject,
    component: PodcastDemandeRecueEmail,
  },
  "rappel-confirme": {
    subject: rappelConfirmeSubject,
    component: RappelConfirmeEmail,
  },
  // Les trois moments partagent le MEME composant et le MEME calcul d objet.
  // C est voulu : `appelRappelSubject` lit `payload.moment` et rend l objet
  // correspondant. Dupliquer le composant ici recreerait trois endroits ou
  // corriger les liens d annulation.
  "appel-confirme": {
    subject: appelRappelSubject,
    component: AppelRappelEmail,
  },
  "appel-rappel-j1": {
    subject: appelRappelSubject,
    component: AppelRappelEmail,
  },
  "appel-rappel": {
    subject: appelRappelSubject,
    component: AppelRappelEmail,
  },
  // Les trois moments de l'echange APPORTEUR, meme principe que ci-dessus :
  // trois noms pour un gabarit, qui lit `payload.moment`.
  "apporteur-echange-confirme": {
    subject: apporteurEchangeSubject,
    component: ApporteurEchangeEmail,
  },
  "apporteur-echange-rappel-j1": {
    subject: apporteurEchangeSubject,
    component: ApporteurEchangeEmail,
  },
  "apporteur-echange-rappel": {
    subject: apporteurEchangeSubject,
    component: ApporteurEchangeEmail,
  },
  // Les trois moments d'un rendez-vous pris POUR UN SALON (GOFAB, 2026-09-29) :
  // un gabarit, qui lit `payload.moment` — il dit OU venir, pas comment se connecter.
  "rdv-salon-confirme": {
    subject: rdvSalonSubject,
    component: RdvSalonEmail,
  },
  "rdv-salon-rappel-j2": {
    subject: rdvSalonSubject,
    component: RdvSalonEmail,
  },
  "rdv-salon-rappel-j1": {
    subject: rdvSalonSubject,
    component: RdvSalonEmail,
  },
  "chatbot-demande-transmise": {
    subject: chatbotDemandeTransmiseSubject,
    component: ChatbotDemandeTransmiseEmail,
  },
  "candidature-recue": {
    subject: candidatureRecueSubject,
    component: CandidatureRecueEmail,
  },
  "avis-recu": {
    subject: avisRecuSubject,
    component: AvisRecuEmail,
  },
  "reclamation-accuse": {
    subject: reclamationAccuseSubject,
    component: ReclamationAccuseEmail,
  },
  "reclamation-reponse": {
    subject: reclamationReponseSubject,
    component: ReclamationReponseEmail,
  },
  "quote-request-received": {
    subject: quoteRequestReceivedSubject,
    component: QuoteRequestReceivedEmail,
  },
  "payment-link": {
    subject: paymentLinkSubject,
    component: PaymentLinkEmail,
  },
  "payment-receipt": {
    subject: paymentReceiptSubject,
    component: PaymentReceiptEmail,
  },
  "payment-failed": {
    subject: paymentFailedSubject,
    component: PaymentFailedEmail,
  },
  "force-majeure-notice": {
    subject: forceMajeureNoticeSubject,
    component: ForceMajeureNoticeEmail,
  },
  "cancellation-confirmed-by-user": {
    subject: cancellationConfirmedByUserSubject,
    component: CancellationConfirmedByUserEmail,
  },
  "submission-reply": {
    subject: submissionReplySubject,
    component: SubmissionReplyEmail,
  },
  "candidature-reponse": {
    subject: candidatureReponseSubject,
    component: CandidatureReponseEmail,
  },
  // Message écrit à la main depuis la console (gabarit prêt, aucun émetteur).
  "email-manuel": {
    subject: emailManuelSubject,
    component: EmailManuelEmail,
  },
  "candidature-entretien-rappel": {
    subject: candidatureEntretienRappelSubject,
    component: CandidatureEntretienRappelEmail,
  },
  // T15 — emails auto Qualiopi lifecycle
  "qualiopi-convocation": {
    subject: qualiopiConvocationSubject,
    component: QualiopiConvocationEmail,
  },
  "qualiopi-rappel-j7": {
    subject: qualiopiRappelJ7Subject,
    component: QualiopiRappelJ7Email,
  },
  "qualiopi-rappel-j1": {
    subject: qualiopiRappelJ1Subject,
    component: QualiopiRappelJ1Email,
  },
  "qualiopi-satisfaction-j1": {
    subject: qualiopiSatisfactionJ1Subject,
    component: QualiopiSatisfactionJ1Email,
  },
  "qualiopi-suivi-j30": {
    subject: qualiopiSuiviJ30Subject,
    component: QualiopiSuiviJ30Email,
  },
  "qualiopi-positionnement": {
    subject: qualiopiPositionnementSubject,
    component: QualiopiPositionnementEmail,
  },
  "qualiopi-questionnaire-relance": {
    subject: qualiopiQuestionnaireRelanceSubject,
    component: QualiopiQuestionnaireRelanceEmail,
  },
  "qualiopi-enquete-entreprise": {
    subject: qualiopiEnqueteEntrepriseSubject,
    component: QualiopiEnqueteEntrepriseEmail,
  },
  // Chantier QNC, L04.
  "qualiopi-liste-stagiaires": {
    subject: qualiopiListeStagiairesSubject,
    component: QualiopiListeStagiairesEmail,
  },
  "qualiopi-adaptation-stagiaire": {
    subject: qualiopiAdaptationStagiaireSubject,
    component: QualiopiAdaptationStagiaireEmail,
  },
  "qualiopi-adaptation-formateur": {
    subject: qualiopiAdaptationFormateurSubject,
    component: QualiopiAdaptationFormateurEmail,
  },
  "qualiopi-attestation-disponible": {
    subject: qualiopiAttestationDisponibleSubject,
    component: QualiopiAttestationDisponibleEmail,
  },
  // F59 — relance d'impayé. Passe par la corbeille de validation : jamais
  // envoyée sans relecture (cf. `outbox-policy.ts`).
  "qualiopi-relance-impayee": {
    subject: qualiopiRelanceImpayeeSubject,
    component: QualiopiRelanceImpayeeEmail,
  },
  "qualiopi-portail-acces": {
    subject: qualiopiPortailAccesSubject,
    component: QualiopiPortailAccesEmail,
  },
  // Espace client entreprise (ADR 0086, lot L3) : connus du worker, émis par personne avant le lot L4.
  // Jamais de `gabaritRepli` (exception écrite dans AGENTS.md).
  "espace-client-invitation": {
    subject: espaceClientInvitationSubject,
    component: EspaceClientInvitationEmail,
  },
  "espace-client-lien": {
    subject: espaceClientLienSubject,
    component: EspaceClientLienEmail,
  },
  // Lien personnel de signature de présence. Gabarit DÉDIÉ : réemployer
  // `qualiopi-portail-acces` ferait dire au message « vous pouvez ignorer cet
  // email » à quelqu'un qui doit précisément ne pas l'ignorer.
  "qualiopi-emargement-lien": {
    subject: qualiopiEmargementLienSubject,
    component: QualiopiEmargementLienEmail,
  },
  // QNC NC6 — confirmation de présence avant la formation (P-12, étapes 3 et 4).
  "qualiopi-presence-confirmation": {
    subject: qualiopiPresenceConfirmationSubject,
    component: QualiopiPresenceConfirmationEmail,
  },
  "qualiopi-presence-entreprise": {
    subject: qualiopiPresenceEntrepriseSubject,
    component: QualiopiPresenceEntrepriseEmail,
  },
  "qualiopi-alerte-interne": {
    subject: qualiopiAlerteInterneSubject,
    component: QualiopiAlerteInterneEmail,
  },
  "documents-nouvelle-version": {
    subject: documentsNouvelleVersionSubject,
    component: DocumentsNouvelleVersionEmail,
  },
  "formateur-magic-link": {
    subject: formateurMagicLinkSubject,
    component: FormateurMagicLinkEmail,
  },
  // Cycle de vie du formateur sur une session (2026-09-03).
  "formateur-mission-proposee": {
    subject: formateurMissionProposeeSubject,
    component: FormateurMissionProposeeEmail,
  },
  "formateur-convocation-j7": {
    subject: formateurConvocationJ7Subject,
    component: FormateurConvocationJ7Email,
  },
  "formateur-rappel-j1": {
    subject: formateurRappelJ1Subject,
    component: FormateurRappelJ1Email,
  },
  // Demande de contresignature de l'émargement (2026-09-15) — automatique,
  // bornée à deux rappels sans réaction (`demande-contresignature.ts`).
  "formateur-contresignature": {
    subject: formateurContresignatureSubject,
    component: FormateurContresignatureEmail,
  },
  // Contrat de travail du salarié — envoi MANUEL depuis sa fiche.
  "formateur-contrat-travail": {
    subject: formateurContratTravailSubject,
    component: FormateurContratTravailEmail,
  },
  "ressources-magic-link": {
    subject: ressourcesMagicLinkSubject,
    component: RessourcesMagicLinkEmail,
  },
  // Hub facturation — envois MANUELS admin (PDF joint par le worker, clé R2).
  "devis-envoi": { subject: devisEnvoiSubject, component: DevisEnvoiEmail },
  // Confirmation de commande (CGV 5.2 et 6.2) — au client, sur contresignature explicite d'Axion-IA.
  "devis-commande-confirmation": {
    subject: devisCommandeConfirmationSubject,
    component: DevisCommandeConfirmationEmail,
  },
  // Lot 4 bis — code à usage unique pour signer un devis (clic « Recevoir mon code » uniquement).
  "devis-code-signature": {
    subject: devisCodeSignatureSubject,
    component: DevisCodeSignatureEmail,
  },
  // Lot B9 : relance de devis, toujours garée « à valider » par l'action de la fiche client.
  "relance-devis-client": {
    subject: relanceDevisClientSubject,
    component: RelanceDevisClientEmail,
  },
  "convention-envoi": { subject: conventionEnvoiSubject, component: ConventionEnvoiEmail },
  "piece-exemplaire-signe": {
    subject: pieceExemplaireSigneSubject,
    component: PieceExemplaireSigneEmail,
  },
  "facture-envoi": { subject: factureEnvoiSubject, component: FactureEnvoiEmail },
  // Lot A8c — circuit remboursement OPCO : facture acquittée + certificat.
  "facture-pieces-remboursement-opco": {
    subject: facturePiecesRemboursementOpcoSubject,
    component: FacturePiecesRemboursementOpcoEmail,
  },
  "autofacture-transmission": {
    subject: autofactureTransmissionSubject,
    component: AutofactureTransmissionEmail,
  },
  // Candidature commerciale (tunnel sans CV, Mémorial de l'Isère 2026-08-12)
  "candidature-commercial-confirmee": {
    subject: candidatureCommercialConfirmeeSubject,
    component: CandidatureCommercialConfirmeeEmail,
  },
  "candidature-commercial-recap": {
    subject: candidatureCommercialRecapSubject,
    component: CandidatureCommercialRecapEmail,
  },
  // Tunnel Facebook apporteurs d'affaires (2026-09-03)
  "lead-apporteur-recu": {
    subject: leadApporteurRecuSubject,
    component: LeadApporteurRecuEmail,
  },
  "lead-apporteur-relance": {
    subject: leadApporteurRelanceSubject,
    component: LeadApporteurRelanceEmail,
  },
  // Invitation à l'échange de 15 minutes — envoi manuel depuis la console (2026-09-19)
  "apporteur-invitation-appel": {
    subject: apporteurInvitationAppelSubject,
    component: ApporteurInvitationAppelEmail,
  },
  // Rappels J+3 / J+7 de l'invitation, passage quotidien (2026-09-27)
  "apporteur-invitation-relance": {
    subject: apporteurInvitationRelanceSubject,
    component: ApporteurInvitationRelanceEmail,
  },
  // « Après notre échange » : pièces jointes + bouton « recevoir mon contrat », puis rappels J+3 / J+5 (2026-12-08)
  "apporteur-apres-echange": {
    subject: apporteurApresEchangeSubject,
    component: ApporteurApresEchangeEmail,
  },
  // L'issue de l'échange de 15 minutes, après aperçu confirmé (2026-09-28)
  "apporteur-issue-absent": {
    subject: apporteurIssueAbsentSubject,
    component: ApporteurIssueAbsentEmail,
  },
  "apporteur-issue-retenu": {
    subject: apporteurIssueRetenuSubject,
    component: ApporteurIssueRetenuEmail,
  },
  "apporteur-issue-non-retenu": {
    subject: apporteurIssueNonRetenuSubject,
    component: ApporteurIssueNonRetenuEmail,
  },
  // Réseau d'apporteurs, démarrage manuel (2026-10-05) — dossier, contrat, présentations, commissions.
  "apporteur-dossier-lien": {
    subject: apporteurDossierLienSubject,
    component: ApporteurDossierLienEmail,
  },
  "apporteur-kbis-a-deposer": {
    subject: apporteurKbisADeposerSubject,
    component: ApporteurKbisADeposerEmail,
  },
  "apporteur-dossier-a-completer": {
    subject: apporteurDossierACompleterSubject,
    component: ApporteurDossierACompleterEmail,
  },
  "apporteur-pieces-a-renvoyer": {
    subject: apporteurPiecesARenvoyerSubject,
    component: ApporteurPiecesARenvoyerEmail,
  },
  "apporteur-dossier-refuse": {
    subject: apporteurDossierRefuseSubject,
    component: ApporteurDossierRefuseEmail,
  },
  "apporteur-dossier-a-verifier": {
    subject: apporteurDossierAVerifierSubject,
    component: ApporteurDossierAVerifierEmail,
  },
  "apporteur-dossier-recu": {
    subject: apporteurDossierRecuSubject,
    component: ApporteurDossierRecuEmail,
  },
  "apporteur-non-commissionne": {
    subject: apporteurNonCommissionneSubject,
    component: ApporteurNonCommissionneEmail,
  },
  "apporteur-commission-suspension": {
    subject: apporteurCommissionSuspensionSubject,
    component: ApporteurCommissionSuspensionEmail,
  },
  "apporteur-regime-tva": {
    subject: apporteurRegimeTvaSubject,
    component: ApporteurRegimeTvaEmail,
  },
  "apporteur-commission-avoir-client": {
    subject: apporteurCommissionAvoirClientSubject,
    component: ApporteurCommissionAvoirClientEmail,
  },
  "apporteur-manquement": {
    subject: apporteurManquementSubject,
    component: ApporteurManquementEmail,
  },
  // Lot L1a (2026-11-25) : gabarits de résiliation, SANS émetteur avant L1b.
  "apporteur-resiliation-notifiee": {
    subject: apporteurResiliationNotifieeSubject,
    component: ApporteurResiliationNotifieeEmail,
  },
  "apporteur-resiliation-effective": {
    subject: apporteurResiliationEffectiveSubject,
    component: ApporteurResiliationEffectiveEmail,
  },
  // Lot 2 « changement de compte bancaire » : gabarits SANS émetteur avant le lot 4.
  "apporteur-compte-a-confirmer": {
    subject: apporteurCompteAConfirmerSubject,
    component: ApporteurCompteAConfirmerEmail,
  },
  "apporteur-compte-demande-bloquee": {
    subject: apporteurCompteDemandeBloqueeSubject,
    component: ApporteurCompteDemandeBloqueeEmail,
  },
  "apporteur-compte-change": {
    subject: apporteurCompteChangeSubject,
    component: ApporteurCompteChangeEmail,
  },
  "apporteur-compte-refuse": {
    subject: apporteurCompteRefuseSubject,
    component: ApporteurCompteRefuseEmail,
  },
  "apporteur-compte-expire": {
    subject: apporteurCompteExpireSubject,
    component: ApporteurCompteExpireEmail,
  },
  "apporteur-coordonnees-corrigees": {
    subject: apporteurCoordonneesSubject,
    component: ApporteurCoordonneesCorrigeesEmail,
  },
  // Changement d'adresse e-mail d'un apporteur (plan 2026-12-12, lot 1) : gabarits SANS émetteur avant le lot 2.
  "apporteur-email-a-confirmer": {
    subject: apporteurEmailAConfirmerSubject,
    component: ApporteurEmailAConfirmerEmail,
  },
  "apporteur-email-alerte-ancienne": {
    subject: apporteurEmailAlerteAncienneSubject,
    component: ApporteurEmailAlerteAncienneEmail,
  },
  "apporteur-email-deja-utilisee": {
    subject: apporteurEmailDejaUtiliseeSubject,
    component: ApporteurEmailDejaUtiliseeEmail,
  },
  "apporteur-email-change": {
    subject: apporteurEmailChangeSubject,
    component: ApporteurEmailChangeEmail,
  },
  "apporteur-email-demande-bloquee": {
    subject: apporteurEmailDemandeBloqueeSubject,
    component: ApporteurEmailDemandeBloqueeEmail,
  },
  "apporteur-page-invitation": {
    subject: apporteurPageInvitationSubject,
    component: ApporteurPageInvitationEmail,
  },
  "apporteur-photo-a-refaire": {
    subject: apporteurPhotoARefaireSubject,
    component: ApporteurPhotoARefaireEmail,
  },
  "apporteur-page-precisions": {
    subject: apporteurPagePrecisionsSubject,
    component: ApporteurPagePrecisionsEmail,
  },
  "apporteur-page-refusee": {
    subject: apporteurPageRefuseeSubject,
    component: ApporteurPageRefuseeEmail,
  },
  // Pages des collaborateurs, F1a : livré au worker AVANT son émetteur (PUB-1b).
  "apporteur-page-en-ligne": {
    subject: apporteurPageEnLigneSubject,
    component: ApporteurPageEnLigneEmail,
  },
  "apporteur-demande-via-page": {
    subject: apporteurDemandeViaPageSubject,
    component: ApporteurDemandeViaPageEmail,
  },
  // Demandes gardées (lot L5) : livrés au worker AVANT leurs émetteurs, interrupteurs éteints.
  "garde-collaborateur-arrivee": {
    subject: apporteurGardeArriveeSubject,
    component: ApporteurGardeArriveeEmail,
  },
  "garde-collaborateur-rappel": {
    subject: apporteurGardeRappelSubject,
    component: ApporteurGardeRappelEmail,
  },
  "garde-collaborateur-reprise": {
    subject: apporteurGardeRepriseSubject,
    component: ApporteurGardeRepriseEmail,
  },
  "garde-collaborateur-creneau": {
    subject: apporteurGardeCreneauSubject,
    component: ApporteurGardeCreneauEmail,
  },
  "garde-collaborateur-derogation": {
    subject: apporteurGardeDerogationSubject,
    component: ApporteurGardeDerogationEmail,
  },
  "garde-collaborateur-annulee": {
    subject: apporteurGardeAnnuleeSubject,
    component: ApporteurGardeAnnuleeEmail,
  },
  "garde-client-temoin": {
    subject: clientGardeTemoinSubject,
    component: ClientGardeTemoinEmail,
  },
  "garde-client-message": {
    subject: clientGardeMessageSubject,
    component: ClientGardeMessageEmail,
  },
  // Règle « appel réel » (lot S3) : émis par `equipe/demandes/emetteurs-appel.ts` ; aucun gabaritRepli.
  "demande-appel-offre": {
    subject: demandeAppelOffreSubject,
    component: DemandeAppelOffreEmail,
  },
  "demande-appel-rappel-offre": {
    subject: demandeAppelRappelOffreSubject,
    component: DemandeAppelRappelOffreEmail,
  },
  "demande-appel-coordonnees": {
    subject: demandeAppelCoordonneesSubject,
    component: DemandeAppelCoordonneesEmail,
  },
  "demande-appel-rappeler": {
    subject: demandeAppelRappelerSubject,
    component: DemandeAppelRappelerEmail,
  },
  "demande-appel-delai-fini": {
    subject: demandeAppelDelaiFiniSubject,
    component: DemandeAppelDelaiFiniEmail,
  },
  "demande-appel-reservee": {
    subject: demandeAppelReserveeSubject,
    component: DemandeAppelReserveeEmail,
  },
  "demande-appel-reponse": {
    subject: demandeAppelReponseSubject,
    component: DemandeAppelReponseEmail,
  },
  "demande-appel-attribuee": {
    subject: demandeAppelAttribueeSubject,
    component: DemandeAppelAttribueeEmail,
  },
  "demande-appel-question-declaration": {
    subject: demandeAppelQuestionDeclarationSubject,
    component: DemandeAppelQuestionDeclarationEmail,
  },
  "demande-appel-decision-declaration": {
    subject: demandeAppelDecisionDeclarationSubject,
    component: DemandeAppelDecisionDeclarationEmail,
  },
  "demande-appel-client-essai": {
    subject: demandeAppelClientEssaiSubject,
    component: DemandeAppelClientEssaiEmail,
  },
  "entreprise-demande-page-relance": {
    subject: entrepriseDemandePageRelanceSubject,
    component: EntrepriseDemandePageRelanceEmail,
  },
  // A5a : livrés au worker AVANT leurs émetteurs (A5b).
  "equipe-questionnaire-invitation": {
    subject: equipeQuestionnaireInvitationSubject,
    component: EquipeQuestionnaireInvitationEmail,
  },
  "equipe-page-en-ligne": {
    subject: equipePageEnLigneSubject,
    component: EquipePageEnLigneEmail,
  },
  "apporteur-contrat-signe": {
    subject: apporteurContratSigneSubject,
    component: ApporteurContratSigneEmail,
  },
  "apporteur-presentation-recue": {
    subject: apporteurPresentationRecueSubject,
    component: ApporteurPresentationRecueEmail,
  },
  "apporteur-presentation-refusee": {
    subject: apporteurPresentationRefuseeSubject,
    component: ApporteurPresentationRefuseeEmail,
  },
  "apporteur-presentation-non-retenue": {
    subject: apporteurPresentationNonRetenueSubject,
    component: ApporteurPresentationNonRetenueEmail,
  },
  // Examen d'appel clos « non retenu » : MÊME composant, nom propre, émis SANS `gabaritRepli`.
  "apporteur-examen-appel-non-retenu": {
    subject: apporteurPresentationNonRetenueSubject,
    component: ApporteurPresentationNonRetenueEmail,
  },
  "apporteur-presentation-recue-rendez-vous": {
    subject: apporteurPresentationRecueRendezVousSubject,
    component: ApporteurPresentationRecueRendezVousEmail,
  },
  "apporteur-proposition-ecartee": {
    subject: apporteurPropositionEcarteSubject,
    component: ApporteurPropositionEcarteEmail,
  },
  "entreprise-prise-de-contact-apporteur": {
    subject: entrepriseConfirmationApporteurSubject,
    component: EntrepriseConfirmationApporteurEmail,
  },
  "apporteur-vigilance": {
    subject: apporteurVigilanceSubject,
    component: ApporteurVigilanceEmail,
  },
  "apporteur-commande-non-attribuee": {
    subject: apporteurCommandeNonAttribueeSubject,
    component: ApporteurCommandeNonAttribueeEmail,
  },
  "apporteur-commande-signee": {
    subject: apporteurCommandeSigneeSubject,
    component: ApporteurCommandeSigneeEmail,
  },
  "apporteur-attribution-confirmee": {
    subject: apporteurAttributionConfirmeeSubject,
    component: ApporteurAttributionConfirmeeEmail,
  },
  "apporteur-releve": {
    subject: apporteurReleveSubject,
    component: ApporteurReleveEmail,
  },
  "apporteur-releve-mensuel": {
    subject: apporteurReleveMensuelSubject,
    component: ApporteurReleveMensuelEmail,
  },
  "apporteur-file-attente-premier-rang": {
    subject: apporteurFileAttenteSubject,
    component: ApporteurFileAttenteEmail,
  },
  "apporteur-virement-fait": {
    subject: apporteurVirementFaitSubject,
    component: ApporteurVirementFaitEmail,
  },
  "apporteur-prime-validee": {
    subject: apporteurPrimeValideeSubject,
    component: ApporteurPrimeValideeEmail,
  },
  // Lot S4 (#2512) : avenant 2.8, gabarits livrés au worker AVANT leur émetteur (lot S3).
  "apporteur-avenant-propose": {
    subject: apporteurAvenantProposeSubject,
    component: ApporteurAvenantProposeEmail,
  },
  "apporteur-avenant-relance": {
    subject: apporteurAvenantRelanceSubject,
    component: ApporteurAvenantRelanceEmail,
  },
  "apporteur-avenant-enregistre": {
    subject: apporteurAvenantEnregistreSubject,
    component: ApporteurAvenantEnregistreEmail,
  },
  // Avenant « option d'appel » : gabarit propre (la copie de l'avenant), émis SANS `gabaritRepli`.
  "apporteur-avenant-appel-enregistre": {
    subject: apporteurAvenantAppelEnregistreSubject,
    component: ApporteurAvenantAppelEnregistreEmail,
  },
  "apporteur-lien-espace": {
    subject: apporteurLienEspaceSubject,
    component: ApporteurLienEspaceEmail,
  },
  // Annonce d'un challenge (A2) : livré au worker AVANT son émetteur (A3), interrupteur éteint.
  "apporteur-challenge-annonce": {
    subject: apporteurChallengeAnnonceSubject,
    component: ApporteurChallengeAnnonceEmail,
  },
  // Lot 2 de la déclaration : réservation d'une entreprise, livrés au worker AVANT leurs émetteurs.
  "apporteur-declaration-accuse": {
    subject: apporteurDeclarationAccuseSubject,
    component: ApporteurDeclarationAccuseEmail,
  },
  "apporteur-reservation-j10": {
    subject: apporteurReservationJ10Subject,
    component: ApporteurReservationJ10Email,
  },
  "apporteur-reservation-terminee": {
    subject: apporteurReservationTermineeSubject,
    component: ApporteurReservationTermineeEmail,
  },
  // Chantier Avis (L8) : livrés au worker AVANT leurs émetteurs (L9/L10/L11), interrupteurs éteints.
  // Accueil une semaine après la contresignature (lot 11-C1) : livré au worker AVANT son émetteur.
  "apporteur-accueil": { subject: apporteurAccueilSubject, component: ApporteurAccueilEmail },
  "apporteur-demande-avis": {
    subject: apporteurDemandeAvisSubject,
    component: ApporteurDemandeAvisEmail,
  },
  "avis-demande-client": {
    subject: avisDemandeClientSubject,
    component: AvisDemandeClientEmail,
  },
  "avis-refuse": {
    subject: avisRefuseSubject,
    component: AvisRefuseEmail,
  },
  "avis-publie": {
    subject: avisPublieSubject,
    component: AvisPublieEmail,
  },
  "vivier-information": {
    subject: vivierInformationSubject,
    component: VivierInformationEmail,
  },
  // Chantier visio (2026-09-29) — préavis de 30 jours aux clients actifs,
  // toujours garé pour validation (`src/server/visio/preavis-envoi.ts`).
  "preavis-sous-traitants": {
    subject: preavisSousTraitantsSubject,
    component: PreavisSousTraitantsEmail,
  },
  // Chantier visio (PR 4) — invitation à un rendez-vous créé dans la console,
  // toujours garée pour validation (`features/dossier-client/actions-rencontres.ts`).
  "rencontre-invitation": {
    subject: rencontreInvitationSubject,
    component: RencontreInvitationEmail,
  },
  // Chantier visio (PR 7) — e-mail de suivi d'un rendez-vous, rédigé depuis
  // les faits validés ; TOUJOURS garé pour validation (`exigerValidation`).
  "visio-email-suivi": {
    subject: visioEmailSuiviSubject,
    component: VisioEmailSuiviEmail,
  },
  // Questionnaire en ligne (2026-10-01) — e-mail interne, sans contenu de
  // réponse (`app/questionnaire/[id]/[jeton]/actions.ts`).
  // Devis signé par le client (2026-11-04) — e-mail INTERNE, enfilé par
  // `server/qualiopi/documents/signature/notification-interne-devis.ts`.
  "devis-signe-a-contresigner": {
    subject: devisSigneAContresignerSubject,
    component: DevisSigneAContresignerEmail,
  },
  // Doublon e-mail d'une demande de client (14/11/2026) — INTERNE, enfilé par
  // `server/notifications/doublon-client.ts`.
  "alerte-demande-client": {
    subject: alerteDemandeClientSubject,
    component: AlerteDemandeClientEmail,
  },
  // Récap quotidien des demandes de clients (PR C) — INTERNE, enfilé par `alertes-clients/recap.ts`.
  "recap-demandes-clients": {
    subject: recapDemandesClientsSubject,
    component: RecapDemandesClientsEmail,
  },
  "questionnaire-reponses-recues": {
    subject: questionnaireReponsesRecuesSubject,
    component: QuestionnaireReponsesRecuesEmail,
  },
  // L5c, temps 1 — connu du worker, émis par personne pour l'instant.
  "questionnaire-cadrage-recu": {
    subject: questionnaireCadrageRecuSubject,
    component: QuestionnaireCadrageRecuEmail,
  },
  // L5d, temps 1 — connus du worker, émis par personne pour l'instant.
  "session-changement-stagiaire": {
    subject: sessionChangementSubject,
    component: SessionChangementStagiaireEmail,
  },
  "session-changement-entreprise": {
    subject: sessionChangementSubject,
    component: SessionChangementEntrepriseEmail,
  },
  // Questionnaire de pré-audit (2026-10-24) — envoyé UNIQUEMENT par clic de Will, avec aperçu.
  "questionnaire-avant-audit": {
    subject: questionnaireAvantAuditSubject,
    component: QuestionnaireAvantAuditEmail,
  },
  // Suivi du questionnaire avant audit (2026-10-26) — enfilés UNIQUEMENT par le balayage du
  // worker (`features/questionnaire-preaudit/suivi.ts`), dans le cadre du clic de Will.
  "questionnaire-avant-audit-relance": {
    subject: questionnaireAvantAuditRelanceSubject,
    component: QuestionnaireAvantAuditRelanceEmail,
  },
  // Lot B10 (2026-10-29) — brouillon au dirigeant seul, garé « à valider », jamais enfilé seul.
  "questionnaire-relance-equipe": {
    subject: questionnaireRelanceEquipeSubject,
    component: QuestionnaireRelanceEquipeEmail,
  },
  "questionnaire-avant-audit-confirmation": {
    subject: questionnaireAvantAuditConfirmationSubject,
    component: QuestionnaireAvantAuditConfirmationEmail,
  },
  // QNC L03 — recueil du besoin, temps 1 : questionnaire envoyé à l'ENTREPRISE
  // (premier envoi et relances), `server/qualiopi/recueil/envoi-email.ts`.
  "recueil-besoin": { subject: recueilBesoinSubject, component: RecueilBesoinEmail },
  // Apporteurs (2026-10-05) — alerte INTERNE : une entreprise vient d'être déclarée par le
  // formulaire du lien personnel (`features/apporteurs-reseau/declaration-entreprise.ts`).
  "apporteur-declaration-recue": {
    subject: apporteurDeclarationRecueSubject,
    component: ApporteurDeclarationRecueEmail,
  },
  // Lot OPCO A8 (2026-10-04) — dossier prêt à déposer envoyé à l'entreprise,
  // puis relances « dépôt fait ? » / « réponse de l'OPCO ? » (boutons à jeton).
  "opco-suivi-entreprise": {
    subject: opcoSuiviEntrepriseSubject,
    component: OpcoSuiviEntrepriseEmail,
  },
  // Formateurs indépendants (lot L-ENV, F1 à F60) — un châssis pour tous ; les textes ne
  // partent qu'une fois validés par Will (`server/qualiopi/formateurs-independants/envois.ts`).
  ...ENTREES_FORMATEUR_INDEPENDANT,
};

/**
 * Ce worker connaît-il ce nom de gabarit ? Faux pour un nom émis par une application plus récente
 * que le worker (fenêtre de déploiement, lot S3) : le worker le reporte au lieu de planter.
 */
/**
 * Gabarits dont le rendu ne porte JAMAIS le lien personnel de l'espace (plan 6.1) : ni bouton
 * « Ouvrir mon espace », ni « Lien perdu ? », même si la charge porte `lienEspace`.
 */
export const GABARITS_SANS_LIEN_ESPACE: ReadonlySet<string> = new Set([
  "apporteur-compte-a-confirmer",
  "apporteur-compte-demande-bloquee",
  "apporteur-compte-change",
  "apporteur-compte-refuse",
  "apporteur-compte-expire",
  "apporteur-coordonnees-corrigees",
  "apporteur-email-a-confirmer",
  "apporteur-email-alerte-ancienne",
  "apporteur-email-deja-utilisee",
  "apporteur-email-change",
  "apporteur-email-demande-bloquee",
]);

export function estGabaritConnu(name: string): name is EmailJobName {
  return Object.prototype.hasOwnProperty.call(TEMPLATES, name);
}

/** Tous les noms de templates email enregistrés (pour tests de couverture). */
export const EMAIL_TEMPLATE_NAMES = Object.keys(TEMPLATES) as EmailJobName[];

/**
 * Famille du gabarit, lue dans le HTML rendu : le châssis l'estampille sur le
 * `<body>` (`data-famille`). Une seule source — le gabarit — et aucune table à
 * tenir à jour. Null si le HTML n'est pas passé par `EmailLayout`.
 */
export function familleDuHtml(html: string): FamilleEmail | null {
  const m = /data-famille="([ABCD])"/.exec(html);
  return m ? (m[1] as FamilleEmail) : null;
}

/**
 * Objet d'un gabarit SANS rendu — lot 2 (2026-09-02). Sert à la corbeille de
 * validation, qui doit afficher quelque chose de lisible avant tout rendu.
 */
export function sujetDuGabarit(
  name: EmailJobName,
  locale: Locale,
  payload: Record<string, unknown>,
): string {
  return TEMPLATES[name].subject(locale, payload);
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  /** Famille du gabarit rendu (lue dans le châssis) — null si le rendu n'est pas passé par `EmailLayout`. */
  famille: FamilleEmail | null;
}

export async function renderEmailTemplate(
  name: EmailJobName,
  locale: Locale,
  payload: Record<string, unknown>,
  /**
   * Destinataire — lot 1b (2026-09-02). Quand il est connu, le pied de page
   * des familles B, C et D porte son lien d'opposition signé. Le worker le
   * fournit toujours ; les aperçus de la console et les tests peuvent l'omettre.
   */
  contexte: { destinataire?: string | null; apercu2027?: boolean } = {},
): Promise<RenderedEmail> {
  const tpl = TEMPLATES[name];
  const Component = tpl.component;
  // Objet réécrit à la main (gabarits `apporteur-*` modifiables) : il prime sur l'objet par défaut.
  const subject = objetLibrePourGabarit(name, payload) ?? tpl.subject(locale, payload);
  // Données propres à CE rendu (lien d'opposition du destinataire) : portées par un contexte
  // asynchrone créé ici, jamais par une variable de module — deux rendus s'entrelacent (`await`).
  const donnees = {
    oppositionHref: contexte.destinataire ? urlOpposition(contexte.destinataire) : null,
    // « Ouvrir mon espace » : seulement pour un e-mail d'apporteur qui porte son lien (2026-10-09).
    lienEspace:
      !GABARITS_SANS_LIEN_ESPACE.has(name) &&
      (name.startsWith("apporteur-") || estGabaritFormateurIndependant(name)) &&
      typeof payload.lienEspace === "string"
        ? payload.lienEspace
        : null,
    // Habillage commun de la famille apporteur : salutation, signature, mention des liens perso.
    habillageApporteur: habillageApporteur(name, payload),
    sansSignature: payload.sansSignature === true,
    // « Lien perdu ? » dans le pied : seulement pour un e-mail adressé à un apporteur, c'est-à-dire
    // un gabarit `apporteur-*` dont `envoyer()` a posé le lien de l'espace (2026-11-25).
    espaceApporteur:
      !GABARITS_SANS_LIEN_ESPACE.has(name) &&
      name.startsWith("apporteur-") &&
      typeof payload.lienEspace === "string",
  };
  // Injecte les stats avis RÉELLES (DB, cache 15 min) dans le bandeau de confiance de tous les
  // templates, sans changer chaque template. Variable de module re-posée avant chaque `render` :
  // deux rendus PEUVENT s'entrelacer, mais la valeur est la même pour tous les destinataires
  // (statistiques publiques) — un entrelacement n'y change rien.
  const reviewStats = await getPublishedReviewStats();
  const element = <Component locale={locale} payload={payload} />;
  // Refonte 2027 (lot E0) : posé seulement si l'interrupteur de la famille ou l'aperçu l'allume.
  const chassis = chassisAlternatifPour(name, contexte, { locale, payload, subject, donnees });
  const donneesRendu = chassis ? { ...donnees, chassisAlternatif: chassis } : donnees;
  const { html, text } = await avecDonneesRendu(donneesRendu, async () => {
    setReviewStats(reviewStats);
    const html = await render(element, { pretty: false });
    setReviewStats(reviewStats);
    const text = await render(element, { plainText: true });
    return { html, text };
  });
  const famille = familleDuHtml(html);
  return { subject, html, text, famille };
}
