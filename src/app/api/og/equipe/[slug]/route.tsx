// Image de partage (1200 × 630) de la page d'un collaborateur de l'équipe : sa photo, son prénom, la
// ligne « Collaboratrice Axion-IA.com · Lyon » et « Axion-IA.com ». Servie à /api/og/equipe/<slug>.
// Volontairement PAS un fichier `opengraph-image` du segment [slug] (il s'appliquerait à tous) et PAS
// `force-static` : la fiche est relue à chaque appel, une photo retirée ne doit pas rester figée.
// Satori ne lit pas le WebP (non vérifié sur la version installée) : la variante p640 est convertie en PNG.
import { ImageResponse } from "next/og";

import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { getPublishedMember } from "@/lib/equipe/collaborateurs";
import { nomDepartement } from "@/lib/equipe/departements";
import { photoAffichable } from "@/lib/equipe/photo-publique";
import { SLUG_DIRIGEANT_PRINCIPAL } from "@/lib/equipe/regles";
import { fichePublique } from "@/lib/equipe/regles";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { lireVariantePublique } from "@/server/equipe/photo-logo";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const size = { width: 1200, height: 630 } as const;
const LARGEUR_PHOTO = 504; // 4:5 à la hauteur de l'image (630)

// hex-ok: l'image est rendue hors Tailwind ; valeurs de la route de Williams (GAB-HAB les remplacera).
const FOND = "#2a2520"; // hex-ok: OG image, no Tailwind runtime
const ACCENT = "#b23f16"; // hex-ok: OG image, no Tailwind runtime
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
    const ligne = lieu ? `${mot} · ${lieu}` : mot;

    let photoSrc: string | null = null;
    const jeton = jetonDeUrl(membre.photoUrl256);
    if (jeton && photoAffichable({ ...membre, status: "publie", erasureRequestedAt: null })) {
      try {
        const webp = await lireVariantePublique(racinePublique(), jeton, 640, "webp");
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
            padding: 64,
            color: TEXTE,
          }}
        >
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
          <div style={{ display: "flex", fontSize: 34, marginTop: 24, color: TEXTE }}>{ligne}</div>
          <div
            style={{
              display: "flex",
              fontSize: 32,
              marginTop: "auto",
              color: ACCENT,
              fontWeight: 700,
            }}
          >
            Axion-IA.com
          </div>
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
