// L'AFFICHE A4 de la Journée IA, version apporteur, en vrai PDF vectoriel (recto + verso). Reprise de la maquette
// validée `AFFICHE-APPORTEUR-MAQUETTE.html` : mêmes textes, mêmes proportions, mêmes couleurs. Module SERVEUR : il ne
// lit ni la base ni le dossier, tout vient du `ModeleAffiche` (pur). Deux sorties comme les autres fiches :
// « bureau » = A4 exact ; « imprimeur » = A4 + 3 mm de fond perdu (les fonds vont jusqu'au bord, le contenu reste en
// dedans). Polices incorporées, logo en chemins, QR en rectangles.

import {
  Circle,
  Defs,
  Document,
  Image,
  LinearGradient,
  Page,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text as TextPdf,
  View,
} from "@react-pdf/renderer";
import type { ComponentProps } from "react";
import QRCode from "qrcode";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";

import {
  ETAPES_VERSO,
  GAINS_RECTO,
  LIBELLE_CONTACT,
  MENTION_RECTO,
  MENTION_VERSO,
  METIERS_VERSO,
  type CouleursAffiche,
  type ModeleAffiche,
  QUESTIONS_VERSO,
} from "./affiche-journee-ia";
import { FP, GRAS, L, Logo, type Sortie, mm, taillePage } from "./fiche-prospect-pdf";

const SANS = "Manrope";
const SERIF = "Fraunces";
/** Jamais de césure : un mot de l'affiche ne se coupe pas (« lende-main »). */
const sansCesure = (mot: string): string[] => [mot];
function Texte(props: ComponentProps<typeof TextPdf>) {
  return <TextPdf hyphenationCallback={sansCesure} {...props} />;
}

/** Jetons de la charte (maquette). */
const K = {
  ivoire: "#faf8f3",
  papier: "#ffffff",
  sable: "#f0e9da",
  sableFonce: "#e6dcc4",
  peche: "#f5e3d8",
  mocha: "#2a2520",
  encre: "#14100e",
  ivoireChaud: "#f7f3ea",
  mochaAttenue: "#b5aa9c",
  brique: "#b23f16",
  briqueFonce: "#8c3010",
  texte: "#1a1815",
  texteDoux: "#524b41",
  filet: "#e5ddc8",
  filetMocha: "#4a4239",
  ivoireDoux: "#e6dfd2",
} as const;

const MARGE = 12; // mm

const t = (s: string): string => txt(s);

function Gras({ children, couleur }: { children: string; couleur?: string }) {
  return (
    <Texte style={{ fontFamily: SANS, fontWeight: GRAS, ...(couleur ? { color: couleur } : {}) }}>
      {t(children)}
    </Texte>
  );
}

/** Dégradé « vedette » de la charte : barres, bandeaux. */
function FondVedette({
  w,
  h,
  rayon = 0,
  id,
}: {
  w: number;
  h: number;
  rayon?: number;
  id: string;
}) {
  return (
    <Svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#8c3010" />
          <Stop offset="0.6" stopColor="#b23f16" />
          <Stop offset="1" stopColor="#c24a1b" />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} rx={rayon} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Fond sombre : mocha + halos de la palette (page web v4) ; sans palette, dégradé encre → mocha. */
function FondSombre({
  w,
  h,
  c,
  id,
  liseré,
}: {
  w: number;
  h: number;
  c: CouleursAffiche;
  id: string;
  liseré: boolean;
}) {
  const halo = (suffixe: string, couleur: string, opacite: number) => (
    <RadialGradient id={`${id}${suffixe}`} cx="0.5" cy="0.5" r="0.5">
      <Stop offset="0" stopColor={couleur} stopOpacity={opacite} />
      <Stop offset="1" stopColor={couleur} stopOpacity={0} />
    </RadialGradient>
  );
  return (
    <Svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}
    >
      <Defs>
        <LinearGradient id={`${id}f`} x1="0" y1="0" x2="0.2" y2="1">
          <Stop offset="0" stopColor={K.encre} />
          <Stop offset="0.4" stopColor={K.encre} />
          <Stop offset="1" stopColor={K.mocha} />
        </LinearGradient>
        <LinearGradient id={`${id}v`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#8c3010" />
          <Stop offset="0.6" stopColor="#b23f16" />
          <Stop offset="1" stopColor="#c24a1b" />
        </LinearGradient>
        {c.halos ? halo("a", c.halos.a, 0.85) : null}
        {c.halos ? halo("b", c.halos.b, 0.34) : null}
        {c.halos ? halo("c", c.halos.c, 0.72) : null}
      </Defs>
      {c.halos ? (
        <>
          <Rect x={0} y={0} width={w} height={h} fill={K.mocha} />
          <Circle cx={0} cy={h} r={Math.max(w, h) * 0.55} fill={`url(#${id}a)`} />
          <Circle cx={w * 0.9} cy={h * 0.24} r={Math.max(w, h) * 0.4} fill={`url(#${id}c)`} />
          <Circle cx={w * 0.46} cy={0} r={Math.max(w, h) * 0.38} fill={`url(#${id}b)`} />
        </>
      ) : (
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}f)`} />
      )}
      {liseré ? (
        <Rect x={0} y={h - mm(1.6)} width={w} height={mm(1.6)} fill={`url(#${id}v)`} />
      ) : null}
    </Svg>
  );
}

