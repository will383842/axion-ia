/**
 * La liste « Sources » d'un article (module pur) : ce que le texte lie ou nomme, PLUS les pages du
 * dossier dont un fait a prouvé une phrase gardée (verdict « confirmé » du vérificateur). Jamais une page
 * lue mais inutile. Une seule règle, pour la sortie (`branchement/adaptateurs.ts`) et pour le doute
 * posé au dépôt quand la liste reste trop courte pour B11.
 */

import { REGLAGES_PAR_DEFAUT } from "../porte-qualite/reglages";
import { cleUrl } from "../quality/article-quality";
import { porteLaPhrase } from "./roles/correction-ciblee";
import { nombreDeSources } from "./roles/peu-de-sources";
import { phrases } from "./roles/phrases-verifiables";
import type { ArticleRedige } from "./roles/redacteur";

/** Une phrase confirmée par le vérificateur, et l'adresse qui la prouve. */
export interface PreuveConfirmee {
  readonly phrase: string;
  readonly url: string;
}

export const CODE_SOURCES_INSUFFISANTES = "sources_insuffisantes";

interface FaitLu {
  readonly url: string;
  readonly editeur?: string | null;
}

export interface ArticleEtSources<F extends FaitLu> {
  readonly article: Pick<ArticleRedige, "directAnswer" | "bodyHtml" | "faq">;
  readonly faits: ReadonlyArray<F>;
  readonly sourcesProuvees?: ReadonlyArray<string>;
}

/** Les lignes confirmées du vérificateur qui portent une adresse. */
export function preuvesDuTableau(
  tableau: ReadonlyArray<{
    readonly affirmation: string;
    readonly verdict: string;
    readonly sourceUrl: string | null;
  }>,
): PreuveConfirmee[] {
  return tableau.flatMap((l) =>
    l.verdict === "confirme" && l.sourceUrl ? [{ phrase: l.affirmation, url: l.sourceUrl }] : [],
  );
}

/** Les preuves dont une phrase au moins est encore dans l'article. */
export function preuvesGardees(
  article: ArticleRedige,
  preuves: ReadonlyArray<PreuveConfirmee>,
): PreuveConfirmee[] {
  return preuves.filter((p) =>
    [p.phrase, ...phrases(p.phrase)].some((x) => x.length >= 15 && porteLaPhrase(article, x)),
  );
}

const SOURCES_DE_L_AUTEUR = /<h2\b[^>]*>\s*Sources?\s*<\/h2>/i;

export const hoteLisible = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const hrefsExternes = (html: string): string[] =>
  [...html.matchAll(/href\s*=\s*["'](https?:\/\/[^"']+)["']/gi)].map((m) =>
    m[1]!.replace(/&amp;/g, "&"),
  );

const texteDe = (c: ArticleEtSources<FaitLu>): string =>
  [
    c.article.directAnswer,
    c.article.bodyHtml,
    ...c.article.faq.flatMap((q) => [q.question, q.answer]),
  ].join(" ");

/**
 * Les faits dont la source figure dans la liste, un par page : liés ou nommés d'abord, puis ceux qui ont
 * servi de preuve. Un éditeur nommé ne compte pas si une autre de ses pages est déjà liée. Les adresses
 * se comparent sans barre finale ni ancre ; l'adresse écrite dans le texte est gardée telle quelle.
 */
export function sourcesAListe<F extends FaitLu>(c: ArticleEtSources<F>): F[] {
  const html = texteDe(c);
  const liens = new Map(hrefsExternes(html).map((u) => [cleUrl(u), u]));
  const lu = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .toLowerCase();
  const nomme = (nom: string) =>
    new RegExp(
      `(?<![\\p{L}\\p{N}])${nom.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
      "u",
    ).test(lu);
  const lie = (f: F) => liens.has(cleUrl(f.url));
  const dejaLies = new Set(c.faits.filter(lie).map((f) => f.editeur));
  const prouvees = new Set((c.sourcesProuvees ?? []).map(cleUrl));
  const cites = c.faits.filter(
    (f) => lie(f) || (!dejaLies.has(f.editeur) && nomme(f.editeur?.trim() || hoteLisible(f.url))),
  );
  const parPage = new Map<string, F>();
  for (const f of [...cites, ...c.faits.filter((x) => prouvees.has(cleUrl(x.url)))]) {
    const cle = cleUrl(f.url);
    if (!parPage.has(cle)) parPage.set(cle, { ...f, url: liens.get(cle) ?? f.url });
  }
  return [...parPage.values()];
}

/**
 * Le dossier avait assez de sources, mais l'article n'en lie ni n'en utilise assez : B11 le refusera à
 * l'approbation. `null` : rien à dire (un dossier mince est déjà signalé, et B11 le tolère).
 */
export function motifSourcesInsuffisantes(c: ArticleEtSources<FaitLu>): string | null {
  const min = REGLAGES_PAR_DEFAUT.citationsMin;
  const dossier = nombreDeSources(c.faits);
  if (dossier < min) return null;
  const pages = new Set(
    [
      // Seul le corps compte pour B11, avec la liste « Sources » posée à sa suite.
      ...hrefsExternes(c.article.bodyHtml).filter(
        (u) => !/(?:^|\.)axion-ia\.com$/.test(hoteLisible(u)),
      ),
      // L'auteur a déjà sa section « Sources » : aucune autre n'est posée.
      ...(SOURCES_DE_L_AUTEUR.test(c.article.bodyHtml) ? [] : sourcesAListe(c).map((f) => f.url)),
    ].map(cleUrl),
  );
  if (pages.size >= min) return null;
  return `Sources insuffisantes : ${pages.size} sur ${min} liée, nommée ou utilisée comme preuve, alors que le dossier en compte ${dossier}. L'approbation sera refusée tant qu'une autre source lue n'est pas liée dans le texte.`;
}
