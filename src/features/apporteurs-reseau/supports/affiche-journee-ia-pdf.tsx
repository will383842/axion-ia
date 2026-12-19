// L'AFFICHE A4 de la Journée IA, version apporteur, en vrai PDF vectoriel (recto + verso). Reprise de la maquette
// validée `AFFICHE-APPORTEUR-MAQUETTE.html` : mêmes textes, mêmes proportions, mêmes couleurs. Module SERVEUR : il ne
// lit ni la base ni le dossier, tout vient du `ModeleAffiche` (pur). Deux sorties comme les autres fiches :
// « bureau » = A4 exact ; « imprimeur » = A4 + 1,5 mm de fond perdu (les fonds vont jusqu'au bord, le contenu reste en
// dedans). Polices incorporées, logo en chemins, QR en rectangles.

import {
  Circle,
  Defs,
  Document,
  Image as PhotoPdf,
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
  AI_ACT_VERSO,
  APPEL,
  APPEL_CLIENT,
  BANDEAU_JOUR,
  BRAS_DROIT,
  CACHET,
  CARTES_VERSO,
  ENTETE_RECTO,
  ENTETE_VERSO,
  ETAPES_VERSO,
  EXEMPLE_VERSO,
  GAINS_RECTO,
  LIBELLE_CONTACT,
  MENTION_RECTO,
  MENTION_VERSO,
  PROMESSE,
  QUESTIONS_VERSO,
  TABLEAU_VERSO,
  TITRE_FRISE,
  TITRE_PILE,
  TOTAL_PILE,
  type CouleursAffiche,
  type ModeleAffiche,
} from "./affiche-journee-ia";
import { FP, GRAS, L, Logo, type Sortie, mm, taillePage } from "./fiche-prospect-pdf";

export const SANS = "Manrope";
export const SERIF = "Fraunces";
/** Jamais de césure : un mot de l'affiche ne se coupe pas (« lende-main »). */
const sansCesure = (mot: string): string[] => [mot];
export function Texte(props: ComponentProps<typeof TextPdf>) {
  return <TextPdf hyphenationCallback={sansCesure} {...props} />;
}