function Fleche({ taille, couleur }: { taille: number; couleur: string }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: mm(taille), height: mm(taille) }}>
      <Path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke={couleur}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function Coche({ taille }: { taille: number }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: mm(taille), height: mm(taille) }}>
      <Path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="#ffffff"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** QR vectoriel sur carte blanche (27 mm, marge 2,4 mm), modules fusionnés par plages d'une ligne. */
function CarteQr({
  url,
  taille = 27,
  marge = 2.4,
}: {
  url: string;
  taille?: number;
  marge?: number;
}) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const total = n * (taille / (taille - 2 * marge));
  const calme = (total - n) / 2;
  const rects: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let debut = -1;
    for (let x = 0; x <= n; x++) {
      const noir = x < n && qr.modules.get(x, y) === 1;
      if (noir && debut < 0) debut = x;
      if (!noir && debut >= 0) {
        rects.push({ x: debut + calme, y: y + calme, w: x - debut });
        debut = -1;
      }
    }
  }
  const cote = mm(taille);
  return (
    <Svg viewBox={`0 0 ${total} ${total}`} style={{ width: cote, height: cote }}>
      <Rect x={0} y={0} width={total} height={total} rx={total * (2.4 / taille)} fill="#ffffff" />
      {rects.map((r, i) => (
        <Rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={K.encre} />
      ))}
    </Svg>
  );
}

/** JPEG ou PNG (octets d'en-tête) ; autre chose : `null` (monogramme). */
function formatImage(photo: Buffer): "jpg" | "png" | null {
  if (photo.length > 4 && photo[0] === 0xff && photo[1] === 0xd8) return "jpg";
  if (photo.length > 8 && photo[0] === 0x89 && photo[1] === 0x50 && photo[2] === 0x4e) return "png";
  return null;
}

function Portrait({ m }: { m: ModeleAffiche }) {
  const d = mm(15);
  const format = m.photo ? formatImage(m.photo) : null;
  const bord = mm(0.7);
  if (m.photo && format) {
    return (
      <View
        style={{
          width: d,
          height: d,
          borderRadius: 99,
          borderWidth: bord,
          borderColor: m.couleurs.clair,
        }}
      >
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer : un PDF, pas du HTML */}
        <Image
          src={{ data: m.photo, format }}
          style={{
            width: d - 2 * bord,
            height: d - 2 * bord,
            borderRadius: 99,
            objectFit: "cover",
          }}
        />
      </View>
    );
  }
  return (
    <View
      style={{
        width: d,
        height: d,
        borderRadius: 99,
        borderWidth: bord,
        borderColor: m.couleurs.clair,
        backgroundColor: m.couleurs.perso,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 14, color: "#ffffff" }}>
        {t(m.initiales)}
      </Texte>
    </View>
  );
}

