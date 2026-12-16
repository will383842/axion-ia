// Contrat PUR du corps de requête `POST /api/interne/epingles` (plan § 2.2, § 2.8).
//
// S-1 ne contient ni route, ni lecture de base, ni affichage : seulement le schéma Zod, les
// bornes par type de visuel et la validation croisée (chemin, texte, image). La route (S-2)
// et le composant (S-3) s'appuient dessus.

import { z } from "zod";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { cheminDepuisLien } from "./chemin-page";
import { estRouteAvecInfographies } from "./routes-avec-infographies";
import { premierTexteInterdit } from "./textes-interdits";

export const VERSION_CONTRAT = 1 as const;

/** Crédit visible partout (légende, JSON-LD, XMP) : la dénomination légale, décision W1 = A. */
export const CREDIT_VISIBLE: string = IDENTITE_LEGALE.legalName;

/** Types de visuels connus du contrat. Seul `epingle` est reçu en V1. */
export const TYPES_VISUEL = ["epingle", "story", "carrousel", "video"] as const;
export type TypeVisuel = (typeof TYPES_VISUEL)[number];
export const TYPES_RECUS_V1 = ["epingle"] as const;

export const PERSONNES = ["aucune", "williams"] as const;
export const LICENCES_TIERS = ["unsplash"] as const;

/** Hôte et préfixe figés du relais du Studio (SSRF : aucun autre hôte n'est téléchargé). */
export const HOTE_RELAIS_STUDIO = "studio.axion-ia.com";
export const PREFIXE_RELAIS_STUDIO = "/api/medias-publics/";
export const TAILLE_MAX_IMAGE_OCTETS = 20 * 1024 * 1024;
export const MIMES_IMAGE = ["image/png", "image/jpeg"] as const;

export type BornesVisuel = {
  /** `null` = type pas encore reçu (V4, à part). */
  ratios: ReadonlyArray<{ largeur: number; hauteur: number }> | null;
  /** Tolérance relative sur le ratio (0,01 = ±1 %). */
  tolerance: number;
  largeurMin: number;
  imagesMin: number;
  imagesMax: number;
  /** Vrai si toutes les images d'un même visuel doivent partager le même ratio. */
  memeRatio: boolean;
};

/** Plan § 2.8, table des formats. */
export const BORNES_PAR_TYPE: Readonly<Record<TypeVisuel, BornesVisuel>> = {
  epingle: {
    ratios: [{ largeur: 2, hauteur: 3 }],
    tolerance: 0.01,
    largeurMin: 1000,
    imagesMin: 1,
    imagesMax: 1,
    memeRatio: true,
  },
  story: {
    ratios: [{ largeur: 9, hauteur: 16 }],
    tolerance: 0.01,
    largeurMin: 1080,
    imagesMin: 1,
    imagesMax: 1,
    memeRatio: true,
  },
  carrousel: {
    ratios: [
      { largeur: 1, hauteur: 1 },
      { largeur: 4, hauteur: 5 },
    ],
    tolerance: 0.01,
    largeurMin: 1080,
    imagesMin: 2,
    imagesMax: 10,
    memeRatio: true,
  },
  video: {
    ratios: null,
    tolerance: 0,
    largeurMin: 0,
    imagesMin: 0,
    imagesMax: 0,
    memeRatio: false,
  },
};

/** Vrai si largeur × hauteur respecte un ratio permis du type, à la tolérance près. */
export function ratioPermis(type: TypeVisuel, largeur: number, hauteur: number): boolean {
  const b = BORNES_PAR_TYPE[type];
  if (!b.ratios || hauteur <= 0) return false;
  const reel = largeur / hauteur;
  return b.ratios.some((r) => Math.abs(reel / (r.largeur / r.hauteur) - 1) <= b.tolerance);
}

const SANS_CONTROLE = /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]*$/;
const texte = (min: number, max: number) =>
  z.string().min(min).max(max).regex(SANS_CONTROLE, "caractère de contrôle interdit");

const urlHttps = (max: number) =>
  z
    .string()
    .max(max)
    .url()
    .refine((u) => u.startsWith("https://"), "https obligatoire");

export const SourceSchema = z.discriminatedUnion("genre", [
  z
    .object({
      genre: z.literal("maison"),
      photographe: z.null().optional(),
      urlPhoto: z.null().optional(),
      licence: z.null().optional(),
    })
    .strict(),
  z
    .object({
      genre: z.literal("tiers"),
      photographe: texte(1, 255),
      urlPhoto: urlHttps(500),
      licence: z.enum(LICENCES_TIERS),
    })
    .strict(),
]);
export type Source = z.infer<typeof SourceSchema>;

