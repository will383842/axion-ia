// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — la FICHE d'un apporteur.
// Refonte lot 2 (2026-12-04) : un en-tête fixe (nom, statut, UNE action principale, toujours à
// droite) et six onglets pilotés par `?onglet=`, sur le modèle de `qualiopi/clients`. Seul
// l'onglet actif est lu. Aucune action serveur n'est modifiée : seul l'emplacement des boutons change.
// IMP-19 (2026-12-16) : avec l'interrupteur de la console V10 ALLUMÉ, huit onglets (maquette console v5)
// — Dossier et pièces · Contrat · Documents · Supports · Page web · Activité · Échanges · Fin de
// contrat — plus « Connexions » pour qui en a le droit. Les blocs changent d'onglet, aucun n'est
// modifié ni ajouté ; l'ancien onglet « Réseau » est réparti (parrainage → Dossier, vigilance et solde
// → Contrat) et son adresse redirigée. ÉTEINT (défaut), la fiche reste strictement celle de `main`.

import { lireEcartes } from "@/server/crm-sync/reseau-apporteur";
import { contratDejaSigne } from "@/features/apporteurs-reseau/contrat-deja-signe";
import { libellePalierFormation } from "@/features/apporteurs-reseau/regles";
import {
  LIBELLE_ACTIVITE,
  libelleStatutApporteur,
  MOTS_RESEAU,
  PREFIXE_PALIER_REPRISE_MOT,
} from "@/features/apporteurs-reseau/mots-reseau";
import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import { MOTIF_FACTURE_APPORTEUR } from "@/features/apporteurs-reseau/contrat-primes-reglement";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminBadge, AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { ConnexionsEspace } from "@/components/admin/apporteurs/fiche/ConnexionsEspace";
import { DerniereConnexion } from "@/components/admin/apporteurs/fiche/DerniereConnexion";
import {
  lireConnexions,
  resumeConnexions,
} from "@/features/apporteurs-reseau/journal-connexions-lecture";
import { LienVoirEspace } from "@/components/admin/apporteurs/espace/LienVoirEspace";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { EnvoiLienDossier, ParrainEtNote } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { ChangerRegimeTva } from "@/components/admin/apporteurs/fiche/ChangerRegimeTva";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";
import { EmailsEnvoyesApporteur } from "@/components/admin/apporteurs/fiche/EmailsEnvoyesApporteur";
import { lireEmailsEnvoyesDeLApporteur } from "@/features/admin-emails/emails-de-l-apporteur";
import { BlocPageEquipe } from "@/components/admin/apporteurs/fiche/BlocPageEquipe";
import { PhotoApporteur } from "@/components/admin/apporteurs/fiche/PhotoApporteur";
import {
  lireFichesEquipeALier,
  lirePageEquipeDeLApporteur,
} from "@/features/apporteurs-reseau/page-equipe-console";
import { BlocSyncCrm } from "@/components/admin/apporteurs/fiche/BlocSyncCrm";
import { lireSuiviReseau, type SuiviReseau } from "@/server/crm-sync/suivi-reseau";
import { lireEtapeRecue } from "@/server/crm-sync/bilan-etapes";
import { LIBELLE_ETAPE_CRM } from "@/lib/commercial-application/etapes-crm";
import { isCrmReseauEtapesConsoleEnabled } from "@/server/crm-sync/config";
import { LienCrm } from "@/components/admin/apporteurs/fiche/LienCrm";
import { lireLienCrm } from "@/server/crm-sync/lien-crm";
import { BlocRendezVousCalendly } from "@/components/admin/apporteurs/fiche/BlocRendezVousCalendly";
import { lireRendezVousCalendlyDeLaFiche } from "@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche";
import { DocumentsRemis } from "@/components/admin/apporteurs/fiche/DocumentsRemis";
import { lireDocumentsRemisDeLApporteur } from "@/features/apporteurs-reseau/documents-annexes-console";
import { HistoriqueEmails } from "@/components/admin/apporteurs/fiche/HistoriqueEmails";
import { RelevesMensuels } from "@/components/admin/apporteurs/fiche/RelevesMensuels";
import { lireRelevesDeLApporteur } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { BlocChangementsAdresse } from "@/components/admin/apporteurs/fiche/BlocChangementsAdresse";
import { CorrigerCoordonnees } from "@/components/admin/apporteurs/fiche/CorrigerCoordonnees";
import { lireChangementsAdresse } from "@/features/apporteurs-reseau/changements-adresse-console";
import { CorrigerNom } from "@/components/admin/apporteurs/fiche/CorrigerNom";
import { BlocCarnet } from "@/components/admin/apporteurs/fiche/BlocCarnet";
import { BlocDecision } from "@/components/admin/apporteurs/fiche/BlocDecision";
import { DecisionDossier } from "@/components/admin/apporteurs/fiche/DecisionDossier";
import {
  NomEtEntreprise,
  NomEtEntrepriseEnCours,
} from "@/components/admin/apporteurs/fiche/NomEtEntreprise";
import { NomRegistre, NomRegistreEnCours } from "@/components/admin/apporteurs/fiche/NomRegistre";
import { MessagesRecus } from "@/components/admin/apporteurs/fiche/MessagesRecus";
import { LienArchive } from "@/components/admin/apporteurs/fiche/LienArchive";
import { BlocAvenant } from "@/components/admin/apporteurs/fiche/BlocAvenant";
import { BlocAvenantPage } from "@/components/admin/apporteurs/fiche/BlocAvenantPage";
import { BandeauPreuveContrat } from "@/components/admin/apporteurs/fiche/BandeauPreuveContrat";
import { lireAvenantPageConsole } from "@/features/apporteurs-reseau/avenant-page/proposition";
import { BlocPageProvisoire } from "@/components/admin/apporteurs/fiche/BlocPageProvisoire";
import { RetraitDuReseau } from "@/components/admin/apporteurs/fiche/RetraitDuReseau";
import {
  argentEnJeu,
  etatSuppression,
  refusSuppression,
  retraitDe,
} from "@/features/apporteurs-reseau/retrait";
import {
  CumulVigilance,
  FinDeVie,
  SoldeNegatifFiche,
} from "@/components/admin/apporteurs/fiche/FinDeVieEtVigilance";
import { CarteSonEspace } from "@/components/admin/apporteurs/espace/CarteSonEspace";
import { lireMessagesRecus } from "@/features/apporteurs-reseau/messages-recus";
import { marquerMessageReponduAction } from "@/features/apporteurs-reseau/actions-messages";
import {
  LIBELLE_EN_PREAVIS,
  PHRASE_ESPACE_OUVERT,
  phraseFinDeContrat,
} from "@/features/apporteurs-reseau/preavis-textes";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";
import { lireSoldeNegatif } from "@/features/apporteurs-reseau/solde-negatif";
import { preparerDemandePieces } from "@/features/apporteurs-reseau/verification";
import {
  lireSuiviDemandePieces,
  lireSuiviEnvoiContrat,
} from "@/features/apporteurs-reseau/suivi-envoi-contrat";
import { siretDe } from "@/features/apporteurs-reseau/siret-apporteur";
import {
  CompteursPresentation,
  lireCompteursPresentation,
  type CompteursPresentationVus,
} from "./compteurs-presentation";
import { lirePresentePar, PresentePar, type PresenteParVu } from "./presente-par";
import {
  PiecesVerification,
  type DemandePiecesAffichee,
  type PieceAffichee,
} from "@/components/admin/apporteurs/fiche/PiecesVerification";
import { HistoriquePieces } from "@/components/admin/apporteurs/fiche/HistoriquePieces";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import {
  LIBELLE_STATUT_APPORTEUR,
  lireChangementsRegimeTva,
  lireFicheApporteur,
  lirePiecesHistorique,
  lirePhotoCourante,
  lireHistoriqueEmailsApporteurDetail,
} from "@/features/apporteurs-reseau/requetes-console";
import {
  STATUTS_JURIDIQUES,
  euros,
  piecesObligatoiresManquantes,
} from "@/features/apporteurs-reseau/regles";
import {
  CLE_REGISTRE_INDISPONIBLE,
  CLE_REGISTRE_RAISON,
} from "@/features/apporteurs-reseau/signature-regles";
import { etatPieceKbis } from "@/features/apporteurs-reseau/regles-kbis";
import { EtatKbis } from "@/components/admin/apporteurs/fiche/EtatKbis";
import { lireAvenantPourLaConsole } from "@/features/apporteurs-reseau/avenant/console";
import { VERSION_AVENANT_CIBLE } from "@/features/apporteurs-reseau/avenant/console-texte";
import { dateEffetAvenant } from "@/features/apporteurs-reseau/regle-attribution";
import { libelleVersionFiche } from "@/features/apporteurs-reseau/avenant/libelle-version-fiche";
import {
  lireReservations,
  suitLaRegleRendezVous,
} from "@/features/apporteurs-reseau/reservation-presentation";
import { AffecterDeForce } from "@/components/admin/apporteurs/fiche/AffecterDeForce";
import { lireAffectationsDe } from "@/features/apporteurs-reseau/affectations-console";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { EnTeteFicheApporteur } from "@/components/admin/apporteurs/v10/fiche/EnTeteFicheApporteur";
import { OngletActiviteV10 } from "@/components/admin/apporteurs/v10/fiche/OngletActiviteV10";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { SectionEmailsManuels } from "@/components/admin/email-manuel/SectionEmailsManuels";
import { gardePage } from "@/server/auth/garde-page";
import { PourquoiMontantDeLaCommission } from "@/components/admin/apporteurs/v10/fiche/PourquoiMontantDeLaCommission";
import {
  peutEngager,
  peutLireContratEtPiecesApporteur,
  peutOuvrirDossierApporteur,
  peutVoirConnexionsApporteur,
  peutVoirEspaceApporteur,
  peutVoirPhotoApporteur,
} from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<{
    onglet?: string;
    page?: string;
    auto?: string;
    retour?: string;
    erreur?: string;
    retrait?: string;
    retraitErreur?: string;
    sceau?: string;
  }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jour = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
