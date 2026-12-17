import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

/** Conseils d'impression des fiches et de la carte. Serveur. */
export function BienImprimer(): React.JSX.Element {
  return (
    <section id="bien-imprimer" aria-label={T.imprimer.titre} className="mt-10 scroll-mt-20">
      <Carte>
        <EnTeteSection titre={T.imprimer.titre} />
        <ul className="mt-3 list-disc pl-6 text-[18px] leading-relaxed">
          {T.imprimer.conseils.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Carte>
    </section>
  );
}
