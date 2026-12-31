/**
 * Gabarit « Équipe » : gain principal = charges de personnel.
 * Idée visuelle : premier écran sombre en plein cadre, l'équipe en silhouettes devant son planning.
 * Rythme : héros mocha, gain sur ivoire, formation sur safran (l'équipe d'abord), situation sable, étapes en tuiles
 * inégales, validation pêche, pour qui, questions sur sable, cas proches, appel mocha.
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
import { VisuelEquipe } from "../visuels";

/** La même équipe, plus d'activité : quatre silhouettes identiques, une pile qui grandit. Aucun chiffre. */
function MemeEquipe() {
  return (
    <svg className="cc-meme" viewBox="0 0 320 150" aria-hidden="true" focusable="false">
      {[40, 100, 160, 220].map((x) => (
        <g key={x} className="cc-me-p">
          <circle cx={x} cy="88" r="15" />
          <path d={`M${x - 24} 146q0-42 24-42q24 0 24 42z`} />
        </g>
      ))}
      <rect x="262" y="104" width="44" height="14" rx="5" className="cc-me-1" />
      <rect x="262" y="84" width="44" height="14" rx="5" className="cc-me-2" />
      <rect x="262" y="64" width="44" height="14" rx="5" className="cc-me-3" />
      <rect x="262" y="44" width="44" height="14" rx="5" className="cc-me-3" />
      <path d="M26 40c60-26 150-30 222-8" className="cc-me-fleche" />
      <path d="M232 20l18 12-20 10" className="cc-me-fleche" />
    </svg>
  );
}

export function GabaritEquipe({ cas, proches, dates, enrichi, situation }: DonneesPageCas) {
  // La démonstration suit le gain ; pour un échange ou un contrôle, le problème vécu passe avant (modèle § 4).
  const apres = demonstrationApresSituation(enrichi);
  const demo = <BlocDemonstration cas={cas} enrichi={enrichi} fond="sable" />;
  return (
    <CadreCas gabarit="equipe">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <TexteHero cas={cas} enrichi={enrichi} />
            <VisuelEquipe cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} enrichi={enrichi} />
      <BlocGain cas={cas} enrichi={enrichi} decor={<MemeEquipe />} />
      {apres ? null : demo}
      <BlocFormation cas={cas} enrichi={enrichi} fond="safran" />
      <BlocSituation cas={cas} enrichi={enrichi} fond="sable" scene />
      {apres ? demo : null}
      <BlocSystemeIo cas={cas} enrichi={enrichi} />
      <BlocMoyen cas={cas} enrichi={enrichi} forme="bento" />
      <BlocConditions enrichi={enrichi} fond="sable" />
      <BlocMain cas={cas} enrichi={enrichi} fond="peche" />
      <BlocPourQui cas={cas} enrichi={enrichi} />
      <BlocQuestions cas={cas} enrichi={enrichi} fond="sable" />
      <BlocFinParrainage />
      <BlocProches situation={situation} cas={cas} enrichi={enrichi} proches={proches} />
      <BlocAppel cas={cas} enrichi={enrichi} dates={dates} />
    </CadreCas>
  );
}
