/**
 * Pièces communes aux pages région et ville v2027 : titre à mot d'accent, illustration du premier écran et carte de
 * France. Composants SERVEUR. L'illustration n'est faite que des données de la page : codes et contour de département.
 */
import Image from "next/image";
import type { ReactNode } from "react";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { proprietesUsage } from "@/components/carte-france/usages";
import { CarteDepartement, aUnContour } from "@/components/equipe/CarteDepartement";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { VERSION_PHOTOS_VILLES } from "@/content/villes/hero-images-map";
import { avecEspacesInsecables, espacesInsecables } from "@/lib/cas-concrets/typographie";
import { projeter } from "@/lib/equipe/geo";

/** Hauteur (unités du tracé) d'un point de région : l'épingle d'une région se pose dessus, jamais derrière. */
const HAUTEUR_POINT = 30;

/** Met `accent` en italique de couleur dans `texte` ; absent : titre simple. Seules les espaces deviennent insécables. */
export function avecAccent(texte: string, accent: string): TexteAccent {
  const i = texte.indexOf(accent);
  if (i < 0) return espacesInsecables(texte);
  return avecEspacesInsecables({
    avant: texte.slice(0, i),
    accent,
    apres: texte.slice(i + accent.length),
  });
}

/** Premier écran : le texte à gauche ; à droite, une seule illustration (sous 900 px, sous le titre). */
export function HerosLocal({
  fil,
  children,
  visuel,
}: {
  fil: ReactNode;
  children: ReactNode;
  visuel: ReactNode;
}) {
  return (
    <section className="p27-sec im-hero" aria-labelledby="hero-heading">
      <div className="p27-in">
        {fil}
        <div className="im-hero-l">
          <div className="im-hero-tx">{children}</div>
          <div className="im-hero-v">{visuel}</div>
        </div>
      </div>
    </section>
  );
}

/** Les numéros des départements de la région ; un seul département : son numéro en grand, avec son contour. */
export function PlaqueDepartements({ codes }: { codes: ReadonlyArray<string> }) {
  const seul = codes.length === 1 ? codes[0]! : null;
  return (
    <div
      className="im-plaque"
      aria-hidden="true"
      data-nombre={codes.length <= 2 ? codes.length : undefined}
    >
      {codes.map((c) => (
        <span key={c}>{c}</span>
      ))}
      {seul && aUnContour(seul) ? (
        <CarteDepartement departement={seul} etiquettes={false} classe="im-contour" />
      ) : null}
    </div>
  );
}

/** Écrans 3x : on demande une image 2x (les deux tiers de la largeur), sinon la photo dépasse 60 Ko (jusqu'à 89 Ko). */
const TAILLES_PHOTO = [
  "(max-width: 899px) and (min-resolution: 2.5dppx) calc(min(304px, calc(100vw - 32px)) * 2 / 3)",
  "(max-width: 899px) min(304px, calc(100vw - 32px))",
  "560px",
].join(", ");
/**
 * Image de la ville, la même que sur l'ancienne page. Au téléphone elle est affichée sous le titre (REFONTE-476),
 * entière et limitée à 19 rem (REFONTE-478) : la taille demandée suit cette largeur, et le chargement est immédiat
 * puisqu'elle est dans le premier écran. `fetchPriority="high"` (2026-12-31, LCP 3,1 s au téléphone) : c'est le plus
 * grand élément du premier écran, rendu une seule fois par page. React en déduit un seul préchargement, avec le même
 * `srcset` et le même `sizes` : aucun double téléchargement. Pas de `priority` ni de `preload` de next/image.
 */
export function PhotoVille({ slug, nom }: { slug: string; nom: string }) {
  return (
    <Image
      className="im-photo"
      src={`/villes-hero/${slug}.avif?v=${VERSION_PHOTOS_VILLES}`}
      alt={`Vue de ${nom}`}
      width={1200}
      height={1200}
      sizes={TAILLES_PHOTO}
      loading="eager"
      fetchPriority="high"
    />
  );
}

/**
 * La carte de France du site, comme sur le hub et la page département. Page ville : un point nommé, dont le nom passe
 * avant ceux des régions (même réglage que le siège sur la carte de référence). Page région : l'épingle se pose au-dessus
 * du point de la région, déjà nommé par la carte. Outre-mer : le territoire est allumé dans son encart. Les régions sont
 * des points-liens ; la page porte déjà le lien vers toutes, donc pas de liste sous la carte.
 */
export function CarteLocale({
  lieu,
  nom,
  geo,
  regionSlug,
  genre,
}: {
  /** « à Lyon », « en Corse ». */
  lieu: string;
  nom: string;
  geo: { lat: number; lon: number };
  regionSlug: string;
  genre: "region" | "ville";
}) {
  const p = projeter(geo.lat, geo.lon);
  const carte = proprietesUsage({ usage: "regions", sansListes: true });
  const outreMer = (carte.outreMer ?? []).map((t) => ({
    ...t,
    present: t.href?.endsWith(`/implantations/${regionSlug}`) ?? false,
  }));
  return (
    <section className="im-carte-l" aria-labelledby="carte-titre">
      <div className="p27-in">
        <Titre
          niveau={2}
          large
          id="carte-titre"
          texte={{
            avant: `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)}, et partout en `,
            accent: "France",
          }}
        />
        <CarteFranceUnique
          {...carte}
          titre={`Carte de France : ${nom} et les treize régions`}
          fond="transparent"
          outreMer={outreMer}
          reperes={
            p && genre === "ville"
              ? [
                  {
                    id: "ici",
                    x: p.x,
                    y: p.y,
                    libelle: nom,
                    etat: "present",
                    taille: 34,
                    infobulle: false,
                    nom,
                    nomToujours: true,
                    poids: 1000,
                  },
                ]
              : []
          }
          ici={p && genre === "region" ? { x: p.x, y: p.y - HAUTEUR_POINT } : null}
        />
      </div>
    </section>
  );
}
