// Les FICHES de support remises à un client, en vrai PDF : assemblage des pages (A4 générique, A5, dispositions
// sur mesure de `rendu/`), document et réponse HTTP. Les briques (hero, contact, pied, QR…) sont dans
// `fiche-pdf-primitives.tsx`, réexportées ici pour les importeurs existants.
// Module SERVEUR, appelé seulement par la route `supports/fiche/[cle]/pdf`.

import { poserBoitesImpression } from "./boites-impression";
import {
  ClipPath,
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
} from "@react-pdf/renderer";

import { enBuffer } from "@/features/conformite-rgpd/registre-pdf";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";

import {
  Bandeau,
  Bloc,
  Contact,
  Etapes,
  Frise,
  H,
  HAUTEUR_BANDEAU,
  Hero,
  Logo,
  FP,
  C,
  F,
  GRAS,
  H5,
  L,
  L5,
  Lignes,
  MARGE,
  MiseEnAvant,
  Note,
  Arche,
  Pied,
  Tuiles,
  type Sortie,
  mm,
  theme,
  txt,
  TAILLE_FICHE,
  TAILLE_FICHE_A5,
  TAILLE_FICHE_A5_IMPRIMEUR,
  TAILLE_FICHE_IMPRIMEUR,
} from "./fiche-pdf-primitives";
import { PAGES_SUR_MESURE } from "./rendu";
import { type CouleursFiche, type ModeleFiche, versImpression } from "./modele-fiche";

export * from "./fiche-pdf-primitives";

