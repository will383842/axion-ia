// S10 « Merci pour notre échange » (clé `prochaine-etape`, A5 148 × 210 mm, « pack de départ » imprimé ×50) : la
// page est dessinée d'après la maquette validée par Will (`S10-prochaine-etape`) : hero sombre avec son anneau,
// bande safran portant le premier échange gratuit, trois lignes à remplir à la main, contact QR à gauche (mocha,
// pastille safran, arche braise), pied brique.

import { Text, View } from "@react-pdf/renderer";
import { txt } from "@/features/conformite-rgpd/registre-pdf";

import { C, F, GRAS, H5, L5, Pied, themeMaquette, mm } from "../fiche-pdf-primitives";
import { ContactQrGauche, hauteurContactQrGauche } from "./contact-qr-gauche";
import {
  BandeSafran,
  Chapo,
  FondHero,
  LigneTitre,
  LogoHero,
  Pose,
  Relief,
  SANS_COUPURE,
  TitreH2,
} from "./gabarit-flyer";
import type { PageSurMesure } from "./types";

const P = 10; // marge latérale (mm)
const HAUTEUR_HERO = 47.1;
const HAUTEUR_PIED = 17;

export const PAGE: PageSurMesure = ({ m, fp }) => {
  const t = themeMaquette(m);
  const { hero, appel } = m.textes;
  const lignes = m.textes.apres.find((b) => b.type === "lignes");
  const hc = hauteurContactQrGauche(m, { l: L5, marge: P, tailleBase: 13 });
  const accent = m.cle === "neutre" ? C.briqueFoncee : m.couleurs.accent;
  const nb = lignes?.type === "lignes" ? lignes.nombre : 3;
  const carte = { y: 96.6, h: 4 + nb * 6 + (nb - 1) * 7 + 2 };
  return (
    <View style={{ width: mm(L5 + 2 * fp), height: mm(H5 + 2 * fp), backgroundColor: C.ivoire }}>
      <FondHero
        l={L5}
        h={HAUTEUR_HERO}
        fp={fp}
        m={m}
        anneau={{ cx: 131, cy: 13, r: 37.25, w: 3.5, opacite: 0.28, couleur: C.miel }}
      />
      <LogoHero fp={fp} x={P} y={6} h={8} />
      <LigneTitre
        fp={fp}
        x={P}
        y={15.1}
        taille={30}
        segments={[{ texte: hero.avant }, { texte: hero.accent, accent: true }]}
      />
      <Chapo fp={fp} x={P} y={29.6} w={110} texte={hero.chapo} />

      <BandeSafran l={L5} y={52} h={34} fp={fp} disque={23} />
      {appel ? (
        <Pose fp={fp} x={P} y={56.5} w={L5 - 2 * P} h={24}>
          <Relief w={L5 - 2 * P} h={24} r={5} alpha={0.34} />
          <View
            style={{
              width: mm(L5 - 2 * P),
              height: mm(24),
              borderRadius: mm(5),
              backgroundColor: C.papier,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: mm(5),
              gap: mm(4),
            }}
          >
            <View
              style={{
                minWidth: mm(14),
                height: mm(14),
                paddingHorizontal: mm(2.5),
                borderRadius: 99,
                backgroundColor: C.encre,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 13, color: C.papier }}>
                {txt(appel.grand)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                hyphenationCallback={SANS_COUPURE}
                style={{
                  fontFamily: F.sans,
                  fontWeight: GRAS,
                  fontSize: 15,
                  lineHeight: 1.1,
                  letterSpacing: -0.3,
                  color: C.texte,
                }}
              >
                {txt(appel.titre)}
              </Text>
              <Text
                hyphenationCallback={SANS_COUPURE}
                style={{
                  fontFamily: F.sans,
                  fontWeight: 500,
                  fontSize: 10.5,
                  lineHeight: 1.35,
                  marginTop: mm(1.5),
                  color: C.texte,
                }}
              >
                {txt(appel.texte)}
              </Text>
            </View>
          </View>
        </Pose>
      ) : null}

      {lignes?.type === "lignes" ? (
        <>
          <TitreH2
            fp={fp}
            x={P}
            y={88.6}
            avant={lignes.titre}
            accent={lignes.accent}
            couleur={accent}
            taille={13}
          />
          <Pose fp={fp} x={P} y={carte.y} w={L5 - 2 * P} h={carte.h}>
            <Relief w={L5 - 2 * P} h={carte.h} r={4} alpha={0.3} />
            <View
              style={{
                width: mm(L5 - 2 * P),
                height: mm(carte.h),
                borderRadius: mm(4),
                backgroundColor: C.papier,
                paddingTop: mm(4),
                paddingHorizontal: mm(5),
              }}
            >
              {Array.from({ length: nb }, (_, i) => (
                <View
                  key={i}
                  style={{
                    height: mm(6),
                    marginTop: mm(i === 0 ? 0 : 7),
                    borderBottomWidth: mm(0.4),
                    borderBottomColor: C.texteDoux,
                  }}
                />
              ))}
            </View>
          </Pose>
        </>
      ) : null}

      <View style={{ position: "absolute", left: 0, top: mm(fp + H5 - HAUTEUR_PIED - hc) }}>
        <ContactQrGauche
          m={m}
          t={t}
          fp={fp}
          variante="s09"
          l={L5}
          marge={P}
          hauteur={hc}
          tailleNom={13}
        />
      </View>
      <View style={{ position: "absolute", left: 0, top: mm(fp + H5 - HAUTEUR_PIED) }}>
        <Pied t={t} fp={fp} l={L5} hauteur={HAUTEUR_PIED} sansApporteur={m.sansApporteur} />
      </View>
    </View>
  );
};
