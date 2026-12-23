/**
 * Création de la page provisoire à la contresignature (conception « page provisoire », PR 4).
 *
 * Appelée par `verification.ts` (étape non bloquante, son propre `try/catch`) et par le filet quotidien
 * (`rattraperPagesProvisoires`). Elle ne fait RIEN sans :
 *   · l'interrupteur `equipe.page_provisoire` (éteint par défaut) ;
 *   · le contrat contresigné (`statut = signe`), sans préavis, retrait ni refus ;
 *   · aucun accord préalable (décision de Will du 21/12/2026, intérêt légitime) : l'absence d'accord n'est PAS un
 *     retrait. Un refus ou un retrait EXPLICITE (accord retiré, page retirée, refus de page) l'emporte toujours ;
 *     on ne fabrique JAMAIS de ligne d'accord ;
 *   · aucune fiche équipe déjà liée à ce dossier.
 *
 * La fiche créée porte `status = "provisoire"`, un avatar (jamais de photo), le lieu (le choix de l'accord s'il existe,
 * sinon le DÉPARTEMENT seul, déduit de l'adresse professionnelle du dossier ; jamais la ville ni le code postal) et
 * `provisoireEnLigneAt`. Elle n'a PAS
 * `publicationConsentAt` : la publication définitive reste réservée à `publierFicheEquipe` et à son accord v2.
 * Le slug est figé dès cette création (D4) : « Ma page » ne le recalcule plus.
 *
 * Ce module n'envoie aucun e-mail et n'écrit aucune donnée du registre. La page créée et revalidée est annoncée à
 * IndexNow et Bing (`annonce-moteurs.ts`), sauf coupe-circuit des pages génériques.
 */
// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only`, aucun `next/cache` importé ici.
// La revalidation est INJECTÉE : l'application passe `revaliderFicheEquipe`, le worker `revaliderFicheDepuisLeWorker`.
import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { departementDepuisAdresse } from "@/lib/equipe/departement-depuis-adresse";
import { generiquesIndexables } from "@/lib/equipe/provisoire-lecture";
import { signalerRetraitAuxMoteurs } from "@/lib/equipe/signaler-retrait";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { coordonneesDe } from "@/lib/equipe/geo";
import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { racineSlugPage } from "@/lib/equipe/regles";
import { candidatsSlug, slugSchema } from "@/lib/equipe/console/schemas";
import { estSlugRedirige } from "@/lib/equipe/redirections";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { slugEstUnHub } from "@/server/equipe/types/slugs-hubs";
import type { PageAAnnoncer } from "@/server/equipe/annonce-moteurs";

import { exclusionsCommunesPage } from "./page-equipe-eligibilite";
import { exclusionsDePage } from "./page-provisoire-exclusions";
import { prenomPourLaPage } from "./page-equipe-regles";
import {
  GABARIT_PROVISOIRE,
  SOURCE_ACCORD_SIGNATURE,
  SOURCE_CONTRE_SIGNATURE,
  STATUT_PROVISOIRE,
  STATUTS_PARCOURS_PROVISOIRE,
  demissionNotifiee,
  etatPublic,
  peutCreerProvisoire,
  prenomAvecMajuscule,
  type MotifNonCreation,
} from "./page-provisoire-regles";
import { signalerErreurReseau } from "./signaler";

export type ResultatCreationProvisoire =
  | { cree: true; slug: string; memberId: string }
  | {
      cree: false;
      motif:
        | MotifNonCreation
        | "prenom_refuse"
        | "exclu"
        | "dossier_introuvable"
        | "conflit"
        | "dossier_essai"
        | "fiche_non_reliee";
    };

/** Revalidation du cache public d'une fiche : `(slug, chemins de zone)`. Jamais bloquante pour l'appelant. */
export type Revalidateur = (slug: string, extras: ReadonlyArray<string>) => Promise<unknown>;

/** Application : `revaliderFicheEquipe` (import paresseux : `next/cache` n'est jamais chargé par le worker). */
export const revalidateurApplication: Revalidateur = async (slug, extras) => {
  const { revaliderFicheEquipe } = await import("@/lib/equipe/revalider");
  return revaliderFicheEquipe(slug, extras);
};

/** Annonce de la page créée aux moteurs de recherche. Jamais attendue par la création. */
export type Annonceur = (page: PageAAnnoncer) => Promise<unknown>;

const annonceurParDefaut: Annonceur = async (page) => {
  const { annoncerPages } = await import("@/server/equipe/annonce-moteurs");
  return annoncerPages([page]);
};

