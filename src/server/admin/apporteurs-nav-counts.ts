/**
 * Pastilles du menu « Apporteurs d'affaires » : trois compteurs « reste à faire », qui
 * descendent à zéro (même philosophie que les pastilles Qualiopi).
 *
 *   · présentations à traiter : déclarations sans réponse « Bien reçu / Déjà connue / … » ;
 *   · pièces de vigilance déposées : attestation URSSAF ou extrait d'immatriculation à juger ;
 *   · virements à faire : autofactures émises (commissions dues, `autofactureNumero` posé) dont le
 *     virement n'est pas encore confirmé par « Virement fait ».
 *
 * Prisma seul (pas d'`@/auth`, pas de rendu) : fail-soft, chaque compteur retombe à 0.
 */

import { lireComplementsAValider } from "@/features/apporteurs-reseau/complements-a-valider";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { WHERE_PIECE_A_JUGER } from "@/features/apporteurs-reseau/pieces-a-juger";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { prisma } from "@/lib/prisma";
import { lireComplementATraiter, totalDeLEcran } from "./apporteurs-complement-a-traiter";
import { compteursATraiter } from "./apporteurs-compteurs-a-traiter";

export interface ApporteursNavCounts {
  presentations: number;
  /** Rendez-vous proposés par l'outil que le dirigeant n'a ni validés ni écartés (0 si éteint). */
  propositions: number;
  pieces: number;
  virements: number;
  /** Candidats à appeler (lot DS-20) : clé présente SEULEMENT console V10 allumée. */
  aAppeler?: number;
  /** Total des files « À traiter » (lot IMP-17) : clé présente SEULEMENT console V10 allumée. */
  aTraiter?: number;
  /** Primes à valider (lot 6-H1) : clé présente SEULEMENT nouveau dessin allumé. */
  primes?: number;
}

export const APPORTEURS_NAV_VIDES: ApporteursNavCounts = {
  presentations: 0,
  propositions: 0,
  pieces: 0,
  virements: 0,
};

export async function compterApporteursNav(
  maintenant: Date = new Date(),
  /** Mêmes droits que l'écran « À traiter » : la pastille compte les lignes que le rôle voit. */
  options: { contrats?: boolean; origines?: boolean; primes?: boolean } = {},
): Promise<ApporteursNavCounts> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return APPORTEURS_NAV_VIDES;
  // Les pièces d'un apporteur RETIRÉ du réseau ne comptent pas dans la pastille (relecture de
  // a1, 08/10) : elles restent consultables sur sa fiche, onglet « Retirés ».
  const retires = await idsRetires().catch(() => new Set<string>());
  const [presentations, propositions, pieces, virements] = await Promise.all([
    prisma.presentationEntreprise
      .count({ where: { statut: "reservee", contactEnvoyeAt: null } })
      .catch(() => 0),
    propositionsATraiter().catch(() => 0),
    prisma.pieceApporteur
      .count({
        where: {
          ...WHERE_PIECE_A_JUGER,
          ...(retires.size > 0 ? { apporteurId: { notIn: [...retires] } } : {}),
        },
      })
      .catch(() => 0),
    virementsAFaire().catch(() => 0),
  ]);
  if (!consoleV10Active()) return { presentations, propositions, pieces, virements };
  const [lourds, primes] = await Promise.all([
    compteATraiterEnCache(maintenant, options),
    // Panne : pas de pastille, jamais un zéro inventé.
    options.primes === true && consoleDessinActif()
      ? primesAValider().catch(() => null)
      : Promise.resolve(null),
  ]);
  return {
    presentations,
    propositions,
    pieces,
    virements,
    ...lourds,
    ...(primes === null ? {} : { primes }),
  };
}

/** Comme la file d'appels : les lectures lourdes ne sont pas refaites à chaque page de la console. */
export const DUREE_CACHE_A_TRAITER_MS = 30_000;
type ComptesLourds = { aAppeler: number; aTraiter: number };
/** Une entrée par droits : un rôle ne reçoit jamais le total calculé pour un autre. */
const cacheATraiter = new Map<string, { at: number; valeur: ComptesLourds }>();

/** Vide le cache de la pastille (tests). */
export function viderCachePastilleATraiter(): void {
  cacheATraiter.clear();
}

async function compteATraiterEnCache(
  maintenant: Date,
  options: { contrats?: boolean; origines?: boolean },
): Promise<ComptesLourds> {
  const cle = `${options.contrats === true}|${options.origines === true}`;
  const t = maintenant.getTime();
  const garde = cacheATraiter.get(cle);
  if (garde && Math.abs(t - garde.at) < DUREE_CACHE_A_TRAITER_MS) return garde.valeur;
  const [compteurs, complement] = await Promise.all([
    compteursATraiter(maintenant).catch(() => null),
    lireComplementATraiter("", maintenant, options).catch(() => null),
  ]);
  // « Candidats à appeler » : lu une seule fois, dans les lignes de l'écran.
  const candidats = complement?.ajouts.find((a) => a.cle === "candidats-a-appeler")?.nombre ?? null;
  const total = compteurs && complement ? totalDeLEcran(compteurs, complement.ajouts) : null;
  const valeur = { aAppeler: candidats ?? 0, aTraiter: total ?? 0 };
  // Une panne n'est pas gardée : la page suivante relit.
  if (candidats !== null && total !== null) cacheATraiter.set(cle, { at: t, valeur });
  return valeur;
}

/** Même compte que la liste des challenges : primes et compléments à valider. */
async function primesAValider(): Promise<number> {
  const [primes, complements] = await Promise.all([
    prisma.challengePrime.count({ where: { statut: "a_valider" } }),
    lireComplementsAValider(),
  ]);
  return primes + complements.length;
}

async function virementsAFaire(): Promise<number> {
  const g = await prisma.commissionApporteur.groupBy({
    by: ["autofactureNumero"],
    where: { statut: "due", autofactureNumero: { not: null } },
  });
  return g.length;
}

/**
 * Les rendez-vous proposés qui attendent le dirigeant (0 tant que l'interrupteur est éteint) :
 * EXACTEMENT les lignes de la liste de la console, annulées comprises (un rendez-vous annulé et
 * pas encore tranché est une décision à prendre : il retient l'ancien apporteur). Aucune lecture
 * de la source ; jamais un nombre de présentations par apporteur.
 */
async function propositionsATraiter(): Promise<number> {
  if (!validationParRendezVousActive()) return 0;
  const reservees = await prisma.presentationEntreprise.findMany({
    where: { statut: "reservee" },
    select: { id: true },
  });
  if (reservees.length === 0) return 0;
  return prisma.propositionRendezVousPresentation.count({
    where: {
      ecarteeAt: null,
      retenueAt: null,
      presentationId: { in: reservees.map((x) => x.id) },
    },
  });
}
