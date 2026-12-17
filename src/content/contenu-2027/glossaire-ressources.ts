/**
 * Surcouche `contenu-2027` de la famille Glossaire, Ressources, Baromètre (décision PC-D14, option b).
 *
 * Les textes partagés (glossaire de référence, baromètre, FAQ) restent INCHANGÉS dans leur source : l'ancienne
 * version des pages les lit toujours telle quelle, donc rien ne bouge avant la bascule. Seul le NOUVEAU corps lit
 * cette surcouche, par identifiant. Chaque ligne cite la décision du registre qui la motive.
 * Un test d'écart (`glossaire-ressources.spec.tsx`) vérifie que chaque clé existe dans la source et que la surcouche ne
 * change que ce qui est écrit ici.
 */

import { PAYANT_IMPACT } from "@/content/barometre-2027/donnees";
import { GLOSSARY_OFFERS, type GlossaryOffer } from "@/content/glossary-extension";

/** Libellé de l'offre « mise en place » : celui du registre de navigation (jamais « Implémentation IA »). */
export const LIBELLE_OFFRES_2027: Partial<Record<GlossaryOffer, string>> = {
  automatisations: "découvrez notre service de mise en place de l’IA",
};

export function offreFiche2027(offre: GlossaryOffer) {
  const base = GLOSSARY_OFFERS[offre];
  return { ...base, lien: LIBELLE_OFFRES_2027[offre] ?? base.lien };
}

/** Libellé d'une question de la FAQ liée à une fiche (surcouche par identifiant de FAQ). */
export const LIBELLES_FAQ_2027: Readonly<Record<string, string>> = {
  // Registre de navigation : jamais « obligatoire » ni « obligations » pour l'AI Act.
  "ai-act-2026": "AI Act : former vos équipes (article 4)",
};

/**
 * Remplacements de texte du baromètre, par fragment exact de la source (registre § 7 : « chiffre d'affaires »
 * écarté). Le chiffre lui-même n'est jamais touché.
 */
export const REMPLACEMENTS_BAROMETRE_2027: ReadonlyArray<readonly [string, string]> = [
  ["un gain de temps ou de chiffre d'affaires", "un gain de temps ou de résultat financier"],
];

export function payantImpact2027(): string[] {
  return PAYANT_IMPACT.map((p) =>
    REMPLACEMENTS_BAROMETRE_2027.reduce((t, [de, vers]) => t.replace(de, vers), p),
  );
}

/**
 * Méta-descriptions de fiche écrites à la main (lot éditorial, décision 2 de la présentation : à écrire à la main
 * plutôt que tirées de la définition). Vide tant que le lot n'est pas livré : la fiche garde alors la méta actuelle
 * (`glossaryMetaDescription`), donc aucune perte de SEO. 120 à 155 caractères, ne finit jamais par « … ».
 */
export const METAS_FICHES_2027: Readonly<Record<string, string>> = {};
