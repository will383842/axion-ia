/**
 * Modèle d'une page de recrutement d'apporteurs (vague 1). Un fichier JSON par page dans `contenus/`, validé ici.
 * Plan : `apporteurs-recrutement/plan/13-plan-technique-vague-1.md`, B.3, B.4 et F. Module pur.
 */
import { z } from "zod";
import { SCENES } from "./illustrations/types";

export const FAMILLES = [
  "argent",
  "guide",
  "question",
  "comparatif",
  "sommaire",
  "profil",
  "metier",
  "situation",
] as const;
export type Famille = (typeof FAMILLES)[number];

export interface EntreeRegistre {
  numero: string;
  slug: string;
  famille: Famille;
  /** Page [D] : touche au droit, ouverte seulement après relecture (`DROIT_VERIFIE`). */
  droit: boolean;
  depuis: string;
  lotDeSortie: 1 | 2 | 3 | 4;
  titreDeTravail: string;
}

export const FONDS = ["ivoire", "sable", "peche", "mocha"] as const;
export const TAILLES = ["petite", "pme", "association-collectivite"] as const;
export type Taille = (typeof TAILLES)[number];
/** D'où vient une situation décrite : obligatoire, jamais sous-entendu (F.4). */
export const ORIGINES = ["cas-publie", "page-du-site", "piste"] as const;

/** Flyers de métier : montrés sous les quatre communs, sur les seules pages où le choix est évident. */
export const CLES_FLYERS_METIER = ["apport-ia", "audit", "dirigeants", "loi-ia"] as const;
export type CleFlyerMetier = (typeof CLES_FLYERS_METIER)[number];

const texte = z.string().trim().min(1);
const textes = z.array(texte).min(1);
const dateIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), "date impossible");

export const sourceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("plan12A"), ref: z.string().regex(/^[ABC]\.\d+$/) }).strict(),
  z.object({ type: z.literal("site"), fichier: texte, citation: texte }).strict(),
]);
export type Source = z.infer<typeof sourceSchema>;
const sources = z.array(sourceSchema).optional();

/** Scène dessinée montrée à côté du texte (« illustrations/Scenes.tsx »). Absente : choisie par le rang. */
const dessin = z.enum(SCENES).optional();
const carte = z.object({ titre: texte, texte }).strict();
const etape = z.object({ titre: texte, texte, origine: z.enum(ORIGINES).optional() }).strict();

const bloc = <N extends string, S extends z.ZodRawShape>(type: N, forme: S) =>
  z.object({ type: z.literal(type), sources, ...forme }).strict();

/** Catalogue des blocs. `blocs/Bloc.tsx` sait tous les rendre : un gabarit ne fait que les mettre en page. */
export const blocSchema = z.discriminatedUnion("type", [
  bloc("formule", { forme: z.enum(["longue", "courte"]) }),
  bloc("tableau-commission", { legende: texte, notes: textes }),
  bloc("simulateur", { etiquette: texte, notes: textes }),
  /** Un montant calculé par nombre de Journées IA payées (« Vous connaissez un dirigeant ? »). */
  bloc("paliers", {
    paliers: z
      .array(z.object({ question: texte, nombre: z.number().int().min(1).max(10) }).strict())
      .length(2),
  }),
  bloc("exemple-contrat", {
    etiquette: texte,
    paragraphes: textes,
    /** Article cité sans rapport avec le calcul : le calcul chiffré ne s'affiche pas. */
    sansCalcul: z.boolean().optional(),
  }),
  bloc("frise", { etapes: z.array(etape).min(2) }),
  bloc("paragraphes", { paragraphes: textes, dessin }),
  /** `croix` : les points de la colonne portent une croix, pas une coche. */
  bloc("colonnes", {
    colonnes: z
      .array(z.object({ titre: texte, points: textes, croix: z.boolean().optional() }).strict())
      .length(2),
  }),
  /** `croixDes` : les points à partir de ce rang (0 = tous) portent une croix, pas une coche. */
  bloc("coches", { points: textes, croixDes: z.number().int().min(0).optional() }),
  bloc("cartes", {
    cartes: z.array(carte.extend({ lien: texte.optional(), dessin }).strict()).min(2),
  }),
  bloc("tableau", { entetes: textes, lignes: z.array(textes).min(1) }),
  bloc("exemples", {
    exemples: z
      .array(
        z
          .object({
            titre: texte,
            texte,
            taille: z.enum(TAILLES),
            artisan: z.boolean().optional(),
            dessin,
          })
          .strict(),
      )
      .min(2)
      .max(4),
  }),
  bloc("avantages", { intro: texte.optional() }),
  bloc("offre", { paragraphes: textes }),
  bloc("definition", { terme: texte, definition: texte }),
  bloc("sites-officiels", {
    sites: z.array(z.object({ nom: texte, adresse: z.string().url(), texte }).strict()).min(1),
  }),
  bloc("cas-concrets", { intro: texte }),
  bloc("situations", {
    scenes: z
      .array(
        z
          .object({
            titre: texte,
            texte,
            origine: z.enum(ORIGINES),
            dessin,
          })
          .strict(),
      )
      .min(2),
  }),
  bloc("bulles", {
    bulles: z.array(z.object({ question: texte, origine: z.enum(ORIGINES) }).strict()).min(2),
  }),
  bloc("sommaire", {
    themes: z.array(z.object({ titre: texte, slugs: textes }).strict()).min(1),
  }),
]);
export type Bloc = z.infer<typeof blocSchema>;
export type BlocDe<T extends Bloc["type"]> = Extract<Bloc, { type: T }>;
export type TypeBloc = Bloc["type"];