/** Mêmes règles que `premierSlugLibre` du questionnaire (module serveur : copié ici, le worker ne peut pas l'importer). */
type ClientSlug = Pick<typeof prisma, "teamMember" | "teamMemberRedirection" | "authorProfile">;
async function adresseLibre(tx: ClientSlug, slug: string): Promise<boolean> {
  const pris = await tx.teamMember.findFirst({
    where: { OR: [{ slug }, { previousSlugs: { has: slug } }] },
    select: { id: true },
  });
  if (pris) return false;
  if (await estSlugRedirige(tx, slug)) return false;
  if (await slugEstUnHub(tx, slug)) return false;
  return (await tx.authorProfile.findUnique({ where: { slug }, select: { id: true } })) === null;
}

async function premiereAdresseLibre(tx: ClientSlug, base: string): Promise<string | null> {
  for (const c of candidatsSlug(base)) {
    if (!slugSchema.safeParse(c).success) continue;
    if (await adresseLibre(tx, c)) return c;
  }
  return null;
}

/** L'adresse du dossier, en clair si elle est chiffrée ; illisible : `null` (pas de page, motif `sans_departement`). */
function lireAdresse(brut: string | null): string | null {
  if (!brut) return null;
  try {
    return decryptPii(brut) ?? null;
  } catch {
    return null;
  }
}

/** Dossiers examinés par passage du filet quotidien. */
const LOT_FILET = 50;
/** Tentatives par passage du filet quotidien. */
const TENTATIVES_FILET = 300;

const arrondi2 = (n: number) => Math.round(n * 100) / 100;

/** Jeu d'avatar : stable, jamais dérivé d'une donnée du dossier (le slug est public, l'identifiant ne l'est pas). */
function graineAvatar(slug: string): string {
  return createHash("sha256").update(`avatar:${slug}`).digest("hex").slice(0, 16);
}

type FicheCible = {
  id: string;
  slug: string;
  status: string;
  provisoireEnLigneAt: Date | null;
  publishedAt: Date | null;
  withdrawnAt: Date | null;
  apporteurReseauId: string | null;
  departmentCode: string | null;
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
};

const SELECTION_CIBLE = {
  id: true,
  slug: true,
  status: true,
  provisoireEnLigneAt: true,
  publishedAt: true,
  withdrawnAt: true,
  apporteurReseauId: true,
  departmentCode: true,
  latitude: true,
  longitude: true,
  locationLabel: true,
} as const;

/**
 * Où en est une fiche déjà là. « en_attente » : questionnaire ou « Ma page » déjà envoyés, jamais publiée ni
 * retirée, aucune page générique encore : seule celle-là est rendue générique (CARTE-2B, A) ; les autres ne sont
 * jamais touchées (publiée, retirée) ou n'ont rien à recevoir (déjà générique).
 */
export function etatFicheExistante(
  f: Pick<FicheCible, "status" | "provisoireEnLigneAt" | "publishedAt" | "withdrawnAt">,
): "retiree" | "publiee" | "generique" | "en_attente" {
  if (f.status === "retire" || f.withdrawnAt) return "retiree";
  if (f.status === "publie" || f.publishedAt) return "publiee";
  if (f.provisoireEnLigneAt) return "generique";
  return "en_attente";
}

/**
 * Crée la fiche provisoire d'un dossier contresigné. Idempotente : une fiche déjà liée au dossier n'est jamais
 * recréée ni modifiée (`fiche_existante`), sauf celle qui n'a jamais été publiée ni retirée : elle devient la page
 * générique (A). Une fiche non reliée de même e-mail est traitée de même (3, B). Ne lève jamais pour un refus de règle ;
 * une panne de base remonte à l'appelant, qui l'attrape.
 */
