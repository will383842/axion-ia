// S02 « Tous nos services en une page » : la page dessinée comme sa maquette validée par Will
// (`docs/maquettes-reference/fiches/S02-services.html`). Chaque cote ci-dessous est celle de la maquette, en mm,
// mesurée sur le bord FINI ; `fp` (fond perdu) décale tout et prolonge seulement les fonds jusqu'au bord de la page.
// Écarts connus avec la maquette : pas d'ombres portées (pastilles du hero, tuiles, QR) ni de motif de points
// dans le hero : react-pdf ne les rend pas ; le pied est celui de la charte (statut + qui fait quoi), plus haut.

import {
  ClipPath,
  Circle,
  Defs,
  Ellipse,
  Font,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { existsSync } from "node:fs";
import { join } from "node:path";
import QRCode from "qrcode";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import {
  C,
  ENCRE_QR,
  F,
  GRAS,
  H,
  HAUTEUR_PIED,
  ICONES,
  L,
  Logo,
  MARGE,
  Pied,
  SILENCE_QR_MM,
  geometrieQr,
  mm,
  themeMaquette,
  ContactAxion,
} from "../fiche-pdf-primitives";
import type { ModeleFiche } from "../modele-fiche";
import type { PageSurMesure } from "./types";

// Manrope 800 (ExtraBold) : la maquette compose ses titres en 800 serré ; la graisse « bold » n'est que du 700.
const XB = "ManropeXB";
const DOSSIER_POLICES = join(process.cwd(), "public", "fonts");
const FICHIER_XB = ["Manrope-ExtraBold.ttf", "Manrope-Bold.ttf"]
  .map((f) => join(DOSSIER_POLICES, f))
  .find((f) => existsSync(f));
// Jamais de césure dans ces textes courts (« con-férences », « en-treprise » : la maquette passe à la ligne entre les mots).
Font.registerHyphenationCallback((mot) => [mot]);
if (FICHIER_XB) Font.register({ family: XB, fonts: [{ src: FICHIER_XB, fontWeight: "normal" }] });
const SANS_XB = FICHIER_XB ? XB : F.sans;

const MIEL_TRAIT = "#f2c867"; // cercle du hero, rgba(242,200,103) de la maquette
const MOYEN = 500 as const;
const EM = (pt: number, k: number): number => pt * k; // interlettrage en « em » de la maquette

// Cotes de la maquette (mm, bord fini).
const Y_HERO = 90.8;
const Y_VEDETTE = 94.8;
const H_VEDETTE = 26.4;
const Y_BANDE = 125.2;
const H_BANDE = 81.2;
const Y_TUILE = 130.9;
const H_TUILES = [28.4, 35.2] as const;
const Y_DIAG = 210.4;
const H_DIAG = 21.2;
const H_CONTACT = 46;
const Y_CONTACT = H - HAUTEUR_PIED - H_CONTACT; // 235
const L_BLOC = L - 2 * MARGE; // 182

const TUILES_STYLE = [
  {
    fond: "#ffffff",
    texte: C.texte,
    rond: C.encre,
    rondTexte: C.miel,
    dv: C.encre,
    dvTexte: C.ivoireClair,
  },
  {
    fond: C.mocha,
    texte: C.ivoireClair,
    rond: C.safran,
    rondTexte: C.encre,
    dv: C.safran,
    dvTexte: C.encre,
  },
  {
    fond: C.miel,
    texte: C.texte,
    rond: C.encre,
    rondTexte: C.miel,
    dv: C.encre,
    dvTexte: C.ivoireClair,
  },
  {
    fond: "#ffffff",
    texte: C.texte,
    rond: C.encre,
    rondTexte: C.miel,
    dv: C.encre,
    dvTexte: C.ivoireClair,
  },
] as const;

/** Un bloc posé en absolu : coordonnées du bord FINI, décalées du fond perdu. */
const pose = (fp: number, x: number, y: number, w?: number, h?: number) =>
  ({
    position: "absolute",
    left: mm(x + fp),
    top: mm(y + fp),
    ...(w === undefined ? {} : { width: mm(w) }),
    ...(h === undefined ? {} : { height: mm(h) }),
  }) as const;

/** Rectangle à coins arrondis en tracé (le `rx` d'un clip n'est pas pris en compte). */
function rectArrondi(w: number, h: number, r: number): string {
  return `M ${r} 0 L ${w - r} 0 A ${r} ${r} 0 0 1 ${w} ${r} L ${w} ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} L ${r} ${h} A ${r} ${r} 0 0 1 0 ${h - r} L 0 ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
}

function Fond({ fp }: { fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(Y_HERO + fp);
  // 160° CSS : le dégradé descend en biais ; vecteur centré sur le hero, longueur |W sin| + |H cos|.
  const cx = W / 2;
  const cy = HH / 2;
  const longueur =
    W * Math.sin((160 * Math.PI) / 180) + HH * Math.abs(Math.cos((160 * Math.PI) / 180));
  const dx = (Math.sin((160 * Math.PI) / 180) * longueur) / 2;
  const dy = (-Math.cos((160 * Math.PI) / 180) * longueur) / 2;
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
    >
      <Defs>
        <LinearGradient
          id="s02hero"
          gradientUnits="userSpaceOnUse"
          x1={cx - dx}
          y1={cy - dy}
          x2={cx + dx}
          y2={cy + dy}
        >
          <Stop offset="0" stopColor={C.encre} />
          <Stop offset="1" stopColor={C.mocha} />
        </LinearGradient>
        <RadialGradient id="s02coin1" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={C.brique} stopOpacity={0.8} />
          <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="s02coin2" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={C.brique} stopOpacity={0.9} />
          <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
        </RadialGradient>
        <ClipPath id="s02clipHero">
          <Rect x={0} y={0} width={W} height={HH} />
        </ClipPath>
      </Defs>
      <Rect x={0} y={0} width={W} height={HH} fill="url(#s02hero)" />
      {/* radial-gradient(120mm 80mm …, brique, transparent 70%) : ellipse de 84 × 56 mm dans chaque coin */}
      <Ellipse
        cx={0}
        cy={HH}
        rx={mm(84)}
        ry={mm(56)}
        fill="url(#s02coin1)"
        clipPath="url(#s02clipHero)"
      />
      <Ellipse
        cx={W}
        cy={0}
        rx={mm(84)}
        ry={mm(56)}
        fill="url(#s02coin2)"
        clipPath="url(#s02clipHero)"
      />
      <Circle
        cx={mm(186 + fp)}
        cy={mm(20 + fp)}
        r={mm(44.5)}
        fill="none"
        stroke={MIEL_TRAIT}
        strokeOpacity={0.55}
        strokeWidth={mm(3)}
        clipPath="url(#s02clipHero)"
      />
    </Svg>
  );
}

function Titre({ m, fp }: { m: ModeleFiche; fp: number }) {
  const { hero } = m.textes;
  return (
    <View style={pose(fp, MARGE, 23, 140)}>
      <Text
        style={{
          fontFamily: SANS_XB,
          fontSize: 40,
          lineHeight: 1.02,
          letterSpacing: EM(40, -0.045),
          color: C.ivoireClair,
        }}
      >
        {txt(hero.avant.trimEnd())}
      </Text>
      <View style={{ alignSelf: "flex-start", marginTop: mm(1.5) }}>
        <Text
          style={{
            fontFamily: F.serif,
            fontStyle: "italic",
            fontSize: 40,
            lineHeight: 1.02,
            letterSpacing: EM(40, -0.01),
            color: C.miel,
          }}
        >
          {txt(hero.accent)}
        </Text>
        {/* le « coup de pinceau » : même tracé que la maquette, étiré sous le mot */}
        <Svg
          viewBox="0 0 100 12"
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            left: "-2%",
            width: "104%",
            bottom: mm(-1.3),
            height: mm(3.2),
          }}
        >
          <Path
            d="M2 9 C 25 2, 62 1, 98 6"
            fill="none"
            stroke={C.braise}
            strokeWidth={3.4}
            strokeLinecap="round"
          />
        </Svg>
      </View>
    </View>
  );
}

function Pastilles({ m, fp }: { m: ModeleFiche; fp: number }) {
  const fonds = [C.safran, C.miel, C.mandarine];
  const rot = ["-1.5deg", "1deg", "-0.5deg"];
  return (
    <View style={{ ...pose(fp, MARGE, 72.8), flexDirection: "row" }}>
      {m.textes.hero.pastilles.map((p, i) => (
        <View
          key={i}
          style={{
            backgroundColor: fonds[i % 3] ?? C.safran,
            borderRadius: 99,
            paddingVertical: mm(1.4),
            paddingHorizontal: mm(3.4),
            marginRight: mm(2),
            transform: `rotate(${rot[i % 3]})`,
          }}
        >
          <Text style={{ fontFamily: SANS_XB, fontSize: 11.5, lineHeight: 1.4, color: C.encre }}>
            {txt(p)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** L'arche « IA » : coupée au bas du hero (la maquette la rogne), liseré ivoire sur trois côtés. */
function Arche({ texte, fp }: { texte: string; fp: number }) {
  if (!texte) return null;
  const w = 42;
  const hTot = 56;
  const visible = hTot - 10; // 10 mm dépassent du hero
  const W = mm(w);
  const HT = mm(hTot);
  const r = W / 2;
  const b = mm(0.5); // le liseré de 1 mm est DANS la boîte
  const ri = r - b;
  const contour = `M ${b} ${HT} L ${b} ${r} A ${ri} ${ri} 0 0 1 ${W - b} ${r} L ${W - b} ${HT}`;
  return (
    <View style={pose(fp, L - MARGE - w, Y_HERO - visible, w, visible)}>
      <Svg
        viewBox={`0 0 ${W} ${mm(visible)}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: mm(visible) }}
      >
        <Defs>
          <LinearGradient id="s02arche" x1="0.371" y1="-0.05" x2="0.629" y2="1.05">
            <Stop offset="0" stopColor={C.corail} />
            <Stop offset="1" stopColor={C.brique} />
          </LinearGradient>
          <ClipPath id="s02clipArche">
            <Rect x={0} y={0} width={W} height={mm(visible)} />
          </ClipPath>
        </Defs>
        <Path d={`${contour} Z`} fill="url(#s02arche)" clipPath="url(#s02clipArche)" />
        <Path
          d={contour}
          fill="none"
          stroke={C.ivoireClair}
          strokeWidth={mm(1)}
          clipPath="url(#s02clipArche)"
        />
      </Svg>
      <Text
        style={{
          position: "absolute",
          left: 0,
          width: W,
          top: mm(7),
          fontFamily: F.serif,
          fontStyle: "italic",
          fontSize: 56,
          lineHeight: 1,
          textAlign: "center",
          color: C.encre,
        }}
      >
        {txt(texte)}
      </Text>
    </View>
  );
}

