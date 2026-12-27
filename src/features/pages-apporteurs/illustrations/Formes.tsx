/**
 * Formes SVG communes aux dessins d'entreprise : bâtiment, personne, camion. Aucune couleur ici : la classe
 * `aa-f-<teinte>` la donne. Aucun texte dans les dessins : les mots de la page sont en HTML, à côté.
 */
import type { Teinte } from "./types";

export const f = (teinte: Teinte): string => `aa-f-${teinte}`;
export const t = (teinte: Teinte): string => `aa-t-s-${teinte}`;

export function Personne({
  x,
  y,
  taille = 1,
  corps = "terracotta",
}: {
  x: number;
  y: number;
  taille?: number;
  corps?: Teinte;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${taille})`}>
      <path className={f(corps)} d="M-18 40c0-20 8-30 18-30s18 10 18 30z" />
      <circle className={f("mocha")} cx="0" cy="-4" r="11" />
    </g>
  );
}

/** Immeuble de bureaux : `etages` rangées de fenêtres, toujours plusieurs (une entreprise structurée). */
export function Immeuble({
  x,
  y,
  largeur,
  etages,
  mur = "paper",
}: {
  x: number;
  y: number;
  largeur: number;
  etages: number;
  mur?: Teinte;
}) {
  const hauteur = etages * 22 + 14;
  const colonnes = Math.max(2, Math.floor((largeur - 10) / 20));
  return (
    <g transform={`translate(${x} ${y - hauteur})`}>
      <rect className={f(mur)} width={largeur} height={hauteur} rx="8" />
      {Array.from({ length: etages * colonnes }, (_, i) => (
        <rect
          key={i}
          className={f(i % 5 === 2 ? "safran" : "mocha")}
          x={8 + (i % colonnes) * ((largeur - 16) / colonnes)}
          y={10 + Math.floor(i / colonnes) * 22}
          width={(largeur - 16) / colonnes - 6}
          height="12"
          rx="3"
        />
      ))}
    </g>
  );
}

export function Camion({ x, y, taille = 1 }: { x: number; y: number; taille?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${taille})`}>
      <rect className={f("paper")} width="92" height="44" rx="6" />
      <path className={f("terracotta")} d="M98 14h22l14 18v12h-36z" />
      <rect className={f("sable")} x="104" y="19" width="14" height="10" rx="2" />
      {[20, 70, 118].map((cx) => (
        <g key={cx}>
          <circle className={f("mocha")} cx={cx} cy="48" r="11" />
          <circle className={f("sable-fonce")} cx={cx} cy="48" r="4" />
        </g>
      ))}
    </g>
  );
}
