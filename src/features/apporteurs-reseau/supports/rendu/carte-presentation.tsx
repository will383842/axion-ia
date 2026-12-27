// La carte « Présenter un contact » (lot 5-F2), recto et verso, avec le QR du lien personnel. Module SERVEUR.
// Il ne lit ni la base ni le dossier : il reçoit le lien que `lienPresentation` a rendu (`null` = éteint, sans
// contrat en vigueur ou lien désactivé : aucune carte). Format de la carte de visite : 85 × 55 mm, plus 1,5 mm de
// fond perdu par côté. Aucune somme, aucun nom.
import "server-only";

import { Document, Image, Page, Path, Svg, Text, View } from "@react-pdf/renderer";
import QRCode from "qrcode";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";
import { brandColor, QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";

import { lireLogo } from "../../carte-visite-logo";
import { challengesCooptationActifs } from "../../interrupteur-challenges-cooptation";
import { TEXTES_CARTE_PRESENTATION, type CartePresentation } from "../carte-presentation";

const mm = (v: number): number => (v * 72) / 25.4;
const PAGE: [number, number] = [mm(88), mm(58)];
const BORD = mm(6);

function Logo({ largeur }: { largeur: number }) {
  const logo = lireLogo("couleur");
  if (!logo) return <Text>Axion-IA.com</Text>;
  const [x, y, w, h] = logo.viewBox;
  return (
    <Svg viewBox={`${x} ${y} ${w} ${h}`} style={{ width: largeur, height: largeur * (h / w) }}>
      {logo.chemins.map((c, i) => (
        <Path key={i} d={c.d} fill={c.fill} fillRule="evenodd" />
      ))}
    </Svg>
  );
}

/** Jamais de césure : le motif par défaut de react-pdf est anglais. */
const sansCesure = (mot: string) => [mot];

function CartePdf({ qr }: { qr: string }) {
  const page = {
    padding: BORD,
    backgroundColor: brandColor("bg"),
    color: brandColor("mocha"),
    fontFamily: QUALIOPI_BRAND_FONTS.sans,
    justifyContent: "space-between",
  } as const;
  return (
    <Document title={TEXTES_CARTE_PRESENTATION.titre}>
      <Page size={PAGE} style={page}>
        <Logo largeur={mm(34)} />
        <View>
          <Text style={{ fontFamily: QUALIOPI_BRAND_FONTS.serif, fontSize: 15 }}>
            {txt(TEXTES_CARTE_PRESENTATION.titre)}
          </Text>
          <Text style={{ fontSize: 8.5, marginTop: 3, color: brandColor("terracotta") }}>
            {txt(TEXTES_CARTE_PRESENTATION.recto)}
          </Text>
        </View>
      </Page>
      <Page size={PAGE} style={{ ...page, flexDirection: "row", alignItems: "center" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- image d'un PDF, sans attribut alt */}
        <Image src={qr} style={{ width: mm(34), height: mm(34) }} />
        <View style={{ width: mm(38) }}>
          <Text style={{ fontSize: 9, lineHeight: 1.4 }} hyphenationCallback={sansCesure}>
            {txt(TEXTES_CARTE_PRESENTATION.verso)}
          </Text>
          <Text style={{ fontSize: 8.5, marginTop: 6, color: brandColor("terracotta") }}>
            {txt(TEXTES_CARTE_PRESENTATION.libre)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

/** La carte du lien ; `null` si le réglage est éteint ou s'il n'y a pas de lien. */
export async function fabriquerCartePresentation(
  lien: string | null,
): Promise<CartePresentation | null> {
  if (!lien || !challengesCooptationActifs()) return null;
  const qr = await QRCode.toDataURL(lien, {
    width: 600,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: brandColor("mocha"), light: brandColor("paper") },
  });
  const pdf = await enBuffer(<CartePdf qr={qr} />);
  return {
    qr,
    pdf: `data:application/pdf;base64,${pdf.toString("base64")}`,
    nomQr: "qr-presenter-un-contact.png",
    nomPdf: "carte-presenter-un-contact.pdf",
  };
}
