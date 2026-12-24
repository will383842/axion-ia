/**
 * O8-1 : propositions pour les articles « explorés, actuellement non indexés ». Module PUR, calcul
 * seul (aucun appel, aucune écriture). Dans l'ordre, la première règle qui répond gagne :
 *  1. au moins un clic Google sur 90 jours : laisser ;
 *  2. même sujet qu'un article indexé, ou texte commun au-delà du seuil : fusionner vers lui
 *     (jamais un article déjà renommé : ses anciennes adresses perdraient leur redirection) ;
 *  3. sinon : enrichir.
 */
import { detecterDoublonSujet } from "../adaptateur/axion-server-content-gen-quality-garde-doublon-sujet";
import { shingles } from "../adaptateur/axion-server-content-gen-quality-plagiarism";
import { hashTexte } from "../actions/journal";
import { MOTS_PAR_SUITE, SEUIL_FORTE } from "../articles-ville/releve";
import { partsCommunes } from "../textes/parts-communes";
import { empreinteSujet, peutDoubler } from "./sujet-proche";

export type ActionExploree = "enrichir" | "fusionner" | "laisser";

export interface ArticleExplore {
  readonly articleId: string;
  readonly chemin: string;
  readonly titre: string;
  readonly themeId: string;
  /** `AAAA-MM-JJ` : début de la période « non indexé » sans interruption. */
  readonly depuis: string;
  readonly action: ActionExploree;
  readonly raisons: readonly string[];
  readonly cible?: {
    readonly articleId: string;
    readonly chemin: string;
    readonly titre: string;
  };
  readonly hashCorps: string;
}

export interface ThemeExplore {
  readonly id: string;
  readonly nom: string;
  readonly concernes: number;
  readonly enrichir: number;
  readonly fusionner: number;
  readonly laisser: number;
}

export interface ArticleACalculer {
  readonly articleId: string;
  readonly chemin: string;
  readonly titre: string;
  readonly themeId: string | null;
  readonly themeNom: string | null;
  readonly corps: string;
  /** Clics Google sur 90 jours. */
  readonly clics: number;
  readonly renomme: boolean;
  readonly qualityScore: number | null;
  readonly seoScore: number | null;
}

export type ConcerneACalculer = ArticleACalculer & { readonly depuis: string };

const texteNu = (html: string): string => html.replace(/<[^>]+>/g, " ");
const nombreDeMots = (html: string): number => texteNu(html).split(/\s+/).filter(Boolean).length;
const slugDe = (chemin: string): string => chemin.slice(chemin.lastIndexOf("/") + 1);
const parChemin = (a: { chemin: string }, b: { chemin: string }): number =>
  a.chemin < b.chemin ? -1 : a.chemin > b.chemin ? 1 : 0;

function mediane(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const v = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m]! : Math.round((v[m - 1]! + v[m]!) / 2);
}

function partDans(texte: ReadonlySet<string>, autre: ReadonlySet<string>): number {
  if (texte.size === 0) return 0;
  let communs = 0;
  for (const s of texte) if (autre.has(s)) communs += 1;
  return communs / texte.size;
}

/**
 * `concernes` : articles à juger. `cibles` : articles indexés, publiés, au plan, hors « ville » (les
 * articles concernés, non indexés, n'en font donc jamais partie).
 */
