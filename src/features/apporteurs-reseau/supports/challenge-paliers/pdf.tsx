// L'affiche et la fiche de challenge À PLUSIEURS NIVEAUX, en PDF (une page A4 chacune). Module
// SERVEUR. Sorties « bureau » (A4) et « imprimeur » (A4 + fond perdu de 3 mm). Les textes viennent
// du modèle ; couleurs, tailles et marches de `mise-en-forme.ts`.

import { poserBoitesImpression } from "../boites-impression";
import path from "node:path";

import {
  type DocumentProps,
  Document,
  Font,
  Page,
  Path,
  StyleSheet,
  Svg,
  Text as TextePdf,
  View,
} from "@react-pdf/renderer";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";

import type { ModeleAffiche } from "../../challenge-affiche";
import { LIBELLES_AFFICHE as L } from "../../challenge-affiche-libelles";
import type { PaliersAffiche, Segment } from "../../challenge-affiche-paliers";
import { lireLogo } from "../../carte-visite-logo";
import type { Sortie } from "../fiche-pdf-primitives";
import {
  COULEURS as C,
  couperMontant,
  couperTitre,
  lier,
  ligneNiveau,
  marche,
  teinteNiveau,
} from "./mise-en-forme";

// Rien n'est importé de `fiche-pdf-primitives` à l'exécution : ce module change la césure de TOUS les
// PDF du processus, donc l'affiche à un seul seuil. Ici, la règle « jamais de césure » reste locale.
const mm = (v: number): number => (v * 72) / 25.4;
const sansCesure = (mot: string): string[] => [mot];
const Text = (p: React.ComponentProps<typeof TextePdf>) => (
  <TextePdf hyphenationCallback={sansCesure} {...p} />
);

function Logo({ hauteur }: { hauteur: number }) {
  const logo = lireLogo("couleur");
  if (!logo) return null;
  const [x, y, w, h] = logo.viewBox;
  return (
    <Svg
      viewBox={`${x} ${y} ${w} ${h}`}
      style={{ width: mm(hauteur) * (w / h), height: mm(hauteur) }}
    >
      {logo.chemins.map((c, i) => (
        <Path key={i} d={c.d} fill={c.fill} fillRule="evenodd" />
      ))}
    </Svg>
  );
}

export type Gabarit = "affiche" | "fiche";

/** Titres en Manrope 800 ; le reste des polices est enregistré à l'import de `registre-pdf`. */
const TITRE = "ManropeTitre";
Font.register({
  family: TITRE,
  src: path.join(process.cwd(), "public", "fonts", "Manrope-ExtraBold.ttf"),
});

export const FOND_PERDU_MM = 3;
export const taillePage = (sortie: Sortie): [number, number] => {
  const fp = sortie === "imprimeur" ? FOND_PERDU_MM : 0;
  return [mm(210 + 2 * fp), mm(297 + 2 * fp)];
};

const M = 37; // marge latérale (13 mm)
const t = (v: string) => lier(txt(v));
const G = "bold" as const;

const s = StyleSheet.create({
  page: { backgroundColor: C.ivoire, fontFamily: "Manrope", color: C.texte, fontSize: 10.5 },
  bande: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  h1: { fontFamily: TITRE, lineHeight: 1.08, letterSpacing: -0.8 },
  accent: { fontFamily: "Fraunces", fontStyle: "italic", color: C.jaune },
  h2: { fontFamily: TITRE, fontSize: 14, marginBottom: 6, letterSpacing: -0.3 },
  petit: { fontSize: 8.5, lineHeight: 1.4, color: C.second },
});

function Titre({ titre, taille }: { titre: string; taille: number }) {
  const [a, mot, b] = couperTitre(t(titre));
  return (
    <Text style={[s.h1, { fontSize: titre.length > 75 ? taille - 5 : taille }]}>
      {a}
      {mot ? <Text style={s.accent}>{mot}</Text> : null}
      {b}
    </Text>
  );
}

function Phrase({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((x, i) => (
        <Text key={i} style={x.gras ? { fontWeight: G } : {}}>
          {t(x.texte)}
        </Text>
      ))}
    </>
  );
}

function Montant({
  montant,
  taille,
  couleur,
}: {
  montant: string;
  taille: number;
  couleur: string;
}) {
  const [chiffre, signe] = couperMontant(montant);
  return (
    <Text style={{ fontFamily: TITRE, fontSize: taille, color: couleur, lineHeight: 1.1 }}>
      {chiffre.replace(/ /g, "\u00a0")}
      {signe ? <Text style={{ fontSize: taille * 0.65 }}>{` ${signe}`}</Text> : null}
    </Text>
  );
}