export async function creerPageProvisoire(
  apporteurId: string,
  maintenant: Date = new Date(),
  revalider: Revalidateur = revalidateurApplication,
  annoncer: Annonceur = annonceurParDefaut,
): Promise<ResultatCreationProvisoire> {
  const interrupteurAllume = await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire);
  if (!interrupteurAllume) return { cree: false, motif: "interrupteur_eteint" };

  const dossier = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      statut: true,
      prenom: true,
      nom: true,
      email: true,
      resilieAt: true,
      effaceLe: true,
      signeParSocieteAt: true,
      contratSigneCle: true,
      siren: true,
      adresse: true,
    },
  });
  if (!dossier) return { cree: false, motif: "dossier_introuvable" };

  const [accord, fiche, exclusion, exclus] = await Promise.all([
    prisma.apporteurPageProvisoireAccord.findUnique({
      where: { apporteurId },
      select: {
        accordAt: true,
        retireAt: true,
        departementCode: true,
        communeInsee: true,
        afficherVille: true,
      },
    }),
    prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: SELECTION_CIBLE,
    }),
    exclusionsCommunesPage(apporteurId),
    exclusionsDePage([apporteurId]),
  ]);
  // Dossier d'essai : jamais de page (même fonction que les lecteurs).
  if (exclus.essai.has(apporteurId)) return { cree: false, motif: "dossier_essai" };

  // Département : jamais lu quand un accord le porte. Déduit du code postal de l'adresse professionnelle sinon ;
  // l'adresse elle-même n'est ni gardée ni journalisée.
  const departementDeduit = accord?.departementCode
    ? null
    : departementDepuisAdresse(lireAdresse(dossier.adresse));

  const verdict = peutCreerProvisoire({
    statut: dossier.statut,
    // Preuve d'une vraie contresignature : date, contrat signé enregistré ET SIREN (le statut seul ne suffit pas :
    // des dossiers d'essai sont « signés » sans l'un ni l'autre).
    contresigne: dossier.signeParSocieteAt !== null && !!dossier.contratSigneCle && !!dossier.siren,
    dossierEfface: dossier.effaceLe !== null,
    departementDeduit,
    preavisOuvert: exclusion === "preavis" || dossier.resilieAt !== null,
    // Une fiche liée mais jamais publiée ne bloque plus : elle devient la page générique (A).
    ficheExistante: fiche !== null && etatFicheExistante(fiche) !== "en_attente",
    interrupteurAllume,
    accord: accord
      ? {
          accordAt: accord.accordAt,
          retireAt: accord.retireAt,
          departementCode: accord.departementCode,
        }
      : null,
  });
  if (!verdict.ok) return { cree: false, motif: verdict.motif };
  // Retrait, refus, résiliation : jamais de page (la règle de préavis est déjà dans le verdict).
  if (exclusion !== null) return { cree: false, motif: "exclu" };

  // Prénom et nom sont chiffrés au repos (`enc:v…`) : sans déchiffrement, le chiffré échoue toujours à la règle
  // « lettres seulement » et aucune page n'est jamais créée (recette 3823, D1).
  const prenomClair = decryptPii(dossier.prenom) ?? "";
  const nomClair = decryptPii(dossier.nom) ?? "";
  const prenom = prenomPourLaPage(prenomClair, `${prenomClair} ${nomClair}`);
  if (!prenom.ok) return { cree: false, motif: "prenom_refuse" };

  // Lieu : la commune seulement si choisie ET retrouvée par son code INSEE ; sinon le département.
  let commune: { nom: string; latitude: number; longitude: number } | null = null;
  if (accord?.afficherVille && accord.communeInsee) {
    commune = await prisma.communeGeo.findUnique({
      where: { codeInsee: accord.communeInsee },
      select: { nom: true, latitude: true, longitude: true },
    });
  }
  const afficherVille = commune !== null;
  const dep = (accord?.departementCode || departementDeduit) as string;
  const nomDep = nomDepartementSansArticle(dep);
  const coord = afficherVille
    ? { lat: arrondi2(commune!.latitude), lon: arrondi2(commune!.longitude) }
    : (() => {
        const c = coordonneesDe({ ville: null, departement: dep });
        return c ? { lat: arrondi2(c.lat), lon: arrondi2(c.lon) } : null;
      })();
  const ville = await prisma.city.findFirst({
    where: afficherVille
      ? { departmentCode: dep, name: { equals: commune!.nom, mode: "insensitive" } }
      : { id: "__aucune__" },
    select: { slug: true },
  });

  const email = decryptPii(dossier.email)?.trim() ?? "";
  const emailHash = email ? hashEmailForLookup(email) : null;
  const prenomAffiche = prenomAvecMajuscule(prenom.prenom);

  try {
    const resultat = await prisma.$transaction(async (tx) => {
      const t = tx as unknown as ClientSlug &
        Pick<
          typeof prisma,
          "teamMemberEvent" | "teamPageRefus" | "apporteurReseau" | "apporteurResiliation"
        >;
      // Refus, résiliation et dossier relus DANS la transaction : un refus posé pendant le calcul l'emporte.
      const [refusTx, dossierTx, preavisTx] = await Promise.all([
        t.teamPageRefus.findFirst({
          where: { apporteurId, annuleAt: null },
          select: { apporteurId: true },
        }),
        t.apporteurReseau.findUnique({
          where: { id: apporteurId },
          select: { statut: true, resilieAt: true, effaceLe: true },
        }),
        t.apporteurResiliation.findFirst({
          where: { apporteurId, executeeAt: null },
          select: { apporteurId: true },
        }),
      ]);
      if (
        refusTx ||
        preavisTx ||
        !dossierTx ||
        dossierTx.statut !== "signe" ||
        dossierTx.resilieAt ||
        dossierTx.effaceLe
      )
        return "exclu" as const;
      // Une seule fiche par dossier : relu dans la transaction (course avec « Ma page »). Sinon une fiche de même
      // adresse e-mail non reliée au dossier (voir `page-equipe.ts`) : jamais de seconde fiche.
      let cible: FicheCible | null = await t.teamMember.findUnique({
        where: { apporteurReseauId: apporteurId },
        select: SELECTION_CIBLE,
      });
      if (!cible && emailHash) {
        cible = await t.teamMember.findFirst({
          where: { category: "apporteur", contactEmailHash: emailHash, apporteurReseauId: null },
          select: SELECTION_CIBLE,
        });
      }
      const racine =
        racineSlugPage(prenomAffiche, {
          ville: commune?.nom ?? null,
          codeDepartement: dep,
          afficherVille,
        }) ?? "collaborateur";

      if (cible) {
        // Publiée, retirée ou déjà générique : on n'y touche pas (le retrait l'emporte, B).
        if (etatFicheExistante(cible) !== "en_attente") return "existante" as const;
        // A : la ligne devient la page générique, sans toucher à son statut, ses textes ni ses photos. Jamais publique
        // jusque-là : son adresse est recalculée (prénom seul, jamais le nom de famille ni la ville).
        let slug: string | null = null;
        for (const c of candidatsSlug(racine)) {
          if (!slugSchema.safeParse(c).success) continue;
          if (c === cible.slug || (await adresseLibre(t, c))) {
            slug = c;
            break;
          }
        }
        if (slug === null) return "adresse" as const;
        const sansLieu = !cible.departmentCode;
        const maj = await t.teamMember.updateMany({
          where: {
            id: cible.id,
            provisoireEnLigneAt: null,
            publishedAt: null,
            withdrawnAt: null,
            status: cible.status,
            apporteurReseauId: cible.apporteurReseauId,
          },
          data: {
            slug,
            apporteurReseauId: apporteurId,
            provisoireEnLigneAt: maintenant,
            provisoireGabarit: GABARIT_PROVISOIRE,
            showOnMap: coord !== null || (cible.latitude !== null && cible.longitude !== null),
            ...(sansLieu
              ? {
                  departmentCode: dep,
                  locationLabel: nomDep ?? dep,
                  latitude: coord?.lat ?? null,
                  longitude: coord?.lon ?? null,
                }
              : {}),
          },
        });
        if (maj.count !== 1) return "non_reliee" as const;
        await t.teamMemberEvent.create({
          data: {
            memberId: cible.id,
            action: "provisoire.generique_posee",
            actor: "systeme",
            details: {
              gabarit: GABARIT_PROVISOIRE,
              source: "fiche_existante",
              reliee: cible.apporteurReseauId === null,
            },
          },
        });
        return {
          id: cible.id,
          slug,
          dep: cible.departmentCode ?? dep,
          citySlug: null,
          afficherVille: false,
        };
      }

      const slug = await premiereAdresseLibre(t, racine);
      if (slug === null) return "adresse" as const;
      const cree = await t.teamMember.create({
        data: {
          slug,
          category: "apporteur",
          status: STATUT_PROVISOIRE,
          firstName: prenomAffiche,
          // Champ obligatoire, jamais affiché par le gabarit de la page provisoire.
          jobTitle: "Collaborateur d'Axion-IA.com",
          departmentCode: dep,
          citySlug: ville?.slug ?? null,
          locationLabel: afficherVille ? `${commune!.nom} (${dep})` : (nomDep ?? dep),
          afficherVille,
          latitude: coord?.lat ?? null,
          longitude: coord?.lon ?? null,
          showOnMap: coord !== null,
          photoKind: "avatar",
          avatarSeed: graineAvatar(slug),
          apporteurReseauId: apporteurId,
          contactEmailEnc: email ? encryptPii(email) : null,
          contactEmailHash: emailHash,
          // Jetons de retrait : la personne retire sa page depuis son espace ou par la console, jamais par un lien public.
          withdrawTokenHash: createHash("sha256").update(randomBytes(32)).digest("hex"),
          // Vraie source : un accord enregistré, sinon la contresignature elle-même (jamais un accord inventé).
          consentSource: accord?.accordAt ? SOURCE_ACCORD_SIGNATURE : SOURCE_CONTRE_SIGNATURE,
          provisoireEnLigneAt: maintenant,
          provisoireGabarit: GABARIT_PROVISOIRE,
        },
        select: { id: true, slug: true },
      });
      await t.teamMemberEvent.create({
        data: {
          memberId: cree.id,
          action: "provisoire.creee",
          actor: "systeme",
          details: {
            gabarit: GABARIT_PROVISOIRE,
            source: accord?.accordAt ? "accord" : "contresignature",
          },
        },
      });
      return {
        id: cree.id,
        slug: cree.slug,
        dep,
        citySlug: ville?.slug ?? null,
        afficherVille,
      };
    });
    if (resultat === "exclu") return { cree: false, motif: "exclu" };
    if (resultat === "existante") return { cree: false, motif: "fiche_existante" };
    if (resultat === "adresse") return { cree: false, motif: "conflit" };
    if (resultat === "non_reliee") return { cree: false, motif: "fiche_non_reliee" };
    // Cache : la carte et la fiche se mettent à jour d'un coup. Jamais bloquant.
    // `false` (le worker ne rend pas d'exception) vaut échec : la revalidation est notée « à faire ».
    const zone = cheminsZoneCollaborateur({
      departmentCode: resultat.dep,
      citySlug: resultat.citySlug,
      afficherVille: resultat.afficherVille,
    });
    let revalidee = false;
    try {
      revalidee = (await revalider(resultat.slug, zone)) !== false;
    } catch (err) {
      signalerErreurReseau("page provisoire : cache non revalidé", err);
    }
    if (!revalidee) await noterRevalidationAFaire(resultat.id);
    // Les moteurs viendront lire la page : seulement une fois le cache à jour. Sinon le rattrapage quotidien.
    else if (await generiquesIndexables()) {
      const page = { memberId: resultat.id, slug: resultat.slug, zone, page: "generique" } as const;
      void Promise.resolve()
        .then(() => annoncer(page))
        .catch((err: unknown) =>
          signalerErreurReseau("page provisoire : annonce aux moteurs", err),
        );
    }
    return { cree: true, slug: resultat.slug, memberId: resultat.id };
  } catch (err) {
    // Course sur l'adresse ou sur la fiche liée (contrainte unique) : le filet quotidien reprend.
    if ((err as { code?: unknown } | null)?.code === "P2002")
      return { cree: false, motif: "conflit" };
    throw err;
  }
}

