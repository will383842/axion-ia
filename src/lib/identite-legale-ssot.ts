// SSOT des littéraux d'identité légale — MODULE PUR, zéro import.
//
// ── POURQUOI CE FICHIER EXISTE ──────────────────────────────────────────────
//
// La raison sociale vivait dans `src/lib/brand.ts`, et `identite-legale-registre.spec.ts`
// interdit — à juste titre — toute recopie littérale ailleurs sous `src/` :
// elle avait déjà divergé en sept copies, dont l'une écrivait « Axion-IA SAS »
// (avec trait d'union) là où le Kbis porte « AXION IA ». Un caractère d'écart
// casse le rapprochement d'entité que Google fait avec SIRENE et l'INPI.
//
// Mais `brand.ts` fait `import { env } from "@/env"`. Or le pied de page légal
// des e-mails est rendu dans le worker BullMQ, hors requête, et ce chemin ne
// charge PAS `@/env` aujourd'hui : la convention du dépôt (cf. l'en-tête de
// `server/qualiopi/config/flag.ts`) est de lire `process.env` brut sur ce
// trajet, « pour ne pas toucher la validation Zod des secrets prod ».
//
// Les deux règles sont justes, et elles se contredisaient :
//   • dériver plutôt que recopier → importer `brand.ts` ;
//   • garder le rendu d'e-mail pur → ne pas importer `brand.ts`.
//
// On sort du dilemme en déplaçant le littéral, pas en choisissant un camp : les
// valeurs figées descendent ici, dans un module SANS AUCUN IMPORT, et les deux
// côtés en dérivent. `brand.ts` continue d'exposer `legalName` (rien ne change
// pour ses appelants), et `lib/email/legal-footer.ts` lit la même source sans
// rien traîner avec elle.
//
// ── CE QUI A LE DROIT DE FIGURER ICI ────────────────────────────────────────
//
// Uniquement ce qui est PUBLIC et FIGÉ à un registre : dénomination, adresse du
// siège, SIREN, SIRET, TVA intracommunautaire. Ces valeurs ne changent qu'au
// prix d'une formalité (transfert de siège, changement de dénomination) qui
// passera de toute façon par une modification de code.
//
// ⛔ Rien de configurable. `COMPANY_ADDRESS` a produit une entité à DEUX
// adresses en production le 02/08/2026 — présente au runtime, absente au SSG,
// et sans le complément de domiciliation. Une adresse de siège n'est pas un
// réglage : la rendre configurable garantit qu'elle re-divergera.
//
// Source : Kbis (RCS Grenoble, à jour au 30/07/2026, n° de gestion 2026B01964)
// et avis de situation SIRENE du 02/08/2026, qui concordent.

export const IDENTITE_LEGALE = {
  /**
   * Dénomination immatriculée EXACTE — « AXION IA », **sans trait d'union**,
   * suivie de la forme sociale.
   *
   * 🔴 NE PAS réaligner sur la marque commerciale « Axion-IA » : c'est ce champ
   * que Google rapproche des registres pour fusionner l'entité, et un tiret ici
   * ne matche AUCUN registre. Le tiret appartient à `BRAND.name`.
   */
  legalName: "AXION IA SAS",

  /** Forme juridique en toutes lettres (LCEN art. 1-1). */
  legalFormFr: "SAS française",
  legalFormEn: "French company (SAS)",

  /**
   * Adresse du siège, en composants.
   *
   * 🔴 `complement` fait partie de l'adresse immatriculée : SIRENE le porte sur
   * sa propre ligne. Gardé pour les documents émis, ne pas « nettoyer » ici ; il n'est
   * affiché ni sur le site ni dans les e-mails (`adresseSiegeSansComplement`).
   */
  rue: "11 Avenue Paul Verlaine",
  complement: "ELITE BUREAUX - boîte 53",
  codePostal: "38100",
  ville: "Grenoble",
  pays: "France",

  /** SIREN à 9 chiffres — l'identifiant que la LCEN exige d'afficher. */
  siren: "108018631",
  /** SIRET du siège (SIREN + NIC 00011), clé de Luhn valide. */
  siret: "10801863100011",
  /** TVA intracommunautaire — clé 51 + SIREN. */
  vat: "FR51108018631",
} as const;

/**
 * Identifiant Wikidata de l'entité Axion-IA.com (élément créé et vérifié).
 *
 * Littéral unique : le build GitHub Actions ne voit pas les variables Coolify,
 * donc `WIKIDATA_QNUMBER_AXIONIA` seule laissait le `sameAs` vide dans le HTML
 * pré-rendu. La variable d'environnement peut toujours le surcharger
 * (voir `seo/wikidata-sameas.ts`).
 */
export const WIKIDATA_QNUMBER_AXIONIA_DEFAUT = "Q142257889";

/**
 * Coordonnées de contact PUBLIQUES — littéraux uniques (audit du 2026-11-11).
 *
 * Ce ne sont pas des valeurs de registre, mais elles posent le même problème
 * que la raison sociale : le pied de page des e-mails (rendu dans le worker,
 * sans `@/env`) et les données structurées du site (`brand.ts` → `seo*.ts`)
 * en ont besoin tous les deux. Elles vivaient en deux copies
 * (`EMAIL_LEGAL.contactEmail` et `CONTACT_PUBLIC.email`) ; elles descendent ici
 * pour que les deux côtés en dérivent.
 *
 * - `contactEmail` : boîte de contact réellement joignable (Zoho Mail Lite),
 *   cible du `Reply-To` de tous les envois.
 * - `linkedinEntreprise` : page ENTREPRISE LinkedIn (vanity confirmé par Will
 *   le 2026-06-05), jamais le profil personnel du fondateur.
 *
 * ⛔ Rien de configurable ICI. La seule surcharge tolérée est celle qui
 * existait déjà : `COMPANY_LINKEDIN` dans le gabarit d'e-mail (`_layout.tsx`).
 */
export const COORDONNEES_PUBLIQUES = {
  contactEmail: "contact@axion-ia.com",
  linkedinEntreprise: "https://www.linkedin.com/company/axion-ia-france",
} as const;

/** Adresse du siège sur une ligne, complément compris (documents émis). */
export function adresseSiegeUneLigne(): string {
  const i = IDENTITE_LEGALE;
  return `${i.rue}, ${i.complement}, ${i.codePostal} ${i.ville}, ${i.pays}`;
}

/** Adresse du siège AFFICHÉE dans les e-mails : sans le complément, comme sur `/mentions-legales`. */
export function adresseSiegeSansComplement(): string {
  const i = IDENTITE_LEGALE;
  return `${i.rue}, ${i.codePostal} ${i.ville}, ${i.pays}`;
}