const jourHeure = (d: Date) =>
  `${jour(d)} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`;

const LIBELLE_PRESENTATION: Record<string, string> = {
  reservee: "Réservée, en attente de réponse",
  confirmee: "Protégée",
  deja_connue: "Déjà connue",
  hors_champ: "Hors champ",
  dementie: "Démentie par l'entreprise",
  terminee: "Terminée",
};

const LIBELLE_COMMISSION: Record<string, string> = {
  a_qualifier: "À qualifier",
  due: "À verser",
  en_attente_vigilance: "En attente des pièces URSSAF",
  versee: "Versée",
  reprise: "Reprise",
  annulee: "Annulée",
  retenue: "Retenue (manquement, avoir émis)",
};

const ONGLETS = [
  "dossier",
  "contrat",
  "activite",
  "echanges",
  "connexions",
  "reseau",
  "fin",
] as const;
/** IMP-19 : les onglets de la console V10 (interrupteur allumé), dans l'ordre de la maquette v5. */
const ONGLETS_V10 = [
  "dossier",
  "contrat",
  "documents",
  "supports",
  "web",
  "activite",
  "echanges",
  "connexions",
  "fin",
] as const;
type Onglet = (typeof ONGLETS)[number] | (typeof ONGLETS_V10)[number];

const LIBELLE_ONGLET: Readonly<Record<Onglet, string>> = {
  dossier: "Dossier et pièces",
  contrat: "Contrat",
  documents: "Documents",
  supports: "Supports",
  web: "Page web",
  activite: "Activité",
  echanges: "Échanges",
  connexions: "Connexions",
  reseau: "Réseau",
  fin: "Fin de contrat",
};

/**
 * Anciennes adresses : aucune ne casse. `#resiliation` ne part jamais au serveur (un fragment ne
 * quitte pas le navigateur) : les liens internes écrivent donc `?onglet=fin#resiliation`.
 */
const ANCIENS_ONGLETS: Readonly<Record<string, Onglet>> = {
  resiliation: "fin",
  commissions: "activite",
  pieces: "dossier",
  messages: "echanges",
};

/** Un dossier signé s'ouvre sur l'activité (l'argent), tous les autres sur le dossier. */
function ongletParDefaut(statut: string): Onglet {
  return statut === "signe" ? "activite" : "dossier";
}

function ongletDemande(demande: string | undefined, v10: boolean): Onglet | null {
  if (!demande) return null;
  // IMP-19 : sans l'ancien « Réseau », son adresse mène au dossier, où se trouve le parrainage.
  const d = (v10 && demande === "reseau" ? "dossier" : ANCIENS_ONGLETS[demande]) ?? demande;
  return (v10
    ? (ONGLETS_V10 as ReadonlyArray<string>)
    : (ONGLETS as ReadonlyArray<string>)
  ).includes(d)
    ? (d as Onglet)
    : null;
}

/** L'unique action principale de l'en-tête : elle dépend de l'état et mène à l'onglet du geste. */
function actionPrincipale(statut: string, base: string): { libelle: string; href: string } | null {
  if (statut === "a_verifier")
    return { libelle: "Vérifier le dossier", href: `${base}?onglet=dossier` };
  if (statut === "dossier_en_cours")
    return { libelle: "Envoyer le lien du dossier", href: `${base}?onglet=contrat` };
  if (statut === "a_completer")
    return { libelle: "Renvoyer le lien du dossier", href: `${base}?onglet=contrat` };
  if (statut === "signe")
    return { libelle: "Voir les commissions", href: `${base}?onglet=activite#commissions` };
  return null;
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap justify-between gap-[var(--space-admin-2)] border-b border-[color:var(--color-admin-border)] py-[var(--space-admin-2)] last:border-b-0">
      <span className="text-[color:var(--color-admin-fg-muted)]">{libelle}</span>
      <span className="max-w-full min-w-0 text-right font-medium [overflow-wrap:anywhere]">
        {valeur ?? "—"}
      </span>
    </div>
  );
}

function ReserveAdmin({ quoi }: { quoi: string }) {
  return (
    <AdminCard as="section">
      <p className="text-[color:var(--color-admin-fg-muted)]">
        {quoi} : réservé à l&apos;administration.
      </p>
    </AdminCard>
  );
}

const MASQUE = "Réservé aux rôles autorisés";

