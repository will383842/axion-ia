// Fiche apporteur : onglet « Dossier et pièces » (sorti tel quel de `page.tsx`).
import {
  FichiersAControler,
  lireFichiersMarques,
} from "@/components/admin/securite/FichiersAControler";
import { DossierDessin } from "@/components/admin/apporteurs/v10/fiche/dessin/DossierDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { peutLireContratEtPiecesApporteur } from "@/server/auth/habilitations";
import { Suspense } from "react";
import { AdminCard } from "@/components/admin/ui";
import { type SuiviReseau } from "@/server/crm-sync/suivi-reseau";
import { BlocChangementsAdresse } from "@/components/admin/apporteurs/fiche/BlocChangementsAdresse";
import { CorrigerCoordonnees } from "@/components/admin/apporteurs/fiche/CorrigerCoordonnees";
import { lireChangementsAdresse } from "@/features/apporteurs-reseau/changements-adresse-console";
import { CorrigerNom } from "@/components/admin/apporteurs/fiche/CorrigerNom";
import { DecisionDossier } from "@/components/admin/apporteurs/fiche/DecisionDossier";
import {
  NomEtEntreprise,
  NomEtEntrepriseEnCours,
} from "@/components/admin/apporteurs/fiche/NomEtEntreprise";
import { NomRegistre, NomRegistreEnCours } from "@/components/admin/apporteurs/fiche/NomRegistre";
import { preparerDemandePieces } from "@/features/apporteurs-reseau/verification";
import { lireSuiviDemandePieces } from "@/features/apporteurs-reseau/suivi-envoi-contrat";
import { CompteursPresentation, type CompteursPresentationVus } from "../compteurs-presentation";
import { PresentePar, type PresenteParVu } from "../presente-par";
import {
  PiecesVerification,
  type DemandePiecesAffichee,
  type PieceAffichee,
} from "@/components/admin/apporteurs/fiche/PiecesVerification";
import { HistoriquePieces } from "@/components/admin/apporteurs/fiche/HistoriquePieces";
import { lirePiecesHistorique } from "@/features/apporteurs-reseau/requetes-console";
import {
  LIBELLE_PIECE,
  STATUTS_JURIDIQUES,
  piecesObligatoiresManquantes,
} from "@/features/apporteurs-reseau/regles";
import {
  CLE_REGISTRE_INDISPONIBLE,
  CLE_REGISTRE_RAISON,
} from "@/features/apporteurs-reseau/signature-regles";
import { etatPieceKbis } from "@/features/apporteurs-reseau/regles-kbis";
import { EtatKbis } from "@/components/admin/apporteurs/fiche/EtatKbis";
import { peutEngager } from "@/server/auth/habilitations";
import {
  activiteAVerifier,
  LIBELLE_ACTIVITE_A_VERIFIER,
} from "@/features/apporteurs-reseau/regles";

import { jour, Ligne, MASQUE, type Fiche } from "./communs";
import { CarteParrainage } from "./reseau";

// ───────────────────────── Onglet « Dossier et pièces » ─────────────────────────
export async function OngletDossier({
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
  // Pièces reçues pendant une panne d'antivirus : la marque se voit avant toute décision.
  const marquees = await lireFichiersMarques(
    "PieceApporteur",
    d.pieces.map((p) => ({ id: p.id, libelle: LIBELLE_PIECE[p.type] })),
  );
  const statut =
    STATUTS_JURIDIQUES.find((s) => s.valeur === d.statutJuridique)?.libelle ?? d.statutJuridique;

  const blocDecision = (
    <>
      <FichiersAControler fichiers={marquees} />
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
    </>
  );
  const nomEntreprise = (
    <>
      {voitPii && (d.siren || siret) ? (
        <Suspense fallback={<NomEtEntrepriseEnCours />}>
          <NomEtEntreprise prenom={d.prenom} nom={d.nom} siren={d.siren} siret={siret} />
        </Suspense>
      ) : null}
    </>
  );
  const blocComplement = (
    <>
      {d.statut === "a_completer" && d.dernierMessage ? (
        <AdminCard as="section">
          <strong>Complément demandé :</strong> {d.dernierMessage}
        </AdminCard>
      ) : null}
    </>
  );
  const identite = (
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
      <Ligne libelle={parrainage ? "Statut juridique" : "Où en est le dossier"} valeur={statut} />
      <Ligne libelle="Code NAF" valeur={d.codeNaf} />
      {/* Signalement seulement : rien n'est bloqué. Plus rien à vérifier une fois contresigné. */}
      {!d.signeParSocieteAt && activiteAVerifier(d.codeNaf) ? (
        <p role="note" className="font-semibold">
          {LIBELLE_ACTIVITE_A_VERIFIER}
        </p>
      ) : null}
      {/* Correction du nom (2026-10-08) : tant que le contrat n'est pas signé ; droit
                « contresigner » et contrat signé revérifiés côté serveur. */}
      {voitPii && !d.signeParApporteurAt ? (
        <CorrigerNom apporteurId={d.id} prenom={d.prenom} nom={d.nom} peutModifier={peutAgir} />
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
  );
  const blocPieces = (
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
  );
  const suite = (
    <>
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
    </>
  );

  if (consoleDessinActif()) {
    const lit = peutLireContratEtPiecesApporteur(role);
    const contrat = `${base}/${d.id}/contrat?quel=`;
    return (
      <DossierDessin
        entreprise={d.denomination || `${d.prenom} ${d.nom}`.trim()}
        siren={d.siren}
        signeParApporteur={d.signeParApporteurAt ? jour(d.signeParApporteurAt) : null}
        contresigne={d.signeParSocieteAt ? jour(d.signeParSocieteAt) : null}
        contratApporteurHref={lit && fiche.aContratApporteur ? `${contrat}apporteur` : null}
        contratSigneHref={lit && fiche.aContratSigne ? `${contrat}signe` : null}
        contratHref={`${base}/${d.id}?onglet=contrat`}
        nomEntreprise={nomEntreprise}
        complement={d.statut === "a_completer" ? (d.dernierMessage ?? null) : null}
        pieces={blocPieces}
        decision={blocDecision}
        identite={identite}
        suite={suite}
      />
    );
  }

  return (
    // D1 : le fournisseur `BlocDecision` enveloppe le contenu des onglets (cf. la page) : le
    // message de « Demander les pièces » et celui de la décision remontent au même endroit.
    <>
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        {blocDecision}

        {/* Le nom du contrat correspond-il à l'entreprise ? (10/10) Registre relu à l'affichage. */}
        {nomEntreprise}

        {blocComplement}

        <div className="grid grid-cols-1 gap-[var(--space-admin-4)] lg:grid-cols-2">
          {identite}

          {blocPieces}
        </div>

        {suite}
      </div>
    </>
  );
}
