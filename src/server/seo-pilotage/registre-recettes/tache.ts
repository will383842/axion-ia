/**
 * Registre des recettes éprouvées : une ligne `SeoModification` par (page, cause), d'origine
 * `recette:<cause>`, une seule fois. Appelée par la tâche existante `meta-statiques` (worker).
 *
 * ÉTEINTE par défaut : `SEO_REGISTRE_RECETTES_ENABLED` (worker), valeur exacte `true`. Éteinte : rien
 * n'est lu ni écrit. Les lignes déjà écrites restent mesurées.
 *
 * Type `page_corrigee` : absent de `TYPES_ANNULABLES`, donc JAMAIS d'annulation automatique. Une
 * perte confirmée est marquée « à revenir » et signalée ; elle compte pour le disjoncteur comme toute
 * autre (il arrête, il n'annule rien), une fois par correction (PR + cause), pas une fois par page.
 *
 * Jamais deux mesures mêlées : une page déjà en mesure, proposée, ou modifiée à moins de 28 jours
 * n'a pas de ligne ; deux causes à moins de 28 jours sur la même page non plus. Une page qui part en
 * 301, ou qu'une 301 a touchée à moins de 28 jours (même annulée depuis), non plus.
 * Des nombres seulement dans les journaux.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { JOURS_VERROU, MS_JOUR } from "../actions/journal";
import { CIBLES_HORS_PAGE, exigerColonnesRegistre } from "../actions/registre";
import { TYPE_PAGE_CORRIGEE, TYPE_REDIRECTION_301 } from "../actions/types-mesures";
import { indicateurDe, PREFIXE_ORIGINE_RECETTE, sourceDe301 } from "../actions/verdict-recette";
import { normaliserChemin } from "../donnees/chemins";
import { typePageDepuisChemin } from "../donnees/types-page";
import { cibleIdRecette, lireRegistreRecettes, REGISTRE_RECETTES } from "./registre";
import type { PageCorrigee } from "./registre";

export const CHAMP_CORRECTION = "correction";
/** `mesure-effets` ne mesure rien au-delà (cf. `HISTORIQUE_JOURS` de `mesure-tache.ts`). */
const HISTORIQUE_MESURE_JOURS = 90;

export type BaseRegistreRecettes = Pick<PrismaClient, "seoModification">;