/** La bande d'appel (recto et verso) : contact, « Réserver un appel », QR. */
function BandeAppel({ m, fp, id }: { m: ModeleAffiche; fp: number; id: string }) {
  const W = mm(L + 2 * fp);
  const c = m.couleurs;
  const hauteur = 41 + fp;
  return (
    <View style={{ width: W, height: mm(hauteur), flexShrink: 0 }}>
      <FondSombre w={W} h={mm(hauteur)} c={c} id={id} liseré={false} />
      <View
        style={{
          flexDirection: "row",
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(2.6),
          paddingBottom: mm(2.6 + fp),
          alignItems: "center",
          justifyContent: "space-between",
          height: mm(hauteur),
        }}
      >
        <View style={{ width: mm(L - 2 * MARGE - 35) }}>
          <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 17, color: K.ivoireChaud }}>
            {t("Où partent vos heures ? ")}
            <Texte style={{ color: c.clair }}>{t("Parlons-en.")}</Texte>
          </Texte>
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              justifyContent: "space-between",
              marginTop: mm(1.3),
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "rgba(255,255,255,0.07)",
                borderWidth: 0.85,
                borderColor: K.filetMocha,
                borderRadius: mm(3),
                padding: mm(1.6),
                paddingRight: mm(4),
              }}
            >
              <Portrait m={m} />
              <View style={{ marginLeft: mm(3) }}>
                <Texte style={{ fontFamily: SANS, fontSize: 8, color: K.mochaAttenue }}>
                  {t(LIBELLE_CONTACT)}
                </Texte>
                <Texte
                  style={{
                    fontFamily: SANS,
                    fontWeight: GRAS,
                    fontSize: m.nomComplet.length > 24 ? 11 : 13,
                    color: "#ffffff",
                    lineHeight: 1.1,
                  }}
                >
                  {t(m.nomComplet || "Axion-IA.com")}
                </Texte>
                {m.telephone ? (
                  <Texte
                    style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 10, color: c.clair }}
                  >
                    {t(m.telephone)}
                  </Texte>
                ) : null}
              </View>
            </View>
            <Texte
              style={{
                fontFamily: SANS,
                fontSize: 9,
                color: K.ivoireDoux,
                textAlign: "right",
                lineHeight: 1.25,
              }}
            >
              {t("Échange gratuit,\nsans engagement.")}
            </Texte>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: mm(2) }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: K.ivoireChaud,
                borderRadius: 99,
                paddingVertical: mm(2.1),
                paddingHorizontal: mm(5.5),
              }}
            >
              <Texte
                style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 13, color: K.briqueFonce }}
              >
                {t("Réserver un appel")}
              </Texte>
              <View style={{ marginLeft: mm(2.4) }}>
                <Fleche taille={4.6} couleur={K.briqueFonce} />
              </View>
            </View>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 21,
                color: "#ffffff",
                marginLeft: mm(5),
              }}
            >
              {t("axion-ia.com")}
              <Texte style={{ color: c.clair }}>{t("/appel")}</Texte>
            </Texte>
          </View>
        </View>
        <View style={{ alignItems: "center", width: mm(28) }}>
          <CarteQr url={m.urlQr} />
          <Texte
            style={{
              fontFamily: SANS,
              fontSize: 8,
              color: K.mochaAttenue,
              textAlign: "center",
              marginTop: mm(1.2),
            }}
          >
            {t(m.legendeQr)}
          </Texte>
        </View>
      </View>
    </View>
  );
}

function Cachet({ c }: { c: CouleursAffiche }) {
  const d = mm(56);
  const r = mm(23.5);
  return (
    <View
      style={{
        position: "absolute",
        right: mm(14),
        top: mm(51),
        width: d,
        height: d,
        transform: "rotate(-8deg)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg
        viewBox={`0 0 ${d} ${d}`}
        style={{ position: "absolute", left: 0, top: 0, width: d, height: d }}
      >
        <Circle cx={d / 2} cy={d / 2} r={r + mm(2.2)} fill={c.clair} />
        <Circle cx={d / 2} cy={d / 2} r={r + mm(1.5)} fill={K.encre} />
        <Circle cx={d / 2} cy={d / 2} r={r} fill={c.clair} />
        <Circle
          cx={d / 2}
          cy={d / 2}
          r={r - mm(2.6)}
          fill="none"
          stroke={K.encre}
          strokeOpacity={0.55}
          strokeWidth={mm(0.5)}
          strokeDasharray="3 2"
        />
      </Svg>
      <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 15, color: K.encre }}>
        {t("Sinon,")}
      </Texte>
      <Texte
        style={{
          fontFamily: SANS,
          fontWeight: GRAS,
          fontSize: 12,
          color: K.encre,
          marginTop: mm(1.2),
        }}
      >
        {t("la journée est")}
      </Texte>
      <Texte
        style={{
          fontFamily: SERIF,
          fontStyle: "italic",
          fontSize: 19,
          color: K.briqueFonce,
          marginTop: mm(0.8),
        }}
      >
        {t("remboursée.*")}
      </Texte>
    </View>
  );
}

