// Photos d'essai fabriquées à la volée (aucune vraie personne) : un portrait lisible, un fichier illisible lourd.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import sharp from "sharp";

const DOSSIER = join(process.cwd(), "test-results-prod", "photos");

/** Portrait JPEG 1200 × 1500 en dégradé, avec le mot ESSAI : passe les contrôles (≥ 400 px, < 5 Mo). */
export async function photoValide(): Promise<string> {
  await mkdir(DOSSIER, { recursive: true });
  const chemin = join(DOSSIER, "portrait-essai.jpg");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#faf8f3"/><stop offset="1" stop-color="#b23f16"/></linearGradient></defs>
    <rect width="1200" height="1500" fill="url(#g)"/>
    <circle cx="600" cy="560" r="260" fill="#2a2520"/>
    <text x="600" y="1250" font-size="160" text-anchor="middle" fill="#faf8f3" font-family="sans-serif">ESSAI</text>
  </svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toFile(chemin);
  return chemin;
}

/** Fichier de 6 Mo qui se dit JPEG mais n'en est pas un : le navigateur ne peut pas le réduire. */
export async function photoIllisibleLourde(): Promise<string> {
  await mkdir(DOSSIER, { recursive: true });
  const chemin = join(DOSSIER, "illisible-6mo.jpg");
  const octets = Buffer.alloc(6 * 1024 * 1024, 0x41);
  octets[0] = 0xff;
  octets[1] = 0xd8;
  await writeFile(chemin, octets);
  return chemin;
}

/** Image trop petite (300 × 300) : doit être refusée (« moins de 400 pixels de côté »). */
export async function photoTropPetite(): Promise<string> {
  await mkdir(DOSSIER, { recursive: true });
  const chemin = join(DOSSIER, "petite-300.png");
  await sharp({ create: { width: 300, height: 300, channels: 3, background: "#b23f16" } })
    .png()
    .toFile(chemin);
  return chemin;
}
