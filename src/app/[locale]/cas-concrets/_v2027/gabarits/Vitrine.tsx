/**
 * Gabarit « Vitrine » : gain principal = chiffre d'affaires.
 * Idée visuelle : une arche ouverte sur le lieu de travail, une courbe tracée à la main, un cachet safran incliné.
 * Rythme : ivoire, carte brique, sable, mocha (frise d'étapes), duo de tuiles, questions, cas proches, appel brique.
 */
import {
  BlocAppel,
  BlocConditions,
  BlocDemonstration,
  BlocFinParrainage,
  BlocGain,
  BlocMainEtFormation,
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
import { VisuelVitrine } from "../visuels";

export function GabaritVitrine({ cas, proches, dates, enrichi, situation }: DonneesPageCas) {
  // La démonstration suit le gain ; pour un échange ou un contrôle, le problème vécu passe avant (modèle § 4).
  const apres = demonstrationApresSituation(enrichi);
  const demo = <BlocDemonstration cas={cas} enrichi={enrichi} fond="peche" />;
  return (
    <CadreCas gabarit="vitrine">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <TexteHero cas={cas} enrichi={enrichi} />
            <VisuelVitrine cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} enrichi={enrichi} />
      <BlocGain cas={cas} enrichi={enrichi} />
      {apres ? null : demo}
      <BlocSituation cas={cas} enrichi={enrichi} fond="sable" />
      {apres ? demo : null}
      <BlocSystemeIo cas={cas} enrichi={enrichi} />
      <BlocMoyen cas={cas} enrichi={enrichi} fond="mocha" forme="frise" />
      <BlocConditions enrichi={enrichi} fond="sable" />
      <BlocMainEtFormation cas={cas} enrichi={enrichi} />
      <BlocPourQui cas={cas} enrichi={enrichi} fond="peche" />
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
