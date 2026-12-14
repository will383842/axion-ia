// Image de partage (1200 × 630) de la page d'un membre de l'équipe, à la charte Axion-IA.com (§ 3, § 7, § 13.5) :
// fond mocha à halo brique, logo RECTANGLE couleur de 300 px en haut à gauche (la pilule blanche le protège
// sur mocha), prénom en Manrope 800, « Collaboratrice Axion-IA.com à Lyon », portrait en arche et un cachet
// rond qui porte la carte de France des villes publiées (même source que la carte de la fiche) avec la ville
// de la personne mise en avant. Aucun autre visage ; aucun nombre sous 5 collaborateurs publiés.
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

import { lireDonneesCarteOg, RAPPORT_CARTE, SEUIL_NOMBRE_AFFICHE, svgCarteOg } from "./carte-og";
import { miseEnPagePrenom } from "./mise-en-page";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const size = { width: 1200, height: 630 } as const;
const MARGE = 64; // zone sûre : au moins 60 px sur tous les bords
const LARGEUR_LOGO = 300; // logo rectangle 1229 × 521 → 300 × 127 px (25 % de 1200)
const HAUTEUR_LOGO = Math.round((LARGEUR_LOGO * 521) / 1229);
const LOGO_SOURCE = "public/images/axion-ia-logo-vectoriel-couleur.svg";
const PORTRAIT = { x: 736, y: 64, l: 400, h: 502 } as const; // arche 4:5
const CACHET = 300; // diamètre du cachet de la carte

// hex-ok: l'image est rendue hors Tailwind ; valeurs de la charte (§ 4, § 5.1).
const MOCHA = "#2a2520"; // hex-ok: mocha
const MOCHA_DOUX = "#3d362f"; // hex-ok: mocha doux, dégradé
const BRIQUE = "#b23f16"; // hex-ok: orange brique, halo et repli de portrait
const IVOIRE_CHAUD = "#f7f3ea"; // hex-ok: texte clair sur mocha
const IVOIRE = "#faf8f3"; // hex-ok: liseré du portrait et du cachet
const OR_CLAIR = "#f2c867"; // hex-ok: or clair, lisible sur mocha (9,56:1)
const CREME = "#fff4dc"; // hex-ok: crème de la fiche (--color-carte-creme)

const POLICES = (async () => {
  const lire = (f: string) => readFile(join(process.cwd(), "public/fonts", f));
  const [m800, m700, fi] = await Promise.all([
    lire("Manrope-ExtraBold.ttf"),
    lire("Manrope-Bold.ttf"),
    lire("Fraunces-Italic.ttf"),
  ]);
  return [
    { name: "Manrope", data: m800, weight: 800 as const, style: "normal" as const },
    { name: "Manrope", data: m700, weight: 700 as const, style: "normal" as const },
    { name: "Fraunces", data: fi, weight: 400 as const, style: "italic" as const },
  ];
})();
// Une lecture qui échoue (fichier absent) ne doit pas figer la promesse pour toujours.
const polices = () =>
  POLICES.catch(() => {
    return [] as Awaited<typeof POLICES>;
  });

/** Logo rectangle couleur, rastérisé à 2× (Satori lit le PNG, pas toujours le SVG) ; null si illisible. */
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

/** Portrait 4:5 découpé en arche (haut arrondi) avec un liseré ivoire ; calé en haut : jamais coupé aux yeux. */
async function portraitEnArche(webp: Buffer | null, initiale: string): Promise<string> {
  const { default: sharp } = await import("sharp");
  const k = 1.5;
  const l = Math.round(PORTRAIT.l * k);
  const h = Math.round(PORTRAIT.h * k);
  const r = Math.round(l / 2);
  const liseré = 8 * k;
  const arche = (rr: number, dx: number) =>
    `<path d="M${dx} ${h - dx}V${r}A${rr} ${rr} 0 0 1 ${l - dx} ${r}V${h - dx}Z"/>`;
  const masque = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><g fill="#fff">${arche(r - 0, 0)}</g></svg>`,
  );
  let fond: Buffer;
  if (webp) {
    fond = await sharp(webp).resize(l, h, { fit: "cover", position: "top" }).png().toBuffer();
  } else {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BRIQUE}"/><stop offset="1" stop-color="${MOCHA_DOUX}"/></linearGradient></defs><rect width="${l}" height="${h}" fill="url(#g)"/><text x="${l / 2}" y="${h * 0.66}" text-anchor="middle" font-family="serif" font-style="italic" font-size="${h * 0.5}" fill="${IVOIRE_CHAUD}">${initiale}</text></svg>`;
    fond = await sharp(Buffer.from(svg)).png().toBuffer();
  }
  const intérieur = await sharp(fond)
    .composite([{ input: masque, blend: "dest-in" }])
    .png()
    .toBuffer();
  // Liseré : arche ivoire un peu plus grande sous l'arche de la photo réduite.
  const interne = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><g fill="#fff"><path d="M${liseré} ${h}V${r}A${r - liseré} ${r - liseré} 0 0 1 ${l - liseré} ${r}V${h}Z"/></g></svg>`,
  );
  const photo = await sharp(intérieur)
    .resize(l - 2 * liseré, h - liseré, { fit: "cover", position: "top" })
    .png()
    .toBuffer();
  const photoMasquee = await sharp({
    create: { width: l, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: photo, left: liseré, top: liseré },
      { input: interne, blend: "dest-in" },
    ])
    .png()
    .toBuffer();
  const cadre = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><g fill="${IVOIRE}">${arche(r, 0)}</g></svg>`,
    ),
  )
    .composite([{ input: photoMasquee }])
    .png()
    .toBuffer();
  return `data:image/png;base64,${cadre.toString("base64")}`;
}

