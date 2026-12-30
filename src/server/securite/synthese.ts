/**
 * Ce que montre la page « Sécurité » : les 30 derniers jours, lus dans le journal. Une lecture
 * impossible rend `null` (« illisible » à l'écran), jamais zéro.
 */
import { ACTION_HONEYPOT } from "@/lib/security/honeypot-observable";
import { prisma } from "@/lib/prisma";
import { signaturesTropVieilles, versionAntivirus } from "@/server/careers/clamav";

import {
  lireBilanAnalyse,
  lireDernierPassage,
  type BilanAnalyse,
  type DernierPassage,
} from "./analyse-anciens";
import { ACTION_ANALYSE_DEBUT, ACTION_ANALYSE_INFECTE } from "./marques-analyse";

export const JOURS_SYNTHESE = 30;
const LIGNES_MAX = 50_000;

export interface Compte {
  readonly nombre: number;
  /** Vrai : le journal a plafonné, le nombre réel est plus élevé. */
  readonly auMoins: boolean;
}

export type Signatures =
  | { readonly etat: "sans-reponse" }
  | { readonly etat: "inconnu" }
  | { readonly etat: "recentes" | "anciennes"; readonly le: Date };

export type Analyse =
  | { readonly etat: "jamais" }
  | ({
      readonly etat: "commencee";
      readonly infectesListe: ReadonlyArray<Retrouve>;
      /** `null` : aucun passage terminé, les comptes ne prouvent rien. */
      readonly dernierPassage: DernierPassage | null;
    } & BilanAnalyse);

/** Un fichier infecté à retrouver : sa nature et son dossier, jamais son nom. */
export interface Retrouve {
  readonly nature: string;
  readonly dossier: { readonly type: string; readonly id: string } | null;
}

export interface SyntheseSecurite {
  readonly connexionsRefusees: Compte | null;
  readonly appareilsNouveaux: Compte | null;
  readonly fichiersInfectes: Compte | null;
  readonly champPiege: Compte | null;
  readonly analyse: Analyse | null;
  readonly signatures: Signatures;
  /** Aucun contrôle du serveur ne remonte encore dans la console. */
  readonly controleServeur: null;
}

async function compter(
  action: string,
  depuis: Date,
  retenir: (changes: Record<string, unknown>) => boolean = () => true,
): Promise<Compte | null> {
  try {
    const lignes = await prisma.activityLog.findMany({
      where: { action, createdAt: { gte: depuis } },
      select: { changes: true },
      take: LIGNES_MAX,
    });
    const changes = lignes.map((l) => (l.changes ?? {}) as Record<string, unknown>);
    const cumul = changes.some((c) => c["code"] === "cumul");
    return {
      nombre: changes.filter((c) => c["code"] !== "cumul" && retenir(c)).length,
      auMoins: cumul || lignes.length === LIGNES_MAX,
    };
  } catch {
    return null;
  }
}

async function lireAnalyse(): Promise<Analyse | null> {
  try {
    const debut = await prisma.activityLog.findFirst({
      where: { action: ACTION_ANALYSE_DEBUT },
      select: { id: true },
    });
    if (!debut) return { etat: "jamais" };
    const infectes = await prisma.activityLog.findMany({
      where: { action: ACTION_ANALYSE_INFECTE },
      select: { changes: true },
      take: 50,
    });
    return {
      etat: "commencee",
      ...(await lireBilanAnalyse()),
      dernierPassage: await lireDernierPassage(),
      infectesListe: infectes.map((l) => {
        const c = (l.changes ?? {}) as { nature?: string; dossier?: Retrouve["dossier"] };
        return { nature: c.nature ?? "fichier", dossier: c.dossier ?? null };
      }),
    };
  } catch {
    return null;
  }
}

async function lireSignatures(maintenant: Date): Promise<Signatures> {
  const v = await versionAntivirus();
  if (!v) return { etat: "sans-reponse" };
  if (!v.signaturesLe) return { etat: "inconnu" };
  return {
    etat: signaturesTropVieilles(v.signaturesLe, maintenant) ? "anciennes" : "recentes",
    le: v.signaturesLe,
  };
}

export async function lireSyntheseSecurite(
  maintenant: Date = new Date(),
): Promise<SyntheseSecurite> {
  const depuis = new Date(maintenant.getTime() - JOURS_SYNTHESE * 86_400_000);
  const [connexionsRefusees, appareilsNouveaux, fichiersInfectes, champPiege, analyse, signatures] =
    await Promise.all([
      compter("auth.login.failed", depuis),
      compter("auth.login.success", depuis, (c) => c["appareilConnu"] === false),
      compter("securite.fichier.refuse", depuis),
      compter(ACTION_HONEYPOT, depuis),
      lireAnalyse(),
      lireSignatures(maintenant),
    ]);
  return {
    connexionsRefusees,
    appareilsNouveaux,
    fichiersInfectes,
    champPiege,
    analyse,
    signatures,
    controleServeur: null,
  };
}
