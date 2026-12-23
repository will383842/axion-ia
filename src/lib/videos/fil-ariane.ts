/**
 * N7 — fil d'Ariane des pages vidéo : UNE fonction pure, deux usages (le fil visible et le
 * JSON-LD `BreadcrumbList`). Les libellés ne s'écrivent plus qu'ici, donc le balisage
 * reflète toujours ce que le visiteur voit.
 *
 * Le fil renvoyé commence APRÈS « Accueil » (ajouté par le fil visible et par les
 * générateurs JSON-LD). Les `href` portent la locale : `/fr/videos`.
 */
export interface NiveauFilVideos {
  readonly name: string;
  readonly href: string;
}

const RACINE: NiveauFilVideos = { name: "Vidéos", href: "/fr/videos" };

export type EntreeFilVideos =
  | { readonly niveau: "galerie" }
  | { readonly niveau: "theme"; readonly slug: string; readonly libelle: string }
  | { readonly niveau: "besoin"; readonly slug: string; readonly libelle: string }
  | { readonly niveau: "serie"; readonly slug: string; readonly libelle: string }
  | {
      readonly niveau: "video";
      readonly slug: string;
      readonly titre: string;
      /** Page de thème (≥ 3 vidéos) à intercaler. */
      readonly theme?: { readonly libelle: string; readonly href: string } | null | undefined;
    };

export function filVideos(e: EntreeFilVideos): ReadonlyArray<NiveauFilVideos> {
  switch (e.niveau) {
    case "galerie":
      return [RACINE];
    case "theme":
      return [RACINE, { name: e.libelle, href: `/fr/videos/theme/${e.slug}` }];
    case "besoin":
      return [RACINE, { name: e.libelle, href: `/fr/videos/besoin/${e.slug}` }];
    case "serie":
      return [RACINE, { name: e.libelle, href: `/fr/videos/serie/${e.slug}` }];
    case "video":
      return [
        RACINE,
        ...(e.theme ? [{ name: e.theme.libelle, href: `/fr${e.theme.href}` }] : []),
        { name: e.titre, href: `/fr/videos/${e.slug}` },
      ];
  }
}