const ACTION_REVALIDATION_A_FAIRE = "provisoire.revalidation_a_faire";
const ACTION_REVALIDATION_FAITE = "provisoire.revalidation_faite";

/** Trace sans donnée personnelle : le filet quotidien reprend la revalidation. Jamais bloquant. */
async function noterRevalidationAFaire(memberId: string): Promise<void> {
  try {
    await prisma.teamMemberEvent.create({
      data: { memberId, action: ACTION_REVALIDATION_A_FAIRE, actor: "systeme", details: {} },
    });
  } catch (err) {
    signalerErreurReseau("page provisoire : trace de revalidation", err);
  }
}

/** Motifs qui sont une PANNE ou une anomalie (journal) : un refus de règle normal reste silencieux. */
const MOTIFS_A_JOURNALISER: ReadonlySet<string> = new Set([
  // `conflit` (adresse prise, course) est un cas NORMAL : jamais une erreur ; le filet réessaie.
  "fiche_non_reliee",
  "prenom_refuse",
  "sans_departement",
  "dossier_introuvable",
]);

/** Journal sans donnée personnelle : seulement le motif. Appelé par la contresignature et le filet. */
export function journaliserNonCreation(r: ResultatCreationProvisoire, contexte: string): void {
  if (!r.cree && MOTIFS_A_JOURNALISER.has(r.motif))
    signalerErreurReseau(`${contexte} : page non créée (${r.motif})`, new Error(r.motif));
}

