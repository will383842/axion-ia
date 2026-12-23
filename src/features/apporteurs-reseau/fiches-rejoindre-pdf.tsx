// Les fiches « Rejoindre le réseau » en vrai PDF : UN document de 3 pages A4 (pages 1-2 : « Devenir
// apporteur d'affaires Axion-IA.com » recto-verso ; page 3 : « Comment ça se passe »).
// Module SERVEUR, jamais importé par une page ni un composant client (aucun poids de plus dans le
// First Load JS). Moteur : @react-pdf/renderer, comme l'affiche du challenge dont il reprend la
// charte (`COULEURS_MARQUE`, Fraunces / Manrope enregistrées par `registre-pdf`).
//
// Le PDF est COMMUN à tous les candidats (cache R2 par empreinte) : aucune donnée de personne ni
// lien personnel n'y entre. Les textes viennent de `fiches-rejoindre-textes.ts`.

import { type DocumentProps, Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";
import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";

import {
  BOUTON_FICHE,
  FICHE_COMMENT_CA_SE_PASSE as F2,
  FICHE_DEVENIR_APPORTEUR as F1,
  PHRASE_PDF_SANS_LIEN,
  type LigneGrasse,
} from "./fiches-rejoindre-textes";

const F = { serif: "Fraunces", sans: "Manrope" } as const;
const c = {
  creme: COULEURS_MARQUE.bg,
  papier: COULEURS_MARQUE.paper,
  sable: COULEURS_MARQUE.sand,
  bord: COULEURS_MARQUE["sand-deep"],
  mocha: COULEURS_MARQUE.mocha,
  mochaTexte: COULEURS_MARQUE["mocha-fg"],
  terra: COULEURS_MARQUE.terracotta,
  terraDouce: COULEURS_MARQUE["terracotta-soft"],
  terraFonce: COULEURS_MARQUE["terracotta-deep"],
  doux: COULEURS_MARQUE["fg-muted"],
  peche: "#ffcfb0",
};

const s = StyleSheet.create({
  page: {
    backgroundColor: c.creme,
    fontFamily: F.sans,
    color: c.mocha,
    fontSize: 9.2,
    lineHeight: 1.38,
  },
  tete: {
    backgroundColor: c.mocha,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 37,
  },
  marque: { fontWeight: "bold", fontSize: 13, color: "#ffffff" },
  surtitre: {
    borderWidth: 1.2,
    borderColor: c.peche,
    color: c.peche,
    borderRadius: 12,
    paddingVertical: 3,
    paddingHorizontal: 9,
    fontSize: 8,
    fontWeight: "bold",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  corps: { paddingHorizontal: 37, paddingTop: 12 },
  h1: { fontFamily: F.serif, fontSize: 25, lineHeight: 1.1, color: c.mocha },
  h1Accent: { color: c.terra },
  reponse: { marginTop: 7, fontSize: 10.2, lineHeight: 1.42 },
  pastilles: { flexDirection: "row", flexWrap: "wrap", marginTop: 8 },
  pastille: {
    backgroundColor: c.terraDouce,
    color: c.terraFonce,
    borderRadius: 10,
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginRight: 5,
    marginBottom: 4,
    fontSize: 8.2,
    fontWeight: "bold",
  },
  h2: { fontFamily: F.serif, fontSize: 13.5, color: c.mocha, marginTop: 9, marginBottom: 4 },
  cartes: { flexDirection: "row", flexWrap: "wrap" },
  carte: {
    width: "48.7%",
    backgroundColor: c.papier,
    borderWidth: 1,
    borderColor: c.bord,
    borderRadius: 6,
    padding: 7,
    marginBottom: 5,
  },
  carteGauche: { marginRight: "2.6%" },
  gras: { fontWeight: "bold" },
  note: { color: c.doux, fontStyle: "italic", marginTop: 3, fontSize: 8.6 },
  etapes: { flexDirection: "row" },
  etape: { flexDirection: "row", width: "33.3%", paddingRight: 8 },
  disque: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: c.terra,
    color: "#ffffff",
    textAlign: "center",
    fontWeight: "bold",
    fontSize: 9.5,
    paddingTop: 3,
    marginRight: 6,
  },
  etapeTexte: { flex: 1 },
  citation: {
    marginTop: 6,
    backgroundColor: c.sable,
    borderLeftWidth: 3,
    borderLeftColor: c.terra,
    padding: 7,
  },
  vedette: {
    backgroundColor: c.mocha,
    color: c.mochaTexte,
    borderRadius: 8,
    padding: 10,
    flexDirection: "row",
  },
  vedetteChiffre: {
    fontFamily: F.serif,
    fontSize: 24,
    color: c.peche,
    width: "30%",
    paddingRight: 8,
  },
  vedetteLignes: { width: "70%", fontSize: 9 },
  liste: { marginBottom: 3 },
  geant: { fontFamily: F.serif, fontSize: 28, color: c.terra, lineHeight: 1.05 },
  puce: { flexDirection: "row", marginBottom: 3.5 },
  puceSigne: { width: 10, color: c.terra, fontWeight: "bold" },
  tuiles: { flexDirection: "row", flexWrap: "wrap" },
  tuile: {
    width: "32%",
    backgroundColor: c.papier,
    borderWidth: 1,
    borderColor: c.bord,
    borderRadius: 6,
    padding: 6,
    marginBottom: 5,
    fontSize: 8.4,
  },
  bouton: {
    backgroundColor: c.terra,
    color: "#ffffff",
    borderRadius: 7,
    paddingVertical: 8,
    paddingHorizontal: 12,
    textAlign: "center",
    fontWeight: "bold",
    fontSize: 10.5,
    marginTop: 8,
  },
  boutonNote: { textAlign: "center", color: c.doux, marginTop: 3, fontSize: 8.6 },
  pied: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.mocha,
    color: c.mochaTexte,
    paddingVertical: 8,
    paddingHorizontal: 37,
    fontSize: 7.6,
    lineHeight: 1.4,
  },
  piedGras: { color: "#ffffff", fontWeight: "bold" },
  galet: { flexDirection: "row", marginBottom: 7 },
  galetDisque: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.terra,
    color: "#ffffff",
    textAlign: "center",
    fontWeight: "bold",
    fontSize: 11,
    paddingTop: 4,
    marginRight: 9,
  },
  galetTexte: { flex: 1, fontSize: 10, lineHeight: 1.42 },
});

