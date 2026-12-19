// S04 « La loi européenne sur l'IA » : la page dessinée comme sa maquette (docs/maquettes-reference/fiches/S04).
// Hero sombre avec logo, titre à accent en italique et arche « UE » ; test « Êtes-vous concerné ? » ; bande safran
// en biais avec les quatre dates ; trois « faux » ; sanctions et « par où commencer » ; mentions ; contact + QR ; pied.
// Les textes viennent de `fiches/loi-ia.ts` (faits : `loi-ia-faits.ts`), les coordonnées du modèle de la personne.
// La maquette a des ombres douces et un semis de points sur le hero : omis (règle d'impression du dépôt).

import {
  ClipPath,
  Circle,
  Defs,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text as TextPdf,
  View,
} from "@react-pdf/renderer";
import type { ComponentProps, ReactNode } from "react";

import { txt as txtBrut } from "@/features/conformite-rgpd/registre-pdf";

import {
  C,
  CodeQr,
  F,
  GRAS,
  H,
  ICONES,
  L,
  Logo,
  MARGE,
  Pied,
  geometrieQr,
  mm,
  themeMaquette,
  ContactAxion,
} from "../fiche-pdf-primitives";
import type { ModeleFiche } from "../modele-fiche";
import type { BlocFiche } from "../types";
import type { PageSurMesure } from "./types";

type Bloc<T extends BlocFiche["type"]> = Extract<BlocFiche, { type: T }>;

const HERO = 62; // mm, bord fini
const OR_CLAIR = "#f2c867"; // anneau doré du hero et du contact
const SURFACE_SOMBRE = "#3b3632"; // « blanc à 8 % » sur le mocha : cases du test

