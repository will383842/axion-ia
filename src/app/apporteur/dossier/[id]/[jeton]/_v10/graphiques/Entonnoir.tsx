// Entonnoir horizontal : des formes qui rétrécissent, valeur et libellé collés à chacune.
// SERVEUR, aucun JavaScript. Les chiffres sont ceux de l'apporteur seul : aucune comparaison.
import { couleurGraphique } from "./echelle";

/** Opacité d'une étape : décroît de 0,2 par étape, jamais sous 0,35 (lisible avec 6 étapes et plus). */
export const opaciteEtape = (i: number): number => Math.max(0.35, 1 - i * 0.2);

export type EtapeEntonnoir = { libelle: string; valeur: number; texte: string };

const W = 600;
const H = 190;

export function Entonnoir({
  id,
  titre,
  etapes,
}: {
  id: string;
  titre: string;
  etapes: readonly EtapeEntonnoir[];
}): React.JSX.Element {
  const n = etapes.length;
  const col = n ? W / n : W;
  const max = Math.max(...etapes.map((e) => e.valeur), 1);
  const haut = (v: number) => Math.max(18, (Math.max(v, 0) / max) * (H - 20));
  const c = couleurGraphique(1);
  const mi = H / 2;
  return (
    <div className="w-full max-w-2xl">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${titre} : ${etapes.map((e) => `${e.libelle} ${e.texte}`).join(", ")}`}
        className="block h-auto w-full"
      >
        {etapes.map((e, i) => {
          const h0 = haut(e.valeur);
          const h1 = i < n - 1 ? haut(etapes[i + 1]!.valeur) : h0 * 0.8;
          const x0 = col * i;
          const x1 = col * (i + 1);
          return (
            <path
              key={`${id}-${e.libelle}`}
              data-etape=""
              d={`M${x0.toFixed(1)} ${(mi - h0 / 2).toFixed(1)}L${x1.toFixed(1)} ${(mi - h1 / 2).toFixed(1)}V${(mi + h1 / 2).toFixed(1)}L${x0.toFixed(1)} ${(mi + h0 / 2).toFixed(1)}Z`}
              style={{ fill: c, stroke: "var(--color-paper)" }}
              fillOpacity={opaciteEtape(i)}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
      <ol
        className="m-0 grid list-none grid-cols-2 gap-2 p-0 pt-2 text-center text-[var(--color-fg)] min-[480px]:[grid-template-columns:var(--colonnes)]"
        style={{ "--colonnes": `repeat(${Math.max(n, 1)},minmax(0,1fr))` } as React.CSSProperties}
      >
        {etapes.map((e) => (
          <li key={e.libelle} className="flex flex-col">
            <b className="text-2xl leading-tight font-[800]">{e.texte}</b>
            <span className="text-[18px] text-[var(--color-fg-soft)]">{e.libelle}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
