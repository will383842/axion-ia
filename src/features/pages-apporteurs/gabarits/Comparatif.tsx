/**
 * Gabarit « Comparatif » (pages 7, 13) : deux colonnes face à face. Héros sur fond sombre ; les deux côtés face à face en tête de la première section, critères de part et d'autre
 * d'une ligne médiane, ce qui est commun en feuillet, puis les sites officiels.
 */
import { Trame } from "../blocs/Corps";
import { Duel, FaceAFace } from "../blocs/FaceAFace";
import { Hero } from "../blocs/Hero";
import { sectionsB1 } from "../blocs/SectionsB1";
import type { BlocDe } from "../types";
import type { ProprietesGabarit } from "./Page";

export default function Comparatif({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  const tableau = page.sections.find((s) => s.bloc.type === "tableau")?.bloc as
    BlocDe<"tableau"> | undefined;
  const cotes =
    page.illustration.mots && page.illustration.mots.length >= 2
      ? page.illustration.mots
      : (tableau?.entetes.slice(1) ?? []);
  const sections = sectionsB1({
    ctx,
    visuel: <Duel gauche={cotes[0] ?? ""} droite={cotes[1] ?? ""} />,
    mise: (bloc) => {
      if (bloc.type === "tableau" && bloc.entetes.length === 3) {
        return {
          classe: "aa-b1-balance",
          contenu: <FaceAFace entetes={bloc.entetes} lignes={bloc.lignes} />,
        };
      }
      if (bloc.type === "sites-officiels") return { classe: "aa-b1-officiels" };
      return {};
    },
  });
  return (
    <>
      <Hero c={ctx.c} page={page} entree={entree} classe="aa-b1-nuit" clair />
      <Trame ctx={ctx} entree={entree} sections={sections} />
    </>
  );
}
