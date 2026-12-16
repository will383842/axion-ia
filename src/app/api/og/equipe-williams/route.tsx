// Image de partage du fondateur (Google Images, réseaux) : maquette validée par Will le 14/12/2026.
// Servie à /api/og/equipe-williams, référencée par `generateMetadata` du seul slug williams.
// Aucune requête base. Runtime Node : portrait, logo et polices sont lus sur le disque (module
// scope). Satori ne décode pas l'AVIF : on lit le JPEG du même portrait canonique.
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { borner } from "@/lib/images/borne";
import { imageFondateur } from "./gabarit";

export const runtime = "nodejs";
export const dynamic = "force-static";

const lire = (...chemin: string[]) => readFile(join(process.cwd(), "public", ...chemin));
const [portraitBuf, logoBuf, manropeXB, manropeB] = await Promise.all([
  lire("illustrations", "home-founder-william.jpg"),
  lire("images", "axion-ia-logo-vectoriel-couleur.svg"),
  lire("fonts", "Manrope-ExtraBold.ttf"),
  lire("fonts", "Manrope-Bold.ttf"),
]);
const portraitSrc = `data:image/jpeg;base64,${portraitBuf.toString("base64")}`;
const logoSrc = `data:image/svg+xml;base64,${logoBuf.toString("base64")}`;

export async function GET() {
  const image = new ImageResponse(imageFondateur({ portraitSrc, logoSrc }), {
    width: 1200,
    height: 630,
    fonts: [
      { name: "Manrope", data: manropeB, weight: 700, style: "normal" },
      { name: "Manrope", data: manropeXB, weight: 800, style: "normal" },
    ],
  });
  // Borne de poids du système d'images : 300 Ko au plus (palette puis JPEG), même rendu, mêmes dimensions.
  const { octets, typeMime } = await borner(Buffer.from(await image.arrayBuffer()));
  return new Response(new Uint8Array(octets), {
    headers: {
      "Content-Type": typeMime,
      "Cache-Control": image.headers.get("Cache-Control") ?? "public, max-age=31536000, immutable",
    },
  });
}
