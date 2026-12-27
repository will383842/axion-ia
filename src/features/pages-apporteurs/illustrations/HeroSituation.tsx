/**
 * Héros « Situation » : le chemin de la scène, une station par scène de la page (de 2 à 6). Chaque station est un
 * lieu d'entreprise ; la première est toujours un siège à plusieurs étages.
 */
import { borner } from "./HeroProfil";
import { Immeuble, Personne, f, t } from "./Formes";
import { Legende } from "./Legende";
import type { DonneesDessin } from "./types";

export function HeroSituation({ mots, nombre }: DonneesDessin) {
  const n = borner(nombre, 2, 6);
  const stations = Array.from({ length: n }, (_, i) => ({
    x: 75 + (i * 350) / (n - 1),
    y: i % 2 ? 340 : 190,
  }));
  const chemin = stations
    .map((s, i) =>
      i === 0
        ? `M${s.x} ${s.y}`
        : `C${stations[i - 1]!.x + 80} ${stations[i - 1]!.y} ${s.x - 80} ${s.y} ${s.x} ${s.y}`,
    )
    .join(" ");
  return (
    <div className="aa-vis aa-vis--chemin" data-dessin="chemin" data-stations={n}>
      <svg viewBox="0 0 500 420" aria-hidden="true" focusable="false">
        <path
          className={t("terracotta")}
          d={chemin}
          fill="none"
          strokeWidth="6"
          strokeDasharray="4 14"
          strokeLinecap="round"
        />
        {stations.map((s, i) => (
          <g key={i}>
            <circle className={f(i % 2 ? "peche" : "paper")} cx={s.x} cy={s.y} r="62" />
            {i === 0 ? (
              <Immeuble x={s.x - 32} y={s.y + 30} largeur={64} etages={3} mur="sable" />
            ) : (
              <>
                <Personne x={s.x - 18} y={s.y - 8} />
                <Personne x={s.x + 20} y={s.y - 2} corps="mocha" />
              </>
            )}
            <circle className={f("mocha")} cx={s.x} cy={s.y - 66} r="17" />
            {Array.from({ length: i + 1 }, (_, k) => (
              <circle
                key={k}
                className={f("safran")}
                cx={s.x - i * 4.5 + k * 9}
                cy={s.y - 66}
                r="3"
              />
            ))}
          </g>
        ))}
      </svg>
      <Legende mots={mots} />
    </div>
  );
}