export default async function FicheApporteurPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const sp = await searchParams;
  const { onglet: ongletBrut, page: pageBrute, auto, sceau } = sp;
  // Recette 99, N2 : seul un message scellé par une action est affiché, jamais un texte d'adresse.
  const retour = messageScelle("retour", sp.retour, sceau);
  const erreur = messageScelle("erreur", sp.erreur, sceau);
  const retrait = messageScelle("retrait", sp.retrait, sceau);
  const retraitErreur = messageScelle("retraitErreur", sp.retraitErreur, sceau);
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!UUID.test(id)) notFound();
  const fiche = await lireFicheApporteur(id.toLowerCase());
  if (!fiche) notFound();
  const { dossier: d } = fiche;
  const base = `/fr/${adminPrefix}/apporteurs`;
  const ficheHref = `${base}/${d.id}`;
  const baseEmails = `/fr/${adminPrefix}/emails-envoyes`;
  // Une ancienne adresse (`?onglet=resiliation`) est redirigée vers le nom d'aujourd'hui.
  // IMP-19 : l'interrupteur de la console V10 choisit entre les huit onglets et les sept d'aujourd'hui.
  const v10 = consoleV10Active();
  const demande = ongletDemande(ongletBrut, v10);
  if (ongletBrut && demande && ongletBrut !== demande) redirect(`${ficheHref}?onglet=${demande}`);
  // « Connexions » : données de connexion de la personne, réservées à `peutVoirConnexionsApporteur`.
  // Un rôle sans ce droit ne reçoit ni l'onglet ni sa lecture : `?onglet=connexions` retombe sur le défaut.
  const voitConnexions = peutVoirConnexionsApporteur(acces.role);
  const ongletOuvert = demande === "connexions" && !voitConnexions ? null : demande;
  const onglet: Onglet = ongletOuvert ?? ongletParDefaut(d.statut);

  // Un compte de consultation (`reader`) ne lit pas les données personnelles de l'apporteur.
  const voitPii = peutOuvrirDossierApporteur(acces.role);
  const voitEspace = peutVoirEspaceApporteur(acces.role);
  // Les gestes (juger, déposer, corriger, décider) : mêmes fonctions que les gardes serveur. Un
  // bouton qui échouerait au clic n'est pas affiché. LA LECTURE du contrat et des pièces, elle,
  // n'est jamais masquée ici (décision du 2026-12-04 : responsable qualité et secrétaire gardent
  // l'accès en lecture) : seul `voitPii` la gouverne.
  const peutAgir = peutEngager(acces.role, "contresigner");
  // Contrat signé et pièces : lecture seule ouverte à la qualité et au secrétariat (04/12/2026).
  const voitContratEtPieces = peutLireContratEtPiecesApporteur(acces.role);
  // Historique des e-mails : administrateurs seulement (les objets citent des montants, des noms).
  const voitEmails = peutVoirEmailsDesFiches(acces.role);
  // Photo (console seulement) : lue et affichée pour qui voit les données personnelles, sinon rien.
  const peutPhoto = peutVoirPhotoApporteur(acces.role);
  // Règle : une photo que cet écran ne peut pas afficher n'a aucun lien (null), jamais un lien qui
  // mène à un refus. Les autres pièces gardent leur lien.
  const lienDe = (type: string, pieceId: string): string | null =>
    !voitContratEtPieces || (type === "photo" && !peutPhoto)
      ? null
      : `${base}/${d.id}/pieces/${pieceId}`;

  // En-tête (toujours lu) : SIREN, retrait, photo. Avec eux, le suivi CRM (fiche CRM6) et le lien, pour un
  // contrat signé ou terminé et sur le seul onglet qui les montre. `null` si le canal ou le lien est éteint.
  const montreCrm =
    (d.statut === "signe" || d.statut === "resilie") && onglet === (v10 ? "dossier" : "reseau");
  const [retireAt, siret, photo, suiviLu, lienCrm] = await Promise.all([
    retraitDe(d.id),
    siretDe(d.id),
    peutPhoto ? lirePhotoCourante(d.id).catch(() => null) : Promise.resolve(null),
    montreCrm ? lireSuiviReseau(d.id) : Promise.resolve(null),
    montreCrm ? lireLienCrm(d.id) : Promise.resolve(null),
  ]);
  const etapeRecue =
    suiviLu?.etat === "synchronise" && isCrmReseauEtapesConsoleEnabled()
      ? await lireEtapeRecue(d.id, new Date())
      : null;
  const suiviCrm: SuiviReseau | null =
    suiviLu?.etat === "synchronise" && etapeRecue
      ? { ...suiviLu, etape: LIBELLE_ETAPE_CRM[etapeRecue] }
      : suiviLu;
  // Dernière connexion (en-tête) : lue seulement pour qui a le droit. Jamais d'exception.
  const resumeCnx = voitConnexions ? await resumeConnexions(d.id) : null;
  const principale = actionPrincipale(d.statut, ficheHref);
  const nomComplet = `${d.prenom} ${d.nom}`.trim();
  // IMP-24 : « En préavis » (11.1) dans l'en-tête et le bandeau « Fin du contrat ». Lecture seule.
  const finEnCours =
    d.statut === "signe" ? await lireResiliationEnCours(d.id).catch(() => null) : null;
  const enPreavis = finEnCours?.preavis === true;
  // Demande d'effacement sur un contrat en cours : le CRM le reçoit « suspendu ». Aucun droit ne change ici.
  const effacementDemande =
    d.statut === "signe" &&
    (await lireEcartes([d.id])
      .then((ecartes) => ecartes.has(d.id))
      .catch(() => false));
  // « Suspendu au CRM » ne se dit que si le CRM a déjà reçu la personne (canal allumé) : le « suspendu » part
  // alors au passage suivant. Jamais reçue ou canal éteint : le CRM n'en sait rien.
  const suiviEcarte = effacementDemande ? await lireSuiviReseau(d.id).catch(() => null) : null;
  const suspenduAuCrm =
    suiviEcarte?.etat === "synchronise" || suiviEcarte?.etat === "dernier_essai_echoue";
  const statutAffiche = enPreavis
    ? { libelle: LIBELLE_EN_PREAVIS, ton: "warning" as const }
    : {
        libelle: libelleStatutApporteur(LIBELLE_STATUT_APPORTEUR[d.statut], d.statut, v10),
        ton: TON_STATUT[d.statut],
      };
  // Console V10 (interrupteur éteint par défaut) : nouvel en-tête ; éteint, l'ancien, inchangé.
  const enTeteV10 = v10
    ? await EnTeteFicheApporteur({
        fiche,
        statut: statutAffiche,
        retire: Boolean(retireAt),
        voitPii,
        peutAgir,
        lienPhoto: photo ? `${base}/${d.id}/pieces/${photo.id}` : null,
        peutPhoto,
        voitEspace,
        onglet,
        adminPrefix,
        principale,
        derniereConnexion: resumeCnx ? <DerniereConnexion resume={resumeCnx} /> : null,
        baseEmailsEnvoyes: voitEmails ? baseEmails : null,
      })
    : null;

  let contenu: React.ReactNode = null;
  switch (onglet) {
    case "dossier":
      contenu = await OngletDossier({
        fiche,
        baseEmails,
        siret,
        voitPii,
        voitEmails,
        peutAgir,
        role: acces.role,
        lienDe,
        parrainage: v10 ? { base, adminPrefix } : null,
        suiviCrm,
        lienCrm,
        base,
        presentePar: await lirePresentePar(d.id, voitPii),
        compteurs: await lireCompteursPresentation(d.id, voitPii),
      });
      break;
    case "contrat":
      contenu = await OngletContrat({
        fiche,
        base,
        baseEmails,
        retireAt,
        voitPii,
        voitContratEtPieces,
        voitEmails,
        peutAgir,
        v10,
      });
      break;
    case "documents":
      contenu = await OngletDocuments({
        fiche,
        adminPrefix,
        voitPii,
        voitEmails,
        role: acces.role,
        peutAgir,
      });
      break;
    case "supports":
      contenu = <OngletSupports role={acces.role} adminPrefix={adminPrefix} apporteurId={d.id} />;
      break;
    case "web":
      contenu = await OngletWeb({ fiche, adminPrefix, voitEmails, role: acces.role });
      break;
    case "activite":
      contenu = await OngletActivite({
        fiche,
        base,
        adminPrefix,
        voitPii,
        voitEmails,
        role: acces.role,
        v10,
      });
      if (v10) contenu = <OngletActiviteV10 fiche={fiche}>{contenu}</OngletActiviteV10>;
      break;
    case "echanges":
      contenu = await OngletEchanges({
        erreur,
        fiche,
        adminPrefix,
        voitPii,
        voitEmails,
        voitContratEtPieces,
        peutAgir,
        v10,
      });
      break;
    case "connexions": {
      const numero = Number.parseInt(pageBrute ?? "1", 10);
      const avecAutomatiques = auto === "1";
      const [lecture, resume] = await Promise.all([
        lireConnexions(d.id, {
          page: Number.isInteger(numero) && numero >= 1 ? numero : 1,
          avecAutomatiques,
        }),
        resumeCnx ?? resumeConnexions(d.id),
      ]);
      contenu = (
        <ConnexionsEspace
          lecture={lecture}
          resume={resume}
          ficheHref={ficheHref}
          avecAutomatiques={avecAutomatiques}
        />
      );
      break;
    }
    case "reseau":
      contenu = await OngletReseau({ fiche, base, adminPrefix, suiviCrm, lienCrm, peutAgir });
      break;
    case "fin":
      contenu = await OngletFin({
        fiche,
        retireAt,
        nomComplet,
        messages: { retour, erreur, retrait, retraitErreur },
        ficheHref,
        resiliationNotifiee: finEnCours,
      });
      break;
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={base} className="text-[length:var(--text-admin-sm)] underline">
        ← Apporteurs
      </Link>
      {enPreavis && finEnCours ? (
        <p role="status" data-bandeau-preavis className="admin-alert admin-alert-warning">
          <strong>{phraseFinDeContrat(finEnCours.dernierJourCourt, true)}</strong>{" "}
          {PHRASE_ESPACE_OUVERT}
        </p>
      ) : null}
      {effacementDemande ? (
        <p role="status" className="admin-alert admin-alert-error">
          {suspenduAuCrm ? "Suspendu au CRM : demande" : "Demande"} d&apos;effacement en cours. Ses
          droits sur ce site ne changent pas.
        </p>
      ) : null}

      {enTeteV10 ?? (
        <div className="flex flex-col gap-[var(--space-admin-4)] sm:flex-row sm:items-start">
          {voitPii ? (
            <PhotoApporteur
              apporteurId={d.id}
              prenom={d.prenom}
              nom={d.nom}
              lienPhoto={photo ? `${base}/${d.id}/pieces/${photo.id}` : null}
              peutDeposer={peutPhoto}
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <AdminPageHeader
              title={nomComplet || "Apporteur"}
              meta={
                <span className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                  <AdminBadge plein tone={statutAffiche.ton}>
                    {statutAffiche.libelle}
                  </AdminBadge>
                  {retireAt ? (
                    <AdminBadge plein tone="neutral">
                      Retiré du réseau
                    </AdminBadge>
                  ) : null}
                  {d.denomination ? <span>{d.denomination}</span> : null}
                  {d.siren ? <span>SIREN {d.siren}</span> : null}
                  {resumeCnx ? <DerniereConnexion resume={resumeCnx} /> : null}
                </span>
              }
              {...(principale || voitEspace
                ? {
                    actions: (
                      <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                        {/* Même garde que la route /espace : `peutVoirEspaceApporteur`, aucun rôle de plus. */}
                        <LienVoirEspace
                          role={acces.role}
                          adminPrefix={adminPrefix}
                          apporteurId={d.id}
                        />
                        {principale ? (
                          <Link href={principale.href} className="admin-button-cta">
                            {principale.libelle}
                          </Link>
                        ) : null}
                      </div>
                    ),
                  }
                : {})}
            />
          </div>
        </div>
      )}

      {v10 && voitEspace ? (
        <CarteSonEspace
          apporteurId={d.id}
          nomComplet={nomComplet}
          emprunt={await empruntPourLaFiche(d.id)}
        />
      ) : null}

      <AdminFilterTabs
        current={onglet}
        options={(v10 ? ONGLETS_V10 : ONGLETS)
          .filter((o) => o !== "connexions" || voitConnexions)
          .map((o) => ({
            value: o,
            label: LIBELLE_ONGLET[o],
            href: `${ficheHref}?onglet=${o}`,
          }))}
      />

      {/* Le porteur du message de réussite vit ICI, hors des onglets : après la contresignature le
          statut passe à « signe », l'onglet par défaut change et l'onglet dossier est démonté. La clé
          évite qu'un message d'une fiche reste affiché sur celle d'un autre apporteur. */}
      <BlocDecision key={d.id}>{contenu}</BlocDecision>

      {peutAgir ? await BlocCarnet({ apporteurId: d.id }) : null}

      {await SectionEmailsManuels({
        role: acces.role,
        entiteType: "ApporteurReseau",
        entiteId: d.id,
      })}
    </div>
  );
}

/**
 * IMP-25 : l'emprunt en cours ouvert par CET admin (cookie signé), pour la carte « Son espace ».
 * Chargement paresseux (session, cookies) : jamais bloquant, `null` au moindre doute.
 */
async function empruntPourLaFiche(
  apporteurId: string,
): Promise<{ mode: "consultation" | "action"; expireA: number } | null> {
  try {
    const { empruntEnCours } = await import("@/features/apporteurs-reseau/emprunt/session-admin");
    const s = await empruntEnCours(apporteurId);
    return s ? { mode: s.mode, expireA: s.expireA } : null;
  } catch {
    return null;
  }
}

type Fiche = NonNullable<Awaited<ReturnType<typeof lireFicheApporteur>>>;

const TON_STATUT = {
  dossier_en_cours: "neutral",
  a_verifier: "warning",
  a_completer: "warning",
  signe: "success",
  refuse: "destructive",
  resilie: "neutral",
} as const;

// ───────────────────────── Onglet « Dossier et pièces » ─────────────────────────
async function OngletDossier({
  fiche,
  baseEmails,
  siret,
  voitPii,
  voitEmails,
  peutAgir,
  role,
  lienDe,
  parrainage,
  suiviCrm,
  lienCrm,
  base,
  presentePar,
  compteurs,
}: {
  fiche: Fiche;
  baseEmails: string;
  siret: string | null;
  voitPii: boolean;
  voitEmails: boolean;
  peutAgir: boolean;
  role: string | undefined;
  lienDe: (type: string, pieceId: string) => string | null;
  /** IMP-19 (console V10) : la carte « Parrainage et note », ex-onglet « Réseau ». Null = absente. */
  parrainage: { base: string; adminPrefix: string } | null;
  suiviCrm: SuiviReseau | null;
  lienCrm: string | null;
  base: string;
  /** Null : réglage éteint ou rôle qui ne voit pas les noms. */
  presentePar: PresenteParVu | null;
  /** Null : réglage éteint ou rôle qui ne voit pas les noms. */
  compteurs: CompteursPresentationVus | null;
}) {
  const { dossier: d } = fiche;
  const aVerifier = d.statut === "a_verifier";
  // Historique des changements d'adresse e-mail : masqué, jamais d'exception (table absente = vide).
  const changementsAdresse = voitPii
    ? await lireChangementsAdresse(d.id)
    : { lignes: [], enAttente: null, panne: false };
  // « Demander les pièces » : dossier signé à vérifier seulement (liste lue côté serveur).
  const demandePieces: DemandePiecesAffichee | undefined =
    aVerifier && peutAgir
      ? await (async () => {
          const prep = await preparerDemandePieces(d.id).catch(() => null);
          const dernier = await lireSuiviDemandePieces(d.id).catch(() => null);
          return {
            lignes: prep?.ok ? ((prep.envoi.payload.piecesARenvoyer as string[]) ?? []) : [],
            suivi: dernier
              ? { etat: dernier.etat, le: jour(dernier.le), emailLogId: dernier.emailLogId }
              : null,
            dejaEnvoyee: prep?.ok ? prep.dejaEnvoyeLe !== null : false,
          };
        })()
      : undefined;
  const purgees = new Set(fiche.piecesPurgeesIds);
  const historiquePieces = voitPii
    ? (
        await lirePiecesHistorique(d.id).catch((err: unknown) => {
          // Aucune donnée personnelle au journal : le nom de l'erreur seulement.
          console.error(
            "[apporteur-fiche] lecture de l'historique des pièces en échec :",
            err instanceof Error ? err.name : "erreur inconnue",
          );
          return [];
        })
      ).map((h) => ({
        id: h.id,
        type: h.type,
        libelle: h.libelle,
        statut: h.statut,
        nomFichier: h.nomFichier,
        deposeeLe: jour(h.deposeeAt),
        remplaceeLe: h.remplaceeAt ? jour(h.remplaceeAt) : null,
        purgee: h.purgee,
        deposeePar: h.deposeePar,
        lienOuvrir: lienDe(h.type, h.id),
      }))
    : [];
  const pieces: PieceAffichee[] = d.pieces.map((p) => ({
    id: p.id,
    type: p.type,
    libelle: p.libelle ?? null,
    statut: p.statut,
    motif: p.motif,
    nomFichier: p.nomFichier,
    deposeeLe: jour(p.deposeeAt),
    purgee: purgees.has(p.id),
    lienOuvrir: lienDe(p.type, p.id),
  }));
  const statut =
    STATUTS_JURIDIQUES.find((s) => s.valeur === d.statutJuridique)?.libelle ?? d.statutJuridique;

  return (
    // D1 : le fournisseur `BlocDecision` enveloppe le contenu des onglets (cf. la page) : le
    // message de « Demander les pièces » et celui de la décision remontent au même endroit.
    <>
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        {aVerifier ? (
          <AdminCard as="section" elevation={2}>
            <h2 className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-lg)] font-semibold">
              Dossier signé : à vérifier
            </h2>
            {peutAgir ? (
              <>
                <p className="mb-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
                  Vérifiez chaque pièce, relisez le contrat signé, puis choisissez.
                </p>
                <DecisionDossier
                  apporteurId={d.id}
                  peutJuger
                  piecesManquantes={piecesObligatoiresManquantes(d.pieces)}
                />
              </>
            ) : (
              <p className="text-[color:var(--color-admin-fg-muted)]">
                La décision est réservée à l&apos;administration.
              </p>
            )}
          </AdminCard>
        ) : null}

        {/* Le nom du contrat correspond-il à l'entreprise ? (10/10) Registre relu à l'affichage. */}
        {voitPii && (d.siren || siret) ? (
          <Suspense fallback={<NomEtEntrepriseEnCours />}>
            <NomEtEntreprise prenom={d.prenom} nom={d.nom} siren={d.siren} siret={siret} />
          </Suspense>
        ) : null}

        {d.statut === "a_completer" && d.dernierMessage ? (
          <AdminCard as="section">
            <strong>Complément demandé :</strong> {d.dernierMessage}
          </AdminCard>
        ) : null}

        <div className="grid grid-cols-1 gap-[var(--space-admin-4)] lg:grid-cols-2">
          <AdminCard as="section" className="min-w-0">
            <h2 className="mb-[var(--space-admin-2)] font-semibold">Identité et activité</h2>
            <Ligne libelle="E-mail" valeur={voitPii ? d.email : MASQUE} />
            <Ligne libelle="Téléphone" valeur={voitPii ? d.telephone : MASQUE} />
            <Ligne libelle="SIREN" valeur={d.siren} />
            {siret ? <Ligne libelle="SIRET de l'établissement" valeur={siret} /> : null}
            {voitPii && (d.siren || siret) ? (
              <Suspense fallback={<NomRegistreEnCours />}>
                <NomRegistre siren={d.siren} siret={siret} />
              </Suspense>
            ) : null}
            <Ligne libelle="Adresse" valeur={voitPii ? d.adresse : MASQUE} />
            <Ligne libelle="Où en est le dossier" valeur={statut} />
            <Ligne libelle="Code NAF" valeur={d.codeNaf} />
            {/* Correction du nom (2026-10-08) : tant que le contrat n'est pas signé ; droit
                « contresigner » et contrat signé revérifiés côté serveur. */}
            {voitPii && !d.signeParApporteurAt ? (
              <CorrigerNom
                apporteurId={d.id}
                prenom={d.prenom}
                nom={d.nom}
                peutModifier={peutAgir}
              />
            ) : null}
            {/* Correction de l'e-mail, du téléphone et de l'adresse (PR 2926) : droit
                « valider_changement_iban » (super_admin seul), revérifié côté serveur. Un dossier refusé ne se
                corrige plus (règle du propriétaire) : le serveur le refuse, l'écran ne l'offre pas. */}
            {voitPii && d.statut !== "refuse" && peutEngager(role, "valider_changement_iban") ? (
              <CorrigerCoordonnees
                apporteurId={d.id}
                email={d.email}
                telephone={d.telephone}
                adresse={d.adresse}
                marqueActive={changementsAdresse.lignes.some((l) => l.aVerifier)}
              />
            ) : null}
            {/* Historique des changements d'adresse e-mail (plan 2026-12-12, lot 4) : adresses masquées. */}
            {voitPii ? <BlocChangementsAdresse donnees={changementsAdresse} /> : null}
            {CLE_REGISTRE_INDISPONIBLE in d.declarations ? (
              <Ligne
                libelle="Justificatif d'immatriculation"
                valeur={
                  <EtatKbis
                    raison={d.declarations[CLE_REGISTRE_RAISON]}
                    piece={etatPieceKbis(d.pieces)}
                  />
                }
              />
            ) : null}
          </AdminCard>

          <AdminCard as="section">
            <h2 className="mb-[var(--space-admin-2)] font-semibold">Pièces</h2>
            {voitPii ? (
              <PiecesVerification
                apporteurId={d.id}
                pieces={pieces}
                modifiable={aVerifier || d.statut === "signe"}
                demande={demandePieces}
                baseEmailsEnvoyes={voitEmails ? baseEmails : null}
                peutJuger={peutAgir}
                peutDeposer={peutAgir && d.statut !== "refuse"}
              />
            ) : (
              <p className="text-[color:var(--color-admin-fg-muted)]">
                {pieces.length} pièce(s) au dossier. L&apos;accès aux pièces est réservé aux rôles
                autorisés.
              </p>
            )}
            {voitPii ? <HistoriquePieces pieces={historiquePieces} /> : null}
          </AdminCard>
        </div>

        {presentePar ? <PresentePar vu={presentePar} base={base} /> : null}
        {compteurs ? <CompteursPresentation vu={compteurs} /> : null}

        {parrainage ? (
          <CarteParrainage
            fiche={fiche}
            base={parrainage.base}
            adminPrefix={parrainage.adminPrefix}
            suiviCrm={suiviCrm}
            lienCrm={lienCrm}
            peutAgir={peutAgir}
          />
        ) : null}
      </div>
    </>
  );
}

