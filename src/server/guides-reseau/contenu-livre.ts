/**
 * GUIDE « LIVRE » (schéma v2) — forme, bornes, JSON canonique et empreinte. INERTE : aucun appelant en dehors des
 * tests et du moteur de rendu `guide-livre-pdf.tsx` (le branchement sur la fabrique est le lot L2).
 *
 * Copie conforme du schéma v2 du Studio (`guide-contenu-v2.ts`) : mêmes champs, même ordre canonique, mêmes bornes,
 * mêmes `.strict()`. Si le Studio change, ce fichier change avec lui (fixture commune + sha256 identique).
 *
 * Empreinte : JSON canonique compact, clés dans l'ordre fixe ci-dessous, chaînes en NFC, SHA-256 hexadécimal de
 * l'UTF-8. Ni `code` ni `version` n'y figurent.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { contientCaractereInterdit, type ContenuGuide } from "./fabrique-pdf";

/** Bornes du schéma v2 (miroir de `BORNES_GUIDE_V2`). */
export const BORNES_LIVRE_V2 = {
  totalCarMin: 28_000,
  totalCarMax: 60_000,
  titre: 90,
  sousTitre: 160,
  promesse: 600,
  pourQui: 400,
  resume: { min: 3, max: 5, car: 220 },
  chiffres: { max: 4 },
  diagnostic: { questionsMin: 6, questionsMax: 10, paliers: 3 },
  chapitres: { min: 4, max: 7 },
  paragraphes: { min: 2, max: 8, car: 900 },
  etapes: { max: 7 },
  encadres: { min: 1, max: 4 },
  aRetenir: { min: 2, max: 4, car: 220 },
  exemplesMetiers: { min: 3, max: 5 },
  modeles: { min: 3, max: 6, car: 1500 },
  checklist: { min: 8, max: 15, car: 160 },
  erreurs: { min: 5, max: 8 },
  plan30Semaines: 4,
  faq: { min: 5, max: 8 },
  glossaire: { min: 6, max: 12 },
  conclusion: 900,
} as const;

const B = BORNES_LIVRE_V2;

/** Texte : 1 à `max` caractères, SANS trim, sans caractère interdit, sans demi-caractère isolé. */
const texte = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((s) => !contientCaractereInterdit(s), "caractère interdit")
    .refine((s) => s.isWellFormed(), "demi-caractère Unicode isolé");

const tab = <T extends z.ZodTypeAny>(item: T, min: number, max: number) =>
  z.array(item).min(min).max(max);

