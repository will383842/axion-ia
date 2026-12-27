/**
 * Héros « Profil » : la personne au milieu de son carnet d'adresses. Autant d'entreprises autour d'elle que de mots
 * sur la page (de 3 à 6), toutes à plusieurs étages : bureaux, sites, équipes.
 */
import { Immeuble, Personne, f, t } from "./Formes";
import { Legende } from "./Legende";
import type { DonneesDessin } from "./types";

export const borner = (n: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, n));

export function HeroProfil({ mots }: DonneesDessin) {
  const n = borner(mots.length, 3, 6);
  const places = Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: 240 + Math.cos(angle) * 170, y: 220 + Math.sin(angle) * 150 };
  });
  return (
    <div className="aa-vis aa-vis--carnet" data-dessin="carnet">
      <svg viewBox="0 0 480 440" aria-hidden="true" focusable="false">
        {places.map((p, i) => (
          <line
            key={i}
            className={t("terracotta")}
            x1="240"
            y1="220"
            x2={p.x}
            y2={p.y}
            strokeWidth="4"
            strokeDasharray="2 12"
            strokeLinecap="round"
          />
        ))}
        <circle className={f("peche")} cx="240" cy="220" r="82" />
        <rect className={f("paper")} x="190" y="232" width="100" height="44" rx="10" />
        <path className={t("mocha")} d="M240 236v36" strokeWidth="3" />
        <Personne x={240} y={188} taille={1.7} />
        {places.map((p, i) => (
          <g key={i}>
            <circle className={f(i % 2 ? "sable" : "ivoire")} cx={p.x} cy={p.y} r="54" />
            <Immeuble x={p.x - 30} y={p.y + 30} largeur={60} etages={i % 2 ? 2 : 3} />
          </g>
        ))}
      </svg>
      <Legende mots={mots} />
    </div>
  );
}
