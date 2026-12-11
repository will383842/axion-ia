import type { DossierVue } from "./donnees";
import { LIBELLES_CARTE, LIBELLE_QR } from "./carte-visite-libelles";
import { type ClePalette, type PaletteCarte, PALETTES_CARTE } from "./carte-visite-palettes";

/**
 * Cartes de visite — le MODÈLE, pur : aucun accès à la base, aucun import de Prisma. Seuls quatre champs du
 * dossier entrent (prénom, nom, téléphone, e-mail) ; ni SIREN, adresse, IBAN, TVA, dénomination, identifiant,
 * ni adresse de la page n'y figurent. L'adresse du QR est celle du lien stable `/c/<code>`, passée par l'appelant.
 */

export type IdentiteCarte = Pick<DossierVue, "prenom" | "nom" | "telephone" | "email">;

/** Copie ces quatre champs et RIEN d'autre. */
export function identiteCarteDe(d: IdentiteCarte): IdentiteCarte {
  return { prenom: d.prenom, nom: d.nom, telephone: d.telephone, email: d.email };
}

/** `recto` et `verso` : un fichier d'une page chacun ; `complet` : deux pages (recto puis verso). */
export type FormatCarte = "recto" | "verso" | "complet";
export const FORMATS_CARTE: readonly FormatCarte[] = ["recto", "verso", "complet"];

/** « 06 12 34 56 78 » ; « +33 6 12 34 56 78 » ; autre : tel quel, épuré. Vide → `null`. */
export function formaterTelephone(brut: string | null | undefined): string | null {
  const t = (brut ?? "").replace(/[\s.\-()]/g, "");
  if (!t) return null;
  if (/^0\d{9}$/.test(t)) return t.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
  const m = /^(?:\+33|0033)(\d)(\d{8})$/.exec(t);
  if (m) return `+33 ${m[1]} ${(m[2] ?? "").replace(/(\d{2})(?=\d)/g, "$1 ").trim()}`;
  return (brut ?? "").replace(/\s+/g, " ").trim() || null;
}

/** Coupe au trait d'union le plus proche du milieu, sinon à l'espace ; une seule ligne si assez court. */
export function lignesCoupees(texte: string, max: number): string[] {
  const t = texte.replace(/\s+/g, " ").trim();
  if (t.length <= max) return [t];
  const coupes: number[] = [];
  for (let i = 0; i < t.length - 1; i++) {
    if (t[i] === "-") coupes.push(i + 1);
    else if (t[i] === " ") coupes.push(i);
  }
  if (coupes.length === 0) return [t];
  const milieu = t.length / 2;
  const c = coupes.reduce((a, b) => (Math.abs(b - milieu) < Math.abs(a - milieu) ? b : a));
  return [t.slice(0, c).trim(), t.slice(c).trim()];
}

/** Corps (pt) du NOM : 13, puis 11, puis 9,5 selon la longueur. */
export function tailleNom(nom: string): number {
  const n = nom.trim().length;
  return n <= 14 ? 13 : n <= 18 ? 11 : 9.5;
}

/** Corps (pt) du PRÉNOM : 22, réduit pour un prénom long ; 30 quand il est seul (sans nom). */
export function taillePrenom(prenom: string, seul = false): number {
  const n = prenom.trim().length;
  if (seul) return n <= 10 ? 30 : n <= 13 ? 24 : 18;
  return n <= 10 ? 22 : n <= 13 ? 18 : 14;
}

export interface EmailMis {
  lignes: string[];
  taille: number;
}

/** 8 pt ; 7 pt au-delà de 30 signes ; coupé à « @ » sur deux lignes au-delà de 38. Jamais tronqué. */
export function mettreEmail(email: string): EmailMis {
  const e = email.trim();
  if (e.length > 38) {
    const a = e.indexOf("@");
    if (a > 0) return { lignes: [e.slice(0, a), e.slice(a)], taille: 7 };
  }
  return { lignes: [e], taille: e.length > 30 ? 7 : 8 };
}

export interface ModeleCarte {
  prenomLignes: string[];
  /** Première lettre du prénom, en capitale : le monogramme de l'arche (la carte reste sans photo). */
  initiale: string;
  taillePrenom: number;
  nomLignes: string[];
  tailleNom: number;
  mention: string;
  phrase: string;
  marque: string;
  telephone: string | null;
  email: EmailMis;
  libelleQr: string;
  urlQr: string;
  cle: ClePalette;
  palette: PaletteCarte;
}

export interface ContexteModele {
  palette: ClePalette;
  accord: "f" | "m";
  pageEnLigne: boolean;
  urlQr: string;
}

export function modeleCarte(identite: IdentiteCarte, ctx: ContexteModele): ModeleCarte {
  const prenom = identite.prenom.trim();
  const nom = identite.nom.trim();
  return {
    prenomLignes: lignesCoupees(prenom, 13),
    initiale: ([...prenom][0] ?? "").toLocaleUpperCase("fr-FR"),
    taillePrenom: taillePrenom(prenom, nom === ""),
    nomLignes: lignesCoupees(nom, 14),
    tailleNom: tailleNom(nom),
    mention: ctx.accord === "f" ? LIBELLES_CARTE.mentionF : LIBELLES_CARTE.mentionM,
    phrase: LIBELLES_CARTE.phrase,
    marque: LIBELLES_CARTE.marque,
    telephone: formaterTelephone(identite.telephone),
    email: mettreEmail(identite.email),
    libelleQr: ctx.pageEnLigne ? LIBELLE_QR.enLigne : LIBELLE_QR.horsLigne,
    urlQr: ctx.urlQr,
    cle: ctx.palette,
    palette: PALETTES_CARTE[ctx.palette],
  };
}
