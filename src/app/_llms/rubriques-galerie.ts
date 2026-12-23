// Section « ## Rubriques de la galerie » de `llms.txt` : une ligne par rubrique `?module=…` du hub
// qui a au moins une image visible.
//
// Aucune liste en dur : les rubriques sont celles que le plan du site des images annonce
// (`cheminsVuesIndexables`), les libellés ceux de la taxonomie, et « visible » suit la règle du
// hub `/fr/galerie` (publiée, active, ni retirée, ni masquée, ni fiche de Grenoble).
//
// Stub-aware (ADR 0026) : au build, `DATABASE_URL=stub.invalid` → section absente. Une base muette
// ne met jamais `llms.txt` en erreur.

import { auFormatNorme, propreLlms } from "@/app/_llms/faits-communs";
import { prisma } from "@/lib/prisma";
import { cheminsVuesIndexables } from "@/lib/galerie/vues-indexables";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { SANS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";
import { exclureGrenobleDuHub } from "@/lib/galerie/sans-grenoble";
import { MODULE_LABELS_FR, isValidModule, type Module } from "@/server/image-bank/taxonomy";

export interface RubriqueGalerie {
  readonly module: Module;
  readonly libelle: string;
}

/** Rubriques annoncées par le plan du site des images (vues `?module=x` seules), dans leur ordre. */
export function rubriquesAnnoncees(): ReadonlyArray<RubriqueGalerie> {
  const modules: Module[] = [];
  for (const chemin of cheminsVuesIndexables()) {
    const m = /^\?module=([^&]+)$/.exec(chemin)?.[1];
    if (m && isValidModule(m) && !modules.includes(m as Module)) modules.push(m as Module);
  }
  // Le nom s'écrit « Axion-IA.com » dans ce que lisent les IA (le libellé de la galerie reste inchangé).
  return modules.map((module) => ({
    module,
    libelle: MODULE_LABELS_FR[module].replace(/Axion-IA(?!\.com)/g, "Axion-IA.com"),
  }));
}

/** Les rubriques qui ont au moins une image visible dans le hub français. */
export async function rubriquesGaleriePourLlms(): Promise<ReadonlyArray<RubriqueGalerie>> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  try {
    const groupes = await prisma.imageAsset.groupBy({
      by: ["module"],
      where: {
        deletedAt: null,
        isActive: true,
        publishedAt: { not: null },
        translations: { some: { languageCode: "fr", isPublished: true } },
        AND: [SANS_IMAGES_RETIREES, SANS_IMAGES_MASQUEES, ...exclureGrenobleDuHub()],
      },
      _count: { _all: true },
    });
    const avecImages = new Set(
      (groupes ?? []).filter((g) => g._count._all > 0).map((g) => g.module),
    );
    return rubriquesAnnoncees().filter((r) => avecImages.has(r.module));
  } catch {
    return [];
  }
}

/** Section au format de la norme ; chaîne vide quand aucune rubrique n'a d'image. */
export function sectionRubriquesGalerieLlms(
  rubriques: ReadonlyArray<RubriqueGalerie>,
  siteUrl: string,
): string {
  const site = siteUrl.replace(/\/+$/, "");
  // Un libellé qui contient un mot que `llms.txt` s'interdit n'y figure pas (comme les images phares).
  const lignes = rubriques
    .filter((r) => propreLlms(r.libelle))
    .map((r) => `- [${r.libelle}](${site}/fr/galerie?module=${r.module}): images de la rubrique.`);
  if (lignes.length === 0) return "";
  return auFormatNorme(`## Rubriques de la galerie\n\n${lignes.join("\n")}\n\n`);
}
