// Le QR code de la page publique d'un collaborateur : fabriqué par le serveur, jamais par le navigateur.
// Il encode l'adresse PUBLIQUE de la page, rien d'autre : aucun `QrLink`, aucun paramètre de suivi.
import QRCode from "qrcode";

import { SITE_URL } from "@/lib/site-url";

export interface QrPage {
  readonly adresse: string;
  /** SVG, en `data:` (la CSP de l'espace autorise `img-src data:`). */
  readonly svg: string;
  /** PNG 600 px, en `data:`. */
  readonly png: string;
}

export function adressePublique(slug: string): string {
  return `${SITE_URL}/fr/equipe/${slug}`;
}

export async function fabriquerQrPage(slug: string): Promise<QrPage> {
  const adresse = adressePublique(slug);
  const svg = await QRCode.toString(adresse, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const png = await QRCode.toDataURL(adresse, { width: 600, margin: 2 });
  return {
    adresse,
    svg: `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`,
    png,
  };
}
