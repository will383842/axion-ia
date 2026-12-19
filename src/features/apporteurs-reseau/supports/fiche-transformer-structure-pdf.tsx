// La FICHE A4 « Transformer votre structure avec l'IA » en vrai PDF vectoriel (UNE page), au MÊME design que
// l'affiche Journée IA : ligne de couleur de la palette, héros sombre (mocha + halos) avec logo, cartes ivoire,
// bloc « vedette » brique, bande d'appel mocha en pied. Module SERVEUR : il ne lit ni la base ni le dossier, tout
// vient du `ModeleAffiche` (celui de l'affiche : version apporteur = nom, téléphone, QR de SA page ; version client =
// `modeleFicheTransformerClient`, sans personne, QR vers le site). Les briques (fonds, QR, bande d'appel apporteur)
// sont celles de l'affiche, exportées. Deux sorties comme les autres fiches : « bureau » (A4 exact) et « imprimeur »
// (A4 + 1,5 mm de fond perdu).

import { Document, Page, View } from "@react-pdf/renderer";

import { enBuffer } from "@/features/conformite-rgpd/registre-pdf";

import type { ModeleAffiche } from "./affiche-journee-ia";
import {
  BandeAppel,
  CarteQr,
  FondSombre,
  FondVedette,
  K,
  LARGEUR,
  MARGE,
  SANS,
  SERIF,
  Texte,
  t,
  ts,
} from "./affiche-journee-ia-pdf";
import {
  APPEL_FICHE_CLIENT,
  DEPART,
  HERO,
  MENTION,
  MESURE,
  OUTILS,
  PAS,
  PHRASE_OUTIL,
  STRUCTURES,
  TITRE_DEPART,
  TITRE_DOCUMENT,
  TITRE_FICHE,
  TITRE_OUTIL,
  TITRE_PAS,
} from "./fiche-transformer-structure";
import { FP, GRAS, L, Logo, type Sortie, mm, taillePage } from "./fiche-prospect-pdf";

/** Un titre de section : le gras, puis le mot en italique (serif) de la charte. */
function TitreSection({ gras, em }: { gras: string; em: string }) {
  return (
    <Texte style={ts(16, K.texte, { fontWeight: GRAS, marginBottom: mm(2.2) })}>
      {t(gras)}
      <Texte style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, color: K.brique }}>
        {t(em)}
      </Texte>
    </Texte>
  );
}

/** La ligne de mots du haut : toutes les structures, visibles dès la première seconde. */
function LigneStructures({ couleur, fp }: { couleur: string; fp: number }) {
  return (
    <View
      style={{
        backgroundColor: couleur,
        paddingTop: mm(4 + fp),
        paddingBottom: mm(3),
        paddingHorizontal: mm(MARGE + fp),
        flexShrink: 0,
      }}
    >
      <Texte style={ts(9.4, K.encre, { fontWeight: GRAS, lineHeight: 1.2 })}>
        {STRUCTURES.map((mot, i) => (
          <Texte key={mot}>
            {i > 0 ? <Texte style={{ color: K.brique }}>{t("   ·   ")}</Texte> : null}
            {t(mot)}
          </Texte>
        ))}
      </Texte>
    </View>
  );
}

