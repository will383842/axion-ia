// S08 « Votre cap IA, en tête-à-tête » (clé `dirigeants`, A4) : la page est dessinée d'après la maquette validée par
// Will (`S08-dirigeants`) : hero sombre avec son anneau safran, bande safran en biais et ses quatre tuiles, frise
// brique inclinée, pastilles, contact QR à gauche (mocha, disque brique, anneau miel), pied brique.

import { Circle, ClipPath, Defs, Path, Rect, Svg, View } from "@react-pdf/renderer";

import { C, H, L, Pied, themeMaquette, mm } from "../fiche-pdf-primitives";
import { MAQUETTE_DIRIGEANTS as D } from "../fiches/dirigeants";
import {
  BandeSafran,
  Chapo,
  Etape,
  FondHero,
  LigneTitre,
  LogoHero,
  PastilleSur,
  Pose,
  Relief,
  RangPastilles,
  TitreH2,
  Tuile,
  cheminArrondi,
  type StyleTuile,
} from "./gabarit-flyer";
import { ContactQrGauche, hauteurContactQrGauche } from "./contact-qr-gauche";
import type { PageSurMesure } from "./types";

const P = 13; // marge latérale (mm)
const HAUTEUR_HERO = 64.1;
const HAUTEUR_PIED = 16;

export const PAGE: PageSurMesure = ({ m, fp }) => {
  const t = themeMaquette(m);
  const { hero, cartes } = m.textes;
  const hc = hauteurContactQrGauche(m, { tailleBase: 18 });
  const accentSafran = m.cle === "neutre" ? C.briqueFoncee : m.couleurs.accent;
  const styles: StyleTuile[] = [
    { fond: m.couleurs.carteDouce, texte: C.texte, disque: C.mocha, numero: C.miel },
    { fond: C.papier, texte: C.texte, disque: C.brique, numero: C.papier },
    { fond: C.miel, texte: C.texte, disque: C.mocha, numero: C.miel },
    { fond: C.mocha, texte: C.ivoireClair, disque: C.safran, numero: C.encre },
  ];
  const lw = (L - 2 * P - 3.5) / 2;
  const frise = { y: 176.3, h: 31.8 };
  const etapeW = (L - 2 * P - 10 - 9) / 4;
  const fondsEtapes = [C.papier, C.papier, C.miel, C.papier];
  return (
    <View style={{ width: mm(L + 2 * fp), height: mm(H + 2 * fp), backgroundColor: C.ivoire }}>
      <FondHero
        l={L}
        h={HAUTEUR_HERO}
        fp={fp}
        m={m}
        anneau={{ cx: 192, cy: 14, r: 37.5, w: 5, opacite: 0.38, couleur: C.safran }}
      />
      <LogoHero fp={fp} x={P} y={5} h={12} />
      {hero.surtitre ? <PastilleSur fp={fp} x={P} y={19} texte={hero.surtitre} /> : null}
      <LigneTitre
        fp={fp}
        x={P}
        y={27.5}
        taille={40}
        segments={[{ texte: hero.avant }, { texte: hero.accent, accent: true }]}
      />
      <Chapo fp={fp} x={P} y={45.8} w={126} texte={hero.chapo} />

      <BandeSafran l={L} y={HAUTEUR_HERO} h={99.7} fp={fp} disque={22} />
      <TitreH2
        fp={fp}
        x={P}
        y={67.9}
        avant={D.titreTuiles.avant}
        accent={D.titreTuiles.accent}
        couleur={accentSafran}
      />
      {cartes.map((c, i) => (
        <Tuile
          key={c.numero}
          fp={fp}
          x={P + (i % 2) * (lw + 3.5)}
          y={i < 2 ? 77.9 : 119.3}
          w={lw}
          h={38}
          style={styles[i] as StyleTuile}
          n={c.numero}
          titre={c.titre}
          texte={c.texte}
        />
      ))}

      <TitreH2
        fp={fp}
        x={P}
        y={165.8}
        avant={D.titreDeroule.avant}
        accent={D.titreDeroule.accent}
        couleur={m.couleurs.accent}
      />
      <Pose fp={fp} x={P} y={frise.y} w={L - 2 * P} h={frise.h}>
        <View style={{ width: mm(L - 2 * P), height: mm(frise.h), transform: "rotate(0.6deg)" }}>
          <Relief w={L - 2 * P} h={frise.h} r={6} decalage={3} alpha={0.4} couleur={C.brique} />
          <Svg
            viewBox={`0 0 ${mm(L - 2 * P)} ${mm(frise.h)}`}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: mm(L - 2 * P),
              height: mm(frise.h),
            }}
          >
            <Defs>
              <ClipPath id="clipFrise">
                <Path d={cheminArrondi(0, 0, mm(L - 2 * P), mm(frise.h), mm(6))} />
              </ClipPath>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={mm(L - 2 * P)}
              height={mm(frise.h)}
              rx={mm(6)}
              fill={C.brique}
            />
            <Circle
              cx={mm(L - 2 * P - 2)}
              cy={mm(frise.h)}
              r={mm(10)}
              fill={C.safran}
              clipPath="url(#clipFrise)"
            />
          </Svg>
          <View
            style={{
              position: "absolute",
              left: mm(5),
              top: mm(3.5),
              flexDirection: "row",
              gap: mm(3),
            }}
          >
            {D.etapes.map((e, i) => (
              <Etape
                key={i}
                w={etapeW}
                h={frise.h - 7}
                fond={fondsEtapes[i] ?? C.papier}
                texte={C.texte}
                n={String(i + 1)}
                libelle={e}
              />
            ))}
          </View>
        </View>
      </Pose>
      <RangPastilles
        fp={fp}
        x={P}
        y={212.4}
        w={L - 2 * P}
        libelles={[...D.pastilles]}
        paddingV={1.5}
        styles={[
          { fond: C.safran, texte: C.encre, angle: -1.5 },
          { fond: C.miel, texte: C.encre, angle: 1 },
          { fond: C.corail, texte: C.encre, angle: -0.5 },
        ]}
      />

      <View style={{ position: "absolute", left: 0, top: mm(fp + H - HAUTEUR_PIED - hc) }}>
        <ContactQrGauche
          m={m}
          t={t}
          fp={fp}
          variante="s08"
          hauteur={hc}
          tailleNom={18}
          tailleMention={10.5}
        />
      </View>
      <View style={{ position: "absolute", left: 0, top: mm(fp + H - HAUTEUR_PIED) }}>
        <Pied t={t} fp={fp} sansApporteur={m.sansApporteur} />
      </View>
    </View>
  );
};
