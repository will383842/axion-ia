// Rattachement automatique d'un échange apporteur à son dossier (2026-09-19).
//
// ── Le défaut que ce module ferme ─────────────────────────────────────────
// Mesuré en production le 19/09 (mesure R5) : 37 rendez-vous, 37 rattachés à
// RIEN. Le lien `calendly_events.linked_submission_id` n'était posé qu'à la
// main, en recopiant un UUID dans la fiche — geste que personne ne fait. Un
// candidat apporteur qui réservait l'échange de 15 minutes restait donc
// invisible depuis son dossier.
//
// ── La règle ──────────────────────────────────────────────────────────────
// Juste après l'enrichissement Calendly (le moment où l'adresse de l'invité
// devient connue), SI :
//   · le type d'événement est un échange apporteur (`estRendezVousApporteur`) ;
//   · la ligne n'est rattachée à RIEN — ni demande (`linked_submission_id`), ni
//     candidature emploi (`linked_job_application_id`) ;
// ALORS on cherche, par l'empreinte de l'adresse, la demande NON SUPPRIMÉE la
// plus récente qui est un dossier apporteur, et on la rattache.
//
// 🔴 ON N'ÉCRASE JAMAIS UN RATTACHEMENT. Un lien posé à la main — ou vers une
// candidature emploi — est une décision humaine ; le déplacer en silence ferait
// disparaître une ligne de l'historique d'un dossier sans que personne ne l'ait
// demandé. La condition « les deux colonnes sont vides » est posée DANS la
// requête d'écriture (`updateMany … where … null`), pas seulement lue avant :
// une saisie manuelle arrivée entre la lecture et l'écriture gagne toujours.
//
// Aucune dépendance Next (ni `server-only`, ni `next/*`) : l'enrichissement
// tourne aussi dans le worker (sondage `refresh.ts`).

import { prisma } from "@/lib/prisma";
import { estApporteur, FILTRE_APPORTEUR_PRISMA } from "@/lib/commercial-application/est-apporteur";
import { decryptPii } from "@/lib/pii-crypto";
import { motsDuNom, nomCorrespond } from "@/lib/calendly/nom-fiche";
import { estRendezVousApporteur } from "./appel-apporteur";
import type { AdaptateurRattachement } from "./rattachement-echange";

/** Combien de dossiers apporteur on relit pour chercher un nom (repli). */
const PLAFOND_LECTURE_NOMS = 600;

/**
 * Les fiches apporteur (non supprimées) dont le NOM correspond à celui confirmé par
 * Calendly — repli « même nom, autre adresse » (adresse relais Indeed). Lecture seule.
 */
export async function fichesApporteurAuNom(nom: string | null | undefined): Promise<string[]> {
  if (motsDuNom(nom).length === 0) return [];
  return fichesAuNomDans(await chargerFichesPourNoms(), nom);
}

export interface FichePourNom {
  id: string;
  nom: string | null;
  email: string | null;
}

/**
 * Les fiches apporteur lues UNE fois (bornées à `PLAFOND_LECTURE_NOMS`), déchiffrées : un
 * passage qui compare plusieurs noms (le rattrapage) ne relit pas la table à chaque ligne.
 */
export async function chargerFichesPourNoms(): Promise<FichePourNom[]> {
  return (await chargerFichesPourNomsAvecPlafond()).fiches;
}

/** Comme `chargerFichesPourNoms`, et dit si la lecture a touché son plafond (liste tronquée). */
export async function chargerFichesPourNomsAvecPlafond(): Promise<{
  fiches: FichePourNom[];
  plafondAtteint: boolean;
}> {
  const lignes = await prisma.submission.findMany({
    where: { deletedAt: null, ...FILTRE_APPORTEUR_PRISMA },
    orderBy: { submittedAt: "desc" },
    take: PLAFOND_LECTURE_NOMS,
    select: { id: true, details: true, contactName: true, contactEmail: true },
  });
  const clair = (v: string | null): string | null => {
    if (!v) return null;
    try {
      return decryptPii(v);
    } catch {
      return null;
    }
  };
  return {
    fiches: lignes
      .filter((l) => estApporteur(l.details))
      .map((l) => ({ id: l.id, nom: clair(l.contactName), email: clair(l.contactEmail) })),
    plafondAtteint: lignes.length >= PLAFOND_LECTURE_NOMS,
  };
}

/** Les fiches de `liste` dont le nom correspond (vide si le nom ne suffit pas à chercher). */
export function fichesAuNomDans(
  liste: readonly FichePourNom[],
  nom: string | null | undefined,
): string[] {
  const mots = motsDuNom(nom);
  if (mots.length === 0) return [];
  return liste.filter((f) => nomCorrespond(mots, f.nom, f.email)).map((f) => f.id);
}

/**
 * La famille `apporteur` du moteur commun (FAC-7) : un échange apporteur, et la demande
 * (`Submission`) apporteur la plus récente de la personne.
 */
export const ADAPTATEUR_APPORTEUR: AdaptateurRattachement = {
  estEchange: (ligne) => estRendezVousApporteur(ligne),
  async ficheParEmpreinte(empreinte) {
    const dossier = await prisma.submission.findFirst({
      where: { contactEmailHash: empreinte, deletedAt: null, ...FILTRE_APPORTEUR_PRISMA },
      orderBy: { submittedAt: "desc" },
      select: { id: true, details: true },
    });
    // Double contrôle EN MÉMOIRE : la clause JSON fait le tri en base, le
    // prédicat pur fait foi. Si les deux divergeaient un jour, on préfère ne rien
    // rattacher plutôt que rattacher un client à un échange apporteur.
    return dossier && estApporteur(dossier.details) ? dossier.id : null;
  },
  fichesParNom: (nom) => fichesApporteurAuNom(nom),
  colonne: "linkedSubmissionId",
};
