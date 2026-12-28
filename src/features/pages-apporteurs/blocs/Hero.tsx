/** Héros en deux colonnes, le même pour tous les gabarits : texte et bouton d'abord, montage des outils ensuite. */
import { LIGNE_LIEU, PASTILLES, SOUS_BOUTON } from "../apercus/mots";
import { Montage } from "../apercus/Montage";
import { mentionReperes } from "../formules";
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
          <Titre niveau={1} texte={page.h1} accent={page.h1Accent} />
          {page.accroche ? <p className="aa-accroche">{insecable(page.accroche)}</p> : null}
          <ul className="aa-past">
            {PASTILLES(c).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="aa-repere">{mentionReperes(c)}</p>
          <Bouton depuis={entree.depuis} clair={clair} />
          <p className="aa-sous">{SOUS_BOUTON}</p>
          <p className="aa-reponse">{insecable(page.reponse)}</p>
          {page.chapo ? <p className="aa-chapo">{insecable(page.chapo)}</p> : null}
          <p className="aa-lieu">{LIGNE_LIEU}</p>
          <p className="aa-maj">
            Par <a href={AUTEUR.chemin}>{AUTEUR.nom}</a> · Mis à jour le{" "}
            <time dateTime={page.misAJour}>{dateLisible(page.misAJour)}</time>
          </p>
        </div>
        <Montage />
      </div>
    </header>
  );
}