function Hero({ m, fp }: { m: ModeleFiche; fp: number }) {
  const { hero } = m.textes;
  const W = mm(L + 2 * fp);
  return (
    <>
      <Fond fp={fp} />
      {m.couleurs.liseré ? (
        <View
          style={{
            position: "absolute",
            left: 0,
            top: mm(Y_HERO + fp - 2),
            width: W,
            height: mm(2),
            backgroundColor: m.couleurs.liseré,
          }}
        />
      ) : null}
      <View style={pose(fp, MARGE, 8)}>
        <Logo hauteur={14} />
      </View>
      <Titre m={m} fp={fp} />
      <Text
        style={{
          ...pose(fp, MARGE, 57.3, 137),
          fontFamily: F.sans,
          fontWeight: GRAS,
          fontSize: 13,
          lineHeight: 1.25,
          color: C.ivoireClair,
        }}
      >
        {txt(hero.chapo)}
      </Text>
      <Pastilles m={m} fp={fp} />
      <Arche texte={hero.arche} fp={fp} />
    </>
  );
}

function Vedette({ m, fp }: { m: ModeleFiche; fp: number }) {
  const b = m.textes.avant.find((x) => x.type === "vedette");
  if (!b || b.type !== "vedette") return null;
  const W = mm(L_BLOC);
  const HH = mm(H_VEDETTE);
  return (
    <View style={{ ...pose(fp, MARGE, Y_VEDETTE, L_BLOC, H_VEDETTE), transform: "rotate(0.6deg)" }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="s02clipVedette">
            <Path d={rectArrondi(W, HH, mm(7))} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} rx={mm(7)} fill={C.brique} />
        <Circle
          cx={mm(170)}
          cy={mm(20.4)}
          r={mm(22)}
          fill={C.safran}
          clipPath="url(#s02clipVedette)"
        />
      </Svg>
      <View style={{ position: "absolute", left: mm(7), top: mm(4), width: mm(115.5) }}>
        <Text
          style={{
            fontFamily: SANS_XB,
            fontSize: 17,
            lineHeight: 1.05,
            letterSpacing: EM(17, -0.03),
            color: C.papier,
          }}
        >
          {txt(b.titre)}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              letterSpacing: EM(17, -0.01),
              color: C.miel,
            }}
          >
            {txt(b.accent)}
          </Text>
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: MOYEN,
            fontSize: 10.5,
            lineHeight: 1.4,
            color: C.papier,
            marginTop: mm(1.5),
          }}
        >
          {txt(b.texte)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(7),
          top: mm(2.75),
          backgroundColor: C.encre,
          borderRadius: mm(5),
          paddingVertical: mm(3),
          paddingHorizontal: mm(5),
          alignItems: "center",
          transform: "rotate(2deg)",
        }}
      >
        <Text
          style={{
            fontFamily: SANS_XB,
            fontSize: 23,
            lineHeight: 1,
            letterSpacing: EM(23, -0.04),
            color: C.miel,
          }}
        >
          {txt(b.prix)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            lineHeight: 1.4,
            color: C.ivoireClair,
            marginTop: mm(1.5),
          }}
        >
          {txt(b.prixSous)}
        </Text>
      </View>
    </View>
  );
}

