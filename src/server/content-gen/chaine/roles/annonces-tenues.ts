/**
 * Annonces tenues, sans appel : « trois cas » suivis d'un autre nombre d'éléments, « calendrier » sans
 * aucun délai. Le texte n'est JAMAIS modifié : le code ne sait pas si c'est le nombre ou la liste qui
 * se trompe. Il signale, comme un point à lire, et seulement quand la liste suit immédiatement la
 * phrase qui l'annonce. Module PUR.
 */
import type { Correction } from "./commun";
import type { ArticleRedige } from "./redacteur";

export const CODE_ANNONCE = "annonce_non_tenue";

const MOTS = [
  ...["", "", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"],
] as const;
const NOMS =
  "cas|raisons?|postes?|étapes?|points?|questions?|critères?|erreurs?|pièges?|gestes?|leviers?|signes?|signaux|conditions?|options?|solutions?|façons?|moyens?|risques?|règles?|avantages?|limites?|indicateurs?|exemples?|types?|catégories?|familles?|situations?|scénarios?|vérifications?|actions?|documents?|pistes?|causes?|freins?|besoins?|conseils?|informations?|éléments?|réflexes?|clauses?|tâches?|contrôles?|précautions?";
const ANNONCE = new RegExp(
  `(?<![\\p{L}\\p{N},.])(${MOTS.slice(2).join("|")}|[2-9]|10)((?:\\s|&nbsp;)+(?:(?:grand|principal|premi|vra|bon|autre|petit)\\p{L}*\\s+)?(${NOMS}))(?![\\p{L}-])(?!\\s+sur\\s)`,
  "giu",
);
/** La phrase parle d'une liste déjà vue, pas de celle qui suit. */
const RENVOI_ARRIERE = /(?<!\p{L})(?:ci-dessus|plus haut|précédent\p{L}*|déjà)(?!\p{L})/iu;
/** « Pour chacun des trois postes, notez : » : la liste ne compte pas les postes. */
const NOMBRE_COMPLEMENT =
  /(?<!\p{L})(?:chacune?|pour|dans|parmi|entre|sur|selon|avec|après|avant|dès|de|des|à|aux?|contre|par)\s+(?:(?:chacune?\s+)?(?:des|de|d['’])\s*)?(?:(?:les|ces|vos|nos|leurs|ses|cette|l['’]une?\s+des)\s+)?$/iu;
const OUVRE_LA_LISTE = /(?::\s*$)|(?<!\p{L})(?:voici|suivant\p{L}*|ci-dessous)(?!\p{L})/iu;
const CALENDRIER = /(?<!\p{L})(?:calendrier|échéancier|planning)(?!\p{L})(?!\s+partagé)/iu;
const DELAI =
  /(?<!\p{L})(?:secondes?|minutes?|heures?|jours?|journées?|semaines?|mois|trimestres?|semestres?|an|ans|années?|lundi|mardi|mercredi|jeudi|vendredi|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|matin|soir|demain)(?!\p{L})|\p{N}{1,2}\/\p{N}{1,2}/iu;

const texteDe = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

interface Liste {
  readonly n: number;
}

/** Listes de premier niveau, avec leur nombre de puces directes. */
function listesDe(html: string): Liste[] {
  const sortie: Array<{ n: number }> = [];
  let niveau = 0;
  for (const m of html.matchAll(/<(\/?)(ul|ol|li)(?=[\s>])[^>]*>/gi)) {
    const ferme = m[1] === "/";
    if (m[2]!.toLowerCase() === "li") {
      if (!ferme && niveau === 1) sortie.at(-1)!.n += 1;
    } else if (ferme) niveau = Math.max(0, niveau - 1);
    else if (++niveau === 1) sortie.push({ n: 0 });
  }
  return sortie;
}

/** Lignes et colonnes d'un tableau, avec ou sans total ni libellés : tout compte défendable. */
function comptesDesTableaux(html: string): number[] {
  return [...html.matchAll(/<table(?=[\s>])[\s\S]*?<\/table>/gi)].flatMap(([t]) => {
    const lignes = (t.match(/<tr(?=[\s>])[\s\S]*?<\/tr>/gi) ?? []).map(
      (l) => l.match(/<t[dh](?=[\s>])/gi)?.length ?? 0,
    );
    const colonnes = Math.max(0, ...lignes);
    return [lignes.length, lignes.length - 1, lignes.length - 2, colonnes, colonnes - 1];
  });
}

/** Le nombre annoncé, quand la phrase l'annonce vraiment. */
function annonceDe(texte: string): number | null {
  const trouvees = [...texte.matchAll(ANNONCE)];
  // Deux décomptes dans la même phrase : on ne sait pas lequel la suite porte.
  if (trouvees.length !== 1 || RENVOI_ARRIERE.test(texte)) return null;
  const [, nombre = ""] = trouvees[0]!;
  if (NOMBRE_COMPLEMENT.test(texte.slice(0, trouvees[0]!.index))) return null;
  const mot = (MOTS as ReadonlyArray<string>).indexOf(nombre.toLowerCase());
  return mot > 1 ? mot : Number(nombre);
}

export function controlerAnnonces(
  article: Pick<ArticleRedige, "bodyHtml">,
): ReadonlyArray<Correction> {
  const signalees: Correction[] = [];
  const zones = article.bodyHtml.split(/(?=<h2[\s>])/i);
  const avecIntro = !/^<h2[\s>]/i.test(zones[0] ?? "");

  for (const [k, zone] of zones.entries()) {
    const section: Correction["section"] = avecIntro ? (k === 0 ? "global" : k - 1) : k;
    const signaler = (phrase: string, attendu: string) =>
      signalees.push({
        section,
        probleme: CODE_ANNONCE,
        attendu: `${attendu} : « ${phrase.slice(0, 200)} »`,
      });
    const compter = (phrase: string, annonce: number, n: number) =>
      signaler(phrase, `Annonce ${annonce} éléments, la liste qui suit en donne ${n}. À lire`);

    // Intertitre : la liste vient tout de suite après lui, et rien d'autre dans sa suite ne tient le compte.
    const titres = [...zone.matchAll(/<(h[23])(?=[\s>])[^>]*>([\s\S]*?)<\/\1>/gi)];
    for (const [i, m] of titres.entries()) {
      const h2 = m[1]!.toLowerCase() === "h2";
      const suite = zone.slice(m.index + m[0].length, h2 ? undefined : titres[i + 1]?.index);
      const titre = texteDe(m[2] ?? "");
      if (CALENDRIER.test(titre) && !DELAI.test(texteDe(suite)))
        signaler(titre, "Annonce un calendrier sans donner aucun délai");
      const annonce = annonceDe(titre);
      if (annonce === null || !/^\s*<(?:ul|ol)[\s>]/i.test(suite)) continue;
      const listes = listesDe(suite).map((l) => l.n);
      const tenue = [
        ...listes,
        h2 ? (suite.match(/<h3(?=[\s>])/gi)?.length ?? 0) : 0,
        suite.match(/<p[^>]*>\s*<(?:strong|b)>/gi)?.length ?? 0,
        ...comptesDesTableaux(suite),
      ].includes(annonce);
      if (!tenue) compter(titre, annonce, listes[0]!);
    }
    // Phrase qui ouvre la liste posée juste après son paragraphe.
    for (const m of zone.matchAll(
      /<p(?=[\s>])[^>]*>((?:(?!<\/p>)[\s\S])*)<\/p>\s*(?=<(?:ul|ol)[\s>])/gi,
    )) {
      const phrase = texteDe(m[1] ?? "")
        .split(/(?<=[.!?])\s+/)
        .at(-1)!;
      const annonce = OUVRE_LA_LISTE.test(phrase) ? annonceDe(phrase) : null;
      const n = listesDe(zone.slice(m.index + m[0].length))[0]?.n;
      if (annonce !== null && n !== undefined && n !== annonce) compter(phrase, annonce, n);
    }
  }
  return signalees;
}