/** Carte de France rastérisée dans le cachet rond. */
async function cachetCarte(svg: string): Promise<string | null> {
  try {
    const { default: sharp } = await import("sharp");
    const largeur = Math.round(CACHET * 0.74 * 2);
    const png = await sharp(Buffer.from(svg), { density: 144 }).resize(largeur).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

const CACHE_COURT = "public, max-age=300, s-maxage=300";
const NON_TROUVE = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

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
        webp = null; // photo illisible : l'image reste servie, portrait de repli
      }
    }

    const [logoSrc, donnees, fonts] = await Promise.all([
      logoRectangle(),
      lireDonneesCarteOg(slug),
      polices(),
    ]);
    const portraitSrc = await portraitEnArche(webp, publique.nom.charAt(0).toUpperCase()).catch(
      () => null,
    );
    const carteSrc = await cachetCarte(svgCarteOg(donnees));
    const nombre = donnees.total >= SEUIL_NOMBRE_AFFICHE ? donnees.total : null;
    const prenom = miseEnPagePrenom(publique.nom);
    const lieuCorps = lieu && lieu.length > 16 ? 34 : 40;

    const image = new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          fontFamily: "Manrope",
          color: IVOIRE_CHAUD,
          backgroundImage: `radial-gradient(circle at 80% 48%, rgba(178,63,22,0.62), rgba(178,63,22,0) 52%), linear-gradient(135deg, ${MOCHA}, ${MOCHA_DOUX})`,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            position: "absolute",
            left: MARGE,
            top: MARGE,
            bottom: MARGE,
            width: 520,
          }}
        >
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page
            <img alt="Axion-IA.com" src={logoSrc} width={LARGEUR_LOGO} height={HAUTEUR_LOGO} />
          ) : (
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>Axion-IA.com</div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {prenom.lignes.map((l) => (
                <div
                  key={l}
                  style={{
                    display: "flex",
                    fontSize: prenom.corps,
                    fontWeight: 800,
                    lineHeight: 0.98,
                    letterSpacing: -4,
                  }}
                >
                  {l}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", fontSize: 36, fontWeight: 700, marginTop: 14 }}>
              {mot}
            </div>
            {lieu ? (
              <div
                style={{
                  display: "flex",
                  fontSize: lieuCorps,
                  fontWeight: 800,
                  marginTop: 2,
                  color: OR_CLAIR,
                }}
              >
                {lieu}
              </div>
            ) : null}
          </div>
        </div>

        {portraitSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page
          <img
            alt={`Portrait de ${publique.nom}`}
            src={portraitSrc}
            width={PORTRAIT.l}
            height={PORTRAIT.h}
            style={{ position: "absolute", left: PORTRAIT.x, top: PORTRAIT.y }}
          />
        ) : null}

        <div
          style={{
            position: "absolute",
            left: 552,
            top: 232,
            width: CACHET,
            height: CACHET,
            borderRadius: CACHET,
            background: CREME,
            border: `7px solid ${IVOIRE}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 18px 40px rgba(0,0,0,0.35)",
          }}
        >
          {carteSrc ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas une page
            <img
              alt="Carte de France des collaborateurs"
              src={carteSrc}
              width={Math.round(CACHET * 0.74)}
              height={Math.round((CACHET * 0.74) / RAPPORT_CARTE)}
            />
          ) : null}
        </div>

        <div
          style={{
            position: "absolute",
            left: 560,
            top: size.height - MARGE - 56,
            display: "flex",
            alignItems: "center",
            height: 54,
            padding: "0 26px",
            borderRadius: 27,
            background: OR_CLAIR,
            color: MOCHA,
            fontSize: 26,
            fontWeight: 800,
            transform: "rotate(-3deg)",
          }}
        >
          {nombre !== null
            ? `${nombre} collaborateurs · partout en France`
            : "Une équipe partout en France"}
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