function Tuiles({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(H_BANDE);
  const biais = mm(3);
  const points = `0,0 ${W},${biais} ${W},${HH} 0,${HH - biais}`;
  const largeur = (L_BLOC - 4) / 2; // 89 mm
  const troisieme = m.cle === "neutre" ? C.miel : m.couleurs.carteDouce;
  return (
    <>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ ...pose(0, 0, 0), top: mm(Y_BANDE + fp), left: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="s02clipBande">
            <Polygon points={points} />
          </ClipPath>
        </Defs>
        <Polygon points={points} fill={C.safran} />
        <Circle
          cx={mm(199 + fp)}
          cy={mm(9)}
          r={mm(23)}
          fill={C.braise}
          fillOpacity={0.9}
          clipPath="url(#s02clipBande)"
        />
      </Svg>
      {m.textes.cartes.slice(0, 4).map((c, i) => {
        const s = TUILES_STYLE[i] ?? TUILES_STYLE[0];
        const fond = i === 2 ? troisieme : s.fond;
        const rangee = Math.floor(i / 2);
        const haut = rangee === 0 ? Y_TUILE : Y_TUILE + H_TUILES[0] + 4;
        const x = MARGE + (i % 2) * (largeur + 4);
        return (
          <View
            key={c.numero}
            style={{
              ...pose(fp, x, haut, largeur, H_TUILES[rangee] ?? 28.4),
              backgroundColor: fond,
              borderRadius: mm(6),
              paddingVertical: mm(4),
              paddingHorizontal: mm(5),
              flexDirection: "row",
            }}
          >
            <View
              style={{
                width: mm(11),
                height: mm(11),
                borderRadius: 99,
                backgroundColor: s.rond,
                alignItems: "center",
                justifyContent: "center",
                marginRight: mm(3.5),
              }}
            >
              <Text
                style={{ fontFamily: SANS_XB, fontSize: 14, lineHeight: 1, color: s.rondTexte }}
              >
                {c.numero}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: SANS_XB,
                  fontSize: 15,
                  lineHeight: 1.4,
                  letterSpacing: EM(15, -0.02),
                  color: s.texte,
                  marginBottom: mm(1),
                }}
              >
                {txt(c.titre)}
              </Text>
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: MOYEN,
                  fontSize: 11.5,
                  lineHeight: 1.4,
                  color: s.texte,
                }}
              >
                {txt(c.texte)}
              </Text>
              {c.pastille ? (
                <View
                  style={{
                    alignSelf: "flex-start",
                    marginTop: mm(1.5),
                    backgroundColor: s.dv,
                    borderRadius: 99,
                    paddingVertical: mm(0.3),
                    paddingHorizontal: mm(3),
                  }}
                >
                  <Text
                    style={{
                      fontFamily: F.sans,
                      fontWeight: GRAS,
                      fontSize: 10.5,
                      lineHeight: 1.4,
                      color: s.dvTexte,
                    }}
                  >
                    {txt(c.pastille)}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </>
  );
}

function Diagnostic({ m, fp }: { m: ModeleFiche; fp: number }) {
  const a = m.textes.appel;
  if (!a) return null;
  const accent = m.cle === "neutre" ? C.briqueFoncee : m.couleurs.accent;
  return (
    <View
      style={{
        ...pose(fp, MARGE, Y_DIAG, L_BLOC, H_DIAG),
        backgroundColor: C.miel,
        borderRadius: mm(7),
        paddingHorizontal: mm(8),
        flexDirection: "row",
        alignItems: "center",
        transform: "rotate(-0.6deg)",
      }}
    >
      <View style={{ alignItems: "center", marginRight: mm(6) }}>
        <Text
          style={{
            fontFamily: SANS_XB,
            fontSize: 30,
            lineHeight: 1,
            letterSpacing: EM(30, -0.05),
            color: accent,
          }}
        >
          {txt(a.grand)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            lineHeight: 1,
            color: C.encre,
          }}
        >
          {txt(a.sous)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: SANS_XB,
            fontSize: 17,
            lineHeight: 1.05,
            letterSpacing: EM(17, -0.03),
            color: C.encre,
          }}
        >
          {txt(a.titre)}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              letterSpacing: EM(17, -0.01),
              color: accent,
            }}
          >
            {txt(a.accent)}
          </Text>
          {a.fin ? txt(a.fin) : ""}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: MOYEN,
            fontSize: 10.5,
            lineHeight: 1.4,
            color: C.encre,
            marginTop: mm(1.5),
          }}
        >
          {txt(a.texte)}
        </Text>
      </View>
    </View>
  );
}

