/**
 * Content Generator — Augmentation de prompt PH3b (plan §4/§7).
 *
 * Injecte (de façon ADDITIVE, derrière le flag `QUALITY_PROFILES_ENABLED`) :
 *   - le contexte DOULEUR sectoriel (pain-matrix) → profil COMMERCIAL uniquement,
 *     quand le job porte `targetSecteur` + `vertical` (injectés par une campagne pilote) ;
 *   - le bloc d'ANCRAGE LOCAL (données économiques réelles de la ville) → dès qu'un
 *     `anchorVilleSlug` est présent (mode dégradé sans invention si pas de data).
 *
 * Rend `""` si le flag est OFF (hors fiches du guide, qui suivent leur propre interrupteur) ⇒ les générateurs concaténent une chaîne vide ⇒
 * prompt (et hash) bit-à-bit identiques à l'actuel. À appendre APRÈS la persona/
 * brand-voice (jamais en remplacement — cf. plan, anti-perte directAnswer/Manon).
 */

import type {
  CompanySize,
  ContentType,
  OrganisationType,
  SearchIntent,
} from "../../../prisma/generated/client";
import { REALISATIONS } from "../realisations-concretes/donnees.generated";
import { choisirSituations, serialiserSituations } from "../realisations-concretes/selection";
import { guideConvictionActif } from "./brand/guide-conviction";
import { MATRICE } from "./source-centrale";
import { secteurDePage } from "./kb/correspondance-secteurs";
import { escapeLlmInput } from "./shared/prompt-input-escape";
import { getPublic, serialiserFichePublic } from "./kb/publics";
import { serialiserFicheSecteur, TACHES_PAR_SECTEUR } from "./kb/taches-secteurs";
import { resolveQualityProfile } from "./profiles/quality-profile-table";
import {
  getSectorPainContext,
  serializePainContextForPrompt,
  type Secteur,
  type Verticale,
} from "./kb/sector-pain-matrix";
import { buildLocalAnchorBlock, villeEconomicToAnchorFacts } from "./local/local-anchor";
import { getVilleCore, getRegionByDepartement } from "@/content/villes/core";
import { getVilleEconomicData } from "@/content/villes/economic-data";

export interface Ph3AugmentationInput {
  readonly contentType: ContentType;
  readonly targetSearchIntent: SearchIntent;
  readonly anchorVilleSlug?: string;
  /** Secteur INDUSTRIE (pain-matrix), injecté par une campagne pilote. */
  readonly targetSecteur?: string;
  /** Verticale = ServiceSector (pain-matrix), injectée par une campagne pilote. */
  readonly vertical?: string;
  /** Identifiant d'un public de `kb/publics.ts` (fiche injectée seulement si le guide est allumé). */
  readonly targetPublic?: string;
  /** Contenus récents du même secteur (titre + tâche), pour varier les angles. Guide allumé seulement. */
  readonly contenusRecentsSecteur?: ReadonlyArray<{
    readonly titre: string;
    readonly tache?: string;
  }>;
  /** F149 — ciblage et sujet, pour choisir des situations types (interrupteur `CONTENU_SITUATIONS_V1`). */
  readonly jobId?: string;
  readonly targetAudienceSize?: CompanySize;
  readonly targetAudienceOrganisation?: OrganisationType;
  readonly primaryKeyword?: string;
  readonly secondaryKeywords?: ReadonlyArray<string>;
}

const CONTENUS_RECENTS_MAX = 20;
const TITRE_RECENT_MAX = 160;

/**
 * Construit le bloc d'augmentation à appendre au system prompt. Pur, déterministe,
 * 0 I/O réseau (lit des SSOT en mémoire). `""` si flag OFF ou rien à injecter.
 */
