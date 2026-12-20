/**
 * Avenant 2.8 (#2512, lot S1) — dépôt de données de la table `apporteur_avenants`.
 *
 * Une seule ligne ACTIVE (propose | accepte | enregistre) par apporteur : garantie par un index unique partiel
 * SQL ; ce module en traduit le refus en erreur claire. Les transitions de statut sont limitées :
 *   propose → accepte | decline | retire      accepte → enregistre | retire
 * `decline`, `retire` et `enregistre` n'ont pas de suite autre que celle ci-dessus. `enregistreAt` (date d'effet)
 * est fixé une seule fois, à l'enregistrement.
 *
 * ⚠️ Aucun `server-only` (worker et scripts l'importent). Aucun nom ni donnée d'apporteur dans les journaux.
 */

import { prisma } from "@/lib/prisma";
import { contrat2_11Actif } from "../interrupteur-contrat-2-11";
import { tableAbsente } from "../reservation-presentation";

export const STATUTS_AVENANT = ["propose", "accepte", "enregistre", "decline", "retire"] as const;
export type StatutAvenant = (typeof STATUTS_AVENANT)[number];

/** Statuts qui comptent comme « la ligne active » de l'apporteur. */
export const STATUTS_ACTIFS: readonly StatutAvenant[] = ["propose", "accepte", "enregistre"];

/**
 * Statuts « en cours » (avenant n° 2, migration 20261219230000) : une seule ligne en cours par apporteur, mais un
 * apporteur peut porter un avenant n° 1 ENREGISTRÉ et un avenant n° 2 en cours (une ligne enregistrée par version).
 */
export const STATUTS_EN_COURS: readonly StatutAvenant[] = ["propose", "accepte"];

const TRANSITIONS: Readonly<Record<StatutAvenant, readonly StatutAvenant[]>> = {
  propose: ["accepte", "decline", "retire"],
  accepte: ["enregistre", "retire"],
  enregistre: [],
  decline: [],
  retire: [],
};

export function transitionAutorisee(de: StatutAvenant, vers: StatutAvenant): boolean {
  return TRANSITIONS[de].includes(vers);
}

export class AvenantErreur extends Error {
  constructor(
    readonly code: "deja_actif" | "transition_interdite" | "introuvable" | "ligne_changee",
    message: string,
  ) {
    super(message);
    this.name = "AvenantErreur";
  }
}

export type EntreeProposition = {
  apporteurId: string;
  versionCible: string;
  versionDepart: string;
  texteAvenant: string;
  texteAvenantSha256: string;
  texteContratSha256: string;
  /** Défaut : maintenant. */
  proposeAt?: Date;
};

/**
 * La ligne active de l'apporteur, ou `null`.
 *
 * Contrat 2.11 éteint : la requête d'avant, inchangée (une seule ligne active possible). Allumé : un apporteur peut
 * porter deux lignes (n° 1 enregistré, n° 2 en cours) ; on rend d'abord la ligne EN COURS, sinon la dernière
 * ENREGISTRÉE (plus grand `numero`) : jamais « la première trouvée ».
 */
export async function avenantActif(apporteurId: string) {
  if (!contrat2_11Actif()) {
    return prisma.apporteurAvenant.findFirst({
      where: { apporteurId, statut: { in: [...STATUTS_ACTIFS] } },
    });
  }
  return (
    (await avenantEnCours(apporteurId)) ??
    prisma.apporteurAvenant.findFirst({
      where: { apporteurId, statut: "enregistre" },
      orderBy: { numero: "desc" },
    })
  );
}

/**
 * Les avenants ACCEPTÉS ou ENREGISTRÉS de l'apporteur, du plus ancien au plus récent (« Mes documents » : chaque
 * pièce remise, jamais seulement la première ligne trouvée).
 */
export async function avenantsAcceptes(apporteurId: string) {
  return prisma.apporteurAvenant.findMany({
    where: { apporteurId, statut: { in: ["accepte", "enregistre"] } },
    orderBy: { numero: "asc" },
  });
}

/** La ligne EN COURS (`propose` ou `accepte`) de l'apporteur, ou `null` (une seule possible : index unique). */
export async function avenantEnCours(apporteurId: string) {
  return prisma.apporteurAvenant.findFirst({
    where: { apporteurId, statut: { in: [...STATUTS_EN_COURS] } },
    orderBy: { numero: "desc" },
  });
}

/**
 * Les avenants ENREGISTRÉS des apporteurs (clé : apporteurId ; valeur : la LISTE de leurs avenants, du plus
 * ancien au plus récent : un apporteur peut en porter plusieurs, jamais seulement le dernier). Table absente (fenêtre
 * app/worker, migration pas encore passée) : carte vide, la grille reste celle d'avant.
 *
 * Lecture PARTAGÉE : grille d'une ligne de commission, passage quotidien (bascule) et audit
 * Journée IA passent tous par ici. Un avenant seulement `accepte`, `propose`, `decline` ou
 * `retire` n'y figure pas : il ne change aucune grille tant qu'il n'est pas enregistré.
 */
