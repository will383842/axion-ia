/**
 * Hauteur du texte RÉSERVÉE avant l'arrivée de la police (pages d'image, CLS).
 *
 * Le texte s'affiche tout de suite dans la police de repli, puis dans Manrope. Les deux n'ont pas les mêmes largeurs de
 * lettres : le titre pouvait passer de 2 à 3 lignes, et tout ce qui suit descendait (CLS jusqu'à 0,13). On calcule donc
 * ici, sur le serveur, le nombre de lignes du rendu FINAL, avec les vraies largeurs de lettres
 * (`scripts/image-bank/mesurer-polices.py`), et la page réserve cette hauteur (`min-height: Nlh`) dès le premier
 * affichage. Rien n'est caché, aucun octet de police en plus, aucun JavaScript.
 *
 * Nom de marque : dans un `<span>` insécable, il coupait la phrase en morceaux, et le navigateur comptait comme un saut
 * chaque morceau qui changeait de ligne. Ces textes sont donc écrits d'un seul tenant ; c'est leur largeur, calculée
 * ici, qui évite de couper « Axion-IA.com » en fin de ligne (charte § 0) et de laisser un mot seul à la fin.
 *
 * Tout dépend d'une seule largeur : celle de `.gf-page` (conteneur `fiche`), barre de défilement déduite. Les tailles
 * ci-dessous reprennent `galerie-fiche.css` et `socle-2027.css` (un test compare). La police de repli de la page est
 * réglée un peu plus étroite que Manrope, pour ne pas prendre plus de lignes que la réserve.
 */
import mesures from "./chasses-polices.json";
import { decouperInsecables } from "./typographie";

type Face = keyof typeof mesures.faces;

/** Morceau de texte d'un même style. Longueurs en cadratins. */
export interface Morceau {
  texte: string;
  face: Face;
  espacement?: number;
  marge?: number;
  /** Marque ou « start-up » : le navigateur peut couper après le trait d'union, on ne le veut pas. */
  insecable?: boolean;
  /** Mot d'accent : `white-space: nowrap` dans la feuille. */
  bloque?: boolean;
}

interface TableFace {
  chasses: Record<string, number>;
  approches: Map<string, number>;
}

/** `size-adjust` des polices de repli : titre (`galerie-fiche.css`) et mot d'accent (`globals.css`). */
export const ECHELLES: Partial<Record<Face, number>> = { repliGras: 0.985, repliItalique: 1.1167 };

const TABLES = new Map<Face, TableFace>();

function table(face: Face): TableFace {
  const deja = TABLES.get(face);
  if (deja) return deja;
  const { chasses, approches } = mesures.faces[face];
  const paires = new Map<string, number>();
  const echelle = ECHELLES[face] ?? 1;
  for (const [gauche, lots] of Object.entries(approches))
    for (const [ecart, droites] of Object.entries(lots as Record<string, string>))
      for (const droite of droites) paires.set(gauche + droite, Number(ecart) * echelle);
  const t = {
    chasses: Object.fromEntries(Object.entries(chasses).map(([c, l]) => [c, l * echelle])),
    approches: paires,
  };
  TABLES.set(face, t);
  return t;
}

/** Ce qui tient entre deux coupures possibles, en cadratins depuis le début du texte (espace final exclue). */
interface Mot {
  debut: number;
  fin: number;
  /** La coupure qui suit tomberait dans un nom insécable. */
  soude: boolean;
}

/** Coupures possibles hors espace : après un trait d'union entre deux lettres, une barre ou un tiret. */
function coupeApres(texte: string, i: number): boolean {
  const c = texte[i]!;
  const suivant = texte[i + 1] ?? "";
  if (c === "-") return /\p{L}/u.test(texte[i - 1] ?? "") && /\p{L}/u.test(suivant);
  return /[/–—]/.test(c) && /[\p{L}\p{N}]/u.test(suivant);
}

