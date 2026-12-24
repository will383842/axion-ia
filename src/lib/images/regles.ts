/**
 * Règles de contenu des images : schémas Zod par rôle et `verifierTexte()`.
 *
 * Interdits dans TOUTE image (charte § 0, 2, 13.5) : prix et montants, pourcentages sans source,
 * logos tiers, photos de banque d'images tierce, « Axion-IA » seul, mots interdits, point
 * d'exclamation, compte à rebours. Un chiffre n'est admis que dans le rôle `donnees`, avec une
 * source en https.
 */
import { z } from "zod";

import { RUBRIQUES } from "./charte";

export const ROLES = [
  "marque",
  "service",
  "article",
  "citation",
  "donnees",
  "ville",
  "evenement",
  "offre",
  "fondateur",
  "collaborateur",
  "hub-equipe",
  "rejoindre",
] as const;
export type Role = (typeof ROLES)[number];

export const MOTS_TITRE_MAX = 8;
export const MOTS_IMAGE_MAX = 25;

export const compterMots = (texte: string): number =>
  texte.trim().split(/\s+/).filter(Boolean).length;

/** « Axion-IA » sans « .com » (espace, tiret, tiret insécable ou rien entre les deux). */
export const REGEX_MARQUE_SEULE = /Axion[-\s‑]?IA(?!\.com)/i;

interface Interdit {
  motif: RegExp;
  raison: string;
  /** Si vrai, la règle ne s'applique pas à un texte alternatif. */
  sauf?: (texte: string) => boolean;
}

const INTERDITS: readonly Interdit[] = [
  { motif: REGEX_MARQUE_SEULE, raison: "« Axion-IA » seul : toujours « Axion-IA.com »" },
  { motif: /‑/, raison: "trait d'union insécable U+2011 (trompe la recherche)" },
  { motif: /\bapporteurs?\b/i, raison: "mot interdit : apporteur" },
  { motif: /\bind[ée]pendante?s?\b/i, raison: "mot interdit : indépendant" },
  { motif: /\bfreelances?\b/i, raison: "mot interdit : freelance" },
  { motif: /\bcommerci(?:al|ale|aux|ales)\b/i, raison: "mot interdit : commercial" },
  {
    motif: /\br[ée]seaux?\b(?!\s+sociaux)/i,
    raison: "mot interdit : réseau (sauf « réseaux sociaux » dans un alt)",
  },
  { motif: /\bmise\s+en\s+relation\b/i, raison: "formule interdite : mise en relation" },
  {
    motif: /g[ée]n[ée]r[ée]e?s?\s+par\s+(?:l['’]\s?)?ia\b/i,
    raison: "« générée par IA » interdit, sur texte comme sur image",
  },
  { motif: /\bgaranti(?:e|es|s)?\b/i, raison: "mot interdit : garanti" },
  { motif: /\bsans\s+discussion\b/i, raison: "formule interdite : sans discussion" },
  {
    motif: /\bdepuis\s+(?:19|20)\d{2}\b/i,
    raison: "jamais dater l'expérience IA (« depuis 20xx »)",
  },
  { motif: /!/, raison: "point d'exclamation interdit" },
  // Règle des images GÉNÉRÉES (cartes, partage) : le mot n'y figure jamais. Les photos Unsplash
  // créditées des articles (F122) ne passent pas par ces règles de texte.
  { motif: /\bunsplash\b/i, raison: "photo de banque d'images tierce" },
  { motif: /[€$£]|\b(?:euros?|eur|ttc|ht)\b/i, raison: "prix et montants interdits" },
  { motif: /\b(?:prix|tarifs?)\b/i, raison: "prix et montants interdits" },
  {
    motif:
      /\b(?:il\s+vous\s+reste|plus\s+que|derni[èe]re\s+chance|ne\s+manquez\s+pas|d[ée]p[êe]chez|jours?\s+restants?|compte\s+[àa]\s+rebours|j-\d)/i,
    raison: "compte à rebours et formules de pression interdits",
  },
  { motif: /\b(?:tu|toi|ton|tes)\b/i, raison: "vouvoiement obligatoire" },
];

export interface ContexteTexte {
  role: Role;
  /** Source https associée à une donnée chiffrée (rôle `donnees` seulement). */
  source?: string | undefined;
  /** Vrai pour un texte alternatif (« réseaux sociaux » y est permis, ce que le motif accepte déjà). */
  alt?: boolean | undefined;
}

/** Les chiffres et pourcentages ne passent que dans `donnees`, avec une source https. */
export const chiffreAdmis = (role: Role, source?: string): boolean =>
  role === "donnees" && typeof source === "string" && /^https:\/\/\S+$/.test(source);

/** Liste des infractions d'un texte (tableau vide = texte conforme). */
export function verifierTexte(texte: string, contexte: ContexteTexte): string[] {
  const infractions: string[] = [];
  for (const regle of INTERDITS) {
    if (regle.motif.test(texte) && !(contexte.alt && regle.sauf?.(texte)))
      infractions.push(regle.raison);
  }
  if (/\d/.test(texte) && !chiffreAdmis(contexte.role, contexte.source)) {
    infractions.push("chiffre interdit hors rôle « donnees » avec source https");
  }
  if (/%|pour\s+cent/i.test(texte) && !chiffreAdmis(contexte.role, contexte.source)) {
    infractions.push("pourcentage sans source");
  }
  return infractions;
}

// ───────────────────────────── schémas ─────────────────────────────

/** Racines d'images admises : fichiers de la banque de la marque seulement (jamais de tiers). */
export const RACINES_IMAGES_ADMISES = ["/images/axion-ia-", "/illustrations/"] as const;
const SRC_PHOTO = z
  .string()
  .regex(
    /^\/(?:images\/axion-ia-|illustrations\/)[a-z0-9][a-z0-9._/-]*\.(?:webp|jpe?g|png)$/,
    "photo hors banque de la marque",
  )
  .refine((s) => !s.includes(".."), "chemin invalide");

export const MOTIFS = ["arches", "soleil", "galets", "vagues"] as const;
export type Motif = (typeof MOTIFS)[number];

const VISUEL = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("photo"), src: SRC_PHOTO, alt: z.string().min(5).max(140) }),
    z.object({ type: z.literal("motif"), motif: z.enum(MOTIFS) }),
  ])
  .optional();
