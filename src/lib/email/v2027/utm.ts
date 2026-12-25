/**
 * Adresses de partage et traçage UTM du châssis 2027 (lot E0) : même contenu que l'ancien châssis
 * (`_layout.tsx`, `avecUtm`) — `chassis-2027.spec.tsx` compare les adresses rendues de part et d'autre.
 *
 * Module PUR.
 */
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { BASE_URL, type FamilleEmail } from "../templates/_layout";

const MEDIUM_PAR_FAMILLE = {
  A: "transac",
  B: "cycle",
  C: "notif",
  D: "campagne",
} as const satisfies Record<FamilleEmail, string>;

export function avecUtm(
  url: string,
  famille: FamilleEmail,
  content: string,
  campagne?: string,
): string {
  const sep = url.includes("?") ? "&" : "?";
  const params = [
    "utm_source=email",
    `utm_medium=${MEDIUM_PAR_FAMILLE[famille]}`,
    campagne ? `utm_campaign=${encodeURIComponent(campagne)}` : "",
    `utm_content=${content}`,
  ].filter(Boolean);
  return `${url}${sep}${params.join("&")}`;
}

// Le bloc « Déposer un avis » mène au FORMULAIRE, toujours ouvert — jamais au hub /avis (404 sans avis publié).
export const REVIEW_URL = `${BASE_URL}/fr/avis/deposer`;
export const APPEL_URL = `${BASE_URL}/fr/appel?depuis=email`;
export const SITE_URL_PARTAGE = `${BASE_URL}/fr`;

/** LinkedIn de la société : surcharge d'exploitation héritée de l'ancien châssis (`COMPANY_LINKEDIN`), sinon la constante publique. */
export const LINKEDIN_SOCIETE =
  process.env.COMPANY_LINKEDIN || COORDONNEES_PUBLIQUES.linkedinEntreprise;
