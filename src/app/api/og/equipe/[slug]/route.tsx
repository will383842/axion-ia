// Image de partage (1200 × 630) de la page d'un membre de l'équipe : sa photo, son prénom, la
// ligne « Collaboratrice Axion-IA.com » / « Lyon » sur deux lignes, et le logo RECTANGLE Axion-IA
// (variante blanche, lisible sur le panneau sombre) en haut du panneau, jamais sur la photo. Servie à /api/og/equipe/<slug>.
// Volontairement PAS un fichier `opengraph-image` du segment [slug] (il s'appliquerait à tous) et PAS
// `force-static` : la fiche est relue à chaque appel, une photo retirée ne doit pas rester figée.
// Satori ne lit pas le WebP (non vérifié sur la version installée) : la variante p640 est convertie en PNG.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { getPublishedMember } from "@/lib/equipe/collaborateurs";
import { nomDepartement } from "@/lib/equipe/departements";
import { photoAffichable } from "@/lib/equipe/photo-publique";
import { SLUG_DIRIGEANT_PRINCIPAL } from "@/lib/equipe/regles";
import { fichePublique } from "@/lib/equipe/regles";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { jetonDeUrl, nomDisque } from "@/server/equipe/photo-variantes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const size = { width: 1200, height: 630 } as const;
const LARGEUR_PHOTO = 504; // 4:5 à la hauteur de l'image (630)
const MARGE = 64; // zone sûre : au moins 60 px sur tous les bords
const LARGEUR_LOGO = 280; // logo rectangle 1229 × 521 → 280 × 119 px (≈ 23 % de 1200)
const HAUTEUR_LOGO = Math.round((LARGEUR_LOGO * 521) / 1229);
const LOGO_SOURCE = "public/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg";

/** Logo rectangle blanc, rastérisé à 2× (Satori lit le PNG, pas toujours le SVG) ; null si illisible. */
async function logoRectangle(): Promise<string | null> {
  try {
    const { default: sharp } = await import("sharp");
    const svg = await readFile(join(process.cwd(), LOGO_SOURCE));
    const png = await sharp(svg, { density: 200 })
      .resize(LARGEUR_LOGO * 2)
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

// hex-ok: l'image est rendue hors Tailwind ; valeurs de la route de Williams (GAB-HAB les remplacera).
const FOND = "#2a2520"; // hex-ok: OG image, no Tailwind runtime
const ACCENT_CLAIR = "#e8896a"; // hex-ok: OG image ; orange éclairci, lisible sur le fond sombre
const TEXTE = "#faf8f3"; // hex-ok: OG image, no Tailwind runtime

const CACHE_COURT = "public, max-age=300, s-maxage=300";
const NON_TROUVE = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** « l'Isère » → « Isère », « la Savoie » → « Savoie ». */
function departementNu(code: string | undefined): string | null {
  const nom = nomDepartement(code);
  if (!nom) return null;
  const nu = nom.replace(/^(l'|la |le |les )/i, "");
  return nu.charAt(0).toUpperCase() + nu.slice(1);
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (slug === SLUG_DIRIGEANT_PRINCIPAL) return NON_TROUVE();
  try {
    const membre = await getPublishedMember(slug);
    if (!membre || membre.slug !== slug) return NON_TROUVE();
    const publique = fichePublique(ficheDepuisMembre(membre).fiche);
    if (!publique) return NON_TROUVE();

    const mot =
      publique.accord === "f"
        ? "Collaboratrice Axion-IA.com"
        : publique.accord === "m"
          ? "Collaborateur Axion-IA.com"
          : "De l'équipe Axion-IA.com";
    const lieu = publique.ville ?? departementNu(publique.departement);

    let photoSrc: string | null = null;
    const jeton = jetonDeUrl(membre.photoUrl256);
    if (jeton && photoAffichable({ ...membre, status: "publie", erasureRequestedAt: null })) {
      try {
        // Variante SANS le logo carré incrusté : le logo rectangle est posé dans le panneau, pas sur la photo.
        const webp = await readFile(join(racinePublique(), nomDisque(jeton, 640, "webp", false)));
        const { default: sharp } = await import("sharp");
        const png = await sharp(webp)
          .resize(LARGEUR_PHOTO, size.height, { fit: "cover" })
          .png()
          .toBuffer();
        photoSrc = `data:image/png;base64,${png.toString("base64")}`;
      } catch {
        photoSrc = null; // photo illisible : l'image reste servie, sans portrait
      }
    }

    const logoSrc = await logoRectangle();

    const image = new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", background: FOND }}>
        {photoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page
          <img
            alt={`Portrait de ${publique.nom}`}
            src={photoSrc}
            width={LARGEUR_PHOTO}
            height={size.height}
            style={{ objectFit: "cover" }}
          />
        ) : null}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            padding: MARGE,
            color: TEXTE,
          }}
        >
          {logoSrc ? (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page */}
              <img alt="Axion-IA.com" src={logoSrc} width={LARGEUR_LOGO} height={HAUTEUR_LOGO} />
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              fontSize: 96,
              lineHeight: 1.05,
              marginTop: "auto",
              fontFamily: "serif",
            }}
          >
            {publique.nom}
          </div>
          <div style={{ display: "flex", fontSize: 34, marginTop: 24, color: TEXTE }}>{mot}</div>
          {lieu ? (
            <div style={{ display: "flex", fontSize: 34, marginTop: 8, color: ACCENT_CLAIR }}>
              {lieu}
            </div>
          ) : null}
        </div>
      </div>,
      { ...size },
    );
    const octets = await image.arrayBuffer();
    return new Response(octets, {
      headers: { "Content-Type": "image/png", "Cache-Control": CACHE_COURT },
    });
  } catch {
    return NON_TROUVE();
  }
}
