/**
 * Gabarit « Question » (pages 5, 12, 15) : la réponse en très grand, dans une carte, à côté du dessin
 * choisi par la page. Variante « définition » (n° 15) : le terme en tête, sa définition en première section.
 */

import { Bouton } from "../blocs/Appel";
import { Signe, estCroix } from "../blocs/Coches";
import { Fil } from "../blocs/Fil";
import { Fin } from "../blocs/Fin";
import { dateLisible } from "../blocs/Hero";
import { SectionsB1 } from "../blocs/SectionsB1";
import { Titre } from "../blocs/Titre";
import { Enigme, Fiche } from "../blocs/Reponse";
import { AUTEUR, filAriane } from "../seo";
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
  return (
    <>
      <header className="aa-hero">
        <div className="p27-in aa-hero-g">
          <div className="aa-hero-t">
            <Fil niveaux={filAriane(page)} />
            <Titre niveau={1} texte={page.h1} accent={page.h1Accent} />
            <p className="aa-reponse aa-b1-reponse">{page.reponse}</p>
            {page.chapo ? <p className="aa-chapo">{page.chapo}</p> : null}
            <Bouton depuis={entree.depuis} />
            <p className="aa-maj">
              Par <a href={AUTEUR.chemin}>{AUTEUR.nom}</a> · Mis à jour le{" "}
              <time dateTime={page.misAJour}>{dateLisible(page.misAJour)}</time>
            </p>
          </div>
          {terme ? (
            <Fiche terme={terme} mots={mots} />
          ) : (
            <Enigme nom={page.illustration.nom} mots={mots} />
          )}
        </div>
      </header>
      <SectionsB1
        ctx={ctx}
        sections={sections}
        mise={(bloc) => {
          if (bloc.type === "paragraphes") return { classe: "aa-b1-magazine" };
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
        }}
      />
      <Fin ctx={ctx} entree={entree} />
    </>
  );
}
