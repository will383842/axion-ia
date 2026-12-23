/**
 * Visuels des fiches de connaissance (liste et fiche v2027). Module PUR : aucune lecture de base, aucun composant.
 *
 * Tout ce qui est montré vient de la fiche : le texte du fait, le chiffre qu'il porte, sa source, sa date, sa famille.
 * Rien n'est réécrit : les phrases sont celles d'origine, on ne fait que les découper ou les arrêter à un mot entier.
 */
import {
  MOT_SUSPENDU,
  NOMBRE_SUSPENDU,
  positionOuvrante,
  sansFinale,
  titreAffichable,
} from "./titre-affichable";

// ============================================================
// 1. Famille visuelle
// ============================================================

export type CleFamille =
  | "reglement"
  | "chiffre"
  | "territoire"
  | "methode"
  | "formation"
  | "accompagnement"
  | "mise-en-place"
  | "site-web"
  | "repere";

export interface FamilleVisuelle {
  readonly cle: CleFamille;
  /** Libellé au singulier (pastille d'une fiche). */
  readonly libelle: string;
  /** Libellé au pluriel (rubrique d'une liste). */
  readonly pluriel: string;
  /**
   * Teinte de la charte : la feuille `connaissances-visuel.css` pose le fond et le texte (`.kv-t--<teinte>`).
   * Couples du § 5.4 de la charte, tous au-dessus de 4,5:1.
   */
  readonly teinte: string;
  /** Tracés du pictogramme : grille 24 × 24, trait de 2 px, bouts arrondis, sans remplissage (charte § 11). */
  readonly picto: ReadonlyArray<string>;
}