function Recto({ m, fp }: { m: ModeleAffiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const c = m.couleurs;
  const hauteurHero = 122 + fp;
  const colonne = (largeur: number) => ({ width: mm(largeur) });
  return (
    <>
      <View style={{ width: W, height: mm(hauteurHero), flexShrink: 0 }}>
        <FondSombre w={W} h={mm(hauteurHero)} c={c} id="hr" liseré />
        <View
          style={{
            paddingTop: mm(10 + fp),
            paddingHorizontal: mm(MARGE + fp),
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              height: mm(13),
            }}
          >
            <Logo hauteur={12.5} />
            <View style={{ alignItems: "flex-end" }}>
              <Texte
                style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 15, color: K.ivoireChaud }}
              >
                {t("La Journée IA")}
              </Texte>
              <Texte
                style={{
                  fontFamily: SANS,
                  fontWeight: GRAS,
                  fontSize: 10,
                  color: K.ivoireChaud,
                  marginTop: mm(1),
                }}
              >
                {t("Entreprises, associations, collectivités")}
              </Texte>
              <Texte
                style={{
                  fontFamily: SANS,
                  fontSize: 9.5,
                  color: K.mochaAttenue,
                  marginTop: mm(0.8),
                }}
              >
                {t("dans vos locaux, partout en France")}
              </Texte>
            </View>
          </View>

          <View style={{ marginTop: mm(3) }}>
            <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
              <View style={{ marginRight: mm(3.5), paddingBottom: mm(0.2) }}>
                <Texte
                  style={{
                    fontFamily: SANS,
                    fontWeight: GRAS,
                    fontSize: 36,
                    lineHeight: 0.9,
                    color: K.ivoireChaud,
                  }}
                >
                  {t("Au")}
                </Texte>
                <Texte
                  style={{
                    fontFamily: SANS,
                    fontWeight: GRAS,
                    fontSize: 36,
                    lineHeight: 0.9,
                    color: K.ivoireChaud,
                  }}
                >
                  {t("moins")}
                </Texte>
              </View>
              <Texte
                style={{
                  fontFamily: SANS,
                  fontWeight: GRAS,
                  fontSize: 88,
                  lineHeight: 0.85,
                  letterSpacing: -4,
                  color: "#ffffff",
                }}
              >
                {t("10 000")}
                <Texte style={{ fontSize: 54, letterSpacing: 0, color: c.clair }}>{t(" €")}</Texte>
              </Texte>
            </View>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 27,
                color: K.ivoireChaud,
                marginTop: mm(3),
              }}
            >
              {t("de gains ")}
              <Texte style={{ fontSize: 29, color: c.clair }}>{t("identifiés")}</Texte>
              {t(" par an.")}
              <Texte style={{ fontSize: 19, color: c.clair }}>{t("*")}</Texte>
            </Texte>
          </View>

          <View style={{ ...colonne(124), marginTop: mm(1.5) }}>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: 500,
                fontSize: 12.5,
                lineHeight: 1.3,
                color: "rgba(247,243,234,0.9)",
              }}
            >
              <Gras couleur="#ffffff">{"10 000 €, c'est le plancher, pas le plafond :"}</Gras>
              {t(" votre rapport chiffre tous les gains trouvés chez vous.")}
            </Texte>
          </View>

          <View
            style={{
              ...colonne(124),
              marginTop: mm(3),
              flexDirection: "row",
              alignItems: "flex-end",
            }}
          >
            <View style={{ width: mm(64), position: "relative" }}>
              <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
                <View style={{ width: mm(29), marginRight: mm(6) }}>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: 500,
                      fontSize: 9,
                      color: K.mochaAttenue,
                      lineHeight: 1.15,
                    }}
                  >
                    {t("Vous payez")}
                  </Texte>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: GRAS,
                      fontSize: 15,
                      color: "#ffffff",
                      marginVertical: mm(0.3),
                    }}
                  >
                    {t("1 490 € HT")}
                  </Texte>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: 500,
                      fontSize: 9,
                      color: K.mochaAttenue,
                      marginBottom: mm(1.6),
                    }}
                  >
                    {t("une fois")}
                  </Texte>
                  <View
                    style={{
                      height: mm(3.278),
                      backgroundColor: c.clair,
                      borderTopLeftRadius: mm(1.2),
                      borderTopRightRadius: mm(1.2),
                    }}
                  />
                </View>
                <View style={{ width: mm(29) }}>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: 500,
                      fontSize: 9,
                      color: K.mochaAttenue,
                      lineHeight: 1.15,
                    }}
                  >
                    {t("au moins")}
                  </Texte>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: GRAS,
                      fontSize: 15,
                      color: "#ffffff",
                      marginVertical: mm(0.3),
                    }}
                  >
                    {t("10 000 €")}
                  </Texte>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: 500,
                      fontSize: 9,
                      color: K.mochaAttenue,
                      marginBottom: mm(1.6),
                    }}
                  >
                    {t("identifiés par an")}
                  </Texte>
                  <View style={{ height: mm(22), width: mm(29) }}>
                    <FondVedette w={mm(29)} h={mm(22)} rayon={mm(1.2)} id="barre" />
                  </View>
                </View>
              </View>
              <View style={{ height: mm(0.5), backgroundColor: K.ivoireChaud }} />
            </View>
            <View style={{ marginLeft: mm(7), paddingBottom: mm(0.2), flex: 1 }}>
              <Texte
                style={{
                  fontFamily: SANS,
                  fontWeight: GRAS,
                  fontSize: 17,
                  color: c.clair,
                  lineHeight: 1.08,
                }}
              >
                {t("Plus de 6 fois le prix.")}
              </Texte>
              <Texte
                style={{
                  fontFamily: SANS,
                  fontWeight: GRAS,
                  fontSize: 9.5,
                  color: K.ivoireDoux,
                  marginTop: mm(2),
                }}
              >
                {t("Exemple de calcul au verso.")}
              </Texte>
            </View>
          </View>
        </View>
        <Cachet c={c} />
      </View>

      <View
        style={{
          flexGrow: 1,
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(4),
          justifyContent: "space-between",
        }}
      >
        <View>
          <Texte
            style={{
              fontFamily: SANS,
              fontWeight: GRAS,
              fontSize: 17,
              color: K.texte,
              marginBottom: mm(2.4),
            }}
          >
            {t("Rien qu'en prenant la journée, ")}
            <Texte
              style={{
                fontFamily: SERIF,
                fontStyle: "italic",
                fontWeight: "normal",
                color: "#b8401c",
              }}
            >
              {t("vous gagnez :")}
            </Texte>
          </Texte>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
            {GAINS_RECTO.map((g, i) => (
              <View
                key={g.titre}
                style={{
                  width: mm((L - 2 * MARGE - 2.1) / 2),
                  minHeight: mm(21),
                  marginBottom: mm(2.1),
                  flexDirection: "row",
                  backgroundColor: i === 0 ? "#fff8e8" : "#ffffff",
                  borderLeftWidth: mm(1.3),
                  borderLeftColor: i === 0 ? "#ffb21a" : "#f26a1b",
                  borderRadius: mm(3.7),
                  paddingVertical: mm(2.9),
                  paddingHorizontal: mm(3.4),
                }}
              >
                <View
                  style={{
                    width: mm(8),
                    height: mm(8),
                    borderRadius: 99,
                    backgroundColor: "#b8401c",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: mm(2.8),
                  }}
                >
                  <Coche taille={4.8} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
                    <Texte
                      style={{
                        fontFamily: SANS,
                        fontWeight: GRAS,
                        fontSize: 12,
                        lineHeight: 1.15,
                        color: K.texte,
                      }}
                    >
                      {t(g.titre)}
                    </Texte>
                    {g.badge ? (
                      <View
                        style={{
                          backgroundColor: m.couleurs.badge,
                          borderRadius: 99,
                          paddingVertical: mm(0.5),
                          paddingHorizontal: mm(2.1),
                          marginLeft: mm(1.4),
                        }}
                      >
                        <Texte
                          style={{
                            fontFamily: SANS,
                            fontWeight: GRAS,
                            fontSize: 8.2,
                            color: K.encre,
                          }}
                        >
                          {t(g.badge)}
                        </Texte>
                      </View>
                    ) : null}
                  </View>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontSize: 9.7,
                      lineHeight: 1.3,
                      color: "#3d3028",
                      marginTop: mm(0.6),
                    }}
                  >
                    {t(g.texte)}
                    {g.gras ? <Gras>{` ${g.gras}`}</Gras> : null}
                    {g.etoiles ? t(` ${g.etoiles}`) : null}
                  </Texte>
                </View>
              </View>
            ))}
          </View>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: K.mocha,
              borderRadius: mm(3.2),
              paddingVertical: mm(2),
              paddingHorizontal: mm(3.7),
              marginTop: mm(0.5),
            }}
          >
            <Texte style={{ fontFamily: SANS, fontSize: 10.1, color: "#ffffff" }}>
              {t("Tout cela pour ")}
              <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 12.7, color: c.clair }}>
                {t("1 490 € HT")}
              </Texte>
              {t(" la journée")}
            </Texte>
            <Texte style={{ fontFamily: SANS, fontSize: 10.1, color: "#ffffff" }}>
              {t("moins de 100 € par personne formée (groupe de 15)")}
            </Texte>
          </View>
        </View>
        <Texte
          style={{
            fontFamily: SANS,
            fontSize: 8,
            lineHeight: 1.3,
            color: K.texteDoux,
            paddingVertical: mm(1.5),
          }}
        >
          <Gras couleur={K.texte}>{MENTION_RECTO.gras1}</Gras>
          {t(MENTION_RECTO.corps1)}
          <Gras couleur={K.texte}>{MENTION_RECTO.gras2}</Gras>
          {t(MENTION_RECTO.corps2)}
        </Texte>
      </View>
      <BandeAppel m={m} fp={fp} id="ar" />
    </>
  );
}

