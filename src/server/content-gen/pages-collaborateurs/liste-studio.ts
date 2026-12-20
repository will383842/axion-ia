/**
 * Liste des pages de collaborateurs en ligne remise au Studio (G1). Module PUR : aucune lecture.
 * Champs rendus : clé dérivée, prénom, genre grammatical, lieu choisi, adresses publiques, titres de
 * secteurs, date de mise en ligne. Rien d'autre.
 */
import { createHash } from "node:crypto";
import { accordPourPhoto, adressePhoto } from "@/lib/equipe/photo-adresse";
import { photoAffichable } from "@/lib/equipe/photo-publique";
import { nomDepartement } from "@/lib/equipe/departements";
import { villePublique } from "@/lib/equipe/depuis-membre";
import { localisationAffichee } from "@/features/apporteurs-reseau/page-equipe-regles";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees/consentements";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

export const LIMITE_LISTE_STUDIO = 500;
const SECTEUR_MAX = 60;

export const COLONNES_LISTE_STUDIO = {
  id: true,
  slug: true,
  firstName: true,
  status: true,
  publicationConsentVersion: true,
  photoKind: true,
  photoConsentAt: true,
  erasureRequestedAt: true,
  photoUrl256: true,
  photoUrl1024: true,
  apporteurReseauId: true,
  photoValideeAt: true,
  afficherVille: true,
  citySlug: true,
  locationLabel: true,
  departmentCode: true,
  publishedAt: true,
  categoryAnswers: true,
} as const;

export interface MembreListeStudio {
  readonly id: string;
  readonly slug: string;
  readonly firstName: string;
  readonly status: string;
  readonly publicationConsentVersion: string | null;
  readonly photoKind: string;
  readonly photoConsentAt: Date | null;
  readonly erasureRequestedAt: Date | null;
  readonly photoUrl256: string | null;
  readonly photoUrl1024: string | null;
  readonly apporteurReseauId: string | null;
  readonly photoValideeAt: Date | null;
  readonly afficherVille: boolean;
  readonly citySlug: string | null;
  readonly locationLabel: string | null;
  readonly departmentCode: string | null;
  readonly publishedAt: Date | null;
  readonly categoryAnswers: unknown;
}

export interface FicheListeStudio {
  readonly cle: string;
  readonly prenom: string;
  readonly genre: "f" | "m" | "n";
  readonly lieu: string;
  readonly urlPage: string;
  readonly urlPhoto: string;
  readonly secteurs: string[];
  readonly publieLe: string;
}

/** 16 premiers caractères hexadécimaux de `sha256("collab:" + id)` : jamais l'identifiant interne. */
export function cleStudio(memberId: string): string {
  return createHash("sha256")
    .update("collab:" + memberId)
    .digest("hex")
    .slice(0, 16);
}

function secteurs(categoryAnswers: unknown): string[] {
  const cat =
    typeof categoryAnswers === "object" && categoryAnswers !== null
      ? (categoryAnswers as { categorie?: unknown }).categorie
      : null;
  if (typeof cat !== "object" || cat === null) return [];
  const brut = cat as Record<string, unknown>;
  return [1, 2, 3, 4, 5].flatMap((n) => {
    const v = brut[`secteur_${n}_nom`];
    const t = typeof v === "string" ? v.trim() : "";
    return t ? [t.slice(0, SECTEUR_MAX)] : [];
  });
}

/**
 * `exclus` : identifiants d'apporteur en résiliation notifiée ou retirés du réseau. Une fiche sans
 * apporteur, sans photo validée affichable ou à jeton illisible est exclue (pas de post sans photo).
 */
export function construireListeStudio(
  membres: readonly MembreListeStudio[],
  exclus: ReadonlySet<string>,
  siteUrl: string,
  logoPhoto: boolean = false,
): FicheListeStudio[] {
  const base = siteUrl.replace(/\/+$/, "");
  const liste: FicheListeStudio[] = [];
  for (const m of membres) {
    if (!m.apporteurReseauId || exclus.has(m.apporteurReseauId)) continue;
    // Double garde : la requête filtre déjà, la liste ne dépend pas d'elle seule.
    if (m.publicationConsentVersion !== TEAM_CONSENT_VERSIONS.publication.apporteurV2.version)
      continue;
    if (!m.publishedAt || !photoAffichable(m)) continue;
    const jeton = jetonDeUrl(m.photoUrl1024);
    if (!jeton) continue;
    const accord = accordPourPhoto(m.categoryAnswers);
    liste.push({
      cle: cleStudio(m.id),
      prenom: m.firstName,
      genre: accord,
      lieu: localisationAffichee({
        departement: nomDepartement(m.departmentCode) ?? m.departmentCode ?? "",
        // Le lieu de la page publique (`villePublique`) : jamais « Grenoble (38) » ni une saisie libre.
        ville: villePublique({
          category: "apporteur",
          afficherVille: m.afficherVille,
          citySlug: m.citySlug,
          departmentCode: m.departmentCode,
          locationLabel: m.locationLabel,
        }),
        choisitLaVille: m.afficherVille,
      }),
      urlPage: `${base}/fr/equipe/${m.slug}`,
      urlPhoto: base + adressePhoto({ slug: m.slug, accord, jeton }, 1024, "webp", logoPhoto),
      secteurs: secteurs(m.categoryAnswers),
      publieLe: m.publishedAt.toISOString(),
    });
  }
  return liste;
}