function Conditions({ p, colonnes }: { p: PaliersAffiche; colonnes: boolean }) {
  return (
    <View>
      <Text style={s.h2}>{t(p.titreConditions)}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
        {p.conditions.map((c, i) => (
          <View
            key={i}
            style={{ flexDirection: "row", width: colonnes ? "48%" : "100%", marginBottom: 4 }}
          >
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: C.brique,
                marginTop: 4.5,
                marginRight: 7,
              }}
            />
            <Text style={{ flex: 1, fontSize: 10.5, lineHeight: 1.35 }}>
              <Phrase segments={c} />
              {i === p.conditions.length - 1 ? "." : " ;"}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Calendrier({ p }: { p: PaliersAffiche }) {
  return (
    <View style={{ flexDirection: "row" }}>
      {p.calendrier.map((e, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            marginLeft: i ? 8 : 0,
            backgroundColor: C.blanc,
            borderWidth: 1,
            borderColor: C.sableProfond,
            borderRadius: 7,
            padding: 8,
          }}
        >
          <Text style={{ fontFamily: TITRE, fontSize: 10.5, color: C.brique, lineHeight: 1.25 }}>
            {t(e.quand)}
          </Text>
          <Text style={{ fontSize: 9.5, lineHeight: 1.35, marginTop: 3 }}>{t(e.texte)}</Text>
        </View>
      ))}
    </View>
  );
}

function Tete({ fp, droite }: { fp: number; droite: string }) {
  return (
    <View style={[s.bande, { paddingHorizontal: M + fp, paddingTop: 11 + fp, paddingBottom: 11 }]}>
      <Logo hauteur={11} />
      <Text style={{ color: C.ivoireChaud, fontWeight: G, fontSize: 10.5 }}>{t(droite)}</Text>
    </View>
  );
}

function Pied({ m, fp }: { m: ModeleAffiche; fp: number }) {
  return (
    <View
      style={[
        s.bande,
        {
          marginTop: "auto",
          backgroundColor: C.mocha,
          color: C.ivoireChaud,
          paddingHorizontal: M + fp,
          paddingTop: 10,
          paddingBottom: 10 + fp,
          fontSize: 9,
          lineHeight: 1.45,
        },
      ]}
    >
      <View>
        <Text style={{ fontWeight: G, fontSize: 10.5 }}>{t(m.pied.titre)}</Text>
        <Text>{t(m.pied.texte)}</Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ fontWeight: G, fontSize: 10.5 }}>{L.question}</Text>
        <Text>{L.contact}</Text>
      </View>
    </View>
  );
}

