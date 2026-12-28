/**
 * Gabarit « Question » (pages 5, 12, 15) : le dessin choisi par la page en tête de la première section.
 * Variante « définition » (n° 15) : le terme en tête, sa définition en première section.
 */
import { Signe, estCroix } from "../blocs/Coches";
import { Trame } from "../blocs/Corps";
import { Hero } from "../blocs/Hero";
import { sectionsB1 } from "../blocs/SectionsB1";
import { Enigme, Fiche } from "../blocs/Reponse";
import type { BlocDe } from "../types";
import type { ProprietesGabarit } from "./Page";

export default function Question({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  const definition = page.sections.find((s) => s.bloc.type === "definition");
  const sections = definition
    ? [definition, ...page.sections.filter((s) => s !== definition)]
    : page.sections;
  const terme = (definition?.bloc as BlocDe<"definition"> | undefined)?.terme;
  const mots = page.illustration.mots ?? [];
  const rendues = sectionsB1({
    ctx,
    sections,
    visuel: terme ? (
      <Fiche terme={terme} mots={mots} />
    ) : (
      <Enigme nom={page.illustration.nom} mots={mots} />
    ),
    mise: (bloc) => {
      if (bloc.type === "coches") {
        return {
          classe: "aa-b1-controle",
          contenu: (
            <ul className="aa-b1-tuiles">
              {bloc.points.map((p, i) => (
                <li key={p}>
                  <Signe croix={estCroix(i, bloc.croixDes)} classe="aa-b1-grande-ic" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          ),
        };
      }
      if (bloc.type === "definition") return { classe: "aa-b1-dico" };
      if (bloc.type === "sites-officiels") return { classe: "aa-b1-officiels" };
      return {};
    },
  });
  return (
    <>
      <Hero c={ctx.c} page={page} entree={entree} />
      <Trame ctx={ctx} entree={entree} sections={rendues} />
    </>
  );
}
