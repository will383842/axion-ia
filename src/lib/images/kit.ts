/**
 * Formats du kit réseaux sociaux (lot 8) : 1080 × 1080, 1080 × 1350, 1080 × 1920, 1000 × 1500 et
 * 1280 × 720, générés par le module d'images, avec les mêmes règles de style que le canevas partagé
 * (mêmes rôles, même socle, mêmes polices). Tout est un template : aucune donnée propre à une
 * personne n'est écrite ici, elle vient du rôle (`collaborateur`, `article`, …).
 *
 * Plus qu'un rendu : chaque sortie est BORNÉE à 300 Ko (JPEG ou PNG), dimensions exactes. Une
 * photo en pleine page pèse 1 à 2 Mo en PNG brut : on repasse alors en PNG à palette, puis en JPEG.
 *
 * ⚠️ Serveur seulement (sharp). Aucun import de `@/env`, `@/lib/brand`.
 */
import { OCTETS_MAX, borner, type TypeMime } from "./borne";
import { FORMATS, type NomFormat } from "./formats";
import { IMAGES_VERSION } from "./cache";
import { altImage, rendreImage } from "./index";
import type { DonneesEntree, Role } from "./regles";
import { parametresSignes } from "./url";

/** Poids maximal d'une image du kit : 300 Ko (la borne est celle du module : `borne.ts`). */
export const OCTETS_MAX_KIT = OCTETS_MAX;

export interface FormatKit {
  /** Identifiant stable, utilisé dans l'URL : `/api/og/kit/<id>`. */
  id: string;
  format: NomFormat;
  l: number;
  h: number;
  libelle: string;
}

export const FORMATS_KIT: readonly FormatKit[] = [
  { id: "carre", format: "carre", ...FORMATS.carre, libelle: "Carré" },
  { id: "portrait-4-5", format: "portrait45", ...FORMATS.portrait45, libelle: "Portrait 4:5" },
  { id: "story", format: "story", ...FORMATS.story, libelle: "Story et vertical 9:16" },
  { id: "epingle", format: "epingle", ...FORMATS.epingle, libelle: "Épingle 2:3" },
  { id: "miniature", format: "miniature", ...FORMATS.miniature, libelle: "Miniature 16:9" },
];

/** Chemin (relatif) de la route du kit : `src/app/api/og/kit/[format]/route.ts`. */
export const CHEMIN_KIT = "/api/og/kit";

/**
 * URL (relative) d'une image du kit : `/api/og/kit/<format>?role=<rôle>&d=…&v=…&s=…`. Le rôle est
 * dans la requête, comme la route le lit, et entre dans la signature. Sans clé de signature :
 * carte « marque » neutre (la route rend alors le repli). Testée contre la route elle-même.
 */
export function urlKit<R extends Role>(
  format: string,
  role: R,
  donnees: DonneesEntree<R>,
): string | null {
  const f = formatKit(format);
  if (!f) return null;
  const signes = parametresSignes(role, donnees);
  if (!signes) return `${CHEMIN_KIT}/${f.id}?role=marque&v=${IMAGES_VERSION}`;
  return `${CHEMIN_KIT}/${f.id}?${new URLSearchParams({ role, ...Object.fromEntries(signes) }).toString()}`;
}

/** Formes acceptées en entrée : identifiant, nom du module ou dimensions (`1080x1350`). */
export function formatKit(demande: string): FormatKit | null {
  const d = demande.trim().toLowerCase().replace("×", "x");
  return FORMATS_KIT.find((f) => f.id === d || f.format === d || `${f.l}x${f.h}` === d) ?? null;
}

export interface ImageKit {
  octets: Buffer;
  typeMime: "image/png" | "image/jpeg";
  l: number;
  h: number;
  alt: string;
}

/** Rend un rôle dans un format du kit, sous 300 Ko, dimensions exactes. */
export async function rendreImageKit<R extends Role>(
  role: R,
  donnees: DonneesEntree<R>,
  format: NomFormat,
): Promise<ImageKit> {
  const reponse = await rendreImage(role, donnees, format);
  const brut = Buffer.from(await reponse.arrayBuffer());
  // `rendreImage` borne déjà, et peut avoir repassé l'image en JPEG (photo trop lourde pour une
  // palette PNG : repli prévu, voir `borne.ts`). `borner` suppose un PNG en entrée : lui rendre un
  // JPEG sous le plafond le ferait étiqueter `image/png`. On lit donc le type réel de la réponse.
  const typeReponse: TypeMime =
    reponse.headers.get("Content-Type") === "image/jpeg" ? "image/jpeg" : "image/png";
  if (typeReponse === "image/jpeg" && brut.length <= OCTETS_MAX) {
    return {
      octets: brut,
      typeMime: typeReponse,
      ...FORMATS[format],
      alt: altImage(role, donnees),
    };
  }
  const { octets, typeMime } = await borner(brut);
  return { octets, typeMime, ...FORMATS[format], alt: altImage(role, donnees) };
}

/** Données structurées `ImageObject` d'une image du kit (le texte alternatif sert de description). */
export function imageObjetKit(url: string, f: FormatKit, alt: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    contentUrl: url,
    url,
    width: f.l,
    height: f.h,
    caption: alt,
    description: alt,
  };
}
