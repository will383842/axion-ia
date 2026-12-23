/**
 * Pages de SITUATION : schéma strict du contenu et règles d'ouverture. Module PUR (aucun accès aux fichiers).
 * Le contenu vient de `src/content/cas-concrets/situations/` ; il est affiché tel quel, jamais réécrit.
 */
import { z } from "zod";

import { tournuresInterdites } from "./mots-interdits";
import { SITUATIONS_CAS_REQUIS, SITUATIONS_TOURNURES_ADMISES } from "./situations-config";
import { MOTIF_ID, MOTIF_SLUG, schemaQuestion, type CasConcret } from "./types";

const texte = z.string().trim().min(1);
const dateIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const slug = z.string().regex(MOTIF_SLUG);

export const schemaChiffreSituation = z
  .object({
    /** La phrase affichée ; elle nomme sa source. */
    phrase: texte,
    organisme: texte,
    document: texte,
    date: dateIso,
    url: z.string().url().startsWith("https://"),
    /** Passage de la source, mot pour mot (preuve ; non affiché). */
    extrait: texte,
    consulte_le: dateIso,
  })
  .strict();
export type ChiffreSituation = z.infer<typeof schemaChiffreSituation>;

export const schemaSituation = z
  .object({
    slug,
    requete_principale: texte,
    /** Le H1 et le titre d'onglet : jamais coupés. */
    titre_question: texte.max(65),
    meta_description: texte.max(160),
    reponse_directe: texte,
    definition: texte,
    /** Paragraphes séparés par une ligne vide (comme `texte` et `premier_pas`). */
    intro: texte,
    signaux: z.array(texte).min(1),
    parties: z
      .array(
        z
          .object({
            intertitre: texte,
            texte,
            cas: z
              .array(z.object({ id: z.string().regex(MOTIF_ID), slug, phrase: texte }).strict())
              .min(1),
          })
          .strict(),
      )
      .min(1),
    exemple: z
      .object({
        intertitre: texte,
        entree: texte,
        tableau: z
          .object({
            titre: texte,
            colonnes: z.array(texte).min(2).max(6),
            /** Une cellule peut être vide (ligne de total) ; la première, qui nomme la ligne, jamais. */
            lignes: z.array(z.tuple([texte]).rest(z.string())).min(1),
          })
          .strict()
          .refine((t) => t.lignes.every((l) => l.length === t.colonnes.length), {
            message: "chaque ligne du tableau doit avoir autant de cellules que de colonnes",
          }),
        lecture: texte,
      })
      .strict(),
    premier_pas: texte,
    limites: z.array(texte).min(1),
    chiffres_publics: z.array(schemaChiffreSituation),
    questions: z.array(schemaQuestion).min(1),
    image: z
      .object({
        alt: texte,
        legende: texte,
        lignes: z
          .array(z.tuple([texte, texte]))
          .min(2)
          .max(4),
        decisive: z.number().int().min(0),
      })
      .strict()
      .refine((i) => i.decisive < i.lignes.length, {
        message: "image.decisive hors des lignes de l'image",
      }),
    mention: texte,
    /** Cas du même sujet, affichés ou non : ils servent à trouver les situations voisines. */
    cas_lies: z.array(z.object({ code: z.string().regex(MOTIF_ID), slug }).strict()),
  })
  .strict();
export type Situation = z.infer<typeof schemaSituation>;

/** Segments fixes sous `/fr/cas-concrets/` : aucun cas ne peut porter ces adresses. */
export const SLUGS_RESERVES: ReadonlyArray<string> = ["situations", "liste"];

export function slugsEnCollision(cas: ReadonlyArray<{ slug: string }>): string[] {
  return cas.map((c) => c.slug).filter((s) => SLUGS_RESERVES.includes(s));
}

/** Un texte du contenu, découpé en paragraphes. */
export const paragraphes = (t: string): string[] => t.split(/\n{2,}/).map((p) => p.trim());

/**
 * Espaces insécables à l'AFFICHAGE (« : », « ? », guillemets, milliers) : aucun signe ne commence une ligne et aucun
 * mot ne change. Les données structurées gardent le texte d'origine. Parcourt un texte, une liste ou un objet.
 */
export function insecables<T>(valeur: T): T {
  if (typeof valeur === "string")
    return valeur
      .replace(/ (?=[:;?!»€%])/g, "\u00a0")
      .replace(/« /g, "«\u00a0")
      .replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0") as T;
  if (Array.isArray(valeur)) return valeur.map((v: unknown) => insecables(v)) as T;
  if (typeof valeur === "object" && valeur !== null)
    return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, insecables(v)])) as T;
  return valeur;
}