const FAMILLES: Readonly<Record<CleFamille, FamilleVisuelle>> = {
  // Document officiel à sceau.
  reglement: {
    cle: "reglement",
    libelle: "Règlement",
    pluriel: "Règlement",
    teinte: "mocha",
    picto: ["M6 3h8l4 4v14H6z", "M14 3v4h4", "M9 11h6", "M9 15h3", "M15.5 17.5l1 1 2-2"],
  },
  // Graphique en barres.
  chiffre: {
    cle: "chiffre",
    libelle: "Chiffre",
    pluriel: "Chiffres",
    teinte: "brique",
    picto: ["M4 20h16", "M7 20v-5", "M12 20V9", "M17 20V5"],
  },
  // Épingle de lieu (jamais de carte redessinée).
  territoire: {
    cle: "territoire",
    libelle: "Territoire",
    pluriel: "Territoires",
    teinte: "lime",
    picto: [
      "M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z",
      "M12 8.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    ],
  },
  // Liste à coches.
  methode: {
    cle: "methode",
    libelle: "Méthode",
    pluriel: "Méthodes",
    teinte: "framboise",
    picto: ["M10 6h10", "M10 12h10", "M10 18h10", "M4 6l1 1 2-2", "M4 12l1 1 2-2", "M4 18l1 1 2-2"],
  },
  // Tableau de salle sur son pied.
  formation: {
    cle: "formation",
    libelle: "Formation",
    pluriel: "Formations",
    teinte: "mandarine",
    picto: ["M3 4h18v11H3z", "M12 15v3", "M8 21l4-3 4 3", "M7 11l3-3 2 2 4-4"],
  },
  // Deux personnes côte à côte.
  accompagnement: {
    cle: "accompagnement",
    libelle: "Accompagnement",
    pluriel: "Accompagnement",
    teinte: "peche",
    picto: [
      "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M3 20a6 6 0 0 1 12 0",
      "M16 5.2a3 3 0 0 1 0 5.6",
      "M17.5 14.3A6 6 0 0 1 21 20",
    ],
  },
  // Deux étapes reliées.
  "mise-en-place": {
    cle: "mise-en-place",
    libelle: "Mise en place",
    pluriel: "Mise en place",
    teinte: "safran",
    picto: ["M4 4h6v6H4z", "M14 14h6v6h-6z", "M10 7h4a3 3 0 0 1 3 3v4", "M15 12l2 2 2-2"],
  },
  // Fenêtre de navigateur.
  "site-web": {
    cle: "site-web",
    libelle: "Site web",
    pluriel: "Sites web",
    teinte: "sable",
    picto: ["M3 5h18v14H3z", "M3 9h18", "M6 7h.01", "M9 7h.01"],
  },
  // Marque-page.
  repere: {
    cle: "repere",
    libelle: "Repère",
    pluriel: "Repères",
    teinte: "ivoire",
    picto: ["M7 3h10v18l-5-4-5 4z"],
  },
};

/** Familles dans l'ordre d'affichage par défaut (rubriques). */
export const FAMILLES_VISUELLES: ReadonlyArray<FamilleVisuelle> = Object.values(FAMILLES);

/**
 * Préfixe de famille d'une fiche importée (`kb-fact-<famille>-NNN-fr`), tel que l'écrit l'import
 * (`prisma/seeds/content-gen/seed-kb-facts.ts`) : `ai-act`, `roi-ia`, `ville`, `audit`, `form`, `ua`, `impl`, `web`.
 * `null` : la fiche n'est pas importée.
 */
export function prefixeFamille(slug: string): string | null {
  return /^kb-fact-([a-z]+(?:-[a-z]+)*)-\d+/.exec(slug)?.[1] ?? null;
}

const FAMILLE_PAR_PREFIXE: Readonly<Record<string, CleFamille>> = {
  "ai-act": "reglement",
  "roi-ia": "chiffre",
  ville: "territoire",
  audit: "methode",
  form: "formation",
  ua: "accompagnement",
  "un-a-un": "accompagnement",
  "1a1": "accompagnement",
  impl: "mise-en-place",
  web: "site-web",
  site: "site-web",
};

const FAMILLE_PAR_TYPE: Readonly<Record<string, CleFamille>> = {
  fact: "chiffre",
  roi_calculator_template: "chiffre",
  guide: "methode",
  methodology: "methode",
  implementation_playbook: "methode",
  comparison: "methode",
  automation_recipe: "mise-en-place",
  competence_boost: "formation",
};

/**
 * Famille visuelle d'une fiche. L'import range toutes ses fiches sous le même type : pour elles, la famille se lit
 * dans l'adresse. Pour les autres, elle suit le type ; à défaut, « Repère ».
 */
export function familleVisuelle(slug: string, type: string): FamilleVisuelle {
  const prefixe = type === "industry_use_case" ? prefixeFamille(slug) : null;
  if (prefixe !== null) return FAMILLES[FAMILLE_PAR_PREFIXE[prefixe] ?? "repere"];
  return FAMILLES[FAMILLE_PAR_TYPE[type] ?? "repere"];
}

// ============================================================
// 2. Texte affichable (filet sur les anciens textes de la base)
// ============================================================

/** « Axion-IA » seul : ni dans une adresse, ni déjà suivi de « .com », ni dans un mot plus long. */
const MARQUE_SEULE = /(?<![\w./@-])Axion-IA(?!\.com)(?![\w-])/g;

/** Texte visible : « Axion-IA » seul devient « Axion-IA.com ». Les adresses (`https://axion-ia.com/…`) ne bougent pas. */
export function texteAffichable(texte: string): string {
  return texte.replace(MARQUE_SEULE, "Axion-IA.com");
}

/** Même filet sur du HTML : seul le texte entre les balises change, jamais une balise ni un attribut. */
export function htmlAffichable(html: string): string {
  return html.replace(/(^|>)([^<]+)/g, (_tout, avant: string, texte: string) => {
    return `${avant}${texteAffichable(texte)}`;
  });
}

// ============================================================
// 3. Phrases du fait
// ============================================================

/** Abréviations dont le point ne finit pas une phrase. */
const ABREVIATION =
  /(?:^|[^\p{L}])(?:[Aa]rt|al|ann|cf|chap|déc|janv|févr|avr|juill?|sept|oct|nov|env|etc|ex|éd|n|no|p|pp|vs|M|MM|Mme|Mmes|Dr|Pr|St|Ste|av|bd|tél|réf|vol|fig|min|max|approx|\p{Lu})$/u;

/**
 * Découpe un texte en phrases entières, dans l'ordre et sans rien changer. Un point ne finit une phrase que suivi
 * d'une espace puis d'une majuscule, d'un guillemet ou d'un chiffre : « 2,5 » et « Axion-IA.com » restent entiers.
 * « art. 13 », « déc. 2023 », une initiale ou un point dans une parenthèse ouverte ne coupent pas.
 */
export function phrasesDuFait(texte: string): string[] {
  const propre = texte.replace(/\s+/g, " ").trim();
  if (!propre) return [];
  const phrases: string[] = [];
  let debut = 0;
  for (const m of propre.matchAll(/([.?!…]+)([»)"”]?)\s+(?=[\p{Lu}«"“\d])/gu)) {
    const finSigne = m.index + (m[1]?.length ?? 0) + (m[2]?.length ?? 0);
    const avant = propre.slice(debut, m.index);
    if (positionOuvrante(propre.slice(debut, finSigne)) >= 0) continue;
    if (m[1] === ".") {
      if (ABREVIATION.test(avant)) continue;
      // « p. 12 », « n. 3 » : un mot très court devant un chiffre est une abréviation.
      const suivant = propre[m.index + m[0].length] ?? "";
      if (/\d/.test(suivant) && /(?:^|[^\p{L}])\p{L}{1,3}$/u.test(avant)) continue;
    }
    phrases.push(propre.slice(debut, finSigne).trim());
    debut = m.index + m[0].length;
  }
  const reste = propre.slice(debut).trim();
  if (reste) phrases.push(reste);
  return phrases;
}

