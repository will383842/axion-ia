/**
 * Content Generator — Sélection de l'image hero (Option A : Unsplash primaire).
 *
 * Décision Will 2026-06-16 : les articles content-gen doivent porter une PHOTO
 * Unsplash fraîche, plus seulement une image-bank. Unsplash = photos réelles
 * (PAS de l'IA générative) → compatible avec la doctrine [[feedback_no_dalle_images]]
 * (0 image IA).
 *
 * MAJ Will 2026-06-21 : « Unsplash UNIQUEMENT ». Le fallback image-bank est
 * désormais DÉSACTIVÉ par défaut (les héros publiés ne doivent plus venir de la
 * banque interne). Il reste réactivable via `HERO_IMAGE_BANK_FALLBACK=true`.
 *
 * Pipeline :
 *   1. Unsplash (si clé + provider activé) : recherche par mot-clé → meilleure
 *      photo libre (orientation paysage, content_filter high). On hotlinke l'URL
 *      `images.unsplash.com` (déjà whitelistée dans next.config remotePatterns ;
 *      hotlink = recommandé par les CGU Unsplash pour le comptage des vues).
 *      L'attribution photographe (CGU §6) est portée par `photographerName/Url`
 *      et persistée sur l'Article (cf. content-publish-worker), rendue par
 *      <UnsplashCredit/>.
 *   2. Fallback image-bank (`assignHeroImage`) : UNIQUEMENT si
 *      `HERO_IMAGE_BANK_FALLBACK=true` (désactivé par défaut — Unsplash only).
 *   3. null : aucune source (ou Unsplash indisponible) → le worker logue
 *      `hero_image_pending`.
 *
 * Le worker ne dépend QUE de ce module pour la hero ; il n'appelle plus
 * `assignHeroImage` directement.
 *
 * 🔄 F122 (19/12/2026) — décision de la direction : les NOUVEAUX articles reprennent des photos
 * Unsplash (elle remplace la règle v3.4 « fin des photos Unsplash »). Photos ACTIVES par défaut ;
 * `HERO_PHOTOS_LEGACY=false` les coupe. Échec, clé absente ou aucune photo pertinente = `null` :
 * la page affiche l'illustration de sa rubrique, jamais de blocage, jamais de photo hors sujet
 * (plus de requête générique de dernier recours).
 */

import { assignHeroImage, type AssignHeroImageInput } from "./assign-hero-image";
import {
  findQualityUnsplashPhoto,
  unsplashProvider,
  type UnsplashSelectedPhoto,
} from "../providers/unsplash";
import { buildTopic, imageQualityEnabled } from "./photo-quality";
import { heroPhotosActif } from "./interrupteur-photos";
import { loadUsedPhotoKeys, makePhotoGate } from "./used-photos";

export interface SelectHeroImageInput extends AssignHeroImageInput {
  /** Pour la traçabilité cost/audit du provider Unsplash. */
  readonly jobId: string;
  readonly contentType: string;
  /** Simulation : ne réserve aucune photo (aperçu du rattrapage). */
  readonly dryRun?: boolean;
  /** Clés de photos à écarter en plus (aperçu : celles déjà proposées à d'autres articles). */
  readonly exclure?: ReadonlySet<string>;
}

export interface SelectedHero {
  readonly source: "unsplash" | "image-bank";
  /** URL/chemin posé sur Article.featuredImage (hotlink Unsplash ou filePath bank). */
  readonly url: string;
  readonly alt: string;
  /** image-bank uniquement (traçabilité ImageAsset). */
  readonly assetId: string | null;
  /** Unsplash uniquement — attribution CGU §6 (null pour image-bank). */
  readonly photographerName: string | null;
  readonly photographerUrl: string | null;
}

/**
 * Construit la requête de recherche Unsplash à partir du mot-clé primaire.
 * On retire les tokens trop spécifiques (nom de ville, "pme") qui dégradent la
 * pertinence des photos de stock, pour garder un thème visuel exploitable.
 */
