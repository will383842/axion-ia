// Fiche locale par département (LOCAL-1, 1.1) : forme du contenu rangé dans `KnowledgeTranslation.bodyJson`.
//
// Module PUR : ni `server-only`, ni `next/*`, aucun accès base. Lu par l'app ET par le worker.
// La fiche ne contient AUCUNE prose libre du modèle : des clés d'une liste fermée, des libellés courts
// et des preuves (adresse officielle, extrait de la page). Les phrases affichées sont écrites par nos gabarits.

import { z } from "zod";
import { SECTOR_IA_OPPORTUNITIES } from "@/content/ville-tissu-data";
import {
  codeDepartementNormal,
  tousLesCodesDepartement,
} from "@/lib/equipe/departements-limitrophes";

export const VERSION_FICHE = 1 as const;

/** Une fiche et ses tâches ne parlent que de ces entrées : type, domaine et audience de la base de connaissances. */
export const PREFIXE_SLUG_FICHE = "fiche-departement-";

/** Longueurs maximales (le modèle ne choisit pas : tout ce qui dépasse est refusé). */
export const MAX_EXTRAIT = 300;
export const MAX_LIBELLE_METIER = 60;

/** Nombre maximal d'éléments par liste : `FicheDepartementSchema` et `controlerFiche` lisent les mêmes. */
export const MAX_SECTEURS = 8;
export const MAX_METIERS = 12;
export const MAX_VILLES = 12;
export const MAX_CHIFFRES = 10;