export const ImageSchema = z
  .object({
    url: urlHttps(2000).refine((u) => {
      try {
        const x = new URL(u);
        return (
          x.hostname === HOTE_RELAIS_STUDIO &&
          !x.port &&
          !x.username &&
          !x.password &&
          x.pathname.startsWith(PREFIXE_RELAIS_STUDIO)
        );
      } catch {
        return false;
      }
    }, "image : hôte du relais Studio seulement"),
    sha256: z.string().regex(/^[0-9a-f]{64}$/, "sha256 : 64 caractères hexadécimaux minuscules"),
    largeur: z.number().int().positive().max(10000),
    hauteur: z.number().int().positive().max(10000),
    mime: z.enum(MIMES_IMAGE),
    taille: z.number().int().positive().max(TAILLE_MAX_IMAGE_OCTETS),
  })
  .strict();

const NOM_FICHIER = /^[a-z0-9-]{3,80}$/;
const DATE_DANS_NOM = /(?:^|-)(?:20\d{2}-?\d{2}(?:-?\d{2})?|\d{8})(?:-|$)/;

export const CorpsEpingleSchema = z
  .object({
    version: z.literal(VERSION_CONTRAT),
    type: z.enum(TYPES_RECUS_V1, { errorMap: () => ({ message: "type pas encore reçu" }) }),
    visuelId: z.string().regex(/^vis_[A-Za-z0-9_-]{1,59}$/, "visuelId : vis_ + 1 à 59 caractères"),
    index: z.number().int().min(0).max(9),
    chemin: z
      .string()
      .max(300)
      .regex(/^\/fr(?:\/[a-z0-9_-]+)+$/, "chemin : FR, sans paramètres ni / final"),
    lienZernio: urlHttps(1000),
    image: ImageSchema,
    source: SourceSchema,
    personne: z.enum(PERSONNES),
    texteAlternatif: texte(80, 500),
    legende: texte(10, 160),
    texteInfographie: texte(0, 2000).nullish(),
    titre: texte(1, 160),
    nomFichier: z
      .string()
      .regex(NOM_FICHIER, "nomFichier : 3 à 80 caractères [a-z0-9-]")
      .refine((n) => !n.includes("axion"), "nomFichier : sans « axion »")
      .refine((n) => !DATE_DANS_NOM.test(n), "nomFichier : sans date"),
    creeLe: z.string().datetime(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const ajoute = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });

    // Chemin : liste fermée, et identique au calcul depuis `lienZernio` (301 comprises).
    if (!estRouteAvecInfographies(c.chemin)) ajoute(["chemin"], "page sans emplacement");
    const calcule = cheminDepuisLien(c.lienZernio);
    if (!calcule) ajoute(["lienZernio"], "lien hors du site (https://axion-ia.com attendu)");
    else if (calcule.chemin !== c.chemin) ajoute(["chemin"], "chemin incohérent avec lienZernio");

    // Image : bornes du type.
    const b = BORNES_PAR_TYPE[c.type];
    if (c.image.largeur < b.largeurMin)
      ajoute(["image", "largeur"], `image : largeur minimale ${b.largeurMin}`);
    if (!ratioPermis(c.type, c.image.largeur, c.image.hauteur))
      ajoute(["image", "hauteur"], "image : ratio hors bornes du type");
    if (c.index >= b.imagesMax) ajoute(["index"], "index hors bornes du type");

    // Textes : liste partagée § 2.7.
    const champs: Array<[string, string | null | undefined]> = [
      ["texteAlternatif", c.texteAlternatif],
      ["legende", c.legende],
      ["titre", c.titre],
      ["texteInfographie", c.texteInfographie],
    ];
    for (const [nom, valeur] of champs) {
      if (!valeur) continue;
      const interdit = premierTexteInterdit(valeur, c.chemin);
      if (interdit) ajoute([nom], interdit.message);
    }
  });

export type CorpsEpingle = z.infer<typeof CorpsEpingleSchema>;

/** Corps du `DELETE` : toutes les images du visuel, ou une seule avec `index`. */
export const CorpsRetraitSchema = z
  .object({
    version: z.literal(VERSION_CONTRAT),
    visuelId: z.string().regex(/^vis_[A-Za-z0-9_-]{1,59}$/),
    index: z.number().int().min(0).max(9).optional(),
  })
  .strict();
export type CorpsRetrait = z.infer<typeof CorpsRetraitSchema>;
