/**
 * Visuels et textes d'affichage des fiches de connaissance (liste et fiche v2027). Fonctions PURES, sans accès base.
 *
 * Règle : rien n'est inventé. Tout vient de la fiche (texte du fait, chiffre extrait, source, famille). Les phrases
 * rendues sont celles d'origine : on choisit où couper, on ne réécrit jamais.
 */
import { MOT_SUSPENDU, NOMBRE_SUSPENDU, positionOuvrante, sansFinale } from "./titre-affichable";
import { titreAffichable } from "./titre-affichable";

// ============================================================
// 1. Familles visuelles
// ============================================================

export const CLES_FAMILLE = [
  "reglement",
  "chiffre",
  "territoire",
  "audit",
  "formation",
  "accompagnement",
  "mise-en-place",
  "site-web",
  "methode",
  "repere",
] as const;

export type CleFamille = (typeof CLES_FAMILLE)[number];

export interface FamilleVisuelle {
  readonly cle: CleFamille;
  /** Libellé au singulier (pastille d'une fiche). */
  readonly libelle: string;
  /** Libellé au pluriel (rubrique et bandeau de groupe). */
  readonly pluriel: string;
  /** Ancre stable de la rubrique dans la liste : `#famille-<cle>`. */
  readonly ancre: string;
  /**
   * Teinte : la feuille `connaissances-visuel.css` pose la paire fond / pictogramme de la charte sur `.kv-t--<cle>`
   * (couples du § 5.4, contraste 3:1 au moins pour le pictogramme, texte courant toujours en `--color-fg`).
   */
  readonly teinte: CleFamille;
  /** Tracé du pictogramme : grille 24 × 24, trait de 2 px, bouts ronds, sans remplissage (charte § 11). */
  readonly picto: string;
}

