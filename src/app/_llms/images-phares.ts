// Section « ## Images phares de la galerie » de `llms.txt` (G9-10c) : quelques fiches par thème.
//
// 🔑 LISTE FERMÉE, relue à l'œil (03/12/2026). Les promesses qu'une image porte DANS ses pixels
// (« 100 % gagnant », « +40 % »…) ne sont pas en base : aucun filtre automatique ne les voit.
// Une image n'entre donc ici qu'après avoir été regardée : ni promesse, ni pourcentage, ni prix,
// ni effectif annoncé, ni ville du siège. Les titres sont écrits ici, car ceux de la base
// reprennent le nom du fichier.
//
// La base ne décide que d'une chose : la fiche est-elle publiée et indexable (même règle que le
// plan du site des images). Une fiche retirée ou renommée disparaît de la section.
//
// Stub-aware (ADR 0026) : au build, `DATABASE_URL=stub.invalid` → section absente ; les routes
// sont rendues à la demande (`force-dynamic`), le stub n'est donc jamais figé. Une base muette ne met jamais `llms.txt` en erreur.

import { auFormatNorme, propreLlms } from "@/app/_llms/faits-communs";
import { prisma } from "@/lib/prisma";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";
import { pageUrlFor } from "@/server/image-bank/utils/paths";
import { SLUGS_IMAGES_RETIREES, estImageRetiree } from "@/lib/galerie/images-retirees";

export interface ImagePhare {
  readonly slug: string;
  readonly titre: string;
  readonly theme: string;
}

export const IMAGES_PHARES: ReadonlyArray<ImagePhare> = [
  {
    theme: "Formation",
    slug: "axion-ia-photo-formation-ia-salle-conference-participants-eclairage",
    titre: "Atelier IA en salle de réunion",
  },
  {
    theme: "Formation",
    slug: "axion-ia-photo-formation-ia-equipe-mixte-exercices-pratiques-resultat",
    titre: "Formation au tri des e-mails avec l’IA",
  },
  {
    theme: "Audit",
    slug: "axion-ia-audit-ia-cartographie-outils-existants-systeme-information-banniere",
    titre: "Audit IA : des défis aux opportunités",
  },
  {
    theme: "Tâches du quotidien",
    slug: "axion-ia-reunion-chaos-ia-clarifie-contexte-decision-actions-affiche",
    titre: "Réunion : ce qui est dit, ce qui est retenu",
  },
  {
    theme: "Tâches du quotidien",
    slug: "axion-ia-transcription-audio-flux-donnees-ia-automatique-carre",
    titre: "De la parole au document écrit",
  },
  {
    theme: "Tâches du quotidien",
    slug: "axion-ia-validation-document-tampon-comptabilite-controle-ia-carre",
    titre: "Contrôle et validation de documents",
  },
  {
    theme: "Dirigeants",
    slug: "axion-ia-dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere",
    titre: "Le temps du dirigeant",
  },
];

/** Les fiches de la liste qui sont aujourd'hui publiées et indexables en français. */
export async function imagesPharesPourLlms(): Promise<ReadonlyArray<ImagePhare>> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  try {
    const lignes = await prisma.imageAssetTranslation.findMany({
      where: {
        languageCode: "fr",
        isPublished: true,
        slug: { in: IMAGES_PHARES.map((i) => i.slug), notIn: [...SLUGS_IMAGES_RETIREES] },
        image: { isActive: true, deletedAt: null, publishedAt: { not: null } },
      },
      select: {
        slug: true,
        description: true,
        aiSummary: true,
        image: { select: { module: true, targetCity: true, geoPlacename: true } },
      },
    });
    const indexables = new Set(
      lignes.filter((l) => isGalleryPageIndexable("fr", l, l.image)).map((l) => l.slug),
    );
    return IMAGES_PHARES.filter((i) => indexables.has(i.slug) && !estImageRetiree(i.slug));
  } catch {
    return [];
  }
}

/** Section au format de la norme ; chaîne vide quand aucune fiche n'est servie. */
export function sectionImagesPharesLlms(
  images: ReadonlyArray<ImagePhare>,
  siteUrl: string,
): string {
  const site = siteUrl.replace(/\/+$/, "");
  const lignes = images
    .filter((i) => propreLlms(`${i.titre} ${i.slug}`))
    .map((i) => `- [${i.titre}](${pageUrlFor(site, "fr", i.slug)}): Thème : ${i.theme}.`);
  if (lignes.length === 0) return "";
  return auFormatNorme(`## Images phares de la galerie\n\n${lignes.join("\n")}\n\n`);
}
