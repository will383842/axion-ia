/**
 * Haut de page, le même pour tous les gabarits : la promesse et le bouton à gauche, la grande scène et la réponse
 * directe à droite. Au téléphone, la scène passe devant par la feuille de style ; les liens gardent leur ordre.
 */
import { etiquettes, LIGNE_LIEU, POUR_QUI, SOUS_BOUTON } from "../apercus/mots";
import { mentionReperes } from "../formules";
import { SceneHumaine } from "../illustrations/SceneHumaine";
import { AUTEUR, filAriane } from "../seo";
import type { EntreeRegistre, PageApporteur } from "../types";
import { Bouton } from "./Appel";
import type { ChiffresPages } from "../chiffres";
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
  classe,
  clair = false,
}: {
  page: PageApporteur;
  c: ChiffresPages;
  entree: EntreeRegistre;
  /** Habillage propre au gabarit (fond sombre du comparatif). */
  classe?: string;
  clair?: boolean;
}) {
  return (
    <header className={classe ? `aa-hero ${classe}` : "aa-hero"}>
      <div className="p27-in aa-hero-g">
        <div className="aa-hero-t">
          <Fil niveaux={filAriane(page)} />
          <p className="aa-pour">
            {insecable(POUR_QUI.question)} <b>{POUR_QUI.invitation}</b>
          </p>
          <Titre niveau={1} texte={page.h1} accent={page.h1Accent} />
          {page.accroche ? <p className="aa-accroche">{insecable(page.accroche)}</p> : null}
          <ul className="aa-past">
            {etiquettes(c).map((e) => (
              <li key={e.suite}>
                {e.fort ? <b>{insecable(e.fort)} </b> : null}
                {e.suite}
              </li>
            ))}
          </ul>
          <p className="aa-repere">{mentionReperes(c)}</p>
          <Bouton depuis={entree.depuis} clair={clair} />
          <p className="aa-sous">{SOUS_BOUTON}</p>
        </div>
        <div className="aa-hero-v">
          <SceneHumaine slug={page.slug} />
          <p className="aa-reponse">{insecable(page.reponse)}</p>
        </div>
        <div className="aa-hero-b">
          {page.chapo ? <p className="aa-chapo">{insecable(page.chapo)}</p> : null}
          <p className="aa-lieu">{LIGNE_LIEU}</p>
          <p className="aa-maj">
            Par <a href={AUTEUR.chemin}>{AUTEUR.nom}</a> · Mis à jour le{" "}
            <time dateTime={page.misAJour}>{dateLisible(page.misAJour)}</time>
          </p>
        </div>
      </div>
    </header>
  );
}