export async function lireAvenantsEnregistres(
  apporteurIds: readonly string[],
  db: Pick<typeof prisma, "apporteurAvenant"> = prisma,
): Promise<Map<string, unknown[]>> {
  const m = new Map<string, unknown[]>();
  if (apporteurIds.length === 0) return m;
  try {
    const ls = await db.apporteurAvenant.findMany({
      where: { apporteurId: { in: [...apporteurIds] }, statut: "enregistre" },
      orderBy: { enregistreAt: "asc" },
      select: {
        apporteurId: true,
        statut: true,
        enregistreAt: true,
        versionCible: true,
        texteAvenant: true,
        texteContratSha256: true,
      },
    });
    // TOUS les avenants enregistrés de l'apporteur (n° 1, n° 2…), du plus ancien au plus récent :
    // `regleDe` et `dateEffetAvenant` choisissent celui en vigueur à la date voulue.
    for (const l of ls) m.set(l.apporteurId, [...(m.get(l.apporteurId) ?? []), l]);
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return m;
}

/** La LISTE des avenants ENREGISTRÉS d'un apporteur, ou `null` si aucun (même lecture que `lireAvenantsEnregistres`). */
export async function lireAvenantEnregistre(
  apporteurId: string,
  db: Pick<typeof prisma, "apporteurAvenant"> = prisma,
): Promise<unknown> {
  return (await lireAvenantsEnregistres([apporteurId], db)).get(apporteurId) ?? null;
}

/**
 * Crée une proposition (statut `propose`). Contrat 2.11 éteint : refuse s'il existe déjà une ligne active (comme
 * avant). Allumé : refuse s'il existe une ligne EN COURS, ou un avenant déjà ENREGISTRÉ pour la même version cible.
 */
export async function creerProposition(e: EntreeProposition) {
  if (!contrat2_11Actif()) {
    if (await avenantActif(e.apporteurId)) {
      throw new AvenantErreur("deja_actif", "Cet apporteur a déjà un avenant actif.");
    }
  } else {
    const bloquant = await prisma.apporteurAvenant.findFirst({
      where: {
        apporteurId: e.apporteurId,
        OR: [
          { statut: { in: [...STATUTS_EN_COURS] } },
          { statut: "enregistre", versionCible: e.versionCible },
        ],
      },
      select: { id: true },
    });
    if (bloquant) throw new AvenantErreur("deja_actif", "Cet apporteur a déjà un avenant actif.");
  }
  const dernier = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId: e.apporteurId },
    orderBy: { numero: "desc" },
    select: { numero: true },
  });
  try {
    return await prisma.apporteurAvenant.create({
      data: {
        apporteurId: e.apporteurId,
        numero: (dernier?.numero ?? 0) + 1,
        versionCible: e.versionCible,
        versionDepart: e.versionDepart,
        texteAvenant: e.texteAvenant,
        texteAvenantSha256: e.texteAvenantSha256,
        texteContratSha256: e.texteContratSha256,
        statut: "propose",
        ...(e.proposeAt ? { proposeAt: e.proposeAt } : {}),
      },
    });
  } catch (err) {
    // Course perdue contre l'index unique partiel (P2002).
    if ((err as { code?: unknown } | null)?.code === "P2002") {
      throw new AvenantErreur("deja_actif", "Cet apporteur a déjà un avenant actif.");
    }
    throw err;
  }
}

export type ChampsTransition = {
  /** Pour `accepte` : preuve (IP hachée, navigateur, cases). */
  preuve?: unknown;
  /** Pour `accepte`. */
  accepteAt?: Date;
  /** Pour `enregistre` : date d'effet. Défaut : maintenant. */
  enregistreAt?: Date;
  pdfCle?: string;
};

/**
 * Change le statut d'une ligne. La mise à jour est conditionnée au statut lu (aucune course ne passe deux fois),
 * et `enregistreAt` n'est jamais réécrit.
 */
export async function changerStatut(
  id: string,
  vers: StatutAvenant,
  champs: ChampsTransition = {},
) {
  const ligne = await prisma.apporteurAvenant.findUnique({ where: { id } });
  if (!ligne) throw new AvenantErreur("introuvable", "Avenant introuvable.");
  const de = ligne.statut as StatutAvenant;
  if (!transitionAutorisee(de, vers)) {
    throw new AvenantErreur("transition_interdite", `Transition interdite : ${de} → ${vers}.`);
  }
  const maintenant = new Date();
  const data: Record<string, unknown> = { statut: vers };
  if (vers === "accepte") {
    data.accepteAt = champs.accepteAt ?? maintenant;
    if (champs.preuve !== undefined) data.preuve = champs.preuve;
  }
  if (vers === "enregistre" && ligne.enregistreAt === null) {
    data.enregistreAt = champs.enregistreAt ?? maintenant;
  }
  if (champs.pdfCle !== undefined) data.pdfCle = champs.pdfCle;
  const r = await prisma.apporteurAvenant.updateMany({
    where: { id, statut: de, ...(vers === "enregistre" ? { enregistreAt: null } : {}) },
    data,
  });
  if (r.count !== 1) {
    throw new AvenantErreur(
      "ligne_changee",
      "L'avenant a changé entre-temps ; relire puis réessayer.",
    );
  }
  return prisma.apporteurAvenant.findUnique({ where: { id } });
}
