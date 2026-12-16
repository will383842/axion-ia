/**
 * Porte qualité : MAILLAGE APRÈS PUBLICATION (Q16, B13, conception § 4.1).
 *
 * B13 exige ≥ 3 liens internes SORTANTS avant publication. Les liens ENTRANTS
 * (≥ 2 à J+7) ne sont pas mesurables avant publication : ils font l'objet de
 * cette tâche après publication. Elle ne bloque rien et ne modifie aucun article :
 * sous le seuil, elle crée un signalement pour un humain.
 *
 * Un lien entrant est compté par PAGE SOURCE distincte (deux liens venant de la
 * même page ne font qu'un). Les liens vers soi-même, les ancres, les liens
 * externes et les liens non internes sont ignorés. `null` = corpus indisponible :
 * non évalué, jamais « zéro lien ».
 *
 * Module PUR : aucune base, aucun réseau, horloge injectée.
 */

import { cheminInterne, liens, nettoyer } from "./html";
import { jourUtc } from "./suivi-apres-publication";
import { suiviApresPublicationActif } from "./interrupteur";

/** Délai après publication au bout duquel les liens entrants sont mesurés (B13). */
export const JOURS_MAILLAGE_ENTRANT = 7;
/** Nombre minimal de pages internes qui doivent lier le contenu (B13). */
export const LIENS_ENTRANTS_MIN = 2;

export const HOTES_INTERNES: ReadonlyArray<string> = ["axion-ia.com", "www.axion-ia.com"];

/** Un contenu publié du site, réduit à ce qu'il faut pour compter ses liens sortants. */
export interface PageSourceMaillage {
  readonly id: string;
  readonly url: string;
  readonly corpsHtml: string;
}

export interface LiensEntrants {
  /** Nombre de pages sources DISTINCTES qui pointent vers la cible. */
  readonly nombre: number;
  readonly sources: ReadonlyArray<string>;
}

export type StatutMaillage = "pas_encore_du" | "non_evalue" | "ok" | "insuffisant";

export interface SignalementMaillage {
  readonly url: string;
  readonly famille: "liens-entrants";
  readonly motif: string;
  readonly liensEntrants: number;
}

export interface EvaluationMaillage {
  readonly statut: StatutMaillage;
  /** `null` = non mesuré (échéance pas due ou source indisponible). */
  readonly liensEntrants: number | null;
  readonly sources: ReadonlyArray<string>;
  readonly signalement: SignalementMaillage | null;
}

const JOUR_MS = 86_400_000;

function dateValide(d: Date): boolean {
  return d instanceof Date && Number.isFinite(d.getTime());
}

/** Jours calendaires UTC écoulés depuis la publication ; `NaN` si une date est invalide. */
export function joursDepuisPublication(publieLe: Date, maintenant: Date): number {
  if (!dateValide(publieLe) || !dateValide(maintenant)) return Number.NaN;
  return (jourUtc(maintenant).getTime() - jourUtc(publieLe).getTime()) / JOUR_MS;
}

/** Chemin interne normalisé d'une URL de contenu (absolue ou relative au site). */
export function cheminDeContenu(
  url: string,
  hotes: ReadonlyArray<string> = HOTES_INTERNES,
): string | null {
  const direct = cheminInterne(url, hotes);
  if (direct !== null) return direct;
  const h = url.trim();
  // URL sans schéma (« axion-ia.com/fr/blog/x ») : l'hôte doit rester interne.
  if (!/^[a-z0-9]/i.test(h) || /^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith("//")) return null;
  const barre = h.indexOf("/");
  const premier = (barre === -1 ? h : h.slice(0, barre)).toLowerCase();
  if (premier.includes(".")) {
    if (!hotes.some((hote) => hote.toLowerCase() === premier)) return null;
    return cheminInterne(barre === -1 ? "/" : h.slice(barre), hotes);
  }
  // « fr/blog/x » sans slash initial : reste un chemin du site, pas une URL externe.
  return cheminInterne(`/${h}`, hotes);
}

/**
 * Compte les pages sources distinctes qui contiennent un lien interne vers `cible`.
 * `null` = la cible n'est pas une adresse interne : non évalué.
 */
export function evaluerLiensEntrants(entree: {
  readonly cible: string;
  readonly sources: ReadonlyArray<PageSourceMaillage>;
  readonly hotesInternes?: ReadonlyArray<string>;
}): LiensEntrants | null {
  const hotes = entree.hotesInternes ?? HOTES_INTERNES;
  const cible = cheminDeContenu(entree.cible, hotes);
  if (cible === null) return null;

  const pages = new Set<string>();
  for (const source of entree.sources) {
    // Une page ne se cite pas elle-même : ce n'est pas un lien entrant.
    if (cheminDeContenu(source.url, hotes) === cible) continue;
    const pointe = liens(nettoyer(source.corpsHtml)).some(
      (lien) => cheminInterne(lien.href, hotes) === cible,
    );
    if (pointe) pages.add(source.url);
  }
  return {
    nombre: pages.size,
    sources: [...pages].sort((a, b) => a.localeCompare(b, "fr")),
  };
}

