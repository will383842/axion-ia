/**
 * Challenges d'apporteurs — SIMULATION « qui toucherait quoi » (lot 5-C5). Lecture seule : rien n'est
 * écrit, aucune alerte, aucun e-mail.
 *
 * Aucun calcul de prime n'est refait ici : les Journées sont lues par `lireJournees`, comptées par
 * `compterParApporteur` et les niveaux lus par `palierDu`, comme au constat. Seule la mise en forme de
 * la période est reprise du constat ; un test compare les deux montants.
 *
 * Aucun contrôle d'accès ici : la page ou l'action qui appelle le fait côté serveur.
 */
import { prisma } from "@/lib/prisma";

import {
  compterParApporteur,
  lireJournees,
  type JourneeLue,
  type JourneeNonReconnue,
} from "./challenge-constat";
import { lirePaliers, niveauDe, palierDu, type Palier } from "./challenge-paliers";
import {
  finEffective,
  jourParisDe,
  lireConditionDePrix,
  reglementExclutLAutoAchat,
  reglementExclutVentesAxion,
  seuilAtteint,
  MOTIF_REFUS_RECOMPTE,
} from "./challenge-regles";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { marquerVentesAxion } from "./origine-vente";

/** Les écrans de 5-C5 : la console des challenges ET les niveaux 2027. */
export const explicationsActives = (): boolean =>
  challengesConsoleActifs() && challengesPaliersActifs();

export const SELECTION_CHALLENGE = {
  id: true,
  titre: true,
  statut: true,
  archiveAt: true,
  debutLe: true,
  finLe: true,
  paiementJusquAu: true,
  seuil: true,
  primeHtCents: true,
  reglement: true,
  reglementSha256: true,
  publieAt: true,
  niveau: true,
  version: true,
} as const;

export interface ChallengeLu {
  id: string;
  titre: string;
  statut: string;
  archiveAt: Date | null;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  reglementSha256: string | null;
  publieAt: Date | null;
  niveau: string | null;
  version: number | null;
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);

/** La période et les conditions du règlement ; `null` : la condition de prix ne se lit pas. */
export function periodeDuChallenge(c: ChallengeLu, seuil: number) {
  const prix = lireConditionDePrix(c.reglement);
  const regle = prix.etat === "aucune" ? null : prixMinimumJourneeCents();
  if (prix.etat !== "aucune" && !(prix.etat === "minimum" && regle === prix.cents)) return null;
  return {
    debutLe: jour(c.debutLe),
    finLe: finEffective({
      debutLe: jour(c.debutLe),
      finLe: jour(c.finLe),
      statut: c.statut,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    }),
    paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
    seuil,
    prixMinimumCents: regle,
    excluAutoAchat: reglementExclutLAutoAchat(c.reglement),
    excluVentesAxion: reglementExclutVentesAxion(c.reglement),
  };
}

/** Les Journées telles que le constat les voit, origine des ventes comprise. */
export async function lireVentesDuChallenge(
  c: ChallengeLu,
): Promise<{ lues: JourneeLue[]; nonReconnues: JourneeNonReconnue[] }> {
  const { lues, nonReconnues } = await lireJournees(reglementExclutLAutoAchat(c.reglement));
  return { lues: await marquerVentesAxion(lues), nonReconnues };
}

export interface LigneSimulation {
  apporteurId: string;
  nbJournees: number;
  /** Niveau atteint (1 = le plus bas). */
  palierRang: number;
  /** Montant TOTAL de ce niveau, en centimes HT. */
  montantHtCents: number;
  atteintLe: string;
  /** Statut de la prime déjà enregistrée ; `null` : aucune. */
  primeStatut: string | null;
}

export type ResultatSimulation =
  | {
      ok: true;
      lignes: LigneSimulation[];
      /** Somme des primes que le constat créerait ou mettrait à jour (hors primes déjà décidées). */
      totalHtCents: number;
      /** Sans date limite de paiement, le constat ne crée aucune prime. */
      creationSuspendue: boolean;
    }
  | {
      ok: false;
      code: "eteint" | "inconnu" | "presentation" | "paliers" | "prix_minimum" | "source";
    };

/** Les niveaux du constat ; un challenge d'avant les niveaux en reçoit un seul (sans l'écrire ici). */
async function paliersDuChallenge(c: ChallengeLu): Promise<readonly Palier[] | null> {
  const lignes = await prisma.challengePalier.findMany({
    where: { challengeId: { in: [c.id] } },
    select: { challengeId: true },
  });
  if (lignes.length === 0 && c.version == null && c.niveau == null)
    return [{ marche: 1, seuil: c.seuil, montantHtCents: c.primeHtCents }];
  return (await lirePaliers([c])).get(c.id) ?? null;
}

/** « Qui toucherait quoi » si le constat passait maintenant. Dossiers d'essai exclus. */
export async function simulerChallenge(challengeId: string): Promise<ResultatSimulation> {
  if (!explicationsActives()) return { ok: false, code: "eteint" };
  const c: ChallengeLu | null = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: SELECTION_CHALLENGE,
  });
  if (!c) return { ok: false, code: "inconnu" };
  if (niveauDe(c) === "cooptation") return { ok: false, code: "presentation" };
  const paliers = await paliersDuChallenge(c);
  if (!paliers) return { ok: false, code: "paliers" };
  const periode = periodeDuChallenge(c, paliers[0]!.seuil);
  if (!periode) return { ok: false, code: "prix_minimum" };
  let lues: JourneeLue[];
  try {
    ({ lues } = await lireVentesDuChallenge(c));
  } catch {
    return { ok: false, code: "source" };
  }
  const comptes = [...compterParApporteur(lues, periode)].filter(([, r]) =>
    seuilAtteint(r.nbJournees, periode.seuil),
  );
  const essais = await idsDossiersEssai(comptes.map(([id]) => id));
  const primes = await prisma.challengePrime.findMany({ where: { challengeId: c.id } });
  const lignes: LigneSimulation[] = [];
  let totalHtCents = 0;
  for (const [apporteurId, r] of comptes) {
    const du = essais.has(apporteurId) ? null : palierDu(paliers, r);
    if (!du) continue;
    const prime = primes.find((p) => p.apporteurId === apporteurId);
    lignes.push({
      apporteurId,
      nbJournees: r.nbJournees,
      palierRang: du.palier.marche,
      montantHtCents: du.palier.montantHtCents,
      atteintLe: du.atteintLe,
      primeStatut: prime?.statut ?? null,
    });
    const ouverte =
      !prime ||
      prime.statut === "a_valider" ||
      (prime.statut === "refusee" && prime.motif === MOTIF_REFUS_RECOMPTE && !prime.decideePar);
    if (ouverte) totalHtCents += du.palier.montantHtCents;
  }
  lignes.sort((a, b) => a.apporteurId.localeCompare(b.apporteurId));
  return { ok: true, lignes, totalHtCents, creationSuspendue: c.paiementJusquAu === null };
}
