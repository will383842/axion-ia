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
import { avecRelanceSerialisation, OPTIONS_SERIALIZABLE } from "../serialisation";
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

/** Le client des lectures et écritures : le global, ou la transaction (`tx`). */
export type ClientAvenantPage = Pick<typeof prisma, "teamPageAvenant">;

/**
 * La ligne ACTIVE de l'apporteur, quelle que soit sa version, ou `null`. Sert à expliquer le refus de l'index
 * unique partiel (une seule ligne active par apporteur) ET à refuser une seconde proposition pendant un préavis :
 * une ligne `propose` ou `accepte` est active ; une ligne `retire` dont `retire_at` est POSTÉRIEUR à `maintenant`
 * l'est aussi (l'avenant vaut encore, l'index ne la compte plus). Les appelants : `proposerAvenantAppel` et
 * `lireAvenantAppelConsole` (`proposition-appel.ts`), `proposerAvenantPage` (`proposition.ts`) ; aucun autre.
 * `maintenant` se lit DANS la transaction qui écrit ensuite.
 */
export async function lireAvenantPageActif(
  apporteurId: string,
  maintenant: Date = new Date(),
  db: ClientAvenantPage = prisma,
): Promise<LigneAvenantPage | null> {
  try {
    const l = await db.teamPageAvenant.findFirst({
      where: {
        apporteurId,
        OR: [
          { statut: { in: [...STATUTS_ACTIFS_PAGE] } },
          { statut: "retire", retireAt: { gt: maintenant } },
        ],
      },
      orderBy: { proposeAt: "desc" },
    });
    return (l as LigneAvenantPage | null) ?? null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/**
 * Exécute `faire` dans UNE transaction Serializable, rejouée sur conflit, dont la première requête verrouille la
 * fiche de l'apporteur. `maintenant` est lu dans la fonction rejouée (jamais avant la transaction).
 */
export async function sousVerrouApporteur<T>(
  apporteurId: string,
  faire: (
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    maintenant: Date,
  ) => Promise<T>,
  maintenantImpose?: Date,
): Promise<T> {
  return avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM apporteurs_reseau WHERE id = ${apporteurId}::uuid FOR UPDATE`;
      return faire(tx, maintenantImpose ?? new Date());
    }, OPTIONS_SERIALIZABLE),
  );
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
  /** Contenu JSON de la proposition (version et empreinte du contrat utilisées au remplissage). */
  preuve?: object;
  /** La transaction qui écrit (par défaut le client global). */
  db?: ClientAvenantPage;
}): Promise<{ id: string }> {
  try {
    return await (e.db ?? prisma).teamPageAvenant.create({
      data: {
        apporteurId: e.apporteurId,
        version: e.version ?? VERSION_AVENANT_PAGE,
        texte: e.texte,
        texteSha256: e.texteSha256,
        statut: "propose",
        ...(e.preuve ? { preuve: e.preuve } : {}),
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
    /** Client de la transaction, quand l'écriture en fait partie (jamais le client global dans ce cas). */
    db?: Pick<typeof prisma, "teamPageAvenant">;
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
  const r = await (extra.db ?? prisma).teamPageAvenant.updateMany({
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
