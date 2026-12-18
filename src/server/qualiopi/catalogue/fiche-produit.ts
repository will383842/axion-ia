/**
 * Fiche produit du catalogue (v1), options de devis et extension de ligne — PUR (R0).
 *
 * Aucun import Prisma ni serveur : seulement Zod. La colonne `catalogue_produits.nature` est un
 * VARCHAR sans CHECK, validé ICI. Aucun montant par défaut : tout vient de la saisie.
 * Aucun lecteur n'est branché en R0 (ni écran, ni PDF, ni worker).
 */
import { z } from "zod";

export const NATURES_PRODUIT = [
  "formation",
  "journee",
  "audit",
  "conseil",
  "integration",
  "automatisation",
  "abonnement",
  "coaching",
  "site_web",
  "autre",
] as const;
export type NatureProduit = (typeof NATURES_PRODUIT)[number];

export const LIBELLES_NATURE_PRODUIT: Record<NatureProduit, string> = {
  formation: "Formation",
  journee: "Journée",
  audit: "Audit",
  conseil: "Conseil",
  integration: "Intégration",
  automatisation: "Automatisation",
  abonnement: "Abonnement",
  coaching: "Coaching",
  site_web: "Site web",
  autre: "Autre",
};

export const natureProduit = z.enum(NATURES_PRODUIT);

/** Entier signé borné à ±100 000 000 centimes (1 M€) par option. */
export const DELTA_CENTS_MAX = 100_000_000;
export const OPTIONS_MAX_PAR_DEVIS = 10;
const centsPositifs = z.number().int().min(0).max(2_000_000_000);
const texte = (max: number) => z.string().trim().min(1).max(max);

/* ------------------------------------------------------------------ options de devis */

export const UNITES_OPTION = ["forfait", "personne", "heure"] as const;

export const optionDevisV1 = z
  .object({
    code: texte(40),
    libelle: texte(200),
    benefice: texte(500),
    deltaHtCents: z.number().int().min(-DELTA_CENTS_MAX).max(DELTA_CENTS_MAX),
    tauxTvaPercent: z.number().min(0).max(100).optional(),
    unite: z.enum(UNITES_OPTION),
    quantiteMax: z.number().int().min(1).max(10_000),
    cocheParDefaut: z.boolean(),
    produitCode: texte(40).optional(),
    contrepartie: texte(500).optional(),
  })
  .strict();
export type OptionDevisV1 = z.infer<typeof optionDevisV1>;

/** Tableau d'options d'un devis : ≤ 10, codes uniques. */
export const optionsDevisV1 = z
  .array(optionDevisV1)
  .max(OPTIONS_MAX_PAR_DEVIS, `Un devis porte au plus ${OPTIONS_MAX_PAR_DEVIS} options.`)
  .superRefine((opts, ctx) => {
    const vus = new Set<string>();
    opts.forEach((o, i) => {
      if (vus.has(o.code)) {
        ctx.addIssue({
          code: "custom",
          path: [i, "code"],
          message: `Code d'option en double : ${o.code}.`,
        });
      }
      vus.add(o.code);
    });
  });

/**
 * Vrai si le total reste ≥ 0 pour TOUTE combinaison d'options : on prend toutes les options
 * négatives à leur `quantiteMax` (le pire cas) ; les options positives ne comptent pas.
 */
export function totalMinimalPositif(
  baseHtCents: number,
  options: readonly Pick<OptionDevisV1, "deltaHtCents" | "quantiteMax">[],
): boolean {
  const pire = options.reduce(
    (s, o) => (o.deltaHtCents < 0 ? s + o.deltaHtCents * o.quantiteMax : s),
    baseHtCents,
  );
  return pire >= 0;
}

/* ------------------------------------------------------------------ fiche produit */

const composant = z
  .object({ libelle: texte(200), nature: natureProduit, montantHtCents: centsPositifs })
  .strict();
const livrable = z
  .object({
    picto: texte(40).optional(),
    nom: texte(200),
    benefice: texte(500),
    inclusBonus: z.boolean(),
  })
  .strict();
const etape = z.object({ quand: texte(120), quoi: texte(500) }).strict();
const deroule = z.object({ heure: texte(40), etape: texte(200), resultat: texte(500) }).strict();
const chiffreCle = z.object({ valeur: texte(40), libelle: texte(120) }).strict();

