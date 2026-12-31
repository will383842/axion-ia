/**
 * Lecture des réglages `apporteurs_pages.*` et règle d'ouverture. Module PUR (ni prisma, ni `server-only`) : le
 * site ET le worker l'importent. En cas de doute : rien ne s'ouvre, rien ne se ferme.
 */
import { z } from "zod";

import {
  AGE_MAXIMAL_CONTROLE_MS,
  HEURE_DEBUT,
  HEURE_FIN,
  aParis,
  lireControle,
  type LigneReglage,
} from "@/lib/cas-concrets/ouverture-etat";

import {
  CONTRATS_COMPATIBLES,
  JAMAIS_OUVERTES,
  RETIREES,
  SEUILS,
  VAGUES_PAGES,
  type VaguePages,
} from "./config";

export type { LigneReglage };

export const PREFIXE_CLES_PAGES = "apporteurs_pages.";
export const CLE_OUVERTURE_AUTO = `${PREFIXE_CLES_PAGES}ouverture_auto`;
export const CLE_DEPART = `${PREFIXE_CLES_PAGES}depart`;
export const PREFIXE_CLE_PAGE = `${PREFIXE_CLES_PAGES}page.`;
export const CLE_CONTROLE = `${PREFIXE_CLES_PAGES}controle`;
export const CLE_GOOGLE = `${PREFIXE_CLES_PAGES}google`;
export const cleDePage = (slug: string): string => `${PREFIXE_CLE_PAGE}${slug}`;

/** Le nom de groupe des quatorze pages ouvertes par le code. */
export const VAGUE_PLANCHER = "plancher";

export type ModePages = "arret" | "marche";

const schemaMode = z.object({ mode: z.enum(["arret", "marche"]) });

/** Clé ABSENTE = « marche » ; valeur illisible = « arret ». */
export function lireModePages(valeur: unknown): ModePages {
  if (valeur === undefined) return "marche";
  const lu = schemaMode.safeParse(valeur);
  return lu.success ? lu.data.mode : "arret";
}

const schemaJour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schemaInstant = z.string().datetime({ offset: true });

const schemaPage = z.object({ date: schemaJour, ouverteLe: schemaInstant, vague: z.string() });
export type PageEnBase = z.infer<typeof schemaPage>;

export function lireDepart(valeur: unknown): string | null {
  const lu = z.object({ le: schemaInstant }).safeParse(valeur);
  return lu.success ? lu.data.le : null;
}

const schemaGoogle = z.object({
  jour: schemaJour,
  etat: z.enum(["ok", "indisponible"]),
  derniereReussite: schemaJour.nullable(),
  pages: z.record(
    z.string(),
    z.object({ verdict: z.string().nullable(), passage: z.string().nullable() }),
  ),
  /** Essais du jour et instant du dernier. */
  essais: z.number().int().optional(),
  essaiLe: schemaInstant.optional(),
});
export type MesureGoogle = z.infer<typeof schemaGoogle>;

export function lireGoogle(valeur: unknown): MesureGoogle | null {
  const lu = schemaGoogle.safeParse(valeur);
  return lu.success ? lu.data : null;
}

export type Journal = (message: string) => void;
const JOURNAL: Journal = (m) => console.error(`[pages-apporteurs] ${m}`);

const DANS_UNE_VAGUE: ReadonlySet<string> = new Set(VAGUES_PAGES.flatMap((v) => v.slugs));

export const ouvrableParLaBase = (slug: string): boolean =>
  DANS_UNE_VAGUE.has(slug) && !JAMAIS_OUVERTES.includes(slug) && !RETIREES.includes(slug);

/** Les pages ouvertes par la base. Une ligne hors des groupes, interdite, retirée ou illisible est ignorée. */
export function lirePagesOuvertes(
  lignes: ReadonlyArray<LigneReglage>,
  journal: Journal = JOURNAL,
): Map<string, PageEnBase> {
  const pages = new Map<string, PageEnBase>();
  for (const l of lignes) {
    if (!l.key.startsWith(PREFIXE_CLE_PAGE)) continue;
    const slug = l.key.slice(PREFIXE_CLE_PAGE.length);
    const lu = schemaPage.safeParse(l.value);
    if (!ouvrableParLaBase(slug)) journal(`ouverture ignorée, page non ouvrable : ${slug}`);
    else if (!lu.success) journal(`ouverture ignorée, ligne illisible : ${slug}`);
    else pages.set(slug, lu.data);
  }
  return pages;
}