// ───────────────────────── Onglet « Contrat » ─────────────────────────
async function OngletContrat({
  fiche,
  base,
  baseEmails,
  retireAt,
  voitPii,
  voitContratEtPieces,
  voitEmails,
  peutAgir,
  v10,
}: {
  fiche: Fiche;
  base: string;
  baseEmails: string;
  retireAt: Date | null;
  voitPii: boolean;
  voitContratEtPieces: boolean;
  voitEmails: boolean;
  peutAgir: boolean;
  /** IMP-19 : console V10 allumée — cumul de vigilance et solde négatif se lisent ici. */
  v10: boolean;
}) {
  const { dossier: d } = fiche;
  const jourParisAujourdhui = jourParis(new Date());
  const [changementsTva, avenant, suivi, avenantPage] = await Promise.all([
    lireChangementsRegimeTva(d.id),
    lireAvenantPourLaConsole(d.id),
    lireSuiviEnvoiContrat(d.id),
    lireAvenantPageConsole(d.id).catch(() => null),
  ]);
  // À la fin du contrat, le lien de l'espace est coupé : plus de bouton pour le copier.
  // Seule exception, le mode restreint quand de l'argent est encore dû (attestations).
  const lienPiecesOuvert = d.statut === "resilie" ? await argentEnJeu(d.id) : false;
  // Version réellement signée, complétée par l'avenant 2.8 quand il est accepté ou enregistré.
  const versionSignee =
    typeof fiche.signature?.["version"] === "string" ? fiche.signature["version"] : null;
  const statutAvenant = avenant?.ligne?.statut ?? null;
  const effetAvenant = dateEffetAvenant(avenant?.ligne ?? null);
  // La version que la DERNIÈRE ligne met en place (avenant n° 2 : « 2.11 ») ; sans ligne : la cible du n° 1.
  const cibleAvenant = avenant?.ligne?.versionCible ?? VERSION_AVENANT_CIBLE;
  const libelleVersionSignee = libelleVersionFiche({
    versionSignee,
    ligne: avenant?.ligne ?? null,
    effetLigne: statutAvenant === "enregistre" ? effetAvenant : null,
    precedent: avenant?.precedentEnregistre
      ? {
          versionCible: avenant.precedentEnregistre.versionCible,
          effet: dateEffetAvenant({
            statut: "enregistre",
            enregistreAt: avenant.precedentEnregistre.enregistreAt,
          }),
        }
      : null,
    jour,
    cibleParDefaut: cibleAvenant,
  });
  const lienEspace = d.statut === "a_verifier" || d.statut === "signe";
  // Un dossier fermé (refusé, terminé) ou une fiche retirée du réseau n'envoie plus rien :
  // `preparerLien` le refuse côté serveur, et le bloc le DIT au lieu de montrer un bouton.
  const raisonSansEnvoi = retireAt
    ? "Cette fiche est retirée du réseau : remettez-la dans le réseau pour envoyer."
    : d.statut === "refuse"
      ? "Dossier refusé : plus rien ne peut être envoyé depuis cette fiche."
      : d.statut === "resilie"
        ? "Contrat terminé : plus rien ne peut être envoyé depuis cette fiche."
        : null;
  const compteChangeable = Boolean(retireAt) || d.statut === "resilie";
  const solde = v10 ? await lireSoldeNegatif(d.id) : null;

  return (
    <div className="grid gap-[var(--space-admin-4)] lg:grid-cols-2">
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-2)] font-semibold">Contrat</h2>
        <BandeauPreuveContrat
          statut={d.statut}
          signature={fiche.signature}
          aContratSigne={fiche.aContratSigne}
          noteInterne={fiche.noteInterne}
          peutLire={voitContratEtPieces}
        />
        <Ligne libelle="Date d'entrée" valeur={fiche.creeAt ? jourHeure(fiche.creeAt) : null} />
        <Ligne
          libelle="Signé par l'apporteur"
          valeur={d.signeParApporteurAt ? jourHeure(d.signeParApporteurAt) : null}
        />
        <Ligne
          libelle="Contresigné"
          valeur={d.signeParSocieteAt ? jourHeure(d.signeParSocieteAt) : null}
        />
        {/* Relecture de a1 (08/10) : la version du texte RÉELLEMENT signé par cet apporteur,
            lue dans sa signature archivée — pas la dernière version publiée. */}
        <Ligne
          libelle="Version signée"
          valeur={
            libelleVersionSignee ??
            (d.statut === "signe" || d.statut === "resilie" ? "non enregistrée" : null)
          }
        />
        <div className="mt-[var(--space-admin-3)] flex flex-wrap gap-[var(--space-admin-2)]">
          {voitContratEtPieces && fiche.aContratApporteur ? (
            <a
              className="admin-button-secondary"
              href={`${base}/${d.id}/contrat?quel=apporteur`}
              target="_blank"
              rel="noreferrer"
            >
              Contrat signé par l&apos;apporteur
            </a>
          ) : null}
          {voitContratEtPieces && fiche.aContratSigne ? (
            <a
              className="admin-button-secondary"
              href={`${base}/${d.id}/contrat?quel=signe`}
              target="_blank"
              rel="noreferrer"
            >
              Contrat signé des deux parties
            </a>
          ) : null}
        </div>
        {/* Contrat et documents : le SUIVI est visible sur la fiche de tout apporteur — même
            fermée. Les boutons ne s'affichent que si un envoi a un sens, jamais sans aperçu. */}
        <div className="mt-[var(--space-admin-4)]">
          <EnvoiLienDossier
            apporteurId={d.id}
            contratSigne={d.statut === "signe" && fiche.aContratSigne}
            lienEspace={lienEspace}
            suivi={suivi}
            // R5 : l'envoi est réservé aux administrateurs (`contresigner`), le suivi reste lu.
            raisonSansEnvoi={
              peutAgir ? raisonSansEnvoi : "Les envois sont réservés à l'administration."
            }
            baseEmailsEnvoyes={voitEmails ? baseEmails : null}
          />
        </div>
        {d.statut === "resilie" && lienPiecesOuvert && peutAgir ? (
          <div className="mt-[var(--space-admin-4)]">
            <LienArchive apporteurId={d.id} />
          </div>
        ) : null}
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-2)] font-semibold">
          {avenant?.aProposer !== undefined ? "Avenants du contrat" : "Avenant 2.8"}
        </h2>
        <BlocAvenant
          {...(avenant?.aProposer !== undefined ? { aProposer: avenant.aProposer } : {})}
          apporteurId={d.id}
          eligibilite={avenant?.eligibilite ?? false}
          versionSignee={avenant?.versionSignee ?? null}
          ligne={
            avenant?.ligne
              ? {
                  statut: avenant.ligne.statut,
                  proposeLe: jour(avenant.ligne.proposeAt),
                  relanceLe: avenant.ligne.relanceAt ? jour(avenant.ligne.relanceAt) : null,
                  accepteLe: avenant.ligne.accepteAt ? jour(avenant.ligne.accepteAt) : null,
                  enregistreLe: avenant.ligne.enregistreAt
                    ? jour(avenant.ligne.enregistreAt)
                    : null,
                  aPreuve: avenant.ligne.aPreuve,
                  pdfHref: avenant.ligne.pdfCle ? `${base}/${d.id}/avenant/pdf` : null,
                  ...(avenant.aProposer !== undefined ||
                  avenant.ligne.versionCible === "2.11" ||
                  avenant.ligne.versionCible === "2.12" ||
                  avenant.ligne.versionCible === "2.13"
                    ? { versionCible: avenant.ligne.versionCible }
                    : {}),
                }
              : null
          }
          relancePossible={avenant?.relancePossible ?? false}
          enregistrable={avenant?.enregistrable ?? false}
        />
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-2)] font-semibold">
          Avenant — Demandes reçues par votre page
        </h2>
        <BlocAvenantPage apporteurId={d.id} vue={avenantPage} />
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-2)] font-semibold">TVA et compte bancaire</h2>
        <Ligne
          libelle="TVA"
          valeur={
            d.regimeTva === "assujetti"
              ? `Facture la TVA (${d.numeroTva ?? "numéro manquant"})`
              : d.regimeTva
                ? "Ne facture pas la TVA (293 B)"
                : null
          }
        />
        {/* Changement de régime après la signature (contrat 2.8, art. 4.7 et 6.3) : droit
            « contresigner », contrat signé et date revérifiés côté serveur. */}
        {changementsTva
          .filter((c) => !c.annule && c.effetAu > jourParisAujourdhui)
          .map((c) => (
            <Ligne
              key={c.id}
              libelle="Changement prévu"
              valeur={`le ${c.effetAu.split("-").reverse().join("/")} : ${
                c.regimeTva === "assujetti"
                  ? `facturera la TVA (${c.numeroTva ?? "numéro manquant"})`
                  : "ne facturera plus la TVA (293 B)"
              }`}
            />
          ))}
        {voitPii && peutAgir && d.statut === "signe" ? (
          <ChangerRegimeTva
            apporteurId={d.id}
            regimeActuel={d.regimeTva}
            historique={changementsTva.map((c) => ({
              id: c.id,
              libelle:
                c.regimeTva === "assujetti"
                  ? `${c.regimeAvant === "franchise_293b" ? "Franchise → " : ""}facture la TVA${c.numeroTva ? ` (${c.numeroTva})` : ""}`
                  : `${c.regimeAvant === "assujetti" ? "TVA → " : ""}franchise (293 B)`,
              effetLe: c.effetAu.split("-").reverse().join("/"),
              saisiLe: jour(c.saisiAt),
              annule: c.annule,
              aVenir: c.effetAu > jourParisAujourdhui,
            }))}
          />
        ) : null}
        <Ligne
          libelle="IBAN"
          valeur={voitPii ? d.ibanMasque : d.ibanMasque ? "•••• •••• ••••" : null}
        />
        {/* Parcours cassé du plan § 1.1 : la page « nouvelle » disait « ouvrez-la depuis la
            fiche », mais la fiche n'avait aucun lien. Le paramètre lu par la page est `apporteur`. */}
        {voitPii && peutAgir ? (
          <div className="mt-[var(--space-admin-3)]">
            {compteChangeable ? (
              <Link
                href={`${base}/changements-de-compte/nouvelle?apporteur=${d.id}`}
                className="admin-button-secondary"
              >
                Changer le compte bancaire
              </Link>
            ) : (
              <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                Sous contrat, l&apos;apporteur change son compte bancaire depuis son espace.
              </p>
            )}
          </div>
        ) : null}
      </AdminCard>
      {v10 ? <CumulVigilance v={fiche.vigilance} /> : null}
      {solde ? <SoldeNegatifFiche s={solde} /> : null}
    </div>
  );
}