/** Le texte imprimé, avec les espaces insécables de la typographie française (jamais « : » ni « % » en début de ligne). */
const txt = (v: string): string =>
  txtBrut(v)
    .replace(/ ([:;?!»%])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0")
    .replace(/(\d) (M€)/g, "$1\u00a0$2");

/** Jamais de césure : un mot ne se coupe pas (« con-cernée »). */
const sansCesure = (mot: string): string[] => [mot];
function T(props: ComponentProps<typeof TextPdf>) {
  return <TextPdf hyphenationCallback={sansCesure} {...props} />;
}

/** L'italique de Fraunces : la police du PDF est plus large que celle de la maquette (axe optique 144) ; corps et approche resserrés. */
const em = (taille: number, couleur: string, facteur = 0.92) =>
  ({
    fontFamily: F.serif,
    fontStyle: "italic",
    fontWeight: "normal",
    fontSize: taille * facteur,
    letterSpacing: -0.03 * taille * facteur,
    color: couleur,
  }) as const;

const base = { fontFamily: F.sans } as const;
const rot = (deg: number) => ({ transform: `rotate(${deg}deg)` }) as const;

/** « 35 M€ ou 7 % » et les verbes de « Par où commencer » en gras, le reste en normal. */
function Gras({ texte, motif }: { texte: string; motif: RegExp }): ReactNode {
  return txt(texte)
    .split(motif)
    .map((part, i) =>
      i % 2 === 1 ? (
        <T key={i} style={{ fontWeight: GRAS }}>
          {part}
        </T>
      ) : (
        part
      ),
    );
}

function Hero({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(HERO + fp);
  const dx = mm(fp);
  const { hero } = m.textes;
  const cw = 34; // arche : largeur, hauteur visible (mm)
  const ch = 32;
  const r = mm(cw / 2);
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient id="s04Fond" x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <RadialGradient id="s04LueuA" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.8} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="s04LueuB" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.9} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="s04Arche" x1="0.25" y1="0" x2="0.45" y2="1">
            <Stop offset="0" stopColor={C.mandarine} />
            <Stop offset="1" stopColor={C.brique} />
          </LinearGradient>
          <ClipPath id="s04ClipHero">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#s04Fond)" />
        <Circle cx={0} cy={HH} r={mm(75)} fill="url(#s04LueuA)" clipPath="url(#s04ClipHero)" />
        <Circle cx={W} cy={0} r={mm(75)} fill="url(#s04LueuB)" clipPath="url(#s04ClipHero)" />
        <Circle
          cx={mm(192) + dx}
          cy={mm(14) + dx}
          r={mm(38.5)}
          fill="none"
          stroke={OR_CLAIR}
          strokeOpacity={0.55}
          strokeWidth={mm(3)}
          clipPath="url(#s04ClipHero)"
        />
        {m.couleurs.liseré ? (
          <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
        ) : null}
        <Path
          d={`M ${mm(L - MARGE - cw) + dx} ${HH} L ${mm(L - MARGE - cw) + dx} ${HH - mm(ch) + r} A ${r} ${r} 0 0 1 ${mm(L - MARGE) + dx} ${HH - mm(ch) + r} L ${mm(L - MARGE) + dx} ${HH} Z`}
          fill="url(#s04Arche)"
        />
        <Path
          d={`M ${mm(L - MARGE - cw + 0.5) + dx} ${HH} L ${mm(L - MARGE - cw + 0.5) + dx} ${HH - mm(ch) + r} A ${r - mm(0.5)} ${r - mm(0.5)} 0 0 1 ${mm(L - MARGE - 0.5) + dx} ${HH - mm(ch) + r} L ${mm(L - MARGE - 0.5) + dx} ${HH}`}
          fill="none"
          stroke={C.ivoireClair}
          strokeWidth={mm(1)}
        />
      </Svg>
      {/* L'arche porte « UE » (l'arche est celle de la maquette, pas un texte de la fiche). */}
      <T
        style={{
          position: "absolute",
          left: mm(L - MARGE - cw + fp),
          top: mm(HERO - ch + 4.4 + fp),
          width: mm(cw),
          textAlign: "center",
          fontFamily: F.serif,
          fontStyle: "italic",
          fontSize: 44,
          color: C.encre,
        }}
      >
        UE
      </T>
      <View style={{ position: "absolute", left: mm(MARGE + fp), top: mm(4 + fp), width: mm(150) }}>
        <Logo hauteur={11} />
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 29,
            lineHeight: 1.02,
            letterSpacing: -1.3,
            color: C.ivoireClair,
            marginTop: mm(0.1),
          }}
        >
          {txt(hero.avant.trim())}
        </T>
        <View style={{ alignSelf: "flex-start", marginTop: mm(0.8) }}>
          <T
            style={{
              ...em(29, C.miel, 0.86),
              lineHeight: 1.1,
            }}
          >
            {txt(hero.accent)}
          </T>
          <Svg
            viewBox="0 0 100 12"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              left: mm(-1.7),
              top: mm(10),
              width: mm(89),
              height: mm(3),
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
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 12,
            lineHeight: 1.25,
            color: C.ivoireClair,
            width: mm(135),
            marginTop: mm(2),
          }}
        >
          {txt(hero.chapo)}
        </T>
        <View style={{ flexDirection: "row", gap: mm(2.5), marginTop: mm(2) }}>
          {hero.pastilles.map((p, i) => (
            <View
              key={i}
              style={{
                backgroundColor: [C.safran, C.miel, C.mandarine][i % 3] ?? C.safran,
                borderRadius: 99,
                paddingVertical: mm(1.2),
                paddingHorizontal: mm(4.5),
                ...rot([-1.5, 1, -0.5][i % 3] ?? 0),
              }}
            >
              <T
                style={{ ...base, fontWeight: GRAS, fontSize: 11, lineHeight: 1.4, color: C.encre }}
              >
                {txt(p)}
              </T>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function Test({ b, fp }: { b: Bloc<"test">; fp: number }) {
  const point = b.accent.trimEnd().endsWith("?");
  const mot = point ? b.accent.trimEnd().slice(0, -1).trimEnd() : b.accent;
  return (
    <View
      style={{
        marginHorizontal: mm(MARGE + fp),
        backgroundColor: C.mocha,
        borderRadius: mm(6),
        paddingVertical: mm(2),
        paddingHorizontal: mm(5),
        ...rot(-0.5),
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 12.5,
            lineHeight: 1.05,
            letterSpacing: -0.37,
            color: C.ivoireClair,
          }}
        >
          {txt(b.titre)}
          <T
            style={{
              ...em(12.5, "#eb8560"),
            }}
          >
            {txt(mot)}
          </T>
          {point ? " ?" : ""}
        </T>
        <T style={{ ...base, fontWeight: GRAS, fontSize: 10.5, color: C.miel, marginLeft: mm(4) }}>
          {txt(b.sous)}
        </T>
      </View>
      <View style={{ flexDirection: "row", gap: mm(2), marginTop: mm(1.5) }}>
        {b.items.map((it, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "flex-start",
              gap: mm(2),
              backgroundColor: SURFACE_SOMBRE,
              borderRadius: mm(4),
              paddingVertical: mm(1),
              paddingHorizontal: mm(2.4),
            }}
          >
            <View
              style={{
                width: mm(4.2),
                height: mm(4.2),
                borderRadius: mm(1.2),
                backgroundColor: C.miel,
              }}
            />
            <T
              style={{
                ...base,
                fontWeight: GRAS,
                fontSize: 10.5,
                lineHeight: 1.2,
                color: C.ivoireClair,
                flex: 1,
              }}
            >
              {txt(it)}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

const FONDS_DATES = [C.papier, C.mocha, C.miel, C.miel] as const;

/** La bande safran en biais : hauteur fixe pour que le fond (polygone + disque braise) la couvre exactement. */
function Dates({ m, fp, carte }: { m: ModeleFiche; fp: number; carte: number }) {
  const hauteur = 3.5 + 6.2 + carte + 5;
  const W = mm(L + 2 * fp);
  const HH = mm(hauteur);
  const b = mm(2.5);
  const pts = `0,0 ${W},${b} ${W},${HH} 0,${HH - b}`;
  // Largeur de chaque carte : la date 2 porte le texte le plus long, elle est la plus large.
  const utile = L - 2 * MARGE - 3 * 3.2;
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="s04ClipBande">
            <Polygon points={pts} />
          </ClipPath>
        </Defs>
        <Polygon points={pts} fill={C.safran} />
        <Circle
          cx={mm(201) + mm(fp)}
          cy={mm(7)}
          r={mm(21)}
          fill={C.braise}
          fillOpacity={0.9}
          clipPath="url(#s04ClipBande)"
        />
      </Svg>
      <View style={{ paddingHorizontal: mm(MARGE + fp), paddingTop: mm(3.5) }}>
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 14,
            lineHeight: 1.05,
            letterSpacing: -0.42,
            color: C.encre,
            marginBottom: mm(1),
          }}
        >
          Quatre dates{" "}
          <T
            style={{
              ...em(14, C.briqueFoncee),
            }}
          >
            à retenir
          </T>
        </T>
        <View style={{ flexDirection: "row", gap: mm(3.2) }}>
          {m.textes.cartes.map((c, i) => {
            const sombre = i === 1;
            const encre = sombre ? C.ivoireClair : C.texte;
            const etat = sombre ? C.safran : C.encre;
            return (
              <View
                key={c.numero}
                style={{
                  width: mm(utile * (PART_CARTES[i] ?? 0.25)),
                  height: mm(carte),
                  borderRadius: mm(5),
                  backgroundColor: FONDS_DATES[i] ?? C.miel,
                  paddingVertical: mm(2.2),
                  paddingHorizontal: mm(3),
                }}
              >
                <View
                  style={{
                    alignSelf: "flex-start",
                    backgroundColor: etat,
                    borderRadius: 99,
                    paddingVertical: mm(0.4),
                    paddingHorizontal: mm(2.6),
                  }}
                >
                  <T
                    style={{
                      ...base,
                      fontWeight: GRAS,
                      fontSize: 10,
                      lineHeight: 1.4,
                      letterSpacing: 0.3,
                      color: sombre ? C.encre : C.miel,
                    }}
                  >
                    {txt(c.pastille ?? "").toUpperCase()}
                  </T>
                </View>
                <T
                  style={{
                    ...base,
                    fontWeight: GRAS,
                    fontSize: 12.5,
                    lineHeight: 1.05,
                    letterSpacing: -0.37,
                    color: encre,
                    marginTop: mm(1),
                  }}
                >
                  {txt(c.etiquette ?? "")}
                </T>
                <T
                  style={{
                    ...base,
                    fontWeight: GRAS,
                    fontSize: 10,
                    lineHeight: 1.2,
                    color: encre,
                    marginTop: mm(1),
                  }}
                >
                  {txt(c.titre)}
                </T>
                <T
                  style={{
                    ...base,
                    fontSize: 10,
                    lineHeight: 1.22,
                    color: i === 0 ? C.texteDoux : encre,
                    marginTop: mm(1),
                  }}
                >
                  {txt(c.texte)}
                </T>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** « Faux : ni certificat… » → « Ni certificat… » : l'étiquette FAUX est dessinée, la réponse commence par une majuscule. */
function sansFaux(reponse: string): string {
  const t = reponse.replace(/^Faux\s*:\s*/i, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function VraiFaux({ b, m, fp }: { b: Bloc<"vrai-faux">; m: ModeleFiche; fp: number }) {
  return (
    <View style={{ marginHorizontal: mm(MARGE + fp) }}>
      <T
        style={{
          ...base,
          fontWeight: GRAS,
          fontSize: 14,
          lineHeight: 1.05,
          letterSpacing: -0.42,
          color: C.texte,
          marginBottom: mm(1.8),
        }}
      >
        {txt(b.titre)}
        <T
          style={{
            ...em(14, m.couleurs.accent),
          }}
        >
          {txt(b.accent)}
        </T>
      </T>
      <View style={{ flexDirection: "row", gap: mm(3) }}>
        {b.items.map((it, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              backgroundColor: C.papier,
              borderRadius: mm(5),
              borderWidth: mm(0.5),
              borderColor: C.miel,
              paddingVertical: mm(1.6),
              paddingHorizontal: mm(3),
            }}
          >
            <View
              style={{
                alignSelf: "flex-start",
                backgroundColor: C.braise,
                borderRadius: 99,
                paddingVertical: mm(0.4),
                paddingHorizontal: mm(2.6),
                marginBottom: mm(1),
                ...rot(-2),
              }}
            >
              <T
                style={{
                  ...base,
                  fontWeight: GRAS,
                  fontSize: 10.5,
                  lineHeight: 1.4,
                  letterSpacing: 0.2,
                  color: C.encre,
                }}
              >
                FAUX
              </T>
            </View>
            <T
              style={{
                ...base,
                fontWeight: GRAS,
                fontSize: 10,
                lineHeight: 1.25,
                color: C.texte,
              }}
            >
              {txt(it.affirmation)}
            </T>
            <T
              style={{
                ...base,
                fontSize: 10,
                lineHeight: 1.22,
                color: C.texteDoux,
                marginTop: mm(1),
              }}
            >
              {txt(sansFaux(it.reponse))}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

function Bas({ b, fp }: { b: Bloc<"duo">; fp: number }) {
  return (
    <View
      style={{
        marginHorizontal: mm(MARGE + fp),
        marginTop: mm(2),
        flexDirection: "row",
        gap: mm(3),
      }}
    >
      <View
        style={{
          flexGrow: 1.5,
          flexBasis: 0,
          backgroundColor: C.papier,
          borderRadius: mm(5),
          borderWidth: mm(1.2),
          borderColor: C.brique,
          paddingTop: mm(2.6),
          paddingBottom: mm(1.4),
          paddingHorizontal: mm(4),
          ...rot(-0.6),
        }}
      >
        <View
          style={{
            position: "absolute",
            top: mm(-3),
            left: mm(5),
            backgroundColor: C.braise,
            borderRadius: 99,
            paddingVertical: mm(0.3),
            paddingHorizontal: mm(3.5),
            ...rot(-2),
          }}
        >
          <T style={{ ...base, fontWeight: GRAS, fontSize: 10.5, lineHeight: 1.4, color: C.encre }}>
            {txt(b.clair.titre)}
          </T>
        </View>
        <T style={{ ...base, fontSize: 10, lineHeight: 1.22, color: C.texte, marginTop: mm(1) }}>
          <Gras
            motif={/(\d+[\s ]M€[\s ]ou[\s ]\d+[\s ]%)/}
            texte={`${b.clair.texte} ${b.clair.detail ?? ""}`}
          />
        </T>
      </View>
      <View
        style={{
          flexGrow: 1,
          flexBasis: 0,
          backgroundColor: C.brique,
          borderRadius: mm(5),
          paddingVertical: mm(2.6),
          paddingHorizontal: mm(4),
          overflow: "hidden",
          ...rot(0.6),
        }}
      >
        <View
          style={{
            position: "absolute",
            right: mm(-9),
            bottom: mm(-12),
            width: mm(30),
            height: mm(30),
            borderRadius: 99,
            backgroundColor: C.safran,
          }}
        />
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 12,
            lineHeight: 1.4,
            color: C.papier,
            marginBottom: mm(1),
          }}
        >
          {txt(b.sombre.titre)}
        </T>
        <T style={{ ...base, fontSize: 10, lineHeight: 1.22, color: C.papier }}>
          <Gras motif={/(Lister|fixer|former|garder une trace)(?= |,|\.)/} texte={b.sombre.texte} />
        </T>
      </View>
    </View>
  );
}

function Mentions({ m, fp }: { m: ModeleFiche; fp: number }) {
  const [note = "", mention = ""] = (m.textes.bonus ?? "").split("\n");
  const phrase = /^(.*?conseil juridique\.)\s*(.*)$/.exec(mention);
  return (
    <View style={{ marginHorizontal: mm(MARGE + fp) }}>
      {note ? (
        <T
          style={{ ...base, fontWeight: GRAS, fontSize: 8.5, lineHeight: 1.25, color: C.texteDoux }}
        >
          {txt(note)}
        </T>
      ) : null}
      <T
        style={{
          ...base,
          fontWeight: GRAS,
          fontSize: 8.5,
          lineHeight: 1.25,
          color: C.texteDoux,
          marginTop: mm(0.6),
        }}
      >
        <T style={{ color: C.encre }}>{txt(phrase?.[1] ?? mention)}</T>
        {phrase?.[2] ? ` ${txt(phrase[2])}` : ""}
      </T>
    </View>
  );
}

const HAUTEUR_CONTACT = 38;

function Contact({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(HAUTEUR_CONTACT);
  if (m.sansApporteur)
    return (
      <ContactAxion
        fp={fp}
        hauteur={HAUTEUR_CONTACT}
        fond={C.mocha}
        disque={{ couleur: C.brique, opacite: 0.8 }}
        idClip="s04ClipContactAxion"
      />
    );
  const cote = geometrieQr(m.urlQr).cote;
  const deuxLignes = m.nomLignes.length > 1;
  const tailleNom = deuxLignes ? 13 : Math.min(m.tailleNom, 15);
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="s04ClipContact">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill={C.mocha} />
        <Circle
          cx={mm(191) + mm(fp)}
          cy={mm(11)}
          r={mm(35)}
          fill={C.brique}
          fillOpacity={0.8}
          clipPath="url(#s04ClipContact)"
        />
        <Circle
          cx={mm(152.2) + mm(fp)}
          cy={HH - mm(6)}
          r={mm(20.75)}
          fill="none"
          stroke={OR_CLAIR}
          strokeOpacity={0.35}
          strokeWidth={mm(2.5)}
          clipPath="url(#s04ClipContact)"
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: mm(MARGE + fp),
          top: mm(3),
          width: mm(L - 2 * MARGE - cote - 6),
        }}
      >
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 13,
            lineHeight: 1.05,
            letterSpacing: -0.39,
            color: m.couleurs.contactTitre,
            marginBottom: mm(1),
          }}
        >
          Votre contact
        </T>
        {m.nomLignes.map((l, i) => (
          <T
            key={i}
            style={{
              ...base,
              fontWeight: GRAS,
              fontSize: tailleNom,
              lineHeight: 1.05,
              letterSpacing: -0.4,
              color: C.papier,
            }}
          >
            {txt(l)}
          </T>
        ))}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: mm(6),
            rowGap: mm(1),
            marginTop: mm(1.5),
          }}
        >
          {m.telephone ? <Coordonnee m={m} icone="tel" lignes={[m.telephone]} taille={11} /> : null}
          <Coordonnee
            m={m}
            icone="mail"
            lignes={m.email.lignes}
            taille={Math.min(m.email.taille, 11)}
          />
        </View>
        <T style={{ ...base, fontWeight: GRAS, fontSize: 10, color: C.papier, marginTop: mm(1.5) }}>
          {txt(m.mention)}
        </T>
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(MARGE + fp - 3),
          top: mm(2.2),
          width: mm(46),
          alignItems: "center",
        }}
      >
        <View style={{ borderRadius: mm(4), overflow: "hidden" }}>
          <CodeQr url={m.urlQr} />
        </View>
        <T
          style={{
            ...base,
            fontWeight: GRAS,
            fontSize: 10,
            color: C.papier,
            marginTop: mm(0.6),
            textAlign: "center",
          }}
        >
          {txt(m.libelleQr)}
        </T>
      </View>
    </View>
  );
}

function Coordonnee({
  m,
  icone,
  lignes,
  taille,
}: {
  m: ModeleFiche;
  icone: keyof typeof ICONES;
  lignes: string[];
  taille: number;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View
        style={{
          width: mm(6),
          height: mm(6),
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
      <View>
        {lignes.map((l, i) => (
          <T key={i} style={{ ...base, fontWeight: GRAS, fontSize: taille, color: C.papier }}>
            {txt(l)}
          </T>
        ))}
      </View>
    </View>
  );
}

const PART_CARTES = [0.235, 0.27, 0.25, 0.245] as const;
const CARTE_DATES = 47; // mm : hauteur des quatre cartes de la frise

export const PAGE: PageSurMesure | undefined = ({ m, fp }) => {
  const t = themeMaquette(m);
  const test = m.textes.avant.find((b): b is Bloc<"test"> => b.type === "test");
  const vf = m.textes.apres.find((b): b is Bloc<"vrai-faux"> => b.type === "vrai-faux");
  const duo = m.textes.apres.find((b): b is Bloc<"duo"> => b.type === "duo");
  return (
    <View style={{ width: mm(L + 2 * fp), height: mm(H + 2 * fp), backgroundColor: C.ivoire }}>
      <Hero m={m} fp={fp} />
      <View
        style={{
          flex: 1,
          justifyContent: "space-between",
          paddingTop: mm(1.5),
          paddingBottom: mm(1.5),
        }}
      >
        {test ? <Test b={test} fp={fp} /> : null}
        <Dates m={m} fp={fp} carte={CARTE_DATES} />
        {vf ? <VraiFaux b={vf} m={m} fp={fp} /> : null}
        {duo ? <Bas b={duo} fp={fp} /> : null}
        <Mentions m={m} fp={fp} />
      </View>
      <Contact m={m} fp={fp} />
      <Pied t={t} fp={fp} sansApporteur={m.sansApporteur} />
    </View>
  );
};
