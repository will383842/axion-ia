// Sert la photo publique d'un collaborateur à une adresse lisible :
// `/equipe/photo/<slug>-<collaboratrice|collaborateur>-axion-ia-<version>[-l2]-<largeur>.<avif|webp>` (`-l2`
// seulement si l'interrupteur `equipe.logo_photo` est allumé).
// La base est relue à CHAQUE requête : la photo n'est servie que si la fiche est publiée, sans demande
// d'effacement et si `photoAffichable` le permet. Une seule adresse valide par photo (version ET mot) ; une
// adresse à l'ancien mot redirige vers la bonne.
// Le chemin disque ne vient jamais du nom demandé : il est reconstruit par `nomDisque`.

import { prisma } from "@/lib/prisma";
import { photoAffichable } from "@/lib/equipe/photo-publique";
import {
  accordPourPhoto,
  adressePhoto,
  analyserNomPhoto,
  logoPourLargeur,
  motPhoto,
  versionPhoto,
} from "@/lib/equipe/photo-adresse";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { lireVariantePublique } from "@/server/equipe/photo-logo";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { jetonDeUrl, VERSION_LOGO_PHOTO, type LargeurPhoto } from "@/server/equipe/photo-variantes";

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

// ETag fort : version de la photo, largeur, format, présence ET version du logo. Il change avec l'adresse
// (version), avec l'interrupteur du logo et avec la version du logo ; la fiche retirée répond 404 avant
// toute comparaison.
const etagPhoto = (version: string, largeur: number, format: string, logo: boolean) =>
  `"${version}-${largeur}-${format}-${logo ? VERSION_LOGO_PHOTO : "n"}"`;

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
      const accordM = accordPourPhoto(m.categoryAnswers);
      // État du logo lu UNE fois pour toute la requête (adresse, redirection, ETag, fichier servi).
      const interrupteur = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto);
      const logoActif = logoPourLargeur(nom.largeur, interrupteur);
      // Ancien mot (l'accord a été changé) : 301 vers l'adresse au bon mot, déjà dans son état de logo, donc
      // servie sans autre redirection. La courte durée de cache évite une boucle si l'accord change encore.
      if (nom.mot !== motPhoto(accordM)) {
        return new Response(null, {
          status: 301,
          headers: {
            Location: adressePhoto(
              { slug: m.slug, accord: accordM, jeton },
              nom.largeur,
              nom.format,
              logoActif,
            ),
            "Cache-Control": CACHE_COURT,
          },
        });
      }
      // Une seule adresse est servie selon l'état : allumé = `l2`, éteint = l'adresse d'avant. L'autre forme
      // redirige vers elle (mêmes largeur et format) : 301 vers `l2` (adresse durable), 302 vers l'ancienne
      // (provisoire, tant que l'interrupteur est éteint). Chaque cible est servie, jamais redirigée : aucune boucle.
      if (nom.logo !== logoActif) {
        return new Response(null, {
          // La vignette 256 n'a JAMAIS de logo : sa cible sans logo est durable, que l'interrupteur soit allumé ou non.
          status: interrupteur || nom.largeur === 256 ? 301 : 302,
          headers: {
            Location: adressePhoto(
              { slug: m.slug, accord: accordM, jeton },
              nom.largeur,
              nom.format,
              logoActif,
            ),
            "Cache-Control": CACHE_COURT,
          },
        });
      }
      const etag = etagPhoto(nom.version, nom.largeur, nom.format, logoActif);
      const commun = {
        ETag: etag,
        // Courte durée : un retrait doit se voir vite, y compris côté CDN.
        "Cache-Control": CACHE_COURT,
        Vary: "Accept-Encoding",
      };
      if (correspond(req.headers.get("if-none-match"), etag)) {
        return new Response(null, { status: 304, headers: commun });
      }
      // Logo Axion-IA.com incrusté dans le fichier si `equipe.logo_photo` est allumé, sinon sans logo.
      const octets = await lireVariantePublique(
        racinePublique(),
        jeton,
        nom.largeur as LargeurPhoto,
        nom.format,
        logoActif,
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
    const logoApres = logoPourLargeur(
      nom.largeur,
      await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto),
    );
    return new Response(null, {
      status: 301,
      headers: {
        Location: adressePhoto(
          { slug: apres.slug, accord, jeton },
          nom.largeur,
          nom.format,
          logoApres,
        ),
        "Cache-Control": CACHE_COURT,
      },
    });
  } catch {
    return NON_TROUVE();
  }
}