const Chiffre = z
  .object({
    ref: texte(80),
    valeur: texte(40),
    libelle: texte(200),
    source: texte(120),
    url: texte(300),
    datePublication: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

const Etape = z.object({ titre: texte(120), texte: texte(600) }).strict();

export const TYPES_ENCADRE = ["exemple", "attention", "astuce", "modele"] as const;
const Encadre = z
  .object({ type: z.enum(TYPES_ENCADRE), titre: texte(120), texte: texte(B.paragraphes.car) })
  .strict();

const Chapitre = z
  .object({
    titre: texte(120),
    intro: texte(500),
    paragraphes: tab(texte(B.paragraphes.car), B.paragraphes.min, B.paragraphes.max),
    etapes: tab(Etape, 0, B.etapes.max),
    encadres: tab(Encadre, B.encadres.min, B.encadres.max),
    aRetenir: tab(texte(B.aRetenir.car), B.aRetenir.min, B.aRetenir.max),
  })
  .strict();

export const TYPES_MODELE = ["prompt", "courriel", "trame"] as const;

export const LivreSchema = z
  .object({
    schema: z.literal(2),
    titre: texte(B.titre),
    sousTitre: texte(B.sousTitre),
    edition: z.string().regex(/^\d{4}$/),
    promesse: texte(B.promesse),
    pourQui: texte(B.pourQui),
    resume: tab(texte(B.resume.car), B.resume.min, B.resume.max),
    chiffres: tab(Chiffre, 0, B.chiffres.max),
    diagnostic: z
      .object({
        consigne: texte(400),
        questions: tab(texte(220), B.diagnostic.questionsMin, B.diagnostic.questionsMax),
        lecture: tab(
          z.object({ seuil: z.number().int().min(0).max(10), texte: texte(400) }).strict(),
          B.diagnostic.paliers,
          B.diagnostic.paliers,
        ),
      })
      .strict(),
    chapitres: tab(Chapitre, B.chapitres.min, B.chapitres.max),
    exemplesMetiers: tab(
      z
        .object({
          metier: texte(80),
          situation: texte(900),
          demarche: texte(900),
          effetObserve: texte(600),
        })
        .strict(),
      B.exemplesMetiers.min,
      B.exemplesMetiers.max,
    ),
    modeles: tab(
      z
        .object({
          titre: texte(120),
          usage: texte(300),
          texte: texte(B.modeles.car),
          type: z.enum(TYPES_MODELE),
        })
        .strict(),
      B.modeles.min,
      B.modeles.max,
    ),
    checklist: tab(texte(B.checklist.car), B.checklist.min, B.checklist.max),
    erreurs: tab(
      z.object({ erreur: texte(300), correction: texte(600) }).strict(),
      B.erreurs.min,
      B.erreurs.max,
    ),
    plan30: tab(
      z.object({ objectif: texte(300), actions: tab(texte(300), 2, 4) }).strict(),
      B.plan30Semaines,
      B.plan30Semaines,
    ),
    faq: tab(
      z.object({ question: texte(200), reponse: texte(900) }).strict(),
      B.faq.min,
      B.faq.max,
    ),
    glossaire: tab(
      z.object({ terme: texte(80), definition: texte(400) }).strict(),
      B.glossaire.min,
      B.glossaire.max,
    ),
    conclusion: texte(B.conclusion),
  })
  .strict();

export type ContenuLivre = z.infer<typeof LivreSchema>;
export type ChiffreLivre = ContenuLivre["chiffres"][number];
export type ChapitreLivre = ContenuLivre["chapitres"][number];
export type EncadreLivre = ChapitreLivre["encadres"][number];

/** Textes de toutes les chaînes du livre, dans l'ordre canonique (sert au total et aux contrôles de texte). */
export function textesLivre(l: LivreAffichable): string[] {
  const t: string[] = [l.titre, l.sousTitre, l.promesse, l.pourQui, ...l.resume];
  for (const c of l.chiffres) t.push(c.valeur, c.libelle, c.source, c.url);
  t.push(
    l.diagnostic.consigne,
    ...l.diagnostic.questions,
    ...l.diagnostic.lecture.map((p) => p.texte),
  );
  for (const c of l.chapitres) {
    t.push(c.titre, c.intro, ...c.paragraphes);
    for (const e of c.etapes) t.push(e.titre, e.texte);
    for (const e of c.encadres) t.push(e.titre, e.texte);
    t.push(...c.aRetenir);
  }
  for (const e of l.exemplesMetiers) t.push(e.metier, e.situation, e.demarche, e.effetObserve);
  for (const m of l.modeles) t.push(m.titre, m.usage, m.texte);
  t.push(...l.checklist);
  for (const e of l.erreurs) t.push(e.erreur, e.correction);
  for (const s of l.plan30) t.push(s.objectif, ...s.actions);
  for (const f of l.faq) t.push(f.question, f.reponse);
  for (const g of l.glossaire) t.push(g.terme, g.definition);
  t.push(l.conclusion);
  return t;
}

export const totalCaracteresLivre = (l: LivreAffichable): number =>
  textesLivre(l).reduce((n, s) => n + s.length, 0);

export type ResultatLivre = { ok: true; livre: ContenuLivre } | { ok: false; erreur: string };

/** Lit un livre v2 : forme stricte, bornes, total de 28 000 à 60 000 caractères. Pur. */
export function lireLivre(brut: unknown): ResultatLivre {
  const lu = LivreSchema.safeParse(brut);
  if (!lu.success) return { ok: false, erreur: "livre_invalide" };
  const total = totalCaracteresLivre(lu.data);
  if (total < B.totalCarMin || total > B.totalCarMax) return { ok: false, erreur: "livre_taille" };
  return { ok: true, livre: lu.data };
}

/** JSON canonique v2 : compact, NFC, clés dans l'ordre fixe du schéma, ordre des tableaux conservé. */
export function jsonCanoniqueLivre(l: ContenuLivre): string {
  const n = (s: string) => s.normalize("NFC");
  const ns = (a: string[]) => a.map(n);
  return JSON.stringify({
    schema: 2,
    titre: n(l.titre),
    sousTitre: n(l.sousTitre),
    edition: n(l.edition),
    promesse: n(l.promesse),
    pourQui: n(l.pourQui),
    resume: ns(l.resume),
    chiffres: l.chiffres.map((c) => ({
      ref: n(c.ref),
      valeur: n(c.valeur),
      libelle: n(c.libelle),
      source: n(c.source),
      url: n(c.url),
      datePublication: n(c.datePublication),
    })),
    diagnostic: {
      consigne: n(l.diagnostic.consigne),
      questions: ns(l.diagnostic.questions),
      lecture: l.diagnostic.lecture.map((p) => ({ seuil: p.seuil, texte: n(p.texte) })),
    },
    chapitres: l.chapitres.map((c) => ({
      titre: n(c.titre),
      intro: n(c.intro),
      paragraphes: ns(c.paragraphes),
      etapes: c.etapes.map((e) => ({ titre: n(e.titre), texte: n(e.texte) })),
      encadres: c.encadres.map((e) => ({ type: e.type, titre: n(e.titre), texte: n(e.texte) })),
      aRetenir: ns(c.aRetenir),
    })),
    exemplesMetiers: l.exemplesMetiers.map((e) => ({
      metier: n(e.metier),
      situation: n(e.situation),
      demarche: n(e.demarche),
      effetObserve: n(e.effetObserve),
    })),
    modeles: l.modeles.map((m) => ({
      titre: n(m.titre),
      usage: n(m.usage),
      texte: n(m.texte),
      type: m.type,
    })),
    checklist: ns(l.checklist),
    erreurs: l.erreurs.map((e) => ({ erreur: n(e.erreur), correction: n(e.correction) })),
    plan30: l.plan30.map((s) => ({ objectif: n(s.objectif), actions: ns(s.actions) })),
    faq: l.faq.map((f) => ({ question: n(f.question), reponse: n(f.reponse) })),
    glossaire: l.glossaire.map((g) => ({ terme: n(g.terme), definition: n(g.definition) })),
    conclusion: n(l.conclusion),
  });
}

/** Empreinte SHA-256 (hex minuscule) du JSON canonique v2. */
export function empreinteLivre(l: ContenuLivre): string {
  return createHash("sha256").update(jsonCanoniqueLivre(l), "utf8").digest("hex");
}

/**
 * Forme AFFICHABLE d'un livre : celle du v2, mais sans les minimums (un guide v1 mis en forme de livre n'a ni
 * diagnostic, ni FAQ). Tout `ContenuLivre` est un `LivreAffichable`. Le moteur de rendu omet les parties vides.
 */
export interface LivreAffichable {
  titre: string;
  sousTitre: string;
  edition: string;
  promesse: string;
  pourQui: string;
  resume: string[];
  chiffres: ChiffreLivre[];
  diagnostic: {
    consigne: string;
    questions: string[];
    lecture: { seuil: number; texte: string }[];
  };
  chapitres: ChapitreLivre[];
  exemplesMetiers: ContenuLivre["exemplesMetiers"];
  modeles: ContenuLivre["modeles"];
  checklist: string[];
  erreurs: ContenuLivre["erreurs"];
  plan30: ContenuLivre["plan30"];
  faq: ContenuLivre["faq"];
  glossaire: ContenuLivre["glossaire"];
  conclusion: string;
}

const SOUS_TITRE_MAX = 150;

function sousTitreDepuis(p: string): string {
  const t = p.replace(/\s+/g, " ").trim();
  if (t.length <= SOUS_TITRE_MAX) return t;
  const coupe = t.slice(0, SOUS_TITRE_MAX + 1);
  const i = coupe.lastIndexOf(" ");
  const base = (i > 40 ? coupe.slice(0, i) : t.slice(0, SOUS_TITRE_MAX)).replace(
    /[\s,;:.\-–—]+$/u,
    "",
  );
  return `${base}…`;
}

/**
 * Met un guide v1 (titre + sections) en forme de livre : chaque section devient un chapitre, ses puces deviennent
 * « À retenir ». Rien n'est inventé : les parties sans matière (diagnostic, FAQ, glossaire…) restent vides.
 */
export function livreDepuisV1(
  c: Pick<ContenuGuide, "titre" | "sections">,
  edition: string,
): LivreAffichable {
  return {
    titre: c.titre,
    sousTitre: sousTitreDepuis(c.sections[0]?.paragraphes[0] ?? ""),
    edition,
    promesse: "",
    pourQui: "",
    resume: [],
    chiffres: [],
    diagnostic: { consigne: "", questions: [], lecture: [] },
    chapitres: c.sections.map((s) => ({
      titre: s.titre,
      intro: "",
      paragraphes: s.paragraphes,
      etapes: [],
      encadres: [],
      aRetenir: s.puces,
    })),
    exemplesMetiers: [],
    modeles: [],
    checklist: [],
    erreurs: [],
    plan30: [],
    faq: [],
    glossaire: [],
    conclusion: "",
  };
}