/** Tous les textes publics d'une situation : affichés, dans les balises, et l'adresse (l'extrait de source n'en est pas). */
export function textesPublicsSituation(s: Situation): string[] {
  const t = s.exemple.tableau;
  return [
    s.slug,
    s.requete_principale,
    s.titre_question,
    s.meta_description,
    s.reponse_directe,
    s.definition,
    s.intro,
    ...s.signaux,
    ...s.parties.flatMap((p) => [p.intertitre, p.texte, ...p.cas.map((c) => c.phrase)]),
    s.exemple.intertitre,
    s.exemple.entree,
    t.titre,
    ...t.colonnes,
    ...t.lignes.flat(),
    s.exemple.lecture,
    s.premier_pas,
    ...s.limites,
    ...s.chiffres_publics.flatMap((c) => [c.phrase, c.organisme, c.document]),
    ...s.questions.flatMap((q) => [q.question, q.reponse]),
    s.image.alt,
    s.image.legende,
    ...s.image.lignes.flat(),
    s.mention,
  ];
}

/** Interdits propres à ces pages, en plus du garde commun. */
const INTERDITS_SITUATION: ReadonlyArray<{ nom: string; motif: RegExp }> = [
  { nom: "Grenoble", motif: /grenoble/i },
  { nom: "témoignage", motif: /t[ée]moignage/i },
];

/** Tournures interdites d'un texte : le module commun, plus les interdits propres à ces pages. */
export function tournuresInterditesTexte(t: string): string[] {
  // Un même interdit peut figurer dans le garde commun et ici : il n'est nommé qu'une fois.
  return [
    ...new Set([
      ...tournuresInterdites(t),
      ...INTERDITS_SITUATION.filter((i) => i.motif.test(t)).map((i) => i.nom),
    ]),
  ];
}

export function tournuresInterditesSituation(s: Situation): string[] {
  return [...new Set(textesPublicsSituation(s).flatMap(tournuresInterditesTexte))];
}

/** Raison pour laquelle le TEXTE d'une situation ne peut pas être publié, ou `null` s'il le peut. */
export function motifRetenue(
  s: Situation,
  admises: typeof SITUATIONS_TOURNURES_ADMISES = SITUATIONS_TOURNURES_ADMISES,
): string | null {
  const levees = admises.filter((a) => a.slug === s.slug).flatMap((a) => a.tournures);
  const reste = tournuresInterditesSituation(s).filter((t) => !levees.includes(t));
  return reste.length > 0 ? `tournure interdite : ${reste.join(", ")}` : null;
}

/** Identifiants des cas d'une situation, dans l'ordre de la page. */
export const idsDesCas = (s: Situation): string[] =>
  s.parties.flatMap((p) => p.cas.map((c) => c.id));

/** Assez de cas publiés : au moins min(6, nombre de ses cas), et au moins un dans chaque partie. */
export function estComplete(s: Situation, publie: (id: string) => boolean): boolean {
  const ids = idsDesCas(s);
  const requis = Math.min(SITUATIONS_CAS_REQUIS, ids.length);
  return (
    ids.filter(publie).length >= requis && s.parties.every((p) => p.cas.some((c) => publie(c.id)))
  );
}

export interface PartieAffichee {
  intertitre: string;
  texte: string;
  /** Cas PUBLIÉS seulement, avec la phrase propre à cette page. */
  cas: ReadonlyArray<{ cas: CasConcret; phrase: string }>;
}

/** Les parties avec leurs seuls cas publiés. Le cas (donc son adresse) vient du catalogue, par l'identifiant. */
export function partiesAffichees(
  s: Situation,
  casPublie: (id: string) => CasConcret | undefined,
): PartieAffichee[] {
  return s.parties.map((p) => ({
    intertitre: p.intertitre,
    texte: p.texte,
    cas: p.cas.flatMap((c) => {
      const cas = casPublie(c.id);
      return cas ? [{ cas, phrase: c.phrase }] : [];
    }),
  }));
}

export const NOMBRE_DE_VOISINES = 3;

/** Situations voisines : celles qui partagent le plus de cas (affichés ou liés), à égalité dans l'ordre reçu. */
export function voisinesDe(s: Situation, candidates: ReadonlyArray<Situation>): Situation[] {
  const sujets = (x: Situation) => new Set([...idsDesCas(x), ...x.cas_lies.map((c) => c.code)]);
  const miens = sujets(s);
  return candidates
    .filter((c) => c.slug !== s.slug)
    .map((c) => ({ c, communs: [...sujets(c)].filter((id) => miens.has(id)).length }))
    .filter((x) => x.communs > 0)
    .sort((a, b) => b.communs - a.communs)
    .slice(0, NOMBRE_DE_VOISINES)
    .map((x) => x.c);
}