const t = (v: string): string => txt(v);

/** « Gras » puis son texte : « : » prend l'espace français, « , » se colle. */
function Ligne({
  x,
  style,
}: {
  x: LigneGrasse;
  style?: (typeof s)[keyof typeof s];
}): React.ReactElement {
  const texte = x.texte.trim();
  const virgule = texte.startsWith(",");
  return (
    <Text {...(style ? { style } : {})}>
      <Text style={s.gras}>{t(x.gras)}</Text>
      {virgule ? t(texte) : ` ${t(texte)}`}
    </Text>
  );
}

function Puce({ x }: { x: LigneGrasse }): React.ReactElement {
  return (
    <View style={s.puce} wrap={false}>
      <Text style={s.puceSigne}>•</Text>
      <Ligne x={x} style={{ flex: 1 }} />
    </View>
  );
}

function Tete({ surtitre }: { surtitre: string }): React.ReactElement {
  return (
    <View style={s.tete}>
      <Text style={s.marque}>Axion-IA.com</Text>
      <Text style={s.surtitre}>{t(surtitre)}</Text>
    </View>
  );
}

function Titre({ h1 }: { h1: { debut: string; accent: string } }): React.ReactElement {
  return (
    <Text style={s.h1}>
      {t(h1.debut)} <Text style={s.h1Accent}>{t(h1.accent)}</Text>
    </Text>
  );
}

function Pied({ gras, texte }: { gras: string; texte: string }): React.ReactElement {
  return (
    <View style={s.pied} fixed={false}>
      {gras ? <Text style={s.piedGras}>{t(gras)}</Text> : null}
      <Text>{t(texte)}</Text>
    </View>
  );
}

function Page1(): React.ReactElement {
  const { liberte, geste, journee } = F1.recto;
  return (
    <Page size="A4" style={s.page}>
      <Tete surtitre={F1.surtitre} />
      <View style={s.corps}>
        <Titre h1={F1.h1} />
        <Text style={s.reponse}>{t(F1.reponseCourte)}</Text>
        <View style={s.pastilles}>
          {F1.pastilles.map((p) => (
            <Text key={p} style={s.pastille}>
              {t(p)}
            </Text>
          ))}
        </View>

        <Text style={s.h2}>{t(liberte.titre)}</Text>
        <View style={s.cartes}>
          {liberte.lignes.map((x, i) => (
            <View
              key={x.gras}
              style={i % 2 === 0 ? [s.carte, s.carteGauche] : s.carte}
              wrap={false}
            >
              <Ligne x={x} />
            </View>
          ))}
        </View>
        <Text style={s.note}>{t(liberte.note)}</Text>

        <Text style={s.h2}>{t(geste.titre)}</Text>
        <View style={s.etapes}>
          {geste.lignes.map((x, i) => (
            <View key={x.gras} style={s.etape} wrap={false}>
              <Text style={s.disque}>{i + 1}</Text>
              <Ligne x={x} style={s.etapeTexte} />
            </View>
          ))}
        </View>
        <Text style={{ marginTop: 5 }}>{t(geste.precision)}</Text>
        <View style={s.citation} wrap={false}>
          <Text style={s.gras}>{t(geste.phraseTitre)}</Text>
          <Text>{t(geste.phrase)}</Text>
        </View>

        <Text style={s.h2}>{t(journee.titre)}</Text>
        <View style={s.vedette} wrap={false}>
          <Text style={s.vedetteChiffre}>{t(journee.chiffreCle)}</Text>
          <View style={s.vedetteLignes}>
            {journee.lignes.map((x) => (
              <Ligne key={x.gras} x={x} style={s.liste} />
            ))}
          </View>
        </View>
        <Text style={s.note}>{t(journee.note)}</Text>
      </View>
    </Page>
  );
}

