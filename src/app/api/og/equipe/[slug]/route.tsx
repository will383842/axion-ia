// Image de partage (1200 × 630) de la page d'un membre de l'équipe — gabarit « v4 mixte » validé le 14/12/2026,
// IDENTIQUE pour toutes les personnes ; seules changent la famille de couleurs (`familleDePersonne`, charte § 5.1),
// le prénom, le libellé de rôle (`roleCollaborateur`, source unique), la ville et le portrait.
// GAUCHE (x 0-700) = style de la fiche : encre, lueurs de la famille, trame de points, logo RECTANGLE, prénom,
// souligné à la main, pastille « <rôle> à <Ville> ». DROITE (x 690-1200) = aplat de la famille, soleil, trois
// arches, portrait en voûte, cachet rotatif. Aucun autre visage, aucun nombre.
// Volontairement PAS un fichier `opengraph-image` du segment [slug] (il s'appliquerait à tous) et PAS
// `force-static` : la fiche est relue à chaque appel, une photo retirée ne doit pas rester figée.
// Satori ne lit pas le WebP (non vérifié sur la version installée) : la variante p640 est convertie en PNG.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { roleCollaborateur } from "@/lib/equipe/depuis-arrivee";
import { getPublishedMember } from "@/lib/equipe/collaborateurs";
import { nomDepartement } from "@/lib/equipe/departements";
import { familleDePersonne } from "@/lib/equipe/familles";
import { photoAffichable } from "@/lib/equipe/photo-publique";
import { SLUG_DIRIGEANT_PRINCIPAL } from "@/lib/equipe/regles";
import { fichePublique } from "@/lib/equipe/regles";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { jetonDeUrl, nomDisque } from "@/server/equipe/photo-variantes";

import { largeurEstimee, miseEnPagePastille, miseEnPagePrenom } from "./mise-en-page";
import { portraitEnVoute, VOUTE } from "./portrait-voute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const size = { width: 1200, height: 630 } as const;
const HAUTEUR_LOGO = 112; // logo rectangle 1229 × 521, à x48 y40
const LARGEUR_LOGO = Math.round((HAUTEUR_LOGO * 1229) / 521);
const LOGO_SOURCE = "public/images/axion-ia-logo-vectoriel-couleur.svg";
const X0 = 690; // début de la moitié droite

// hex-ok: l'image est rendue hors Tailwind ; valeurs de la charte (§ 4, § 5.1).
const ENCRE = "#14100e"; // hex-ok: encre, fond de la moitié gauche et texte sur l'or
const BLANC_CASSE = "#faf8f3"; // hex-ok: ivoire, prénom et accroche

const POLICES = (async () => {
  const lire = (f: string) => readFile(join(process.cwd(), "public/fonts", f));
  const [m800, m700] = await Promise.all([lire("Manrope-ExtraBold.ttf"), lire("Manrope-Bold.ttf")]);
  return [
    { name: "Manrope", data: m800, weight: 800 as const, style: "normal" as const },
    { name: "Manrope", data: m700, weight: 700 as const, style: "normal" as const },
  ];
})();
// Une lecture qui échoue (fichier absent) ne doit pas figer la promesse pour toujours.
const polices = () =>
  POLICES.catch(() => {
    return [] as Awaited<typeof POLICES>;
  });

