/**
 * Gabarit « Tableau » : gain principal = rentabilité.
 * Idée visuelle : un tableau de bord en tuiles de tailles inégales, la scène dans la grande tuile.
 * Rythme : héros sable en tuiles, gain sur mocha, situation ivoire avec scène, moyen en deux colonnes sur pêche,
 * pour qui, duo validation et formation sur sable, questions, cas proches sur sable, appel mocha.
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
import { VisuelTableau } from "../visuels";

/** Ce qui rapporte, ce qui coûte : deux séries de barres qui s'écartent. Aucun chiffre. */
function Ecart() {
  return (
    <svg className="cc-ecart" viewBox="0 0 320 150" aria-hidden="true" focusable="false">
      <path d="M16 134h288" className="cc-ec-axe" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect
            x={28 + i * 72}
            y={84 - i * 22}
            width="24"
            height={50 + i * 22}
            rx="7"
            className="cc-ec-a"
          />
          <rect
            x={56 + i * 72}
            y={78 + i * 6}
            width="24"
            height={56 - i * 6}
            rx="7"
            className="cc-ec-b"
          />
        </g>
      ))}
    </svg>
  );
}

export function GabaritTableau({ cas, proches, dates, enrichi, situation }: DonneesPageCas) {
  // La démonstration suit le gain ; pour un échange ou un contrôle, le problème vécu passe avant (modèle § 4).
  const apres = demonstrationApresSituation(enrichi);
  const demo = <BlocDemonstration cas={cas} enrichi={enrichi} fond="sable" />;
  return (
    <CadreCas gabarit="tableau">
      <section className="cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <Fil cas={cas} />
          <div className="cc-hero-g">
            <TexteHero cas={cas} enrichi={enrichi} />
            <VisuelTableau cas={cas} />
          </div>
        </div>
      </section>
      <EnBref cas={cas} enrichi={enrichi} />
      <BlocGain cas={cas} enrichi={enrichi} fond="mocha" decor={<Ecart />} />
      {apres ? null : demo}
      <BlocSituation cas={cas} enrichi={enrichi} scene />
      {apres ? demo : null}
      <BlocSystemeIo cas={cas} enrichi={enrichi} />
      <BlocMoyen cas={cas} enrichi={enrichi} fond="peche" forme="colonnes" />
      <BlocConditions enrichi={enrichi} />
      <BlocPourQui cas={cas} enrichi={enrichi} />
      <BlocMainEtFormation cas={cas} enrichi={enrichi} fond="sable" />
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