function TitreSection({ children, bord = K.filet }: { children: React.ReactNode; bord?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(1.3) }}>
      <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 12, color: K.texte }}>
        {children}
      </Texte>
      <View style={{ flex: 1, height: 0.85, backgroundColor: bord, marginLeft: mm(2.5) }} />
    </View>
  );
}

function Verso({ m, fp }: { m: ModeleAffiche; fp: number }) {
  const largeur = L - 2 * MARGE;
  return (
    <>
      <View style={{ paddingTop: mm(10 + fp), paddingHorizontal: mm(MARGE + fp), flexShrink: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Logo hauteur={11} />
          <View style={{ marginLeft: mm(7), flex: 1 }}>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: 500,
                fontSize: 9,
                color: K.texteDoux,
                marginBottom: mm(1.2),
              }}
            >
              <Gras couleur={K.brique}>{"La Journée IA"}</Gras>
              {t(
                " · Entreprises, associations, collectivités · dans vos locaux, partout en France",
              )}
            </Texte>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 17,
                lineHeight: 1.14,
                color: K.texte,
              }}
            >
              {t("Au moins 10 000 € de gains ")}
              <Texte style={{ color: K.brique }}>{t("identifiés")}</Texte>
              {t(" par an.")}
              <Texte style={{ color: K.brique }}>{t("*")}</Texte>
              {"\n"}
              <Texte style={{ color: K.brique }}>{t("Sinon, la journée est remboursée.*")}</Texte>
            </Texte>
          </View>
        </View>
      </View>

      <View
        style={{
          flexGrow: 1,
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(3.4),
          justifyContent: "space-between",
        }}
      >
        {/* Exemple de calcul */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: K.brique,
            borderRadius: mm(3),
            backgroundColor: K.papier,
            paddingVertical: mm(1.6),
            paddingHorizontal: mm(4),
          }}
        >
          <View style={{ width: mm(40), marginRight: mm(5) }}>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 12,
                color: K.brique,
                lineHeight: 1.15,
              }}
            >
              {t("Exemple de calcul,")}
            </Texte>
            <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 10, color: K.texte }}>
              {t("pas un résultat client")}
            </Texte>
          </View>
          <View style={{ flex: 1 }}>
            <Texte style={{ fontFamily: SANS, fontSize: 10, lineHeight: 1.3, color: K.texte }}>
              <Gras>Chiffres fictifs :</Gras>
              {t(
                " 4 personnes × 2 h gagnées par semaine × 45 semaines × 30 €/h, avant coût des outils = ",
              )}
              <Gras>10 800 € par an.</Gras>
            </Texte>
            <Texte
              style={{
                fontFamily: SANS,
                fontSize: 8.8,
                lineHeight: 1.28,
                color: K.texteDoux,
                marginTop: mm(0.8),
              }}
            >
              {t(
                "Vos chiffres à vous sont dans votre rapport, tâche par tâche, avec en plus les dépenses et erreurs évitées, moins les abonnements des outils.",
              )}
            </Texte>
          </View>
        </View>

        {/* Frise */}
        <View>
          <View style={{ flexDirection: "row", alignItems: "baseline", marginBottom: mm(1.3) }}>
            <Texte style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 12, color: K.texte }}>
              {t("Comment ça se passe, ")}
              <Texte style={{ color: K.brique }}>{t("chez vous")}</Texte>
            </Texte>
            <View
              style={{ flex: 1, height: 0.85, backgroundColor: K.filet, marginHorizontal: mm(2.5) }}
            />
            <Texte
              style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 8.8, color: K.texteDoux }}
            >
              {t("Aucune suite imposée : la suite, seulement si vous la décidez.")}
            </Texte>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {ETAPES_VERSO.map((e, i) => (
              <View
                key={e.titre}
                style={{
                  width: mm((largeur - 4 * 2.6) / 5),
                  backgroundColor: K.papier,
                  borderWidth: 0.85,
                  borderColor: K.filet,
                  borderRadius: mm(3),
                  paddingVertical: mm(2),
                  paddingHorizontal: mm(2.4),
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View
                    style={{
                      width: mm(6.6),
                      height: mm(6.6),
                      borderRadius: 99,
                      backgroundColor: K.brique,
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: mm(2),
                    }}
                  >
                    <Texte
                      style={{ fontFamily: SANS, fontWeight: GRAS, fontSize: 10, color: "#ffffff" }}
                    >
                      {String(i + 1)}
                    </Texte>
                  </View>
                  <Texte
                    style={{
                      fontFamily: SANS,
                      fontWeight: GRAS,
                      fontSize: 9.2,
                      lineHeight: 1.12,
                      flex: 1,
                      color: K.texte,
                    }}
                  >
                    {t(e.titre)}
                  </Texte>
                </View>
                <Texte
                  style={{
                    fontFamily: SANS,
                    fontWeight: 500,
                    fontSize: 8.5,
                    lineHeight: 1.26,
                    color: K.texteDoux,
                    marginTop: mm(1.2),
                  }}
                >
                  {t(e.texte)}
                </Texte>
              </View>
            ))}
          </View>
        </View>

        {/* Métiers + remboursement */}
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <View
            style={{
              width: mm((largeur - 5) * 0.53),
              backgroundColor: K.sable,
              borderRadius: mm(4),
              paddingVertical: mm(3),
              paddingHorizontal: mm(4),
            }}
          >
            <TitreSection bord={K.sableFonce}>{t("Le soir, votre équipe sait…")}</TitreSection>
            {METIERS_VERSO.map((x, i) => (
              <Texte
                key={x.metier}
                style={{
                  fontFamily: SANS,
                  fontSize: 8.4,
                  lineHeight: 1.22,
                  color: K.texteDoux,
                  paddingVertical: mm(0.55),
                  borderBottomWidth: i === METIERS_VERSO.length - 1 ? 0 : 0.7,
                  borderBottomColor: K.sableFonce,
                }}
              >
                <Gras couleur={K.texte}>{`${x.metier} :`}</Gras>
                {t(` ${x.texte}`)}
              </Texte>
            ))}
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 8.4,
                color: K.texte,
                marginTop: mm(1.4),
                lineHeight: 1.3,
              }}
            >
              {t("Chacun travaille une ou deux tâches, désignées par l'audit.")}
            </Texte>
          </View>
          <View
            style={{
              width: mm((largeur - 5) * 0.47),
              backgroundColor: K.peche,
              borderWidth: 1.3,
              borderColor: K.brique,
              borderRadius: mm(4),
              paddingVertical: mm(2.6),
              paddingHorizontal: mm(4),
            }}
          >
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 12.5,
                color: K.texte,
                marginBottom: mm(1.6),
              }}
            >
              {t("Le remboursement, ")}
              <Texte style={{ color: K.brique }}>{t("en clair")}</Texte>
            </Texte>
            <Texte style={{ fontFamily: SANS, fontSize: 8.6, lineHeight: 1.26, color: K.texte }}>
              {t(
                "Le rapport chiffre chaque gain selon le calcul ci-dessus. Si le total n'atteint pas 10 000 € HT par an, vous nous l'écrivez dans les 30 jours, et la journée est remboursée.",
              )}
            </Texte>
            <Texte
              style={{
                fontFamily: SANS,
                fontSize: 8.6,
                lineHeight: 1.26,
                color: K.texte,
                marginTop: mm(1.2),
              }}
            >
              <Gras>Les conditions :</Gras>
              {t(
                " le décideur et les personnes prévues sont là pendant l'audit ; une fois par entreprise, organisation ou groupe ; hors dépassements horaires.",
              )}
            </Texte>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 8.6,
                lineHeight: 1.26,
                color: K.briqueFonce,
                marginTop: mm(1.2),
              }}
            >
              {t(
                "Notre engagement porte sur ce chiffrage. Ce que vous en ferez ensuite vous appartient.",
              )}
            </Texte>
            <Texte
              style={{ fontFamily: SANS, fontSize: 8.8, color: K.texteDoux, marginTop: mm(1) }}
            >
              {t("Williams Jullin, fondateur d'Axion-IA.com")}
            </Texte>
          </View>
        </View>

        {/* Déduction */}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: m.couleurs.clair,
            borderRadius: mm(4),
            paddingVertical: mm(2.6),
            paddingHorizontal: mm(4),
          }}
        >
          <View style={{ width: mm((largeur - 8) * 0.49), marginRight: mm(6) }}>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 10.5,
                lineHeight: 1.18,
                color: K.encre,
              }}
            >
              {t(
                "Vous nous confiez l'automatisation de vos tâches et l'intégration de l'IA dans les 60 jours ? Vos 1 490 € HT sont déduits**, ",
              )}
              <Texte style={{ fontWeight: 500, fontSize: 9.5 }}>
                {t(
                  "pour faire grimper votre productivité, votre rentabilité et votre chiffre d'affaires.",
                )}
              </Texte>
            </Texte>
          </View>
          <View style={{ flex: 1 }}>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: 500,
                fontSize: 10,
                lineHeight: 1.24,
                color: K.encre,
              }}
            >
              {t(
                "Condition : un devis de mise en place recommandée au rapport, dès 5 000 € HT hors abonnement et maintenance, signé sous 60 jours. Une fois ; hors formations ; sauf journée remboursée.",
              )}
            </Texte>
            <Texte
              style={{
                fontFamily: SANS,
                fontWeight: GRAS,
                fontSize: 11,
                color: K.encre,
                marginTop: mm(1.6),
                paddingTop: mm(1.4),
                borderTopWidth: 0.85,
                borderTopColor: "rgba(20,16,14,0.35)",
              }}
            >
              {t("1 490 € HT la journée (1 788 € TTC).")}
            </Texte>
          </View>
        </View>

        {/* Quatre questions */}
        <View>
          <TitreSection>{t("Quatre questions, quatre réponses")}</TitreSection>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {QUESTIONS_VERSO.map((q) => (
              <View
                key={q.question}
                style={{
                  width: mm((largeur - 3 * 2.6) / 4),
                  backgroundColor: K.papier,
                  borderWidth: 0.85,
                  borderColor: K.filet,
                  borderRadius: mm(3.4),
                  paddingVertical: mm(2),
                  paddingHorizontal: mm(3),
                }}
              >
                <Texte
                  style={{
                    fontFamily: SANS,
                    fontWeight: GRAS,
                    fontSize: 8.8,
                    lineHeight: 1.2,
                    color: K.briqueFonce,
                    marginBottom: mm(1.2),
                  }}
                >
                  {t(q.question)}
                </Texte>
                <Texte
                  style={{ fontFamily: SANS, fontSize: 8.3, lineHeight: 1.27, color: K.texteDoux }}
                >
                  {q.gras ? <Gras couleur={K.texte}>{`${q.gras} `}</Gras> : null}
                  {t(q.texte)}
                </Texte>
              </View>
            ))}
          </View>
        </View>

        {/* Notes */}
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {[
            {
              gras: "Une formation qui répond à l'obligation de l'AI Act (art. 4) :",
              texte: " prendre des mesures pour la maîtrise de l'IA de vos équipes.",
            },
            {
              gras: "Le Bras droit IA.",
              texte:
                " Au bout de 12 mois, l'accès s'arrête de lui-même : aucune reconduction, rien n'est facturé sans votre accord écrit.",
            },
          ].map((n) => (
            <View
              key={n.gras}
              style={{
                width: mm((largeur - 4) / 2),
                backgroundColor: K.papier,
                borderLeftWidth: mm(1.2),
                borderLeftColor: K.brique,
                borderTopRightRadius: mm(2.4),
                borderBottomRightRadius: mm(2.4),
                paddingVertical: mm(1.6),
                paddingHorizontal: mm(3),
              }}
            >
              <Texte
                style={{
                  fontFamily: SANS,
                  fontWeight: 500,
                  fontSize: 8.4,
                  lineHeight: 1.3,
                  color: K.texte,
                }}
              >
                <Gras>{n.gras}</Gras>
                {t(n.texte)}
              </Texte>
            </View>
          ))}
        </View>

        <Texte style={{ fontFamily: SANS, fontSize: 8, lineHeight: 1.3, color: K.texteDoux }}>
          <Gras couleur={K.texte}>{MENTION_VERSO.gras1}</Gras>
          {t(MENTION_VERSO.corps1)}
          <Gras couleur={K.texte}>{MENTION_VERSO.gras2}</Gras>
          {t(MENTION_VERSO.corps2)}
        </Texte>
      </View>
      <BandeAppel m={m} fp={fp} id="av" />
    </>
  );
}

