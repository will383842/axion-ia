/**
 * Image de partage du fondateur — rendu validé par Will (PR de la branche feat/og-fondateur-charte),
 * remis dans le cadre commun : mêmes couleurs, mêmes formes, Manrope 800 ; le logo reste en haut à gauche.
 */
import {
  BLANC,
  BRAISE,
  BRIQUE,
  ENCRE,
  FRAMBOISE,
  IVOIRE,
  JAUNE_CLAIR,
  LIME,
  NOM_MARQUE,
  ORANGE_DEGRADE,
  PHRASE_EQUIPE,
  SAFRAN,
} from "../charte";
import { Cadre, Cachet, Pastille, SouligneMain, abs, flex } from "../socle";
import { Photo } from "../socle";

import type { Gabarit } from "./commun";

import {
  PHOTOS_FONDATEUR,
  PORTRAIT_PAR_DEFAUT_SRC,
  choisirPhotoParHachage,
} from "../../equipe/photo-fondateur-banque";

/**
 * Portrait de la carte : la banque figée du fondateur (une seule source, `src/lib/equipe`), jamais
 * une liste recopiée ici. Même clé = même portrait ; sans clé, le portrait par défaut. Le texte
 * alternatif vient de la même entrée : il décrit toujours la photo qu'on voit.
 */
export function portraitFondateur(cle: string | undefined): { src: string; alt: string } {
  if (!cle) {
    return {
      src: PORTRAIT_PAR_DEFAUT_SRC,
      alt: `Portrait de Williams Jullin, fondateur et dirigeant d'${NOM_MARQUE}`,
    };
  }
  const p = choisirPhotoParHachage(cle, PHOTOS_FONDATEUR);
  return { src: p.src800, alt: p.alt };
}
const PRENOM = "Williams";
const FAMILLE = "Jullin";
const PHRASE = "Transformer profondément votre entreprise par l'IA";
const PASTILLE = `Fondateur d'${NOM_MARQUE}`;

export const fondateur: Gabarit<"fondateur"> = {
  fond: () => "ivoire",
  photos: (d) => [portraitFondateur(d.cle).src],
  arbre: (d, ctx) => {
    const portrait = portraitFondateur(d.cle);
    const { geo } = ctx;
    const { e, texte, visuel } = geo;
    const tNom = Math.round(96 * e);
    const l = visuel.l;
    const h = visuel.h;
    const arche = { l: Math.round(l * 0.68), h: Math.round(h * 0.82) };
    const xArche = Math.round((l - arche.l) / 2);
    return (
      <Cadre
        geo={geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column", width: texte.l })}>
            <div
              style={flex({
                flexDirection: "column",
                fontWeight: 800,
                fontSize: tNom,
                lineHeight: 1,
                letterSpacing: -tNom * 0.02,
                color: BLANC,
              })}
            >
              <div style={flex()}>{PRENOM}</div>
              <div style={flex()}>{FAMILLE}</div>
            </div>
            <div style={flex({ marginTop: Math.round(6 * e) })}>
              <SouligneMain
                l={Math.round(360 * e)}
                couleur={BRAISE}
                epaisseur={Math.round(10 * e)}
              />
            </div>
            <div style={flex({ marginTop: Math.round(16 * e) })}>
              <Pastille
                texte={PASTILLE}
                fond={BRIQUE}
                couleur={IVOIRE}
                taille={Math.round(26 * e)}
                angle={-2.5}
              />
            </div>
            <div
              style={flex({
                marginTop: Math.round(18 * e),
                width: texte.l,
                fontWeight: 700,
                fontSize: Math.round(25 * e),
                lineHeight: 1.25,
                color: BLANC,
              })}
            >
              {PHRASE}
            </div>
          </div>
        }
        visuel={
          <div
            style={flex({
              position: "relative",
              width: l,
              height: h,
              background: `linear-gradient(135deg, ${BRAISE} 0%, ${ORANGE_DEGRADE} 55%, ${SAFRAN} 100%)`,
            })}
          >
            <div
              style={abs(
                Math.round(l * 0.1),
                Math.round(h * 0.05),
                Math.round(l * 0.7),
                Math.round(l * 0.7),
                {
                  borderRadius: l,
                  background: `radial-gradient(circle, ${IVOIRE} 0%, ${JAUNE_CLAIR} 72%)`,
                },
              )}
            />
            <div
              style={abs(
                Math.round(l * 0.82),
                Math.round(h * 0.5),
                Math.round(l * 0.18),
                Math.round(h * 0.5),
                { background: ENCRE, borderRadius: `${l * 0.09}px ${l * 0.09}px 0 0` },
              )}
            />
            <div
              style={abs(
                Math.round(l * 0.04),
                Math.round(h * 0.72),
                Math.round(l * 0.16),
                Math.round(h * 0.28),
                { background: FRAMBOISE, borderRadius: `${l * 0.08}px ${l * 0.08}px 0 0` },
              )}
            />
            <div
              style={abs(
                Math.round(l * 0.7),
                Math.round(h * 0.76),
                Math.round(l * 0.14),
                Math.round(h * 0.24),
                { background: LIME, borderRadius: `${l * 0.07}px ${l * 0.07}px 0 0` },
              )}
            />
            <div
              style={abs(xArche, h - arche.h, arche.l, arche.h, {
                borderRadius: `${arche.l / 2}px ${arche.l / 2}px 0 0`,
                border: `8px solid ${ENCRE}`,
                overflow: "hidden",
              })}
            >
              <Photo
                src={ctx.photos[portrait.src] ?? ""}
                alt={portrait.alt}
                l={arche.l - 16}
                h={arche.h - 8}
                position="50% 12%"
              />
            </div>
            <div
              style={abs(
                Math.round(l * 0.66),
                Math.round(h * 0.05),
                Math.round(l * 0.29),
                Math.round(l * 0.29),
                {},
              )}
            >
              <Cachet
                diametre={Math.round(l * 0.29)}
                fond={ENCRE}
                couleur={SAFRAN}
                texte={PHRASE_EQUIPE}
                taille={Math.round(19 * e)}
                angle={-8}
              />
            </div>
          </div>
        }
      />
    );
  },
  alt: (d) => portraitFondateur(d.cle).alt,
};