export function mots(morceaux: ReadonlyArray<Morceau>): Mot[] {
  const liste: Mot[] = [];
  let x = 0;
  let debut: number | null = null;
  let fin = 0;
  const clore = (soude = false) => {
    if (debut !== null) liste.push({ debut, fin, soude });
    debut = null;
  };
  morceaux.forEach((m, rang) => {
    // L'approche entre deux lettres joue aussi d'un morceau à l'autre (« d'Axion-IA.com »), dans une même police.
    const voisin = morceaux[rang + 1];
    const ensuite = voisin && voisin.face === m.face ? (voisin.texte[0] ?? "") : "";
    const { chasses, approches } = table(m.face);
    const texte = m.texte.replace(/[ \t\r\n]+/g, " ");
    x += m.marge ?? 0;
    for (let i = 0; i < texte.length; i++) {
      const c = texte[i]!;
      const approche = (approches.get(c + (texte[i + 1] ?? ensuite)) ?? 0) / 1000;
      const large = (chasses[c] ?? 600) / 1000 + approche + (m.espacement ?? 0);
      if (c === " " && !m.bloque) {
        clore();
        x += large;
        continue;
      }
      debut ??= x;
      x += large;
      // En fin de ligne, l'approche avec la lettre suivante n'existe plus.
      fin = x - approche;
      if (!m.bloque && coupeApres(texte, i)) clore(m.insecable);
    }
  });
  clore();
  return liste;
}

/** Marge d'arrondi : dans le doute (texte au bord exact de la ligne), on réserve une ligne de moins, jamais une de trop. */
const TOLERANCE = 1.0005;

interface Composition {
  lignes: number;
  /** Rang du premier mot de chaque ligne, sauf la première. */
  coupes: number[];
  /** Une ligne finit au milieu d'un nom insécable ; `evitable` si ce nom peut passer entier à la ligne suivante. */
  coupe: boolean;
  evitable: boolean;
  /** Plus petite largeur à laquelle les mêmes lignes changeraient. */
  seuil: number;
  derniere: number;
  plusLongue: number;
}

/** Remplit les lignes une à une, comme le navigateur. */
function composer(liste: ReadonlyArray<Mot>, largeur: number): Composition {
  const c = {
    lignes: 1,
    coupes: [] as number[],
    coupe: false,
    evitable: false,
    seuil: Infinity,
    derniere: 0,
    plusLongue: 0,
  };
  let debut = liste[0]?.debut ?? 0;
  liste.forEach((mot, i) => {
    const avant = liste[i - 1];
    if (avant && mot.fin - debut > largeur && mot.debut !== debut) {
      const evitable = avant.soude && avant.debut !== debut;
      c.coupe ||= avant.soude;
      c.evitable ||= evitable;
      c.seuil = Math.min(c.seuil, (evitable ? avant : mot).fin - debut);
      c.lignes++;
      c.coupes.push(i);
      debut = mot.debut;
    }
    c.derniere = mot.fin - debut;
    c.plusLongue = Math.max(c.plusLongue, c.derniere);
  });
  return c;
}

/** Nombre de lignes (`text-wrap` déplace des mots, il ne change pas ce nombre). */
export function compterLignes(liste: ReadonlyArray<Mot>, largeur: number): number {
  return liste.length === 0 ? 0 : composer(liste, largeur * TOLERANCE).lignes;
}

const RETRAIT = 0.06;
/** Juste assez moins large pour que la ligne la plus longue change. */
const PAS = 0.001;
/** Largeur donnée au texte : sa plus longue ligne, plus ce jeu. Réglé avec la police de repli (voir `galerie-fiche.css`). */
const AISANCE = 1.015;
/** Une dernière ligne plus courte que ce quart de la largeur laisse un mot seul. */
const MOT_SEUL = 0.25;

/**
 * Lignes d'un texte, et largeur à lui donner en cadratins (`null` : la normale) : juste celle de sa plus longue ligne,
 * pour que la police de repli coupe aux mêmes endroits. Un nom insécable n'est jamais coupé, un mot jamais laissé seul à
 * la fin ; `equilibrer` (titre) : lignes de longueurs proches.
 * `repli` : le même texte dans la police de repli. On garde alors, si elle existe, une largeur où les deux polices coupent
 * exactement aux mêmes mots : le mot d'accent du titre ne change plus de place.
 */
