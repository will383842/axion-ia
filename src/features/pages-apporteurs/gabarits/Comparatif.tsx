/**
 * Gabarit « Comparatif » (pages 7, 13) : deux colonnes face à face. Héros sur fond sombre, critères de part et d'autre
 * d'une ligne médiane, ce qui est commun en feuillet, puis les sites officiels.
 */
import { Bouton } from "../blocs/Appel";
import { Duel, FaceAFace } from "../blocs/FaceAFace";
import { Fil } from "../blocs/Fil";
import { Fin } from "../blocs/Fin";
import { dateLisible } from "../blocs/Hero";
import { SectionsB1 } from "../blocs/SectionsB1";
import { Titre } from "../blocs/Titre";
import { AUTEUR, filAriane } from "../seo";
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
  return (
    <>
      <header className="aa-hero aa-b1-nuit">
        <div className="p27-in aa-hero-g">
          <div className="aa-hero-t">
            <Fil niveaux={filAriane(page)} />
            <Titre niveau={1} texte={page.h1} accent={page.h1Accent} />
            <p className="aa-reponse">{page.reponse}</p>
            {page.chapo ? <p className="aa-chapo">{page.chapo}</p> : null}
            <Bouton depuis={entree.depuis} clair />
            <p className="aa-maj">
              Par <a href={AUTEUR.chemin}>{AUTEUR.nom}</a> · Mis à jour le{" "}
              <time dateTime={page.misAJour}>{dateLisible(page.misAJour)}</time>
            </p>
          </div>
          <Duel gauche={cotes[0] ?? ""} droite={cotes[1] ?? ""} />
        </div>
      </header>
      <SectionsB1
        ctx={ctx}
        mise={(bloc) => {
          if (bloc.type === "tableau" && bloc.entetes.length === 3) {
            return {
              classe: "aa-b1-balance",
              contenu: <FaceAFace entetes={bloc.entetes} lignes={bloc.lignes} />,
            };
          }
          if (bloc.type === "paragraphes") return { classe: "aa-b1-feuillet" };
          if (bloc.type === "sites-officiels") return { classe: "aa-b1-officiels" };
          return {};
        }}
      />
      <Fin ctx={ctx} entree={entree} />
    </>
  );
}
