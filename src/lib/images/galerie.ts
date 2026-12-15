/**
 * Galerie d'images régénérée avec les cartes du système (lot 7) : pour chaque fichier de
 * `public/images/axion-ia-*.webp`, une carte du système aux MÊMES slugs et aux MÊMES dimensions.
 * Fonctions pures (testées) ; l'écriture des fichiers est dans `regenerer-galerie.ts`.
 *
 * - villes (`hero-ville-<ville>-…`) : rôle « ville », nom accentué des données INSEE ;
 * - autres : rôle « service », titre accentué du THÈME de la galerie (`classement.ts`), sinon
 *   titre générique de la rubrique. Jamais de chiffre, de prix ni de mot interdit (`SCHEMAS`).
 * - NON régénérés (`estConserve`) : photos de personnes (fondateur, équipes, groupes), logos et
 *   icônes de la marque.
 */
import { THEMES, THEME_DES_IMAGES } from "../../content/galerie/classement";
import { getAllVilleSlugs, getVilleCore } from "../../content/villes/core";
import type { Rubrique } from "./charte";
import type { NomFormat } from "./formats";
import { SCHEMAS, type Role } from "./regles";

export const estConserve = (slug: string): boolean =>
  /williams|jullin|fondateur|(^|-)photo(-|$)|portrait|equipe-|groupe|-logo-|-icone-|^axion-ia-logo/.test(
    slug,
  );

export function rubriquePourSlug(slug: string): Rubrique {
  if (/audit|diagnostic/.test(slug)) return "audit";
  if (/formation|atelier|acculturation|intervention/.test(slug)) return "formation";
  if (/automat|flux|relance|commande|facture|devis|tri-|email|stock|onboarding|cv/.test(slug))
    return "automatisation";
  if (/1to1|coaching|dirigeant|conseil/.test(slug)) return "conseil";
  return "generale";
}

const TITRE_REPLI: Record<Rubrique, string> = {
  generale: "Transformer votre entreprise par l'IA",
  formation: "Former vos équipes à l'IA",
  audit: "Auditer votre entreprise avec l'IA",
  automatisation: "Automatiser vos tâches avec l'IA",
  conseil: "Être accompagné dans votre démarche IA",
  metiers: "L'IA au service de votre métier",
  actualite: "L'actualité de l'IA",
  ressources: "Comprendre l'IA sans jargon",
  evenements: "Rencontrer Axion-IA.com",
};

export interface CarteGalerie {
  role: Extract<Role, "service" | "ville">;
  donnees: Record<string, unknown>;
}

function villeDuSlug(slug: string): string | undefined {
  const m = /^axion-ia-hero-ville-(.+?)(?:-consultant-ia.*)$/.exec(slug);
  if (!m) return undefined;
  const brut = m[1]!;
  return getAllVilleSlugs().includes(brut) ? brut : undefined;
}

export function carteGalerie(slug: string): CarteGalerie {
  const ville = villeDuSlug(slug);
  if (ville) {
    const v = getVilleCore(ville)!;
    const donnees = { ville: v.nameFr, rubrique: "generale" };
    if (SCHEMAS.ville.safeParse(donnees).success) return { role: "ville", donnees };
  }
  const rubrique = rubriquePourSlug(slug);
  const theme = THEMES.find((t) => t.cle === THEME_DES_IMAGES[slug]);
  const titre = theme?.titre ?? TITRE_REPLI[rubrique];
  const accent = titre.split(/\s+/).find((m) => m.length >= 5 && !/[,']/.test(m));
  const donnees: Record<string, unknown> = { titre, rubrique, ...(accent ? { accent } : {}) };
  if (SCHEMAS.service.safeParse(donnees).success) return { role: "service", donnees };
  return {
    role: "service",
    donnees: { titre: TITRE_REPLI[rubrique], accent: "IA", rubrique },
  };
}

/** Format du système le plus proche de l'orientation d'origine ; le reste est complété en ivoire. */
export function formatPour(l: number, h: number): NomFormat {
  const r = l / h;
  if (r > 1.2) return "partage";
  if (r >= 0.9) return "carre";
  if (r > 0.65) return "portrait45";
  return "story";
}