/** Clé stable d'un secteur : le libellé de `SECTOR_IA_OPPORTUNITIES`, sans accents, en minuscules, tirets. */
export function cleSecteurDepuisLibelle(libelle: string): string {
  return libelle
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " et ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Liste fermée des secteurs que le modèle peut choisir. */
export const CLES_SECTEURS: readonly [string, ...string[]] = (() => {
  const cles = SECTOR_IA_OPPORTUNITIES.map((s) => cleSecteurDepuisLibelle(s.labelFr));
  return cles as [string, ...string[]];
})();

/**
 * Mots-clés par secteur (table fermée, écrite par nous ; sans accents, minuscules) : UN au moins doit figurer
 * dans l'extrait, comme MOT ENTIER (pluriel en -s ou -x admis ; « tech » ne trouve pas « technicien »), sinon la preuve ne parle pas du secteur. Même principe que `REGLES_CHIFFRES.mots`.
 */
export const MOTS_SECTEURS: Readonly<Record<string, readonly string[]>> = {
  "banque-finance-et-assurance": [
    "banque",
    "bancaire",
    "finance",
    "financier",
    "assurance",
    "credit bancaire",
  ],
  "conseil-et-services-aux-entreprises": [
    "conseil",
    "services aux entreprises",
    "service aux entreprises",
    "ingenierie",
    "audit",
  ],
  "tech-et-edition-logicielle": [
    "numerique",
    "logiciel",
    "informatique",
    "tech",
    "digital",
    "programmation",
  ],
  "industrie-et-equipementiers": [
    "industrie",
    "industriel",
    "equipementier",
    "usine",
    "fabrication",
    "metallurgie",
    "mecanique",
  ],
  "sante-et-biotech": [
    "sante",
    "biotech",
    "hospitalier",
    "medical",
    "clinique",
    "soin",
    "hopital",
    "hopitaux",
  ],
  "edition-medias-et-communication": [
    "edition",
    "media",
    "presse",
    "communication",
    "audiovisuel",
    "journal",
  ],
  "mode-luxe-et-cosmetique": [
    "mode",
    "luxe",
    "cosmetique",
    "textile",
    "habillement",
    "parfum",
    "maroquinerie",
  ],
  "tourisme-et-hotellerie": [
    "tourisme",
    "touristique",
    "hotellerie",
    "hotel",
    "hebergement",
    "restauration",
  ],
  "commerce-et-distribution": [
    "commerce",
    "commercial",
    "distribution",
    "magasin",
    "vente",
    "detail",
  ],
  "logistique-et-transport": [
    "logistique",
    "transport",
    "entrepot",
    "routier",
    "fret",
    "livraison",
  ],
  agroalimentaire: [
    "agroalimentaire",
    "agricole",
    "agriculture",
    "alimentaire",
    "viticole",
    "elevage",
    "viande",
    "laitier",
  ],
  "btp-et-construction": [
    "btp",
    "construction",
    "batiment",
    "travaux publics",
    "chantier",
    "gros oeuvre",
  ],
  "energie-et-environnement": [
    "energie",
    "environnement",
    "renouvelable",
    "electricite",
    "hydroelectrique",
    "dechet",
    "photovoltaique",
  ],
  "chimie-et-pharmacie": [
    "chimie",
    "chimique",
    "pharmacie",
    "pharmaceutique",
    "plasturgie",
    "medicament",
  ],
  "education-formation-et-recherche": [
    "education",
    "formation",
    "recherche",
    "universite",
    "enseignement",
    "ecole",
    "apprentissage",
  ],
  "juridique-et-comptabilite": [
    "juridique",
    "comptabilite",
    "comptable",
    "droit",
    "avocat",
    "notaire",
    "expertise-comptable",
    "expert-comptable",
  ],
};

export function secteurConnu(cle: string): boolean {
  return CLES_SECTEURS.includes(cle);
}

/** Liste fermée des chiffres acceptés. Chaque identifiant a un libellé fixe, écrit par nous. */
export const LIBELLES_CHIFFRES = {
  population: "Population",
  entreprises: "Entreprises implantées",
  etablissements: "Établissements actifs",
  emploi_salarie: "Emploi salarié",
  taux_chomage: "Taux de chômage",
  creations_entreprises: "Créations d'entreprises",
  offres_emploi: "Offres d'emploi",
} as const;

export type IdChiffre = keyof typeof LIBELLES_CHIFFRES;
export const IDS_CHIFFRES = Object.keys(LIBELLES_CHIFFRES) as [IdChiffre, ...IdChiffre[]];

/**
 * Règles par identifiant (table fermée, écrite par nous) : l'unité affichée (jamais celle du modèle), les
 * mots-clés dont UN doit figurer dans l'extrait (sans accents, minuscules) et les bornes de vraisemblance.
 */
export const REGLES_CHIFFRES: Readonly<
  Record<
    IdChiffre,
    { unite: string; mots: readonly string[]; entier: boolean; min: number; max: number }
  >
> = {
  population: {
    unite: "habitants",
    mots: ["population", "habitants"],
    entier: true,
    min: 1,
    max: 5_000_000,
  },
  entreprises: { unite: "entreprises", mots: ["entreprise"], entier: true, min: 1, max: 2_000_000 },
  etablissements: {
    unite: "établissements",
    mots: ["etablissement"],
    entier: true,
    min: 1,
    max: 3_000_000,
  },
  emploi_salarie: {
    unite: "emplois salariés",
    mots: ["emploi", "salari"],
    entier: true,
    min: 1,
    max: 3_000_000,
  },
  taux_chomage: { unite: "%", mots: ["chomage"], entier: false, min: 0, max: 100 },
  creations_entreprises: {
    unite: "créations",
    mots: ["creation"],
    entier: true,
    min: 0,
    max: 500_000,
  },
  offres_emploi: { unite: "offres", mots: ["offre"], entier: true, min: 0, max: 1_000_000 },
};

/** Codes de département connus (métropole, Corse, outre-mer), normalisés (« 2a » → « 2A »). */
export function codeValide(code: unknown): code is string {
  if (typeof code !== "string") return false;
  const n = codeDepartementNormal(code);
  return n !== null && n === code && tousLesCodesDepartement().includes(n);
}

/** `fiche-departement-<code en minuscules>` ; lève si le code n'est pas un département connu. */
export function slugFicheDepartement(code: string): string {
  const n = codeDepartementNormal(code);
  if (n === null) throw new Error("code de département inconnu");
  return `${PREFIXE_SLUG_FICHE}${n.toLowerCase()}`;
}

/** Code d'un slug de fiche, ou `null`. */
export function codeDepuisSlugFiche(slug: string): string | null {
  if (!slug.startsWith(PREFIXE_SLUG_FICHE)) return null;
  return codeDepartementNormal(slug.slice(PREFIXE_SLUG_FICHE.length));
}

const DateIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/, "date ISO attendue")
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "date invalide");