/** Le QR de la maquette : sur un carré blanc aux coins arrondis, modules élargis (≥ 0,4 mm, marge ≥ 3,5 mm). */
function QrArrondi({ url, cote }: { url: string; cote: number }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const calme = SILENCE_QR_MM;
  const pas = (cote - 2 * calme) / n;
  const rects: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let debut = -1;
    for (let x = 0; x <= n; x++) {
      const noir = x < n && qr.modules.get(x, y) === 1;
      if (noir && debut < 0) debut = x;
      if (!noir && debut >= 0) {
        rects.push({ x: debut, y, w: x - debut });
        debut = -1;
      }
    }
  }
  const c = mm(cote);
  return (
    <Svg viewBox={`0 0 ${c} ${c}`} style={{ width: c, height: c }}>
      <Rect x={0} y={0} width={c} height={c} rx={mm(4.5)} fill="#ffffff" />
      {rects.map((r, i) => (
        <Rect
          key={i}
          x={mm(calme + r.x * pas)}
          y={mm(calme + r.y * pas)}
          width={mm(r.w * pas)}
          height={mm(pas)}
          fill={ENCRE_QR}
        />
      ))}
    </Svg>
  );
}

function Contact({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(H_CONTACT);
  const t = themeMaquette(m);
  if (m.sansApporteur)
    return (
      <View
        style={{ position: "absolute", left: 0, top: mm(Y_CONTACT + fp), width: W, height: HH }}
      >
        <ContactAxion
          fp={fp}
          hauteur={H_CONTACT}
          fond={t.contactFond}
          disque={t.contactDisque}
          idClip="s02clipContactAxion"
        />
      </View>
    );
  const long = m.nomLignes.length > 1 || m.email.lignes.length > 1;
  const cote = Math.max(31.2, geometrieQr(m.urlQr).cote);
  const blanc = C.papier;
  const pastille = (icone: keyof typeof ICONES) => (
    <View
      style={{
        width: mm(7),
        height: mm(7),
        borderRadius: 99,
        backgroundColor: m.couleurs.pastille,
        marginRight: mm(2.5),
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg viewBox="0 0 24 24" style={{ width: mm(3.6), height: mm(3.6) }}>
        <Path d={ICONES[icone]} fill={C.encre} fillRule="evenodd" />
      </Svg>
    </View>
  );
  return (
    <>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: mm(Y_CONTACT + fp), width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="s02clipContact">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill={t.contactFond} />
        <Circle
          cx={mm(191 + fp)}
          cy={mm(11)}
          r={mm(35)}
          fill={t.contactDisque.couleur}
          fillOpacity={t.contactDisque.opacite}
          clipPath="url(#s02clipContact)"
        />
        <Circle
          cx={mm(0.62 * L + 22 + fp)}
          cy={HH - mm(6)}
          r={mm(20.75)}
          fill="none"
          stroke={MIEL_TRAIT}
          strokeOpacity={0.35}
          strokeWidth={mm(2.5)}
          clipPath="url(#s02clipContact)"
        />
      </Svg>
      <View style={pose(fp, MARGE, Y_CONTACT + (long ? 2.4 : 5.2), L - 2 * MARGE - 40)}>
        <Text
          style={{
            fontFamily: SANS_XB,
            fontSize: long ? 13 : 15,
            lineHeight: 1.05,
            letterSpacing: EM(15, -0.03),
            color: m.couleurs.contactTitre,
          }}
        >
          Votre contact
        </Text>
        <View style={{ marginTop: mm(long ? 0.5 : 1.5) }}>
          {m.nomLignes.map((l, i) => (
            <Text
              key={i}
              style={{
                fontFamily: SANS_XB,
                fontSize: m.tailleNom,
                lineHeight: 1,
                letterSpacing: EM(m.tailleNom, -0.03),
                color: blanc,
              }}
            >
              {txt(l)}
            </Text>
          ))}
        </View>
        <View style={{ marginTop: mm(long ? 1.2 : 2.5) }}>
          {m.telephone ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: mm(long ? 0.6 : 1.5),
              }}
            >
              {pastille("tel")}
              <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 12, color: blanc }}>
                {txt(m.telephone)}
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {pastille("mail")}
            <View>
              {m.email.lignes.map((l, i) => (
                <Text
                  key={i}
                  style={{
                    fontFamily: F.sans,
                    fontWeight: GRAS,
                    fontSize: m.email.taille,
                    color: blanc,
                  }}
                >
                  {txt(l)}
                </Text>
              ))}
            </View>
          </View>
        </View>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            color: blanc,
            marginTop: mm(long ? 1.2 : 2.5),
          }}
        >
          {txt(m.mention)}
        </Text>
      </View>
      <View
        style={{
          ...pose(fp, L - MARGE - 34, Y_CONTACT + 3, 34),
          alignItems: "center",
        }}
      >
        <QrArrondi url={m.urlQr} cote={cote} />
        {/* Blanc, jamais rose : la légende passe sur le disque orange du pied. Une ligne, centrée sous le QR. */}
        <View style={{ width: mm(46), marginLeft: mm(-6) }}>
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: 9,
              lineHeight: 1.12,
              color: C.papier,
              marginTop: mm(1.2),
              textAlign: "center",
            }}
          >
            {txt(m.libelleQr)}
          </Text>
        </View>
      </View>
    </>
  );
}

export const PAGE: PageSurMesure = ({ m, fp }) => {
  const t = themeMaquette(m);
  return (
    <View
      style={{
        width: mm(L + 2 * fp),
        height: mm(H + 2 * fp),
        backgroundColor: C.ivoire,
      }}
    >
      <Hero m={m} fp={fp} />
      <Vedette m={m} fp={fp} />
      <Tuiles m={m} fp={fp} />
      <Diagnostic m={m} fp={fp} />
      <Contact m={m} fp={fp} />
      <View style={{ position: "absolute", left: 0, bottom: 0 }}>
        <Pied t={t} fp={fp} sansApporteur={m.sansApporteur} />
      </View>
    </View>
  );
};