/** Revalidations reprises par passage, et pages lues pour les trouver (les « faites » ne bloquent plus la file). */
const LOT_REVALIDATIONS = 50;
const PAGE_REVALIDATIONS = 200;
const PAGES_REVALIDATIONS_MAX = 10;

/**
 * Reprend les revalidations restées à faire (la page est créée, le cache public n'a pas été expiré). Les événements
 * déjà suivis d'une « faite » sont écartés AVANT la borne de 50 : les nouveaux sont atteints même derrière beaucoup d'anciens.
 */
async function reprendreRevalidations(revalider: Revalidateur): Promise<void> {
  let curseur: string | undefined;
  let traitees = 0;
  for (let page = 0; page < PAGES_REVALIDATIONS_MAX && traitees < LOT_REVALIDATIONS; page += 1) {
    const aFaire = await prisma.teamMemberEvent.findMany({
      where: { action: ACTION_REVALIDATION_A_FAIRE },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, memberId: true, createdAt: true },
      take: PAGE_REVALIDATIONS,
      ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
    });
    if (aFaire.length === 0) return;
    curseur = aFaire[aFaire.length - 1]!.id;
    const ids = [...new Set(aFaire.flatMap((e) => (e.memberId ? [e.memberId] : [])))];
    const faites = await prisma.teamMemberEvent.findMany({
      where: { memberId: { in: ids }, action: ACTION_REVALIDATION_FAITE },
      select: { memberId: true, createdAt: true },
    });
    const derniereFaite = new Map<string, Date>();
    for (const f of faites) {
      if (!f.memberId) continue;
      const d = derniereFaite.get(f.memberId);
      if (!d || f.createdAt > d) derniereFaite.set(f.memberId, f.createdAt);
    }
    for (const e of aFaire) {
      if (traitees >= LOT_REVALIDATIONS) break;
      const memberId = e.memberId;
      if (!memberId) continue;
      const faite = derniereFaite.get(memberId);
      if (faite && faite >= e.createdAt) continue;
      traitees += 1;
      try {
        const m = await prisma.teamMember.findUnique({
          where: { id: memberId },
          select: { slug: true, departmentCode: true, citySlug: true, afficherVille: true },
        });
        if (!m) continue;
        const resultat = await revalider(
          m.slug,
          cheminsZoneCollaborateur({
            departmentCode: m.departmentCode,
            citySlug: m.citySlug,
            afficherVille: m.afficherVille,
          }),
        );
        // `false` = le cache n'a pas été expiré : on n'écrit pas « faite », le passage suivant réessaie.
        if (resultat === false) {
          signalerErreurReseau(
            "page provisoire : revalidation reprise non faite",
            new Error("revalidation_non_faite"),
          );
          continue;
        }
        await prisma.teamMemberEvent.create({
          data: {
            memberId,
            action: ACTION_REVALIDATION_FAITE,
            actor: "systeme",
            details: {},
          },
        });
        derniereFaite.set(memberId, new Date());
      } catch (err) {
        signalerErreurReseau("page provisoire : revalidation reprise", err);
      }
    }
  }
}

