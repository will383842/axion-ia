/**
 * Gabarit « Journée » : gain principal = productivité.
 * Idée visuelle : la journée de travail en frise de créneaux, la scène qui déborde du cadre en bas à droite.
 * Rythme : héros ivoire à frise, gain sur pêche, situation avec la tâche en ticket, étapes en chaîne horizontale sur
 * sable, validation sur mocha, formation, pour qui sur sable, questions, cas proches, appel brique.
 */
import {
  BlocAppel,
  BlocFormation,
  BlocGain,
  BlocMain,
  BlocMoyen,
  BlocPourQui,
  BlocProches,
  BlocQuestions,
  BlocSituation,
  CadreCas,
  EnBref,
  Fil,
  TexteHero,
  type DonneesPageCas,
} from "../blocs";
import { VisuelJournee } from "../visuels";

/** Deux journées l'une sous l'autre : les mêmes créneaux, mieux remplis. Aucun chiffre, aucune heure. */
function DeuxJournees() {
  const ligne = (y: number, pleins: ReadonlyArray<number>) =>
    [0, 1, 2, 3, 4, 5].map((i) => (
      <rect
        key={`${y}-${i}`}
        x={16 + i * 49}
        y={y}
        width="42"
        height="34"
        rx="9"
        className={pleins.includes(i) ? "cc-dj-on" : "cc-dj-off"}
      />
    ));
  return (
    <svg className="cc-deuxj" viewBox="0 0 320 150" aria-hidden="true" focusable="false">
      {ligne(18, [1, 4])}
      <path d="M160 62v22M150 76l10 10 10-10" className="cc-dj-fleche" />
      {ligne(98, [0, 1, 2, 4, 5])}
    </svg>
  );
}

export function GabaritJournee({ cas, proches, dates }: DonneesPageCas) {
  return (
    <CadreCas gabarit="journee">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <TexteHero cas={cas} />
            <VisuelJournee cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} />
      <BlocGain cas={cas} fond="peche" decor={<DeuxJournees />} />
      <BlocSituation cas={cas} />
      <BlocMoyen cas={cas} fond="sable" forme="chaine" />
      <BlocMain cas={cas} fond="mocha" />
      <BlocFormation cas={cas} />
      <BlocPourQui cas={cas} fond="sable" />
      <BlocQuestions cas={cas} />
      <BlocProches cas={cas} proches={proches} fond="sable" />
      <BlocAppel cas={cas} dates={dates} fond="brique" />
    </CadreCas>
  );
}
