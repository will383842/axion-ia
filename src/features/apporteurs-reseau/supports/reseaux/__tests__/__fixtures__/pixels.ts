import sharp from "sharp";

/** Indices des pixels non blancs (mode contrôle) et largeur de l'image. */
export async function lireMarques(png: Buffer): Promise<{ marques: number[]; largeur: number }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const marques: number[] = [];
  for (let i = 0; i < info.width * info.height; i++)
    if (data[i * 3]! < 250 || data[i * 3 + 1]! < 250 || data[i * 3 + 2]! < 250) marques.push(i);
  return { marques, largeur: info.width };
}

export async function lirePixel(png: Buffer, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return [0, 1, 2].map((k) => data[(y * info.width + x) * 3 + k]!);
}
