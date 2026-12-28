/** Héros en deux colonnes : texte et bouton d'abord, illustration ensuite. */
import type { ReactNode } from "react";

import { AUTEUR, filAriane } from "../seo";
import type { EntreeRegistre, PageApporteur } from "../types";
import { Bouton } from "./Appel";
import type { ChiffresPages } from "../chiffres";
import { Reperes } from "./Reperes";
import { Fil } from "./Fil";
import { insecable, Titre } from "./Titre";

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export function dateLisible(iso: string): string {
  const [a, m, j] = iso.split("-").map(Number) as [number, number, number];
  return `${j === 1 ? "1er" : j} ${MOIS[m - 1]} ${a}`;
}

export function Hero({
  page,
  c,
  entree,
  visuel,
}: {
  page: PageApporteur;
  c: ChiffresPages;
  entree: EntreeRegistre;
  visuel: ReactNode;
}) {
  return (
    <>
      <header className="aa-hero">
        <div className="p27-in aa-hero-g">
          <div className="aa-hero-t">
            <Fil niveaux={filAriane(page)} />
            <Titre niveau={1} texte={page.h1} accent={page.h1Accent} />
            <p className="aa-reponse">{insecable(page.reponse)}</p>
            {page.chapo ? <p className="aa-chapo">{insecable(page.chapo)}</p> : null}
            <Bouton depuis={entree.depuis} />
            <p className="aa-maj">
              Par <a href={AUTEUR.chemin}>{AUTEUR.nom}</a> · Mis à jour le{" "}
              <time dateTime={page.misAJour}>{dateLisible(page.misAJour)}</time>
            </p>
          </div>
          {visuel}
        </div>
      </header>
      <Reperes c={c} />
    </>
  );
}