/** Logo rectangle couleur (sa pilule blanche est dans le fichier), rastérisé à 2× ; null si illisible. */
async function logoRectangle(): Promise<string | null> {
  try {
    const { default: sharp } = await import("sharp");
    const svg = await readFile(join(process.cwd(), LOGO_SOURCE));
    const png = await sharp(svg, { density: 200 })
      .resize({ height: HAUTEUR_LOGO * 2 })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

const CACHE_COURT = "public, max-age=300, s-maxage=300";
const NON_TROUVE = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

const HAUT_PRENOM = 182;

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

    const famille = familleDePersonne(publique.accord);
    // « à Lyon » pour une ville ; pour un département seul, « dans le Finistère » / « dans l'Isère » (article conservé).
    const lieu = publique.ville
      ? `à ${publique.ville}`
      : nomDepartement(publique.departement)
        ? `dans ${nomDepartement(publique.departement)}`
        : null;

    let webp: Buffer | null = null;
    const jeton = jetonDeUrl(membre.photoUrl256);
    if (jeton && photoAffichable({ ...membre, status: "publie", erasureRequestedAt: null })) {
      try {
        // Variante SANS le logo carré incrusté : le logo rectangle est posé sur le fond, pas sur la photo.
        webp = await readFile(join(racinePublique(), nomDisque(jeton, 640, "webp", false)));
      } catch {
        webp = null; // photo illisible : l'image reste servie, silhouette neutre
      }
    }

    const [logoSrc, fonts, voute] = await Promise.all([
      logoRectangle(),
      polices(),
      portraitEnVoute(webp).catch(() => null),
    ]);
    const portraitSrc = voute ? `data:image/png;base64,${voute.toString("base64")}` : null;
    const prenom = miseEnPagePrenom(publique.nom);
    const pastille = miseEnPagePastille(roleCollaborateur(publique.accord), lieu);
    const largeurSouligne = Math.min(
      560,
      Math.max(...prenom.lignes.map((l) => largeurEstimee(l, prenom.corps))) * 0.8,
    );
    // Hauteur estimée du bloc de texte : on le remonte si un prénom en deux lignes et une pastille en
    // plusieurs lignes se cumulent, pour que l'accroche reste dans l'image.
    const hauteurBloc =
      prenom.lignes.length * prenom.corps +
      24 +
      22 +
      (pastille.lignes.length * pastille.corps * 1.3 + 26) +
      30 +
      36;
    const haut = Math.max(160, Math.min(HAUT_PRENOM, size.height - 24 - hauteurBloc));

    const image = new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          fontFamily: "Manrope",
          color: BLANC_CASSE,
          background: ENCRE,
        }}
      >
        {/* GAUCHE : lueurs de la famille et trame de points */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 700,
            height: size.height,
            display: "flex",
            backgroundImage: `radial-gradient(circle at 0% 100%, ${famille.g1} 0%, rgba(0,0,0,0) 60%)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 700,
            height: size.height,
            display: "flex",
            opacity: 0.33,
            backgroundImage: `radial-gradient(circle at 100% 0%, ${famille.g2} 0%, rgba(0,0,0,0) 60%)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 700,
            height: size.height,
            display: "flex",
            backgroundImage: "radial-gradient(rgba(255,255,255,0.13) 1.5px, rgba(0,0,0,0) 2px)",
            backgroundSize: "14px 14px",
          }}
        />

        {logoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page
          <img
            alt="Axion-IA.com"
            src={logoSrc}
            width={LARGEUR_LOGO}
            height={HAUTEUR_LOGO}
            style={{ position: "absolute", left: 48, top: 40 }}
          />
        ) : (
          <div
            style={{
              position: "absolute",
              left: 48,
              top: 40,
              display: "flex",
              fontSize: 44,
              fontWeight: 800,
            }}
          >
            Axion-IA.com
          </div>
        )}

        <div
          style={{
            position: "absolute",
            left: 48,
            top: haut,
            width: 630,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            {prenom.lignes.map((l, i) => (
              <div
                key={l}
                style={{
                  display: "flex",
                  fontSize: prenom.corps,
                  fontWeight: 800,
                  lineHeight: 1,
                  letterSpacing: -3,
                  color: BLANC_CASSE,
                }}
              >
                {i === prenom.lignes.length - 1 ? `${l},` : l}
              </div>
            ))}
          </div>
          {/* Souligné à la main : trait courbe arrondi de 7 px */}
          <svg
            width={Math.round(largeurSouligne)}
            height={24}
            viewBox="0 0 300 24"
            preserveAspectRatio="none"
            style={{ marginTop: 6 }}
          >
            <path
              d="M6 16 C 60 4, 120 22, 180 10 S 270 8, 294 14"
              fill="none"
              stroke={famille.sou}
              strokeWidth={7}
              strokeLinecap="round"
            />
          </svg>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 22,
              padding: "10px 24px",
              borderRadius: 999,
              background: famille.or,
              color: ENCRE,
              fontSize: pastille.corps,
              fontWeight: 800,
              lineHeight: 1.25,
              transform: "rotate(-2.5deg)",
            }}
          >
            {pastille.lignes.map((l) => (
              <div key={l} style={{ display: "flex" }}>
                {l}
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 30,
              fontSize: 30,
              fontWeight: 700,
              color: BLANC_CASSE,
            }}
          >
            Votre contact IA pour les entreprises
          </div>
        </div>

        {/* DROITE : couleurs de la famille (coordonnées de la maquette, retranchées de X0) */}
        <div
          style={{
            position: "absolute",
            left: X0,
            top: 0,
            width: size.width - X0,
            height: size.height,
            display: "flex",
            overflow: "hidden",
            backgroundImage: famille.fond,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 732 - X0,
              top: 40,
              width: 380,
              height: 380,
              borderRadius: 380,
              display: "flex",
              backgroundImage: famille.sol,
            }}
          />
          {[
            { x: 1100, y: 330, l: 100, h: 300, c: famille.ar[2] },
            { x: 712, y: 480, l: 90, h: 150, c: famille.ar[0] },
            { x: 1000, y: 520, l: 80, h: 110, c: famille.ar[1] },
          ].map((a) => (
            <div
              key={a.x}
              style={{
                position: "absolute",
                left: a.x - X0,
                top: a.y,
                width: a.l,
                height: a.h,
                borderRadius: `${a.l / 2}px ${a.l / 2}px 0 0`,
                display: "flex",
                background: a.c,
              }}
            />
          ))}
          {portraitSrc ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page
            <img
              alt={`Portrait de ${publique.nom}`}
              src={portraitSrc}
              width={VOUTE.l}
              height={VOUTE.h}
              style={{ position: "absolute", left: VOUTE.x - X0, top: VOUTE.y }}
            />
          ) : null}
          <div
            style={{
              position: "absolute",
              left: 1010 - X0,
              top: 36,
              width: 156,
              height: 156,
              borderRadius: 156,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              padding: 18,
              background: famille.or,
              color: ENCRE,
              fontSize: 20,
              fontWeight: 800,
              lineHeight: 1.2,
              transform: "rotate(-8deg)",
            }}
          >
            Une équipe partout en France
          </div>
        </div>
      </div>,
      { ...size, fonts },
    );
    const octets = await image.arrayBuffer();
    return new Response(octets, {
      headers: { "Content-Type": "image/png", "Cache-Control": CACHE_COURT },
    });
  } catch {
    return NON_TROUVE();
  }
}
