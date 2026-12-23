/**
 * C40 : la FORME se corrige seule avant la porte qualité ; la porte reste stricte sur le FOND.
 *
 * Fonction PURE (aucun modèle, aucune base, aucun réseau) appelée juste avant la porte. Elle ne fait
 * que des gestes mécaniques sur du texte DÉJÀ présent : recalculer un metaTitle depuis un titre
 * existant, recaler une méta-description sur une coupe propre, déplacer un paragraphe existant.
 * Elle n'ajoute jamais un fait, un chiffre, un prix, un nom ni une source, et ne baisse aucun seuil :
 * chaque geste est revérifié par le critère réel de la porte (B08, B11c) et abandonné s'il ne le
 * satisfait pas. Le fond (B01, B07, sources, doublons, note) n'est jamais touché ; B07 n'est pas
 * réparable (le marquage est déjà déduit du texte par `completerSortiePourPorte`).
 */

import { TYPES_MOT_CLE_EN_SORTIE } from "../queue/mot-cle-du-job";
import { evaluerB08 } from "../porte-qualite/criteres/completude";
import { evaluerB11c } from "../porte-qualite/criteres/structure";
import { compterMots, nettoyer, texteDe } from "../porte-qualite/html";
import { contenuDepuisSortie } from "../porte-qualite/observation";
import {
  bornerMetaDescription,
  estArticleDeBlog,
  motClePourPorte as motClePreparer,
} from "../porte-qualite/preparer-sortie";
import { REGLAGES_PAR_DEFAUT, type ReglagesPorte } from "../porte-qualite/reglages";
import {
  LONGUEUR_TITRE,
  TYPES_TITRE_UNIQUE,
  choisirMetaTitre,
  codesDoctrineTitre,
  extraireUniteEntiere,
  verifierMetaTitre,
} from "../shared/titre-unique";

export interface ResultatReparation {
  /** Copie de la sortie ; la même référence si rien n'a changé. */
  readonly sortie: Record<string, unknown>;
  /** Un code court par geste posé (journal) : `meta_title`, `meta_description`, `reponse_sous_h1`, `reponse_directe`. */
  readonly reparations: ReadonlyArray<string>;
}

const texte = (v: unknown): string => (typeof v === "string" ? v : "");

/** Intro du corps : tout ce qui précède le premier titre. */
function finIntro(html: string): number {
  const i = html.search(/<h[1-6]\b/i);
  return i === -1 ? html.length : i;
}

interface Paragraphe {
  readonly debut: number;
  readonly fin: number;
  readonly mots: number;
}

/** Paragraphes `<p>` de l'intro, hors tableau, citation et liste. */
function paragraphesIntro(html: string): Paragraphe[] {
  const limite = finIntro(html);
  const intro = html.slice(0, limite);
  const exclus = [
    ...intro.matchAll(/<(table|blockquote|ul|ol|dl|pre)\b[^>]*>[\s\S]*?<\/\1\s*>/gi),
  ].map((m) => [m.index, m.index + m[0].length] as const);
  const out: Paragraphe[] = [];
  for (const m of intro.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi)) {
    if (exclus.some(([d, f]) => m.index >= d && m.index < f)) continue;
    out.push({
      debut: m.index,
      fin: m.index + m[0].length,
      mots: compterMots(texteDe(nettoyer(m[1] ?? ""))),
    });
  }
  return out;
}

function evaluerAvecPorte(
  contentType: string,
  sortie: Record<string, unknown>,
  reglages: ReglagesPorte,
) {
  const contenu = contenuDepuisSortie(contentType, sortie);
  if (!contenu) return null;
  return {
    b08: evaluerB08(contenu, reglages).statut === "ok",
    b11c: evaluerB11c(contenu, reglages).statut === "ok",
  };
}

/** a. metaTitle hors bornes : dérivé d'un texte existant (metaTitle puis titre), jamais coupé. */
function reparerMetaTitle(contentType: string, sortie: Record<string, unknown>): string | null {
  if (!(TYPES_TITRE_UNIQUE as ReadonlyArray<string>).includes(contentType)) return null;
  const actuel = texte(sortie.metaTitle).trim();
  const { min, max } = LONGUEUR_TITRE.metaTitle;
  if (actuel !== "" && actuel.length >= min && actuel.length <= max) return null;
  const titre = texte(sortie.title).trim();
  if (!titre && !actuel) return null;
  const motCle = TYPES_MOT_CLE_EN_SORTIE.has(contentType)
    ? (motClePreparer(sortie, null) ?? undefined)
    : undefined;
  const choix = choisirMetaTitre({
    brief: actuel,
    question: titre,
    motCle: motCle ?? "",
  });
  let candidat = choix.metaTitle;
  // Le titre lui-même, ou son unité avant « : », si le mot-clé du job ne se retrouve pas dedans.
  if (!candidat) {
    const unite = extraireUniteEntiere(titre, motCle);
    if (unite && codesDoctrineTitre(unite).length === 0) candidat = unite;
  }
  if (!candidat || candidat === actuel) return null;
  if (
    verifierMetaTitre(candidat, { motCle }).length > 0 ||
    codesDoctrineTitre(candidat).length > 0
  ) {
    return null;
  }
  return candidat;
}