/**
 * Filet quotidien : crée les pages manquées (la contresignature a réussi, la création a échoué) ET celles des
 * personnes DÉJÀ contresignées avant ce régime. Part des dossiers `signe` contresignés sans fiche liée : un accord
 * n'est plus nécessaire. Une page retirée garde sa fiche (statut `retire`) : elle n'est jamais recréée.
 * Borné : 300 tentatives et 50 créations par passage (les plus anciennes contresignatures d'abord) ; chaque dossier dans son
 * `try/catch`. Éteint = aucun appel à la base.
 */
export async function rattraperPagesProvisoires(
  maintenant: Date = new Date(),
  revalider: Revalidateur = revalidateurApplication,
): Promise<{ examines: number; crees: number }> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire)))
    return { examines: 0, crees: 0 };
  try {
    await reprendreRevalidations(revalider);
  } catch (err) {
    signalerErreurReseau("page provisoire : revalidations à reprendre", err);
  }
  // Refus actifs écartés en base ; chaînes vides écartées avec les valeurs nulles.
  let refuses: string[] = [];
  try {
    refuses = (
      await prisma.teamPageRefus.findMany({
        where: { annuleAt: null },
        select: { apporteurId: true },
      })
    ).map((r) => r.apporteurId);
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Pas de relation Prisma dossier → fiche : on écarte à part les dossiers qui ont déjà une fiche (même retirée).
  const candidats = await prisma.apporteurReseau.findMany({
    where: {
      statut: "signe",
      signeParSocieteAt: { not: null },
      AND: [
        { contratSigneCle: { not: null } },
        { contratSigneCle: { not: "" } },
        { siren: { not: null } },
        { siren: { not: "" } },
      ],
      resilieAt: null,
      effaceLe: null,
      ...(refuses.length > 0 ? { id: { notIn: refuses } } : {}),
    },
    select: { id: true },
    orderBy: { signeParSocieteAt: "asc" },
    take: 5000,
  });
  if (candidats.length === 0) return { examines: 0, crees: 0 };
  const liees = await prisma.teamMember.findMany({
    where: { apporteurReseauId: { in: candidats.map((c) => c.id) } },
    select: {
      apporteurReseauId: true,
      status: true,
      provisoireEnLigneAt: true,
      publishedAt: true,
      withdrawnAt: true,
    },
  });
  // Une fiche liée jamais publiée ni retirée et sans page générique reste candidate (elle devient la page générique, A).
  const dejaFaits = new Set(
    liees
      .filter(
        (l) =>
          etatFicheExistante({
            status: l.status,
            provisoireEnLigneAt: l.provisoireEnLigneAt,
            publishedAt: l.publishedAt,
            withdrawnAt: l.withdrawnAt,
          }) !== "en_attente",
      )
      .map((l) => l.apporteurReseauId),
  );
  const restants = candidats.filter((c) => !dejaFaits.has(c.id));
  // Un dossier sans solution (sans département, prénom refusé) ne doit pas bloquer les suivants : on tourne selon le
  // jour (rotation simple, sans état ni migration) puis on borne les TENTATIVES (300) et les CRÉATIONS (50).
  const jour = Math.floor(maintenant.getTime() / 86_400_000);
  const decalage = restants.length > 0 ? (jour * TENTATIVES_FILET) % restants.length : 0;
  const signes = [...restants.slice(decalage), ...restants.slice(0, decalage)].slice(
    0,
    TENTATIVES_FILET,
  );
  let crees = 0;
  let examines = 0;
  // UN signal agrégé par motif et par passage (jamais un par dossier).
  const parMotif = new Map<string, number>();
  for (const sg of signes) {
    if (crees >= LOT_FILET) break;
    examines += 1;
    try {
      // Annonceur vide : l'étape « annonce-moteurs » du passage les prend toutes en un seul envoi.
      const r = await creerPageProvisoire(sg.id, maintenant, revalider, async () => undefined);
      if (r.cree) crees += 1;
      else if (MOTIFS_A_JOURNALISER.has(r.motif))
        parMotif.set(r.motif, (parMotif.get(r.motif) ?? 0) + 1);
    } catch (err) {
      signalerErreurReseau("page provisoire : filet quotidien", err);
    }
  }
  for (const [motif, n] of parMotif)
    signalerErreurReseau(
      `page provisoire : filet quotidien, ${n} dossier(s) sans page (${motif})`,
      new Error(motif),
    );
  return { examines, crees };
}

