/**
 * Branche « épingles » de `sitemaps/images-fr.xml` (lot S-4, plan § 4.2).
 *
 * `entreesEpinglesSitemap` est PURE : elle reçoit les lignes lues en base et rend, par page, les
 * images à déclarer. Elle réutilise `preparerInfographie` (lot S-3) : l'URL d'image, le crédit
 * incomplet qui écarte une image de tiers et la licence viennent donc de la MÊME règle que la
 * page et le JSON-LD, pour que le plan du site déclare exactement ce que la page montre.
 *
 * Ce qui n'est jamais déclaré :
 *  - une page hors de la liste fermée (`ROUTES_AVEC_INFOGRAPHIES`) ;
 *  - une page redirigée en 301 (croisée secteur × prestation, #2694) ;
 *  - une image que la page n'affiche pas (au-delà des 8 plus récentes, crédit de tiers incomplet,
 *    type autre qu'épingle) ;
 *  - une image déjà déclarée par `sitemap-images-services.xml` (`dejaDeclarees`).
 *
 * `lireEpinglesPourSitemap` rend `[]` — et ne lit rien — interrupteur éteint ou base bouchon du
 * build ; une erreur de lecture est journalisée, jamais remontée (le plan de la galerie part).
 */
import { cibleSecteurPrestationVide } from "@/lib/redirections/secteurs-prestations-vides";
import {
  URL_LICENCE_CC_BY_4,
  URL_LICENCE_UNSPLASH_SITE,
  urlLicenceDesImages,
} from "@/lib/licence-images";
import {
  MAX_INFOGRAPHIES_PAR_PAGE,
  preparerInfographie,
  type InfographieAffichee,
  type LicenceAffichee,
  type LigneEpingleLue,
} from "./affichage";
import { affichageEpinglesActif, baseDuBuildBouchon } from "./interrupteur-affichage";
import { estRouteAvecInfographies } from "./routes-avec-infographies";

export interface ImageSitemapEpingle {
  loc: string;
  title: string;
  caption: string;
  license: string;
}

export interface EntreeSitemapEpingle {
  /** Chemin FR de la page (sans domaine). */
  chemin: string;
  images: ImageSitemapEpingle[];
  /** Date de réception la plus récente parmi les images déclarées (ISO). */
  lastmod: string;
}

/** `image:license` : suit la source, le tiers d'abord (mêmes valeurs que l'ImageObject, § 4.1). */
export function licenceSitemapDe(licence: LicenceAffichee): string {
  if (licence === "unsplash") return URL_LICENCE_UNSPLASH_SITE;
  if (licence === "cc-by-4.0") return URL_LICENCE_CC_BY_4;
  return urlLicenceDesImages();
}

function declarable(chemin: string): boolean {
  if (cibleSecteurPrestationVide(chemin) !== null) return false;
  return estRouteAvecInfographies(chemin);
}

export function entreesEpinglesSitemap(
  lignes: readonly LigneEpingleLue[],
  options: { dejaDeclarees?: ReadonlySet<string> } = {},
): EntreeSitemapEpingle[] {
  // Même ordre que la lecture de la page : les plus récentes d'abord.
  const triees = [...lignes].sort((a, b) => {
    const d = new Date(b.recueLe).getTime() - new Date(a.recueLe).getTime();
    if (d !== 0) return d;
    if (a.visuelId !== b.visuelId) return a.visuelId < b.visuelId ? -1 : 1;
    return a.index - b.index;
  });

  // Plafond appliqué AVANT le filtre des doublons : une image écartée plus loin ne libère pas de
  // place à une 9e, qui n'est pas affichée par la page.
  const parPage = new Map<string, InfographieAffichee[]>();
  for (const l of triees) {
    if (!declarable(l.chemin)) continue;
    const i = preparerInfographie(l);
    if (!i) continue;
    const liste = parPage.get(l.chemin) ?? [];
    if (liste.length >= MAX_INFOGRAPHIES_PAR_PAGE) continue;
    liste.push(i);
    parPage.set(l.chemin, liste);
  }

  const sortie: EntreeSitemapEpingle[] = [];
  for (const [chemin, liste] of parPage) {
    const retenues = liste.filter((i) => !options.dejaDeclarees?.has(i.src));
    if (retenues.length === 0) continue;
    sortie.push({
      chemin,
      images: retenues.map((i) => ({
        loc: i.src,
        title: i.legende,
        caption: i.texteAlt,
        license: licenceSitemapDe(i.licence),
      })),
      lastmod: retenues.map((i) => i.recueLe).sort()[retenues.length - 1] ?? retenues[0]!.recueLe,
    });
  }
  return sortie.sort((a, b) => (a.chemin < b.chemin ? -1 : a.chemin > b.chemin ? 1 : 0));
}

/** Plafond de lecture : 1 000 images par page au maximum côté Google, 8 côté site. */
const LECTURE_MAX = 1000;

export async function lireEpinglesPourSitemap(): Promise<LigneEpingleLue[]> {
  if (!affichageEpinglesActif()) return [];
  if (baseDuBuildBouchon()) return [];
  try {
    const { prisma } = await import("@/lib/prisma");
    return (await prisma.epingleSurPage.findMany({
      where: {
        retireeLe: null,
        type: "epingle",
        imageAsset: { isActive: true, deletedAt: null },
      },
      orderBy: [{ recueLe: "desc" }, { visuelId: "asc" }, { index: "asc" }],
      take: LECTURE_MAX,
      select: {
        visuelId: true,
        index: true,
        type: true,
        chemin: true,
        sha256: true,
        texteAlt: true,
        legende: true,
        texteInfographie: true,
        personne: true,
        recueLe: true,
        imageAsset: {
          select: {
            id: true,
            slug: true,
            filePath: true,
            fileHash: true,
            width: true,
            height: true,
            licenseType: true,
            photographerName: true,
            photographerUrl: true,
            sourceUrl: true,
          },
        },
      },
    })) as LigneEpingleLue[];
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "sitemap_epingles_echec",
        motif: err instanceof Error ? err.message : String(err),
      }),
    );
    return [];
  }
}
