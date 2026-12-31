/**
 * Gabarit « Journée » : gain principal = productivité.
 * Idée visuelle : la journée de travail en frise de créneaux, la scène qui déborde du cadre en bas à droite.
 * Rythme : héros ivoire à frise, gain sur pêche, situation avec la tâche en ticket, étapes en chaîne horizontale sur
 * sable, validation sur mocha, formation, pour qui sur sable, questions, cas proches, appel brique.
 */
import {
  BlocAppel,
  BlocConditions,
  BlocDemonstration,
  BlocFinParrainage,
  BlocFormation,
  BlocGain,
  BlocMain,
  BlocMoyen,
  BlocPourQui,
  BlocProches,
  BlocQuestions,
  BlocSituation,
  BlocSystemeIo,
  CadreCas,
  EnBref,
  Fil,
  TexteHero,
  demonstrationApresSituation,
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

export function GabaritJournee({ cas, proches, dates, enrichi, situation }: DonneesPageCas) {
  // La démonstration suit le gain ; pour un échange ou un contrôle, le problème vécu passe avant (modèle § 4).
  const apres = demonstrationApresSituation(enrichi);
  const demo = <BlocDemonstration cas={cas} enrichi={enrichi} fond="sable" />;
  return (
    <CadreCas gabarit="journee">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <TexteHero cas={cas} enrichi={enrichi} />
            <VisuelJournee cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} enrichi={enrichi} />
      <BlocGain cas={cas} enrichi={enrichi} fond="peche" decor={<DeuxJournees />} />
      {apres ? null : demo}
      <BlocSituation cas={cas} enrichi={enrichi} />
      {apres ? demo : null}
      <BlocSystemeIo cas={cas} enrichi={enrichi} />
      <BlocMoyen cas={cas} enrichi={enrichi} fond="sable" forme="chaine" />
      <BlocConditions enrichi={enrichi} />
      <BlocMain cas={cas} enrichi={enrichi} fond="mocha" />
      <BlocFormation cas={cas} enrichi={enrichi} />
      <BlocPourQui cas={cas} enrichi={enrichi} fond="sable" />
      <BlocQuestions cas={cas} enrichi={enrichi} />
      <BlocFinParrainage />
      <BlocProches
        situation={situation}
        cas={cas}
        enrichi={enrichi}
        proches={proches}
        fond="sable"
      />
      <BlocAppel cas={cas} enrichi={enrichi} dates={dates} />
    </CadreCas>
  );
}
