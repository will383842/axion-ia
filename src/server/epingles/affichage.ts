/**
 * Mise en forme, côté lecture, d'une image d'épingle à afficher sur une page (lot S-3, plan § 3.1).
 *
 * Fonctions PURES : aucune base, aucun fichier. La lecture (`lecture-page.ts`) leur passe les
 * lignes `EpingleSurPage` + `ImageAsset`, le composant et le JSON-LD ne lisent que le résultat.
 *
 * Ce que ce module garantit :
 *  - la licence AFFICHÉE ne vient jamais d'une valeur par défaut : une valeur inconnue devient
 *    « tous droits réservés » (le plus prudent), jamais CC BY 4.0 ;
 *  - toute image maison où apparaît une personne est « tous droits réservés », quelle que soit la
 *    licence écrite sur l'`ImageAsset` (décision D3) ; une photo de tiers (Unsplash) garde sa
 *    licence et son crédit, même avec Williams dessus ;
 *  - une image de tiers dont le crédit est incomplet N'EST PAS AFFICHÉE (un crédit absent est
 *    pire qu'une image absente) ;
 *  - les largeurs annoncées dans `srcSet` sont les largeurs RÉELLES des variantes que le
 *    pipeline d'import produit (`withoutEnlargement`), pas celles du catalogue.
 */
import { imageEstUnLogo } from "@/content/galerie/classement";
import { SITE_URL } from "@/lib/site-url";

export const MAX_INFOGRAPHIES_PAR_PAGE = 8;

export type LicenceAffichee = "cc-by-4.0" | "all-rights-reserved" | "unsplash";
export type PersonneAffichee = "aucune" | "williams";

/** Variantes WebP du pipeline d'import (`WEBP_VARIANTS`), du plus petit au plus grand. */
const VARIANTES = [
  { nom: "sm", largeur: 640 },
  { nom: "md", largeur: 960 },
  { nom: "lg", largeur: 1200 },
  { nom: "xl", largeur: 1920 },
] as const;

type NomVariante = (typeof VARIANTES)[number]["nom"];

/** Ligne lue en base (sous-ensemble utile). */
export interface LigneEpingleLue {
  visuelId: string;
  index: number;
  type: string;
  chemin: string;
  sha256: string;
  texteAlt: string;
  legende: string;
  texteInfographie: string | null;
  personne: string;
  recueLe: Date | string;
  imageAsset: {
    id: string;
    slug: string;
    filePath: string;
    fileHash: string | null;
    width: number;
    height: number;
    licenseType: string;
    photographerName: string | null;
    photographerUrl: string | null;
    sourceUrl: string | null;
  };
}

/** Image prête à afficher : JSON sérialisable (passe par `unstable_cache`). */
export interface InfographieAffichee {
  visuelId: string;
  index: number;
  type: string;
  chemin: string;
  /** Valeur de `data-epingle` : `vis_…`, ou `vis_…#<index>` au-delà de la première image. */
  marqueur: string;
  src: string;
  srcSet: string;
  largeur: number;
  hauteur: number;
  texteAlt: string;
  legende: string;
  texteInfographie: string | null;
  personne: PersonneAffichee;
  licence: LicenceAffichee;
  photographe: string | null;
  urlPhotographe: string | null;
  urlPhoto: string | null;
  recueLe: string;
}

