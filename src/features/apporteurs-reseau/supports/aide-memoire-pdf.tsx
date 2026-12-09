// S11 : l'AIDE-MÉMOIRE de l'apporteur, en vrai PDF vectoriel. Sortie « bureau » SEULE (A4 exact, 210 × 297 mm) :
// ce document n'entre jamais dans le pack imprimeur (ni fond perdu, ni 216 × 303 mm). Pas de QR, pas de bloc
// contact : il ne contient aucune donnée de personne. Même identité que les fiches (palette d'impression,
// polices, logo en chemins) ; rien sous 8 pt, corps ≥ 10,5 pt.

import {
  Circle,
  Defs,
  Document,
  LinearGradient,
  Page,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text,
  View,
  ClipPath,
} from "@react-pdf/renderer";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";

import {
  C,
  Disque,
  F,
  FondBande,
  GRAS,
  H,
  L,
  Logo,
  MARGE,
  TAILLE_FICHE,
  mm,
} from "./fiche-prospect-pdf";
import type { AideMemoireTextes } from "./types";

const HAUTEUR_HERO = 60;
const HAUTEUR_BANDE = 24;
const HAUTEUR_PIED = 15;

function Hero({ t }: { t: AideMemoireTextes }) {
  const W = mm(L);
  const HH = mm(HAUTEUR_HERO);
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient id="heroM" x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <RadialGradient id="coinM" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.9} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <ClipPath id="clipM">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#heroM)" />
        <Circle cx={W - mm(20)} cy={mm(8)} r={mm(70)} fill="url(#coinM)" clipPath="url(#clipM)" />
      </Svg>
      <View style={{ position: "absolute", left: mm(MARGE), top: mm(9) }}>
        <Logo hauteur={11} />
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(MARGE),
          top: mm(11),
          backgroundColor: C.brique,
          borderRadius: 99,
          paddingVertical: mm(1.4),
          paddingHorizontal: mm(4),
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.papier }}>
          {txt(t.alerte)}
        </Text>
      </View>
      <View style={{ position: "absolute", left: mm(MARGE), top: mm(26), width: mm(150) }}>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 34,
            lineHeight: 1.05,
            color: C.ivoireClair,
          }}
        >
          {txt(t.titre.avant)}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              color: C.miel,
              textDecoration: "underline",
              textDecorationColor: C.braise,
            }}
          >
            {txt(t.titre.accent)}
          </Text>
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 12,
            lineHeight: 1.25,
            color: C.ivoireClair,
            marginTop: mm(2.5),
          }}
        >
          {txt(t.chapo)}
        </Text>
      </View>
    </View>
  );
}

function Bande({ t }: { t: AideMemoireTextes }) {
  const fonds = [C.encre, C.mocha, C.brique] as const;
  const textes = [C.miel, C.miel, C.papier] as const;
  return (
    <View style={{ height: mm(HAUTEUR_BANDE), width: mm(L) }}>
      <FondBande hauteur={HAUTEUR_BANDE} fp={0} />
      <View
        style={{
          flexDirection: "row",
          gap: mm(4),
          paddingHorizontal: mm(MARGE),
          paddingTop: mm(6),
        }}
      >
        {t.disques.map((d, i) => (
          <View
            key={d}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: mm(2.5),
              backgroundColor: C.papier,
              borderRadius: mm(5),
              paddingVertical: mm(2.4),
              paddingHorizontal: mm(3),
            }}
          >
            <Disque n={String(i + 1)} fond={fonds[i] ?? C.encre} texte={textes[i] ?? C.miel} />
            <Text
              style={{
                flex: 1,
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: 10.5,
                lineHeight: 1.15,
                color: C.texte,
              }}
            >
              {txt(d)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Titre({ avant, accent }: { avant: string; accent: string }) {
  return (
    <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 17, color: C.texte }}>
      {txt(avant)}
      <Text
        style={{
          fontFamily: F.serif,
          fontStyle: "italic",
          fontWeight: "normal",
          color: C.briqueFoncee,
        }}
      >
        {txt(accent)}
      </Text>
    </Text>
  );
}

function Phrase({ t }: { t: AideMemoireTextes }) {
  return (
    <View style={{ paddingHorizontal: mm(MARGE) }}>
      <Titre avant={t.phrase.titre} accent={t.phrase.accent} />
      <View
        style={{
          marginTop: mm(2.5),
          backgroundColor: C.peche,
          borderLeftWidth: mm(1.6),
          borderLeftColor: C.brique,
          borderRadius: mm(3),
          paddingVertical: mm(3.5),
          paddingHorizontal: mm(5),
        }}
      >
        <Text
          style={{
            fontFamily: F.serif,
            fontStyle: "italic",
            fontSize: 13,
            lineHeight: 1.3,
            color: C.texte,
          }}
        >
          {txt(t.phrase.texte)}
        </Text>
      </View>
    </View>
  );
}

function DeuxColonnes({ t }: { t: AideMemoireTextes }) {
  const boite = {
    flex: 1,
    borderRadius: mm(5),
    paddingVertical: mm(3.5),
    paddingHorizontal: mm(4.5),
  } as const;
  const titre = { fontFamily: F.sans, fontWeight: GRAS, fontSize: 12.5 } as const;
  const corps = { fontFamily: F.sans, fontSize: 10.5, lineHeight: 1.28 } as const;
  return (
    <View style={{ flexDirection: "row", gap: mm(4), paddingHorizontal: mm(MARGE) }}>
      <View style={{ ...boite, backgroundColor: C.papier }}>
        <Text style={{ ...titre, color: C.briqueFoncee }}>{txt(t.nePasDire.titre)}</Text>
        {t.nePasDire.liste.map((x) => (
          <Text key={x} style={{ ...corps, fontWeight: GRAS, color: C.texte, marginTop: mm(1) }}>
            {txt(`– ${x}`)}
          </Text>
        ))}
        <Text style={{ ...corps, color: C.texteDoux, marginTop: mm(2) }}>
          {txt(t.nePasDire.note)}
        </Text>
      </View>
      <View style={{ ...boite, backgroundColor: C.mocha }}>
        <Text style={{ ...titre, color: C.miel }}>{txt(t.motJuste.titre)}</Text>
        <Text style={{ ...corps, color: C.ivoireClair, marginTop: mm(1) }}>
          {txt(t.motJuste.intro)}
        </Text>
        <View
          style={{
            alignSelf: "flex-start",
            backgroundColor: C.safran,
            borderRadius: 99,
            paddingVertical: mm(1.2),
            paddingHorizontal: mm(3.5),
            marginTop: mm(2),
          }}
        >
          <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 11, color: C.encre }}>
            {txt(t.motJuste.mot)}
          </Text>
        </View>
        <Text style={{ ...corps, color: C.ivoireClair, marginTop: mm(2) }}>
          {txt(t.motJuste.note)}
        </Text>
      </View>
    </View>
  );
}

