// Le bloc contact « QR à gauche » des maquettes S08, S09 et S10 (A4 et A5), écrit UNE fois : le QR dans un cadre
// blanc arrondi, l'étiquette « VOTRE CONTACT », le nom, les lignes « Tél. / @ / Web », la mention, sur du mocha
// avec ses disques. Les couleurs de la personne (`m.couleurs`) ne touchent que les libellés des coordonnées et,
// en S08, le titre de l'étiquette. Le QR reste celui de `CodeQr` (module de 0,76 mm, marge blanche de 3,6 mm,
// #14100e sur blanc pur) : le cadre arrondi ne fait qu'entourer ce carré blanc.

import { Circle, ClipPath, Defs, Path, Rect, Svg, Text, View } from "@react-pdf/renderer";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import {
  C,
  CodeQr,
  ContactAxion,
  F,
  GRAS,
  L,
  geometrieQr,
  mm,
  type Theme,
} from "../fiche-pdf-primitives";
import type { ModeleFiche } from "../modele-fiche";

/** S08 : disque brique + anneau miel, étiquette en texte ; S09 et S10 : disque safran léger + arche braise, pastille. */
export type VarianteContact = "s08" | "s09";

const PAD_CADRE = 1.7; // mm de blanc arrondi autour du carré blanc du QR
const RAYON_CADRE = 5.2;
const ANNEAU = 1.5;
const MIN_HAUTEUR = 46;

