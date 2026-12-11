// S09 « Votre site répond à vos clients, jour et nuit » (clé `sites-web`, A4) : la page est dessinée d'après la
// maquette validée par Will (`S09-sites-web`) : hero sombre avec son arche, bande safran en biais et ses quatre
// tuiles, pastilles inclinées des plateformes, trois étapes, contact QR à gauche (mocha, pastille safran, arche
// braise), pied brique.

import { View } from "@react-pdf/renderer";

import { C, H, L, Pied, themeMaquette, mm } from "../fiche-pdf-primitives";
import { MAQUETTE_SITES_WEB as D } from "../fiches/sites-web";
import { ContactQrGauche, hauteurContactQrGauche } from "./contact-qr-gauche";
import {
  BandeSafran,
  Chapo,
  Etape,
  FondHero,
  LigneTitre,
  LogoHero,
  PastilleSur,
  Pose,
  RangPastilles,
  TitreH2,
  Tuile,
  type StylePastille,
  type StyleTuile,
} from "./gabarit-flyer";
import type { PageSurMesure } from "./types";

const P = 13;
const HAUTEUR_HERO = 75.9;
const HAUTEUR_PIED = 16;

export const PAGE: PageSurMesure = ({ m, fp }) => {
  const t = themeMaquette(m);
  const { hero, cartes } = m.textes;
  const hc = hauteurContactQrGauche(m, { tailleBase: 15 });
  const accent = m.cle === "neutre" ? C.briqueFoncee : m.couleurs.accent;
  const styles: StyleTuile[] = [
    { fond: m.couleurs.carteDouce, texte: C.texte, disque: C.brique, numero: C.papier },
    { fond: C.papier, texte: C.texte, disque: C.encre, numero: C.papier },
    { fond: C.miel, texte: C.texte, disque: C.brique, numero: C.papier },
    { fond: C.mocha, texte: C.ivoireClair, disque: C.safran, numero: C.encre },
  ];
  const pastilles: StylePastille[] = [
    { fond: C.peche, texte: C.briqueFoncee, angle: -1.2 },
    { fond: C.safran, texte: C.encre, angle: 1 },
    { fond: C.mocha, texte: C.ivoireClair, angle: -1.2 },
  ];
  const lw = (L - 2 * P - 3.5) / 2;
  const ew = (L - 2 * P - 6) / 3;
  const fondsEtapes = [C.sable, C.miel, C.mocha];
  const textesEtapes = [C.texte, C.texte, C.ivoireClair];
  // « Votre site répond à vos / clients, jour et nuit » : la coupure de la maquette, avant « clients ».
  const coupe = hero.avant.indexOf("clients");
  const ligne1 = coupe > 0 ? hero.avant.slice(0, coupe).trimEnd() : hero.avant;
  const ligne2 = coupe > 0 ? hero.avant.slice(coupe) : "";
  return (
    <View style={{ width: mm(L + 2 * fp), height: mm(H + 2 * fp), backgroundColor: C.ivoire }}>
      <FondHero
        l={L}
        h={HAUTEUR_HERO}
        fp={fp}
        m={m}
        arche
        anneau={{ cx: 193, cy: 13, r: 37.25, w: 3.5, opacite: 0.28, couleur: C.miel }}
      />
      <LogoHero fp={fp} x={P} y={7} h={9} />
      {hero.surtitre ? <PastilleSur fp={fp} x={P} y={18.4} texte={hero.surtitre} /> : null}
      <LigneTitre fp={fp} x={P} y={27} taille={38} segments={[{ texte: ligne1 }]} />
      <LigneTitre
        fp={fp}
        x={P}
        y={40.7}
        taille={38}
        segments={[{ texte: ligne2 }, { texte: hero.accent, accent: true }]}
      />
      <Chapo fp={fp} x={P} y={57.9} w={119} texte={hero.chapo} />

      <TitreH2
        fp={fp}
        x={P}
        y={80.7}
        avant={D.titreTuiles.avant}
        accent={D.titreTuiles.accent}
        couleur={accent}
      />
      <BandeSafran l={L} y={89.7} h={86} fp={fp} disque={23} />
      {cartes.map((c, i) => (
        <Tuile
          key={c.numero}
          fp={fp}
          x={P + (i % 2) * (lw + 3.5)}
          y={i < 2 ? 94.4 : 136.1}
          w={lw}
          h={i < 2 ? 38.2 : 33.3}
          style={styles[i] as StyleTuile}
          n={c.numero}
          titre={c.titre}
          texte={c.texte}
          retrait={1.8}
        />
      ))}

      <TitreH2
        fp={fp}
        x={P}
        y={177.9}
        avant={D.titrePlateformes.avant}
        accent={D.titrePlateformes.accent}
        couleur={accent}
      />
      <RangPastilles
        fp={fp}
        x={P}
        y={186.4}
        w={L - 2 * P}
        libelles={[...D.plateformes]}
        paddingV={1}
        paddingH={3.5}
        styles={pastilles}
      />
      <Pose fp={fp} x={P} y={196.1} w={L - 2 * P}>
        <View style={{ flexDirection: "row", gap: mm(3) }}>
          {D.etapes.map((e, i) => (
            <Etape
              key={i}
              w={ew}
              h={20.1}
              fond={fondsEtapes[i] ?? C.sable}
              texte={textesEtapes[i] ?? C.texte}
              n={String(i + 1)}
              libelle={e}
            />
          ))}
        </View>
      </Pose>
      <RangPastilles
        fp={fp}
        x={P}
        y={218.9}
        w={L - 2 * P}
        libelles={[...D.preuves]}
        paddingV={1}
        paddingH={3.5}
        styles={pastilles}
      />

      <View style={{ position: "absolute", left: 0, top: mm(fp + H - HAUTEUR_PIED - hc) }}>
        <ContactQrGauche m={m} t={t} fp={fp} variante="s09" hauteur={hc} tailleNom={15} />
      </View>
      <View style={{ position: "absolute", left: 0, top: mm(fp + H - HAUTEUR_PIED) }}>
        <Pied t={t} fp={fp} />
      </View>
    </View>
  );
};