/** Jetons de la charte (maquette). */
export const K = {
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

export const MARGE = 12; // mm

export const t = (s: string): string => txt(s);

export function Gras({ children, couleur }: { children: string; couleur?: string }) {
  return (
    <Texte style={{ fontFamily: SANS, fontWeight: GRAS, ...(couleur ? { color: couleur } : {}) }}>
      {t(children)}
    </Texte>
  );
}

/** Dégradé « vedette » de la charte : barres, bandeaux. */
export function FondVedette({
  w,
  h,
  rayon = 0,
  id,
  texte = false,
}: {
  w: number;
  h: number;
  rayon?: number;
  id: string;
  /** « vedette-texte » de la maquette : deux arrêts (carte du Bras droit IA), sans le tiers clair. */
  texte?: boolean;
}) {
  return (
    <Svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#8c3010" />
          {texte ? null : <Stop offset="0.6" stopColor="#b23f16" />}
          <Stop offset="1" stopColor={texte ? "#b23f16" : "#c24a1b"} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} rx={rayon} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Fond sombre : mocha + halos de la palette (page web v4) ; sans palette, dégradé encre → mocha. */
export function FondSombre({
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

export function Coche({ taille }: { taille: number }) {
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

/** Marge blanche du QR, en modules (ISO/IEC 18004 : 4 modules au moins). */
export const MARGE_QR_MODULES = 4;

/** QR vectoriel sur carte blanche (27 mm, marge blanche de 4 modules), modules fusionnés par plages d'une ligne. */
export function CarteQr({ url, taille = 27 }: { url: string; taille?: number }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const calme = MARGE_QR_MODULES;
  const total = n + 2 * calme;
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
        <PhotoPdf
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

export const LARGEUR = L - 2 * MARGE; // mm : largeur utile d'une face

/** Texte courant de l'affiche : police, corps, couleur, et au besoin interligne, graisse, marges. */
export function ts(
  corps: number,
  couleur: string,
  extra: Record<string, string | number> = {},
): Record<string, string | number> {
  return { fontFamily: SANS, fontSize: corps, color: couleur, ...extra };
}

/** Le téléphone de la maquette (pictogramme de la bande d'appel). */
function Combine({ taille, fond, trait }: { taille: number; fond: string; trait: string }) {
  return (
    <View
      style={{
        width: mm(taille),
        height: mm(taille),
        borderRadius: 99,
        backgroundColor: fond,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg viewBox="0 0 24 24" style={{ width: mm(taille * 0.6), height: mm(taille * 0.6) }}>
        <Path
          d="M5 4h3l1.6 4.2-2.1 1.3a11 11 0 0 0 5 5l1.3-2.1L18 14v3a2 2 0 0 1-2 2A14 14 0 0 1 3 6a2 2 0 0 1 2-2z"
          fill="none"
          stroke={trait}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

/**
 * Nom très long (au-delà de 40 caractères) : un mot à traits d'union est insécable pour le moteur PDF et sortait
 * du cartouche. On coupe, après un trait d'union ou une espace, en lignes de 22 caractères au plus.
 */
function nomEnLignes(nom: string): string {
  if (nom.length <= 40) return nom;
  const morceaux = nom.match(/[^\s-]+-|[^\s-]+\s*|\s+/g) ?? [nom];
  const lignes: string[] = [];
  let cour = "";
  for (const m of morceaux) {
    if (cour && (cour + m).trim().length > 22) {
      lignes.push(cour.trim());
      cour = "";
    }
    cour += m;
  }
  if (cour.trim()) lignes.push(cour.trim());
  return lignes.join("\n");
}

/**
 * La bande d'appel (recto et verso), version APPORTEUR : « Parlons-en : appelez [Prénom]. », sa photo et son nom,
 * son téléphone en grand, le QR de SA page. Ni bouton « Réserver un appel » ni adresse axion-ia.com/appel.
 */
export function BandeAppel({ m, fp, id }: { m: ModeleAffiche; fp: number; id: string }) {
  const W = mm(L + 2 * fp);
  const c = m.couleurs;
  const hauteur = 44 + fp;
  const nomLong = m.nomComplet.length > 24;
  const nomTresLong = m.nomComplet.length > 40;
  if (m.sansApporteur)
    return (
      <View style={{ width: W, height: mm(hauteur), flexShrink: 0 }}>
        <FondSombre w={W} h={mm(hauteur)} c={c} id={id} liseré={false} />
        <View
          style={{
            paddingHorizontal: mm(MARGE + fp),
            paddingBottom: mm(4 + fp),
            height: mm(hauteur),
            justifyContent: "center",
          }}
        >
          <Texte style={ts(17, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 1.05 })}>
            {t(APPEL_CLIENT.titre)}
            <Texte
              style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, color: c.corail }}
            >
              {t(APPEL_CLIENT.suite)}
            </Texte>
          </Texte>
          <Texte style={ts(9, K.ivoireDoux, { fontWeight: 500, marginTop: mm(2) })}>
            {t(APPEL.sans)}
          </Texte>
          <Texte style={ts(9, K.ivoireDoux, { fontWeight: 500, marginTop: mm(1) })}>
            {t(APPEL_CLIENT.adresse)}
          </Texte>
        </View>
      </View>
    );
  return (
    <View style={{ width: W, height: mm(hauteur), flexShrink: 0 }}>
      <FondSombre w={W} h={mm(hauteur)} c={c} id={id} liseré={false} />
      <View
        style={{
          flexDirection: "row",
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(2.6),
          paddingBottom: mm(6.5 + fp),
          alignItems: "center",
          justifyContent: "space-between",
          height: mm(hauteur),
        }}
      >
        <View style={{ width: mm(LARGEUR - 28 - 7) }}>
          <Texte style={ts(17, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 1.05 })}>
            {t(APPEL.titre)}
            <Texte
              style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, color: c.corail }}
            >
              {t(m.prenom ? `${APPEL.verbe}${m.prenom}.` : `${APPEL.verbe}votre contact.`)}
            </Texte>
          </Texte>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: mm(2.2),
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
                maxWidth: mm(m.telephone ? 62 : 100),
              }}
            >
              <Portrait m={m} />
              <View style={{ marginLeft: mm(3), flexShrink: 1 }}>
                <Texte style={ts(8, K.mochaAttenue)}>{t(LIBELLE_CONTACT)}</Texte>
                <Texte
                  style={ts(nomTresLong ? 8 : nomLong ? 11 : 13, "#ffffff", {
                    fontWeight: GRAS,
                    lineHeight: 1.1,
                  })}
                >
                  {t(nomEnLignes(m.nomComplet) || "Axion-IA.com")}
                </Texte>
              </View>
            </View>
            <View style={{ marginLeft: mm(6), flexShrink: 0 }}>
              {m.telephone ? (
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Combine taille={7} fond={c.clair} trait={K.encre} />
                  <Texte
                    style={ts(24, "#ffffff", {
                      fontWeight: GRAS,
                      letterSpacing: -0.25,
                      marginLeft: mm(2.6),
                    })}
                  >
                    {t(m.telephone)}
                  </Texte>
                </View>
              ) : null}
              <Texte
                style={ts(9, K.ivoireDoux, {
                  fontWeight: 500,
                  marginTop: mm(m.telephone ? 1.6 : 0),
                })}
              >
                {t(APPEL.sans)}
              </Texte>
            </View>
          </View>
        </View>
        {m.urlQr ? (
          <View style={{ alignItems: "center", width: mm(28) }}>
            <CarteQr url={m.urlQr} />
            <Texte
              style={ts(8, K.mochaAttenue, {
                fontWeight: 500,
                textAlign: "center",
                marginTop: mm(1.2),
                maxWidth: mm(28),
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

/** Le bandeau du recto : le matin, l'après-midi, le soir (fond or/anis de la palette). */
function BandeauJour({ c, fp }: { c: CouleursAffiche; fp: number }) {
  const parts = [0.95, 1.1, 1.75];
  return (
    <View
      style={{
        backgroundColor: c.clair,
        flexDirection: "row",
        paddingTop: mm(5 + fp),
        paddingBottom: mm(1),
        paddingHorizontal: mm(MARGE + fp),
        flexShrink: 0,
      }}
    >
      {BANDEAU_JOUR.map((b, i) => (
        <View
          key={b.titre}
          style={{
            flexGrow: parts[i] ?? 1,
            flexBasis: 0,
            paddingLeft: mm(i === 0 ? 0 : 4),
            paddingRight: mm(i === BANDEAU_JOUR.length - 1 ? 0 : 4),
            borderLeftWidth: i === 0 ? 0 : mm(0.5),
            borderLeftColor: "rgba(42,37,32,0.35)",
          }}
        >
          <Texte
            style={ts(8.2, K.brique, {
              fontWeight: GRAS,
              letterSpacing: 0.5,
              textTransform: "uppercase",
            })}
          >
            {t(b.titre)}
          </Texte>
          <Texte style={ts(9.2, K.encre, { fontWeight: 500, lineHeight: 1.22 })}>
            {t(b.texte)}
          </Texte>
          {b.suite ? (
            <Texte
              style={ts(8.8, K.encre, { fontWeight: GRAS, lineHeight: 1.22, marginTop: mm(0.4) })}
            >
              {t(b.suite)}
            </Texte>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Le cachet du recto : « Sinon, la journée est remboursée INTÉGRALEMENT.* », incliné de 8°. */
function Cachet({ c }: { c: CouleursAffiche }) {
  const d = mm(56);
  const r = mm(23.5);
  return (
    <View
      style={{
        position: "absolute",
        right: mm(12.5),
        top: mm(49.5),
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
      <Texte style={ts(15, K.encre, { fontWeight: GRAS })}>{t(CACHET[0])}</Texte>
      <Texte style={ts(12, K.encre, { fontWeight: GRAS, marginTop: mm(1.2) })}>
        {t(CACHET[1])}
      </Texte>
      <Texte
        style={{
          fontFamily: SERIF,
          fontStyle: "italic",
          fontWeight: 500,
          fontSize: 19,
          color: K.briqueFonce,
          marginTop: mm(0.8),
        }}
      >
        {t(CACHET[2])}
      </Texte>
      <Texte style={ts(10, K.encre, { fontWeight: GRAS, letterSpacing: 0.3, marginTop: mm(1) })}>
        {t(CACHET[3])}
        <Texte style={{ color: K.briqueFonce }}>{t("*")}</Texte>
      </Texte>
    </View>
  );
}

/** Une barre du graphique du héros : légende en haut, barre à l'échelle (1 490 / 10 000 = 14,9 %). */
function Legende({
  haut,
  grand,
  bas,
  couleurFleche,
}: {
  haut: string;
  grand: string;
  bas: string;
  couleurFleche?: string;
}) {
  return (
    <View style={{ marginBottom: mm(1.6) }}>
      <Texte style={ts(9, K.mochaAttenue, { fontWeight: 500, lineHeight: 1.15 })}>{t(haut)}</Texte>
      <View style={{ flexDirection: "row", alignItems: "center", marginVertical: mm(0.3) }}>
        <Texte style={ts(15, "#ffffff", { fontWeight: GRAS })}>{t(grand)}</Texte>
        {couleurFleche ? (
          <View style={{ marginLeft: mm(0.8) }}>
            <Svg viewBox="0 0 24 24" style={{ width: mm(4), height: mm(4) }}>
              <Path
                d="M12 19V5M6 11l6-6 6 6"
                fill="none"
                stroke={couleurFleche}
                strokeWidth={2.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        ) : null}
      </View>
      <Texte style={ts(9, K.mochaAttenue, { fontWeight: 500 })}>{t(bas)}</Texte>
    </View>
  );
}

function Recto({ m, fp }: { m: ModeleAffiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const c = m.couleurs;
  const hauteurHero = 95;
  const largeurVedette = LARGEUR;
  const hauteurVedette = 31.5;
  const bd = BRAS_DROIT;
  return (
    <>
      <BandeauJour c={c} fp={fp} />
      <View style={{ width: W, height: mm(hauteurHero), flexShrink: 0 }}>
        <FondSombre w={W} h={mm(hauteurHero)} c={c} id="hr" liseré />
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
            <View style={{ alignItems: "flex-end" }}>
              <Texte style={ts(15, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 1.1 })}>
                {t(ENTETE_RECTO.offre)}
              </Texte>
              <Texte style={ts(10, K.ivoireChaud, { fontWeight: GRAS, marginTop: mm(1) })}>
                {t(ENTETE_RECTO.cible)}
              </Texte>
              <Texte style={ts(8.6, K.mochaAttenue, { fontWeight: 500, marginTop: mm(0.8) })}>
                {t(ENTETE_RECTO.zone1)}
              </Texte>
              <Texte style={ts(8.6, K.mochaAttenue, { fontWeight: 500, marginTop: mm(0.8) })}>
                {t(ENTETE_RECTO.zone2)}
              </Texte>
            </View>
          </View>

          <View style={{ marginTop: mm(1) }}>
            <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
              <View style={{ marginRight: mm(3.5), paddingBottom: mm(0.2) }}>
                <Texte style={ts(36, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 0.9 })}>
                  {t(PROMESSE.au)}
                </Texte>
                <Texte style={ts(36, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 0.9 })}>
                  {t(PROMESSE.moins)}
                </Texte>
              </View>
              <Texte
                style={ts(80, "#ffffff", { fontWeight: GRAS, lineHeight: 0.85, letterSpacing: -4 })}
              >
                {t(PROMESSE.gainNombre)}
                <Texte style={{ fontSize: 54, letterSpacing: 0, color: c.clair }}>{t(" €")}</Texte>
              </Texte>
            </View>
            <Texte style={ts(27, K.ivoireChaud, { fontWeight: GRAS, marginTop: mm(2) })}>
              {t(PROMESSE.gains1)}
              <Texte
                style={{
                  fontFamily: SERIF,
                  fontStyle: "italic",
                  fontWeight: 500,
                  fontSize: 29,
                  color: c.corail,
                }}
              >
                {t(PROMESSE.gains2)}
              </Texte>
              {t(PROMESSE.gains3)}
              <Texte style={{ fontSize: 19, color: c.corail }}>{t("*")}</Texte>
            </Texte>
          </View>

          <View style={{ width: mm(124), marginTop: mm(2) }}>
            <Texte style={ts(12.5, "rgba(247,243,234,0.9)", { fontWeight: 500, lineHeight: 1.3 })}>
              <Gras couleur="#ffffff">{PROMESSE.plancherGras}</Gras>
              {t(PROMESSE.plancher)}
            </Texte>
          </View>

          <View
            style={{
              width: mm(124),
              marginTop: mm(8),
              flexDirection: "row",
              alignItems: "flex-end",
            }}
          >
            <View style={{ width: mm(71) }}>
              <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
                <View style={{ width: mm(36), marginRight: mm(6) }}>
                  <Legende haut="Vous payez" grand={PROMESSE.prix} bas={PROMESSE.prixBas} />
                  <View
                    style={{
                      height: mm(1.49),
                      backgroundColor: c.clair,
                      borderTopLeftRadius: mm(1.2),
                      borderTopRightRadius: mm(1.2),
                    }}
                  />
                </View>
                <View style={{ width: mm(29) }}>
                  <Legende
                    haut="au moins"
                    grand={PROMESSE.gain}
                    bas="identifiés par an"
                    couleurFleche={c.clair}
                  />
                  <View style={{ height: mm(10), width: mm(29) }}>
                    <FondVedette w={mm(29)} h={mm(10)} rayon={mm(1.2)} id="barre" />
                  </View>
                </View>
              </View>
              <View style={{ height: mm(0.5), backgroundColor: K.ivoireChaud }} />
            </View>
            <View style={{ marginLeft: mm(7), paddingBottom: mm(0.2), flex: 1 }}>
              <Texte style={ts(17, c.clair, { fontWeight: GRAS, lineHeight: 1.08 })}>
                {t(PROMESSE.chiffres)}
              </Texte>
              <Texte style={ts(9.5, K.ivoireDoux, { fontWeight: GRAS, marginTop: mm(2) })}>
                {t(PROMESSE.renvoi)}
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
          paddingTop: mm(2.8),
        }}
      >
        <Texte style={ts(17.5, K.texte, { fontWeight: GRAS, marginBottom: mm(1.8) })}>
          {t(TITRE_PILE.gras)}
          <Texte
            style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, color: K.brique }}
          >
            {t(TITRE_PILE.em)}
          </Texte>
        </Texte>

        {/* Le Bras droit IA : carte vedette pleine largeur */}
        <View
          style={{
            width: mm(largeurVedette),
            height: mm(hauteurVedette),
            flexDirection: "row",
            alignItems: "center",
            paddingVertical: mm(2.4),
            paddingLeft: mm(3.4),
            paddingRight: mm(4),
          }}
        >
          <FondVedette
            w={mm(largeurVedette)}
            h={mm(hauteurVedette)}
            rayon={mm(3.6)}
            id="bd"
            texte
          />
          <View
            style={{
              width: mm(13),
              height: mm(13),
              borderRadius: 99,
              backgroundColor: K.ivoireChaud,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Svg viewBox="0 0 24 24" style={{ width: mm(7), height: mm(7) }}>
              <Path
                d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"
                fill="none"
                stroke={K.brique}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path
                d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"
                fill="none"
                stroke={K.brique}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
          <View style={{ flex: 1, marginLeft: mm(3.6), marginRight: mm(3.6) }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Texte style={ts(18, K.ivoireChaud, { fontWeight: GRAS, lineHeight: 1 })}>
                {t(bd.titre)}
              </Texte>
              <View
                style={{
                  backgroundColor: c.clair,
                  borderRadius: mm(1.4),
                  paddingVertical: mm(0.6),
                  paddingHorizontal: mm(2.4),
                  marginLeft: mm(2.6),
                }}
              >
                <Texte style={ts(10.5, K.encre, { fontWeight: GRAS, letterSpacing: 0.6 })}>
                  {t(bd.badge)}
                </Texte>
              </View>
            </View>
            <Texte
              style={{
                fontFamily: SERIF,
                fontStyle: "italic",
                fontWeight: 500,
                fontSize: 11.5,
                lineHeight: 1.1,
                color: K.ivoireChaud,
                marginTop: mm(1),
              }}
            >
              {t(bd.sous)}
            </Texte>
            <Texte
              style={ts(8.8, K.ivoireChaud, {
                fontWeight: 500,
                lineHeight: 1.28,
                marginTop: mm(1.1),
              })}
            >
              {t(bd.p1)}
              <Gras couleur="#ffffff">{bd.pGras}</Gras>
              {t(bd.p2)}
            </Texte>
            <View style={{ flexDirection: "row", marginTop: mm(1.1) }}>
              {bd.postes.map((x) => (
                <View
                  key={x}
                  style={{
                    backgroundColor: "rgba(247,243,234,0.16)",
                    borderRadius: 99,
                    paddingVertical: mm(0.5),
                    paddingHorizontal: mm(2.4),
                    marginRight: mm(1.4),
                  }}
                >
                  <Texte style={ts(8, K.ivoireChaud, { fontWeight: GRAS })}>{t(x)}</Texte>
                </View>
              ))}
            </View>
          </View>
          <View
            style={{
              width: mm(43),
              alignSelf: "stretch",
              justifyContent: "center",
              borderLeftWidth: mm(0.3),
              borderLeftColor: "rgba(247,243,234,0.4)",
              paddingLeft: mm(3.6),
            }}
          >
            <Texte style={ts(8, K.ivoireDoux, { fontWeight: 500, lineHeight: 1.2 })}>
              {t(bd.valeurHaut)}
            </Texte>
            <Texte
              style={ts(21, "#ffffff", {
                fontWeight: GRAS,
                letterSpacing: -0.6,
                lineHeight: 1,
                marginVertical: mm(0.4),
              })}
            >
              {t(bd.valeur)}
            </Texte>
            <Texte style={ts(8, K.ivoireDoux, { fontWeight: 500, lineHeight: 1.2 })}>
              {t(bd.valeurBas)}
              <Texte style={{ color: "#ffffff", fontWeight: GRAS }}>{t(bd.etoiles)}</Texte>
            </Texte>
          </View>
        </View>

        {/* Les six gains (deux colonnes), puis « Tout cela, pour » */}
        <View style={{ flexGrow: 1, marginTop: mm(2), justifyContent: "space-between" }}>
          {[0, 2, 4].map((i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                flexGrow: 1,
                marginBottom: mm(2),
              }}
            >
              {GAINS_RECTO.slice(i, i + 2).map((g) => (
                <TuileGain key={g.titre} g={g} />
              ))}
            </View>
          ))}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: K.mocha,
              borderRadius: mm(3.6),
              paddingVertical: mm(1.8),
              paddingHorizontal: mm(4),
              flexShrink: 0,
            }}
          >
            <View>
              <Texte style={ts(8.5, K.mochaAttenue, { fontWeight: GRAS, lineHeight: 1.1 })}>
                {t(TOTAL_PILE.lbl)}
              </Texte>
              <Texte style={ts(12, K.ivoireChaud, { fontWeight: GRAS, marginTop: mm(0.3) })}>
                <Texte style={{ fontSize: 15, color: c.clair }}>{t(TOTAL_PILE.prix)}</Texte>
                {t(TOTAL_PILE.fin)}
              </Texte>
            </View>
            <View style={{ marginLeft: mm(8), flex: 1 }}>
              <Texte style={ts(8, K.ivoireDoux, { fontWeight: 500, lineHeight: 1.2 })}>
                {t(TOTAL_PILE.pers)}
              </Texte>
              <Texte
                style={ts(8.6, "#ffffff", {
                  fontWeight: GRAS,
                  lineHeight: 1.2,
                  marginTop: mm(0.7),
                })}
              >
                {t(TOTAL_PILE.pire)}
                {t(TOTAL_PILE.etoile)}
                {t(TOTAL_PILE.mieux)}
              </Texte>
            </View>
          </View>
        </View>

        <Texte
          style={ts(8, K.texteDoux, {
            lineHeight: 1.3,
            paddingTop: mm(1.6),
            paddingBottom: mm(0.7),
          })}
        >
          <Gras couleur={K.texte}>{MENTION_RECTO.gras1}</Gras>
          {t(MENTION_RECTO.corps1)}
          <Gras couleur={K.texte}>{MENTION_RECTO.gras2}</Gras>
          {t(MENTION_RECTO.corps2)}
          <Gras couleur={K.texte}>{MENTION_RECTO.gras3}</Gras>
          {t(MENTION_RECTO.corps3)}
        </Texte>
      </View>
      <BandeAppel m={m} fp={fp} id="ar" />
    </>
  );
}

/** Une tuile de la pile des gains : coche, titre, texte, et la valeur à droite. */
function TuileGain({ g }: { g: (typeof GAINS_RECTO)[number] }) {
  return (
    <View
      style={{
        width: mm((LARGEUR - 2) / 2),
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#ffffff",
        borderLeftWidth: mm(1.3),
        borderLeftColor: "#f26a1b",
        borderRadius: mm(3.6),
        paddingVertical: mm(1.5),
        paddingLeft: mm(2.4),
        paddingRight: mm(2.8),
      }}
    >
      <View
        style={{
          width: mm(8.6),
          height: mm(8.6),
          borderRadius: 99,
          backgroundColor: K.brique,
          alignItems: "center",
          justifyContent: "center",
          marginRight: mm(2.2),
        }}
      >
        <Coche taille={5.2} />
      </View>
      <View style={{ flex: 1 }}>
        <Texte style={ts(10.5, K.texte, { fontWeight: GRAS, lineHeight: 1.12 })}>
          {t(g.titre)}
        </Texte>
        <Texte style={ts(8.6, K.texteDoux, { lineHeight: 1.25, marginTop: mm(0.6) })}>
          {t(g.texte)}
          {g.gras ? <Gras couleur={K.texte}>{g.gras}</Gras> : null}
          {g.etoiles ? <Texte style={{ fontWeight: GRAS }}>{t(g.etoiles)}</Texte> : null}
        </Texte>
      </View>
      <View
        style={{
          width: mm(19),
          alignSelf: "stretch",
          justifyContent: "center",
          alignItems: "flex-end",
          marginLeft: mm(2.2),
          paddingLeft: mm(2.4),
          borderLeftWidth: 0.85,
          borderLeftStyle: "dashed",
          borderLeftColor: K.filet,
        }}
      >
        {g.val.haut ? (
          <Texte
            style={ts(8, K.texteDoux, { fontWeight: 500, lineHeight: 1.15, textAlign: "right" })}
          >
            {t(g.val.haut)}
          </Texte>
        ) : null}
        <Texte
          style={ts(11, K.briqueFonce, {
            fontWeight: GRAS,
            lineHeight: 1.15,
            letterSpacing: -0.1,
            textAlign: "right",
          })}
        >
          {t(g.val.grand)}
        </Texte>
        {g.val.bas ? (
          <Texte
            style={ts(8, K.texteDoux, { fontWeight: 500, lineHeight: 1.15, textAlign: "right" })}
          >
            {t(g.val.bas)}
          </Texte>
        ) : null}
      </View>
    </View>
  );
}

function TitreSection({
  children,
  bord = K.filet,
  fin,
}: {
  children: React.ReactNode;
  bord?: string;
  fin?: string;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(1.3) }}>
      <Texte style={ts(12, K.texte, { fontWeight: GRAS })}>{children}</Texte>
      <View style={{ flex: 1, height: 0.85, backgroundColor: bord, marginLeft: mm(2.5) }} />
      {fin ? (
        <Texte style={ts(8.8, K.texteDoux, { fontWeight: GRAS, marginLeft: mm(2.5) })}>
          {t(fin)}
        </Texte>
      ) : null}
    </View>
  );
}

function Italique({ children, couleur = K.brique }: { children: string; couleur?: string }) {
  return (
    <Texte style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, color: couleur }}>
      {t(children)}
    </Texte>
  );
}

function Verso({ m, fp }: { m: ModeleAffiche; fp: number }) {
  const c = m.couleurs;
  const tab = TABLEAU_VERSO;
  const cartes = CARTES_VERSO;
  const colonnes = [27, 71, LARGEUR - 8 - 27 - 71];
  return (
    <>
      <View style={{ paddingTop: mm(10 + fp), paddingHorizontal: mm(MARGE + fp), flexShrink: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Logo hauteur={11} />
          <View style={{ marginLeft: mm(7), flex: 1 }}>
            <Texte style={ts(9, K.texteDoux, { fontWeight: 500, marginBottom: mm(1.2) })}>
              <Gras couleur={K.brique}>{ENTETE_VERSO.sur1}</Gras>
              {t(ENTETE_VERSO.sur2)}
            </Texte>
            <Texte style={ts(17, K.texte, { fontWeight: GRAS, lineHeight: 1.14 })}>
              {t(ENTETE_VERSO.titre1)}
              <Italique>{ENTETE_VERSO.titre2}</Italique>
              {t(ENTETE_VERSO.titre3)}
              <Texte style={{ fontFamily: SANS, color: K.brique }}>{t("*")}</Texte>
            </Texte>
            {/* Deux paragraphes, pas un « \n » : le saut de ligne d'un Text mixte sortait en Helvetica non incorporée. */}
            <Texte style={ts(17, K.brique, { fontWeight: GRAS, lineHeight: 1.14 })}>
              {t(ENTETE_VERSO.titre4)}
              {t("*")}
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
            <Texte style={ts(12, K.brique, { fontWeight: GRAS, lineHeight: 1.15 })}>
              {t(EXEMPLE_VERSO.titre)}
            </Texte>
            <Texte style={ts(10, K.texte, { fontWeight: GRAS })}>{t(EXEMPLE_VERSO.sous)}</Texte>
          </View>
          <View style={{ flex: 1 }}>
            <Texte style={ts(10, K.texte, { fontWeight: 500, lineHeight: 1.3 })}>
              <Gras>{EXEMPLE_VERSO.gras1}</Gras>
              {t(EXEMPLE_VERSO.corps)}
              <Gras>{EXEMPLE_VERSO.gras2}</Gras>
            </Texte>
            <Texte style={ts(8.8, K.texteDoux, { lineHeight: 1.28, marginTop: mm(0.8) })}>
              {t(EXEMPLE_VERSO.pied)}
            </Texte>
          </View>
        </View>

        {/* Frise */}
        <View>
          <TitreSection fin={TITRE_FRISE.cap}>
            {t(TITRE_FRISE.gras)}
            <Italique>{TITRE_FRISE.em}</Italique>
          </TitreSection>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {ETAPES_VERSO.map((e, i) => (
              <View
                key={e.titre}
                style={{
                  width: mm((LARGEUR - 4 * 2.6) / 5),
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
                    <Texte style={ts(10, "#ffffff", { fontWeight: GRAS })}>{String(i + 1)}</Texte>
                  </View>
                  <Texte style={ts(9.2, K.texte, { fontWeight: GRAS, lineHeight: 1.12, flex: 1 })}>
                    {t(e.titre)}
                  </Texte>
                </View>
                <Texte
                  style={ts(8.5, K.texteDoux, {
                    fontWeight: 500,
                    lineHeight: 1.26,
                    marginTop: mm(1.2),
                  })}
                >
                  {t(e.texte)}
                </Texte>
              </View>
            ))}
          </View>
        </View>

        {/* Le soir / chaque jour : tableau par poste */}
        <View
          style={{
            backgroundColor: K.sable,
            borderRadius: mm(4),
            paddingVertical: mm(3),
            paddingHorizontal: mm(4),
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(1.3) }}>
            <Texte style={ts(12, K.texte, { fontWeight: GRAS })}>
              {t(tab.titre1)}
              <Italique>{tab.titre2}</Italique>
              {t(tab.titre3)}
            </Texte>
            <View
              style={{
                flex: 1,
                height: 0.85,
                backgroundColor: K.sableFonce,
                marginHorizontal: mm(2.5),
              }}
            />
            <View
              style={{
                backgroundColor: c.clair,
                borderRadius: mm(1.4),
                paddingVertical: mm(0.4),
                paddingHorizontal: mm(2),
              }}
            >
              <Texte style={ts(8, K.encre, { fontWeight: GRAS, letterSpacing: 0.5 })}>
                {t(tab.badge)}
              </Texte>
            </View>
          </View>
          <View
            style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: K.sableFonce }}
          >
            {tab.entetes.map((h, k) => (
              <Texte
                key={h}
                style={ts(8, K.briqueFonce, {
                  fontWeight: GRAS,
                  width: mm(colonnes[k] ?? 0),
                  paddingBottom: mm(1),
                  paddingRight: mm(2),
                })}
              >
                {t(h)}
              </Texte>
            ))}
          </View>
          {tab.lignes.map((ligne, r) => (
            <View
              key={ligne[0]}
              wrap={false}
              style={{
                flexDirection: "row",
                borderBottomWidth: r === tab.lignes.length - 1 ? 0 : 0.7,
                borderBottomColor: K.sableFonce,
                paddingVertical: mm(0.9),
              }}
            >
              {ligne.map((cellule, k) => (
                <Texte
                  key={cellule}
                  style={ts(8.6, k === 2 ? K.texte : k === 0 ? K.texte : K.texteDoux, {
                    fontWeight: k === 1 ? 400 : GRAS,
                    lineHeight: 1.22,
                    width: mm(colonnes[k] ?? 0),
                    paddingRight: mm(2),
                  })}
                >
                  {t(cellule)}
                </Texte>
              ))}
            </View>
          ))}
        </View>

        {/* Remboursement et déduction */}
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <View
            style={{
              width: mm((LARGEUR - 4) / 2),
              backgroundColor: K.peche,
              borderWidth: 1.3,
              borderColor: K.brique,
              borderRadius: mm(4),
              paddingVertical: mm(2.6),
              paddingHorizontal: mm(4),
              justifyContent: "space-between",
            }}
          >
            <View>
              <Texte style={ts(12.5, K.texte, { fontWeight: GRAS, marginBottom: mm(1.6) })}>
                {t(cartes.rembTitre1)}
                <Italique>{cartes.rembTitre2}</Italique>
              </Texte>
              <Texte style={ts(8.6, K.texte, { lineHeight: 1.26 })}>
                {t(cartes.remb1)}
                <Gras>{cartes.rembGras}</Gras>
                {t(cartes.rembEtoile)}
              </Texte>
            </View>
            <Texte style={ts(8.8, K.texteDoux, { fontWeight: 500, marginTop: mm(1.2) })}>
              {t(cartes.signe)}
            </Texte>
          </View>
          <View
            style={{
              width: mm((LARGEUR - 4) / 2),
              backgroundColor: c.clair,
              borderRadius: mm(4),
              paddingVertical: mm(2.6),
              paddingHorizontal: mm(4),
              justifyContent: "space-between",
            }}
          >
            <Texte style={ts(10.5, K.encre, { fontWeight: GRAS, lineHeight: 1.22 })}>
              {t(cartes.dedTitre1)}
              {t(cartes.dedPrix)}
              {t(cartes.dedTitre2)}
              {t(cartes.dedEtoiles)}
              <Texte style={{ fontWeight: 500, fontSize: 9.5 }}>{t(cartes.dedPour)}</Texte>
            </Texte>
            <Texte
              style={ts(11, K.encre, {
                fontWeight: GRAS,
                marginTop: mm(2.4),
                paddingTop: mm(1.4),
                borderTopWidth: 0.85,
                borderTopColor: "rgba(20,16,14,0.35)",
              })}
            >
              {t(cartes.prixTtc)}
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
                  width: mm((LARGEUR - 3 * 2.6) / 4),
                  backgroundColor: K.papier,
                  borderWidth: 0.85,
                  borderColor: K.filet,
                  borderRadius: mm(3.4),
                  paddingVertical: mm(1.6),
                  paddingHorizontal: mm(3),
                }}
              >
                <Texte
                  style={ts(8.8, K.briqueFonce, {
                    fontWeight: GRAS,
                    lineHeight: 1.2,
                    marginBottom: mm(1.2),
                  })}
                >
                  {t(q.question)}
                </Texte>
                <Texte style={ts(8.3, K.texteDoux, { lineHeight: 1.27 })}>
                  {t(q.texte)}
                  {q.gras ? <Gras couleur={K.texte}>{q.gras}</Gras> : null}
                  {q.etoiles ? <Texte style={{ fontWeight: GRAS }}>{t(q.etoiles)}</Texte> : null}
                  {q.fin ? t(q.fin) : null}
                </Texte>
              </View>
            ))}
          </View>
        </View>

        {/* AI Act (art. 4) */}
        <View
          style={{
            backgroundColor: K.papier,
            borderLeftWidth: mm(1.2),
            borderLeftColor: K.brique,
            borderTopRightRadius: mm(2.4),
            borderBottomRightRadius: mm(2.4),
            paddingVertical: mm(1.6),
            paddingHorizontal: mm(3),
          }}
        >
          <Texte style={ts(8.4, K.texte, { fontWeight: 500, lineHeight: 1.3 })}>
            {t(AI_ACT_VERSO.a1)}
            <Gras>{AI_ACT_VERSO.a2}</Gras>
            {t(AI_ACT_VERSO.a3)}
          </Texte>
        </View>

        <Texte style={ts(8, K.texteDoux, { lineHeight: 1.3 })}>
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
