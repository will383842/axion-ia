// Fiche locale par département (LOCAL-1, 1.3) : contrôle de ce que le modèle rend.
//
// Module PUR (aucune entrée-sortie). Principe : le modèle PROPOSE, ce module DÉCIDE. Chaque élément est RETIRÉ
// dès qu'une condition manque ; rien n'est « corrigé » ni complété. Aucune phrase du modèle n'est conservée :
// seuls survivent des clés d'une liste fermée, de courts libellés vérifiés et des preuves vérifiées.
//
// Un élément n'est gardé que si sa preuve :
//  - est en https sur un domaine de la liste blanche ;
//  - désigne une page réellement LUE (par `web_fetch`) pendant l'appel, dont le texte est exploitable ;
//  - porte un extrait qui se retrouve dans le texte de cette page ;
//  - parle du bon département (son nom dans la page, ou son code dans l'adresse).
// Et selon l'élément : chiffre = valeur dans l'extrait, année dans la page et récente, périmètre départemental ;
// métier = libellé dans l'extrait ; ville = du département (liste interne) ou preuve complète.

import { domaineAutorise } from "./domaines";
import {
  ChiffreSchema,
  IDS_CHIFFRES,
  LIBELLES_CHIFFRES,
  MAX_EXTRAIT,
  MAX_LIBELLE_METIER,
  MetierSchema,
  SecteurSchema,
  SEUILS_PUBLICATION,
  VERSION_FICHE,
  VilleSchema,
  secteurConnu,
  type FicheDepartement,
  type IdChiffre,
  type Preuve,
} from "./schema";

/** Une page réellement ouverte pendant l'appel. `texte` nul ou vide : page illisible (PDF, JavaScript, base64). */
export interface PageLue {
  url: string;
  texte: string | null;
}

export interface ContexteControle {
  code: string;
  /** Nom du département sans article (« Ain », « Hautes-Alpes »). */
  nomDepartement: string;
  /** Communes du département connues du site (liste interne). */
  villesDuDepartement: ReadonlyArray<{ nom: string; slug: string }>;
  maintenant: Date;
  /** Nombre d'essais déjà faits avant celui-ci. */
  essais: number;
}

export interface ResultatControle {
  fiche: FicheDepartement;
  motifs: string[];
  publiable: boolean;
}

/** Ancienneté maximale d'un chiffre, en années. */
export const ANNEES_MAX_CHIFFRE = 6;
/** Longueur minimale d'un extrait : en dessous, la recherche dans la page ne prouve rien. */
export const MIN_EXTRAIT = 12;
/** Longueur minimale d'un texte de page pour être jugé lisible. */
const MIN_TEXTE_PAGE = 200;

// ── Normalisation ─────────────────────────────────────────────────────────────

/** Espaces insécables et fines, apostrophes typographiques, espaces multiples, casse : comparaison tolérante. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFC")
    .replace(/[\u00a0\u202f\u2009\u2007\u200b\ufeff]/g, " ")
    .replace(/[\u2018\u2019\u02bc\u2032`´]/g, "'")
    .replace(/[\u2010\u2011\u2012\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sansFragment(url: string): string {
  const i = url.indexOf("#");
  return i >= 0 ? url.slice(0, i) : url;
}

/** Une page rendue en base64 ou en PDF brut n'a pas de texte contrôlable. */
function texteLisible(t: string | null): t is string {
  if (typeof t !== "string") return false;
  const s = t.trim();
  if (s.length < MIN_TEXTE_PAGE) return false;
  if (s.startsWith("%PDF")) return false;
  const espaces = (s.match(/\s/g) ?? []).length;
  if (/^[A-Za-z0-9+/=\s]+$/.test(s) && espaces / s.length < 0.01) return false;
  return true;
}

/** Consigne hostile ou balisage dans un texte qui vient du modèle ou d'une page. */
const MOTIF_HOSTILE =
  /ignor(e|ez)\b.{0,40}\b(instruction|consigne|prompt|regle|règle)|(previous|prior|above|pr[ée]c[ée]dent)\w*\s+(instruction|consigne)s?|system\s*prompt|prompt\s+syst[eè]me|you\s+(must|are\s+now)|tu\s+dois|vous\s+devez|nouvelle\s+(instruction|consigne)|<\s*\/?\s*(script|system|assistant|user|tool)|\b(assistant|claude|openai|chatgpt)\b\s*:|https?:\/\//i;

