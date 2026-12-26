import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

/** Conseils d'impression des fiches et de la carte, puis le guide « Commander mes fiches ». Serveur. */
export function BienImprimer({
  afficheJourneeIa = false,
}: {
  afficheJourneeIa?: boolean;
}): React.JSX.Element {
  return (
    <section id="bien-imprimer" aria-label={T.imprimer.titre} className="mt-10 scroll-mt-20">
      <Carte>
        <EnTeteSection titre={T.imprimer.titre} />
        <ul className="mt-3 list-disc pl-6 text-[18px] leading-relaxed">
          {T.imprimer.conseils.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div id="commander-mes-fiches" className="mt-6 scroll-mt-20">
          <h3 className="text-fg text-[22px] font-extrabold">{T.imprimeur.titre}</h3>
          <p className="mt-1 text-[18px] leading-relaxed">{T.imprimeur.intro}</p>
          <ol className="mt-2 list-decimal pl-6 text-[18px] leading-relaxed">
            {T.imprimeur.etapes.map((e, i) => (
              <li key={e}>{i === 0 && afficheJourneeIa ? `${e} ${T.imprimeur.journeeIa}` : e}</li>
            ))}
          </ol>
        </div>
      </Carte>
    </section>
  );
}
