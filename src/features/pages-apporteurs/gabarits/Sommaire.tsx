/**
 * Gabarit « Sommaire » (pages 14, 54, 18) : une mosaïque. Seules les pages ouvertes sont liées ; sans aucune page
 * ouverte dans un thème, le thème est absent (et la section entière, si aucun thème n'en a).
 */
import { Fin } from "../blocs/Fin";
import { Hero } from "../blocs/Hero";
import { Mosaique, Themes, themesOuverts } from "../blocs/Mosaique";
import { SectionsB1 } from "../blocs/SectionsB1";
import type { BlocDe } from "../types";
import type { ProprietesGabarit } from "./Page";

export default function Sommaire({ ctx, entree }: ProprietesGabarit) {
  const { page, ouvertes } = ctx;
  const bloc = page.sections.find((s) => s.bloc.type === "sommaire")?.bloc as
    BlocDe<"sommaire"> | undefined;
  const mots = page.illustration.mots ?? [];
  return (
    <>
      <Hero
        c={ctx.c}
        page={page}
        entree={entree}
        visuel={
          <Mosaique tuiles={mots.length > 0 ? mots : (bloc?.themes.map((t) => t.titre) ?? [])} />
        }
      />
      <SectionsB1
        ctx={ctx}
        mise={(b) => {
          if (b.type !== "sommaire") return {};
          const themes = themesOuverts(b.themes, ouvertes);
          return themes.length === 0
            ? null
            : { classe: "aa-b1-rayons", contenu: <Themes themes={themes} /> };
        }}
      />
      <Fin ctx={ctx} entree={entree} />
    </>
  );
}