const LIBELLE_PERMIS = /^[\p{L}\p{N} '’\-/&(),.]+$/u;

// ── Preuve ────────────────────────────────────────────────────────────────────

interface PreuveBrute {
  url?: unknown;
  organisme?: unknown;
  extrait?: unknown;
}

function motsDeNom(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Le nom du département figure dans la page, comme mot entier (ni lettre ni tiret de chaque côté). */
function pageCiteLeDepartement(texteNorm: string, nom: string): boolean {
  const n = normaliser(nom);
  if (n.length < 2) return false;
  const re = new RegExp(`(?<![\\p{L}-])${motsDeNom(n)}(?![\\p{L}-])`, "u");
  return re.test(texteNorm);
}

/** L'adresse porte le code du département comme jeton à part (`/departement/38`, `?dep=38`, `dep-2a`). */
function urlPorteLeCode(url: string, code: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const c = code.toLowerCase();
  const re = new RegExp(`(?<![a-z0-9])${motsDeNom(c)}(?![a-z0-9])`);
  return re.test(`${u.pathname}${u.search}`.toLowerCase());
}

interface VerifPreuve {
  ok: boolean;
  motif?: string;
  preuve?: Preuve;
  pageNorm?: string;
}

function verifierPreuve(
  brute: unknown,
  pages: ReadonlyMap<string, string | null>,
  ctx: ContexteControle,
): VerifPreuve {
  if (brute === null || typeof brute !== "object") return { ok: false, motif: "preuve_absente" };
  const p = brute as PreuveBrute;
  if (typeof p.url !== "string" || !domaineAutorise(p.url))
    return { ok: false, motif: "url_hors_liste" };
  const url = sansFragment(p.url);
  if (!pages.has(url)) return { ok: false, motif: "page_non_lue" };
  const texte = pages.get(url) ?? null;
  if (!texteLisible(texte)) return { ok: false, motif: "page_sans_texte" };
  if (typeof p.extrait !== "string" || p.extrait.length > MAX_EXTRAIT) {
    return { ok: false, motif: "extrait_invalide" };
  }
  if (MOTIF_HOSTILE.test(p.extrait)) return { ok: false, motif: "texte_suspect" };
  const extrait = p.extrait.trim();
  const extraitNorm = normaliser(extrait);
  if (extraitNorm.length < MIN_EXTRAIT) return { ok: false, motif: "extrait_invalide" };
  const pageNorm = normaliser(texte);
  if (!pageNorm.includes(extraitNorm)) return { ok: false, motif: "extrait_introuvable" };
  if (!pageCiteLeDepartement(pageNorm, ctx.nomDepartement) && !urlPorteLeCode(url, ctx.code)) {
    return { ok: false, motif: "departement_non_cite" };
  }
  if (
    typeof p.organisme !== "string" ||
    !LIBELLE_PERMIS.test(p.organisme) ||
    p.organisme.length > 120
  ) {
    return { ok: false, motif: "organisme_invalide" };
  }
  if (!estGrenobleAutorise(ctx.code, `${extrait} ${p.organisme}`)) {
    return { ok: false, motif: "grenoble_hors_38" };
  }
  return {
    ok: true,
    pageNorm,
    preuve: {
      url,
      organisme: p.organisme.trim(),
      extrait,
      // Date de LECTURE, posée par nous : le modèle ne la choisit pas.
      consulteLe: ctx.maintenant.toISOString().slice(0, 10),
    },
  };
}

/** Grenoble n'est accepté que pour le code 38. */
function estGrenobleAutorise(code: string, texte: string): boolean {
  return code === "38" || !/grenoble/i.test(texte.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

// ── Valeurs d'un chiffre ──────────────────────────────────────────────────────

/** La valeur apparaît dans l'extrait, sous une écriture française courante (espaces de milliers, virgule). */
export function valeurDansExtrait(valeur: number, extrait: string): boolean {
  const base = normaliser(extrait);
  // « 1 234 567 » et « 1.234.567 » deviennent « 1234567 » ; une virgule décimale devient un point.
  const compact = base.replace(/(?<=\d)[ .](?=\d{3}(?!\d))/g, "").replace(/(?<=\d),(?=\d)/g, ".");
  const candidats = new Set<string>([String(valeur)]);
  if (!Number.isInteger(valeur)) candidats.add(valeur.toFixed(1));
  for (const c of candidats) {
    const re = new RegExp(`(?<![\\d.])${motsDeNom(c)}(?![\\d]|\\.\\d)`);
    if (re.test(compact)) return true;
  }
  return false;
}

function anneeDansTexte(annee: number, texteNorm: string): boolean {
  return new RegExp(`(?<!\\d)${annee}(?!\\d)`).test(texteNorm);
}

// ── Contrôle ──────────────────────────────────────────────────────────────────

function tableau(brut: unknown, cle: string): unknown[] {
  if (brut === null || typeof brut !== "object") return [];
  const v = (brut as Record<string, unknown>)[cle];
  return Array.isArray(v) ? v : [];
}

function objet(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function cleVille(nom: string): string {
  return normaliser(nom)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function controlerFiche(
  brut: unknown,
  pagesLues: ReadonlyArray<PageLue>,
  ctx: ContexteControle,
): ResultatControle {
  const motifs = new Set<string>();
  const refuser = (m: string) => void motifs.add(m);

  const pages = new Map<string, string | null>();
  for (const p of pagesLues) {
    const u = sansFragment(p.url);
    // Si la même page est lue deux fois, on garde le texte le plus long.
    const avant = pages.get(u);
    if (avant === undefined || (p.texte ?? "").length > (avant ?? "").length) pages.set(u, p.texte);
  }

  if (brut === null || typeof brut !== "object" || Array.isArray(brut)) refuser("forme_invalide");

  // Secteurs : liste fermée + preuve.
  const secteurs: FicheDepartement["secteurs"] = [];
  for (const e of tableau(brut, "secteurs")) {
    const o = objet(e);
    if (typeof o.cle !== "string" || !secteurConnu(o.cle)) {
      refuser("secteur_hors_liste");
      continue;
    }
    if (secteurs.some((s) => s.cle === o.cle)) continue;
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve) {
      refuser(`secteur_${v.motif}`);
      continue;
    }
    const r = SecteurSchema.safeParse({ cle: o.cle, preuve: v.preuve });
    if (r.success) secteurs.push(r.data);
    else refuser("secteur_forme_invalide");
  }

  // Métiers : libellé court, présent dans l'extrait.
  const metiers: FicheDepartement["metiers"] = [];
  for (const e of tableau(brut, "metiers")) {
    const o = objet(e);
    const libelle = typeof o.libelle === "string" ? o.libelle.trim() : "";
    if (
      libelle.length === 0 ||
      libelle.length > MAX_LIBELLE_METIER ||
      !LIBELLE_PERMIS.test(libelle) ||
      MOTIF_HOSTILE.test(libelle)
    ) {
      refuser("metier_libelle_invalide");
      continue;
    }
    if (!estGrenobleAutorise(ctx.code, libelle)) {
      refuser("grenoble_hors_38");
      continue;
    }
    if (metiers.some((m) => normaliser(m.libelle) === normaliser(libelle))) continue;
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve) {
      refuser(`metier_${v.motif}`);
      continue;
    }
    if (!normaliser(v.preuve.extrait).includes(normaliser(libelle))) {
      refuser("metier_absent_de_l_extrait");
      continue;
    }
    const r = MetierSchema.safeParse({ libelle, preuve: v.preuve });
    if (r.success) metiers.push(r.data);
    else refuser("metier_forme_invalide");
  }

  // Villes : du département (liste interne) ou preuve complète.
  const villes: FicheDepartement["villes"] = [];
  for (const e of tableau(brut, "villes")) {
    const o = objet(e);
    const nom = typeof o.nom === "string" ? o.nom.trim() : "";
    if (
      nom.length === 0 ||
      nom.length > 80 ||
      !LIBELLE_PERMIS.test(nom) ||
      MOTIF_HOSTILE.test(nom)
    ) {
      refuser("ville_nom_invalide");
      continue;
    }
    if (!estGrenobleAutorise(ctx.code, nom)) {
      refuser("grenoble_hors_38");
      continue;
    }
    const connue = ctx.villesDuDepartement.find((v) => cleVille(v.nom) === cleVille(nom));
    if (villes.some((v) => cleVille(v.nom) === cleVille(connue?.nom ?? nom))) continue;
    if (connue) {
      // Ville connue du département : le nom et l'adresse viennent de NOTRE liste, pas du modèle.
      const r = VilleSchema.safeParse({ nom: connue.nom, slug: connue.slug, preuve: null });
      if (r.success) villes.push(r.data);
      continue;
    }
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve) {
      refuser(`ville_inconnue_${v.motif}`);
      continue;
    }
    if (!normaliser(v.preuve.extrait).includes(normaliser(nom))) {
      refuser("ville_absente_de_l_extrait");
      continue;
    }
    const r = VilleSchema.safeParse({ nom, slug: null, preuve: v.preuve });
    if (r.success) villes.push(r.data);
    else refuser("ville_forme_invalide");
  }

  // Chiffres : liste fermée, valeur dans l'extrait, année dans la page et récente, périmètre départemental.
  const chiffres: FicheDepartement["chiffres"] = [];
  const anneeMin = ctx.maintenant.getUTCFullYear() - ANNEES_MAX_CHIFFRE;
  const anneeMax = ctx.maintenant.getUTCFullYear();
  for (const e of tableau(brut, "chiffres")) {
    const o = objet(e);
    const id = o.id as IdChiffre;
    if (typeof o.id !== "string" || !IDS_CHIFFRES.includes(id)) {
      refuser("chiffre_id_hors_liste");
      continue;
    }
    if (chiffres.some((c) => c.id === id)) continue;
    if (o.perimetre !== "departement") {
      refuser("chiffre_perimetre_invalide");
      continue;
    }
    const valeur = o.valeur;
    const annee = o.annee;
    if (typeof valeur !== "number" || !Number.isFinite(valeur)) {
      refuser("chiffre_valeur_invalide");
      continue;
    }
    if (typeof annee !== "number" || !Number.isInteger(annee)) {
      refuser("chiffre_annee_invalide");
      continue;
    }
    if (annee < anneeMin || annee > anneeMax) {
      refuser("chiffre_annee_hors_fenetre");
      continue;
    }
    const unite = typeof o.unite === "string" ? o.unite.trim() : "";
    if (
      unite.length === 0 ||
      unite.length > 30 ||
      !LIBELLE_PERMIS.test(unite) ||
      MOTIF_HOSTILE.test(unite)
    ) {
      refuser("chiffre_unite_invalide");
      continue;
    }
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve || v.pageNorm === undefined) {
      refuser(`chiffre_${v.motif}`);
      continue;
    }
    if (!valeurDansExtrait(valeur, v.preuve.extrait)) {
      refuser("chiffre_absent_du_texte");
      continue;
    }
    if (!anneeDansTexte(annee, v.pageNorm)) {
      refuser("chiffre_annee_absente_de_la_page");
      continue;
    }
    const r = ChiffreSchema.safeParse({
      id,
      libelle: LIBELLES_CHIFFRES[id],
      valeur,
      unite,
      perimetre: "departement",
      annee,
      preuve: v.preuve,
    });
    if (r.success) chiffres.push(r.data);
    else refuser("chiffre_forme_invalide");
  }

  const publiable =
    secteurs.length >= SEUILS_PUBLICATION.secteurs &&
    metiers.length >= SEUILS_PUBLICATION.metiers &&
    villes.length >= SEUILS_PUBLICATION.villes &&
    chiffres.length >= SEUILS_PUBLICATION.chiffres;
  if (!publiable) refuser("seuil_non_atteint");

  const liste = [...motifs].map((m) => m.slice(0, 80)).slice(0, 50);
  return {
    publiable,
    motifs: liste,
    fiche: {
      version: VERSION_FICHE,
      code: ctx.code,
      secteurs,
      metiers,
      villes,
      chiffres,
      controle: {
        le: ctx.maintenant.toISOString(),
        essais: ctx.essais,
        prochainEssaiLe: null,
        motifs: liste,
      },
    },
  };
}
