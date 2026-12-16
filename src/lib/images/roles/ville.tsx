import { ENCRE, IVOIRE, NOM_MARQUE, SAFRAN, TOUCHES } from "../charte";
import {
  Cadre,
  Cachet,
  FONDS,
  Pastille,
  TitreAccent,
  TrameFrance,
  POINTS_ILLUSTRATIFS,
  abs,
  flex,
} from "../socle";

import {
  couleurAccent,
  photosDeVisuel,
  texteSur,
  toucheDe,
  visuelDe,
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
    const { geo } = ctx;
    const { e } = geo;
    const touche = toucheDe(d.rubrique);
    const t = TOUCHES[touche];
    const accentCouleur = couleurAccent(touche, "ivoire");
    // Plaquette : « L'IA pour les entreprises de <Ville> » ; le nom (souligné) réduit et passe à la
    // ligne après chaque tiret plutôt que de déborder (« Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson »).
    const tPrefixe = Math.round(52 * e);
    const reserve = Math.round(tPrefixe * 2.2 + 27 * e * 2.6 + 70 * e);
    const tVille = tailleNomLieu(
      d.ville,
      geo.texte.l,
      geo.texte.h - reserve,
      Math.round(84 * e),
      Math.round(30 * e),
    );
    const { l, h } = geo.visuel;
    const cachet = Math.round(180 * e);
    const largeurCarte = Math.round(Math.min(l * 0.86, h * 0.86 * (1000 / 962)));
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column", width: geo.texte.l })}>
            <TitreAccent
              texte="L'IA pour les entreprises de"
              taille={tPrefixe}
              couleur={FONDS.ivoire.texte}
              couleurAccent={accentCouleur}
              largeur={geo.texte.l}
            />
            <div
              style={flex({
                flexWrap: "wrap",
                width: geo.texte.l,
                fontFamily: "Manrope",
                fontWeight: 800,
                fontSize: tVille,
                lineHeight: 1.06,
                letterSpacing: -tVille * 0.03,
                color: accentCouleur,
              })}
            >
              {segmentsDeLieu(d.ville).map((seg, i) => (
                <div
                  key={i}
                  style={flex({
                    marginRight: seg.endsWith("-") ? 0 : Math.round(tVille * 0.26),
                    borderBottom: `${Math.max(4, Math.round(tVille * 0.07))}px solid ${accentCouleur}`,
                  })}
                >
                  {seg}
                </div>
              ))}
            </div>
            <div style={flex({ marginTop: Math.round(26 * e) })}>
              <Pastille
                texte="Rendez-vous près de chez vous"
                fond={t.aplat}
                couleur={texteSur(t.aplat)}
                taille={Math.round(27 * e)}
                angle={-2.5}
              />
            </div>
          </div>
        }
        visuel={
          d.visuel?.type === "photo" ? (
            visuelDe(d.visuel, ctx, { touche, sombre: true, graine: `ville|${d.ville}` })
          ) : (
            <div
              style={flex({
                position: "relative",
                width: l,
                height: h,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <TrameFrance
                l={largeurCarte}
                couleurFond={IVOIRE}
                couleurTrait={t.surIvoire}
                points={POINTS_ILLUSTRATIFS}
                couleurPoint={t.surIvoire}
              />
              <div style={abs(Math.round(l * 0.5), Math.round(h * 0.2), cachet, cachet, {})}>
                <Cachet
                  diametre={cachet}
                  fond={SAFRAN}
                  couleur={ENCRE}
                  texte={d.ville}
                  taille={Math.max(
                    Math.round(14 * e),
                    Math.min(
                      Math.round(30 * e),
                      Math.floor(
                        (cachet * 0.7) /
                          (Math.max(...segmentsDeLieu(d.ville).map((x) => x.length)) * 0.6),
                      ),
                    ),
                  )}
                  angle={-8}
                />
              </div>
            </div>
          )
        }
      />
    );
  },
  alt: (d) => `${NOM_MARQUE} à ${d.ville} : carte de France aux couleurs de la charte.`,
};