const Texte = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    // Ni balise ni caractère de contrôle : ces textes viennent d'une page web.
    .refine((v) => !/[<>\u0000-\u001f\u007f]/.test(v), "caractères interdits");

export const PreuveSchema = z
  .object({
    url: z
      .string()
      .max(250)
      .refine((u) => {
        try {
          return new URL(u).protocol === "https:";
        } catch {
          return false;
        }
      }, "https attendu"),
    organisme: Texte(120),
    extrait: Texte(MAX_EXTRAIT),
    consulteLe: DateIso,
  })
  .strict();
export type Preuve = z.infer<typeof PreuveSchema>;

export const SecteurSchema = z
  .object({
    cle: z.string().refine(secteurConnu, "secteur hors liste"),
    preuve: PreuveSchema,
  })
  .strict();

export const MetierSchema = z
  .object({ libelle: Texte(MAX_LIBELLE_METIER), preuve: PreuveSchema })
  .strict();

export const VilleSchema = z
  .object({
    nom: Texte(80),
    slug: z
      .string()
      .regex(/^[a-z0-9-]{1,80}$/)
      .nullable(),
    preuve: PreuveSchema.nullable(),
  })
  .strict();

export const ChiffreSchema = z
  .object({
    id: z.enum(IDS_CHIFFRES),
    libelle: z.string(),
    valeur: z.number().finite(),
    unite: Texte(30),
    perimetre: z.literal("departement"),
    annee: z.number().int().min(1990).max(2100),
    preuve: PreuveSchema,
  })
  .strict()
  .refine((c) => c.libelle === LIBELLES_CHIFFRES[c.id], {
    message: "libellé hors liste fermée",
    path: ["libelle"],
  });

export const ControleSchema = z
  .object({
    le: DateIso,
    essais: z.number().int().min(0).max(100),
    prochainEssaiLe: DateIso.nullable(),
    motifs: z.array(z.string().max(80)).max(50),
  })
  .strict();

export const FicheDepartementSchema = z
  .object({
    version: z.literal(VERSION_FICHE),
    code: z.string().refine(codeValide, "code de département inconnu"),
    secteurs: z.array(SecteurSchema).max(MAX_SECTEURS),
    metiers: z.array(MetierSchema).max(MAX_METIERS),
    villes: z.array(VilleSchema).max(MAX_VILLES),
    chiffres: z.array(ChiffreSchema).max(MAX_CHIFFRES),
    controle: ControleSchema,
  })
  .strict();

export type FicheDepartement = z.infer<typeof FicheDepartementSchema>;

/** Seuil de publication (LOCAL-PLAN 1.3) : jamais abaissé en silence. */
export const SEUILS_PUBLICATION = { secteurs: 3, metiers: 3, villes: 2, chiffres: 2 } as const;

/** Lit un JSON de la base : `null` si la forme n'est pas exactement celle de la fiche. */
export function lireFicheJson(valeur: unknown): FicheDepartement | null {
  const r = FicheDepartementSchema.safeParse(valeur);
  return r.success ? r.data : null;
}

/** Résumé texte de la fiche (le champ `body` de la traduction est obligatoire). Aucun texte du modèle. */
export function resumeTexteFiche(f: FicheDepartement): string {
  return `Fiche locale du département ${f.code} : ${f.secteurs.length} secteur(s), ${f.metiers.length} métier(s), ${f.villes.length} ville(s), ${f.chiffres.length} chiffre(s) sourcé(s).`;
}
