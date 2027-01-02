/**
 * Annonces tenues, sans appel : « trois cas » suivis d'un autre nombre d'éléments, « calendrier » sans
 * aucun délai. Le nombre annoncé est corrigé quand UNE seule suite peut le porter ; au doute, l'annonce
 * est signalée ou laissée. Aucun élément n'est ajouté ni retiré. Module PUR.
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
  readonly debut: number;
  readonly n: number;
}

/** Listes de premier niveau, avec leur nombre de puces directes. */
function listesDe(html: string): Liste[] {
  const sortie: Array<{ debut: number; n: number }> = [];
  let niveau = 0;
  for (const m of html.matchAll(/<(\/?)(ul|ol|li)(?=[\s>])[^>]*>/gi)) {
    const ferme = m[1] === "/";
    if (m[2]!.toLowerCase() === "li") {
      if (!ferme && niveau === 1) sortie.at(-1)!.n += 1;
    } else if (ferme) niveau = Math.max(0, niveau - 1);
    else if (++niveau === 1) sortie.push({ debut: m.index, n: 0 });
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

interface Annonce {
  readonly nombre: string;
  readonly n: number;
  readonly suite: string;
}
function annonceDe(texte: string): Annonce | null {
  const trouvees = [...texte.matchAll(ANNONCE)];
  // Deux décomptes dans la même phrase : on ne sait pas lequel la suite porte.
  if (trouvees.length !== 1 || RENVOI_ARRIERE.test(texte)) return null;
  const [, nombre = "", suite = ""] = trouvees[0]!;
  const mot = (MOTS as ReadonlyArray<string>).indexOf(nombre.toLowerCase());
  return { nombre, n: mot > 1 ? mot : Number(nombre), suite };
}

function ecrire(a: Annonce, n: number): string | null {
  if (n < 2 || n > 10) return null;
  if (/^\d/.test(a.nombre)) return String(n);
  const mot = MOTS[n]!;
  return /^\p{Lu}/u.test(a.nombre) ? mot[0]!.toUpperCase() + mot.slice(1) : mot;
}

export interface AnnonceCorrigee {
  readonly section: Correction["section"];
  readonly avant: string;
  readonly apres: string;
}

export function controlerAnnonces(article: ArticleRedige): {
  readonly article: ArticleRedige;
  readonly corrigees: ReadonlyArray<AnnonceCorrigee>;
  readonly signalees: ReadonlyArray<Correction>;
} {
  const corrigees: AnnonceCorrigee[] = [];
  const signalees: Correction[] = [];
  const zones = article.bodyHtml.split(/(?=<h2[\s>])/i);
  const ailleurs = (k: number) =>
    [article.directAnswer, ...zones.filter((_, j) => j !== k), ...article.faq.map((f) => f.answer)]
      .map(texteDe)
      .join(" ");

  const traiter = (zone: string, k: number): string => {
    const avecIntro = !/^<h2[\s>]/i.test(zones[0] ?? "");
    const section: Correction["section"] = avecIntro ? (k === 0 ? "global" : k - 1) : k;
    const signaler = (phrase: string, attendu: string) =>
      signalees.push({
        section,
        probleme: CODE_ANNONCE,
        attendu: `${attendu} : « ${phrase.slice(0, 200)} »`,
      });
    let html = zone;
    /** Corrige le nombre dans toute la zone ; `false` : impossible sans risque. */
    const corriger = (phrase: string, a: Annonce, n: number): boolean => {
      const neuf = ecrire(a, n);
      const motif = new RegExp(
        `(?<![\\p{L}\\p{N},.])${a.nombre}(?=${a.suite.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}-]))`,
        "giu",
      );
      // Le même décompte est repris ailleurs : le corriger ici ouvrirait une contradiction.
      if (neuf === null || motif.test(ailleurs(k))) return false;
      html = html.replace(motif, (x) =>
        /^\p{Lu}/u.test(x) ? neuf[0]!.toUpperCase() + neuf.slice(1) : neuf.toLowerCase(),
      );
      corrigees.push({
        section,
        avant: phrase,
        apres: phrase.replace(a.nombre, neuf),
      });
      return true;
    };
    const juger = (phrase: string, a: Annonce, comptes: ReadonlyArray<number>) => {
      if (comptes.length === 1 && corriger(phrase, a, comptes[0]!)) return;
      signaler(phrase, `Annonce ${a.n} éléments, la suite en donne ${comptes.join(" ou ")}`);
    };

    // Intertitres : la suite va jusqu'au prochain titre du même rang. La section qui porte la
    // proposition de la maison finit par une liste de gestes : elle n'est pas comptée.
    const titres = [...zone.matchAll(/<(h[23])(?=[\s>])[^>]*>([\s\S]*?)<\/\1>/gi)];
    for (const [i, m] of titres.entries()) {
      const h2 = m[1]!.toLowerCase() === "h2";
      const debut = m.index + m[0].length;
      const suite = zone.slice(debut, h2 ? undefined : titres[i + 1]?.index);
      const titre = texteDe(m[2] ?? "");
      if (CALENDRIER.test(titre) && !DELAI.test(texteDe(suite)))
        signaler(titre, "Annonce un calendrier sans donner aucun délai");
      const a = annonceDe(titre);
      if (a === null || /axion/i.test(suite)) continue;
      const sousTitres = h2 ? (suite.match(/<h3(?=[\s>])/gi)?.length ?? 0) : 0;
      const listes = listesDe(suite);
      const forts = suite.match(/<p[^>]*>\s*<(?:strong|b)>/gi)?.length ?? 0;
      const tenue = [
        ...listes.map((l) => l.n),
        sousTitres,
        forts,
        ...comptesDesTableaux(suite),
      ].includes(a.n);
      if (tenue) continue;
      // Un tableau ou une liste lointaine peuvent parler d'autre chose : rien n'est affirmé.
      const proche =
        listes[0] !== undefined &&
        (suite.slice(0, listes[0].debut).match(/<p(?=[\s>])/gi)?.length ?? 0) <= 1;
      if (/<table(?=[\s>])/i.test(suite)) continue;
      if (sousTitres > 0) juger(titre, a, [sousTitres]);
      else if (proche)
        juger(
          titre,
          a,
          listes.map((l) => l.n),
        );
    }
    // Phrase qui ouvre la liste posée juste après son paragraphe.
    for (const m of zone.matchAll(
      /<p(?=[\s>])[^>]*>((?:(?!<\/p>)[\s\S])*)<\/p>\s*(?=<(?:ul|ol)[\s>])/gi,
    )) {
      const phrase = texteDe(m[1] ?? "")
        .split(/(?<=[.!?])\s+/)
        .at(-1)!;
      const a = OUVRE_LA_LISTE.test(phrase) ? annonceDe(phrase) : null;
      const n = listesDe(zone.slice(m.index + m[0].length))[0]?.n;
      if (a !== null && n !== undefined && n !== a.n) juger(phrase, a, [n]);
    }
    return html;
  };

  const bodyHtml = zones.map(traiter).join("");
  return {
    article: corrigees.length > 0 ? { ...article, bodyHtml } : article,
    corrigees,
    signalees,
  };
}