// ───────────────────────── Onglet « Activité » ─────────────────────────
async function OngletActivite({
  fiche,
  base,
  adminPrefix,
  voitPii,
  voitEmails,
  role,
  v10,
}: {
  fiche: Fiche;
  base: string;
  adminPrefix: string;
  voitPii: boolean;
  voitEmails: boolean;
  role: string | undefined;
  /** IMP-19 : console V10 allumée — relevés, page web et e-mails envoyés ont quitté cet onglet. */
  v10: boolean;
}) {
  const { dossier: d } = fiche;
  // Règle de chaque présentation : la ligne de réservation fait foi (règle calculée à la
  // déclaration) ; sans ligne, la présentation est d'avant la règle du rendez-vous.
  // [E10b] Affectations faites par l'administrateur ; le formulaire : super_admin seulement, contrat
  // signé, interrupteur `equipe.affectation_forcee` allumé. Une panne de lecture ne casse pas la fiche.
  const peutAffecter = peutEngager(role, "affecter_de_force") && d.statut === "signe";
  const [reservations, releves, pageEquipe, affectations, affectationAllumee] = await Promise.all([
    lireReservations(fiche.entreprises.map((e) => e.id)),
    // Relevés mensuels (lecture seule) : mêmes rôles que le dossier (montants par apporteur).
    voitPii && !v10 ? lireRelevesDeLApporteur(d.id) : Promise.resolve([]),
    // Page « Équipe » : une panne de lecture ne casse pas la fiche (le bloc dit « aucune page »).
    v10 ? Promise.resolve(null) : lirePageEquipeDeLApporteur(d.id).catch(() => null),
    lireAffectationsDe(d.id).catch(() => []),
    peutAffecter
      ? interrupteurEquipeActif(CLES_EQUIPE.affectationForcee).catch(() => false)
      : false,
  ]);
  // Fiches à relier : seulement pour les administrateurs, et seulement tant que le dossier n'a pas de fiche.
  const candidats =
    voitEmails && pageEquipe?.etat === "aucune"
      ? await lireFichesEquipeALier().catch(() => [])
      : [];
  // Section « E-mails envoyés » : administrateurs seulement ; une panne se dit, elle ne casse pas la fiche.
  const emailsEnvoyes = voitEmails && !v10 ? await lireEmailsEnvoyesDeLApporteur(d.id) : null;
  // Les mêmes totaux que la liste : lus au serveur, jamais resommés ici.
  const { commissionsDuesCents: totalDu, commissionsVerseesCents: totalVerse } = fiche;

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminCard as="section">
        <div className="mb-[var(--space-admin-3)] flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
          <h2 className="font-semibold">Entreprises présentées ({fiche.entreprises.length})</h2>
          <Link href={`${base}/entreprises`} className="admin-button-secondary">
            Ajouter une entreprise présentée
          </Link>
        </div>
        {fiche.entreprises.length === 0 ? (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            Aucune entreprise présentée pour l&apos;instant.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[length:var(--text-admin-sm)]">
              <thead>
                <tr className="text-[color:var(--color-admin-fg-muted)]">
                  <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                    Ajoutée le
                  </th>
                  <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                    Entreprise
                  </th>
                  <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">État</th>
                  <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Règle</th>
                  <th className="py-[var(--space-admin-2)]">
                    {v10 ? "Réservée ou confirmée jusqu'au" : "Protégée jusqu'au"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {fiche.entreprises.map((e) => (
                  <tr key={e.id} className="border-t border-[color:var(--color-admin-border)]">
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {jourHeure(e.recueAt)}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      <strong>{e.denomination}</strong>
                      <div className="text-[color:var(--color-admin-fg-muted)]">{e.siren}</div>
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {(v10 && e.statut === "confirmee" ? MOTS_RESEAU.confirmee : undefined) ??
                        (v10 && e.statut === "reservee" ? MOTS_RESEAU.reservee : undefined) ??
                        LIBELLE_PRESENTATION[e.statut] ??
                        e.statut}
                      {e.prolongeeAt ? " (prolongée)" : ""}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
                      {suitLaRegleRendezVous(reservations.get(e.id))
                        ? "règle du rendez-vous"
                        : "règle 2.6 (silence)"}
                    </td>
                    <td className="py-[var(--space-admin-2)]">
                      {e.protegeeJusquAt
                        ? jour(e.protegeeJusquAt)
                        : v10 && e.statut === "reservee" && reservations.get(e.id)
                          ? jour(reservations.get(e.id)!.reserveeJusquAt)
                          : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">
          Affectations faites par Williams ({affectations.length})
        </h2>
        {affectations.length === 0 ? (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            Aucune entreprise n&apos;a été attribuée à ce collaborateur par affectation.
          </p>
        ) : (
          <ul className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]">
            {affectations.map((a) => (
              <li key={a.id}>
                {jourHeure(a.creeAt)} · <strong>{a.entreprise}</strong> ({a.siren}) : {a.motif}
              </li>
            ))}
          </ul>
        )}
        {peutAffecter && affectationAllumee ? (
          <AffecterDeForce
            collaborateurs={[
              { id: d.id, libelle: `${d.prenom} ${d.nom}`.trim() || "Ce collaborateur" },
            ]}
            collaborateurId={d.id}
          />
        ) : null}
      </AdminCard>

      <div id="commissions" className="scroll-mt-[var(--space-admin-6)]">
        <AdminCard as="section">
          <div className="mb-[var(--space-admin-3)] flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
            <h2 className="font-semibold">Commissions</h2>
            <Link href={`${base}/commissions`} className="admin-button-secondary">
              Toutes les commissions
            </Link>
          </div>
          <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            À verser {euros(totalDu)} · versé {euros(totalVerse)}
          </p>
          {fiche.commissions.length === 0 ? (
            <p className="text-[color:var(--color-admin-fg-muted)]">
              Aucune commission pour l&apos;instant.
            </p>
          ) : (
            <ul className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]">
              {fiche.commissions.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap justify-between gap-[var(--space-admin-2)]"
                >
                  <span>
                    {jour(c.creeAt)} ·{" "}
                    {c.parrainage ? "Parrainage" : (LIBELLE_ACTIVITE[c.activite] ?? c.activite)}
                    {c.palier?.startsWith(PREFIXE_PALIER_REPRISE_MOT)
                      ? ` (${MOTS_RESEAU.repriseSurVersee})`
                      : c.palier
                        ? ` (${libellePalierFormation(c.palier) ?? c.palier})`
                        : ""}{" "}
                    · facture {euros(c.factureHtCents)} HT
                  </span>
                  <span className="font-semibold">
                    {c.montantCents !== null ? euros(c.montantCents) : "—"} ·{" "}
                    {LIBELLE_COMMISSION[c.statut] ?? c.statut}
                  </span>
                  {c.statut === "due" && c.autofactureAttenteMotif ? (
                    <span className="w-full" style={{ color: "var(--color-admin-warning)" }}>
                      {c.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR
                        ? "Prime sans autofacture : demandez sa facture à la personne. Rien ne partira tout seul."
                        : `Autofacture en attente : il manque ${c.autofactureAttenteMotif}. Elle partira d'elle-même dans l'heure une fois la fiche complétée.`}
                    </span>
                  ) : null}
                  <PourquoiMontantDeLaCommission commissionId={c.id} apporteurId={d.id} />
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      </div>

      {voitPii && !v10 ? (
        <RelevesMensuels
          base={`/fr/${adminPrefix}`}
          releves={releves}
          peutVoirPdf={peutEngager(role, "facturer")}
          peutRectifier={peutEngager(role, "facturer")}
        />
      ) : null}
      {pageEquipe ? (
        <BlocPageEquipe
          page={pageEquipe}
          base={`/fr/${adminPrefix}`}
          peutOuvrir={voitEmails}
          peutPhoto={peutVoirPhotoApporteur(role)}
          apporteurId={d.id}
          candidats={candidats}
        />
      ) : null}
      {emailsEnvoyes ? (
        <EmailsEnvoyesApporteur
          emails={emailsEnvoyes.emails}
          tronque={emailsEnvoyes.tronque}
          panne={emailsEnvoyes.panne}
          apporteurId={d.id}
          base={`/fr/${adminPrefix}`}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────── Onglet « Échanges » ─────────────────────────
async function OngletEchanges({
  fiche,
  adminPrefix,
  voitPii,
  voitEmails,
  voitContratEtPieces,
  peutAgir,
  v10,
  erreur,
}: {
  /** Message scellé d'une action de l'onglet (« Répondu » qui échoue). */
  erreur?: string | null | undefined;
  fiche: Fiche;
  adminPrefix: string;
  voitPii: boolean;
  voitEmails: boolean;
  /** Droit de la route du contrat : sans lui, ses pièces jointes n'ont pas de lien. */
  voitContratEtPieces: boolean;
  /** Droit de la route des documents envoyés (« contresigner »). */
  peutAgir: boolean;
  /** IMP-19 : console V10 allumée — « Documents remis » est dans l'onglet Documents, « E-mails envoyés » ici. */
  v10: boolean;
}) {
  const { dossier: d } = fiche;
  // Messages reçus (e-mails + demandes d'aide) : contenu personnel, réservé aux rôles autorisés.
  let panneMessages = false;
  const messagesRecus = voitPii
    ? await lireMessagesRecus(d.id).catch(() => {
        panneMessages = true;
        return [];
      })
    : null;
  // « Rendez-vous Calendly » : administrateurs seulement ; une panne de lecture est affichée.
  const rendezVousCalendly = voitEmails
    ? await lireRendezVousCalendlyDeLaFiche(fiche.submissionId)
    : null;
  // Une panne de lecture du journal ne doit pas casser la fiche : on l'affiche (« panne »).
  let panneEmails = false;
  const historique = voitEmails
    ? await lireHistoriqueEmailsApporteurDetail(d.id, d.email).catch(() => {
        panneEmails = true;
        return { emails: [], tronque: false, adresses: [] as string[] };
      })
    : { emails: [], tronque: false, adresses: [] as string[] };

  // « Documents remis » : même public que l'historique des e-mails (administrateurs).
  const documentsRemis =
    voitEmails && !v10
      ? await lireDocumentsRemisDeLApporteur(d.id)
      : { documents: [], panne: false };
  // IMP-19 : section « E-mails envoyés » (ex-Activité), administrateurs seulement, panne dite.
  const emailsEnvoyes = voitEmails && v10 ? await lireEmailsEnvoyesDeLApporteur(d.id) : null;

  if (!messagesRecus && !voitEmails) return <ReserveAdmin quoi="Messages et e-mails" />;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {rendezVousCalendly ? (
        <BlocRendezVousCalendly
          lecture={rendezVousCalendly}
          hrefBase={`/fr/${adminPrefix}/contacts/appels`}
        />
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur.slice(0, 400)}
        </p>
      ) : null}
      {messagesRecus ? (
        <MessagesRecus
          messages={messagesRecus}
          panne={panneMessages}
          apporteurId={d.id}
          {...(peutAgir ? { repondre: marquerMessageReponduAction } : {})}
        />
      ) : null}
      {voitEmails ? (
        <HistoriqueEmails
          emails={historique.emails}
          tronque={historique.tronque}
          adresses={historique.adresses}
          panne={panneEmails}
          base={`/fr/${adminPrefix}`}
          apporteurId={d.id}
          peutOuvrirContrat={voitContratEtPieces}
          peutOuvrirDocuments={peutAgir}
        />
      ) : null}
      {voitEmails && !v10 ? (
        <DocumentsRemis
          documents={documentsRemis.documents}
          panne={documentsRemis.panne}
          peutOuvrir={peutAgir}
          baseDocuments={`/fr/${adminPrefix}/apporteurs/documents`}
        />
      ) : null}
      {emailsEnvoyes ? (
        <EmailsEnvoyesApporteur
          emails={emailsEnvoyes.emails}
          tronque={emailsEnvoyes.tronque}
          panne={emailsEnvoyes.panne}
          apporteurId={d.id}
          base={`/fr/${adminPrefix}`}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────── Onglet « Réseau » ─────────────────────────
async function OngletReseau({
  fiche,
  base,
  adminPrefix,
  suiviCrm,
  lienCrm,
  peutAgir,
}: {
  fiche: Fiche;
  base: string;
  adminPrefix: string;
  suiviCrm: SuiviReseau | null;
  lienCrm: string | null;
  peutAgir: boolean;
}) {
  const solde = await lireSoldeNegatif(fiche.dossier.id);
  return (
    <div className="grid gap-[var(--space-admin-4)] lg:grid-cols-2">
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-2)] font-semibold">Parrainage et note</h2>
        {fiche.filleuls.length > 0 ? (
          <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            Filleuls :{" "}
            {fiche.filleuls.map((f, i) => (
              <span key={f.id}>
                {i > 0 ? ", " : ""}
                <Link href={`${base}/${f.id}`} className="underline">
                  {f.nom}
                </Link>
              </span>
            ))}
          </p>
        ) : null}
        {fiche.submissionId ? (
          <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            <Link
              href={`/fr/${adminPrefix}/contacts/messages/${fiche.submissionId}`}
              className="underline"
            >
              Voir la fiche contact
            </Link>
          </p>
        ) : null}
        <ParrainEtNote
          apporteurId={fiche.dossier.id}
          parrainId={fiche.parrainId}
          parrainsPossibles={fiche.parrainsPossibles}
          note={fiche.noteInterne}
          peutModifier={peutAgir}
          contratSigne={contratDejaSigne(fiche.dossier)}
        />
        <BlocSyncCrm suivi={suiviCrm} />
        <LienCrm href={lienCrm} />
      </AdminCard>
      <CumulVigilance v={fiche.vigilance} />
      {solde ? <SoldeNegatifFiche s={solde} /> : null}
    </div>
  );
}

// ───────────────────────── Onglet « Documents » (IMP-19) ─────────────────────────
// Relevés mensuels et documents remis : les deux blocs existants, réunis. Mêmes droits qu'avant.
async function OngletDocuments({
  fiche,
  adminPrefix,
  voitPii,
  voitEmails,
  role,
  peutAgir,
}: {
  fiche: Fiche;
  adminPrefix: string;
  voitPii: boolean;
  voitEmails: boolean;
  role: string | undefined;
  peutAgir: boolean;
}) {
  const { dossier: d } = fiche;
  const [releves, documentsRemis] = await Promise.all([
    // Relevés mensuels (lecture seule) : mêmes rôles que le dossier (montants par apporteur).
    voitPii ? lireRelevesDeLApporteur(d.id) : Promise.resolve([]),
    // « Documents remis » : même public que l'historique des e-mails (administrateurs).
    voitEmails ? lireDocumentsRemisDeLApporteur(d.id) : Promise.resolve(null),
  ]);
  if (!voitPii && !voitEmails) return <ReserveAdmin quoi="Documents" />;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {voitPii ? (
        <RelevesMensuels
          base={`/fr/${adminPrefix}`}
          releves={releves}
          peutVoirPdf={peutEngager(role, "facturer")}
          peutRectifier={peutEngager(role, "facturer")}
        />
      ) : null}
      {documentsRemis ? (
        <DocumentsRemis
          documents={documentsRemis.documents}
          panne={documentsRemis.panne}
          peutOuvrir={peutAgir}
          baseDocuments={`/fr/${adminPrefix}/apporteurs/documents`}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────── Onglet « Supports » (IMP-19) ─────────────────────────
// Aucun nouveau comportement : les supports de l'apporteur se voient dans son espace, par le lien
// « Voir son espace » existant (même garde `peutEmprunterEspace`, rien ne se modifie d'ici).
function OngletSupports({
  role,
  adminPrefix,
  apporteurId,
}: {
  role: string | undefined;
  adminPrefix: string;
  apporteurId: string;
}) {
  if (!peutVoirEspaceApporteur(role)) return <ReserveAdmin quoi="Supports" />;
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Supports</h2>
      <p className="mb-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
        Carte de visite, fiches, bannières et photos de profil se voient dans son espace, tels que
        la personne les voit.
      </p>
      <LienVoirEspace role={role} adminPrefix={adminPrefix} apporteurId={apporteurId} />
    </AdminCard>
  );
}

// ───────────────────────── Onglet « Page web » (IMP-19) ─────────────────────────
async function OngletWeb({
  fiche,
  adminPrefix,
  voitEmails,
  role,
}: {
  fiche: Fiche;
  adminPrefix: string;
  voitEmails: boolean;
  role: string | undefined;
}) {
  const { dossier: d } = fiche;
  // Page « Équipe » : une panne de lecture ne casse pas la fiche (le bloc dit « aucune page »).
  const pageEquipe = await lirePageEquipeDeLApporteur(d.id).catch(() => null);
  // Fiches à relier : seulement pour les administrateurs, et seulement tant que le dossier n'a pas de fiche.
  const candidats =
    voitEmails && pageEquipe?.etat === "aucune"
      ? await lireFichesEquipeALier().catch(() => [])
      : [];
  if (!pageEquipe) return null;
  return (
    <BlocPageEquipe
      page={pageEquipe}
      base={`/fr/${adminPrefix}`}
      peutOuvrir={voitEmails}
      peutPhoto={peutVoirPhotoApporteur(role)}
      apporteurId={d.id}
      candidats={candidats}
    />
  );
}

// ───────────────────────── Carte « Parrainage et note » (ex-onglet « Réseau ») ─────────────────────────
function CarteParrainage({
  fiche,
  base,
  adminPrefix,
  suiviCrm,
  lienCrm,
  peutAgir,
}: {
  fiche: Fiche;
  base: string;
  adminPrefix: string;
  suiviCrm: SuiviReseau | null;
  lienCrm: string | null;
  peutAgir: boolean;
}) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Parrainage et note</h2>
      {fiche.filleuls.length > 0 ? (
        <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          Filleuls :{" "}
          {fiche.filleuls.map((f, i) => (
            <span key={f.id}>
              {i > 0 ? ", " : ""}
              <Link href={`${base}/${f.id}`} className="underline">
                {f.nom}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      {fiche.submissionId ? (
        <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          <Link
            href={`/fr/${adminPrefix}/contacts/messages/${fiche.submissionId}`}
            className="underline"
          >
            Voir la fiche contact
          </Link>
        </p>
      ) : null}
      <ParrainEtNote
        apporteurId={fiche.dossier.id}
        parrainId={fiche.parrainId}
        parrainsPossibles={fiche.parrainsPossibles}
        note={fiche.noteInterne}
        peutModifier={peutAgir}
        contratSigne={contratDejaSigne(fiche.dossier)}
      />
      <BlocSyncCrm suivi={suiviCrm} />
      <LienCrm href={lienCrm} />
    </AdminCard>
  );
}

// ───────────────────────── Onglet « Fin de contrat » (zone sensible) ─────────────────────────
async function OngletFin({
  fiche,
  retireAt,
  nomComplet,
  messages,
  ficheHref,
  resiliationNotifiee,
}: {
  fiche: Fiche;
  retireAt: Date | null;
  nomComplet: string;
  messages: {
    retour?: string | undefined;
    erreur?: string | undefined;
    retrait?: string | undefined;
    retraitErreur?: string | undefined;
  };
  ficheHref: string;
  /** Lue une seule fois par la page (finEnCours) : non nulle seulement si le dossier est signé. */
  resiliationNotifiee: Awaited<ReturnType<typeof lireResiliationEnCours>>;
}) {
  const { dossier: d } = fiche;
  // Retirer / supprimer (2026-10-07) : l'état se relit ici, les contrôles se refont au serveur.
  const etatSuppr = await etatSuppression(d.id);
  const refusSuppr = etatSuppr ? refusSuppression(etatSuppr) : "Dossier introuvable.";
  const { retour, erreur, retrait, retraitErreur } = messages;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <FinDeVie
        apporteurId={d.id}
        signe={d.statut === "signe"}
        resiliationNotifiee={resiliationNotifiee}
        retour={retour?.slice(0, 400)}
        erreur={erreur?.slice(0, 400)}
        versees={fiche.commissions
          .filter((c) => c.statut === "versee" && (c.montantCents ?? 0) > 0)
          .map((c) => ({
            id: c.id,
            libelle: `${c.verseeAt ? jour(c.verseeAt) : jour(c.creeAt)} · ${c.parrainage ? "Parrainage" : c.activite}`,
            montantCents: c.montantCents ?? 0,
          }))}
      />
      {d.statut === "signe" ? <BlocPageProvisoire apporteurId={d.id} /> : null}
      <RetraitDuReseau
        apporteurId={d.id}
        nomComplet={nomComplet}
        sousContrat={d.statut === "signe" || d.statut === "a_verifier"}
        retireLe={retireAt ? jour(retireAt) : null}
        effaceLe={etatSuppr?.effaceLe ? jour(etatSuppr.effaceLe) : null}
        refusSuppression={refusSuppr}
        // D2 : le lien « Résilier le contrat » ouvre l'onglet qui porte la résiliation.
        resiliationHref={d.statut === "signe" ? `${ficheHref}?onglet=fin#resiliation` : null}
        retour={
          retrait
            ? { ok: true, message: retrait.slice(0, 400) }
            : retraitErreur
              ? { ok: false, message: retraitErreur.slice(0, 400) }
              : null
        }
      />
    </div>
  );
}