function Fiche({ m, fp }: { m: ModeleFiche; fp: number }) {
  const SurMesure = PAGES_SUR_MESURE[m.textes.cle];
  if (SurMesure) return <SurMesure m={m} fp={fp} />;
  const t = theme(m);
  const apporteur = m.textes.audience === "apporteur";
  const bande =
    t.carteStyle === "etapes" ? (
      <Etapes m={m} fp={fp} />
    ) : t.carteStyle === "frise" ? (
      <Frise m={m} fp={fp} />
    ) : (
      <Tuiles m={m} fp={fp} />
    );
  const ligne = {
    fontFamily: F.sans,
    fontWeight: GRAS,
    fontSize: 10.5,
    color: C.texteDoux,
  } as const;
  const decalage = m.textes.bandeau ? HAUTEUR_BANDEAU : 0;
  return (
    <View
      style={{
        width: mm(L + 2 * fp),
        height: mm(H + 2 * fp),
        backgroundColor: C.ivoire,
      }}
    >
      {m.textes.bandeau ? <Bandeau texte={m.textes.bandeau} /> : null}
      <Hero m={m} t={t} fp={fp} />
      {m.textes.avant.length > 0 ? (
        <View style={{ paddingVertical: mm(1.1) }}>
          {m.textes.avant.map((b, i) => (
            <Bloc key={`a${i}`} b={b} m={m} t={t} fp={fp} />
          ))}
        </View>
      ) : null}
      {bande}
      <View style={{ flex: 1, justifyContent: "space-evenly" }}>
        {m.textes.apres.map((b, i) => (
          <Bloc key={`p${i}`} b={b} m={m} t={t} fp={fp} />
        ))}
        {m.textes.appel ? (
          <MiseEnAvant b={m.textes.appel} t={t} suite={m.phraseQr} fp={fp} />
        ) : null}
        {m.textes.bonus ? (
          <Text
            style={{
              fontFamily: F.sans,
              fontSize: 8.5,
              lineHeight: 1.3,
              color: C.texteDoux,
              marginHorizontal: mm(MARGE + fp),
            }}
          >
            {txt(m.textes.bonus)}
          </Text>
        ) : null}
        {m.textes.mise ? (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingHorizontal: mm(MARGE + fp),
            }}
          >
            <Text style={{ ...ligne, flex: 1 }}>{txt(m.textes.mise.gauche)}</Text>
            {m.textes.mise.droite ? (
              <Text style={{ ...ligne, marginLeft: mm(4) }}>{txt(m.textes.mise.droite)}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {apporteur ? null : <Contact m={m} t={t} fp={fp} />}
      <Pied t={t} fp={fp} apporteur={apporteur} sansApporteur={m.sansApporteur} />
      {m.textes.hero.arche === "" ? null : (
        <Arche texte={m.textes.hero.arche} hauteurHero={t.hauteurHero + decalage} fp={fp} />
      )}
    </View>
  );
}

/** Marge latérale de la fiche A5 (mm, depuis le bord FINI) : 10 mm, donc 13 mm du bord de la page imprimeur. */
const MARGE5 = 10;
const LARGEUR_BLOC5 = L5 - 2 * MARGE5;
const HAUTEUR_HERO5 = 53;
const HAUTEUR_CONTACT5 = 51;
const HAUTEUR_PIED5 = 17;

/** Le bandeau sombre de la fiche A5 : logo, titre, accroche (même fond que l'A4, à l'échelle). */
function HeroA5({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L5 + 2 * fp);
  const HH = mm(HAUTEUR_HERO5 + fp);
  const { hero } = m.textes;
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient id="hero5" x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <RadialGradient id="coin5" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.9} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <ClipPath id="clipHero5">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#hero5)" />
        <Circle
          cx={W - mm(14)}
          cy={mm(8)}
          r={mm(60)}
          fill="url(#coin5)"
          clipPath="url(#clipHero5)"
        />
        <Circle
          cx={W - mm(16)}
          cy={mm(14)}
          r={mm(32)}
          fill="none"
          stroke={C.miel}
          strokeOpacity={0.55}
          strokeWidth={mm(2.5)}
          clipPath="url(#clipHero5)"
        />
        {m.couleurs.liseré ? (
          <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
        ) : null}
      </Svg>
      <View style={{ position: "absolute", left: mm(MARGE5 + fp), top: mm(6 + fp) }}>
        <Logo hauteur={9} />
      </View>
      <View
        style={{ position: "absolute", left: mm(MARGE5 + fp), top: mm(18 + fp), width: mm(112) }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 28,
            lineHeight: 1.04,
            color: C.ivoireClair,
          }}
        >
          {txt(hero.avant)}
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
            {txt(hero.accent)}
          </Text>
          {hero.apres ? txt(hero.apres) : ""}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 12,
            lineHeight: 1.25,
            color: C.ivoireClair,
            marginTop: mm(2.5),
            width: mm(100),
          }}
        >
          {txt(hero.chapo)}
        </Text>
      </View>
    </View>
  );
}

/** La fiche A5 (S10) : bandeau, appel au Diagnostic, lignes à remplir, contact + QR, pied. */
function FicheA5({ m, fp }: { m: ModeleFiche; fp: number }) {
  const SurMesure = PAGES_SUR_MESURE[m.textes.cle];
  if (SurMesure) return <SurMesure m={m} fp={fp} />;
  const t = theme(m);
  return (
    <View
      style={{
        width: mm(L5 + 2 * fp),
        height: mm(H5 + 2 * fp),
        backgroundColor: C.ivoire,
      }}
    >
      <HeroA5 m={m} fp={fp} />
      <View style={{ flex: 1, justifyContent: "space-evenly" }}>
        {m.textes.appel ? (
          <MiseEnAvant
            b={m.textes.appel}
            t={t}
            suite={m.phraseQr}
            fp={fp}
            largeur={LARGEUR_BLOC5}
            hauteur={31}
            marge={MARGE5}
          />
        ) : null}
        {[...m.textes.avant, ...m.textes.apres].map((b, i) =>
          b.type === "lignes" ? (
            <Lignes key={i} b={b} fp={fp} largeur={LARGEUR_BLOC5} marge={MARGE5} />
          ) : b.type === "note" ? (
            <Note key={i} b={b} fp={fp} largeur={LARGEUR_BLOC5} marge={MARGE5} />
          ) : null,
        )}
      </View>
      <Contact m={m} t={t} fp={fp} l={L5} marge={MARGE5} hauteur={HAUTEUR_CONTACT5} />
      <Pied t={t} fp={fp} l={L5} hauteur={HAUTEUR_PIED5} sansApporteur={m.sansApporteur} />
    </View>
  );
}