export function proposer(
  concernes: ReadonlyArray<ConcerneACalculer>,
  cibles: ReadonlyArray<ArticleACalculer>,
): ArticleExplore[] {
  const juges = [...concernes].sort(parChemin);
  const pivots = [...cibles].sort(parChemin);
  const ensembles = [...juges, ...pivots].map((a) => shingles(texteNu(a.corps), MOTS_PAR_SUITE));
  const parts = partsCommunes(ensembles, new Set(pivots.map((_, i) => juges.length + i)));

  const corpus = pivots.map((p) => {
    const slug = slugDe(p.chemin);
    return {
      contenu: { titre: p.titre, slug, source: "publie" as const },
      empreinte: empreinteSujet(p.titre, slug),
    };
  });

  /** Indice du pivot de même sujet qui partage le plus de texte (au plus `plafond`), ou `null`. */
  const memeSujet = (a: ArticleACalculer, i: number, plafond: number): number | null => {
    const sujet = empreinteSujet(a.titre, slugDe(a.chemin));
    let meilleur: number | null = null;
    let max = -1;
    for (let j = 0; j < corpus.length && max < plafond; j += 1) {
      const c = corpus[j]!;
      if (!peutDoubler(sujet, c.empreinte)) continue;
      if (!detecterDoublonSujet({ titre: a.titre }, [c.contenu])) continue;
      const part = partDans(ensembles[i]!, ensembles[juges.length + j]!);
      if (part > max) {
        max = part;
        meilleur = j;
      }
    }
    return meilleur;
  };

  const motsParTheme = new Map<string, number[]>();
  for (const p of pivots) {
    if (p.themeId === null) continue;
    const l = motsParTheme.get(p.themeId) ?? [];
    l.push(nombreDeMots(p.corps));
    motsParTheme.set(p.themeId, l);
  }
  const medianes = new Map([...motsParTheme].map(([t, l]) => [t, mediane(l)]));

  return juges.flatMap((a, i): ArticleExplore[] => {
    if (a.themeId === null) return [];
    const base = {
      articleId: a.articleId,
      chemin: a.chemin,
      titre: a.titre,
      themeId: a.themeId,
      depuis: a.depuis,
      hashCorps: hashTexte(a.corps),
    };
    if (a.clics > 0) {
      return [{ ...base, action: "laisser", raisons: [`${a.clics} clic(s) Google sur 90 jours`] }];
    }
    if (!a.renomme) {
      const { part, proche } = parts[i]!;
      const fort = part !== null && part >= SEUIL_FORTE && proche !== null;
      const sujet = fort ? null : memeSujet(a, i, part ?? 0);
      const vers = fort ? pivots[proche - juges.length]! : sujet === null ? null : pivots[sujet]!;
      if (vers) {
        return [
          {
            ...base,
            action: "fusionner",
            raisons: [
              fort
                ? `${Math.round(part * 100)} % de son texte se retrouve dans « ${vers.titre} »`
                : `même sujet que « ${vers.titre} »`,
            ],
            cible: { articleId: vers.articleId, chemin: vers.chemin, titre: vers.titre },
          },
        ];
      }
    }
    const med = medianes.get(a.themeId);
    const raisons = [
      med === undefined || med === null
        ? `${nombreDeMots(a.corps)} mots, aucun article indexé dans le thème pour comparer`
        : `${nombreDeMots(a.corps)} mots, médiane des articles indexés du thème : ${med}`,
    ];
    if (a.qualityScore !== null) raisons.push(`qualité ${a.qualityScore}`);
    if (a.seoScore !== null) raisons.push(`SEO ${a.seoScore}`);
    if (a.renomme) raisons.push("adresse déjà changée une fois : pas de fusion");
    return [{ ...base, action: "enrichir", raisons }];
  });
}

/** Thème conseillé en premier : le plus à enrichir, puis le plus concerné, puis le nom. */
export function resumerThemes(
  articles: ReadonlyArray<ArticleExplore>,
  noms: ReadonlyMap<string, string>,
): ThemeExplore[] {
  const themes = new Map<string, Record<ActionExploree, number>>();
  for (const a of articles) {
    const t = themes.get(a.themeId) ?? { enrichir: 0, fusionner: 0, laisser: 0 };
    t[a.action] += 1;
    themes.set(a.themeId, t);
  }
  return [...themes]
    .map(([id, t]) => ({
      id,
      nom: noms.get(id) ?? id,
      concernes: t.enrichir + t.fusionner + t.laisser,
      ...t,
    }))
    .sort(
      (a, b) =>
        b.enrichir - a.enrichir ||
        b.concernes - a.concernes ||
        a.nom.localeCompare(b.nom, "fr") ||
        a.id.localeCompare(b.id),
    );
}