export interface ProchaineVague {
  nom: string;
  slugs: string[];
  /** Pages non ouvertes, non ouvrables pour l'instant, rencontrées jusqu'à cette vague. */
  sautees: string[];
}

/** La première vague qui contient une page non ouverte et ouvrable. */
export function prochaineVague(
  vagues: ReadonlyArray<VaguePages>,
  ouvertes: ReadonlySet<string>,
  ouvrables: ReadonlySet<string>,
): ProchaineVague | null {
  const sautees: string[] = [];
  for (const v of vagues) {
    const fermees = v.slugs.filter((s) => !ouvertes.has(s) && !JAMAIS_OUVERTES.includes(s));
    const slugs = fermees.filter((s) => ouvrables.has(s) && !RETIREES.includes(s));
    sautees.push(...fermees.filter((s) => !slugs.includes(s)));
    if (slugs.length > 0) return { nom: v.nom, slugs, sautees };
  }
  return null;
}

export interface PageEnLigne {
  slug: string;
  vague: string;
  ouverteLe: string;
}

export type CodeAttente =
  | "arret"
  | "heure"
  | "contrat"
  | "complet"
  | "jour"
  | "controle"
  | "controle-vieux"
  | "version"
  | "sans-depart"
  | "trop-tot"
  | "insuffisant"
  | "indisponible";

export type Jugement =
  | { ok: true; mode: "mesure" | "date" }
  | { ok: false; motif: string; code: CodeAttente; jours?: number };

const enJours = (jour: string): number => Date.parse(`${jour}T12:00:00Z`) / 86_400_000;
const jourDe = (instant: string): string => aParis(new Date(instant)).jour;
const dernier = (instants: ReadonlyArray<string>): string | null =>
  [...instants].sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? null;

export function jugerGoogle(e: {
  maintenant: Date;
  depart: string;
  ouvertes: ReadonlyArray<PageEnLigne>;
  google: MesureGoogle | null;
}): Jugement {
  const { jour } = aParis(e.maintenant);
  const depuis = (j: string): number => enJours(jour) - enJours(j);
  const parBase = e.ouvertes.filter((p) => p.vague !== VAGUE_PLANCHER);
  const derniereOuverture = dernier(parBase.map((p) => p.ouverteLe));
  const jours = depuis(jourDe(derniereOuverture ?? e.depart));
  const minimum = derniereOuverture ? SEUILS.minJours : SEUILS.minJoursV2;
  if (jours < minimum)
    return {
      ok: false,
      code: "trop-tot",
      motif: `il faut au moins ${minimum} jours après ${derniereOuverture ? "la dernière ouverture" : "le départ"}`,
    };

  const g = e.google;
  const mesuree = g?.etat === "ok" && depuis(g.jour) < SEUILS.sansMesureJours;
  if (!mesuree) {
    const reussie = g?.derniereReussite ?? null;
    if (reussie && depuis(reussie) < SEUILS.sansMesureJours)
      return { ok: false, code: "indisponible", motif: "mesure Google momentanément indisponible" };
    if (jours >= SEUILS.repliJours) return { ok: true, mode: "date" };
    return {
      ok: false,
      code: "indisponible",
      motif: `Google non mesuré : ouverture par la date après ${SEUILS.repliJours} jours`,
    };
  }

  const indexee = (p: PageEnLigne) => g.pages[p.slug]?.verdict === "PASS";
  const exploree = (p: PageEnLigne) => {
    const passage = g.pages[p.slug]?.passage;
    return Boolean(passage) && Date.parse(passage!) >= Date.parse(p.ouverteLe);
  };
  const indexees = e.ouvertes.filter(indexee).length;
  let assez: boolean;
  if (!derniereOuverture) {
    assez =
      indexees >= SEUILS.indexeesV2 || e.ouvertes.filter(exploree).length >= SEUILS.exploreesV2;
  } else {
    const lot = parBase.filter((p) => p.ouverteLe === derniereOuverture);
    assez =
      lot.filter(exploree).length >= SEUILS.partExploree * lot.length &&
      indexees >= SEUILS.partIndexee * e.ouvertes.length;
  }
  return assez
    ? { ok: true, mode: "mesure" }
    : {
        ok: false,
        code: "insuffisant",
        jours,
        motif: "Google n'a pas encore assez pris en compte les pages ouvertes",
      };
}