/**
 * Évalue le maillage entrant à J+7. `liensEntrants === null` = mesure indisponible :
 * non évalué, aucun signalement (jamais confondre avec 0 lien).
 */
export function evaluerMaillageApresPublication(entree: {
  readonly cible: string;
  readonly publieLe: Date;
  readonly maintenant: Date;
  readonly liensEntrants: LiensEntrants | null;
}): EvaluationMaillage {
  const age = joursDepuisPublication(entree.publieLe, entree.maintenant);
  if (!Number.isFinite(age) || age < JOURS_MAILLAGE_ENTRANT) {
    return { statut: "pas_encore_du", liensEntrants: null, sources: [], signalement: null };
  }
  if (entree.liensEntrants === null) {
    return { statut: "non_evalue", liensEntrants: null, sources: [], signalement: null };
  }
  if (entree.liensEntrants.nombre >= LIENS_ENTRANTS_MIN) {
    return {
      statut: "ok",
      liensEntrants: entree.liensEntrants.nombre,
      sources: entree.liensEntrants.sources,
      signalement: null,
    };
  }
  return {
    statut: "insuffisant",
    liensEntrants: entree.liensEntrants.nombre,
    sources: entree.liensEntrants.sources,
    signalement: {
      url: entree.cible,
      famille: "liens-entrants",
      motif: `Maillage entrant insuffisant : ${entree.liensEntrants.nombre} page(s) sur ${LIENS_ENTRANTS_MIN} attendues à J+${JOURS_MAILLAGE_ENTRANT} (liens internes à ajouter par un humain).`,
      liensEntrants: entree.liensEntrants.nombre,
    },
  };
}

export type IssueMaillage =
  "eteint" | "pas_encore_du" | "deja_fait" | "non_evalue" | "ok" | "insuffisant";

export interface DepsMaillage {
  /** Tous les contenus publiés du site ; `null` = corpus indisponible. */
  readonly lireSources: () => Promise<ReadonlyArray<PageSourceMaillage> | null>;
  readonly signaler: (signalement: SignalementMaillage) => Promise<unknown>;
  readonly dejaFait: (cle: string) => Promise<boolean>;
  readonly marquer: (cle: string) => Promise<void>;
  readonly maintenant: () => Date;
}

export const CLE_MAILLAGE_J7 = (url: string): string => `maillage-j7:${url}`;

/**
 * Tâche de maillage après publication. Éteinte (`CONTENT_PORTE_QUALITE != "true"`),
 * elle sort avant toute lecture. Idempotente : une seule évaluation par contenu.
 * Elle ne modifie aucun article et n'existe que pour créer un signalement.
 */
export async function tacheMaillageApresPublication(
  entree: {
    readonly cible: string;
    readonly publieLe: Date;
  },
  deps: DepsMaillage,
  env: Readonly<Record<string, string | undefined>>,
): Promise<{ issue: IssueMaillage; liensEntrants: number | null }> {
  if (!suiviApresPublicationActif(env)) return { issue: "eteint", liensEntrants: null };
  const maintenant = deps.maintenant();
  const age = joursDepuisPublication(entree.publieLe, maintenant);
  if (!Number.isFinite(age) || age < JOURS_MAILLAGE_ENTRANT) {
    return { issue: "pas_encore_du", liensEntrants: null };
  }
  const cle = CLE_MAILLAGE_J7(entree.cible);
  if (await deps.dejaFait(cle)) return { issue: "deja_fait", liensEntrants: null };

  const sources = await deps.lireSources().catch(() => null);
  if (sources === null) return { issue: "non_evalue", liensEntrants: null };

  const comptage = evaluerLiensEntrants({ cible: entree.cible, sources });
  if (comptage === null) return { issue: "non_evalue", liensEntrants: null };

  const evaluation = evaluerMaillageApresPublication({
    cible: entree.cible,
    publieLe: entree.publieLe,
    maintenant,
    liensEntrants: comptage,
  });
  if (evaluation.signalement !== null) await deps.signaler(evaluation.signalement);
  await deps.marquer(cle);
  return {
    issue: evaluation.statut === "ok" ? "ok" : "insuffisant",
    liensEntrants: comptage.nombre,
  };
}
