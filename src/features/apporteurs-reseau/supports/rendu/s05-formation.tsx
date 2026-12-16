// S05 « Former vos équipes à l'IA » : la page dessinée d'après `S05-formation.html` (hero + cachet « 4 h à 2 jours »,
// trois niveaux dans la bande safran, bande des durées, métiers et secteurs, frise, « Sur devis », contact, pied).
import { View } from "@react-pdf/renderer";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import { C, F, mm } from "../fiche-pdf-primitives";
import { DONNEES_FORMATION } from "../fiches/formation";
import {
  BandeBrique,
  BandeSafran,
  Carte,
  CaseChiffre,
  Comment,
  DeuxBoites,
  ECART,
  FondPage,
  HeroMaquette,
  LU,
  MG,
  PageMaquette,
  estSerre,
  Text,
  Titre2,
  XG,
  hauteurCarte,
  stylesCartes,
} from "./briques-s05-s06";
import type { PageSurMesure } from "./types";

const D = DONNEES_FORMATION;

/** Cotes de la maquette (mm). */
const H_HERO = 62;
const H_CARTE = hauteurCarte(3);
const H_BANDE = 5 + H_CARTE + 6;
const H_CHIFFRES = 8 + 27 * 0.95 * (25.4 / 72) + 10.5 * 1.4 * (25.4 / 72);

export const PAGE: PageSurMesure | undefined = ({ m, fp }) => {
  const st = stylesCartes(m);
  const larg = (LU - 8) / 3;
  const textes = m.textes;
  const larg3 = (LU - 12 - 8) / 3;
  return (
    <PageMaquette
      m={m}
      fp={fp}
      fond={<FondPage fp={fp} />}
      hero={
        <HeroMaquette
          m={m}
          fp={fp}
          hauteur={H_HERO}
          taille={36}
          lignes={D.titreLignes}
          chapo={textes.hero.chapo}
          cachet={D.cachet}
          soulign={{ ligne: 1, x: 0, w: 16.5, dy: 2.8 }}
          decalage={-2.3}
          pas={37.6}
        />
      }
      hauteurContact={[41.5, 44.5]}
      hauteurPied={16}
      tailleTitreContact={15}
      tailleNomContact={[17, 14]}
      corps={
        <View style={{ paddingTop: mm(estSerre(m) ? 2.5 : 3), gap: mm(estSerre(m) ? 2.4 : ECART) }}>
          <View>
            <View style={{ paddingHorizontal: mm(MG + fp - 0), marginBottom: mm(2) }}>
              <Titre2 t={D.titreCartes} accent={m.couleurs.accent} />
            </View>
            <BandeSafran fp={fp} hauteur={H_BANDE} padHaut={5} padBas={6}>
              <View style={{ flexDirection: "row", gap: mm(4) }}>
                {textes.cartes.map((c, i) => (
                  <Carte
                    key={i}
                    n={c.numero}
                    titre={c.titre}
                    texte={c.texte}
                    st={st[i] ?? st[0]!}
                    largeur={larg}
                    hauteur={H_CARTE}
                  />
                ))}
              </View>
            </BandeSafran>
          </View>
          <BandeBrique hauteur={H_CHIFFRES} pad={[4, 6]}>
            {D.durees.map((d, i) => (
              <CaseChiffre
                key={i}
                grand={`${d.nombre} `}
                petit={d.unite}
                libelle={d.libelle}
                largeur={larg3}
              />
            ))}
          </BandeBrique>
          <DeuxBoites donnees={D.encadres} m={m} hauteur={49.1} />
          <Comment donnees={D} m={m} />
          <View style={{ paddingHorizontal: mm(MG) }}>
            <View
              style={{
                alignSelf: "flex-start",
                backgroundColor: C.brique,
                borderRadius: 99,
                paddingVertical: mm(1),
                paddingHorizontal: mm(4),
                transform: "rotate(-2deg)",
              }}
            >
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: XG,
                  fontSize: 10.5,
                  lineHeight: 1.4,
                  color: C.papier,
                }}
              >
                {txt(D.devis)}
              </Text>
            </View>
          </View>
        </View>
      }
    />
  );
};