/** Les couleurs de la personne passent par la palette d'impression, comme celles de l'identité. */
function modeleImprime(m: ModeleFiche): ModeleFiche {
  const c = m.couleurs;
  const v = (x: string): string => versImpression(x);
  const couleurs: CouleursFiche = {
    accent: v(c.accent),
    surAccent: v(c.surAccent),
    carteDouce: v(c.carteDouce),
    pastille: v(c.pastille),
    contactTitre: v(c.contactTitre),
    liseré: c.liseré === null ? null : v(c.liseré),
  };
  return { ...m, couleurs };
}

/** Taille de la page d'une sortie, en points. */
export function taillePage(sortie: Sortie, format: "A4" | "A5" = "A4"): [number, number] {
  if (format === "A5") return sortie === "imprimeur" ? TAILLE_FICHE_A5_IMPRIMEUR : TAILLE_FICHE_A5;
  return sortie === "imprimeur" ? TAILLE_FICHE_IMPRIMEUR : TAILLE_FICHE;
}

export function DocumentFiche({
  modele,
  sortie: demandee = "bureau",
}: {
  modele: ModeleFiche;
  sortie?: Sortie;
}) {
  // Un document pour l'apporteur seul (S17) ne va jamais chez l'imprimeur : toujours l'A4 exact.
  const sortie = modele.textes.audience === "apporteur" ? "bureau" : demandee;
  return (
    <Document title={modele.textes.titreDocument} author="Axion-IA.com" creator="Axion-IA.com">
      <Page
        size={taillePage(sortie, modele.textes.format ?? "A4")}
        style={{ padding: 0 }}
        wrap={false}
      >
        {modele.textes.format === "A5" ? (
          <FicheA5 m={modeleImprime(modele)} fp={sortie === "imprimeur" ? FP : 0} />
        ) : (
          <Fiche m={modeleImprime(modele)} fp={sortie === "imprimeur" ? FP : 0} />
        )}
      </Page>
    </Document>
  );
}

export async function rendreFichePdf(
  modele: ModeleFiche,
  sortie: Sortie = "bureau",
): Promise<Buffer> {
  const pdf = await enBuffer(<DocumentFiche modele={modele} sortie={sortie} />);
  return sortie === "imprimeur" ? poserBoitesImpression(pdf, FP) : pdf;
}

/** « imprimeur » ou « bureau » ; toute autre valeur : « bureau » (A4 exact, sans fond perdu). */
export function sortieDe(brut: string | null): Sortie {
  return brut === "imprimeur" ? "imprimeur" : "bureau";
}

/**
 * Nom de fichier neutre (jamais le nom de la personne), avec le format et la sortie :
 * `fiche-journee-ia-axion-ia-com-A4-imprimeur.pdf`. Un format = un gabarit : le nom dit lequel.
 */
export function nomFichierFiche(cle: string, sortie: Sortie = "bureau", format = "A4"): string {
  return `fiche-${cle}-axion-ia-com-${format}-${sortie}.pdf`;
}

/** Réponse PDF : privée, non indexée, nom de fichier neutre. `dl=1` force l'enregistrement. */
export function reponseFichePdf(
  octets: Buffer,
  cle: string,
  telecharger: boolean,
  sortie: Sortie = "bureau",
  format = "A4",
): Response {
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(
        telecharger ? ENREGISTREMENT : CONSULTATION,
        nomFichierFiche(cle, sortie, format),
      ),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "same-origin",
    },
  });
}
