// Un document 2027 (flyer ou dépliant) en PDF : deux pages. Le fond est la face fabriquée à 300 points par pouce ; le
// nom, le téléphone et le QR (vectoriels) sont posés dessus aux cotes de la maquette. Sorties : « bureau » =
// A4 exact (le fond perdu est rogné) ; « imprimeur » = fond perdu demandé par l'imprimeur compris.
import { poserBoitesImpression } from "../../boites-impression";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  Document,
  Font,
  Image,
  Page,
  Rect,
  Svg,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

import { garantirGlyphesJustes } from "@/lib/pdf/glyphes-justes";

import { choisirPoliceNom } from "../../police-nom/choisir";

import { cheminsQr } from "./qr";
import { corpsDe, signesPoses } from "../corps";
import {
  DOSSIER_PRIVE,
  type FaceFlyer,
  type Flyer2027,
  type ModeleFlyer,
  type SortieFlyer,
} from "../modele";

const PT = 72 / 25.4;
const mm = (v: number): number => v * PT;
const FAMILLE = "ManropeFlyer";
const FAMILLE_COMPLETE = "ManropeFlyerComplete";
const ENCRE = "rgb(26,24,21)";
const BLANC = "rgb(255,255,255)";
let policePrete = false;
let completePrete = false;

function enregistrerPolice(): void {
  if (policePrete) return;
  const fonte = (nom: string, fontWeight: number) => {
    const src = join(process.cwd(), "public", "fonts", nom);
    if (!existsSync(src)) throw new Error("police absente");
    return { src, fontWeight };
  };
  Font.register({
    family: FAMILLE,
    fonts: [fonte("Manrope-Bold.ttf", 700), fonte("Manrope-ExtraBold.ttf", 800)],
  });
  policePrete = true;
}

/** La police complète du nom, enregistrée au premier nom qui la demande. */
function enregistrerComplete(police: Buffer, fontWeight: number): void {
  if (completePrete) return;
  Font.register({
    family: FAMILLE_COMPLETE,
    fonts: [{ src: `data:font/ttf;base64,${police.toString("base64")}`, fontWeight }],
  });
  completePrete = true;
}

const fond = (cle: string, face: FaceFlyer): string =>
  `data:image/jpeg;base64,${readFileSync(
    join(process.cwd(), DOSSIER_PRIVE, `${cle}-${face}.jpg`),
  ).toString("base64")}`;

export async function rendreFlyerPdf(
  flyer: Flyer2027,
  modele: ModeleFlyer,
  sortie: SortieFlyer,
): Promise<Buffer> {
  enregistrerPolice();
  const { page, faces, faceChamps, zone: z, champs } = flyer.gabarit;
  const garde = sortie === "imprimeur" ? flyer.gabarit.fondPerduImprimeur : 0;
  const rogne = page.fondPerdu - garde;
  const taille: [number, number] = [mm(page.largeur - 2 * rogne), mm(page.hauteur - 2 * rogne)];
  const choix = await choisirPoliceNom(modele.nom, champs.nom.graisse);
  if (choix.complete) enregistrerComplete(choix.police, champs.nom.graisse);
  const familleNom = choix.complete ? FAMILLE_COMPLETE : FAMILLE;
  const corps = corpsDe(
    { ...modele, nom: choix.nom },
    champs,
    choix.complete ? choix.police : undefined,
  );
  const q = champs.qr;
  const qr = cheminsQr(modele.urlQr, q.cote);

  // Posés directement sur la page, débordant du même fond perdu : un parent plus grand que la page la coupait en deux.
  const pleinePage = {
    position: "absolute",
    left: -mm(rogne),
    top: -mm(rogne),
    width: mm(page.largeur),
    height: mm(page.hauteur),
  } as const;

  const face = (f: FaceFlyer): React.JSX.Element => (
    <Page size={taille} wrap={false}>
      {/* Le seul élément dans le flux : il donne sa hauteur à la page et rogne le fond perdu. */}
      <View style={{ width: taille[0], height: taille[1], overflow: "hidden" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- `Image` de react-pdf n'a pas d'attribut `alt`. */}
        <Image src={fond(flyer.cle, f)} style={pleinePage} />
        {f === faceChamps ? (
          <View
            style={{
              position: "absolute",
              left: mm(z.x - rogne),
              top: mm(z.y - rogne),
              width: mm(z.l),
              height: mm(z.h),
            }}
          >
            <Svg
              width={mm(z.l)}
              height={mm(z.h)}
              viewBox={`${mm(z.x)} ${mm(z.y)} ${mm(z.l)} ${mm(z.h)}`}
            >
              {choix.nom ? (
                <Text
                  x={mm(champs.nom.x)}
                  y={mm(champs.nom.base)}
                  fill={BLANC}
                  style={{
                    fontFamily: familleNom,
                    fontWeight: champs.nom.graisse,
                    fontSize: corps.nom,
                  }}
                >
                  {choix.nom}
                </Text>
              ) : null}
              {signesPoses(modele.telephone, corps.telephone, champs.telephone.lettrageEm).map(
                (c, i) => (
                  <Text
                    key={i}
                    x={mm(champs.telephone.x) + c.x}
                    y={mm(champs.telephone.base)}
                    fill={BLANC}
                    style={{ fontFamily: FAMILLE, fontWeight: 800, fontSize: corps.telephone }}
                  >
                    {c.signe}
                  </Text>
                ),
              )}
              {qr.map((r) => (
                <Rect
                  key={`${r.x}-${r.y}`}
                  x={mm(q.x + r.x)}
                  y={mm(q.haut + r.y)}
                  width={mm(r.l)}
                  height={mm(r.h)}
                  fill={ENCRE}
                />
              ))}
            </Svg>
          </View>
        ) : null}
      </View>
    </Page>
  );

  garantirGlyphesJustes();
  const pdf = await renderToBuffer(
    <Document title={`${flyer.titre} — Axion-IA.com`} author="Axion-IA.com">
      {face(faces[0])}
      {face(faces[1])}
    </Document>,
  );
  return sortie === "imprimeur" ? poserBoitesImpression(pdf, garde) : pdf;
}
