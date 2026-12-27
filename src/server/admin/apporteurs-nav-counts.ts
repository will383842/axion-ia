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

import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { origineEnBaseGroupee } from "@/features/apporteurs-reseau/expiration-lien";
import { lireAppelsListe } from "@/features/commercial-application/appels-relance-lecture";
import { AUCUN_APPEL, estAAppeler } from "@/lib/commercial-application/a-appeler";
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
  options: { contrats?: boolean } = {},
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
          type: { in: ["vigilance", "immatriculation"] },
          statut: "deposee",
          remplaceeAt: null,
          purgeeAt: null,
          apporteur: { effaceLe: null },
          ...(retires.size > 0 ? { apporteurId: { notIn: [...retires] } } : {}),
        },
      })
      .catch(() => 0),
    virementsAFaire().catch(() => 0),
  ]);
  if (!consoleV10Active()) return { presentations, propositions, pieces, virements };
  const [aAppeler, aTraiter] = await Promise.all([
    candidatsAAppeler(retires, maintenant).catch(() => 0),
    Promise.all([compteursATraiter(maintenant), lireComplementATraiter("", maintenant, options)])
      .then(([compteurs, { ajouts }]) => totalDeLEcran(compteurs, ajouts))
      .catch(() => 0),
  ]);
  return { presentations, propositions, pieces, virements, aAppeler, aTraiter };
}

/**
 * Les candidats dont le contrat est parti depuis 10 jours sans signature, ou dont le rappel prévu
 * est arrivé : la même sélection que l'alerte du passage quotidien (`etapeAAppeler`) et que
 * l'onglet « À appeler » de la liste, sans le plancher de retard (la liste montre aussi les
 * retards). Aucun nom, aucune note : un nombre. Lu seulement console V10 allumée.
 */
async function candidatsAAppeler(retires: ReadonlySet<string>, maintenant: Date): Promise<number> {
  const candidats = await prisma.apporteurReseau.findMany({
    where: { statut: "dossier_en_cours", signeParApporteurAt: null, effaceLe: null },
    select: { id: true, submissionId: true },
  });
  const actifs = candidats.filter((c) => !retires.has(c.id));
  if (actifs.length === 0) return 0;
  const appels = await lireAppelsListe(actifs.map((c) => c.id));
  let n = 0;
  const origines = await origineEnBaseGroupee(actifs, { partisSeulement: true });
  for (const c of actifs) {
    const origine = origines.get(c.id);
    if (!origine) continue;
    const etape = { type: "contrat-envoye", le: origine } as const;
    if (estAAppeler(etape, appels.get(c.id) ?? AUCUN_APPEL, maintenant)) n += 1;
  }
  return n;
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