const LIGNE_DE_SOURCE = /^(?:sources?|r[ée]f[ée]rences?)\s*:/i;

/** Texte d'un fragment HTML : balises retirées, entités courantes décodées, espaces ramenées à une. */
function texteNu(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(?:x27|39);/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Texte du fait d'une fiche courte : son unique paragraphe, sans balises (la ligne « Source : … » ne compte pas).
 * `null` dès que le corps porte autre chose (titres, listes, tableau, plusieurs paragraphes) : il est alors rendu tel quel.
 */
export function texteDuFait(corps: string): string | null {
  if (/<(?:h[1-6]|ul|ol|table|blockquote|figure|img|pre)\b/i.test(corps)) return null;
  const paragraphes = [...corps.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => texteNu(m[1] ?? ""))
    .filter((t) => t && !LIGNE_DE_SOURCE.test(t));
  return paragraphes.length === 1 ? (paragraphes[0] ?? null) : null;
}

// ============================================================
// 4. Coupes propres : extrait, titre, description
// ============================================================

const SUSPENSION = /\s*(?:…|\.{3,})\s*$/;
const FIN_DE_PHRASE = /[.?!][»)"”]?$/;
/**
 * Longueurs auxquelles l'import coupe net, souvent au milieu d'un mot : 70 (titre de balise), 120 (titre, 119 quand
 * un point final a été retiré) et 300 (extrait). Un texte plus court est entier, même suivi de « … ».
 */
const COUPES_IMPORT: ReadonlyArray<number> = [70, 119, 120, 300];

/** Vrai si le dernier mot du texte peut être un morceau de mot. */
function finDouteuse(base: string): boolean {
  return !FIN_DE_PHRASE.test(base) && COUPES_IMPORT.includes(base.length);
}

/** Dernier mot entier sous `max` caractères (« … » compris), sans mot de liaison ni nombre laissé en suspens. */
function auDernierMot(texte: string, max: number, dernierMotDouteux: boolean): string {
  let r = texte;
  if (r.length > max - 1 || dernierMotDouteux) {
    const morceau = r.slice(0, Math.max(1, max - 1));
    // Le mot à cheval sur la limite (ou le morceau de mot final) est retiré.
    const entier = r.length > morceau.length && /\s/.test(r[morceau.length] ?? "");
    r = entier ? morceau : morceau.replace(/(?:^|\s+)\S*$/u, "");
  }
  const ouvrante = positionOuvrante(r);
  if (ouvrante >= 30) r = r.slice(0, ouvrante);
  for (let precedent = ""; precedent !== r;) {
    precedent = r;
    r = sansFinale(r);
    r = r.replace(NOMBRE_SUSPENDU, "");
    if (MOT_SUSPENDU.test(r) && /\s/.test(r)) r = r.replace(/\s+\S+$/u, "");
  }
  return r ? `${r}…` : "";
}

/**
 * Extrait prêt à l'affichage, `max` caractères au plus. Coupe à la fin de la dernière phrase qui tient ; à défaut au
 * dernier mot entier, suivi de « … ». Jamais au milieu d'un mot : un texte coupé net par l'import perd son dernier
 * morceau de mot. Aucun mot n'est ajouté.
 */
export function extraitPropre(texte: string, max: number): string {
  const brut = texte.replace(/\s+/g, " ").trim();
  const base = brut.replace(SUSPENSION, "").trim();
  if (!base) return "";
  const douteux = finDouteuse(base);
  // Entier et assez court : rendu tel quel, avec ses points de suspension s'il en porte.
  if (!douteux) {
    const entier = base === brut ? base : `${base}…`;
    if (entier.length <= max) return entier;
  }

  const phrases = phrasesDuFait(base);
  // La dernière « phrase » d'un texte coupé net n'en est pas une.
  const entieres = FIN_DE_PHRASE.test(base) ? phrases : phrases.slice(0, -1);
  let retenu = "";
  for (const p of entieres) {
    const suite = retenu ? `${retenu} ${p}` : p;
    if (suite.length > max) break;
    retenu = suite;
  }
  // Une première phrase très courte (« Oui. ») ne dit rien seule : on préfère la coupe au mot.
  if (retenu.length >= Math.min(40, max / 2)) return retenu;
  return auDernierMot(base, max, douteux) || retenu || base.slice(0, max);
}

/** Marque posée en fin de titre (« … · Axion-IA.com ») : elle est gardée telle quelle. */
const SUFFIXE_MARQUE = /\s*[·|–—-]\s*Axion-IA\.com$/;

/**
 * Titre pour la balise <title> : `max` caractères au plus, arrêté à une phrase ou à un mot entier. Le suffixe de
 * marque, s'il est déjà là, reste entier ; le reste du titre se raccourcit pour lui faire place.
 */
export function titreCourt(titre: string, max = 60): string {
  const propre = texteAffichable(titre.replace(/\s+/g, " ").trim());
  const suffixe = SUFFIXE_MARQUE.exec(propre)?.[0] ?? "";
  const corps = suffixe ? propre.slice(0, -suffixe.length) : propre;
  const place = max - suffixe.length;
  if (place < 20) return extraitPropre(propre, max);
  const court = extraitPropre(corps, place);
  // Le point final d'une phrase entière n'a pas sa place dans un titre.
  return `${court.replace(/(?<![.…])\.$/, "")}${suffixe}`;
}

/** Description pour la balise meta : `max` caractères au plus, phrase entière ou mot entier. */
export function descriptionCourte(texte: string, max = 155): string {
  return extraitPropre(texteAffichable(texte), max);
}

/** Au-delà, la première phrase d'un fait qui en compte plusieurs ne fait plus un titre : on revient au titre raccourci. */
export const TITRE_PHRASE_MAX = 170;
/** Un fait d'une seule phrase est rendu entier jusqu'à cette longueur (la longueur de l'extrait de l'import). */
export const TITRE_PHRASE_SEULE_MAX = 300;

/**
 * Titre visible de la fiche (H1). Fait d'une seule phrase : la phrase entière, sans « … ». Fait de plusieurs
 * phrases : la première, entière. Phrase trop longue, ou corps qui n'est pas un fait : le titre enregistré, ramené à
 * un mot entier par `titreAffichable`.
 */
export function titreDeFiche(titre: string, fait: string | null): string {
  const repli = texteAffichable(titreAffichable(titre));
  if (!fait) return repli;
  const debut = titre.replace(SUSPENSION, "").trim().slice(0, 40);
  // Le titre de l'import est le début du fait : sinon ce titre a été écrit à la main, il reste.
  if (!debut || !fait.startsWith(debut)) return repli;
  const phrases = phrasesDuFait(fait);
  const premiere = texteAffichable(phrases[0] ?? "");
  const max = phrases.length === 1 ? TITRE_PHRASE_SEULE_MAX : TITRE_PHRASE_MAX;
  if (!premiere || premiere.length > max) return repli;
  return premiere.replace(/(?<![.…])\.$/, "");
}

// ============================================================
// 5. Source et chiffre
// ============================================================

/** Nom d'hôte lisible d'une source (« insee.fr »), sans « www. ». `null` si l'adresse n'est pas une adresse web. */
export function domaineSource(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const hote = u.hostname.toLowerCase().replace(/^www\./, "");
    return hote.includes(".") ? hote : null;
  } catch {
    return null;
  }
}

