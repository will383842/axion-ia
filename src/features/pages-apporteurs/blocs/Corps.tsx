/**
 * La trame commune des huit gabarits (plan envie-2027, § 1 et § 3.7) : les blocs de recrutement s'intercalent entre
 * les sections de la page, à des emplacements calés sur leur nombre. La barre du téléphone est le dernier enfant du
 * corps : collée en bas seulement pendant que le corps traverse l'écran, sans JavaScript.
 */
import type { ReactNode } from "react";

import { hrefAppel } from "../liens";
import type { EntreeRegistre } from "../types";
import { Ambiance } from "./Ambiance";
import { Appel, LIBELLE_BOUTON, Relance } from "./Appel";
import type { Contexte } from "./Bloc";
import { Challenges } from "./Challenges";
import { EnCeMoment, type Moment } from "./EnCeMoment";
import { Liens } from "./Liens";
import { Mention } from "./Mention";
import { Infographie } from "./Infographie";
import { PremierClient } from "./PremierClient";
import { Questions } from "./Questions";
import { Vitrine } from "./Vitrine";

/** À partir de ce nombre de sections, un bouton seul relance avant les questions. */
const SECTIONS_AVANT_RELANCE = 7;

export function Corps({ depuis, children }: { depuis: string; children: ReactNode }) {
  return (
    <div className="aa-corps">
      {children}
      <div className="aa-fixe">
        <a className="aa-btn" href={hrefAppel(`${depuis}-barre`)}>
          {LIBELLE_BOUTON}
        </a>
      </div>
    </div>
  );
}

/** Tout ce qui suit le haut de page : le corps, l'appel final, la mention des pages [D]. */
export function Trame({
  ctx,
  entree,
  sections,
  avant,
}: {
  ctx: Contexte & { moment?: Moment };
  entree: EntreeRegistre;
  /** Les sections rendues par le gabarit, dans l'ordre. */
  sections: ReadonlyArray<ReactNode>;
  /** Ce qui précède la première section (le fait du métier). */
  avant?: ReactNode;
}) {
  const { page } = ctx;
  const { depuis } = entree;
  const premier = <PremierClient page={page} depuis={depuis} />;
  // Les sommaires ont peu de texte : le premier client passe après les questions, pour ne pas empiler les blocs.
  const sommaire = entree.famille === "sommaire";
  return (
    <>
      <Corps depuis={depuis}>
        {avant}
        {ctx.moment ? <EnCeMoment moment={ctx.moment} depuis={depuis} /> : null}
        {sections[0]}
        <Vitrine page={page} depuis={depuis} />
        {sections.slice(1, 2)}
        <Ambiance page={page} />
        {sections.slice(2, 3)}
        <Challenges page={page} depuis={depuis} />
        {sections.slice(3, 5)}
        {sommaire ? null : premier}
        {sections.slice(5)}
        {sections.length >= SECTIONS_AVANT_RELANCE ? <Relance depuis={depuis} /> : null}
        <Infographie slug={page.slug} />
        <Questions intertitre={page.questionsIntertitre ?? ""} questions={page.questions} />
        {sommaire ? premier : null}
        <Liens liens={page.liens} ouvertes={ctx.ouvertes} cas={ctx.cas} />
      </Corps>
      <Appel {...page.appel} depuis={`${depuis}-bas`} />
      {entree.droit ? <Mention /> : null}
    </>
  );
}
