// Sert la photo publique d'un collaborateur à une adresse lisible :
// `/equipe/photo/<slug>-<collaboratrice|collaborateur>-axion-ia-<version>-<largeur>.<avif|webp>`.
// La base est relue à CHAQUE requête : la photo n'est servie que si la fiche est publiée, sans demande
// d'effacement et si `photoAffichable` le permet. Une seule adresse valide par photo (version ET mot).
// Le chemin disque ne vient jamais du nom demandé : il est reconstruit par `nomDisque`.

import { prisma } from "@/lib/prisma";
import { photoAffichable } from "@/lib/equipe/photo-publique";
import {
  accordPourPhoto,
  adressePhoto,
  analyserNomPhoto,
  motPhoto,
  versionPhoto,
} from "@/lib/equipe/photo-adresse";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { lireVariantePublique } from "@/server/equipe/photo-logo";
import { jetonDeUrl, type LargeurPhoto } from "@/server/equipe/photo-variantes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SELECT = {
  slug: true,
  status: true,
  category: true,
  photoKind: true,
  photoConsentAt: true,
  erasureRequestedAt: true,
  photoUrl256: true,
  photoUrl1024: true,
  apporteurReseauId: true,
  photoValideeAt: true,
  categoryAnswers: true,
} as const;

const CACHE_COURT = "public, max-age=300, s-maxage=300";

const NON_TROUVE = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

const TYPES = { avif: "image/avif", webp: "image/webp" } as const;

// ETag fort : version de la photo, largeur, format. Il change avec l'adresse (version). La variante servie
// est toujours sans logo (le logo est un calque du gabarit) : l'ancien « l » d'un navigateur ne correspond
// plus, il reçoit la photo sans logo. La fiche retirée répond 404 avant toute comparaison.
const etagPhoto = (version: string, largeur: number, format: string, logo: boolean) =>
  `"${version}-${largeur}-${format}-${logo ? "l" : "n"}"`;

const correspond = (entete: string | null, etag: string) =>
  entete !== null &&
  entete
    .split(",")
    .map((v) => v.trim())
    .some((v) => v === "*" || v === etag);

export async function GET(
  req: Request,
  { params }: { params: Promise<{ fichier: string }> },
): Promise<Response> {
  const { fichier } = await params;
  const nom = analyserNomPhoto(fichier);
  if (!nom) return NON_TROUVE();
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return NON_TROUVE();

  try {
    const m = await prisma.teamMember.findFirst({
      where: { slug: nom.slug, status: "publie", erasureRequestedAt: null },
      select: SELECT,
    });
    if (m) {
      if (!photoAffichable(m)) return NON_TROUVE();
      const jeton = jetonDeUrl(m.photoUrl256);
      if (!jeton || versionPhoto(jeton) !== nom.version) return NON_TROUVE();
      if (nom.mot !== motPhoto(accordPourPhoto(m.categoryAnswers))) return NON_TROUVE();
      // La variante servie est toujours sans logo : l'étiquette ne dépend plus de l'interrupteur.
      const etag = etagPhoto(nom.version, nom.largeur, nom.format, false);
      const commun = {
        ETag: etag,
        // Courte durée : un retrait doit se voir vite, y compris côté CDN.
        "Cache-Control": CACHE_COURT,
        Vary: "Accept-Encoding",
      };
      if (correspond(req.headers.get("if-none-match"), etag)) {
        return new Response(null, { status: 304, headers: commun });
      }
      // Toujours la variante sans logo (le logo est un calque du gabarit).
      const octets = await lireVariantePublique(
        racinePublique(),
        jeton,
        nom.largeur as LargeurPhoto,
        nom.format,
      );
      return new Response(new Uint8Array(octets), {
        headers: {
          ...commun,
          "Content-Type": TYPES[nom.format],
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // Aucune fiche publiée à ce nom : la page a peut-être changé de ville (ancienne adresse).
    const apres = await prisma.teamMember.findFirst({
      where: { previousSlugs: { has: nom.slug }, status: "publie", erasureRequestedAt: null },
      select: SELECT,
    });
    if (!apres || !photoAffichable(apres)) return NON_TROUVE();
    const jeton = jetonDeUrl(apres.photoUrl256);
    if (!jeton || versionPhoto(jeton) !== nom.version) return NON_TROUVE();
    const accord = accordPourPhoto(apres.categoryAnswers);
    if (nom.mot !== motPhoto(accord)) return NON_TROUVE();
    return new Response(null, {
      status: 301,
      headers: {
        Location: adressePhoto({ slug: apres.slug, accord, jeton }, nom.largeur, nom.format),
        "Cache-Control": CACHE_COURT,
      },
    });
  } catch {
    return NON_TROUVE();
  }
}
