import sharp from "sharp";
import { createHash } from "node:crypto";
import type { CorpsEpingle } from "@/server/epingles/contrat";

export async function pngDe(largeur = 1000, hauteur = 1500): Promise<Buffer> {
  return sharp({
    create: { width: largeur, height: hauteur, channels: 3, background: { r: 194, g: 74, b: 27 } },
  })
    .png()
    .toBuffer();
}

export const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

export const URL_RELAIS =
  "https://studio.axion-ia.com/api/medias-publics/abcDEF123_-.ghiJKL456_-/image.png";

export function corpsValide(png: Buffer, surcharge: Record<string, unknown> = {}): CorpsEpingle {
  return {
    version: 1,
    type: "epingle",
    visuelId: "vis_0b8e1234",
    index: 0,
    chemin: "/fr/secteurs/btp_immobilier",
    lienZernio: "https://axion-ia.com/fr/secteurs/btp_immobilier?utm_source=pinterest",
    image: {
      url: URL_RELAIS,
      sha256: sha(png),
      largeur: 1000,
      hauteur: 1500,
      mime: "image/png",
      taille: png.byteLength,
    },
    source: { genre: "maison" },
    personne: "aucune",
    texteAlternatif:
      "Infographie verticale présentant les étapes du chiffrage d'un chantier par un assistant numérique, avec trois blocs de couleur et des icônes.",
    legende: "Chiffrer un chantier plus vite",
    texteInfographie: "Trois étapes : relever, chiffrer, valider.",
    titre: "Chiffrer un chantier plus vite",
    nomFichier: "ia-btp-chiffrage-chantier",
    creeLe: "2026-12-02T10:00:00Z",
    ...surcharge,
  } as CorpsEpingle;
}
