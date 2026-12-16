import { ENCRE, IVOIRE, PECHE, PECHE_VIVE, SAFRAN } from "../charte";
import { Cachet, Cadre, Motif, abs, flex } from "../socle";

import {
  Colonne,
  altStandard,
  libelleRubrique,
  photosDeVisuel,
  toucheDe,
  type Contexte,
  type Gabarit,
} from "./commun";

/**
 * Taille du texte de l'objet incliné : 58 px à l'échelle du canevas, réduite pour que le mot le plus
 * long tienne dans la largeur utile de l'objet (un mot ne se coupe pas : « Diagnostic » débordait).
 * Fraunces italique : ~0,56 em par caractère (estimation large, on préfère trop petit).
 */
export function tailleObjet(objet: string, largeurUtile: number, e: number): number {
  const plusLong = Math.max(1, ...objet.split(/\s+/).map((m) => m.length));
  const max = Math.round(58 * e);
  const min = Math.round(26 * e);
  return Math.max(min, Math.min(max, Math.floor(largeurUtile / (plusLong * 0.56))));
}

/**
 * Une offre se dit en mots, jamais en prix (règle de toute image). Visuel : panneau pêche, soleil,
 * objet encre incliné (le guide, le diagnostic…) et cachet safran (« Guide PDF »).
 */
function VisuelOffre({
  objet,
  cachet,
  ctx,
}: {
  objet: string;
  cachet: string | undefined;
  ctx: Contexte;
}) {
  const { l, h } = ctx.geo.visuel;
  const e = ctx.geo.e;
  const lo = Math.round(l * 0.56);
  const ho = Math.round(h * 0.5);
  const d = Math.round(150 * e);
  return (
    <div
      style={flex({
        position: "relative",
        width: l,
        height: h,
        background: `linear-gradient(160deg, ${PECHE}, ${PECHE_VIVE})`,
      })}
    >
      <Motif motif="soleil" l={l} h={h} touche="safran" sombre={false} />
      <div
        style={abs(
          Math.round((l - lo) / 2),
          Math.round((h - ho) / 2) + Math.round(20 * e),
          lo,
          ho,
          {
            background: ENCRE,
            borderRadius: Math.round(22 * e),
            transform: "rotate(-7deg)",
            boxShadow: `${Math.round(14 * e)}px ${Math.round(14 * e)}px 0 ${SAFRAN}`,
            flexDirection: "column",
            justifyContent: "space-between",
            padding: Math.round(28 * e),
          },
        )}
      >
        <div
          style={flex({
            width: Math.round(lo * 0.3),
            height: Math.round(10 * e),
            background: SAFRAN,
          })}
        />
        <div
          style={flex({
            fontFamily: "Fraunces",
            fontStyle: "italic",
            fontSize: tailleObjet(objet, lo - 2 * Math.round(28 * e), e),
            flexWrap: "wrap",
            lineHeight: 1.05,
            color: IVOIRE,
          })}
        >
          {objet}
        </div>
        <div
          style={flex({
            fontFamily: "Manrope",
            fontWeight: 700,
            fontSize: Math.round(20 * e),
            color: SAFRAN,
          })}
        >
          Axion-IA.com
        </div>
      </div>
      {cachet ? (
        <div style={abs(l - d - Math.round(36 * e), Math.round(86 * e), d, d)}>
          <Cachet
            diametre={d}
            fond={SAFRAN}
            couleur={ENCRE}
            texte={cachet}
            taille={Math.round(26 * e)}
            angle={9}
          />
        </div>
      ) : null}
    </div>
  );
}

export const offre: Gabarit<"offre"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const touche = toucheDe(d.rubrique);
    return (
      <Cadre
        touche={touche}
        geo={ctx.geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <Colonne
            geo={ctx.geo}
            fond="ivoire"
            touche={touche}
            titre={d.titre}
            accent={d.accent}
            sousTitre={d.sousTitre}
            kicker={libelleRubrique(d.rubrique) ?? "Offre"}
          />
        }
        visuel={<VisuelOffre objet={d.objet} cachet={d.cachet} ctx={ctx} />}
      />
    );
  },
  alt: (d) =>
    altStandard(
      `Offre Axion-IA.com : ${d.titre}`,
      undefined,
      `Objet encre « ${d.objet} » incliné devant un soleil, sur fond pêche${d.cachet ? `, cachet « ${d.cachet} »` : ""}`,
    ),
};
