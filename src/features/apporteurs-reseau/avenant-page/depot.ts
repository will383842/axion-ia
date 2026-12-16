/**
 * Avenant « Demandes reçues par votre page » (E9a) — dépôt de la table `team_page_avenants`.
 *
 * Table PROPRE : aucune lecture ni écriture dans `apporteur_avenants`. Une seule ligne ACTIVE (`propose` ou
 * `accepte`) par apporteur, garantie par l'index unique partiel SQL de la migration ; ce module en traduit le
 * refus en erreur claire. Transitions : `propose` → `accepte` | `decline` | `retire` ; `accepte` n'a PAS de
 * sortie (un avenant accepté ne se retire pas : contrat signé). Table absente (`P2021`, fenêtre app/worker)
 * → « aucun avenant ».
 *
 * ⚠️ Aucun `server-only` (le worker et les tests l'importent). Aucun nom ni donnée d'apporteur dans les journaux.
 */

import { prisma } from "@/lib/prisma";
import { tableAbsente } from "../reservation-presentation";
import { VERSION_AVENANT_PAGE } from "./texte";
import { VERSION_AVENANT_PAGE_V2 } from "./texte-v2";

/**
 * `propose_v2` : proposition de la version 2. Elle est HORS de l'index unique partiel (`propose`, `accepte`) : une v1
 * acceptée ne l'empêche pas d'être proposée, et refuser la v2 laisse la v1 en vigueur. L'acceptation de la v2 retire
 * la v1 dans la même transaction (aucune migration).
 */
export const STATUTS_AVENANT_PAGE = [
  "propose",
  "propose_v2",
  "accepte",
  "decline",
  "retire",
] as const;
export type StatutAvenantPage = (typeof STATUTS_AVENANT_PAGE)[number];

/** Statuts qui comptent comme « la ligne active » de l'apporteur (ceux de l'index unique partiel). */
export const STATUTS_ACTIFS_PAGE: readonly StatutAvenantPage[] = ["propose", "accepte"];

const TRANSITIONS: Readonly<Record<StatutAvenantPage, readonly StatutAvenantPage[]>> = {
  propose: ["accepte", "decline", "retire"],
  propose_v2: ["accepte", "decline", "retire"],
  accepte: [],
  decline: [],
  retire: [],
};

export function transitionAutoriseePage(de: StatutAvenantPage, vers: StatutAvenantPage): boolean {
  return TRANSITIONS[de].includes(vers);
}

export class AvenantPageErreur extends Error {
  constructor(
    readonly code: "deja_actif" | "transition_interdite" | "ligne_changee",
    message: string,
  ) {
    super(message);
    this.name = "AvenantPageErreur";
  }
}

export interface LigneAvenantPage {
  id: string;
  apporteurId: string;
  version: string;
  texte: string;
  texteSha256: string;
  statut: StatutAvenantPage;
  proposeAt: Date;
  accepteAt: Date | null;
  declineAt: Date | null;
  retireAt: Date | null;
  preuve: unknown;
  pdfCle: string | null;
}

/** La ligne la plus récente de l'apporteur (tout statut), ou `null` (aucune, ou table absente). */
export async function lireAvenantPage(apporteurId: string): Promise<LigneAvenantPage | null> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: { apporteurId },
      orderBy: { proposeAt: "desc" },
    });
    return (l as LigneAvenantPage | null) ?? null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/**
 * L'avenant ACCEPTÉ de l'apporteur à la date `a` (`accepteAt <= a`), ou `null`. Lu par la fenêtre de dix
 * jours (E9b) et par l'e-mail « votre page est en ligne ». Table absente : `null`.
 */
export async function avenantPageAccepte(
  apporteurId: string,
  a: Date,
): Promise<{ id: string } | null> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: { apporteurId, statut: "accepte", accepteAt: { lte: a } },
      select: { id: true },
    });
    return l ?? null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

export async function creerPropositionPage(e: {
  apporteurId: string;
  texte: string;
  texteSha256: string;
  proposeAt?: Date;
  /** Défaut : la v1. La v2 est rangée en `propose_v2`. */
  version?: string;
}): Promise<{ id: string }> {
  const version = e.version ?? VERSION_AVENANT_PAGE;
  try {
    if (version === VERSION_AVENANT_PAGE_V2) {
      const deja = await prisma.teamPageAvenant.findFirst({
        where: { apporteurId: e.apporteurId, version, statut: { in: ["propose_v2", "accepte"] } },
        select: { id: true },
      });
      if (deja) throw new AvenantPageErreur("deja_actif", "La version 2 est déjà proposée.");
    }
    return await prisma.teamPageAvenant.create({
      data: {
        apporteurId: e.apporteurId,
        version,
        texte: e.texte,
        texteSha256: e.texteSha256,
        statut: version === VERSION_AVENANT_PAGE_V2 ? "propose_v2" : "propose",
        ...(e.proposeAt ? { proposeAt: e.proposeAt } : {}),
      },
      select: { id: true },
    });
  } catch (err) {
    if (err instanceof AvenantPageErreur) throw err;
    if ((err as { code?: unknown } | null)?.code === "P2002") {
      throw new AvenantPageErreur("deja_actif", "Un avenant est déjà actif pour cet apporteur.");
    }
    throw err;
  }
}

/**
 * Change le statut d'une ligne, SOUS CONDITION du statut lu (aucune course ne passe deux fois).
 * Le champ daté du nouveau statut est posé avec lui.
 */
export async function changerStatutPage(
  id: string,
  de: StatutAvenantPage,
  vers: StatutAvenantPage,
  extra: { preuve?: unknown; pdfCle?: string | null; maintenant?: Date } = {},
): Promise<void> {
  if (!transitionAutoriseePage(de, vers)) {
    throw new AvenantPageErreur("transition_interdite", `Transition interdite : ${de} → ${vers}.`);
  }
  const maintenant = extra.maintenant ?? new Date();
  const horodatage =
    vers === "accepte"
      ? { accepteAt: maintenant }
      : vers === "decline"
        ? { declineAt: maintenant }
        : { retireAt: maintenant };
  const donnees = {
    statut: vers,
    ...horodatage,
    ...(extra.preuve !== undefined ? { preuve: extra.preuve as object } : {}),
    ...(extra.pdfCle !== undefined ? { pdfCle: extra.pdfCle } : {}),
  };
  let compte: number;
  if (de === "propose_v2" && vers === "accepte") {
    // La v2 REMPLACE la v1 : la v1 (proposée ou acceptée) est retirée dans la même transaction, avant que la v2 ne
    // devienne active (index unique partiel). Un échec défait les deux écritures.
    compte = await prisma.$transaction(async (tx) => {
      const ligne = await tx.teamPageAvenant.findUnique({
        where: { id },
        select: { apporteurId: true, statut: true },
      });
      if (!ligne || ligne.statut !== de) return 0;
      await tx.teamPageAvenant.updateMany({
        where: {
          apporteurId: ligne.apporteurId,
          version: VERSION_AVENANT_PAGE,
          statut: { in: ["propose", "accepte"] },
        },
        data: { statut: "retire", retireAt: maintenant },
      });
      return (await tx.teamPageAvenant.updateMany({ where: { id, statut: de }, data: donnees }))
        .count;
    });
  } else {
    compte = (await prisma.teamPageAvenant.updateMany({ where: { id, statut: de }, data: donnees }))
      .count;
  }
  if (compte !== 1) {
    throw new AvenantPageErreur("ligne_changee", "L'avenant a changé entre-temps.");
  }
}
