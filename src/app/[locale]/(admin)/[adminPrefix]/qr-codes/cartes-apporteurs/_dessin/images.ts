// Le dessin du QR de chaque carte, fabriqué par le serveur : il encode la même adresse que la carte.
import QRCode from "qrcode";

/** Au-delà, la page deviendrait lourde : les cartes suivantes gardent l'avatar. */
export const MAX_IMAGES = 60;

export async function imagesDesCartes(
  lignes: ReadonlyArray<{ code: string; url: string }>,
): Promise<Record<string, string>> {
  const paires = await Promise.all(
    lignes.slice(0, MAX_IMAGES).map(async (l) => {
      const svg = await QRCode.toString(l.url, { type: "svg", margin: 1 });
      return [
        l.code,
        `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`,
      ] as const;
    }),
  );
  return Object.fromEntries(paires);
}