function Affiche({ m, p, fp }: { m: ModeleAffiche; p: PaliersAffiche; fp: number }) {
  return (
    <>
      <View style={{ backgroundColor: C.mocha }}>
        <Tete fp={fp} droite={m.entete.surtitre} />
      </View>
      <View
        style={{
          backgroundColor: C.brique,
          color: C.blanc,
          paddingHorizontal: M + fp,
          paddingTop: 16,
          paddingBottom: 15,
        }}
      >
        <Text style={{ fontWeight: G, fontSize: 13, marginBottom: 4 }}>{t(p.periode)}</Text>
        <View style={{ paddingRight: 60 }}>
          <Titre titre={p.titre} taille={28} />
        </View>
        <View style={{ marginTop: 9 }}>
          {p.niveaux.map((n, i) => {
            const teinte = teinteNiveau(i, p.niveaux.length);
            const taille = ligneNiveau(i, p.niveaux.length);
            const dernier = i === p.niveaux.length - 1;
            return (
              <View
                key={i}
                style={[
                  s.bande,
                  {
                    height: taille.hauteur,
                    marginTop: 6,
                    paddingHorizontal: 16,
                    borderRadius: 11,
                    backgroundColor: dernier ? teinte.fond : C.blanc,
                    color: dernier ? teinte.texte : C.texte,
                  },
                ]}
              >
                <Text style={{ fontWeight: G, fontSize: 14 }}>{t(n.depuis)}</Text>
                <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
                  <Montant
                    montant={n.montant}
                    taille={taille.montant}
                    couleur={dernier ? teinte.montant : C.brique}
                  />
                  <Text style={{ fontWeight: G, fontSize: 11, marginLeft: 4, marginBottom: 3 }}>
                    {t(n.mention)}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
        <Text style={{ fontWeight: G, fontSize: 11, lineHeight: 1.4, marginTop: 10 }}>
          {t(p.total)}
          {p.exemple ? ` ${t(p.exemple)}` : ""}
        </Text>
      </View>
      <View style={{ paddingHorizontal: M + fp, paddingTop: 20 }}>
        <Conditions p={p} colonnes />
        <View style={{ marginTop: 18 }}>
          <Text style={s.h2}>{L.calendrier}</Text>
          <Calendrier p={p} />
          {p.note ? <Text style={[s.petit, { marginTop: 4 }]}>{t(p.note)}</Text> : null}
        </View>
        <View
          style={{
            marginTop: 20,
            backgroundColor: C.peche,
            borderLeftWidth: 3,
            borderLeftColor: C.brique,
            paddingVertical: 8,
            paddingHorizontal: 13,
          }}
        >
          <Text style={{ fontFamily: TITRE, fontSize: 11.5 }}>{t(p.libre.titre)}</Text>
          <Text style={{ fontSize: 10.5, lineHeight: 1.35, marginTop: 2 }}>{t(p.libre.texte)}</Text>
        </View>
      </View>
    </>
  );
}

function Fiche({ p, fp }: { m: ModeleAffiche; p: PaliersAffiche; fp: number }) {
  const total = p.niveaux.length;
  return (
    <>
      <View style={{ backgroundColor: C.mocha, color: C.ivoireChaud, paddingBottom: 20 }}>
        <Tete fp={fp} droite={p.periode} />
        <View style={[s.bande, { paddingHorizontal: M + fp, marginTop: 10 }]}>
          <View style={{ flex: 1, paddingRight: 14 }}>
            <Titre titre={p.titre} taille={30} />
          </View>
          <View
            style={{
              width: 100,
              height: 100,
              borderRadius: 50,
              backgroundColor: C.safran,
              justifyContent: "center",
              padding: 9,
            }}
          >
            <Text
              style={{
                fontFamily: TITRE,
                fontSize: 11.5,
                color: C.texte,
                textAlign: "center",
                lineHeight: 1.2,
              }}
            >
              {t(p.cachet)}
            </Text>
          </View>
        </View>
      </View>
      <View style={{ paddingHorizontal: M + fp, paddingTop: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
          {p.niveaux.map((n, i) => {
            const teinte = teinteNiveau(i, total);
            const taille = marche(i, total);
            return (
              <View
                key={i}
                style={{
                  flex: i === total - 1 ? 1.2 : 1,
                  marginLeft: i ? 7 : 0,
                  height: taille.hauteur,
                  backgroundColor: teinte.fond,
                  color: teinte.texte,
                  borderTopLeftRadius: 13,
                  borderTopRightRadius: 13,
                  padding: total > 3 ? 8 : 12,
                }}
              >
                <Montant montant={n.montant} taille={taille.montant} couleur={teinte.montant} />
                <Text style={{ fontWeight: G, fontSize: 11, marginTop: 4 }}>{t(n.mention)}</Text>
                <Text
                  style={{ fontWeight: G, fontSize: 10.5, marginTop: "auto", lineHeight: 1.25 }}
                >
                  {t(n.depuis)}
                </Text>
              </View>
            );
          })}
        </View>
        <View
          style={{
            backgroundColor: C.sable,
            borderBottomLeftRadius: 13,
            borderBottomRightRadius: 13,
            paddingVertical: 9,
            paddingHorizontal: 13,
          }}
        >
          <Text style={{ fontWeight: G, fontSize: 10.5, lineHeight: 1.4 }}>
            {t(p.total)}
            {p.exemple ? ` ${t(p.exemple)}` : ""}
          </Text>
        </View>
        <View style={{ marginTop: 18 }}>
          <Calendrier p={p} />
        </View>
        <View style={{ marginTop: 16 }}>
          <Conditions p={p} colonnes={false} />
          <Text style={{ fontSize: 10.5, lineHeight: 1.4, marginTop: 4 }}>
            {t(p.libre.titre)} {t(p.libre.texte)}
          </Text>
          {p.note ? <Text style={[s.petit, { marginTop: 5 }]}>{t(p.note)}</Text> : null}
        </View>
      </View>
    </>
  );
}

export function PaliersPdf({
  modele,
  gabarit = "affiche",
  sortie = "bureau",
}: {
  modele: ModeleAffiche & { paliers: PaliersAffiche };
  gabarit?: Gabarit;
  sortie?: Sortie;
}): React.ReactElement<DocumentProps> {
  const fp = sortie === "imprimeur" ? mm(FOND_PERDU_MM) : 0;
  const Corps = gabarit === "fiche" ? Fiche : Affiche;
  return (
    <Document
      title={t(`${modele.hero.titre} — ${modele.entete.maison}`)}
      author={t(modele.entete.maison)}
    >
      <Page size={taillePage(sortie)} style={s.page}>
        <Corps m={modele} p={modele.paliers} fp={fp} />
        <Pied m={modele} fp={fp} />
      </Page>
    </Document>
  );
}

/** La fiche de challenge. `null` à un seul niveau : ce document n'existe pas pour lui. */
export function rendreFicheChallengePdf(
  modele: ModeleAffiche,
  sortie: Sortie = "bureau",
): Promise<Buffer> | null {
  const { paliers } = modele;
  if (!paliers) return null;
  const rendu = enBuffer(PaliersPdf({ modele: { ...modele, paliers }, gabarit: "fiche", sortie }));
  return sortie === "imprimeur"
    ? rendu.then((pdf) => poserBoitesImpression(pdf, FOND_PERDU_MM))
    : rendu;
}