function buildUnsplashQuery(input: SelectHeroImageInput): string | null {
  const kw = (input.primaryKeyword ?? "").trim();
  if (!kw) return null;
  const cityTokens = new Set(
    (input.anchorVilleSlug ?? "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  const cleaned = kw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !cityTokens.has(t) && t !== "pme" && t !== "tpe")
    .join(" ")
    .trim();
  return cleaned.length > 0 ? cleaned : kw;
}

/**
 * Réduit une requête à ses 2 premiers tokens significatifs. Les requêtes trop
 * longues/spécifiques (titre complet, nom de région…) renvoient souvent 0 photo
 * Unsplash ; un thème court en retrouve. Retourne null si la requête est déjà
 * courte (≤ 2 tokens → pas de variante utile).
 */
function broadenQuery(query: string): string | null {
  const tokens = query.split(/\s+/).filter((t) => t.length > 2);
  if (tokens.length <= 2) return null;
  return tokens.slice(0, 2).join(" ");
}

/**
 * Tente une photo Unsplash pour une requête donnée. Retourne null (jamais throw)
 * si la clé est absente, le provider est désactivé, aucune photo libre, ou erreur
 * réseau/parse — le caller tente alors la requête suivante de la cascade.
 */
async function tryUnsplash(
  input: SelectHeroImageInput,
  query: string,
): Promise<SelectedHero | null> {
  if (!process.env.UNSPLASH_ACCESS_KEY) return null;
  if (!query) return null;
  try {
    const res = await unsplashProvider.generate({
      jobId: input.jobId,
      contentType: input.contentType,
      role: "stock_image",
      systemPrompt: "",
      userPrompt: query,
    });
    const selected = JSON.parse(res.output) as UnsplashSelectedPhoto;
    if (!selected.hotlinkUrl || !selected.attribution?.photographer) return null;
    return {
      source: "unsplash",
      url: selected.hotlinkUrl,
      alt: selected.alt || query,
      assetId: null,
      photographerName: selected.attribution.photographer,
      photographerUrl: selected.attribution.photographerUrl,
    };
  } catch {
    // Provider désactivé / rate-limit / 0 résultat / réseau → requête suivante.
    return null;
  }
}

/**
 * Sélectionne la hero : Unsplash d'abord (cascade de requêtes), image-bank en
 * fallback opt-in, null sinon.
 *
 * Cascade Unsplash : requête spécifique → thème court (2 tokens). Rien de
 * pertinent → null (F122 : l'illustration de rubrique prend le relais).
 */
/** Au plus 6 recherches par article : le quota gratuit d'Unsplash est de 50 par heure. */
const RECHERCHES_MAX = 6;

type Sujet = ReturnType<typeof buildTopic>;

/**
 * Ordre des recherches : requête précise, thème court, requête proche (synonymes anglais), puis les
 * pages suivantes. La pertinence reste mesurée sur les mots du sujet : jamais de photo hors sujet.
 */
function planDeRecherche(base: string | null): Array<Sujet & { page: number }> {
  if (!base) return [];
  const precise = buildTopic(base);
  const court = buildTopic(broadenQuery(base) ?? "");
  const proche = {
    query: precise.terms.map((t) => t.words[1] ?? t.words[0]).join(" "),
    terms: precise.terms,
  };
  const uniques = [precise, court, proche].filter(
    (s, i, tous) => s.query && tous.findIndex((x) => x.query === s.query) === i,
  );
  return [1, 2, 3].flatMap((page) => uniques.map((s) => ({ ...s, page }))).slice(0, RECHERCHES_MAX);
}

/**
 * Règles qualité (CONTENT_IMAGES_QUALITE actif) : chaque étape du plan = 1 recherche de
 * 20 résultats, photo jamais déjà utilisée (article, brouillon ou corps), pertinente et de bonne
 * taille. Rien de pertinent → null (illustration de rubrique), JAMAIS de photo hors sujet.
 */
async function selectHeroQuality(input: SelectHeroImageInput): Promise<SelectedHero | null> {
  if (!process.env.UNSPLASH_ACCESS_KEY) return null;

  let accept: (url: string) => Promise<boolean>;
  try {
    const prises = await loadUsedPhotoKeys();
    for (const cle of input.exclure ?? []) prises.add(cle);
    accept = makePhotoGate(prises, { reserve: input.dryRun !== true });
  } catch {
    return null; // mémoire des doublons illisible → image en attente plutôt qu'un doublon
  }

  const pages = new Map<string, number>();
  for (const { query, terms, page } of planDeRecherche(buildUnsplashQuery(input))) {
    if (page > (pages.get(query) ?? page)) continue;
    try {
      const photo = await findQualityUnsplashPhoto({
        jobId: input.jobId,
        query,
        terms,
        accept,
        page,
        onTotalPages: (n) => pages.set(query, n),
      });
      if (photo?.hotlinkUrl && photo.attribution?.photographer) {
        return {
          source: "unsplash",
          url: photo.hotlinkUrl,
          alt: photo.alt || query,
          assetId: null,
          photographerName: photo.attribution.photographer,
          photographerUrl: photo.attribution.photographerUrl,
        };
      }
    } catch (err) {
      // Quota atteint ou provider coupé : insister ne sert à rien. Réseau → recherche suivante.
      const code = (err as { code?: string }).code;
      if (code === "rate_limited" || code === "auth_failed") break;
    }
  }
  return null;
}

export { heroPhotosActif };

export async function selectHeroImage(input: SelectHeroImageInput): Promise<SelectedHero | null> {
  if (!heroPhotosActif()) return null;
  // Jamais bloquant : toute erreur (réseau, quota, mémoire des doublons) = pas de photo.
  try {
    return await choisirHero(input);
  } catch {
    return null;
  }
}

async function choisirHero(input: SelectHeroImageInput): Promise<SelectedHero | null> {
  if (imageQualityEnabled()) {
    const quality = await selectHeroQuality(input);
    if (quality) return quality;
    // Unsplash uniquement : pas de repli image-bank sauf opt-in explicite (inchangé).
    return bankFallback(input);
  }
  // Même règle que le chemin qualité : seuls des mots anglais partent à Unsplash.
  const base = buildTopic(buildUnsplashQuery(input) ?? "").query;
  const candidates: string[] = [];
  if (base) {
    candidates.push(base);
    const broad = broadenQuery(base);
    if (broad) candidates.push(broad);
  }

  const tried = new Set<string>();
  for (const query of candidates) {
    if (tried.has(query)) continue;
    tried.add(query);
    const unsplash = await tryUnsplash(input, query);
    if (unsplash) return unsplash;
  }

  // Doctrine « Unsplash uniquement » (Will 2026-06-21) : par défaut, PAS de
  // fallback image-bank. Si Unsplash est indisponible (clé absente, rate-limit,
  // 0 résultat, réseau), on laisse la hero vide → le worker logue
  // `hero_image_pending` (assignation manuelle) et la page rend simplement sans
  // image (pas de régression). Le fallback image-bank reste réactivable sans
  // redéploiement via `HERO_IMAGE_BANK_FALLBACK=true` (réversibilité).
  return bankFallback(input);
}

async function bankFallback(input: SelectHeroImageInput): Promise<SelectedHero | null> {
  if (process.env.HERO_IMAGE_BANK_FALLBACK !== "true") return null;

  const bank = await assignHeroImage(input);
  if (!bank) return null;
  return {
    source: "image-bank",
    url: normalizeBankPath(bank.filePath),
    alt: bank.alt,
    assetId: bank.assetId,
    photographerName: null,
    photographerUrl: null,
  };
}

/**
 * L'image-bank stocke `filePath` SANS slash de tête (ex. `images/xxx.webp`,
 * cf. seed-images.ts). Posé tel quel dans `Article.featuredImage`, il casse le
 * rendu : `<Image src="images/xxx.webp">` throw (next/image exige un chemin
 * local commençant par `/`) et og:image/JSON-LD produisent `${SITE_URL}` +
 * `images/...` = URL malformée sans séparateur. On garantit donc un `/` de tête
 * pour les chemins locaux (les URLs Unsplash `http(s)://` passent intactes).
 */
function normalizeBankPath(filePath: string): string {
  if (/^https?:\/\//.test(filePath)) return filePath;
  return `/${filePath.replace(/^\/+/, "")}`;
}

/** Test-only — expose les helpers internes pour les specs. */
export const __testInternals = { buildUnsplashQuery, broadenQuery };
