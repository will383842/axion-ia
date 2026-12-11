// S11 : l'AIDE-MÉMOIRE de l'apporteur, en vrai PDF vectoriel, dessiné comme sa maquette `S11-aide-memoire.html`.
// Sortie « bureau » SEULE (A4 exact, 210 × 297 mm) : ce document n'entre jamais dans le pack imprimeur (ni fond
// perdu, ni 216 × 303 mm). Pas de QR, pas de bloc contact : il ne contient aucune donnée de personne. Les briques
// qu'il partage avec S17 (alerte, hero, bande de trois disques, cartes, pas, pied) sont dans
// `rendu/briques-apporteur.tsx` ; rien sous 8 pt, corps ≥ 10,5 pt.

import { Document, Page, Text, View } from "@react-pdf/renderer";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";

import { C, F, TAILLE_FICHE, mm } from "./fiche-pdf-primitives";
import {
  CarteMiel,
  CartePas,
  CarteSombre,
  Espace,
  PageApporteur,
  Relief,
  Riche,
  Titre2,
  XB,
} from "./rendu/briques-apporteur";
import type { AideMemoireTextes } from "./types";

const CORPS = { fontSize: 10.5, color: C.texte } as const;

/** « La phrase qui suffit » : carte blanche, filet braise de 3 mm à gauche, phrase en Fraunces italique. */
function Phrase({ texte }: { texte: string }) {
  return (
    <View style={{ position: "relative" }}>
      <Relief rayon={[0, 4, 4, 0]} bas={1.4} force={0.12} />
      <View
        style={{
          flexDirection: "row",
          backgroundColor: C.papier,
          borderTopRightRadius: mm(4),
          borderBottomRightRadius: mm(4),
        }}
      >
        <View style={{ width: mm(3), backgroundColor: C.braise }} />
        <View style={{ flex: 1, paddingVertical: mm(4), paddingHorizontal: mm(5) }}>
          <Riche
            texte={texte}
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              fontSize: 12,
              lineHeight: 1.35,
              color: C.texte,
            }}
          />
        </View>
      </View>
    </View>
  );
}

/** « Le mot juste » : l'appellation en pastille brique, un peu penchée. */
function MotJuste({ t }: { t: AideMemoireTextes["motJuste"] }) {
  return (
    <CarteMiel titre={t.titre}>
      <View style={{ marginTop: mm(2) }}>
        <Riche texte={t.intro} style={{ ...CORPS, lineHeight: 1.35 }} />
      </View>
      <View
        style={{
          alignSelf: "flex-start",
          marginTop: mm(2),
          position: "relative",
          transform: "rotate(-1.5deg)",
        }}
      >
        <Relief rayon={99} bas={1.1} force={0.2} />
        <View
          style={{
            backgroundColor: C.brique,
            borderRadius: 99,
            paddingVertical: mm(1.2),
            paddingHorizontal: mm(4),
          }}
        >
          <Text style={{ ...XB, fontSize: 11, color: C.papier }}>{txt(t.mot)}</Text>
        </View>
      </View>
      <View style={{ marginTop: mm(2) }}>
        <Riche texte={t.note} style={{ ...CORPS, lineHeight: 1.35 }} />
      </View>
    </CarteMiel>
  );
}

export function DocumentAideMemoire({ textes }: { textes: AideMemoireTextes }) {
  const p = textes.parcours;
  return (
    <Document title={textes.titreDocument} author="Axion-IA.com" creator="Axion-IA.com">
      <Page size={TAILLE_FICHE} style={{ padding: 0 }} wrap={false}>
        <PageApporteur
          alerte={textes.alerte}
          titre={textes.titre}
          chapo={textes.chapo}
          disques={textes.disques}
          pied={textes.pied}
        >
          <Titre2 avant={textes.phrase.titre} accent={textes.phrase.accent} />
          <Espace h={2.5} />
          <Phrase texte={textes.phrase.texte} />
          <Espace h={2.5} />
          <View style={{ flexDirection: "row", gap: mm(3) }}>
            <CarteSombre
              titre={textes.nePasDire.titre}
              liste={textes.nePasDire.liste}
              note={textes.nePasDire.note}
            />
            <MotJuste t={textes.motJuste} />
          </View>
          <Espace h={5.5} />
          <Titre2 avant={p.titre} accent={p.accent} />
          <View style={{ gap: mm(2), marginTop: mm(2) }}>
            {p.pas.map((x, i) => (
              <CartePas key={x.titre} n={i + 1} texte={`**${x.titre}** ${x.texte}`} />
            ))}
          </View>
          {p.astuces.map((a) => (
            <View key={a} style={{ marginTop: mm(2) }}>
              <Riche texte={a} style={{ ...CORPS, fontWeight: "bold" }} />
            </View>
          ))}
        </PageApporteur>
      </Page>
    </Document>
  );
}

/** Toujours « bureau » : l'aide-mémoire n'a pas de sortie imprimeur. */
export async function rendreAideMemoirePdf(textes: AideMemoireTextes): Promise<Buffer> {
  return enBuffer(<DocumentAideMemoire textes={textes} />);
}
