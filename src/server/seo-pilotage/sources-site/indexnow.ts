/**
 * Signalement IndexNow des URL modifiées par le pilotage (lot 31). ÉTEINT par défaut :
 * `SOURCES_SITE_INDEXNOW_ENABLED="true"` exact. Réutilise `submitToIndexNow` (cascade des
 * endpoints, déjà éprouvée) ; la clé `INDEXNOW_KEY` est lue ici et n'est jamais journalisée.
 *
 * IDEMPOTENT par curseur : le curseur (`seo:sources-site-indexnow`, date de la dernière
 * modification signalée) n'avance QUE si un endpoint a accepté ; un second passage sans nouvelle
 * modification n'envoie rien, un passage après échec renvoie les mêmes URL. BORNÉ : au plus
 * `URL_MAX` URL par passage, les plus anciennes d'abord (le reste part au passage suivant).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CIBLES_HORS_PAGE } from "../actions/registre";
import { submitToIndexNow } from "../adaptateur/axion-lib-indexnow";

export const CLE_CURSEUR_INDEXNOW = "seo:sources-site-indexnow";
export const URL_MAX = 100;
const FENETRE_PREMIER_PASSAGE_MS = 24 * 3_600_000;

type Env = Readonly<Record<string, string | undefined>>;
type Soumettre = typeof submitToIndexNow;

export type IssueIndexNow =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly envoyees: number; readonly acceptee: boolean };

export function indexNowSitesActif(env: Env = process.env): boolean {
  return env["SOURCES_SITE_INDEXNOW_ENABLED"] === "true";
}

/** URL absolue du site depuis un chemin ou une URL de même hôte ; requête et fragment retirés. */
export function urlDuSite(brut: string | null, hote: string): string | null {
  if (!brut) return null;
  try {
    const u = new URL(brut, `https://${hote}`);
    if (u.host !== hote || !u.pathname.startsWith("/")) return null;
    return `https://${hote}${u.pathname}`;
  } catch {
    return null;
  }
}

export interface DepsIndexNow {
  readonly prisma: Pick<PrismaClient, "seoModification" | "contentGenConfig">;
  readonly env?: Env;
  readonly soumettre?: Soumettre;
  readonly maintenant?: Date;
}

export async function signalerModificationsIndexNow(deps: DepsIndexNow): Promise<IssueIndexNow> {
  const env = deps.env ?? process.env;
  if (!indexNowSitesActif(env)) return { issue: "saute", motif: "indexnow_eteint" };
  const cle = env["INDEXNOW_KEY"];
  if (!cle) return { issue: "saute", motif: "cle_indexnow_absente" };
  const hote = (env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com").replace(/^https?:\/\//, "");
  const soumettre = deps.soumettre ?? submitToIndexNow;
  const maintenant = deps.maintenant ?? new Date();

  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_CURSEUR_INDEXNOW },
  });
  const brut = (ligne?.value as { dernier?: unknown } | null)?.dernier;
  const lu = typeof brut === "string" ? new Date(brut) : null;
  const depuis =
    lu && !Number.isNaN(lu.getTime())
      ? lu
      : new Date(maintenant.getTime() - FENETRE_PREMIER_PASSAGE_MS);

  const lignes = await deps.prisma.seoModification.findMany({
    where: {
      etat: "appliquee",
      appliqueeLe: { gt: depuis },
      url: { not: null },
      cibleType: { notIn: [...CIBLES_HORS_PAGE] },
    },
    orderBy: { appliqueeLe: "asc" },
    take: URL_MAX,
    select: { url: true, appliqueeLe: true },
  });
  if (lignes.length === 0) return { issue: "saute", motif: "rien_de_nouveau" };

  const urls = [...new Set(lignes.flatMap((l) => urlDuSite(l.url, hote) ?? []))];
  const dernier = lignes.reduce<Date>(
    (m, l) => (l.appliqueeLe && l.appliqueeLe > m ? l.appliqueeLe : m),
    depuis,
  );
  // Aucune URL valide : on avance quand même, sinon les mêmes lignes reviendraient à chaque passage.
  let acceptee = urls.length === 0;
  if (urls.length > 0) {
    const r = await soumettre(hote, cle, urls, { timeoutMs: 15_000 });
    acceptee = r.accepted !== null;
  }
  if (acceptee) {
    const value = { dernier: dernier.toISOString() };
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_CURSEUR_INDEXNOW },
      update: { value },
      create: {
        key: CLE_CURSEUR_INDEXNOW,
        value,
        description: "Curseur IndexNow du pilotage SEO (lot 31)",
      },
    });
  }
  return { issue: "fait", envoyees: urls.length, acceptee };
}
