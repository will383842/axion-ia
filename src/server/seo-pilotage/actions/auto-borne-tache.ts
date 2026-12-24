/**
 * Tâche `auto-borne` (lot 5 SEO-GSC, P16 branché). Exécutée par la tâche `propositions`, juste
 * APRÈS elle. ÉTEINTE par défaut : sans `CONTENT_PILOTAGE_SEO=true` ET mode `auto_borne`, rien
 * n'est lu ni écrit.
 *
 * Branche `traiterPropositionsAutoBornees` sur le MÊME chemin d'écriture que la validation
 * humaine : `appliquerProposition`, dans une transaction (mode relu, liste blanche relue, hash,
 * slug avant/après, verrou 28 jours, quota quotidien recompté sous verrou consultatif, journal P13
 * avec la marque `auto_borne`). Seul `metaDescription` est concerné, sous `pilotage_modifs_max_jour`.
 * Un champ hors liste, une preuve insuffisante ou un quota atteint LAISSENT la proposition dans
 * la file de validation humaine.
 *
 * Le worker n'a pas le cache de Next : la page publique (ISR 1 h) reprend le texte à sa prochaine
 * régénération ; la revalidation immédiate n'est faite que par les actions de l'écran admin.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { detecterInterdits } from "../adaptateur/axion-lib-contenu-interdits-publication";
import { CLE_CONFIG_PILOTAGE } from "../interrupteur";
import { lireDisjoncteur } from "../equipe/disjoncteur";
import {
  appliquerProposition,
  CLE_QUOTA_MODIFS,
  DECIDE_PAR_AUTO,
  SlugModifieError,
  type EntreeApplication,
  type ResultatApplication,
  type TxApplication,
} from "./appliquer";
import {
  traiterPropositionsAutoBornees,
  type ApplicationAutoBornee,
  type BilanAutoBorne,
} from "./auto-borne";

/** Propositions examinées par passage (le quota quotidien borne de toute façon les écritures). */
export const PROPOSITIONS_PAR_PASSAGE = 20;

type BaseAuto = Pick<
  PrismaClient,
  "contentGenConfig" | "seoModification" | "$transaction" | "$queryRaw"
>;

export type ApplicationDansTx = (
  tx: TxApplication,
  e: EntreeApplication,
) => Promise<ResultatApplication>;

export interface DepsAutoBornee {
  readonly prisma: BaseAuto;
  readonly maintenant: Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Disjoncteur de l'équipe (P-autonomie-10), relu avant chaque écriture. */
  readonly disjoncte?: () => Promise<boolean>;
  /** Chemin d'application (défaut : `appliquerProposition`). */
  readonly appliquer?: ApplicationDansTx;
}

const conforme = async (texte: string): Promise<boolean> => {
  try {
    return (
      detecterInterdits(texte, { actualite: false, financementPublicAutorise: false }).length === 0
    );
  } catch {
    return false; // échec fermé
  }
};

export async function tacheAutoBornee(d: DepsAutoBornee): Promise<BilanAutoBorne> {
  const { prisma } = d;
  const lireCle = async (key: string): Promise<unknown> =>
    (await prisma.contentGenConfig.findUnique({ where: { key } }))?.value;
  const disjoncte =
    d.disjoncte ??
    (async () => (await lireDisjoncteur({ prisma, maintenant: d.maintenant })).declenche);
  /** Arrêt d'urgence ou disjoncteur, relus à chaque écriture. Lecture impossible = arrêt. */
  const killSwitchActif = async (): Promise<boolean> => {
    try {
      return (
        ((await lireCle("kill_switch")) as { active?: unknown } | null)?.active === true ||
        (await disjoncte())
      );
    } catch {
      return true;
    }
  };
  const appliquerTx = d.appliquer ?? appliquerProposition;

  return traiterPropositionsAutoBornees({
    prisma: prisma as never,
    listerProposees: async () =>
      (
        await prisma.seoModification.findMany({
          where: { etat: "proposee", cibleType: "article", champ: "metaDescription" },
          orderBy: { proposeeLe: "asc" },
          take: PROPOSITIONS_PAR_PASSAGE,
          select: { id: true, champ: true, cibleType: true },
        })
      ).map((p) => ({ id: p.id, champ: p.champ, cibleType: p.cibleType })),
    lireConfigPilotage: () => lireCle(CLE_CONFIG_PILOTAGE),
    lireQuota: () => lireCle(CLE_QUOTA_MODIFS),
    killSwitchActif,
    appliquer: async (e: ApplicationAutoBornee): Promise<ResultatApplication> => {
      try {
        return await prisma.$transaction((tx) =>
          appliquerTx(tx as unknown as TxApplication, {
            modificationId: e.modificationId,
            decidePar: DECIDE_PAR_AUTO,
            maintenant: e.maintenant,
            killSwitchActif,
            champsAuto: e.champsAuto,
            quotaModifs: e.quotaModifs,
            conforme,
            ...(d.env ? { env: d.env } : {}),
          }),
        );
      } catch (err) {
        if (err instanceof SlugModifieError) return { ok: false, motif: "slug_modifie" };
        throw err;
      }
    },
    maintenant: d.maintenant,
    ...(d.env ? { env: d.env } : {}),
  });
}