/**
 * Répare la FORME d'une sortie de générateur d'article de blog. Idempotent : une sortie déjà
 * conforme (ou réparée) est rendue telle quelle.
 */
export function reparerForme(
  sortie: Record<string, unknown>,
  options: { readonly contentType?: string; readonly reglages?: ReglagesPorte } = {},
): ResultatReparation {
  const contentType = options.contentType ?? "blog_article";
  const reglages = options.reglages ?? REGLAGES_PAR_DEFAUT;
  if (!estArticleDeBlog(contentType)) return { sortie, reparations: [] };

  let courant: Record<string, unknown> = { ...sortie };
  const reparations: string[] = [];

  // a. metaTitle
  const metaTitle = reparerMetaTitle(contentType, courant);
  if (metaTitle !== null) {
    courant = { ...courant, metaTitle };
    delete courant.metaTitleRejet; // le motif d'un refus qui n'existe plus
    reparations.push("meta_title");
  }

  // b. méta-description : coupe propre dans les bornes, jamais de « … » ajouté.
  const meta = texte(courant.metaDescription);
  if (meta !== "") {
    const bornee = bornerMetaDescription(meta);
    if (bornee !== meta) {
      courant = { ...courant, metaDescription: bornee };
      reparations.push("meta_description");
    }
  }

  // c. B11c puis B08 : on DÉPLACE un paragraphe existant de l'intro, jamais de texte neuf.
  const corps = texte(courant.bodyHtml);
  if (corps.trim() !== "") {
    const avant = evaluerAvecPorte(contentType, courant, reglages);
    if (avant && !avant.b11c) {
      const ps = paragraphesIntro(corps);
      const premier = ps[0];
      const bon = ps.find((p) => p.mots >= reglages.motsMinReponseSousH1);
      if (bon && premier && bon !== premier) {
        const bloc = corps.slice(bon.debut, bon.fin);
        const sans = corps.slice(0, bon.debut) + corps.slice(bon.fin);
        const essai = { ...courant, bodyHtml: `${bloc}\n${sans.replace(/^\s+/, "")}` };
        const apres = evaluerAvecPorte(contentType, essai, reglages);
        if (apres?.b11c) {
          courant = essai;
          reparations.push("reponse_sous_h1");
        }
      }
    }

    const apresC = evaluerAvecPorte(contentType, courant, reglages);
    if (apresC && !apresC.b08 && texte(courant.directAnswer).trim() === "") {
      const html = texte(courant.bodyHtml);
      const candidat = paragraphesIntro(html).find(
        (p) => p.mots >= reglages.motsMinReponseDirecte && p.mots <= reglages.motsMaxReponseDirecte,
      );
      if (candidat) {
        const brut = html.slice(candidat.debut, candidat.fin);
        const reponse = texteDe(nettoyer(brut));
        if (!/[*_#<>]/.test(reponse)) {
          const essai = {
            ...courant,
            directAnswer: reponse,
            bodyHtml: (html.slice(0, candidat.debut) + html.slice(candidat.fin)).replace(
              /^\s+/,
              "",
            ),
          };
          const apres = evaluerAvecPorte(contentType, essai, reglages);
          // Jamais au prix d'une régression de B11c.
          if (apres?.b08 && (apres.b11c || !apresC.b11c)) {
            courant = essai;
            reparations.push("reponse_directe");
          }
        }
      }
    }
  }

  return reparations.length === 0 ? { sortie, reparations } : { sortie: courant, reparations };
}

/**
 * Même réparation, mais jamais bloquante : une erreur rend la sortie INCHANGÉE et le motif, que
 * l'appelant note au journal. Un article déjà payé ne se perd pas pour une retouche de forme.
 */
export function reparerFormeSansRisque(
  sortie: Record<string, unknown>,
  options: { readonly contentType?: string; readonly reglages?: ReglagesPorte } = {},
): ResultatReparation & { readonly erreur?: string } {
  try {
    return reparerForme(sortie, options);
  } catch (e) {
    return {
      sortie,
      reparations: [],
      erreur: e instanceof Error ? e.message.slice(0, 200) : "erreur",
    };
  }
}
