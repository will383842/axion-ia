/**
 * Avenant « Demandes reçues par votre page » (E9a) — dépôt de la table `team_page_avenants`.
 *
 * Table PROPRE : aucune lecture ni écriture dans `apporteur_avenants`. Une seule ligne ACTIVE (`propose` ou
 * `accepte`) par apporteur, TOUTES VERSIONS CONFONDUES, garantie par l'index unique partiel SQL de la migration ;
 * ce module en traduit le refus en erreur claire. Deux versions y vivent : `demandes-page-v1` et
 * `option-appel-v1`. Chaque lecture filtre SA version : un signataire de l'une n'active jamais les règles de
 * l'autre. Transitions : `propose` → `accepte` | `decline` | `retire` ; `accepte` → `retire` pour
 * `option-appel-v1` SEULEMENT (fin, article 15.4) ; `demandes-page-v1` accepté n'a PAS de sortie. Table absente
 * (`P2021`, fenêtre app/worker) → « aucun avenant ».
 *
 * ⚠️ Aucun `server-only` (le worker et les tests l'importent). Aucun nom ni donnée d'apporteur dans les journaux.
 */

import { prisma } from "@/lib/prisma";
import { tableAbsente } from "../reservation-presentation";
import { VERSION_AVENANT_PAGE } from "./texte";
import { VERSION_AVENANT_APPEL } from "./texte-option-appel";

/** Les versions connues de la table. */
export type VersionAvenantPage = typeof VERSION_AVENANT_PAGE | typeof VERSION_AVENANT_APPEL;

export const STATUTS_AVENANT_PAGE = ["propose", "accepte", "decline", "retire"] as const;
export type StatutAvenantPage = (typeof STATUTS_AVENANT_PAGE)[number];

/** Statuts qui comptent comme « la ligne active » de l'apporteur (ceux de l'index unique partiel). */
export const STATUTS_ACTIFS_PAGE: readonly StatutAvenantPage[] = ["propose", "accepte"];

const TRANSITIONS: Readonly<Record<StatutAvenantPage, readonly StatutAvenantPage[]>> = {
  propose: ["accepte", "decline", "retire"],
  accepte: [],
  decline: [],
  retire: [],
};

export function transitionAutoriseePage(
  de: StatutAvenantPage,
  vers: StatutAvenantPage,
  version: string = VERSION_AVENANT_PAGE,
): boolean {
  // Article 15.4 de l'avenant d'appel : la fin est possible, pour CETTE version seule.
  if (de === "accepte" && vers === "retire") return version === VERSION_AVENANT_APPEL;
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

/**
 * La ligne la plus récente de l'apporteur pour UNE version (tout statut), ou `null` (aucune, ou table absente).
 * Par défaut `demandes-page-v1` : la page et la console de cet avenant ne voient jamais l'avenant d'appel.
 */
export async function lireAvenantPage(
  apporteurId: string,
  version: VersionAvenantPage = VERSION_AVENANT_PAGE,
): Promise<LigneAvenantPage | null> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: { apporteurId, version },
      orderBy: { proposeAt: "desc" },
    });
    return (l as LigneAvenantPage | null) ?? null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/**
 * La ligne ACTIVE (`propose` ou `accepte`) de l'apporteur, quelle que soit sa version, ou `null`. Sert à
 * expliquer le refus de l'index unique partiel (une seule ligne active par apporteur).
 */
export async function lireAvenantPageActif(apporteurId: string): Promise<LigneAvenantPage | null> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: { apporteurId, statut: { in: [...STATUTS_ACTIFS_PAGE] } },
      orderBy: { proposeAt: "desc" },
    });
    return (l as LigneAvenantPage | null) ?? null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/**
 * L'avenant `demandes-page-v1` ACCEPTÉ de l'apporteur à la date `a` (`accepteAt <= a`), ou `null`. Lu par la
 * fenêtre de dix jours (E9b) et par l'e-mail « votre page est en ligne ». Filtre la version : l'avenant
 * d'appel n'active JAMAIS l'ancienne règle. Table absente : `null`.
 */
export async function avenantPageAccepte(
  apporteurId: string,
  a: Date,
): Promise<{ id: string } | null> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: {
        apporteurId,
        version: VERSION_AVENANT_PAGE,
        statut: "accepte",
        accepteAt: { lte: a },
      },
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
  /** `demandes-page-v1` par défaut. */
  version?: VersionAvenantPage;
}): Promise<{ id: string }> {
  try {
    return await prisma.teamPageAvenant.create({
      data: {
        apporteurId: e.apporteurId,
        version: e.version ?? VERSION_AVENANT_PAGE,
        texte: e.texte,
        texteSha256: e.texteSha256,
        statut: "propose",
        ...(e.proposeAt ? { proposeAt: e.proposeAt } : {}),
      },
      select: { id: true },
    });
  } catch (err) {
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
  extra: {
    preuve?: unknown;
    pdfCle?: string | null;
    maintenant?: Date;
    /** Version de la ligne (`demandes-page-v1` par défaut) : contrôlée dans la même requête. */
    version?: VersionAvenantPage;
    /** Date de fin (`retire_at`) quand elle diffère de l'instant du geste (fin d'avenant d'appel). */
    retireAt?: Date;
  } = {},
): Promise<void> {
  const version = extra.version ?? VERSION_AVENANT_PAGE;
  if (!transitionAutoriseePage(de, vers, version)) {
    throw new AvenantPageErreur("transition_interdite", `Transition interdite : ${de} → ${vers}.`);
  }
  const maintenant = extra.maintenant ?? new Date();
  const horodatage =
    vers === "accepte"
      ? { accepteAt: maintenant }
      : vers === "decline"
        ? { declineAt: maintenant }
        : { retireAt: extra.retireAt ?? maintenant };
  const r = await prisma.teamPageAvenant.updateMany({
    where: { id, statut: de, version },
    data: {
      statut: vers,
      ...horodatage,
      ...(extra.preuve !== undefined ? { preuve: extra.preuve as object } : {}),
      ...(extra.pdfCle !== undefined ? { pdfCle: extra.pdfCle } : {}),
    },
  });
  if (r.count !== 1) {
    throw new AvenantPageErreur("ligne_changee", "L'avenant a changé entre-temps.");
  }
}