/** `https://` seulement : jamais un lien `javascript:` ou `http:` venu d'une base. */
export function lienHttpsOuNull(v: string | null | undefined): string | null {
  const s = v?.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Variantes réellement produites pour une source de `largeurSource` px. */
export function variantesReelles(largeurSource: number): { nom: NomVariante; largeur: number }[] {
  const sortie: { nom: NomVariante; largeur: number }[] = [];
  for (const v of VARIANTES) {
    // Même règle que l'import : `sm` existe toujours, les autres seulement si la source est assez large.
    if (largeurSource < v.largeur && v.nom !== "sm") continue;
    sortie.push({ nom: v.nom, largeur: Math.min(v.largeur, largeurSource) });
  }
  return sortie;
}

/** Nom parlant du fichier, ou `null` si le slug n'a pas la forme `<nom>-<8 premiers car. de l'id>`. */
export function nomParlantDe(slug: string, id: string): string | null {
  const suffixe = `-${id.slice(0, 8)}`;
  if (!slug.endsWith(suffixe)) return null;
  const nom = slug.slice(0, -suffixe.length);
  return /^[a-z0-9-]{3,80}$/.test(nom) ? nom : null;
}

function licenceDe(licenseType: string, personne: PersonneAffichee, slug: string): LicenceAffichee {
  // Le tiers d'abord (même priorité que `licence.ts`) : une photo Unsplash où Williams apparaît
  // reste sous la licence d'Unsplash, crédit du photographe compris ; Axion n'en est jamais
  // déclaré détenteur. Le lien vers Williams passe par `personne` (`about` du JSON-LD).
  if (licenseType === "unsplash") return "unsplash";
  if (personne === "williams") return "all-rights-reserved";
  // Un logo d'Axion IA reste tous droits réservés, quoi que dise la colonne `licenseType`.
  if (imageEstUnLogo({ slug })) return "all-rights-reserved";
  if (licenseType === "cc-by-4.0") return "cc-by-4.0";
  return "all-rights-reserved";
}

/**
 * Transforme une ligne en image à afficher, ou `null` si elle ne doit pas l'être
 * (type autre qu'épingle en V1, crédit d'un tiers incomplet).
 */
export function preparerInfographie(l: LigneEpingleLue): InfographieAffichee | null {
  if (l.type !== "epingle") return null;
  const a = l.imageAsset;
  if (!(a.width > 0) || !(a.height > 0)) return null;

  const personne: PersonneAffichee = l.personne === "williams" ? "williams" : "aucune";
  const licence = licenceDe(a.licenseType, personne, a.slug);

  let photographe: string | null = null;
  let urlPhotographe: string | null = null;
  let urlPhoto: string | null = null;
  if (licence === "unsplash") {
    photographe = a.photographerName?.trim() || null;
    urlPhotographe = lienHttpsOuNull(a.photographerUrl);
    urlPhoto = lienHttpsOuNull(a.sourceUrl);
    // Crédit incomplet : l'image ne s'affiche pas (jamais sous une licence qui n'est pas la sienne).
    if (!photographe || !urlPhoto) return null;
  }

  const variantes = variantesReelles(a.width);
  const demandee = /image-(sm|md|lg|xl)\.webp$/.exec(a.filePath)?.[1];
  const principale = variantes.find((v) => v.nom === demandee) ?? variantes[variantes.length - 1];
  if (!principale) return null;
  const retenues = variantes.slice(0, variantes.indexOf(principale) + 1);

  const racine = SITE_URL.replace(/\/+$/, "");
  const nom = nomParlantDe(a.slug, a.id);
  const fichier = (v: NomVariante) => (nom ? `${nom}-${v}.webp` : `image-${v}.webp`);
  const empreinte = (a.fileHash?.trim() || l.sha256).slice(0, 12).toLowerCase();
  const url = (v: NomVariante) => `${racine}/image-bank/${a.id}/${fichier(v)}?v=${empreinte}`;

  return {
    visuelId: l.visuelId,
    index: l.index,
    type: l.type,
    chemin: l.chemin,
    marqueur: l.index > 0 ? `${l.visuelId}#${l.index}` : l.visuelId,
    src: url(principale.nom),
    srcSet: retenues.map((v) => `${url(v.nom)} ${v.largeur}w`).join(", "),
    largeur: a.width,
    hauteur: a.height,
    texteAlt: l.texteAlt,
    legende: l.legende,
    texteInfographie: l.texteInfographie?.trim() ? l.texteInfographie : null,
    personne,
    licence,
    photographe,
    urlPhotographe,
    urlPhoto,
    recueLe: (l.recueLe instanceof Date ? l.recueLe : new Date(l.recueLe)).toISOString(),
  };
}