/**
 * Nom court d'une source pour le pied d'une tuile : l'organisme placé avant le tiret (« INSEE — Recensement 2021 »
 * donne « INSEE ») ; à défaut le libellé, arrêté à un mot entier.
 */
export function nomCourtSource(libelle: string): string {
  const propre = texteAffichable(libelle.replace(/\s+/g, " ").trim());
  const organisme = propre.split(/\s[—–-]\s/)[0]?.trim() ?? "";
  return organisme.length >= 2 && organisme.length <= 60 ? organisme : extraitPropre(propre, 60);
}

/** Valeur d'un chiffre-clé en pourcentage (« 18 % », « 2,5 % »), bornée de 0 à 100. `null` pour tout autre chiffre. */
export function pourcentageDuChiffre(valeur: string): number | null {
  const m = /^(\d{1,3}(?:[.,]\d+)?)\s?%$/.exec(valeur.trim());
  if (!m?.[1]) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/** Phrase du texte qui porte le chiffre (légende du grand chiffre) ; à défaut la première. */
export function phrasePorteuse(texte: string, valeur: string): string {
  const phrases = phrasesDuFait(texte);
  const nombre = /\d[\d\s.,\u00a0\u202f]*/.exec(valeur)?.[0].trim() ?? valeur;
  return phrases.find((p) => p.includes(nombre)) ?? phrases[0] ?? texte;
}

/** Vrai si l'extrait répète le titre (cas des fiches importées : le titre est le début de l'extrait). */
export function extraitRepeteTitre(titre: string, extrait: string | null): boolean {
  const debut = titre.replace(SUSPENSION, "").trim().slice(0, 24).toLowerCase();
  return Boolean(extrait && debut && extrait.trim().toLowerCase().startsWith(debut));
}