/** « axion-ia.com/c/xxxx » : l'adresse du QR sans le schéma. */
export function adresseWeb(urlQr: string): string {
  return urlQr.replace(/^https?:\/\//i, "");
}

interface Mise {
  nom: { lignes: string[]; taille: number };
  email: { lignes: string[]; taille: number };
  ligne: number; // corps des lignes de coordonnées (pt)
  dense: boolean;
}

/** Le nom et l'e-mail s'adaptent à la largeur de la colonne de texte ; jamais coupés, jamais en débord. */
function mise(m: ModeleFiche, l: number, colonne: number, tailleBase: number): Mise {
  const plusLongue = Math.max(...m.nomLignes.map((x) => x.length));
  // Un caractère gras tient ≈ 0,215 mm par point de corps.
  const nom = Math.max(11, Math.min(tailleBase, Math.floor(colonne / (plusLongue * 0.215))));
  let email = m.email;
  const brut = m.email.lignes.join("");
  const a = brut.indexOf("@");
  // Colonne étroite (A5) : un e-mail de plus de 34 signes passe sur deux lignes, coupé avant « @ ».
  if (email.lignes.length === 1 && a > 0 && brut.length > (l < L ? 34 : 44))
    email = { lignes: [brut.slice(0, a), brut.slice(a)], taille: 10 };
  const dense = m.nomLignes.length > 1 && email.lignes.length > 1;
  return { nom: { lignes: m.nomLignes, taille: nom }, email, ligne: dense ? 10 : 10.5, dense };
}

const MM_PT = 25.4 / 72;

/** Hauteur (mm) que demande le bloc pour cette personne : au moins 46, plus si le nom et l'e-mail sont longs. */
export function hauteurContactQrGauche(
  m: ModeleFiche,
  { l = L, marge = 13, tailleBase = 18 }: { l?: number; marge?: number; tailleBase?: number } = {},
): number {
  const cote = geometrieQr(m.urlQr).cote + 2 * PAD_CADRE;
  const colonne = l - 2 * marge - (cote + 2 * ANNEAU) - 4;
  const s = mise(m, l, colonne, tailleBase);
  const ligne = s.ligne * 1.32 * MM_PT;
  const texte =
    5.2 +
    1.2 +
    s.nom.lignes.length * s.nom.taille * 1.1 * MM_PT +
    1.6 +
    (m.telephone ? ligne + 0.6 : 0) +
    s.email.lignes.length * ligne +
    0.6 +
    ligne +
    (s.dense ? 0.8 : 1.8) +
    9 * 1.3 * MM_PT;
  const qr = cote + 2 * ANNEAU + 1 + 9 * 1.3 * MM_PT;
  return Math.max(MIN_HAUTEUR, 4 + Math.max(texte, qr) + 3.5);
}

function Cadre({ url, anneau }: { url: string; anneau: boolean }) {
  const cote = geometrieQr(url).cote;
  const dedans = cote + 2 * PAD_CADRE;
  const dehors = dedans + (anneau ? 2 * ANNEAU : 0);
  return (
    <View style={{ width: mm(dehors), height: mm(dehors) }}>
      {anneau ? (
        <Svg
          viewBox={`0 0 ${mm(dehors)} ${mm(dehors)}`}
          style={{ position: "absolute", left: 0, top: 0, width: mm(dehors), height: mm(dehors) }}
        >
          <Rect
            x={0}
            y={0}
            width={mm(dehors)}
            height={mm(dehors)}
            rx={mm(RAYON_CADRE + ANNEAU)}
            fill="#ffffff"
            fillOpacity={0.35}
          />
        </Svg>
      ) : null}
      <View
        style={{
          position: "absolute",
          left: mm(anneau ? ANNEAU : 0),
          top: mm(anneau ? ANNEAU : 0),
          width: mm(dedans),
          height: mm(dedans),
          borderRadius: mm(RAYON_CADRE),
          backgroundColor: "#ffffff",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CodeQr url={url} />
      </View>
    </View>
  );
}

export function ContactQrGauche({
  m,
  t,
  fp,
  variante,
  l = L,
  marge = 13,
  hauteur,
  tailleNom = 18,
  tailleMention = 9,
}: {
  m: ModeleFiche;
  t: Theme;
  fp: number;
  variante: VarianteContact;
  /** Largeur FINIE de la fiche, marge latérale, hauteur du bloc, corps du nom (pt, avant adaptation). */
  l?: number;
  marge?: number;
  hauteur?: number;
  tailleNom?: number;
  /** Corps de la mention (pt) : 9 pt gras sur fond foncé au moins. */
  tailleMention?: number;
}) {
  const s08 = variante === "s08";
  const h = hauteur ?? hauteurContactQrGauche(m, { l, marge, tailleBase: tailleNom });
  if (m.sansApporteur)
    return (
      <ContactAxion
        fp={fp}
        l={l}
        marge={marge}
        hauteur={h}
        fond={t.contactFond}
        disque={{ couleur: C.brique, opacite: 0.8 }}
        idClip="clipContactQrAxion"
      />
    );
  const W = mm(l + 2 * fp);
  const HH = mm(h);
  const dx = mm(fp);
  const cote = geometrieQr(m.urlQr).cote + 2 * PAD_CADRE;
  const colQr = cote + (s08 ? 2 * ANNEAU : 0);
  const colonne = l - 2 * marge - colQr - 4;
  const s = mise(m, l, colonne, tailleNom);
  const labelCouleur = s08 ? (m.cle === "neutre" ? C.miel : m.couleurs.contactTitre) : C.encre;
  const rang = {
    fontFamily: F.sans,
    fontWeight: GRAS,
    fontSize: s.ligne,
    color: C.papier,
  } as const;
  const libelle = {
    fontFamily: F.sans,
    fontWeight: GRAS,
    fontSize: s.ligne,
    color: m.couleurs.pastille,
    width: mm(11),
  } as const;
  const lignes: { cle: string; valeur: string[] }[] = [
    ...(m.telephone ? [{ cle: "Tél.", valeur: [m.telephone] }] : []),
    { cle: "@", valeur: s.email.lignes },
    { cle: "Web", valeur: [adresseWeb(m.urlQr)] },
  ];
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="clipContactQr">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill={t.contactFond} />
        {s08 ? (
          <>
            <Circle
              cx={W - mm(17) - dx}
              cy={mm(9)}
              r={mm(39)}
              fill={C.brique}
              fillOpacity={0.8}
              clipPath="url(#clipContactQr)"
            />
            <Circle
              cx={dx + mm((l * 58) / 100 + 22)}
              cy={HH - mm(6)}
              r={mm(20.75)}
              fill="none"
              stroke={C.miel}
              strokeOpacity={0.35}
              strokeWidth={mm(2.5)}
              clipPath="url(#clipContactQr)"
            />
          </>
        ) : (
          <>
            <Circle
              cx={W - mm(17) - dx}
              cy={mm(11)}
              r={mm(35)}
              fill={C.safran}
              fillOpacity={0.14}
              clipPath="url(#clipContactQr)"
            />
            <Path
              d={`M ${W - mm(43 + 13) - dx} ${HH} A ${mm(13)} ${mm(13)} 0 0 1 ${W - mm(43 - 13) - dx} ${HH} Z`}
              fill={C.braise}
            />
          </>
        )}
      </Svg>
      <View
        style={{
          position: "absolute",
          left: mm(marge + fp),
          top: 0,
          width: mm(l - 2 * marge),
          height: HH,
          flexDirection: "row",
          alignItems: "center",
          paddingBottom: mm(0.5),
        }}
      >
        <View style={{ width: mm(colQr), alignItems: "center", marginRight: mm(4) }}>
          <Cadre url={m.urlQr} anneau={s08} />
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: 9,
              color: C.papier,
              marginTop: mm(1),
              textAlign: "center",
            }}
          >
            Scannez
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          {s08 ? (
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: 9,
                letterSpacing: 0.72,
                color: labelCouleur,
              }}
            >
              VOTRE CONTACT
            </Text>
          ) : (
            <View
              style={{
                alignSelf: "flex-start",
                backgroundColor: C.safran,
                borderRadius: 99,
                paddingVertical: mm(0.7),
                paddingHorizontal: mm(3),
              }}
            >
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: GRAS,
                  fontSize: 9,
                  letterSpacing: 0.72,
                  color: labelCouleur,
                }}
              >
                VOTRE CONTACT
              </Text>
            </View>
          )}
          <View style={{ marginTop: mm(s08 ? 0.5 : 1.2) }}>
            {s.nom.lignes.map((x, i) => (
              <Text
                key={i}
                style={{
                  fontFamily: F.sans,
                  fontWeight: GRAS,
                  fontSize: s.nom.taille,
                  letterSpacing: -0.03 * s.nom.taille,
                  lineHeight: 1.1,
                  color: C.papier,
                }}
              >
                {txt(x)}
              </Text>
            ))}
          </View>
          <View style={{ marginTop: mm(1.6) }}>
            {lignes.map((r) => (
              <View key={r.cle} style={{ flexDirection: "row", marginBottom: mm(0.6) }}>
                <Text style={libelle}>{r.cle}</Text>
                <View style={{ flex: 1 }}>
                  {r.valeur.map((v, i) => (
                    <Text key={i} style={[rang, { lineHeight: 1.32 }]}>
                      {txt(v)}
                    </Text>
                  ))}
                </View>
              </View>
            ))}
          </View>
          {/* Fond foncé : 9 pt gras au moins (SPEC § 4). */}
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: tailleMention,
              color: C.papier,
              marginTop: mm(s.dense ? 0.4 : 1.2),
            }}
          >
            {txt(m.mention)}
          </Text>
        </View>
      </View>
    </View>
  );
}
