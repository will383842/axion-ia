/**
 * Console — lecture des retours. Tri par date seulement : aucun classement de personnes, aucun
 * compte par apporteur. Les noms et les textes sont déchiffrés ici, pour les rôles que la page admet.
 */
import {
  PRIORITES_RETOUR,
  STATUTS_FINIS,
  STATUTS_RETOUR,
  TYPES_RETOUR,
  type PrioriteRetour,
  type StatutRetour,
  type TypeRetour,
} from "@/features/apporteurs-reseau/retours/modele";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { ROLES_DOSSIER_CANDIDAT } from "@/server/auth/habilitations";

export const PAR_PAGE = 30;

export interface Filtres {
  type: TypeRetour | null;
  /** « ouverts » (défaut) : tout sauf réglé et clos. */
  statut: StatutRetour | "ouverts" | "tous";
  priorite: PrioriteRetour | null;
  page: number;
}

const un = <T extends string>(liste: ReadonlyArray<T>, v: unknown): T | null =>
  liste.includes(v as T) ? (v as T) : null;

export function lireFiltres(sp: Record<string, string | string[] | undefined>): Filtres {
  const page = Number(sp["page"]);
  return {
    type: un(TYPES_RETOUR, sp["type"]),
    statut: un([...STATUTS_RETOUR, "tous"] as const, sp["statut"]) ?? "ouverts",
    priorite: un(PRIORITES_RETOUR, sp["priorite"]),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function adresseFiltree(base: string, f: Filtres, change: Partial<Filtres> = {}): string {
  const v = { ...f, page: 1, ...change };
  const q = new URLSearchParams();
  if (v.type) q.set("type", v.type);
  if (v.statut !== "ouverts") q.set("statut", v.statut);
  if (v.priorite) q.set("priorite", v.priorite);
  if (v.page > 1) q.set("page", String(v.page));
  return q.size > 0 ? `${base}?${q.toString()}` : base;
}

export interface Geste {
  le: Date;
  par: string | null;
  action: string;
  statut: string | null;
  priorite: string | null;
}

export interface RetourLu {
  id: string;
  apporteurId: string;
  apporteur: string;
  type: TypeRetour;
  origine: string;
  sujet: string;
  /** `null` : effacé. */
  texte: string | null;
  /** Jour de l'effacement ; `null` : le texte est là. */
  effaceLe: Date | null;
  statut: StatutRetour;
  priorite: PrioriteRetour;
  assigneA: string | null;
  creeLe: Date;
  gestes: Geste[];
}

export interface Personne {
  id: string;
  nom: string;
}

const nomComplet = (p: { prenom: string; nom: string }): string =>
  `${decryptPii(p.prenom) ?? ""} ${decryptPii(p.nom) ?? ""}`.trim() || "(sans nom)";

/** Les comptes à qui un retour peut être confié : ceux qui ouvrent la rubrique. */
export async function lireEquipe(): Promise<Personne[]> {
  const comptes = await prisma.adminUser.findMany({
    where: { status: "active", role: { in: [...ROLES_DOSSIER_CANDIDAT] } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return comptes.map((c) => ({ id: c.id, nom: c.name }));
}

export async function lireApporteurs(): Promise<Personne[]> {
  const fiches = await prisma.apporteurReseau.findMany({
    where: { NOT: { emailHash: { startsWith: "erased:" } } },
    select: { id: true, prenom: true, nom: true },
  });
  const ordre = new Intl.Collator("fr");
  return fiches
    .map((f) => ({ id: f.id, nom: nomComplet(f) }))
    .sort((a, b) => ordre.compare(a.nom, b.nom));
}

export async function lireRetours(f: Filtres): Promise<{ retours: RetourLu[]; total: number }> {
  const where = {
    ...(f.type ? { type: f.type } : {}),
    ...(f.priorite ? { priorite: f.priorite } : {}),
    ...(f.statut === "tous"
      ? {}
      : f.statut === "ouverts"
        ? { statut: { notIn: [...STATUTS_FINIS] } }
        : { statut: f.statut }),
  };
  const [lignes, total] = await Promise.all([
    prisma.apporteurRetour.findMany({
      where,
      orderBy: [{ creeAt: "desc" }, { id: "asc" }],
      skip: (f.page - 1) * PAR_PAGE,
      take: PAR_PAGE,
    }),
    prisma.apporteurRetour.count({ where }),
  ]);
  if (lignes.length === 0) return { retours: [], total };
  const [fiches, gestes] = await Promise.all([
    prisma.apporteurReseau.findMany({
      where: { id: { in: [...new Set(lignes.map((l) => l.apporteurId))] } },
      select: { id: true, prenom: true, nom: true },
    }),
    prisma.activityLog.findMany({
      where: { targetType: "ApporteurRetour", targetId: { in: lignes.map((l) => l.id) } },
      orderBy: { createdAt: "asc" },
      select: {
        targetId: true,
        action: true,
        changes: true,
        createdAt: true,
        adminUser: { select: { name: true } },
      },
    }),
  ]);
  const noms = new Map(fiches.map((x) => [x.id, nomComplet(x)]));
  return {
    total,
    retours: lignes.map((l) => ({
      id: l.id,
      apporteurId: l.apporteurId,
      apporteur: noms.get(l.apporteurId) ?? "(fiche introuvable)",
      type: l.type as TypeRetour,
      origine: l.origine,
      sujet: l.sujet,
      texte: l.texteChiffre ? decryptPii(l.texteChiffre) : null,
      effaceLe: l.texteChiffre ? null : l.majAt,
      statut: l.statut as StatutRetour,
      priorite: l.priorite as PrioriteRetour,
      assigneA: l.assigneA,
      creeLe: l.creeAt,
      gestes: gestes
        .filter((g) => g.targetId === l.id)
        .map((g) => {
          const c = (g.changes ?? {}) as { statut?: string; priorite?: string };
          return {
            le: g.createdAt,
            par: g.adminUser?.name ?? null,
            action: g.action,
            statut: c.statut ?? null,
            priorite: c.priorite ?? null,
          };
        }),
    })),
  };
}
