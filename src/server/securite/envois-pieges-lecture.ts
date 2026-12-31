/** Lecture console des envois gardés par le champ piège, et de tous ses déclenchements. */
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { ACTION_HONEYPOT } from "@/lib/security/honeypot-observable";
import { ACTION_DEMANDE_EFFACEMENT } from "@/server/rgpd/constantes";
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
  /** Retiré par la personne avec son code : la ligne reste, vide. */
  readonly retire: boolean;
}

export interface Declenchement {
  readonly formulaire: string;
  readonly forme: string;
  readonly nombre: number;
}

export interface EnvoisPieges {
  readonly envois: readonly EnvoiGarde[];
  readonly page: number;
  readonly pages: number;
  readonly declenchements: readonly Declenchement[];
  readonly total: number;
  readonly depuis: Date | null;
}

interface Ligne {
  id: string;
  createdAt: Date;
  changes: unknown;
}

interface Changes {
  formulaire?: string;
  forme?: string;
  robot?: boolean;
  empreinte?: string | null;
  contenu?: string;
  retireLe?: string;
}

function contenuDe(chiffre: string | undefined): ContenuGarde | null {
  if (!chiffre) return null;
  try {
    return JSON.parse(decryptPii(chiffre) as string) as ContenuGarde;
  } catch {
    return null;
  }
}

/** Un effacement ne masque que ce qui a été envoyé AVANT lui : la personne peut réécrire. */
const masque = (effacementLe: Date | null | undefined, envoyeLe: Date): boolean =>
  Boolean(effacementLe && effacementLe >= envoyeLe);

/**
 * Dernière demande d'effacement de chaque adresse. La marque d'opposition garde la date de la
 * PREMIÈRE demande ; les suivantes se lisent dans leur trace au journal.
 */
async function effacements(empreintes: string[]): Promise<Map<string, Date>> {
  const dernier = new Map<string, Date>();
  if (empreintes.length === 0) return dernier;
  const [marques, traces] = await Promise.all([
    prisma.emailOpposition.findMany({
      where: { emailHash: { in: empreintes }, effacementDemandeLe: { not: null } },
      select: { emailHash: true, effacementDemandeLe: true },
    }),
    // `non_posee` : demande d'un tiers, adresse non prouvée ; elle ne masque rien.
    prisma.$queryRaw<{ emailHash: string; le: Date }[]>`
      SELECT changes->>'emailHash' AS "emailHash", max(created_at) AS le
      FROM activity_logs
      WHERE action = ${ACTION_DEMANDE_EFFACEMENT}
        AND changes->>'emailHash' = ANY(${empreintes})
        AND COALESCE(changes->>'marque', '') <> 'non_posee'
      GROUP BY 1`,
  ]);
  for (const { emailHash, le } of [
    ...marques.map((m) => ({ emailHash: m.emailHash, le: m.effacementDemandeLe! })),
    ...traces,
  ]) {
    const connu = dernier.get(emailHash);
    if (!connu || connu < le) dernier.set(emailHash, le);
  }
  return dernier;
}

export async function lireEnvoisPieges(pageDemandee = 1): Promise<EnvoisPieges> {
  const nombreGardes = await prisma.activityLog.count({ where: { action: ACTION_ENVOI_GARDE } });
  const pages = Math.max(1, Math.ceil(nombreGardes / ENVOIS_AFFICHES));
  const page = Math.min(pages, Math.max(1, Math.trunc(pageDemandee) || 1));
  const [lignes, groupes, premier] = await Promise.all([
    // Les personnes d'abord : une rafale de robots ne doit pas les sortir de la première page.
    // « En série » : à partir du 2e envoi d'une connexion qui en a fait trois ou plus le même jour.
    prisma.$queryRaw<Ligne[]>`
      SELECT id, created_at AS "createdAt", changes
      FROM (
        SELECT id, created_at, changes,
          COALESCE(ip_address, 'unknown') <> 'unknown'
            AND row_number() OVER (PARTITION BY ip_address, created_at::date ORDER BY created_at, id) > 1
            AND count(*) OVER (PARTITION BY ip_address, created_at::date) >= 3 AS en_serie
        FROM activity_logs
        WHERE action = ${ACTION_ENVOI_GARDE}
      ) AS gardes
      ORDER BY COALESCE(changes->>'robot', 'false') ASC, en_serie ASC, created_at DESC, id
      LIMIT ${ENVOIS_AFFICHES} OFFSET ${(page - 1) * ENVOIS_AFFICHES}`,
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
  const effaces = await effacements(empreintes);

  const declenchements = groupes.map((g) => ({
    formulaire: g.formulaire ?? "inconnu",
    forme: g.forme ?? "inconnue",
    nombre: g.nombre,
  }));

  return {
    envois: lignes.map((l) => {
      const c = (l.changes ?? {}) as Changes;
      const efface = Boolean(c.empreinte) && masque(effaces.get(c.empreinte!), l.createdAt);
      return {
        id: l.id,
        le: l.createdAt,
        formulaire: c.formulaire ?? "inconnu",
        forme: c.forme ?? "inconnue",
        robot: c.robot === true,
        contenu: efface ? null : contenuDe(c.contenu),
        efface,
        retire: Boolean(c.retireLe),
      };
    }),
    page,
    pages,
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
    select: { createdAt: true, changes: true },
  });
  const c = (ligne?.changes ?? null) as Changes | null;
  if (!ligne || !c) return null;
  if (c.empreinte) {
    const effaces = await effacements([c.empreinte]);
    if (masque(effaces.get(c.empreinte), ligne.createdAt)) return null;
  }
  const f = contenuDe(c.contenu)?.fichiers[rang];
  return f?.chemin ? { nom: f.nom, chemin: f.chemin } : null;
}

export interface EnvoiExporte {
  readonly envoyeLe: Date;
  readonly formulaire: string;
  readonly champs: Readonly<Record<string, string>>;
  readonly fichiers: readonly { readonly nom: string; readonly taille: number }[];
}

/** Art. 15 : les envois gardés portant l'adresse de la personne. Sans chemin de stockage. */
export async function exporterEnvoisRetenusPour(empreinte: string): Promise<EnvoiExporte[]> {
  const lignes = await prisma.activityLog.findMany({
    where: { action: ACTION_ENVOI_GARDE, changes: { path: ["empreinte"], equals: empreinte } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, changes: true },
  });
  return lignes.map((l) => {
    const c = (l.changes ?? {}) as Changes;
    const contenu = contenuDe(c.contenu);
    return {
      envoyeLe: l.createdAt,
      formulaire: c.formulaire ?? "inconnu",
      champs: contenu?.champs ?? {},
      fichiers: (contenu?.fichiers ?? []).map((f) => ({ nom: f.nom, taille: f.taille })),
    };
  });
}
