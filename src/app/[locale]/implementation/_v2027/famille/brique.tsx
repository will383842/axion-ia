/**
 * Pièces communes aux neuf fiches « brique » : lecture de la fiche, fil d'Ariane, FAQ et fin de page (pages voisines,
 * actions, maillage, appel final). Le héros, le visuel et l'ordre des bandes restent dans le corps de chaque page.
 */
import { notFound } from "next/navigation";

import {
  Actions2027,
  FeuilleMaillage2027,
  Maillage2027,
} from "@/components/pages-2027/maillage/Maillage2027";
import { termesPourOffre } from "@/content/maillage-glossaire";
import { getIndexableRegions } from "@/content/regions";

import { BRIQUES, CHEMIN_HUB, HUB, LIENS_OFFRES, type BriqueV2027 } from "../contenu-2027";
import { CHEMIN_TECHNO, ficheBriqueParSlug, type FicheBrique } from "../contenu-briques-2027";
import { cheminBrique } from "../jsonld-briques-2027";
import { FaqImp, FinImp, VoisinesImp } from "./kit";

/** L’audit est déjà lié par les actions de la page (`Actions2027`) : il n’est pas répété ici. */
const LIENS_BRIQUE = LIENS_OFFRES.filter((l) => l.href !== "/fr/audit");

export function lireBrique(slug: string): { f: FicheBrique; brique: BriqueV2027 } {
  const f = ficheBriqueParSlug(slug);
  const brique = BRIQUES.find((b) => b.slug === slug);
  if (!f || !brique) notFound();
  return { f, brique };
}

export const filBrique = (f: FicheBrique, brique: BriqueV2027) => [
  { nom: "Accueil", href: "/" },
  { nom: HUB.nomFil, href: CHEMIN_HUB },
  { nom: brique.nom, href: cheminBrique(f.slug) },
];

export const depuisHero = (slug: string) => `mise-en-place-${slug}-hero`;

export function FaqBrique({ f }: { f: FicheBrique }) {
  return <FaqImp id={`faq-${f.slug}`} titre={f.h2Faq} questions={f.faq} />;
}

/** Fin d'une fiche brique : autres briques, deux actions, glossaire et régions, appel final. */
export function SuiteBrique({ f }: { f: FicheBrique }) {
  return (
    <>
      <VoisinesImp
        titre={{ avant: "Les autres ", accent: "briques", apres: " de mise en place" }}
        etiquette="Autres briques de la mise en place"
        liens={BRIQUES.filter((b) => b.slug !== f.slug).map((b) => ({
          href: `/fr${CHEMIN_HUB}/${b.slug}`,
          nom: b.nom,
          icone: b.icone,
        }))}
        tous={{ href: `/fr${CHEMIN_TECHNO}`, nom: "Toutes les briques" }}
      />
      {/* Une seule feuille « maillage » pour les deux blocs (elle n'est plus dédoublonnée par React). */}
      <FeuilleMaillage2027 />
      <Actions2027
        feuille={false}
        id="t-actions"
        titre={{ avant: "Passer à ", accent: "l’action" }}
        actions={[
          {
            nom: "Un échange sur votre besoin",
            libelle: "Décrire mon besoin",
            href: `/fr/contact?type=implementation&subType=${encodeURIComponent(f.slug)}`,
          },
          {
            nom: "Cadrer avant de construire",
            libelle: "Commencer par un audit IA",
            href: "/fr/audit",
          },
        ]}
      />
      <Maillage2027
        feuille={false}
        termes={termesPourOffre("implementation", f.slug)}
        regions={getIndexableRegions()}
      />
      <FinImp titre={f.fin} depuis={`mise-en-place-${f.slug}-fin`} liens={LIENS_BRIQUE} />
    </>
  );
}
