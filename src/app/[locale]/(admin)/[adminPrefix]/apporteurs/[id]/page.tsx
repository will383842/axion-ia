// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — la FICHE d'un apporteur :
// son dossier, ses pièces à vérifier, la décision (oui / à compléter / non), son contrat,
// les entreprises qu'il a présentées (avec la date d'ajout), ses commissions, son parrain.

import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { EnvoiLienDossier, ParrainEtNote } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { ChangerRegimeTva } from "@/components/admin/apporteurs/fiche/ChangerRegimeTva";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";
import { BlocPageEquipe } from "@/components/admin/apporteurs/fiche/BlocPageEquipe";
import { PhotoApporteur } from "@/components/admin/apporteurs/fiche/PhotoApporteur";
import { lirePageEquipeDeLApporteur } from "@/features/apporteurs-reseau/page-equipe-console";
import { BlocRendezVousCalendly } from "@/components/admin/apporteurs/fiche/BlocRendezVousCalendly";
import { lireRendezVousCalendlyDeLaFiche } from "@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche";
import { HistoriqueEmails } from "@/components/admin/apporteurs/fiche/HistoriqueEmails";
import { RelevesMensuels } from "@/components/admin/apporteurs/fiche/RelevesMensuels";
import { lireRelevesDeLApporteur } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { CorrigerCoordonnees } from "@/components/admin/apporteurs/fiche/CorrigerCoordonnees";
import { CorrigerNom } from "@/components/admin/apporteurs/fiche/CorrigerNom";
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
import { lireMessagesRecus } from "@/features/apporteurs-reseau/messages-recus";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";
import { lireSoldeNegatif } from "@/features/apporteurs-reseau/solde-negatif";
import { preparerDemandePieces } from "@/features/apporteurs-reseau/verification";
import {
  lireSuiviDemandePieces,
  lireSuiviEnvoiContrat,
} from "@/features/apporteurs-reseau/suivi-envoi-contrat";
import { siretDe } from "@/features/apporteurs-reseau/siret-apporteur";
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
import {
  lireReservations,
  suitLaRegleRendezVous,
} from "@/features/apporteurs-reseau/reservation-presentation";
import { gardePage } from "@/server/auth/garde-page";
import {
  peutEngager,
  peutLireContratEtPiecesApporteur,
  peutOuvrirDossierApporteur,
  peutVoirPhotoApporteur,
} from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<{
    retour?: string;
    erreur?: string;
    retrait?: string;
    retraitErreur?: string;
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

function Ligne({ libelle, valeur }: { libelle: string; valeur: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-[var(--space-admin-2)] border-b border-[color:var(--color-admin-border)] py-[var(--space-admin-2)] last:border-b-0">
      <span className="text-[color:var(--color-admin-fg-muted)]">{libelle}</span>
      <span className="text-right font-medium">{valeur ?? "—"}</span>
    </div>
  );
}

export default async function FicheApporteurPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const { retour, erreur, retrait, retraitErreur } = await searchParams;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!UUID.test(id)) notFound();
  const fiche = await lireFicheApporteur(id.toLowerCase());
  if (!fiche) notFound();
  const { dossier: d } = fiche;
  const base = `/fr/${adminPrefix}/apporteurs`;
  const baseEmails = `/fr/${adminPrefix}/emails-envoyes`;
  const jourParisAujourdhui = jourParis(new Date());
  const aVerifier = d.statut === "a_verifier";
  // Retirer / supprimer (2026-10-07) : l'état se relit ici, les contrôles se refont au serveur.
  const [retireAt, etatSuppr, solde, siret, changementsTva, avenant] = await Promise.all([
    retraitDe(d.id),
    etatSuppression(d.id),
    lireSoldeNegatif(d.id),
    siretDe(d.id),
    lireChangementsRegimeTva(d.id),
    lireAvenantPourLaConsole(d.id),
  ]);
  // Version réellement signée, complétée par l'avenant 2.8 quand il est accepté ou enregistré.
  // La date d'effet est lue comme partout ailleurs (`dateEffetAvenant`), en jour de Paris.
  const versionSignee =
    typeof fiche.signature?.["version"] === "string" ? fiche.signature["version"] : null;
  const statutAvenant = avenant?.ligne?.statut ?? null;
  const effetAvenant = dateEffetAvenant(avenant?.ligne ?? null);
  const libelleVersionSignee =
    versionSignee === null
      ? null
      : statutAvenant === "enregistre" && effetAvenant
        ? `Contrat ${versionSignee} → ${VERSION_AVENANT_CIBLE} (avenant du ${jour(effetAvenant)})`
        : statutAvenant === "accepte"
          ? `Contrat ${versionSignee} (avenant ${VERSION_AVENANT_CIBLE} accepté, à enregistrer)`
          : `Contrat ${versionSignee}`;
  // Règle de chaque présentation : la ligne de réservation fait foi (règle calculée à la
  // déclaration) ; sans ligne, la présentation est d'avant la règle du rendez-vous.
  const reservations = await lireReservations(fiche.entreprises.map((e) => e.id));
  // À la fin du contrat, le lien de l'espace est coupé : plus de bouton pour le copier.
  // Seule exception, le mode restreint quand de l'argent est encore dû (attestations).
  const lienPiecesOuvert = d.statut === "resilie" ? await argentEnJeu(d.id) : false;
  // Messages reçus (e-mails + demandes d'aide) : contenu personnel, réservé aux rôles autorisés.
  const messagesRecus = peutOuvrirDossierApporteur(acces.role)
    ? await lireMessagesRecus(d.id).catch(() => [])
    : null;
  const refusSuppr = etatSuppr ? refusSuppression(etatSuppr) : "Dossier introuvable.";
  // Un compte de consultation (`reader`) ne lit pas les données personnelles de l'apporteur.
  const voitPii = peutOuvrirDossierApporteur(acces.role);
  // Contrat signé et pièces : lecture seule ouverte à la qualité et au secrétariat (04/12/2026).
  const voitContratEtPieces = peutLireContratEtPiecesApporteur(acces.role);
  // Historique des e-mails : administrateurs seulement (les objets citent des montants, des noms).
  const voitEmails = peutVoirEmailsDesFiches(acces.role);
  // « Rendez-vous Calendly » : administrateurs seulement ; une panne de lecture est affichée.
  const rendezVousCalendly = voitEmails
    ? await lireRendezVousCalendlyDeLaFiche(fiche.submissionId)
    : null;
  const historiqueVide = { emails: [], tronque: false, adresses: [] as string[] };
  // Une panne de lecture du journal ne doit pas casser la fiche : on l'affiche (« panne »).
  let panneEmails = false;
  const historique = voitEmails
    ? await lireHistoriqueEmailsApporteurDetail(d.id, d.email).catch(() => {
        panneEmails = true;
        return historiqueVide;
      })
    : historiqueVide;
  // « Contrat et documents » : le suivi d'envoi est lu dans le journal des e-mails — la MÊME
  // source que « déjà envoyé le … » — et affiché en permanence dans le bloc, sans cliquer.
  const lienEspace = d.statut === "a_verifier" || d.statut === "signe";
  // Un dossier fermé (refusé, terminé) ou une fiche retirée du réseau n'envoie plus rien :
  // `preparerLien` le refuse côté serveur, et le bloc le DIT au lieu de montrer un bouton
  // qui échouerait. Les autres statuts envoient, toujours après aperçu et confirmation.
  const raisonSansEnvoi = retireAt
    ? "Cette fiche est retirée du réseau : remettez-la dans le réseau pour envoyer."
    : d.statut === "refuse"
      ? "Dossier refusé : plus rien ne peut être envoyé depuis cette fiche."
      : d.statut === "resilie"
        ? "Contrat terminé : plus rien ne peut être envoyé depuis cette fiche."
        : null;
  const suivi = await lireSuiviEnvoiContrat(d.id);
  // « Demander les pièces » : dossier signé à vérifier seulement (liste lue côté serveur).
  const demandePieces: DemandePiecesAffichee | undefined =
    aVerifier && peutEngager(acces.role, "contresigner")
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
  // Page « Équipe » (lot 39) : une panne de lecture ne casse pas la fiche (le bloc dit « aucune page »).
  const pageEquipe = await lirePageEquipeDeLApporteur(d.id).catch(() => null);
  // Relevés mensuels (lot 4b', lecture seule) : mêmes rôles que le dossier (montants par apporteur).
  const releves = voitPii ? await lireRelevesDeLApporteur(d.id) : [];
  const MASQUE = "Réservé aux rôles autorisés";
  // Photo (console seulement) : lue et affichée pour qui voit les données personnelles, sinon rien.
  const peutPhoto = peutVoirPhotoApporteur(acces.role);
  // Règle : une photo que cet écran ne peut pas afficher n'a aucun lien (null), jamais un lien qui
  // mène à un refus. Les autres pièces gardent leur lien.
  const lienDe = (type: string, id: string): string | null =>
    !voitContratEtPieces || (type === "photo" && !peutPhoto)
      ? null
      : `${base}/${d.id}/pieces/${id}`;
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
  const photo = peutPhoto ? await lirePhotoCourante(d.id).catch(() => null) : null;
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
  const totalVerse = fiche.commissions
    .filter((c) => c.statut === "versee")
    .reduce((s, c) => s + (c.montantCents ?? 0), 0);
  const totalDu = fiche.commissions
    .filter((c) => c.statut === "due" || c.statut === "en_attente_vigilance")
    .reduce((s, c) => s + (c.montantCents ?? 0), 0);

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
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
            title={`${d.prenom} ${d.nom}`.trim() || "Apporteur"}
            {...(d.denomination ? { description: d.denomination } : {})}
            meta={<span className="font-semibold">{LIBELLE_STATUT_APPORTEUR[d.statut]}</span>}
            actions={
              <Link href={base} className="admin-button-secondary">
                Tous les apporteurs
              </Link>
            }
          />
        </div>
      </div>

      <BlocDecision>
        {aVerifier ? (
          <AdminCard as="section" elevation={2}>
            <h2 className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-lg)] font-semibold">
              Dossier signé : à vérifier
            </h2>
            <p className="mb-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
              Vérifiez chaque pièce, relisez le contrat signé, puis choisissez.
            </p>
            <DecisionDossier
              apporteurId={d.id}
              piecesManquantes={piecesObligatoiresManquantes(d.pieces)}
            />
          </AdminCard>
        ) : null}
      </BlocDecision>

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

      <div className="grid gap-[var(--space-admin-4)] lg:grid-cols-2">
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-2)] font-semibold">Identité et activité</h2>
          <Ligne libelle="E-mail" valeur={voitPii ? d.email : MASQUE} />
          <Ligne libelle="Téléphone" valeur={voitPii ? d.telephone : MASQUE} />
          <Ligne libelle="SIREN" valeur={d.siren} />
          {siret ? <Ligne libelle="SIRET de l'établissement" valeur={siret} /> : null}
          <Ligne libelle="Entreprise" valeur={d.denomination ?? "— (non déclarée)"} />
          {voitPii && (d.siren || siret) ? (
            <Suspense fallback={<NomRegistreEnCours />}>
              <NomRegistre siren={d.siren} siret={siret} />
            </Suspense>
          ) : null}
          <Ligne libelle="Adresse" valeur={voitPii ? d.adresse : MASQUE} />
          <Ligne libelle="Statut" valeur={statut} />
          <Ligne libelle="Code NAF" valeur={d.codeNaf} />
          {/* Correction du nom (2026-10-08) : tant que le contrat n'est pas signé ; droit
              « contresigner » et contrat signé revérifiés côté serveur. */}
          {voitPii && !d.signeParApporteurAt ? (
            <CorrigerNom apporteurId={d.id} prenom={d.prenom} nom={d.nom} />
          ) : null}
          {/* Correction de l'e-mail, du téléphone et de l'adresse (lot L8) : droit
              « valider_changement_iban » (super_admin seul), revérifié côté serveur ; IBAN en cours fermé et
              apporteur prévenu au changement d'e-mail ou de téléphone. */}
          {voitPii && peutEngager(acces.role, "valider_changement_iban") ? (
            <CorrigerCoordonnees
              apporteurId={d.id}
              email={d.email}
              telephone={d.telephone}
              adresse={d.adresse}
            />
          ) : null}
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
          {voitPii && d.statut === "signe" ? (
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
            />
          ) : (
            <p className="text-[color:var(--color-admin-fg-muted)]">
              {pieces.length} pièce(s) au dossier. L&apos;accès aux pièces est réservé aux rôles
              autorisés.
            </p>
          )}
          {voitPii ? <HistoriquePieces pieces={historiquePieces} /> : null}
        </AdminCard>

        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-2)] font-semibold">Contrat</h2>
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
          <Ligne libelle="Version signée" valeur={libelleVersionSignee} />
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
              fermée, où il ne reste que la trace de ce qui est parti. Les boutons, eux, ne
              s'affichent que si un envoi a un sens, et jamais sans aperçu ni confirmation. */}
          <div className="mt-[var(--space-admin-4)]">
            <EnvoiLienDossier
              apporteurId={d.id}
              contratSigne={d.statut === "signe" && fiche.aContratSigne}
              lienEspace={lienEspace}
              suivi={suivi}
              raisonSansEnvoi={raisonSansEnvoi}
              baseEmailsEnvoyes={voitEmails ? baseEmails : null}
            />
          </div>
          {d.statut === "resilie" && lienPiecesOuvert ? (
            <div className="mt-[var(--space-admin-4)]">
              <LienArchive apporteurId={d.id} />
            </div>
          ) : null}
          <div className="mt-[var(--space-admin-4)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)]">
            <h3 className="mb-[var(--space-admin-2)] font-semibold">Avenant 2.8</h3>
            <BlocAvenant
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
                    }
                  : null
              }
              relancePossible={avenant?.relancePossible ?? false}
              enregistrable={avenant?.enregistrable ?? false}
            />
          </div>
        </AdminCard>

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
            apporteurId={d.id}
            parrainId={fiche.parrainId}
            parrainsPossibles={fiche.parrainsPossibles}
            note={fiche.noteInterne}
          />
        </AdminCard>
      </div>

      {rendezVousCalendly ? (
        <BlocRendezVousCalendly
          lecture={rendezVousCalendly}
          hrefBase={`/fr/${adminPrefix}/contacts/appels`}
        />
      ) : null}

      {messagesRecus ? <MessagesRecus messages={messagesRecus} /> : null}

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
                  <th className="py-[var(--space-admin-2)]">Protégée jusqu&apos;au</th>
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
                      {LIBELLE_PRESENTATION[e.statut] ?? e.statut}
                      {e.prolongeeAt ? " (prolongée)" : ""}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
                      {suitLaRegleRendezVous(reservations.get(e.id))
                        ? "règle du rendez-vous"
                        : "règle 2.6 (silence)"}
                    </td>
                    <td className="py-[var(--space-admin-2)]">
                      {e.protegeeJusquAt ? jour(e.protegeeJusquAt) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      {voitPii ? (
        <RelevesMensuels
          base={`/fr/${adminPrefix}`}
          releves={releves}
          peutVoirPdf={peutEngager(acces.role, "facturer")}
          peutRectifier={peutEngager(acces.role, "facturer")}
        />
      ) : null}
      {pageEquipe ? (
        <BlocPageEquipe page={pageEquipe} base={`/fr/${adminPrefix}`} peutOuvrir={voitEmails} />
      ) : null}
      {voitEmails ? (
        <HistoriqueEmails
          emails={historique.emails}
          tronque={historique.tronque}
          adresses={historique.adresses}
          panne={panneEmails}
          base={`/fr/${adminPrefix}`}
        />
      ) : null}

      <div className="grid gap-[var(--space-admin-4)] lg:grid-cols-2">
        <CumulVigilance v={fiche.vigilance} />
        {solde ? <SoldeNegatifFiche s={solde} /> : null}
        <FinDeVie
          apporteurId={d.id}
          signe={d.statut === "signe"}
          resiliationNotifiee={await lireResiliationEnCours(d.id)}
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
      </div>

      <RetraitDuReseau
        apporteurId={d.id}
        nomComplet={`${d.prenom} ${d.nom}`.trim()}
        sousContrat={d.statut === "signe" || d.statut === "a_verifier"}
        retireLe={retireAt ? jour(retireAt) : null}
        effaceLe={etatSuppr?.effaceLe ? jour(etatSuppr.effaceLe) : null}
        refusSuppression={refusSuppr}
        retour={
          retrait
            ? { ok: true, message: retrait.slice(0, 400) }
            : retraitErreur
              ? { ok: false, message: retraitErreur.slice(0, 400) }
              : null
        }
      />

      <AdminCard as="section">
        <div className="mb-[var(--space-admin-3)] flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
          <h2 className="font-semibold">
            Commissions · à verser {euros(totalDu)} · versé {euros(totalVerse)}
          </h2>
          <Link href={`${base}/commissions`} className="admin-button-secondary">
            Toutes les commissions
          </Link>
        </div>
        {fiche.commissions.length === 0 ? (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            Aucune commission pour l&apos;instant.
          </p>
        ) : (
          <ul className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]">
            {fiche.commissions.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-[var(--space-admin-2)]">
                <span>
                  {jour(c.creeAt)} · {c.parrainage ? "Parrainage" : c.activite}
                  {c.palier ? ` (${c.palier})` : ""} · facture {euros(c.factureHtCents)} HT
                </span>
                <span className="font-semibold">
                  {c.montantCents !== null ? euros(c.montantCents) : "—"} ·{" "}
                  {LIBELLE_COMMISSION[c.statut] ?? c.statut}
                </span>
                {c.statut === "due" && c.autofactureAttenteMotif ? (
                  <span className="w-full" style={{ color: "var(--color-admin-warning)" }}>
                    Autofacture en attente : il manque {c.autofactureAttenteMotif}. Elle partira
                    d&apos;elle-même dans l&apos;heure une fois la fiche complétée.
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </div>
  );
}
