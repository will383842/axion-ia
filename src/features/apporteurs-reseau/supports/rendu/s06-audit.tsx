// S06 « L'audit IA de votre entreprise » : la page dessinée d'après `S06-audit.html` (hero + cachet « 1 jour sur
// place », quatre formules en deux fois deux cartes dans la bande safran, deux encadrés, frise, bande « 45 min /
// 1 contact / Sur devis », contact avec anneau autour du QR, pied).
import { View } from "@react-pdf/renderer";

import { mm } from "../fiche-pdf-primitives";
import { DONNEES_AUDIT } from "../fiches/audit";
import {
  BandeBrique,
  BandeSafran,
  Carte,
  CaseChiffre,
  Comment,
  DeuxBoites,
  FondPage,
  HeroMaquette,
  LU,
  MG,
  PageMaquette,
  estSerre,
  Titre2,
  hauteurCarte,
  stylesCartes,
} from "./briques-s05-s06";
import { C } from "../fiche-pdf-primitives";
import type { PageSurMesure } from "./types";

const D = DONNEES_AUDIT;

/** Cotes de la maquette (mm). */
const H_HERO = 60;
const H_CARTE = hauteurCarte(2);
const H_BANDE = 4.5 + 2 * H_CARTE + 4 + 5;
const ECART_S06 = 2;
const PT = 25.4 / 72;
const H_CHIFFRES = 6 + 27 * 0.95 * PT + 2 * 10.5 * 1.4 * PT;

export const PAGE: PageSurMesure | undefined = ({ m, fp }) => {
  const st = stylesCartes(m);
  const larg = (LU - 4) / 2;
  const larg3 = (LU - 8 - 8) / 3;
  const { textes } = m;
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
          taille={35}
          lignes={D.titreLignes}
          chapo={textes.hero.chapo}
          cachet={D.cachet}
          soulign={{ ligne: 0, x: 38.52, w: 10.85, dy: 2.5 }}
          decalage={-2.3}
          pas={36}
        />
      }
      hauteurContact={[41.5, 44.5]}
      hauteurPied={16}
      tailleTitreContact={17}
      tailleNomContact={[15, 13]}
      anneauQr
      corps={
        <View
          style={{
            flex: 1,
            paddingTop: mm(1.5),
            paddingBottom: mm(2.5),
            gap: mm(estSerre(m) ? 1.2 : ECART_S06),
            justifyContent: "space-between",
          }}
        >
          <View>
            <View style={{ paddingHorizontal: mm(MG + fp), marginBottom: mm(2) }}>
              <Titre2 t={D.titreCartes} accent={m.couleurs.accent} />
            </View>
            <BandeSafran fp={fp} hauteur={H_BANDE} padHaut={4.5} padBas={5}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: mm(4), width: mm(LU) }}>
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
          <DeuxBoites donnees={D.encadres} m={m} hauteur={32} />
          <Comment donnees={D} m={m} />
          <BandeBrique hauteur={H_CHIFFRES} pad={[3, 4]}>
            {D.bande.map((b, i) => (
              <CaseChiffre
                key={i}
                grand={b.grand}
                petit={b.petit}
                libelle={b.libelle}
                taille={i === 0 ? 27 : 20}
                couleur={i === 2 ? C.ivoireClair : C.miel}
                largeur={larg3}
              />
            ))}
          </BandeBrique>
        </View>
      }
    />
  );
};