export function placer(
  liste: ReadonlyArray<Mot>,
  largeur: number,
  equilibrer: boolean,
  repli?: ReadonlyArray<Mot>,
): { lignes: number; largeur: number | null } {
  const tenir = (c: Composition) =>
    Math.min(c.plusLongue * AISANCE, Math.max(c.seuil - RETRAIT, (c.plusLongue + c.seuil) / 2));
  /** Pas de mot seul à la fin, et des lignes qui ne tiennent pas à un cheveu près (arrondis du navigateur). */
  const bonne = (c: Composition) =>
    c.derniere >= MOT_SEUL * Math.min(largeur, c.seuil) && c.seuil - c.plusLongue > RETRAIT;
  // Dans le doute, un mot au bord exact de la ligne passe à la suivante : la largeur fixée le confirme.
  let c = composer(liste, largeur * 0.998);
  for (let essai = 0; c.evitable && essai < 20; essai++) c = composer(liste, c.seuil - PAS);
  const { lignes } = c;
  if (lignes < 2) return { lignes, largeur: null };
  let retenue = tenir(c);
  for (let essai = 0; essai < 40 && (equilibrer || !bonne(c)); essai++) {
    c = composer(liste, c.plusLongue - PAS);
    if (c.lignes !== lignes) break;
    if (!c.coupe && bonne(c)) retenue = tenir(c);
  }
  const accord = repli && accorder(liste, repli, largeur, lignes);
  if (accord) return { lignes, largeur: accord };
  return { lignes, largeur: retenue < largeur ? retenue : null };
}

/** Jeu visé autour des lignes accordées, en cadratins : environ 9 px au téléphone. */
export const JEU_ACCORD = 0.3;

/**
 * Plus petite largeur, donc la mieux équilibrée, où les deux polices coupent aux mêmes mots, sans couper la marque.
 * À défaut, où la dernière ligne, celle du mot d'accent, commence au même mot.
 * Les mots de chaque ligne étant choisis, la largeur s'éloigne du bord : à 0,02 cadratin près (0,6 px), un navigateur qui
 * mesure le texte un rien plus large passait le titre de 3 à 4 lignes, et le bouton glissait sous le bandeau cookies.
 */
function accorder(
  liste: ReadonlyArray<Mot>,
  repli: ReadonlyArray<Mot>,
  largeur: number,
  lignes: number,
): number | null {
  // Départ indépendant de la largeur de page : la même réponse sert à tous les écrans qui ont autant de lignes.
  const total = (liste.at(-1)?.fin ?? 0) - (liste[0]?.debut ?? 0);
  let defaut: number | null = null;
  for (let l = (total / lignes) * 0.95; l < largeur * 0.998; l += 0.02) {
    const c = composer(liste, l);
    if (c.lignes !== lignes || c.coupe || l < c.plusLongue + 0.02 || l > c.seuil - 0.02) continue;
    const r = composer(repli, l);
    if (r.lignes !== lignes || l < r.plusLongue + 0.02 || l > r.seuil - 0.02) continue;
    // Entre `bas` et `haut`, les deux polices gardent exactement ces lignes : seule la marge change.
    const bas = Math.max(c.plusLongue, r.plusLongue);
    const haut = Math.min(c.seuil, r.seuil, largeur * 0.998);
    const aise = Math.max(l, Math.min(bas + JEU_ACCORD, (bas + haut) / 2));
    if (r.coupes.join() === c.coupes.join()) return aise;
    if (r.coupes.at(-1) === c.coupes.at(-1)) defaut ??= aise;
  }
  return defaut;
}

function marqueCoupee(liste: ReadonlyArray<Mot>, largeur: number): boolean {
  return [0.998, 1.002].some((k) => composer(liste, largeur * k).evitable);
}

const borner = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Les seuils de la feuille (`@media`) comptent la barre de défilement, la largeur de la page non : un écran de 1 280 px
 * sous Windows laisse 1 265 px à la page. On se cale donc 17 px plus bas ; aucun écran courant ne tombe dans cet écart.
 */
const seuil = (ecran: number) => ecran - 17;
const ORDINATEUR = seuil(1024);
const PAGE_MIN = 320;
/** Petit téléphone : requête de conteneur de la feuille, donc la largeur de la page, sans marge de barre. */
const PETIT = 380;
/** Au-delà, plus aucune taille ne change. */
const PAGE_MAX = 1660;

/** Mise en page de `.gf-page` selon sa largeur, en pixels (racine à 16 px). */
export function geometrie(page: number) {
  const bord = page < seuil(768) ? 16 : page < seuil(1280) ? 32 : 48;
  const cadre = page < seuil(1280) ? 1320 : page < seuil(1600) ? 1400 : 1520;
  const utile = Math.min(page, cadre) - 2 * bord;
  const ordinateur = page >= ORDINATEUR;
  return {
    colonne: ordinateur ? (utile - borner(48, page * 0.045, 72)) / 2.25 : utile,
    titre: ordinateur
      ? borner(38, 14.4 + page * 0.023, 52)
      : page < PETIT
        ? 28
        : borner(30, 19.2 + page * 0.029, 40),
    bref: ordinateur ? 21 : page < PETIT ? 17 : 19,
  };
}

