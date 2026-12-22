/**
 * Gabarit « Compte » : gain principal = marges.
 * Idée visuelle : un extrait de compte en papier, incliné, posé sur la scène ; la ligne qui bouge passée au feutre.
 * Rythme : héros sable, registre sur ivoire, situation pêche, étapes en fil vertical, validation sur mocha,
 * formation, pour qui sur sable, questions, cas proches, appel mocha.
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
import { VisuelCompte } from "../visuels";

/** Registre : des lignes de compte sans chiffre, une seule passée au feutre (celle du cas, dans le bloc à côté). */
function Registre() {
  return (
    <svg className="cc-registre" viewBox="0 0 320 150" aria-hidden="true" focusable="false">
      <rect width="320" height="150" rx="16" className="cc-rg-fond" />
      <path d="M20 38h280M20 74h280M20 110h280" className="cc-rg-trait" />
      <rect x="20" y="16" width="120" height="10" rx="5" className="cc-rg-l" />
      <rect x="244" y="16" width="56" height="10" rx="5" className="cc-rg-l" />
      <rect x="14" y="46" width="292" height="22" rx="8" className="cc-rg-feutre" />
      <rect x="20" y="52" width="150" height="10" rx="5" className="cc-rg-fort" />
      <rect x="230" y="52" width="70" height="10" rx="5" className="cc-rg-fort" />
      <rect x="20" y="88" width="96" height="10" rx="5" className="cc-rg-l" />
      <rect x="256" y="88" width="44" height="10" rx="5" className="cc-rg-l" />
      <rect x="20" y="124" width="136" height="10" rx="5" className="cc-rg-l" />
      <rect x="236" y="124" width="64" height="10" rx="5" className="cc-rg-l" />
    </svg>
  );
}

export function GabaritCompte({ cas, proches, dates }: DonneesPageCas) {
  return (
    <CadreCas gabarit="compte">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <VisuelCompte cas={cas} />
            <TexteHero cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} />
      <BlocGain cas={cas} decor={<Registre />} />
      <BlocSituation cas={cas} fond="peche" />
      <BlocMoyen cas={cas} forme="fil" />
      <BlocMain cas={cas} fond="mocha" />
      <BlocFormation cas={cas} />
      <BlocPourQui cas={cas} fond="sable" />
      <BlocQuestions cas={cas} />
      <BlocProches cas={cas} proches={proches} fond="sable" />
      <BlocAppel cas={cas} dates={dates} fond="mocha" />
    </CadreCas>
  );
}
