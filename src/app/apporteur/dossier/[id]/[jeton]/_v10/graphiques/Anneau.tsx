// Anneau (donut) : total au centre, légende en liste. SERVEUR, aucun JavaScript.
// Les parts se lisent en valeurs, jamais en pourcentages.
import { couleurGraphique } from "./echelle";

export type SegmentAnneau = { libelle: string; valeur: number; texte: string; couleur: number };

const R = 74;
const C = 2 * Math.PI * R;

export function Anneau({
  id,
  titre,
  segments,
  centre,
  centreLibelle,
}: {
  id: string;
  titre: string;
  segments: readonly SegmentAnneau[];
  centre: string;
  centreLibelle: string;
}): React.JSX.Element {
  const total = segments.reduce((a, s) => a + Math.max(s.valeur, 0), 0);
  const ecart = segments.filter((s) => s.valeur > 0).length > 1 ? 7 : 0;
  let decalage = 0;
  // Au-delà de quatre chiffres (1 000 € avec les centimes), le total déborde du trou de l'anneau : il passe dessous.
  const sous = centre.replace(/\D/g, "").length > 4;
  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-4 sm:flex-row sm:gap-8">
      <div className="relative w-full max-w-60 shrink-0">
        <svg
          viewBox="0 0 220 220"
          role="img"
          aria-label={`${titre} : ${segments.map((s) => `${s.libelle} ${s.texte}`).join(", ")}`}
          className="block h-auto w-full"
        >
          <circle
            cx={110}
            cy={110}
            r={R}
            fill="none"
            style={{ stroke: "var(--color-sand)" }}
            strokeWidth={30}
          />
          {total > 0 &&
            segments.map((s) => {
              if (s.valeur <= 0) return null;
              const part = (s.valeur / total) * C;
              const len = Math.max(part - ecart, 1);
              const el = (
                <circle
                  key={`${id}-${s.libelle}`}
                  data-segment=""
                  cx={110}
                  cy={110}
                  r={R}
                  fill="none"
                  style={{ stroke: couleurGraphique(s.couleur) }}
                  strokeWidth={30}
                  strokeLinecap="round"
                  strokeDasharray={`${len.toFixed(1)} ${(C - len).toFixed(1)}`}
                  strokeDashoffset={(-decalage - ecart / 2).toFixed(1)}
                  transform="rotate(-90 110 110)"
                />
              );
              decalage += part;
              return el;
            })}
        </svg>
        <div
          data-centre=""
          className={`flex flex-col items-center justify-center text-center text-[var(--color-fg)] ${sous ? "mt-2" : "absolute inset-0"}`}
        >
          <b className="text-3xl leading-none font-[800]">{centre}</b>
          <span className="mt-1 text-[18px] text-[var(--color-fg-soft)]">{centreLibelle}</span>
        </div>
      </div>
      <ul className="m-0 w-full list-none space-y-2 p-0 text-lg text-[var(--color-fg)]">
        {segments.map((s) => (
          <li key={s.libelle} className="flex min-h-12 flex-wrap items-center gap-x-3">
            <i
              className="size-4 shrink-0 rounded-full"
              style={{ background: couleurGraphique(s.couleur) }}
              aria-hidden="true"
            />
            <span className="flex-1">{s.libelle}</span>
            <b>{s.texte}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