export const ficheProduitV1 = z
  .object({
    v: z.literal(1),
    surtitre: texte(120).optional(),
    accroche: texte(300).optional(),
    promesseCourte: texte(300).optional(),
    /** 0 à 3 en brouillon ; exactement 3 pour activer (cf. `peutEtreActive`). */
    avantages: z.array(texte(200)).max(3).default([]),
    livrables: z.array(livrable).default([]),
    etapesApresSignature: z.array(etape).default([]),
    composants: z.array(composant).default([]),
    deroule: z.array(deroule).default([]),
    chiffresCles: z.array(chiffreCle).max(3).default([]),
    optionsParDefaut: z.array(optionDevisV1).max(OPTIONS_MAX_PAR_DEVIS).default([]),
    acompteParDefautPct: z.number().int().min(0).max(100).optional(),
    validiteJours: z.number().int().min(1).max(3650).optional(),
    brasDroitIaInclus: z.boolean().default(false),
    attestationFormation: z.boolean().default(false),
    abonnement: z
      .object({
        prixMensuelHtCents: centsPositifs,
        engagementMois: z.number().int().min(0).max(120),
        preavisMois: z.number().int().min(0).max(24),
      })
      .strict()
      .optional(),
    integration: z
      .object({
        outilsClient: z.array(texte(120)).max(30),
        delaiMiseEnService: texte(120),
        periodeAjustementsJours: z.number().int().min(0).max(365),
      })
      .strict()
      .optional(),
    engagementDonnees: texte(1000).optional(),
    promesseRemboursement: z
      .object({
        seuilEuros: z.number().int().min(0).max(1_000_000),
        texte: texte(1000),
        exclusions: texte(1000),
        articleCgv: texte(40),
      })
      .strict()
      .optional(),
    ancrageMarche: z
      .object({
        texte: texte(500),
        sourceUrl: z.string().url().max(500),
        dateVerification: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date AAAA-MM-JJ attendue."),
      })
      .strict()
      .optional(),
  })
  .strict();
export type FicheProduitV1 = z.infer<typeof ficheProduitV1>;

/** Ce que `peutEtreActive` lit d'un produit (forme neutre, sans Prisma). */
export interface ProduitPourActivation {
  readonly nature: string;
  readonly prixPublicHtCents: number | null;
  readonly offreSiteId: string | null;
  readonly fiche: unknown;
}

/** Liste des erreurs, en français, qui empêchent d'activer le produit. Vide = activable. */
export function peutEtreActive(produit: ProduitPourActivation): string[] {
  const erreurs: string[] = [];
  if (!(NATURES_PRODUIT as readonly string[]).includes(produit.nature)) {
    erreurs.push(`Nature « ${produit.nature} » inconnue.`);
  }
  const lue = ficheProduitV1.safeParse(produit.fiche);
  if (!lue.success) {
    erreurs.push("La fiche est illisible ou invalide.");
    return erreurs;
  }
  const fiche = lue.data;
  if (fiche.avantages.length !== 3) {
    erreurs.push(`Il faut exactement 3 avantages pour activer (${fiche.avantages.length} saisis).`);
  }
  if (fiche.livrables.length < 1) erreurs.push("Il faut au moins 1 livrable pour activer.");
  if (produit.nature === "journee") {
    if (fiche.composants.length === 0) {
      erreurs.push("Une journée doit détailler ses composants.");
    } else if (produit.prixPublicHtCents === null) {
      erreurs.push("Une journée avec composants doit porter un prix public.");
    } else {
      const somme = fiche.composants.reduce((s, c) => s + c.montantHtCents, 0);
      if (somme !== produit.prixPublicHtCents) {
        erreurs.push(
          `La somme des composants (${somme} centimes HT) doit égaler le prix (${produit.prixPublicHtCents} centimes HT).`,
        );
      }
    }
  }
  const aFormation =
    produit.nature === "formation" || fiche.composants.some((c) => c.nature === "formation");
  if (aFormation && !produit.offreSiteId) {
    erreurs.push("Un produit qui contient une formation doit être rattaché à une offre du site.");
  }
  return erreurs;
}

/* ------------------------------------------------------------------ extension de ligne de devis */

export const photoProduit = z
  .object({
    code: texte(40),
    version: z.number().int().min(1),
    nom: texte(200),
    nature: natureProduit,
    avantages: z.array(texte(200)).max(3),
    livrables: z.array(livrable),
    etapesApresSignature: z.array(etape),
    composants: z.array(composant),
  })
  .strict();
export type PhotoProduit = z.infer<typeof photoProduit>;

/** Champs facultatifs ajoutés à une ligne de devis ; une ligne libre n'en porte aucun. */
export const extensionLigneProduit = z.object({
  produitCode: texte(40).optional(),
  nature: natureProduit.optional(),
  produit: photoProduit.optional(),
});
export type ExtensionLigneProduit = z.infer<typeof extensionLigneProduit>;