function Page2(): React.ReactElement {
  const { touchez, espace, seul, demarrer, bas } = F1.verso;
  return (
    <Page size="A4" style={s.page}>
      <Tete surtitre={F1.surtitre} />
      <View style={s.corps}>
        <Text style={[s.h2, { marginTop: 0 }]}>{t(touchez.titre)}</Text>
        <Text style={s.geant}>{t(touchez.chiffreCle)}</Text>
        <Text style={{ marginBottom: 5 }}>{t(touchez.principal)}</Text>
        {touchez.lignes.map((x) => (
          <Puce key={x.gras} x={x} />
        ))}
        <Text style={s.note}>{t(touchez.note)}</Text>

        <Text style={s.h2}>{t(espace.titre)}</Text>
        <Text style={{ marginBottom: 4 }}>{t(espace.intro)}</Text>
        <View style={s.tuiles}>
          {espace.lignes.map((x, i) => (
            <View
              key={x.gras}
              style={i % 3 === 2 ? s.tuile : [s.tuile, { marginRight: "2%" }]}
              wrap={false}
            >
              <Ligne x={x} />
            </View>
          ))}
        </View>

        <Text style={s.h2}>{t(seul.titre)}</Text>
        {seul.lignes.map((x) => (
          <Puce key={x.gras} x={x} />
        ))}

        <Text style={s.h2}>{t(demarrer.titre)}</Text>
        <View style={s.etapes}>
          {demarrer.etapes.map((x, i) => (
            <View key={x.gras} style={s.etape} wrap={false}>
              <Text style={s.disque}>{i + 1}</Text>
              <Ligne x={x} style={s.etapeTexte} />
            </View>
          ))}
        </View>
        <Text style={s.note}>{t(demarrer.note)}</Text>
        <Text style={s.bouton}>{t(BOUTON_FICHE)}</Text>
        <Text style={s.boutonNote}>{t(PHRASE_PDF_SANS_LIEN)}</Text>
      </View>
      <Pied gras={bas.pastilles} texte={bas.mentions} />
    </Page>
  );
}

function Page3(): React.ReactElement {
  const { bonASavoir } = F2;
  return (
    <Page size="A4" style={s.page}>
      <Tete surtitre={F2.titre} />
      <View style={s.corps}>
        <Titre h1={F2.h1} />
        <Text style={s.reponse}>{t(F2.reponseCourte)}</Text>
        <View style={{ marginTop: 10 }}>
          {F2.etapes.map((x, i) => (
            <View key={x.gras} style={s.galet} wrap={false}>
              <Text style={s.galetDisque}>{i + 1}</Text>
              <Ligne x={x} style={s.galetTexte} />
            </View>
          ))}
        </View>
        <Text style={[s.gras, { marginTop: 2 }]}>{t(F2.rienDAutre)}</Text>
        <Text style={s.h2}>{t(bonASavoir.titre)}</Text>
        {bonASavoir.lignes.map((x) => (
          <Puce key={x.gras} x={x} />
        ))}
      </View>
      <Pied gras="" texte={F2.pied} />
    </Page>
  );
}

export function FichesRejoindrePdf(): React.ReactElement<DocumentProps> {
  return (
    <Document title={t(F1.titre)} author="Axion-IA.com">
      <Page1 />
      <Page2 />
      <Page3 />
    </Document>
  );
}

/** Les octets du PDF (3 pages A4). Identiques d'un appel à l'autre : le même fichier pour tous. */
export function rendreFichesRejoindrePdf(): Promise<Buffer> {
  return enBuffer(FichesRejoindrePdf());
}