export interface DepsRegistreRecettes {
  readonly prisma: BaseRegistreRecettes;
  /** Registre brut (par défaut : le registre versionné). */
  readonly registre?: unknown;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export type IssueRegistreRecettes =
  | { readonly issue: "saute"; readonly motif: "interrupteur_eteint" }
  | {
      readonly issue: "fait";
      readonly creees: number;
      readonly dejaLa: number;
      readonly ignorees: number;
      /** Page déjà en mesure, proposée, modifiée à moins de 28 jours, ou prise dans une 301. */
      readonly enMesure: number;
      /** Deux causes à moins de 28 jours sur la même page. */
      readonly confondues: number;
      /** Mise en ligne pas encore passée. */
      readonly enAttente: number;
      readonly tropAnciennes: number;
    };

export const registreRecettesActif = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env["SEO_REGISTRE_RECETTES_ENABLED"] === "true";

interface Existante {
  readonly cibleType: string;
  readonly cibleId: string;
  readonly url: string | null;
  readonly etat: string;
  readonly appliqueeLe: Date | null;
  readonly mesureApres: unknown;
}

const jourDe = (j: string): Date => new Date(`${j}T00:00:00.000Z`);
const proches = (a: Date, b: Date): boolean =>
  Math.abs(a.getTime() - b.getTime()) < JOURS_VERROU * MS_JOUR;

function occupee(l: Existante, jour: Date, maintenant: Date): boolean {
  if (l.etat === "proposee") return true;
  if (l.etat === "annulee" || !l.appliqueeLe) return false;
  if (proches(l.appliqueeLe, jour)) return true;
  const recente =
    maintenant.getTime() - l.appliqueeLe.getTime() <= HISTORIQUE_MESURE_JOURS * MS_JOUR;
  return recente && (l.mesureApres as { final?: unknown } | null)?.final !== true;
}

interface Redirection {
  readonly source: string | null;
  readonly arrivee: string | null;
  readonly active: boolean;
  readonly le: Date | null;
}

/** Page partie en 301, ou touchée par une 301 proche : ses clics ne diraient rien de la correction. */
const priseDansUne301 = (r: Redirection, chemin: string, jour: Date): boolean =>
  (r.active && r.source === chemin) ||
  ((r.source === chemin || r.arrivee === chemin) && r.le !== null && proches(r.le, jour));

const estDoublon = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";

function ligne(p: PageCorrigee) {
  const jour = jourDe(p.misEnLigneLe);
  return {
    cibleType: TYPE_PAGE_CORRIGEE,
    cibleId: cibleIdRecette(p),
    url: p.chemin,
    champ: CHAMP_CORRECTION,
    etat: "appliquee",
    origine: `${PREFIXE_ORIGINE_RECETTE}${p.cause}`,
    raison: `PR #${p.pr}`,
    prNumero: p.pr,
    recette: p.cause,
    indicateur: indicateurDe(p.cause),
    pool: typePageDepuisChemin(p.chemin),
    proposeeLe: jour,
    appliqueeLe: jour,
  };
}

export async function tacheRegistreRecettes(
  deps: DepsRegistreRecettes,
): Promise<IssueRegistreRecettes> {
  if (!registreRecettesActif(deps.env)) return { issue: "saute", motif: "interrupteur_eteint" };
  const { entrees, ignorees } = lireRegistreRecettes(deps.registre ?? REGISTRE_RECETTES);
  const n = { creees: 0, dejaLa: 0, enMesure: 0, confondues: 0, enAttente: 0, tropAnciennes: 0 };
  if (ignorees > 0) {
    console.warn(`[seo-pilotage] registre-recettes : ${ignorees} entrée(s) invalide(s) ignorée(s)`);
  }
  if (entrees.length > 0) {
    const maintenant = (deps.maintenant ?? (() => new Date()))();
    await exigerColonnesRegistre(deps.prisma);
    const existantes: Existante[] = await deps.prisma.seoModification.findMany({
      where: {
        cibleType: { notIn: [...CIBLES_HORS_PAGE] },
        OR: [
          { cibleType: TYPE_PAGE_CORRIGEE },
          { etat: "proposee" },
          {
            appliqueeLe: {
              gte: new Date(
                maintenant.getTime() - (HISTORIQUE_MESURE_JOURS + JOURS_VERROU) * MS_JOUR,
              ),
            },
          },
        ],
      },
      select: {
        cibleType: true,
        cibleId: true,
        url: true,
        etat: true,
        appliqueeLe: true,
        mesureApres: true,
      },
    });
    // Lues à part : `avant` porte le texte entier pour un article, une adresse pour une 301.
    const redirections: Redirection[] = (
      await deps.prisma.seoModification.findMany({
        where: { cibleType: TYPE_REDIRECTION_301 },
        select: { url: true, etat: true, appliqueeLe: true, avant: true },
      })
    ).map((r) => ({
      source: sourceDe301(r.avant),
      arrivee: r.url ? normaliserChemin(r.url) : null,
      active: r.etat !== "annulee",
      le: r.appliqueeLe,
    }));
    const connues = new Set(
      existantes.filter((l) => l.cibleType === TYPE_PAGE_CORRIGEE).map((l) => l.cibleId),
    );
    const parChemin = new Map<string, Existante[]>();
    for (const l of existantes) {
      const c = l.url ? normaliserChemin(l.url) : null;
      if (c) parChemin.set(c, [...(parChemin.get(c) ?? []), l]);
    }

    for (const p of entrees) {
      const id = cibleIdRecette(p);
      const jour = jourDe(p.misEnLigneLe);
      if (connues.has(id)) {
        n.dejaLa += 1;
      } else if (jour.getTime() > maintenant.getTime()) {
        n.enAttente += 1;
      } else if (maintenant.getTime() - jour.getTime() > HISTORIQUE_MESURE_JOURS * MS_JOUR) {
        n.tropAnciennes += 1;
      } else if (
        entrees.some(
          (x) =>
            x.chemin === p.chemin && x.cause !== p.cause && proches(jourDe(x.misEnLigneLe), jour),
        )
      ) {
        n.confondues += 1;
      } else if (
        (parChemin.get(p.chemin) ?? []).some((l) => occupee(l, jour, maintenant)) ||
        redirections.some((r) => priseDansUne301(r, p.chemin, jour))
      ) {
        n.enMesure += 1;
      } else {
        try {
          await deps.prisma.seoModification.create({ data: ligne(p) });
          n.creees += 1;
          parChemin.set(p.chemin, [
            ...(parChemin.get(p.chemin) ?? []),
            { ...ligne(p), mesureApres: null },
          ]);
        } catch (err) {
          // Passage concurrent : l'index unique a refusé le doublon, la ligne est donc déjà là.
          if (!estDoublon(err)) throw err;
          n.dejaLa += 1;
        }
        connues.add(id);
      }
    }
  }
  // eslint-disable-next-line no-console -- des nombres seulement, aucun texte ni chemin
  console.log(
    `[seo-pilotage] registre-recettes : ${n.creees} créée(s), ${n.dejaLa} déjà là, ` +
      `${n.enMesure} page(s) déjà en mesure, ${n.confondues} confondue(s), ` +
      `${n.enAttente} en attente, ${n.tropAnciennes} trop ancienne(s), ${ignorees} ignorée(s)`,
  );
  return { issue: "fait", ignorees, ...n };
}
