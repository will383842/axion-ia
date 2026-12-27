/** Les dessins du Sommaire : la mosaïque du héros et les rayons de cartes vers les pages ouvertes. */
import { PictoTrait, type NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { cheminPage } from "../liens";
import type { Cible } from "./Liens";

const PICTOS: ReadonlyArray<NomPictoTrait> = [
  "recherche",
  "boussole",
  "equipe",
  "cible",
  "livre",
  "courbe",
];

export function Mosaique({ tuiles }: { tuiles: ReadonlyArray<string> }) {
  return (
    <ul className="aa-b1-mosaique" aria-hidden="true">
      {tuiles.slice(0, 6).map((t, i) => (
        <li key={t}>
          <PictoTrait nom={PICTOS[i % PICTOS.length]!} classe="aa-b1-grande-ic" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export interface ThemeOuvert {
  titre: string;
  pages: ReadonlyArray<Cible>;
}

export function themesOuverts(
  themes: ReadonlyArray<{ titre: string; slugs: ReadonlyArray<string> }>,
  ouvertes: ReadonlyArray<Cible>,
): ThemeOuvert[] {
  return themes.flatMap((t) => {
    const pages = ouvertes.filter((o) => t.slugs.includes(o.slug));
    return pages.length > 0 ? [{ titre: t.titre, pages }] : [];
  });
}

export function Themes({ themes }: { themes: ReadonlyArray<ThemeOuvert> }) {
  return (
    <div className="aa-b1-themes">
      {themes.map((t) => (
        <div key={t.titre} className="aa-b1-theme">
          <h3 className="aa-h3">{t.titre}</h3>
          <ul>
            {t.pages.map((p) => (
              <li key={p.slug}>
                <a href={cheminPage(p.slug)}>
                  <span>{p.nom}</span>
                  <PictoTrait nom="fleche" classe="aa-ic" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
