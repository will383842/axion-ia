// Le flyer 2027 en PDF : deux pages (recto, verso). Le fond est la face fabriquée à 300 points par pouce ; le
// nom, le téléphone et le QR (vectoriels) sont posés dessus aux cotes de la maquette. Sorties : « bureau » =
// A4 exact (le fond perdu est rogné) ; « imprimeur » = 216 × 303 mm, fond perdu de 3 mm compris.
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

import { cheminsQr } from "./qr";
import { corpsDe, signesPoses } from "../corps";
import {
  CHAMPS,
  DOSSIER_PRIVE,
  PAGE_FLYER,
  type FaceFlyer,
  type Flyer2027,
  type ModeleFlyer,
  type SortieFlyer,
} from "../modele";

const PT = 72 / 25.4;
const mm = (v: number): number => v * PT;
const FAMILLE = "ManropeFlyer";
const ENCRE = "rgb(26,24,21)";
const BLANC = "rgb(255,255,255)";
/** La zone des champs au verso (mm) : un calque de la page entière faisait ajouter une page au PDF. */
const ZONE = { x: 12, y: 234, l: 190, h: 34 } as const;
let policePrete = false;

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
  const rogne = sortie === "bureau" ? PAGE_FLYER.fondPerdu : 0;
  const taille: [number, number] = [
    mm(PAGE_FLYER.largeur - 2 * rogne),
    mm(PAGE_FLYER.hauteur - 2 * rogne),
  ];
  const corps = corpsDe(modele);
  const q = CHAMPS.qr;
  const qr = cheminsQr(modele.urlQr, q.cote);

  // Posés directement sur la page, débordant du même fond perdu : un parent plus grand que la page la coupait en deux.
  const pleinePage = {
    position: "absolute",
    left: -mm(rogne),
    top: -mm(rogne),
    width: mm(PAGE_FLYER.largeur),
    height: mm(PAGE_FLYER.hauteur),
  } as const;

  const face = (f: FaceFlyer): React.JSX.Element => (
    <Page size={taille} wrap={false}>
      {/* Le seul élément dans le flux : il donne sa hauteur à la page et rogne le fond perdu. */}
      <View style={{ width: taille[0], height: taille[1], overflow: "hidden" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- `Image` de react-pdf n'a pas d'attribut `alt`. */}
        <Image src={fond(flyer.cle, f)} style={pleinePage} />
        {f === "verso" ? (
          <View
            style={{
              position: "absolute",
              left: mm(ZONE.x - rogne),
              top: mm(ZONE.y - rogne),
              width: mm(ZONE.l),
              height: mm(ZONE.h),
            }}
          >
            <Svg
              width={mm(ZONE.l)}
              height={mm(ZONE.h)}
              viewBox={`${mm(ZONE.x)} ${mm(ZONE.y)} ${mm(ZONE.l)} ${mm(ZONE.h)}`}
            >
              <Text
                x={mm(CHAMPS.nom.x)}
                y={mm(CHAMPS.nom.base)}
                fill={BLANC}
                style={{ fontFamily: FAMILLE, fontWeight: CHAMPS.nom.graisse, fontSize: corps.nom }}
              >
                {modele.nom}
              </Text>
              {signesPoses(modele.telephone, corps.telephone, CHAMPS.telephone.lettrageEm).map(
                (c, i) => (
                  <Text
                    key={i}
                    x={mm(CHAMPS.telephone.x) + c.x}
                    y={mm(CHAMPS.telephone.base)}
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

  return renderToBuffer(
    <Document title="Flyer Axion-IA.com" author="Axion-IA.com">
      {face("recto")}
      {face("verso")}
    </Document>,
  );
}