/** Largeurs maximales des textes, en cadratins : 46 et 60 chiffres « 0 » de Manrope 500 et 400. */
export const LARGEUR_BREF = 28.8;
export const LARGEUR_PARAGRAPHE = 36.6;
const TEXTE_COURANT = 18;
/** Bloc replié (téléphone, tablette) : un pixel de bord et 16 de marge de chaque côté. */
const BORDS_PLI = 34;

const enMorceaux = (texte: string, face: Face, espacement = 0): Morceau[] =>
  decouperInsecables(texte).map((m) => ({ ...m, face, espacement }));

/** Règles d'un texte : ce qui change, à la largeur de page où cela change. */
function regles(
  selecteur: string,
  depart: number,
  regle: (page: number) => string,
  avant = "min-height:1lh",
): string {
  let css = "";
  for (let page = depart; page <= PAGE_MAX; page++) {
    const r = regle(page);
    if (r === avant) continue;
    css += `@container fiche (min-width:${page}px){${selecteur}{${r}}}`;
    avant = r;
  }
  return css;
}

/** Hauteur et largeur fixées, à la place de `text-wrap`. */
function fixer(p: { lignes: number; largeur: number | null }, normale: string): string {
  return `min-height:${p.lignes}lh;max-width:${p.largeur === null ? normale : `${p.largeur.toFixed(2)}em`}`;
}

export interface TextesReserves {
  titre: { avant: string; accent: string; apres: string };
  bref: string;
  /** Paragraphes de « À propos ». */
  paragraphes: ReadonlyArray<string>;
}

/** Feuille propre à la fiche : hauteur réservée au titre, au résumé et, à l'ordinateur, aux paragraphes qui suivent. */
export function reserveDesLignes({ titre, bref, paragraphes }: TextesReserves): string {
  const enTitre = (face: Face, faceAccent: Face) =>
    mots([
      ...enMorceaux(titre.avant, face, -0.04),
      {
        texte: titre.accent,
        face: faceAccent,
        espacement: -0.01,
        marge: titre.accent ? 0.04 : 0,
        bloque: true,
      },
      ...enMorceaux(titre.apres, face, -0.04),
    ]);
  const h1 = enTitre("manrope800", "frauncesItalique400");
  const h1Repli = enTitre("repliGras", "repliItalique");
  const resume = mots(enMorceaux(bref, "manrope500"));
  return [
    "#hero-heading,.p27 .gf-bref{text-wrap:wrap}",
    regles("#hero-heading", PAGE_MIN, (page) => {
      const g = geometrie(page);
      return fixer(placer(h1, g.colonne / g.titre, true, h1Repli), "none");
    }),
    regles(".p27 .gf-bref", PAGE_MIN, (page) => {
      const g = geometrie(page);
      return fixer(
        placer(resume, Math.min(g.colonne / g.bref, LARGEUR_BREF), false),
        `${LARGEUR_BREF}em`,
      );
    }),
    ...paragraphes.map((texte, i) => {
      const selecteur = `.p27 #description .gf-dedans>p:nth-of-type(${i + 1})`;
      const normale = `max-width:${LARGEUR_PARAGRAPHE}em`;
      const morceaux = enMorceaux(texte, "manrope400");
      const p = mots(morceaux);
      const largeur = (page: number) =>
        Math.min(
          (geometrie(page).colonne - (page < ORDINATEUR ? BORDS_PLI : 0)) / TEXTE_COURANT,
          LARGEUR_PARAGRAPHE,
        );
      if (morceaux.some((m) => m.insecable))
        return (
          `${selecteur}{text-wrap:wrap}` +
          regles(
            selecteur,
            PAGE_MIN,
            // Au téléphone ce bloc est replié : rien à réserver, la largeur ne change que là où la marque serait coupée.
            (page) => {
              if (page >= ORDINATEUR)
                return fixer(placer(p, largeur(page), false), `${LARGEUR_PARAGRAPHE}em`);
              const max = marqueCoupee(p, largeur(page)) && placer(p, largeur(page), false).largeur;
              return max ? `max-width:${max.toFixed(2)}em` : normale;
            },
            normale,
          )
        );
      // Sans la marque, la hauteur suffit.
      return regles(
        selecteur,
        ORDINATEUR,
        (page) => `min-height:${compterLignes(p, largeur(page))}lh`,
      );
    }),
  ].join("");
}