/** Démissions notifiées et non exécutées (la page est masquée même si le retrait immédiat a échoué). */
async function demissionsNotifieesDe(ids: string[]): Promise<Set<string>> {
  try {
    const l = await prisma.apporteurResiliation.findMany({
      where: { apporteurId: { in: ids }, initiative: "apporteur", executeeAt: null },
      select: { apporteurId: true, initiative: true, executeeAt: true },
    });
    return new Set(l.filter((r) => demissionNotifiee(r)).map((r) => r.apporteurId));
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2021") return new Set();
    throw e;
  }
}

const ACTION_MASQUEE = "provisoire.masquee";
const ACTION_REAFFICHEE = "provisoire.reaffichee";

/** Dernier geste de ce passage sur une page : masquage, réaffichage, ou aucun. */
function dernierMasquage(memberId: string) {
  return prisma.teamMemberEvent.findFirst({
    where: { memberId, action: { in: [ACTION_MASQUEE, ACTION_REAFFICHEE] } },
    orderBy: { createdAt: "desc" },
    select: { action: true, details: true },
  });
}

/**
 * Pages provisoires MASQUÉES par `etatPublic` (préavis ouvert, accord retiré, refus actif, dossier d'essai, dossier
 * plus signé) : le point de carte est retiré (`showOnMap = false`, événement `provisoire.masquee`) et le cache de la
 * carte est expiré par la revalidation injectée. La fiche et l'accord restent (rien n'est effacé). Inversement, une
 * page que CE passage a masquée et dont la cause a cessé (refus annulé, préavis levé) retrouve son point : un
 * masquage décidé par la console, un retrait ou un refus de la personne n'est jamais défait ici (F). Idempotent.
 * Une page annoncée aux moteurs puis masquée leur est signalée retirée, une fois par masquage, même si son point était
 * déjà retiré (`details.point = false` : le réaffichage ne le remet alors pas).
 * `apporteurId` : un seul dossier, pour le geste de la personne (refus, annulation du refus).
 */
