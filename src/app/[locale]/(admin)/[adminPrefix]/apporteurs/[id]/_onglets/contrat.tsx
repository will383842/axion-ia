// Fiche apporteur : onglet « Contrat » (sorti tel quel de `page.tsx`).
import Link from "next/link";
import { AdminCard } from "@/components/admin/ui";
import { EnvoiLienDossier } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { ChangerRegimeTva } from "@/components/admin/apporteurs/fiche/ChangerRegimeTva";
import { LienArchive } from "@/components/admin/apporteurs/fiche/LienArchive";
import { BlocAvenant } from "@/components/admin/apporteurs/fiche/BlocAvenant";
import { BlocAvenantPage } from "@/components/admin/apporteurs/fiche/BlocAvenantPage";
import { BandeauPreuveContrat } from "@/components/admin/apporteurs/fiche/BandeauPreuveContrat";
import { lireAvenantPageConsole } from "@/features/apporteurs-reseau/avenant-page/proposition";
import { argentEnJeu } from "@/features/apporteurs-reseau/retrait";
import {
  CumulVigilance,
  SoldeNegatifFiche,
} from "@/components/admin/apporteurs/fiche/FinDeVieEtVigilance";
import { lireSoldeNegatif } from "@/features/apporteurs-reseau/solde-negatif";
import { lireSuiviEnvoiContrat } from "@/features/apporteurs-reseau/suivi-envoi-contrat";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { lireChangementsRegimeTva } from "@/features/apporteurs-reseau/requetes-console";
import { lireAvenantPourLaConsole } from "@/features/apporteurs-reseau/avenant/console";
import { VERSION_AVENANT_CIBLE } from "@/features/apporteurs-reseau/avenant/console-texte";
import { dateEffetAvenant } from "@/features/apporteurs-reseau/regle-attribution";
import { libelleVersionFiche } from "@/features/apporteurs-reseau/avenant/libelle-version-fiche";
import { jour, jourHeure, Ligne, type Fiche } from "./communs";

// ───────────────────────── Onglet « Contrat » ─────────────────────────
export async function OngletContrat({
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
