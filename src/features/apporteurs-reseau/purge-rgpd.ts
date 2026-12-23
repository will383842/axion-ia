// Réseau d'apporteurs — PR N (#2464, point 6) : la purge RGPD des données d'identité et de paiement.
// Aucun `server-only` : tourne dans le WORKER (passage quotidien).
//
// ⛔ AUCUNE PURGE DE DONNÉES DE PERSONNES (décision de Will). Ce fichier n'écrit plus rien : la lecture
// de l'interrupteur rend toujours « éteint » et l'ancien mode d'effacement a été retiré du code. Il ne
// reste que le comptage à blanc (mode « essai », jamais atteignable tant que l'interrupteur est éteint),
// qui n'écrit rien et ne rend qu'une alerte récapitulative sans aucun nom.
//
// Les échéances sont dans `purge-rgpd-regles.ts`.
import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import {
  ajouterMois,
  DUREE_CONTRAT_TERMINE_ANS,
  DUREE_INACTIF_MOIS,
  DUREE_REFUSE_MOIS,
  echeancePurge,
  type ReglePurge,
} from "./purge-rgpd-regles";
import { signalerErreurReseau } from "./signaler";

export type ModePurge = "essai" | "appliquer";

export const PURGE_MAX_PAR_PASSAGE = 20;
const CANDIDATS_MAX = 200;
/** Lecture seule du statut « contrat terminé » : la purge n'écrit jamais un statut (cf. la-resiliation-n-est-jamais-immediate). */
const STATUT_TERMINE = "resilie" as const;

/**
 * L'interrupteur est NEUTRALISÉ : aucune purge de données de personnes. Toujours « éteint », quelle que
 * soit la valeur de `APPORTEURS_PURGE_RGPD`.
 */
export function modePurgeRgpd(): ModePurge | null {
  return null;
}

export interface BilanPurgeRgpd {
  mode: ModePurge;
  parRegle: Record<ReglePurge, number>;
  purgees: number;
  erreurs: number;
}

function bilanVide(mode: ModePurge): BilanPurgeRgpd {
  return {
    mode,
    parRegle: { contrat_termine_5ans: 0, refuse_6mois: 0, inactif_24mois: 0, piece_6mois: 0 },
    purgees: 0,
    erreurs: 0,
  };
}

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

/** Le journal de purge existe-t-il ? Sans lui, rien n'est fait (une purge sans trace est interdite). */
async function lireDejaPurges(regles: ReglePurge[]): Promise<Set<string> | null> {
  try {
    const l = await prisma.apporteurPurgeRgpd.findMany({
      where: { regle: { in: regles } },
      select: { apporteurId: true },
    });
    return new Set(l.map((x) => x.apporteurId));
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

async function ibanTablesPresentes(): Promise<boolean> {
  try {
    await prisma.apporteurChangementIban.count({
      where: { apporteurId: "00000000-0000-0000-0000-000000000000" },
    });
    return true;
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

async function contexte(apporteurId: string, tablesIban: boolean) {
  const [argent, litige, virement, pieceAf] = await Promise.all([
    prisma.commissionApporteur.count({
      where: { apporteurId, statut: { notIn: ["versee", "annulee"] } },
    }),
    prisma.commissionApporteur.count({ where: { apporteurId, litigeDepuis: { not: null } } }),
    prisma.commissionApporteur.aggregate({ where: { apporteurId }, _max: { verseeAt: true } }),
    prisma.pieceAutofactureApporteur.aggregate({ where: { apporteurId }, _max: { emiseAt: true } }),
  ]);
  let dernierCompte: Date | null = null;
  let changementCompteEnCours = false;
  if (tablesIban) {
    const [vc, enCours] = await Promise.all([
      prisma.apporteurVirementCompte.aggregate({ where: { apporteurId }, _max: { verseAt: true } }),
      prisma.apporteurChangementIban.count({
        where: { apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
      }),
    ]);
    dernierCompte = vc._max.verseAt;
    changementCompteEnCours = enCours > 0;
  }
  const v = [virement._max.verseeAt, dernierCompte].filter((d): d is Date => !!d);
  return {
    argentEnJeu: argent > 0,
    litigeOuvert: litige > 0,
    changementCompteEnCours,
    dernierVirementAt: v.length ? new Date(Math.max(...v.map((d) => d.getTime()))) : null,
    dernierePieceAutofactureAt: pieceAf._max.emiseAt,
  };
}

/**
 * Comptage à blanc des échéances. N'écrit jamais rien, quel que soit le mode demandé (« appliquer » est
 * traité comme « essai »). Rend le bilan ; ne lève pas pour un apporteur isolé
 * (l'erreur est comptée et signalée sans donnée personnelle).
 */
export async function purgerDonneesApporteurs(
  maintenant: Date,
  mode: ModePurge,
): Promise<BilanPurgeRgpd> {
  const bilan = bilanVide(mode);
  const deja = await lireDejaPurges(["contrat_termine_5ans", "refuse_6mois", "inactif_24mois"]);
  if (!deja) return bilan; // table du journal absente : migration pas encore passée
  const tablesIban = await ibanTablesPresentes();

  const candidats = await prisma.apporteurReseau.findMany({
    where: {
      id: { notIn: [...deja] },
      OR: [
        { statut: "refuse", refuseAt: { lte: ajouterMois(maintenant, -DUREE_REFUSE_MOIS) } },
        {
          statut: STATUT_TERMINE,
          resilieAt: { lte: ajouterMois(maintenant, -12 * DUREE_CONTRAT_TERMINE_ANS) },
        },
        {
          statut: { in: ["dossier_en_cours", "a_completer", "a_verifier"] },
          signeParSocieteAt: null,
          majAt: { lte: ajouterMois(maintenant, -DUREE_INACTIF_MOIS) },
        },
      ],
    },
    select: {
      id: true,
      statut: true,
      refuseAt: true,
      resilieAt: true,
      majAt: true,
      signeParSocieteAt: true,
    },
    orderBy: { majAt: "asc" },
    take: CANDIDATS_MAX,
  });

  for (const c of candidats) {
    if (bilan.purgees >= PURGE_MAX_PAR_PASSAGE) break;
    try {
      const ctx = await contexte(c.id, tablesIban);
      const e = echeancePurge({ ...c, ...ctx });
      if (!e || e.echeanceAt > maintenant) continue;
      bilan.parRegle[e.regle] += 1;
      bilan.purgees += 1;
    } catch (err) {
      bilan.erreurs += 1;
      signalerErreurReseau("purge RGPD : un apporteur", err);
    }
  }

  if (mode === "essai") await rendreCompte(maintenant, bilan);
  return bilan;
}

/** Mode essai : UNE alerte interne récapitulative (nombres par règle, aucun nom, aucun identifiant). */
async function rendreCompte(maintenant: Date, bilan: BilanPurgeRgpd): Promise<void> {
  const mois = maintenant.toISOString().slice(0, 7);
  const t = bilan.parRegle;
  await alerteInterne({
    jobId: `purge-rgpd-essai-${mois}`,
    code: "apporteur_purge_rgpd_essai",
    titre: "Purge RGPD des apporteurs : essai à blanc",
    message: `Essai à blanc, rien n'a été effacé. À purger : contrat terminé (5 ans) ${t.contrat_termine_5ans} ; dossier refusé (6 mois) ${t.refuse_6mois} ; dossier inactif (24 mois) ${t.inactif_24mois}.`,
    cibleType: "ApporteurPurgeRgpd",
    cibleId: mois,
    maintenant,
  });
}
