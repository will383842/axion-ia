import type { ReactElement } from "react";

import { flex } from "./style";

export interface TitreAccentProps {
  texte: string;
  /** UN mot du titre, coloré et souligné (plaquette validée). */
  accent?: string | undefined;
  taille: number;
  couleur: string;
  couleurAccent: string;
  largeur: number;
  /** Nombre de mots affichés (8 par défaut ; une citation en porte jusqu'à 18). */
  motsMax?: number | undefined;
}

/** Titre Manrope 800 (8 mots au plus), un mot d'accent coloré et souligné. Un mot = une boîte flex (retour à la ligne sûr). */
export function TitreAccent({
  texte,
  accent,
  taille,
  couleur,
  couleurAccent,
  largeur,
  motsMax = 8,
}: TitreAccentProps): ReactElement {
  const mots = texte.split(/\s+/).filter(Boolean).slice(0, motsMax);
  return (
    <div
      style={flex({
        flexWrap: "wrap",
        width: largeur,
        fontFamily: "Manrope",
        fontWeight: 800,
        fontSize: taille,
        lineHeight: 1.04,
        letterSpacing: -taille * 0.03,
        color: couleur,
      })}
    >
      {mots.map((mot, i) => {
        const marge = { marginRight: taille * 0.26 };
        if (accent && mot.endsWith(accent)) {
          const prefixe = mot.slice(0, mot.length - accent.length);
          return (
            <div key={i} style={flex(marge)}>
              {prefixe ? (
                // L'apostrophe de l'élision (l', d', qu') est suivie d'un blanc de chasse : on le reprend.
                <div style={flex(/['’]$/.test(prefixe) ? { marginRight: -taille * 0.1 } : {})}>
                  {prefixe}
                </div>
              ) : null}
              <div
                style={flex({
                  color: couleurAccent,
                  borderBottom: `${Math.max(4, Math.round(taille * 0.07))}px solid ${couleurAccent}`,
                })}
              >
                {accent}
              </div>
            </div>
          );
        }
        return (
          <div key={i} style={flex(marge)}>
            {mot}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Plus grande taille (de 84 à 36 px, pas de 4) pour laquelle le titre tient dans `largeur` × `hauteur`.
 * Estimation de la largeur d'un caractère de Manrope 800 : 0,6 em (un peu large : on préfère trop petit).
 */
export function tailleTitre(
  texte: string,
  largeur: number,
  hauteur: number,
  max = 84,
  min = 36,
): number {
  const mots = texte.split(/\s+/).filter(Boolean);
  for (let t = max; t >= min; t -= 4) {
    const cL = t * 0.6;
    let lignes = 1;
    let courant = 0;
    for (const mot of mots) {
      const w = mot.length * cL;
      const avec = courant === 0 ? w : courant + t * 0.26 + w;
      if (avec > largeur && courant > 0) {
        lignes += 1;
        courant = w;
      } else courant = avec;
    }
    const plusLong = Math.max(...mots.map((m) => m.length * cL));
    if (plusLong <= largeur && lignes * t * 1.04 <= hauteur) return t;
  }
  return min;
}