export type Visuel = z.infer<typeof VISUEL>;

const titre = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .refine((s) => compterMots(s) <= MOTS_TITRE_MAX, `${MOTS_TITRE_MAX} mots au plus`);
const rubrique = z.enum(RUBRIQUES).default("generale");
const court = (max: number) => z.string().trim().min(1).max(max);

const BASE = {
  titre,
  accent: court(30).optional(),
  sousTitre: court(120).optional(),
  rubrique,
  visuel: VISUEL,
};

/** Champs dont le contenu est une source ou un chemin, pas un texte affiché. */
const CHAMPS_TECHNIQUES = new Set([
  "source",
  "src",
  "type",
  "motif",
  "rubrique",
  "accord",
  "famille",
  "ton",
]);

function textesAffiches(valeur: unknown, cle = ""): string[] {
  if (typeof valeur === "string") return CHAMPS_TECHNIQUES.has(cle) ? [] : [valeur];
  if (Array.isArray(valeur)) return valeur.flatMap((v) => textesAffiches(v, cle));
  if (valeur && typeof valeur === "object") {
    return Object.entries(valeur).flatMap(([k, v]) => textesAffiches(v, k));
  }
  return [];
}

/** Applique les règles de contenu et l'accent (un mot du titre) à un schéma d'objet. */
function avecRegles<S extends z.ZodTypeAny>(role: Role, schema: S) {
  return schema.superRefine((valeur: Record<string, unknown>, ctx) => {
    const source = typeof valeur.source === "string" ? valeur.source : undefined;
    for (const t of textesAffiches(valeur)) {
      for (const raison of verifierTexte(t, { role, source })) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${raison} : « ${t} »` });
      }
    }
    const { accent, titre: t } = valeur as { accent?: string; titre?: string };
    if (
      accent &&
      t &&
      !t.split(/\s+/).some((m) => m.endsWith(accent) && compterMots(accent) === 1)
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "l'accent doit être UN mot du titre" });
    }
  }) as unknown as S;
}

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

export const SCHEMAS = {
  marque: avecRegles(
    "marque",
    z.object({
      ...BASE,
      titre: titre.default("Transformer votre entreprise par l'IA"),
      accent: court(30).default("IA"),
      sousTitre: court(120).default("Entreprise française. Nous auditons, formons et réalisons."),
    }),
  ),
  /** Carte service : fond orange (mandarine) ou safran. */
  service: avecRegles(
    "service",
    z.object({ ...BASE, ton: z.enum(["orange", "safran"]).default("orange") }),
  ),
  article: avecRegles(
    "article",
    z.object({
      ...BASE,
      auteur: court(40).default("Williams Jullin"),
      categorie: court(30).optional(),
    }),
  ),
  citation: avecRegles(
    "citation",
    z.object({
      citation: z
        .string()
        .trim()
        .min(5)
        .max(160)
        .refine((s) => compterMots(s) <= 18, "18 mots au plus"),
      auteur: court(40),
      fonction: court(50).optional(),
      accent: court(30).optional(),
      rubrique,
      visuel: VISUEL,
    }),
  ),
  donnees: avecRegles(
    "donnees",
    z.object({
      ...BASE,
      chiffre: z
        .string()
        .trim()
        .regex(/^\d[\d\s.,]{0,9}\s?%?$/, "un chiffre, pas une phrase"),
      legende: court(80),
      source: z
        .string()
        .url()
        .regex(/^https:\/\//, "source en https obligatoire"),
    }),
  ),
  ville: avecRegles(
    "ville",
    z.object({ ville: court(60), departement: court(60).optional(), rubrique, visuel: VISUEL }),
  ),
  evenement: avecRegles(
    "evenement",
    z.object({
      ...BASE,
      rubrique: z.enum(RUBRIQUES).default("evenements"),
      lieu: court(40),
      /** Facultatif : un événement itinérant (le Tour) n'a pas de mois. */
      mois: z.enum(MOIS).optional(),
    }),
  ),
  offre: avecRegles(
    "offre",
    z.object({
      ...BASE,
      /** Mot porté par l'objet encre incliné devant le soleil (« Guide », « Diagnostic IA »…). */
      objet: court(24).default("Guide"),
      /** Cachet safran (« Guide PDF »). Jamais « Gratuit » seul : il faut dire de quoi il s'agit. */
      cachet: court(24)
        .refine((s) => !/^\s*gratuit(?:e|s|es)?\s*$/i.test(s), "« Gratuit » ne s'écrit jamais seul")
        .optional(),
    }),
  ),
  // `cle` (slug de la page) choisit, par hachage stable, un portrait de la banque figée du
  // fondateur (`src/lib/equipe/photo-fondateur-banque.ts`). Sans clé : portrait par défaut.
  fondateur: avecRegles(
    "fondateur",
    z.object({
      cle: z
        .string()
        .trim()
        .max(120)
        .regex(/^[a-z0-9/_-]*$/)
        .optional(),
    }),
  ),
  collaborateur: avecRegles(
    "collaborateur",
    z.object({
      prenom: court(30),
      ville: court(40).optional(),
      departement: court(40).optional(),
      accord: z.enum(["f", "m", "n"]).default("n"),
      famille: z.enum(["elle", "lui", "neutre"]).default("neutre"),
      // Pas de champ photo : le dépôt est public, aucune photo de collaborateur n'y est commitée.
      // Silhouette seule, tant que les photos ne viennent pas d'un stockage hors dépôt.
    }),
  ),
  "hub-equipe": avecRegles(
    "hub-equipe",
    z.object({
      ...BASE,
      titre: titre.default("L'équipe Axion-IA.com"),
      accent: court(30).default("équipe"),
      sousTitre: court(120).default("Des collaborateurs partout en France."),
    }),
  ),
  rejoindre: avecRegles(
    "rejoindre",
    z.object({
      ...BASE,
      titre: titre.default("Rejoignez l'équipe"),
      accent: court(30).default("équipe"),
      sousTitre: court(120).default("Présentez Axion-IA.com autour de vous."),
    }),
  ),
} as const satisfies Record<Role, z.ZodTypeAny>;

export type DonneesRole<R extends Role> = z.infer<(typeof SCHEMAS)[R]>;
export type DonneesEntree<R extends Role> = z.input<(typeof SCHEMAS)[R]>;

export const estRole = (v: unknown): v is Role =>
  typeof v === "string" && (ROLES as readonly string[]).includes(v);