export async function masquerPagesProvisoiresInvisibles(
  maintenant: Date = new Date(),
  revalider: Revalidateur = revalidateurApplication,
  apporteurId?: string,
): Promise<{ examines: number; masquees: number; reaffichees: number }> {
  const l = await prisma.teamMember.findMany({
    where: {
      category: "apporteur",
      provisoireEnLigneAt: { not: null },
      status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
      apporteurReseauId: apporteurId ?? { not: null },
      OR: [
        { showOnMap: true },
        { events: { some: { action: ACTION_MASQUEE } } },
        // Annoncée aux moteurs sans point sur la carte : son retrait doit tout de même leur être signalé.
        { events: { some: { action: "mise_en_ligne_signalee" } } },
      ],
    },
    select: {
      id: true,
      slug: true,
      status: true,
      showOnMap: true,
      latitude: true,
      longitude: true,
      provisoireEnLigneAt: true,
      erasureRequestedAt: true,
      apporteurReseauId: true,
      departmentCode: true,
      citySlug: true,
      afficherVille: true,
    },
    take: 200,
  });
  if (l.length === 0) return { examines: 0, masquees: 0, reaffichees: 0 };
  const ids = l.map((m) => m.apporteurReseauId!);
  const dossiers = new Map(
    (
      await prisma.apporteurReseau.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          statut: true,
          resilieAt: true,
          effaceLe: true,
          contratSigneCle: true,
          siren: true,
        },
      })
    ).map((d) => [d.id, d] as const),
  );
  const accords = new Map(
    (
      await prisma.apporteurPageProvisoireAccord.findMany({
        where: { apporteurId: { in: ids } },
        select: { apporteurId: true, retireAt: true },
      })
    ).map((a) => [a.apporteurId, a.retireAt] as const),
  );
  const demissions = await demissionsNotifieesDe(ids);
  const exclus = await exclusionsDePage(ids);
  let masquees = 0;
  let reaffichees = 0;
  for (const m of l) {
    const d = dossiers.get(m.apporteurReseauId!);
    const etat = etatPublic(
      {
        status: m.status,
        provisoireEnLigneAt: m.provisoireEnLigneAt,
        erasureRequestedAt: m.erasureRequestedAt,
      },
      {
        dossierSigne: d?.statut === "signe" && !d.effaceLe && !!d.contratSigneCle && !!d.siren,
        maintenant,
        // Pas d'accord n'est pas un retrait : seul un `retireAt` posé masque la page.
        accordRetireAt: accords.get(m.apporteurReseauId!) ?? null,
        preavisOuvert: (d?.resilieAt ?? null) !== null || demissions.has(m.apporteurReseauId!),
        refusActif: exclus.refus.has(m.apporteurReseauId!),
        dossierEssai: exclus.essai.has(m.apporteurReseauId!),
      },
    );
    let retiree = false;
    const zone = cheminsZoneCollaborateur({
      departmentCode: m.departmentCode,
      citySlug: m.citySlug,
      afficherVille: m.afficherVille,
    });
    try {
      const dernier = await dernierMasquage(m.id);
      const masquee = dernier?.action === ACTION_MASQUEE;
      if (etat === "invisible" && (m.showOnMap || !masquee)) {
        if (m.showOnMap)
          await prisma.teamMember.update({ where: { id: m.id }, data: { showOnMap: false } });
        await prisma.teamMemberEvent.create({
          data: {
            memberId: m.id,
            action: ACTION_MASQUEE,
            actor: "systeme",
            details: m.showOnMap ? {} : { point: false },
          },
        });
        masquees += 1;
        // Point remis puis retiré de nouveau sans retour en ligne : le retrait est déjà signalé.
        retiree = !masquee;
      } else if (etat === "provisoire" && masquee) {
        // Seulement si le DERNIER geste est un masquage de ce passage, et s'il avait retiré le point.
        const avaitUnPoint = (dernier.details as { point?: boolean } | null)?.point !== false;
        if (avaitUnPoint && !m.showOnMap && m.latitude !== null)
          await prisma.teamMember.update({ where: { id: m.id }, data: { showOnMap: true } });
        await prisma.teamMemberEvent.create({
          data: { memberId: m.id, action: ACTION_REAFFICHEE, actor: "systeme", details: {} },
        });
        reaffichees += 1;
      } else {
        // Page visible et point inchangé, ou déjà masquée : le geste de la personne rafraîchit tout de même le cache.
        if (apporteurId === undefined) continue;
      }
      // `false` : le cache n'a pas été expiré, le passage quotidien reprendra.
      if ((await revalider(m.slug, zone)) === false) await noterRevalidationAFaire(m.id);
    } catch (err) {
      signalerErreurReseau("page provisoire : point de carte non mis à jour", err);
    }
    // Après la revalidation, même manquée : ce signalement ne part qu'une fois. Sans attendre les moteurs.
    if (retiree) {
      try {
        await signalerRetraitAuxMoteurs(m.slug, zone);
      } catch (err) {
        signalerErreurReseau("page provisoire : retrait non signalé aux moteurs", err);
      }
    }
  }
  return { examines: l.length, masquees, reaffichees };
}