export function buildPh3PromptAugmentation(
  input: Ph3AugmentationInput,
  options: { readonly inclureGuide?: boolean } = {},
): string {
  const inclureGuide = options.inclureGuide ?? true;
  // F147 — les fiches public/secteur du guide ne dépendent que de `CONTENU_GUIDE_CONVICTION_V1`.
  // `QUALITY_PROFILES_ENABLED` ne garde que son rôle d'origine : douleur sectorielle + ancrage local.
  if (process.env.QUALITY_PROFILES_ENABLED !== "true") {
    const seul = inclureGuide ? blocGuideConviction(input) : [];
    return seul.length > 0 ? `\n\n${seul.join("\n\n")}` : "";
  }

  const profile = resolveQualityProfile(input.contentType, input.targetSearchIntent);
  const parts: string[] = [];

  // 1. Contexte douleur sectoriel — COMMERCIAL uniquement (price-gate-safe).
  if (profile === "commercial" && input.targetSecteur && input.vertical) {
    const ctx = getSectorPainContext(input.targetSecteur as Secteur, input.vertical as Verticale);
    if (ctx) parts.push(serializePainContextForPrompt(ctx));
  }

  // 2. Ancrage local — dès qu'une ville est ancrée (tous profils). Mode dégradé
  //    (kbFacts null) géré par buildLocalAnchorBlock : aucune invention.
  if (input.anchorVilleSlug) {
    const v = getVilleCore(input.anchorVilleSlug);
    if (v) {
      const region = getRegionByDepartement(v.departement)?.nameFr ?? v.region;
      const departement = v.departementLabel ?? v.departement;
      const kbFacts = villeEconomicToAnchorFacts(getVilleEconomicData(input.anchorVilleSlug), {
        ville: v.nameFr,
        departement,
        region,
      });
      parts.push(buildLocalAnchorBlock({ ville: v.nameFr, departement, region, kbFacts }));
    }
  }

  // 3. Guide de conviction (derrière `CONTENU_GUIDE_CONVICTION_V1`, allumé en production) :
  //    voir `blocGuideConviction`. Interrupteur éteint : rien n'est ajouté.
  if (inclureGuide) parts.push(...blocGuideConviction(input));

  return parts.length > 0 ? `\n\n${parts.join("\n\n")}` : "";
}

/** Secteur de page pour la fiche : un `Secteur` de la matrice, ou un secteur de ville rattaché. */
function resoudreSecteurFiche(brut: string | undefined): Secteur | null {
  if (!brut) return null;
  if (Object.prototype.hasOwnProperty.call(TACHES_PAR_SECTEUR, brut)) return brut as Secteur;
  return secteurDePage(brut);
}

/**
 * Bloc 3 — guide de conviction : la fiche du public visé (transmise par le worker pour les
 * articles) et UNE SEULE fiche de secteur, jamais la liste entière, puis les contenus déjà écrits
 * pour ce secteur. Le bloc n'est pas limité au profil commercial. La fiche de secteur ne contient
 * aucun prix. Interrupteur éteint : `[]`, la sortie est identique à l'existant.
 */
export function blocGuideConviction(input: Ph3AugmentationInput): string[] {
  if (!guideConvictionActif()) return [];
  const parts: string[] = [];
  const fichePublic = input.targetPublic ? getPublic(input.targetPublic) : undefined;
  if (fichePublic) parts.push(serialiserFichePublic(fichePublic));
  const secteur = resoudreSecteurFiche(input.targetSecteur);
  if (secteur) {
    const ficheSecteur = serialiserFicheSecteur(secteur);
    if (ficheSecteur) parts.push(ficheSecteur);
  }
  const situations = blocSituations(input);
  if (situations) parts.push(situations);
  const recents = (input.contenusRecentsSecteur ?? []).slice(0, CONTENUS_RECENTS_MAX);
  if (recents.length > 0) {
    const lignes = recents.map((c) => {
      const titre = escapeLlmInput(c.titre, { maxLen: TITRE_RECENT_MAX });
      const tache = c.tache ? ` (tâche : ${escapeLlmInput(c.tache)})` : "";
      return `- ${titre}${tache}`;
    });
    parts.push(
      [
        "=== CONTENUS DÉJÀ ÉCRITS POUR CE SECTEUR ===",
        "N'en reprenez aucun exemple, aucune tâche ni aucun angle.",
        ...lignes,
      ].join("\n"),
    );
  }
  return parts;
}

/** Drapeau `CONTENU_SITUATIONS_V1` (lu à l'appel, éteint par défaut) : les situations concrètes sont-elles servies ? */
export function situationsActives(): boolean {
  return process.env.CONTENU_SITUATIONS_V1 === "true";
}

/**
 * F149 — exemples types de situations concrètes (catalogue Axion-IA.com), choisis sans aléa selon
 * le secteur, la taille, l'organisation et le sujet. `""` si `CONTENU_SITUATIONS_V1` n'est pas
 * « true » ou si le type de contenu n'en reçoit pas. Appelé depuis `blocGuideConviction` seulement.
 */
export function blocSituations(input: Ph3AugmentationInput): string {
  if (!situationsActives()) return "";
  if (!MATRICE[input.contentType]?.situations) return "";
  const sujet = [input.primaryKeyword, ...(input.secondaryKeywords ?? [])]
    .filter(Boolean)
    .join(" ");
  return serialiserSituations(
    choisirSituations(REALISATIONS, {
      secteur: resoudreSecteurFiche(input.targetSecteur),
      ...(input.targetAudienceSize ? { taille: input.targetAudienceSize } : {}),
      ...(input.targetAudienceOrganisation
        ? { organisation: input.targetAudienceOrganisation }
        : {}),
      sujet,
      graine: input.jobId ?? "",
    }),
  );
}