/** Blocs qui ne portent aucun fait : pas de source exigée. */
export const BLOCS_SANS_FAIT: ReadonlySet<TypeBloc> = new Set(["sommaire"]);

export const sectionSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/),
    intertitre: texte,
    /** Mot (entier) de l'intertitre mis en italique de couleur. */
    accent: texte.optional(),
    fond: z.enum(FONDS),
    chapo: texte.optional(),
    bloc: blocSchema,
  })
  .strict();
export type SectionPage = z.infer<typeof sectionSchema>;

export const lienSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("page"), slug: texte }).strict(),
  z.object({ type: z.literal("site"), href: texte, libelle: texte }).strict(),
  z.object({ type: z.literal("cas"), id: texte }).strict(),
]);
export type Lien = z.infer<typeof lienSchema>;

export const pageSchema = z
  .object({
    slug: texte,
    titre: texte,
    description: texte,
    h1: texte,
    h1Accent: texte.optional(),
    /** Accroche du haut de page (8 à 24 mots). Absente tant que le lot de textes n'est pas passé. */
    accroche: z.string().optional(),
    /** Exactement deux phrases, sous le titre. */
    reponse: texte,
    chapo: texte.optional(),
    /** Libellé court de la page dans le fil d'Ariane (dernier niveau) et les liens. */
    fil: texte,
    /** Absent tant que la page n'a pas de vraie date : elle ne peut alors pas s'ouvrir. */
    publieLe: dateIso.optional(),
    misAJour: dateIso,
    illustration: z
      .object({
        nom: texte,
        mots: z.array(texte).optional(),
        /** Taille de l'entreprise dessinée : jamais « petite » (F.11). */
        taille: z.enum(TAILLES),
      })
      .strict(),
    sections: z.array(sectionSchema).min(2),
    /**
     * Les challenges et les primes, mis en avant juste après la première section. Le texte est propre à la page
     * (à qui elle parle, son sujet) ; le contrôle l'exige sur toutes les pages.
     */
    challenges: z
      .object({ intertitre: texte, accent: texte.optional(), texte })
      .strict()
      .optional(),
    /** Le premier client : à qui remettre un flyer, parmi ses connaissances puis en visite. Propre à la page. */
    premierClient: z
      .object({ intertitre: texte, accent: texte.optional(), connaissances: texte, visites: texte })
      .strict()
      .optional(),
    /** Un ou deux flyers du métier, avec une accroche propre à la page. Absent : les quatre communs seuls. */
    flyersMetier: z
      .object({
        choix: z
          .array(z.enum(CLES_FLYERS_METIER))
          .min(1)
          .max(2)
          .refine((c) => new Set(c).size === c.length, "flyer en double"),
        accroche: texte,
      })
      .strict()
      .optional(),
    /** L'ambiance : comment on travaille ensemble, dit pour ce lecteur (10 à 28 mots par texte). */
    ambiance: z
      .object({
        intertitre: texte,
        accent: texte.optional(),
        parler: texte,
        avancer: texte,
        simples: texte,
      })
      .strict()
      .optional(),
    /** Les trois aperçus : titre et légendes propres à la page (16 à 30 mots). */
    vitrine: z
      .object({
        intertitre: texte,
        accent: texte.optional(),
        espace: texte,
        pageWeb: texte,
        carte: texte,
      })
      .strict()
      .optional(),
    questionsIntertitre: texte.optional(),
    questions: z.array(z.object({ question: texte, reponse: texte, sources }).strict()).default([]),
    liens: z.array(lienSchema).default([]),
    appel: z.object({ intertitre: texte, accent: texte.optional(), texte }).strict(),
    avantages: z.array(texte).default([]),
    casLies: z.array(texte).optional(),
    /** Page métier : au moins un fait sourcé propre au métier (F.9). */
    faitMetier: z
      .object({ texte, sources: z.array(sourceSchema).min(1) })
      .strict()
      .optional(),
    droit: z
      .array(
        z
          .object({
            phrase: texte,
            adresseOfficielle: z.string().url(),
            luLe: dateIso,
            relecteurs: z.tuple([texte, texte]),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();
export type PageApporteur = z.infer<typeof pageSchema>;
