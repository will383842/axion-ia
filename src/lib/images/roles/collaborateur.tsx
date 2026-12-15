/**
 * Image de partage d'une page de collaborateur ou collaboratrice — rendu validé par Will (PR 3719),
 * remis dans le cadre commun : logo en haut à gauche, prénom Manrope 800, ville en couleur de la
 * famille, portrait en arche (ou silhouette D7 sans photo), cachet de la carte de France.
 * Aucun nombre : « N collaborateurs » est réservé au rôle `donnees`, avec source.
 */
import { ENCRE, FAMILLES, IVOIRE, NOM_MARQUE, PHRASE_EQUIPE } from "../charte";
import {
  Cachet,
  Cadre,
  FONDS,
  Pastille,
  Photo,
  Silhouette,
  TrameFrance,
  abs,
  flex,
  POINTS_ILLUSTRATIFS,
  tailleTitre,
} from "../socle";

import type { Gabarit } from "./commun";

const LIGNE: Record<"f" | "m" | "n", string> = {
  f: `Collaboratrice ${NOM_MARQUE}`,
  m: `Collaborateur ${NOM_MARQUE}`,
  n: `De l'équipe ${NOM_MARQUE}`,
};

export const collaborateur: Gabarit<"collaborateur"> = {
  fond: () => "mocha",
  photos: (d) => (d.photo ? [d.photo] : []),
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { e, texte, visuel } = geo;
    const fam = FAMILLES[d.famille];
    const c = FONDS.mocha;
    const tPrenom = tailleTitre(
      d.prenom,
      texte.l,
      texte.h * 0.36,
      Math.round(150 * e),
      Math.round(72 * e),
    );
    const l = visuel.l;
    const h = visuel.h;
    const arche = { l: Math.round(l * 0.62), h: Math.round(h * 0.8) };
    const xArche = Math.round(l * 0.2);
    const photo = d.photo ? ctx.photos[d.photo] : undefined;
    const lieu = d.ville ? `à ${d.ville}` : d.departement ? `dans ${d.departement}` : null;
    const cachet = Math.round(l * 0.5);
    return (
      <Cadre
        geo={geo}
        fond="mocha"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column", width: texte.l })}>
            <div
              style={flex({
                fontWeight: 700,
                fontSize: Math.round(28 * e),
                color: c.texte,
                marginBottom: Math.round(8 * e),
              })}
            >
              {LIGNE[d.accord]}
            </div>
            <div
              style={flex({
                width: texte.l,
                fontWeight: 800,
                fontSize: tPrenom,
                lineHeight: 1,
                letterSpacing: -tPrenom * 0.03,
                color: c.texte,
              })}
            >
              {d.prenom}
            </div>
            {lieu ? (
              <div
                style={flex({
                  marginTop: Math.round(8 * e),
                  fontWeight: 800,
                  fontSize: Math.round(46 * e),
                  color: fam.secondClaire,
                })}
              >
                {lieu}
              </div>
            ) : null}
            <div style={flex({ marginTop: Math.round(22 * e) })}>
              <Pastille
                texte={PHRASE_EQUIPE}
                fond={fam.second}
                couleur={ENCRE}
                taille={Math.round(24 * e)}
                angle={-2}
              />
            </div>
          </div>
        }
        visuel={
          <div
            style={flex({
              position: "relative",
              width: l,
              height: h,
              background: `linear-gradient(160deg, ${fam.nuit} 0%, ${fam.base} 100%)`,
            })}
          >
            <div
              style={abs(xArche, h - arche.h, arche.l, arche.h, {
                borderRadius: `${arche.l / 2}px ${arche.l / 2}px 0 0`,
                border: `8px solid ${IVOIRE}`,
                overflow: "hidden",
                background: fam.pale,
              })}
            >
              {photo ? (
                <Photo
                  src={photo}
                  alt={`Portrait de ${d.prenom}, ${LIGNE[d.accord]}`}
                  l={arche.l - 16}
                  h={arche.h - 8}
                  position="50% 20%"
                />
              ) : (
                <Silhouette l={arche.l - 16} h={arche.h - 8} couleur={fam.base} />
              )}
            </div>
            <div style={abs(Math.round(l * 0.04), Math.round(h * 0.05), cachet, cachet, {})}>
              <Cachet
                diametre={cachet}
                fond={fam.pale}
                couleur={ENCRE}
                anneau={IVOIRE}
                angle={0}
                enfants={
                  <TrameFrance
                    l={Math.round(cachet * 0.62)}
                    couleurFond={IVOIRE}
                    couleurTrait={fam.base}
                    points={POINTS_ILLUSTRATIFS}
                    couleurPoint={fam.base}
                    sien={POINTS_ILLUSTRATIFS[3]}
                    couleurSien={fam.second}
                  />
                }
              />
            </div>
          </div>
        }
      />
    );
  },
  alt: (d) => `${LIGNE[d.accord]}${d.ville ? ` à ${d.ville}` : ""} : ${d.prenom}.`,
};
