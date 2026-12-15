import { BLANC, ENCRE, NOM_MARQUE, TOUCHES } from "../charte";
import { Cadre, FONDS, TamponLieu, TrameFrance, POINTS_ILLUSTRATIFS, flex } from "../socle";

import {
  couleurAccent,
  photosDeVisuel,
  toucheDe,
  visuelDe,
  texteSur,
  type Gabarit,
} from "./commun";

/** Coupe un nom de lieu après chaque tiret et à chaque espace : un nom très long passe à la ligne. */
export function segmentsDeLieu(nom: string): string[] {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((mot) => mot.match(/[^-]+-?|-/g) ?? [mot]);
}

/** Plus grande taille (≤ max) pour laquelle le nom tient dans la largeur et la hauteur données. */
export function tailleNomLieu(
  nom: string,
  largeur: number,
  hauteur: number,
  max: number,
  min: number,
): number {
  const segments = segmentsDeLieu(nom);
  for (let t = max; t >= min; t -= 2) {
    const cL = t * 0.62;
    let lignes = 1;
    let courant = 0;
    for (const seg of segments) {
      const w = seg.length * cL;
      if (courant > 0 && courant + w > largeur) {
        lignes += 1;
        courant = w;
      } else courant += w;
    }
    const plusLong = Math.max(...segments.map((x) => x.length * cL));
    if (plusLong <= largeur && lignes * t * 1.06 <= hauteur) return t;
  }
  return min;
}

export const ville: Gabarit<"ville"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const FONDS_TEXTE = FONDS.ivoire.texte;
    const { geo } = ctx;
    const { e } = geo;
    const touche = toucheDe(d.rubrique);
    const t = TOUCHES[touche];
    const titre = `${NOM_MARQUE} à ${d.ville}`;
    const lieu = d.departement ?? "Partout en France";
    // Capitales espacées : ~0,86 em par lettre + 2 em de bourrelet. Le texte réduit plutôt que déborder.
    const tDepartement = Math.max(
      Math.round(14 * e),
      Math.min(Math.round(22 * e), Math.floor(geo.texte.l / (lieu.length * 0.86 + 2.4))),
    );
    const tPrefixe = Math.round(40 * e);
    const hDispo =
      geo.texte.h - Math.round(tDepartement * 2.6 + 20 * e) - Math.round(tPrefixe * 1.5);
    const tVille = tailleNomLieu(
      d.ville,
      geo.texte.l,
      hDispo,
      Math.round(84 * e),
      Math.round(30 * e),
    );
    const segments = segmentsDeLieu(d.ville);
    const { l, h } = geo.visuel;
    const largeurCarte = Math.round(Math.min(l * 0.86, h * 0.86 * (1000 / 962)));
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column" })}>
            <div style={flex({ marginBottom: Math.round(20 * e) })}>
              <TamponLieu
                texte={lieu}
                couleur={texteSur(t.aplat)}
                fond={t.aplat}
                taille={tDepartement}
              />
            </div>
            <div
              style={flex({
                flexDirection: "column",
                width: geo.texte.l,
                fontFamily: "Manrope",
                fontWeight: 800,
                color: FONDS_TEXTE,
              })}
            >
              <div style={flex({ fontSize: tPrefixe, lineHeight: 1.1 })}>{`${NOM_MARQUE} à`}</div>
              <div
                style={flex({
                  flexWrap: "wrap",
                  fontSize: tVille,
                  lineHeight: 1.06,
                  letterSpacing: -tVille * 0.02,
                  color: couleurAccent(touche, "ivoire"),
                })}
              >
                {segments.map((seg, i) => (
                  <div
                    key={i}
                    style={flex({ marginRight: seg.endsWith("-") ? 0 : Math.round(tVille * 0.26) })}
                  >
                    {seg}
                  </div>
                ))}
              </div>
            </div>
          </div>
        }
        visuel={
          d.visuel?.type === "photo" ? (
            visuelDe(d.visuel, ctx, { touche, sombre: true, graine: titre })
          ) : (
            <div
              style={flex({
                width: l,
                height: h,
                background: t.doux,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <TrameFrance
                l={largeurCarte}
                couleurFond={texteSur(t.doux) === ENCRE ? BLANC : t.doux}
                couleurTrait={t.aplat}
                points={POINTS_ILLUSTRATIFS}
                couleurPoint={t.aplat}
              />
            </div>
          )
        }
      />
    );
  },
  alt: (d) => `${NOM_MARQUE} à ${d.ville} : carte de France aux couleurs de la charte.`,
};
