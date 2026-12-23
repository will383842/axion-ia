/**
 * Sources officielles des chiffres affichés sur les pages région et ville (audit GEO V2, lot L23).
 * Les populations des communes (`villes/data`) et des régions (`regions.ts`) sont les populations de
 * référence 2023 de l'INSEE ; Mayotte : recensement, population au 1er janvier 2026.
 */
export interface SourceOfficielle {
  readonly libelle: string;
  readonly url: string;
}

export function sourcePopulationRegion(slug: string): SourceOfficielle {
  return slug === "mayotte"
    ? {
        libelle: "INSEE, recensement de Mayotte, population au 1er janvier 2026",
        url: "https://www.insee.fr/fr/information/9022279",
      }
    : {
        libelle: "INSEE, populations de référence 2023 des régions",
        url: "https://www.insee.fr/fr/statistiques/8680653?sommaire=8681011",
      };
}

export function sourcePopulationVille(inseeCode: string): SourceOfficielle {
  return {
    libelle: "INSEE, dossier complet de la commune (population de référence)",
    url: `https://www.insee.fr/fr/statistiques/2011101?geo=COM-${inseeCode}`,
  };
}

/** Pour les listes de toutes les régions (hub), Mayotte comprise. */
export const SOURCE_POPULATIONS_REGIONS: SourceOfficielle = {
  libelle:
    "INSEE, populations de référence 2023 ; Mayotte : recensement, population au 1er janvier 2026",
  url: "https://www.insee.fr/fr/statistiques/8680653?sommaire=8681011",
};

/** Source des secteurs cités, quand ce sont les secteurs vérifiés de la ville (jamais ceux d'un texte). */
export function sourceSecteurs(ville: {
  readonly economicData?: {
    readonly topSectorsNaf?: ReadonlyArray<{ readonly source: string }>;
  };
}): SourceOfficielle | null {
  const url = ville.economicData?.topSectorsNaf?.[0]?.source;
  return url?.startsWith("https://")
    ? { libelle: "secteurs les plus présents dans la commune", url }
    : null;
}