const FAMILLES: Readonly<Record<CleFamille, Omit<FamilleVisuelle, "cle" | "ancre" | "teinte">>> = {
  // Document officiel et ses lignes.
  reglement: {
    libelle: "Règlement",
    pluriel: "Règlement",
    picto: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  },
  // Graphique en barres.
  chiffre: {
    libelle: "Chiffre",
    pluriel: "Chiffres",
    picto: "M4 20h16M7 20v-6M12 20V6M17 20v-9",
  },
  // Épingle de lieu (jamais de carte redessinée).
  territoire: {
    libelle: "Territoire",
    pluriel: "Territoires",
    picto:
      "M12 21s-6-5.6-6-10.5a6 6 0 1 1 12 0C18 15.4 12 21 12 21zM12 12.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  },
  // Loupe et coche.
  audit: {
    libelle: "Audit IA",
    pluriel: "Audit IA",
    picto: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4M8.5 11l2 2 3.5-4",
  },
  // Tableau de salle de formation.
  formation: {
    libelle: "Formation",
    pluriel: "Formations",
    picto: "M3 4h18M5 4v11h14V4M12 15v3M8 21l4-3 4 3M9 9h6",
  },
  // Deux personnes.
  accompagnement: {
    libelle: "Accompagnement",
    pluriel: "Accompagnement",
    picto:
      "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M17.5 14.5a5 5 0 0 1 3.5 5",
  },
  // Réglages.
  "mise-en-place": {
    libelle: "Mise en place",
    pluriel: "Mise en place",
    picto:
      "M4 7h10M18 7h2M4 17h2M10 17h10M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  },
  // Fenêtre de navigateur.
  "site-web": {
    libelle: "Site web",
    pluriel: "Sites web",
    picto: "M3 5h18v14H3zM3 9h18M6.5 7h.01M9.5 7h.01",
  },
  // Liste à coches.
  methode: {
    libelle: "Méthode",
    pluriel: "Méthodes",
    picto: "M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9",
  },
  // Signet.
  repere: {
    libelle: "Repère",
    pluriel: "Repères",
    picto: "M7 3h10v18l-5-4-5 4z",
  },
};

/**
 * Préfixe de l'identifiant d'un fait importé (`kb-fact-<préfixe>-NNN`, cf. `src/server/content-gen/kb/*.ts`) → famille.
 * Un préfixe inconnu reste un repère.
 */
const FAMILLE_PAR_PREFIXE: Readonly<Record<string, CleFamille>> = {
  "ai-act": "reglement",
  "roi-ia": "chiffre",
  ville: "territoire",
  audit: "audit",
  form: "formation",
  ua: "accompagnement",
  "un-a-un": "accompagnement",
  "1a1": "accompagnement",
  impl: "mise-en-place",
  web: "site-web",
  site: "site-web",
};

/** Fiches non importées : leur type dit leur nature. Type absent d'ici : repère. */
const FAMILLE_PAR_TYPE: Readonly<Record<string, CleFamille>> = {
  fact: "chiffre",
  roi_calculator_template: "chiffre",
  methodology: "methode",
  implementation_playbook: "methode",
  guide: "methode",
  automation_recipe: "methode",
  competence_boost: "formation",
};

/** Préfixe de famille d'une fiche importée (`ai-act`, `ville`…), ou `null` si le slug n'est pas celui d'un fait. */
export function prefixeFait(slug: string): string | null {
  return /^kb-fact-([a-z0-9]+(?:-[a-z]+[a-z0-9]*)*)-\d+/.exec(slug)?.[1] ?? null;
}

/** Vrai pour une fiche issue de l'import des faits : sa date de publication est la date de vérification du fait. */
export function estFaitImporte(slug: string): boolean {
  return prefixeFait(slug) !== null;
}

function famille(cle: CleFamille): FamilleVisuelle {
  return { cle, ancre: `famille-${cle}`, teinte: cle, ...FAMILLES[cle] };
}

/** Famille visuelle d'une fiche : par préfixe de slug pour les faits importés, par type sinon. */
export function familleVisuelle(slug: string, type: string): FamilleVisuelle {
  const prefixe = prefixeFait(slug);
  if (prefixe !== null) return famille(FAMILLE_PAR_PREFIXE[prefixe] ?? "repere");
  return famille(FAMILLE_PAR_TYPE[type] ?? "repere");
}

/** Famille par sa clé (bandeaux de groupe). */
export function familleParCle(cle: CleFamille): FamilleVisuelle {
  return famille(cle);
}

// ============================================================
// 2. Phrases, extraits, titres
// ============================================================

/** Abréviations dont le point ne finit pas une phrase (« art. 13 », « déc. 2023 », « cf. annexe »). */
const ABREVIATIONS: ReadonlySet<string> = new Set([
  "art",
  "al",
  "cf",
  "ex",
  "env",
  "p",
  "pp",
  "n",
  "no",
  "m",
  "mm",
  "mme",
  "dr",
  "st",
  "vs",
  "janv",
  "févr",
  "fevr",
  "avr",
  "juill",
  "sept",
  "oct",
  "nov",
  "déc",
  "dec",
  "min",
  "max",
  "éd",
  "vol",
  "réf",
  "ref",
  "tél",
  "av",
  "bd",
  "chap",
  "fig",
  "ann",
  "obs",
]);

const espaces = (t: string): string => t.replace(/[\s\u00a0\u202f]+/g, " ").trim();

/** Vrai si le texte finit sur une fin de phrase (éventuellement refermée par un guillemet ou une parenthèse). */
function finitUnePhrase(t: string): boolean {
  if (!/[.?!…][»”")\]]?$/u.test(t)) return false;
  const mot = /([\p{L}°]+)\.$/u.exec(t)?.[1] ?? "";
  return !ABREVIATIONS.has(mot.toLowerCase());
}

/**
 * Découpe un fait en phrases ENTIÈRES, sans rien réécrire. Une phrase finit par « . ? ! … » suivi d'une espace et
 * d'une majuscule, d'un chiffre ou d'un guillemet ouvrant. Ne coupe ni « art. 13 », ni « 2,5 », ni « Axion-IA.com »,
 * ni à l'intérieur d'une parenthèse ou d'une citation restée ouverte.
 */
export function phrasesDuFait(texte: string): string[] {
  const t = espaces(texte);
  if (t === "") return [];
  const phrases: string[] = [];
  let debut = 0;
  for (const m of t.matchAll(/[.?!…]+[»”")\]]?(?=\s)/gu)) {
    const fin = m.index + m[0].length;
    if (!/^\s+[\p{Lu}«“"(\d]/u.test(t.slice(fin))) continue;
    const morceau = t.slice(debut, fin);
    if (m[0].startsWith(".") && !m[0].startsWith("..")) {
      const avant = t.slice(debut, m.index);
      const mot = /([\p{L}°]+)$/u.exec(avant)?.[1] ?? "";
      if (ABREVIATIONS.has(mot.toLowerCase())) continue;
      // Initiale (« J. Dupont ») ou numéro de liste (« 1. Cadrer ») : pas une fin de phrase.
      if (/(?:^|[\s(])\p{Lu}$/u.test(avant) || /^\s*\d{1,2}$/.test(avant)) continue;
    }
    if (positionOuvrante(morceau) >= 0) continue;
    phrases.push(morceau.trim());
    debut = fin;
  }
  const reste = t.slice(debut).trim();
  if (reste !== "") phrases.push(reste);
  return phrases;
}

/** En deçà, une phrase seule ne fait pas un extrait (« En 2025. ») : on préfère couper au mot. */
const EXTRAIT_MIN = 40;

/** Coupe au dernier mot entier, sans mot de liaison ni nombre en suspens, puis « … ». */
function coupeAuMot(t: string, max: number, dernierMotDouteux: boolean): string {
  let r = t;
  if (r.length > max - 1) {
    // Le mot à cheval sur la limite est retiré en entier.
    const entier = /\s/.test(r[max - 1] ?? " ");
    r = r.slice(0, max - 1);
    if (!entier) r = r.replace(/(?:^|\s+)\S*$/u, "");
  } else if (dernierMotDouteux) {
    // Texte déjà coupé en amont (import à 300 caractères) : son dernier mot peut être un demi-mot.
    r = r.replace(/(?:^|\s+)\S*$/u, "");
  }
  const ouvrante = positionOuvrante(r);
  if (ouvrante >= 0) r = r.slice(0, ouvrante);
  for (let precedent = ""; precedent !== r;) {
    precedent = r;
    r = sansFinale(r);
    r = r.replace(NOMBRE_SUSPENDU, "");
    if (MOT_SUSPENDU.test(r) && /\s/.test(r)) r = r.replace(/\s+\S+$/u, "");
  }
  return r === "" ? "" : `${r}…`;
}

/**
 * Extrait prêt à l'affichage, `max` caractères au plus : le texte entier s'il tient et finit une phrase ; sinon les
 * premières phrases entières ; sinon le dernier mot entier suivi de « … ». Jamais de mot coupé.
 */
export function extraitPropre(texte: string, max: number): string {
  const t = espaces(texte).replace(/\s*(?:…|\.{3,})$/u, (fin) => (fin.trim() === "…" ? "…" : fin));
  if (t === "") return "";
  const marqueCoupe = /(?:…|\.{3,})$/u.test(t);
  const base = marqueCoupe ? t.replace(/\s*(?:…|\.{3,})$/u, "") : t;
  const complet = !marqueCoupe && finitUnePhrase(base);
  if (complet && base.length <= max) return base;

  const phrases = phrasesDuFait(base);
  let retenu = "";
  for (const [i, p] of phrases.entries()) {
    const derniere = i === phrases.length - 1;
    // La dernière phrase d'un texte coupé n'est pas une phrase : c'est un morceau.
    if (derniere && !complet) break;
    if (!finitUnePhrase(p)) break;
    const suite = retenu === "" ? p : `${retenu} ${p}`;
    if (suite.length > max) break;
    retenu = suite;
  }
  if (retenu.length >= EXTRAIT_MIN) return retenu;
  return coupeAuMot(base, max, !complet) || retenu || base.slice(0, max);
}

const COUPE = /\s*(?:…|\.{3,})\s*$/u;

/** En deçà, un titre raccourci ne dit plus rien (« ISO/IEC 23894:2023… »). */
const TITRE_COURT_MIN = 25;

/** Titre pour la balise `<title>` : `max` caractères au plus, phrase ou mot entier. */
export function titreCourt(titre: string, max = 60): string {
  const propre = espaces(titre);
  const tronque = COUPE.test(propre);
  const base = propre.replace(COUPE, "").trim();
  if (!tronque && base.length <= max) return base;
  const premiere = phrasesDuFait(base)[0] ?? "";
  // Une première phrase entière qui tient : on la rend sans son point final (un titre n'en porte pas).
  if (premiere !== base && finitUnePhrase(premiere)) {
    const sansPoint = premiere.replace(/\.$/u, "");
    if (sansPoint.length <= max && sansPoint.length >= 20) return sansPoint;
  }
  const coupe = coupeAuMot(base, max, tronque);
  if (coupe.length >= TITRE_COURT_MIN) return coupe;
  // Coupe trop courte (parenthèse ouverte dès le début) : dernier mot entier, sans autre règle.
  const mots = sansFinale(base.slice(0, max - 1).replace(/(?:^|\s+)\S*$/u, ""));
  return mots.length >= TITRE_COURT_MIN ? `${mots}…` : coupe || base.slice(0, max);
}

/** Description pour la balise meta : `max` caractères au plus, phrase ou mot entier. */
export function descriptionCourte(texte: string, max = 155): string {
  return extraitPropre(texte, max);
}

// ============================================================
// 3. Source
// ============================================================

/** Nom d'hôte lisible d'une source (sans « www. ») ; `null` si l'adresse n'est pas une adresse web valide. */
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

/** Nom court d'une source pour le pied d'une tuile : l'organisme, avant le détail (« EUR-Lex — Règlement… »). */
export function nomCourtSource(nom: string, max = 42): string {
  const t = espaces(nom);
  const court = (t.split(/\s[—–-]\s|\s?[,(:]/u)[0] ?? t).trim();
  const retenu = court.length >= 2 ? court : t;
  return retenu.length <= max ? retenu : coupeAuMot(retenu, max, false) || retenu.slice(0, max);
}

// ============================================================
// 4. Filet d'affichage du nom de marque
// ============================================================

const MARQUE_SEULE = /(?<![\p{L}\d/@.-])Axion-IA(?!\.com)(?![\p{L}\d-])/gu;

/**
 * Texte VISIBLE : « Axion-IA » seul devient « Axion-IA.com ». À n'appliquer qu'à du texte, jamais à une adresse ni à
 * un attribut (la base garde d'anciens textes ; elle sera réimportée à part).
 */
export function texteAffichable(texte: string): string {
  return texte.replace(MARQUE_SEULE, "Axion-IA.com");
}

/** Même filet sur un fragment HTML : seuls les nœuds de texte changent, ni les balises ni leurs attributs. */
export function htmlAffichable(html: string): string {
  return html.replace(/(<[^>]*>)|([^<]+)/g, (_tout, balise: string | undefined, texte: string) =>
    balise !== undefined ? balise : texteAffichable(texte),
  );
}

// ============================================================
// 5. Fiche : fait d'origine, H1, « En bref », points clés, jauge
// ============================================================

const ENTITES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&nbsp;": " ",
  "&#39;": "'",
  "&#x27;": "'",
  "&quot;": '"',
  "&lt;": "<",
  "&gt;": ">",
};

const decoder = (t: string): string =>
  t.replace(/&(?:amp|nbsp|#39|#x27|quot|lt|gt);/g, (e) => ENTITES[e] ?? e);

/** Vraie balise HTML (ouvrante ou fermante). « < 250 salariés », « <5 % » ou « <12 mois » n'en sont pas. */
const BALISE = /<\/?[a-zA-Z][^>]*>/g;

/**
 * Texte du fait d'une fiche « simple » : un seul paragraphe de texte, suivi au plus d'un paragraphe « Source : … »
 * (forme écrite par l'import). `null` pour un corps riche (titres, listes, liens dans le texte) : il est alors rendu
 * tel quel, sans redécoupage.
 *
 * L'import écrit le fait sans l'échapper : un « < » de texte (« (< 250 salariés) », « <5 % », « <12 mois ») n'est pas
 * une balise. On prend donc le contenu du premier `<p>` jusqu'à son `</p>`, on n'en retire que les vraies balises de
 * mise en forme, puis on décode les entités. Un lien dans le paragraphe garde le corps riche : le retirer perdrait
 * son adresse.
 */
export function faitDuCorps(corps: string): string | null {
  const m = /^\s*<p(?:\s[^<>]*)?>([\s\S]*?)<\/p>\s*([\s\S]*)$/i.exec(corps);
  if (!m) return null;
  const interieur = m[1] ?? "";
  if (/<(?:a|img|ul|ol|li|h[1-6]|table|blockquote|pre|p|div)\b/i.test(interieur)) return null;
  const suite = (m[2] ?? "").trim();
  if (suite !== "") {
    const unSeul = /^<p(?:\s[^<>]*)?>([\s\S]*)<\/p>$/i.exec(suite);
    if (!unSeul || /<\/p>/i.test(unSeul[1] ?? "")) return null;
    const texte = espaces((unSeul[1] ?? "").replace(BALISE, ""));
    if (!/^(?:sources?|r[ée]f[ée]rences?)\s*:/i.test(texte)) return null;
  }
  const fait = espaces(decoder(interieur.replace(/<br\s*\/?>/gi, " ").replace(BALISE, "")));
  return fait === "" ? null : fait;
}

/** Longueur la plus grande du titre de page d'une fiche (la même borne que `headline` du JSON-LD). */
export const H1_MAX = 110;
/** En deçà, le début d'une phrase ne fait pas un titre : on ne coupe pas à une articulation aussi proche. */
const H1_ARTICULATION_MIN = 40;

/** Articulation d'une phrase : « : », « ; » ou un tiret long, suivis d'une espace (jamais « 14:30 » ni « 23894:2023 »). */
const ARTICULATION = /\s*(?:[:;]|(?<=\s)[—–])(?=\s)/gu;

/** Début d'une phrase trop longue pour un titre : jusqu'à sa première articulation, à défaut au dernier mot entier. */
function debutDePhrase(phrase: string, max: number): string {
  for (const m of phrase.matchAll(ARTICULATION)) {
    const avant = phrase.slice(0, m.index).trimEnd();
    if (avant.length > max) break;
    if (avant.length < H1_ARTICULATION_MIN) continue;
    // Ni parenthèse restée ouverte, ni mot de liaison en suspens : l'articulation suivante, ou la coupe au mot.
    if (positionOuvrante(avant) >= 0 || MOT_SUSPENDU.test(avant)) continue;
    return sansFinale(avant);
  }
  return coupeAuMot(phrase, max, false);
}

/**
 * Titre de page d'une fiche, `max` caractères au plus. Titre enregistré non coupé : rendu tel quel. Titre coupé par
 * l'import : la première phrase du fait, entière et sans son point quand elle tient dans `max` ; plus longue, son
 * début jusqu'à la première articulation (« : », « — », « ; ») située entre 40 et `max` caractères, à défaut jusqu'au
 * dernier mot entier suivi de « … ». Sans fait : le titre raccourci proprement (`titreAffichable`).
 *
 * « En bref » garde la phrase entière (la réponse citable) : le titre long ne la répète donc plus mot pour mot.
 * `fait` peut être le résumé (les 300 premiers caractères du fait) : seuls ses `max` premiers caractères comptent,
 * la liste et la fiche rendent donc le même titre.
 */
export function titreDeFiche(titre: string, fait: string | null, max = H1_MAX): string {
  const propre = titre.trim();
  if (!COUPE.test(propre)) return titre;
  const base = espaces(propre.replace(COUPE, ""));
  if (fait && base.length >= 10 && espaces(fait).startsWith(base.slice(0, 60))) {
    const premiere = phrasesDuFait(fait)[0] ?? "";
    if (premiere.length > max) {
      const debut = debutDePhrase(premiere, max);
      if (debut !== "") return debut;
    } else if (finitUnePhrase(premiere)) {
      return premiere.replace(/\.$/u, "");
    }
  }
  return titreAffichable(titre);
}

/**
 * Nom d'une fiche, le même partout : H1 de la fiche, fil d'Ariane (BreadcrumbList), `ItemList.name` et
 * `hasPart.headline` des listes. Calculé du titre et du résumé, les deux seules données que la liste connaît.
 */
export function nomDeFiche(titre: string, resume: string | null): string {
  return texteAffichable(titreDeFiche(titre, resume));
}

/**
 * Répartition du fait entre « En bref » (1 à 2 phrases d'origine) et « Les points clés » (les phrases suivantes,
 * 2 au moins, sinon aucune). Chaque phrase du fait apparaît UNE fois : le paragraphe d'origine est entier, sans doublon.
 */
export function blocsDuFait(fait: string): { enBref: string[]; points: string[] } {
  const phrases = phrasesDuFait(fait);
  if (phrases.length <= 2) return { enBref: phrases, points: [] };
  const nBref = phrases.length === 3 ? 1 : 2;
  return { enBref: phrases.slice(0, nBref), points: phrases.slice(nBref) };
}

/** Valeur d'un pourcentage affiché (« 19 % », « 2,5 % ») pour la jauge : entre 0 et 100, sinon `null` (pas de jauge). */
export function pourcentage(valeur: string): number | null {
  const m = /^(\d{1,3}(?:[.,]\d+)?)\s?%$/u.exec(valeur.trim());
  if (!m) return null;
  const n = Number((m[1] ?? "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/**
 * Légende du grand chiffre : la phrase d'origine qui porte le chiffre, coupée proprement. `null` si elle est introuvable.
 */
export function legendeChiffre(texte: string, valeur: string, max = 150): string | null {
  const nombre = /\d[\d\s.,\u00a0\u202f]*/u.exec(valeur)?.[0].trim() ?? "";
  if (nombre === "") return null;
  const phrases = phrasesDuFait(texte);
  const porteuse = phrases.find((p) => p.includes(nombre));
  if (!porteuse) return null;
  // Dernière phrase d'un texte coupé : `extraitPropre` retire le demi-mot final.
  return extraitPropre(porteuse, max) || null;
}