function Parcours({ t }: { t: AideMemoireTextes }) {
  return (
    <View style={{ paddingHorizontal: mm(MARGE) }}>
      <Titre avant={t.parcours.titre} accent={t.parcours.accent} />
      {t.parcours.pas.map((p, i) => (
        <View key={p.titre} style={{ flexDirection: "row", gap: mm(3.5), marginTop: mm(3) }}>
          <Disque n={String(i + 1)} fond={C.brique} texte={C.papier} />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: 11.5,
                lineHeight: 1.15,
                color: C.texte,
              }}
            >
              {txt(p.titre)}
            </Text>
            <Text
              style={{
                fontFamily: F.sans,
                fontSize: 10.5,
                lineHeight: 1.28,
                color: C.texte,
                marginTop: mm(0.8),
              }}
            >
              {txt(p.texte)}
            </Text>
          </View>
        </View>
      ))}
      <View
        style={{
          marginTop: mm(3.5),
          backgroundColor: C.miel,
          borderRadius: mm(4),
          paddingVertical: mm(2.5),
          paddingHorizontal: mm(4),
        }}
      >
        {t.parcours.astuces.map((a, i) => (
          <Text
            key={a}
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: 10.5,
              lineHeight: 1.28,
              color: C.encre,
              marginTop: i === 0 ? 0 : mm(1.2),
            }}
          >
            {txt(a)}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Pied({ t }: { t: AideMemoireTextes }) {
  const style = { fontFamily: F.sans, fontWeight: GRAS, fontSize: 9, color: C.papier } as const;
  return (
    <View
      style={{
        width: mm(L),
        height: mm(HAUTEUR_PIED),
        backgroundColor: C.encre,
        flexDirection: "row",
        justifyContent: "space-between",
        paddingHorizontal: mm(MARGE),
        paddingTop: mm(2.5),
      }}
    >
      <Text style={style}>{txt(t.pied.gauche)}</Text>
      <Text style={style}>{txt(t.pied.droite)}</Text>
    </View>
  );
}

export function DocumentAideMemoire({ textes }: { textes: AideMemoireTextes }) {
  return (
    <Document title={textes.titreDocument} author="Axion-IA.com" creator="Axion-IA.com">
      <Page size={TAILLE_FICHE} style={{ padding: 0 }} wrap={false}>
        <View style={{ width: mm(L), height: mm(H), backgroundColor: C.ivoire }}>
          <Hero t={textes} />
          <Bande t={textes} />
          <View style={{ flex: 1, justifyContent: "space-evenly" }}>
            <Phrase t={textes} />
            <DeuxColonnes t={textes} />
            <Parcours t={textes} />
          </View>
          <Pied t={textes} />
        </View>
      </Page>
    </Document>
  );
}

/** Toujours « bureau » : l'aide-mémoire n'a pas de sortie imprimeur. */
export async function rendreAideMemoirePdf(textes: AideMemoireTextes): Promise<Buffer> {
  return enBuffer(<DocumentAideMemoire textes={textes} />);
}