export interface EntreeDecision {
  /** Valeurs brutes des réglages. */
  mode: unknown;
  controle: unknown;
  google: unknown;
  depart: unknown;
  lignes: ReadonlyArray<LigneReglage>;
  maintenant: Date;
  /** Version du site qui décide. */
  version: string | null;
  contrat: string;
  /** Pages qui passeraient les règles de publication si on les ouvrait aujourd'hui. */
  ouvrables: ReadonlySet<string>;
  plancher: ReadonlyArray<{ slug: string; ouverteLe: string }>;
}

export type Decision =
  | { ouvrir: ProchaineVague; google: "mesure" | "date" }
  | { attendre: string; code: CodeAttente; jours?: number };

const attendre = (code: CodeAttente, motif: string): Decision => ({ attendre: motif, code });

/** La règle d'ouverture : toutes les conditions sont requises. */
export function decider(e: EntreeDecision): Decision {
  if (lireModePages(e.mode) !== "marche")
    return attendre("arret", "ouvertures automatiques arrêtées");
  const { jour, heure } = aParis(e.maintenant);
  if (heure < HEURE_DEBUT || heure >= HEURE_FIN)
    return attendre("heure", "hors des heures d'ouverture (08:00 à 18:00, heure de Paris)");
  if (!CONTRATS_COMPATIBLES.includes(e.contrat))
    return attendre(
      "contrat",
      `le contrat actif (${e.contrat}) n'est pas celui pour lequel les pages ont été écrites`,
    );

  const enBase = lirePagesOuvertes(e.lignes, () => {});
  // Une ligne déjà écrite, même illisible, n'est jamais réécrite.
  const ecrites = new Set(
    e.lignes
      .filter((l) => l.key.startsWith(PREFIXE_CLE_PAGE))
      .map((l) => l.key.slice(PREFIXE_CLE_PAGE.length)),
  );
  const prochaine = prochaineVague(
    VAGUES_PAGES,
    new Set(enBase.keys()),
    new Set([...e.ouvrables].filter((s) => !ecrites.has(s))),
  );
  if (!prochaine) return attendre("complet", "plus aucune page à ouvrir pour le moment");

  const pages = [...enBase.values()];
  if (pages.some((p) => p.date === jour || jourDe(p.ouverteLe) === jour))
    return attendre("jour", "un groupe a déjà été ouvert aujourd'hui");

  const controle = lireControle(e.controle);
  if (!controle) return attendre("controle-vieux", "aucun contrôle des pages en ligne lisible");
  if (!controle.vert || controle.defauts.length > 0 || controle.pages === 0)
    return attendre("controle", "le dernier contrôle des pages en ligne n'est pas vert");
  const age = e.maintenant.getTime() - Date.parse(controle.fin);
  if (age < 0 || age > AGE_MAXIMAL_CONTROLE_MS)
    return attendre("controle-vieux", "le dernier contrôle des pages date de plus de 3 heures");
  const ouverteLe = dernier(pages.map((p) => p.ouverteLe));
  if (ouverteLe && Date.parse(controle.debut) <= Date.parse(ouverteLe))
    return attendre("controle-vieux", "le dernier contrôle a commencé avant la dernière ouverture");
  if (!e.version || controle.sha !== e.version)
    return attendre("version", "le dernier contrôle ne porte pas sur la version du site en ligne");

  const depart = lireDepart(e.depart);
  if (!depart) return attendre("sans-depart", "le départ n'est pas encore noté");
  const jugement = jugerGoogle({
    maintenant: e.maintenant,
    depart,
    ouvertes: [
      ...e.plancher.map((p) => ({ ...p, vague: VAGUE_PLANCHER })),
      ...[...enBase].map(([slug, p]) => ({ slug, vague: p.vague, ouverteLe: p.ouverteLe })),
    ],
    google: lireGoogle(e.google),
  });
  if (!jugement.ok)
    return {
      attendre: jugement.motif,
      code: jugement.code,
      ...(jugement.jours === undefined ? {} : { jours: jugement.jours }),
    };
  return { ouvrir: prochaine, google: jugement.mode };
}
