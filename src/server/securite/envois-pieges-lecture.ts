/** Lecture console des envois gardés par le champ piège, et de tous ses déclenchements. */
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { ACTION_HONEYPOT } from "@/lib/security/honeypot-observable";
import { ACTION_ENVOI_GARDE, type ContenuGarde } from "./envois-pieges";

export const ENVOIS_AFFICHES = 100;

export interface EnvoiGarde {
  readonly id: string;
  readonly le: Date;
  readonly formulaire: string;
  readonly forme: string;
  readonly robot: boolean;
  /** `null` : illisible, ou la personne a demandé l'effacement (`efface`). */
  readonly contenu: ContenuGarde | null;
  readonly efface: boolean;
}

export interface Declenchement {
  readonly formulaire: string;
  readonly forme: string;
  readonly nombre: number;
}

export interface EnvoisPieges {
  readonly envois: readonly EnvoiGarde[];
  readonly declenchements: readonly Declenchement[];
  readonly total: number;
  readonly depuis: Date | null;
}

interface Changes {
  formulaire?: string;
  forme?: string;
  robot?: boolean;
  empreinte?: string | null;
  contenu?: string;
}

function contenuDe(chiffre: string | undefined): ContenuGarde | null {
  if (!chiffre) return null;
  try {
    return JSON.parse(decryptPii(chiffre) as string) as ContenuGarde;
  } catch {
    return null;
  }
}

export async function lireEnvoisPieges(): Promise<EnvoisPieges> {
  const [lignes, groupes, premier] = await Promise.all([
    prisma.activityLog.findMany({
      where: { action: ACTION_ENVOI_GARDE },
      orderBy: { createdAt: "desc" },
      take: ENVOIS_AFFICHES,
      select: { id: true, createdAt: true, changes: true },
    }),
    prisma.$queryRaw<{ formulaire: string | null; forme: string | null; nombre: number }[]>`
      SELECT changes->>'formulaire' AS formulaire, changes->>'forme' AS forme, count(*)::int AS nombre
      FROM activity_logs
      WHERE action = ${ACTION_HONEYPOT}
      GROUP BY 1, 2
      ORDER BY 3 DESC, 1, 2`,
    prisma.activityLog.findFirst({
      where: { action: ACTION_HONEYPOT },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
  ]);

  // Une demande d'effacement ne supprime rien (décision du 11/11/2026) : le contenu n'est plus montré.
  const empreintes = lignes
    .map((l) => (l.changes as Changes | null)?.empreinte)
    .filter((e): e is string => Boolean(e));
  const effaces = new Set(
    empreintes.length === 0
      ? []
      : (
          await prisma.emailOpposition.findMany({
            where: { emailHash: { in: empreintes }, effacementDemandeLe: { not: null } },
            select: { emailHash: true },
          })
        ).map((o) => o.emailHash),
  );

  const declenchements = groupes.map((g) => ({
    formulaire: g.formulaire ?? "inconnu",
    forme: g.forme ?? "inconnue",
    nombre: g.nombre,
  }));

  return {
    envois: lignes.map((l) => {
      const c = (l.changes ?? {}) as Changes;
      const efface = Boolean(c.empreinte && effaces.has(c.empreinte));
      return {
        id: l.id,
        le: l.createdAt,
        formulaire: c.formulaire ?? "inconnu",
        forme: c.forme ?? "inconnue",
        robot: c.robot === true,
        contenu: efface ? null : contenuDe(c.contenu),
        efface,
      };
    }),
    declenchements,
    total: declenchements.reduce((s, d) => s + d.nombre, 0),
    depuis: premier?.createdAt ?? null,
  };
}

/** Un fichier gardé ; `null` s'il n'existe pas ou si la personne a demandé l'effacement. */
export async function lireFichierGarde(
  id: string,
  rang: number,
): Promise<{ nom: string; chemin: string } | null> {
  const ligne = await prisma.activityLog.findFirst({
    where: { id, action: ACTION_ENVOI_GARDE },
    select: { changes: true },
  });
  const c = (ligne?.changes ?? null) as Changes | null;
  if (!c) return null;
  if (c.empreinte) {
    const o = await prisma.emailOpposition.findUnique({
      where: { emailHash: c.empreinte },
      select: { effacementDemandeLe: true },
    });
    if (o?.effacementDemandeLe) return null;
  }
  const f = contenuDe(c.contenu)?.fichiers[rang];
  return f?.chemin ? { nom: f.nom, chemin: f.chemin } : null;
}