export function DocumentAfficheJourneeIa({
  modele,
  sortie = "bureau",
}: {
  modele: ModeleAffiche;
  sortie?: Sortie;
}) {
  const fp = sortie === "imprimeur" ? FP : 0;
  const taille = taillePage(sortie);
  const racine = {
    width: mm(L + 2 * fp),
    height: mm(297 + 2 * fp),
    flexDirection: "column" as const,
    backgroundColor: K.ivoire,
  };
  const page = {
    padding: 0,
    flexDirection: "column" as const,
    backgroundColor: K.ivoire,
    fontFamily: SANS,
  };
  return (
    <Document title="La Journée IA · Axion-IA.com" author="Axion-IA.com" creator="Axion-IA.com">
      <Page size={taille} style={page} wrap={false}>
        <View style={racine}>
          <Recto m={modele} fp={fp} />
        </View>
      </Page>
      <Page size={taille} style={page} wrap={false}>
        <View style={racine}>
          <Verso m={modele} fp={fp} />
        </View>
      </Page>
    </Document>
  );
}

export async function rendreAfficheJourneeIaPdf(
  modele: ModeleAffiche,
  sortie: Sortie = "bureau",
): Promise<Buffer> {
  return enBuffer(<DocumentAfficheJourneeIa modele={modele} sortie={sortie} />);
}
