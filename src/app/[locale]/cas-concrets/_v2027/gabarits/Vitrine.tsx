/**
 * Gabarit « Vitrine » : gain principal = chiffre d'affaires.
 * Idée visuelle : une arche ouverte sur le lieu de travail, une courbe tracée à la main, un cachet safran incliné.
 * Rythme : ivoire, carte brique, sable, mocha (frise d'étapes), duo de tuiles, questions, cas proches, appel brique.
 */
import {
  BlocAppel,
  BlocGain,
  BlocMainEtFormation,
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
import { VisuelVitrine } from "../visuels";

export function GabaritVitrine({ cas, proches, dates }: DonneesPageCas) {
  return (
    <CadreCas gabarit="vitrine">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <TexteHero cas={cas} />
            <VisuelVitrine cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} />
      <BlocGain cas={cas} />
      <BlocSituation cas={cas} fond="sable" />
      <BlocMoyen cas={cas} fond="mocha" forme="frise" />
      <BlocMainEtFormation cas={cas} />
      <BlocPourQui cas={cas} fond="peche" />
      <BlocQuestions cas={cas} />
      <BlocProches cas={cas} proches={proches} fond="sable" />
      <BlocAppel cas={cas} dates={dates} fond="brique" />
    </CadreCas>
  );
}