function Heros({ m, fp }: { m: ModeleAffiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const c = m.couleurs;
  const hauteur = 62;
  return (
    <View style={{ width: W, height: mm(hauteur), flexShrink: 0 }}>
      <FondSombre w={W} h={mm(hauteur)} c={c} id="hf" liseré />
      <View style={{ paddingTop: mm(1.5), paddingHorizontal: mm(MARGE + fp) }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
            minHeight: mm(13),
          }}
        >
          <Logo hauteur={12.5} />
          <Texte style={ts(9.6, K.mochaAttenue, { fontWeight: 500, marginTop: mm(1.5) })}>
            {t(HERO.cible)}
          </Texte>
        </View>
        <Texte
          style={ts(31, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 1, marginTop: mm(2.5) })}
        >
          {t(TITRE_FICHE.gras)}
        </Texte>
        <Texte
          style={{
            fontFamily: SERIF,
            fontStyle: "italic",
            fontWeight: 500,
            fontSize: 38,
            lineHeight: 1,
            color: c.corail,
          }}
        >
          {t(TITRE_FICHE.em)}
        </Texte>
        <Texte
          style={ts(12.5, "rgba(247,243,234,0.92)", {
            fontWeight: 500,
            lineHeight: 1.25,
            marginTop: mm(2.5),
          })}
        >
          {t(HERO.accroche1)}
          <Texte style={{ fontWeight: GRAS, color: "#ffffff" }}>{t(HERO.accroche2)}</Texte>
          {t(HERO.accroche3)}
        </Texte>
        <View style={{ flexDirection: "row", marginTop: mm(3.2) }}>
          {HERO.jetons.map((j) => (
            <View
              key={j}
              style={{
                borderWidth: 0.85,
                borderColor: c.clair,
                borderRadius: mm(3),
                paddingVertical: mm(1),
                paddingHorizontal: mm(3),
                marginRight: mm(2.5),
              }}
            >
              <Texte style={ts(8.6, c.clair, { fontWeight: GRAS })}>{t(j)}</Texte>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function Pas() {
  const largeur = (LARGEUR - 3 * 3) / 4;
  return (
    <View>
      <TitreSection gras={TITRE_PAS.gras} em={TITRE_PAS.em} />
      <View style={{ flexDirection: "row" }}>
        {PAS.map((p, i) => (
          <View
            key={p.n}
            style={{
              width: mm(largeur),
              height: mm(34),
              marginRight: mm(i === PAS.length - 1 ? 0 : 3),
              backgroundColor: K.papier,
              borderWidth: 0.85,
              borderColor: K.filet,
              borderRadius: mm(3),
              padding: mm(3),
            }}
          >
            <View
              style={{
                width: mm(8),
                height: mm(8),
                borderRadius: 99,
                backgroundColor: i === 2 ? K.brique : K.mocha,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Texte style={ts(11, "#ffffff", { fontWeight: GRAS })}>{p.n}</Texte>
            </View>
            <Texte
              style={ts(10.4, K.texte, { fontWeight: GRAS, marginTop: mm(2), lineHeight: 1.1 })}
            >
              {t(p.titre)}
            </Texte>
            <Texte
              style={ts(8.6, K.texteDoux, { fontWeight: 500, marginTop: mm(1), lineHeight: 1.22 })}
            >
              {t(p.texte)}
            </Texte>
          </View>
        ))}
      </View>
    </View>
  );
}

function Outils() {
  const largeur = (LARGEUR - 2 * 4) / 3;
  return (
    <View>
      <TitreSection gras={TITRE_OUTIL.gras} em={TITRE_OUTIL.em} />
      <View style={{ flexDirection: "row" }}>
        {OUTILS.map((o, i) => (
          <View
            key={o.mot}
            style={{
              width: mm(largeur),
              height: mm(25),
              marginRight: mm(i === OUTILS.length - 1 ? 0 : 4),
              backgroundColor: K.sable,
              borderRadius: mm(3),
              padding: mm(3),
            }}
          >
            <Texte
              style={ts(7.8, K.brique, {
                fontWeight: GRAS,
                letterSpacing: 0.5,
                textTransform: "uppercase",
              })}
            >
              {t(o.mot)}
            </Texte>
            <Texte
              style={ts(10.4, K.texte, { fontWeight: GRAS, marginTop: mm(1), lineHeight: 1.1 })}
            >
              {t(o.titre)}
            </Texte>
            <Texte
              style={ts(8.6, K.texteDoux, { fontWeight: 500, marginTop: mm(1), lineHeight: 1.22 })}
            >
              {t(o.texte)}
            </Texte>
          </View>
        ))}
      </View>
      <Texte
        style={{
          fontFamily: SERIF,
          fontStyle: "italic",
          fontWeight: 500,
          fontSize: 10,
          color: K.brique,
          marginTop: mm(2),
        }}
      >
        {t(PHRASE_OUTIL)}
      </Texte>
    </View>
  );
}

function Mesure() {
  const hauteur = 33;
  const chiffre = (grand: string, bas: string) => (
    <View style={{ marginLeft: mm(6), alignItems: "flex-start" }}>
      <Texte style={ts(30, "#ffffff", { fontWeight: GRAS, lineHeight: 0.95, letterSpacing: -0.4 })}>
        {t(grand)}
      </Texte>
      <Texte style={ts(9, K.ivoireChaud, { fontWeight: GRAS, marginTop: mm(1) })}>{t(bas)}</Texte>
    </View>
  );
  return (
    <View>
      <View
        style={{
          width: mm(LARGEUR),
          height: mm(hauteur),
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: mm(5),
          paddingRight: mm(6),
        }}
      >
        <FondVedette w={mm(LARGEUR)} h={mm(hauteur)} rayon={mm(3.6)} id="mes" />
        <View style={{ width: mm(86) }}>
          <Texte style={ts(17, "#ffffff", { fontWeight: GRAS, lineHeight: 1.05 })}>
            {t(MESURE.titre1)}
            <Texte style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500 }}>
              {t(MESURE.titre2)}
            </Texte>
          </Texte>
          <Texte
            style={ts(9.4, K.ivoireChaud, { fontWeight: 500, lineHeight: 1.25, marginTop: mm(2) })}
          >
            {t(MESURE.chapeau)}
          </Texte>
        </View>
        {chiffre(MESURE.heures.grand, MESURE.heures.bas)}
        {chiffre(MESURE.euros.grand, MESURE.euros.bas)}
      </View>
      <Texte style={ts(8, K.texteDoux, { fontWeight: 500, lineHeight: 1.25, marginTop: mm(1.6) })}>
        {t(MESURE.exemple)}
      </Texte>
    </View>
  );
}

function Depart() {
  const largeurs = [100, 78];
  return (
    <View>
      <TitreSection gras={TITRE_DEPART.gras} em={TITRE_DEPART.em} />
      <View style={{ flexDirection: "row", alignItems: "stretch" }}>
        {DEPART.map((d, i) => (
          <View
            key={d.n}
            style={{
              width: mm(largeurs[i] ?? 80),
              height: mm(26),
              marginRight: mm(i === DEPART.length - 1 ? 0 : 8),
              backgroundColor: i === 0 ? K.papier : K.peche,
              borderWidth: 0.85,
              borderColor: i === 0 ? K.filet : K.peche,
              borderRadius: mm(3),
              padding: mm(3),
            }}
          >
            <Texte style={ts(10.6, K.texte, { fontWeight: GRAS, lineHeight: 1.1 })}>
              <Texte style={{ color: K.brique }}>{t(`${d.n}  `)}</Texte>
              {t(d.titre)}
            </Texte>
            {d.lignes.map((l, j) => (
              <Texte
                key={l}
                style={ts(8.8, K.texteDoux, {
                  fontWeight: 500,
                  lineHeight: 1.22,
                  marginTop: mm(j === 0 ? 1.6 : 0.8),
                })}
              >
                {t(l)}
                {d.fin && j === d.lignes.length - 1 ? (
                  <Texte style={{ color: K.brique, fontWeight: GRAS }}>{t(d.fin)}</Texte>
                ) : null}
              </Texte>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

/** La bande d'appel de la VERSION CLIENT : aucune personne ; le site, et un QR vers la réservation d'un échange. */
function BandeAppelClient({ m, fp }: { m: ModeleAffiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const hauteur = 44 + fp;
  const c = m.couleurs;
  return (
    <View style={{ width: W, height: mm(hauteur), flexShrink: 0 }}>
      <FondSombre w={W} h={mm(hauteur)} c={c} id="fc" liseré={false} />
      <View
        style={{
          flexDirection: "row",
          paddingHorizontal: mm(MARGE + fp),
          paddingBottom: mm(4 + fp),
          paddingTop: mm(2.6),
          height: mm(hauteur),
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ width: mm(LARGEUR - 28 - 7) }}>
          <Texte style={ts(19, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 1.05 })}>
            {t(APPEL_FICHE_CLIENT.titre)}
            <Texte
              style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, color: c.corail }}
            >
              {t(APPEL_FICHE_CLIENT.suite)}
            </Texte>
          </Texte>
          <Texte style={ts(9.6, K.ivoireDoux, { fontWeight: 500, marginTop: mm(2.4) })}>
            {t(APPEL_FICHE_CLIENT.sans)}
          </Texte>
          <Texte style={ts(10.6, "#ffffff", { fontWeight: GRAS, marginTop: mm(1.6) })}>
            {t(APPEL_FICHE_CLIENT.adresse)}
          </Texte>
        </View>
        {m.urlQr ? (
          <View style={{ alignItems: "center", width: mm(28) }}>
            <CarteQr url={m.urlQr} />
            <Texte
              style={ts(8, K.mochaAttenue, {
                fontWeight: 500,
                textAlign: "center",
                marginTop: mm(1.2),
              })}
            >
              {t(m.legendeQr)}
            </Texte>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Face({ m, fp }: { m: ModeleAffiche; fp: number }) {
  return (
    <>
      <LigneStructures couleur={m.couleurs.clair} fp={fp} />
      <Heros m={m} fp={fp} />
      <View
        style={{
          flexGrow: 1,
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(3.4),
          paddingBottom: mm(3.4),
          justifyContent: "space-between",
        }}
      >
        <Pas />
        <Outils />
        <Mesure />
        <Depart />
        <Texte style={ts(6.4, K.texteDoux, { lineHeight: 1.25 })}>
          <Texte style={{ fontWeight: GRAS }}>{t(MENTION.etoile)}</Texte>
          {t(MENTION.corps)}
        </Texte>
      </View>
      {m.sansApporteur ? <BandeAppelClient m={m} fp={fp} /> : <BandeAppel m={m} fp={fp} id="fa" />}
    </>
  );
}

export function DocumentFicheTransformerStructure({
  modele,
  sortie = "bureau",
}: {
  modele: ModeleAffiche;
  sortie?: Sortie;
}) {
  const fp = sortie === "imprimeur" ? FP : 0;
  return (
    <Document title={TITRE_DOCUMENT} author="Axion-IA.com" creator="Axion-IA.com">
      <Page
        size={taillePage(sortie)}
        style={{ padding: 0, flexDirection: "column", backgroundColor: K.ivoire, fontFamily: SANS }}
        wrap={false}
      >
        <View
          style={{
            width: mm(L + 2 * fp),
            height: mm(297 + 2 * fp),
            flexDirection: "column",
            backgroundColor: K.ivoire,
          }}
        >
          <Face m={modele} fp={fp} />
        </View>
      </Page>
    </Document>
  );
}

export async function rendreFicheTransformerStructurePdf(
  modele: ModeleAffiche,
  sortie: Sortie = "bureau",
): Promise<Buffer> {
  return enBuffer(<DocumentFicheTransformerStructure modele={modele} sortie={sortie} />);
}
