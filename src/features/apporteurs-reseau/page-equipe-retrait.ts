// ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici, ni dans ce que ce fichier importe,
// et aucun `next/cache` (sans effet hors d'une requête). Les modules `src/server/equipe/**` portent
// `server-only` : ils ne sont PAS importés. Ce qu'ils font pour le retrait (fiche, photo, journal, preuve)
// est refait ici, volontairement en double, avec les mêmes garanties.
/**
 * Lot 39, PR 5 — Retrait de la page « Équipe » d'un apporteur, mise à l'écart de la fiche, alerte à Will à 30 jours.
 *
 * `retirerPageEquipeDeLApporteur(apporteurId, motif)` est LA fonction unique. Appelée :
 *   - par l'apporteur qui retire son accord (écran de la PR 4, `motif = "personne"`) ;
 *   - à la PRISE D'EFFET de la résiliation (`motif = "fin_contrat"`), jamais pendant le préavis ;
 *   - quand l'administrateur retire l'apporteur du réseau (`motif = "retrait_reseau"`), tout de suite ;
 *   - par l'étape de rattrapage du passage quotidien, pour la fiche qu'un ancien worker aurait laissée.
 *
 * RÈGLE DE FER : on ne supprime JAMAIS de données de personnes ; on met à l'écart et Will décide. Rien n'est
 * effacé ici hormis les variantes PUBLIQUES de la photo (-256/-1024.webp). L'original privé, les photos proposées
 * dans les réponses, les réponses, les invitations, le journal et les preuves de consentement restent.
 *
 * Effets : fiche `retire` (jamais republiée seule : accords retirés), hors carte, variantes publiques de la photo
 * supprimées TOUT DE SUITE, échéance de 30 jours (`effacementPrevuAt`) à laquelle une ALERTE interne demande une
 * décision de Will (rien n'est supprimé), preuve d'opposition au registre, journal sans donnée personnelle,
 * revalidation de la fiche + du hub + du sitemap (par POST interne : le seul chemin qui marche depuis le worker),
 * retentée au passage suivant si elle a échoué.
 *
 * Idempotente et JAMAIS bloquante : aucune exception ne sort, l'opération appelante (résiliation, retrait du
 * réseau, purge) ne dépend pas de ce qui se passe ici.
 */
import { join, resolve } from "node:path";

import { revaliderFicheDepuisLeWorker } from "@/lib/equipe/revalider-distant";
import { signalerRetraitAuxMoteurs } from "@/lib/equipe/signaler-retrait";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { aEteEnLigne, noterRedirection } from "@/lib/equipe/redirections";
import { prisma } from "@/lib/prisma";
import { jetonDeUrl, purgerVariantesDuJeton } from "@/server/equipe/photo-variantes";

import { alerteInterne } from "./alerte-interne";
import { retirerAccordProvisoire } from "./page-provisoire-accord";
import { enregistrerRefus } from "./page-equipe-refus";
import { dejaEnvoye } from "./commissions";
import { viderBrouillon } from "./page-equipe-brouillon-vidage";
import { DELAI_EFFACEMENT_FICHE_JOURS, momentRetraitPage } from "./page-equipe-regles";
import { signalerErreurReseau } from "./signaler";

/**
 * `demission` et `blocage` (page provisoire, PR 9) : retrait IMMÉDIAT décidé depuis la console, comme `retrait_reseau`.
 * `blocage` est réversible côté contrat (rien n'est effacé) ; seule la fiche, la carte et les demandes s'arrêtent.
 */
export type MotifRetraitPage =
  "personne" | "fin_contrat" | "retrait_reseau" | "purge" | "demission" | "blocage";

export type ResultatRetraitPage =
  /** Aucune fiche liée à cet apporteur. */
  | { readonly etat: "aucune_fiche" }
  /** La fiche est retirée et nettoyée (ou l'était déjà) : rien de plus à faire. */
  | { readonly etat: "retiree"; readonly ecritures: boolean; readonly revalidee: boolean }
  /** Le moment n'est pas venu (prise d'effet dans le futur). */
  | { readonly etat: "pas_encore" }
  /** Une demande d'effacement est en cours : la fiche ne se touche plus. */
  | { readonly etat: "en_effacement" }
  | { readonly etat: "erreur" };

const LOT_RATTRAPAGE = 50;

/** Valeur de `withdrawnBy` (varchar 20). */
const RETIRE_PAR: Record<MotifRetraitPage, string> = {
  personne: "personne",
  fin_contrat: "fin_contrat",
  retrait_reseau: "retrait_reseau",
  purge: "purge",
  demission: "demission",
  blocage: "blocage",
};

/* ───────────────────── Fichiers de la photo (sans `server-only`) ───────────────────── */

/**
 * Même racine que `racinePublique` de `src/server/equipe/photo-collaborateur.ts` (copiée : ce module est
 * `server-only`). Le dossier des médias d'avis suit `getReviewMediaBasePath`.
 */
function racinePublique(): string {
  const avis =
    process.env.NODE_ENV === "production"
      ? (process.env.REVIEW_MEDIA_PATH ?? "/var/data/reviews-media")
      : join(process.cwd(), ".reviews-media");
  return resolve(process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(avis, "equipe"));
}

interface VariantesPubliques {
  readonly photoUrl256: string | null;
  readonly photoUrl1024: string | null;
}

/**
 * Supprime UNIQUEMENT les variantes publiques (-256/-1024.webp). L'original privé n'est jamais touché.
 * Idempotent ; rend les chemins qui n'ont PAS pu être supprimés.
 */
async function purgerVariantesPubliques(photo: VariantesPubliques): Promise<string[]> {
  const restants: string[] = [];
  const pub = racinePublique();
  for (const url of [photo.photoUrl256, photo.photoUrl1024]) {
    const jeton = jetonDeUrl(url);
    if (!jeton) continue;
    restants.push(...(await purgerVariantesDuJeton(pub, jeton)));
  }
  return restants;
}

/* ───────────────────── Revalidation ───────────────────── */

const ACTION_REVALIDATION_A_REFAIRE = "revalidation_a_refaire";
const ACTION_REVALIDATION_FAITE = "revalidation_faite";
const ACTION_ALERTE_30_JOURS = "page_apporteur_decision_will";
const TITRE_ALERTE_30_JOURS = "Page équipe d'un apporteur : décision à prendre";
const MESSAGE_ALERTE_30_JOURS =
  "Page retirée depuis 30 jours. Rien n'a été supprimé : à vous de décider.";

async function revalider(
  slug: string,
  zone: { departmentCode: string | null; citySlug: string | null; afficherVille: boolean },
): Promise<boolean> {
  // L-REG : les pages de région et de ville du collaborateur se mettent à jour avec la sienne.
  return revaliderFicheDepuisLeWorker(slug, cheminsZoneCollaborateur(zone));
}

/** Garde une trace (journal, sans donnée personnelle) : le passage suivant retente la revalidation. */
async function noterRevalidation(memberId: string, action: string): Promise<void> {
  try {
    await prisma.teamMemberEvent.create({
      data: { memberId, action, actor: "systeme", details: {} },
    });
  } catch (err) {
    signalerErreurReseau("page équipe d'un apporteur : trace de revalidation", err);
  }
}

/* ───────────────────── Retrait ───────────────────── */

const plusJours = (d: Date, n: number): Date => new Date(d.getTime() + n * 86_400_000);

/**
 * Retire la page de l'apporteur. `dateEffet` : pour `fin_contrat`, la date de prise d'effet (le retrait ne part
 * pas avant) ; ignorée pour les autres motifs.
 */
export async function retirerPageEquipeDeLApporteur(
  apporteurId: string,
  motif: MotifRetraitPage,
  options: { readonly dateEffet?: Date | null; readonly maintenant?: Date } = {},
): Promise<ResultatRetraitPage> {
  try {
    const maintenant = options.maintenant ?? new Date();
    const m = await prisma.teamMember.findUnique({ where: { apporteurReseauId: apporteurId } });
    const decision = momentRetraitPage(
      motif === "fin_contrat"
        ? { cause: "resiliation", dateEffet: options.dateEffet ?? maintenant, maintenant }
        : {
            cause:
              motif === "purge" || motif === "demission" || motif === "blocage"
                ? "retrait_reseau"
                : motif,
            maintenant,
          },
    );
    // B2 : tous motifs, dès que le retrait est effectif — même sans fiche, même en cours d'effacement : le
    // brouillon « Ma page » tient à l'apporteur, pas à la fiche. Seul le fichier privé du brouillon part ; ce
    // n'est PAS une purge de personne. Jamais bloquant.
    if (decision.retirer) {
      try {
        await viderBrouillon(apporteurId);
      } catch (err) {
        signalerErreurReseau("page équipe d'un apporteur : brouillon", err);
      }
    }
    // Page provisoire : l'accord éventuel tombe avec le retrait, tous motifs, même sans fiche ; sans accord, la fiche retirée
    // (ou le refus ci-dessous) empêche le filet quotidien de recréer la page. Jamais bloquant.
    if (decision.retirer) {
      try {
        await retirerAccordProvisoire(apporteurId, maintenant);
      } catch (err) {
        signalerErreurReseau("page équipe d'un apporteur : accord provisoire", err);
      }
    }
    // Sans accord enregistré et sans fiche, rien ne garderait la trace d'un retrait demandé par la personne : le
    // filet quotidien créerait la page générique. Le retrait explicite devient donc un refus de page (réversible).
    if (!m && decision.retirer && motif === "personne") {
      try {
        await enregistrerRefus(apporteurId, "espace");
      } catch (err) {
        signalerErreurReseau("page équipe d'un apporteur : refus après retrait", err);
      }
    }
    if (!m) return { etat: "aucune_fiche" };
    if (m.erasureRequestedAt) return { etat: "en_effacement" };
    if (!decision.retirer) return { etat: "pas_encore" };

    // L'échéance de l'alerte part de max(dateEffet, maintenant) : une ancienne résiliation rattrapée tard ne
    // déclenche pas l'alerte le jour même.
    const base =
      motif === "fin_contrat" && options.dateEffet && options.dateEffet > maintenant
        ? options.dateEffet
        : maintenant;
    const echeance = plusJours(base, DELAI_EFFACEMENT_FICHE_JOURS);

    const aDesAccords =
      m.publicationConsentAt !== null ||
      m.photoConsentAt !== null ||
      m.showOnMap ||
      m.provisoireEnLigneAt !== null;
    const dejaMiseAEcart =
      m.status === "retire" &&
      !aDesAccords &&
      m.photoKind !== "reelle" &&
      m.effacementPrevuAt !== null;
    const aDesVariantes = m.photoUrl256 !== null || m.photoUrl1024 !== null;
    if (dejaMiseAEcart && !aDesVariantes) {
      return { etat: "retiree", ecritures: false, revalidee: false };
    }

    // Mise à l'écart déjà faite, il reste seulement des variantes publiques (unlink en échec la fois d'avant) :
    // on ne réécrit PAS la transaction ni le journal, on reprend la suppression des fichiers.
    if (!dejaMiseAEcart) {
      const ecrit = await mettreALEcart(m, motif, maintenant, echeance);
      if (!ecrit) return { etat: "erreur" };
    }
    const restants = await supprimerVariantesEtColonnes(m);
    if (restants.length > 0)
      console.error("[equipe-retrait-apporteur] variantes non supprimées", restants.length);

    if (dejaMiseAEcart) return { etat: "retiree", ecritures: true, revalidee: false };
    const revalidee = await revalider(m.slug, m);
    if (!revalidee) await noterRevalidation(m.id, ACTION_REVALIDATION_A_REFAIRE);
    // B3 : les moteurs apprennent le retrait (page déjà signalée), quel que soit l'interrupteur. Jamais bloquant.
    try {
      await signalerRetraitAuxMoteurs(m.slug, cheminsZoneCollaborateur(m));
    } catch (err) {
      signalerErreurReseau("page équipe d'un apporteur : signalement du retrait", err);
    }
    return { etat: "retiree", ecritures: true, revalidee };
  } catch (err) {
    // Jamais d'exception vers l'appelant. Aucune donnée personnelle dans le signalement.
    signalerErreurReseau("page équipe d'un apporteur : retrait", err);
    return { etat: "erreur" };
  }
}

type Fiche = NonNullable<Awaited<ReturnType<typeof prisma.teamMember.findUnique>>>;

/**
 * Cache la fiche (le public ne voit plus rien) en UNE transaction : retrait, journal, preuve d'opposition.
 * Rien n'est supprimé. `false` = fiche modifiée en parallèle (verrou sur `updatedAt`).
 */
async function mettreALEcart(
  m: Fiche,
  motif: MotifRetraitPage,
  maintenant: Date,
  echeance: Date,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: { id: m.id, updatedAt: m.updatedAt, erasureRequestedAt: null },
      data: {
        status: "retire",
        // Un retrait antérieur garde sa date et son auteur : la trace ne se réécrit pas.
        ...(m.status === "retire" && m.withdrawnAt
          ? {}
          : { withdrawnAt: maintenant, withdrawnBy: RETIRE_PAR[motif] }),
        showOnMap: false,
        // La mise en ligne de la page provisoire s'éteint avec le retrait (jamais republiée seule).
        provisoireEnLigneAt: null,
        withdrawTokenHash: null,
        // Republier exigera un NOUVEL accord de publication et un NOUVEL accord photo.
        publicationConsentAt: null,
        publicationConsentVersion: null,
        photoConsentAt: null,
        photoConsentVersion: null,
        photoKind: "avatar",
        photoAlt: null,
        photoEtat: "aucune",
        photoValideeAt: null,
        photoValideeParAdminId: null,
        photoRefusMotif: null,
        // Échéance de l'ALERTE (décision de Will), jamais d'une suppression.
        effacementPrevuAt: m.effacementPrevuAt ?? echeance,
        // `photoUrl256/1024` restent jusqu'à la suppression des variantes publiques (reprise au passage suivant).
        // `photoStoragePath` (original privé) reste TOUJOURS.
      },
    });
    if (r.count !== 1) return false;
    // D9 : l'adresse d'une page déjà en ligne (publiée ou provisoire) n'est jamais redonnée (empreinte seule).
    if (aEteEnLigne(m)) {
      await noterRedirection(tx, m.slug, motif === "fin_contrat" ? "fin_contrat" : "retrait");
    }
    await tx.teamMemberEvent.create({
      data: {
        memberId: m.id,
        action: "page_apporteur_retiree",
        actor: motif === "personne" ? "personne" : "systeme",
        details: { motif, miseAEcart: true },
      },
    });
    if (m.contactEmailHash) {
      const optouts: Array<{ formRef: string; version: string | null }> = [];
      if (m.publicationConsentAt) {
        optouts.push({
          formRef: "team-profile-publication",
          version: m.publicationConsentVersion,
        });
      }
      if (m.photoConsentAt) {
        optouts.push({ formRef: "team-profile-photo", version: m.photoConsentVersion });
      }
      if (optouts.length > 0) {
        await tx.consentEvent.createMany({
          data: optouts.map((o) => ({
            personKey: m.contactEmailHash as string,
            formRef: o.formRef,
            consentVersion: o.version ?? "inconnue",
            action: "optout",
            occurredAt: maintenant,
            ipHash: null,
            userAgent: null,
          })),
        });
      }
    }
    return true;
  });
}

/** Supprime les variantes publiques seulement, puis (si tout est parti) vide les colonnes d'URL publiques. */
async function supprimerVariantesEtColonnes(m: Fiche): Promise<string[]> {
  const restants = await purgerVariantesPubliques(m);
  if (restants.length === 0 && (m.photoUrl256 !== null || m.photoUrl1024 !== null)) {
    await prisma.teamMember.updateMany({
      where: { id: m.id },
      data: { photoUrl256: null, photoUrl1024: null },
    });
  }
  return restants;
}

/* ───────────────────── Rattrapage et alerte (passage quotidien) ───────────────────── */

export interface BilanPagesEquipe {
  retirees: number;
  /** Fiches pour lesquelles l'alerte « décision de Will » a été émise (rien n'est supprimé). */
  alertees: number;
  erreurs: number;
}

const TAILLE_LOT_IDS = 500;

/**
 * Étape du passage quotidien, idempotente. Ne supprime RIEN.
 *  1. Rattrapage : on part des apporteurs `resilie` (effet passé) ou retirés du réseau, puis on cherche leurs
 *     fiches ; toute fiche encore visible ou portant encore des variantes publiques est retirée.
 *  2. Revalidation retentée pour les fiches dont la précédente a échoué.
 *  3. Alerte interne, une seule fois par fiche, quand l'échéance de 30 jours est passée.
 */
export async function rattraperPagesEquipeApporteurs(
  maintenant: Date = new Date(),
): Promise<BilanPagesEquipe> {
  const bilan: BilanPagesEquipe = { retirees: 0, alertees: 0, erreurs: 0 };
  try {
    const [resilies, classes] = await Promise.all([
      prisma.apporteurReseau.findMany({
        where: { statut: "resilie", resilieAt: { lte: maintenant } },
        select: { id: true, resilieAt: true },
      }),
      prisma.apporteurReseauRetrait.findMany({
        // Plan 39-2 : une fiche REMISE dans le réseau n'est plus classée.
        where: { remisLe: null },
        select: { apporteurId: true },
      }),
    ]);
    const parId = new Map<string, { motif: MotifRetraitPage; dateEffet: Date | null }>();
    for (const r of resilies) parId.set(r.id, { motif: "fin_contrat", dateEffet: r.resilieAt });
    for (const c of classes) parId.set(c.apporteurId, { motif: "retrait_reseau", dateEffet: null });
    const ids = [...parId.keys()];
    let traites = 0;
    for (let i = 0; i < ids.length && traites < LOT_RATTRAPAGE; i += TAILLE_LOT_IDS) {
      const fiches = await prisma.teamMember.findMany({
        where: {
          apporteurReseauId: { in: ids.slice(i, i + TAILLE_LOT_IDS) },
          erasureRequestedAt: null,
          OR: [
            { status: { not: "retire" } },
            { photoUrl256: { not: null } },
            { photoUrl1024: { not: null } },
            { effacementPrevuAt: null },
          ],
        },
        select: { apporteurReseauId: true },
        orderBy: { updatedAt: "asc" },
        take: LOT_RATTRAPAGE - traites,
      });
      for (const f of fiches) {
        const a = f.apporteurReseauId ? parId.get(f.apporteurReseauId) : undefined;
        if (!a || !f.apporteurReseauId) continue;
        traites += 1;
        const r = await retirerPageEquipeDeLApporteur(f.apporteurReseauId, a.motif, {
          dateEffet: a.dateEffet,
          maintenant,
        });
        if (r.etat === "retiree" && r.ecritures) bilan.retirees += 1;
        else if (r.etat === "erreur") bilan.erreurs += 1;
      }
    }
  } catch (err) {
    bilan.erreurs += 1;
    signalerErreurReseau("page équipe d'un apporteur : rattrapage", err);
  }

  try {
    await retenterRevalidations();
  } catch (err) {
    bilan.erreurs += 1;
    signalerErreurReseau("page équipe d'un apporteur : revalidation", err);
  }

  try {
    const echues = await prisma.teamMember.findMany({
      where: {
        apporteurReseauId: { not: null },
        status: "retire",
        erasureRequestedAt: null,
        effacementPrevuAt: { lte: maintenant },
        events: { none: { action: ACTION_ALERTE_30_JOURS } },
      },
      select: { id: true, apporteurReseauId: true },
      orderBy: { effacementPrevuAt: "asc" },
      take: LOT_RATTRAPAGE,
    });
    for (const f of echues) {
      try {
        // Alerte d'abord, journal ensuite : si l'alerte n'est pas partie (ni déjà envoyée), aucun évènement
        // n'est écrit et la fiche est reprise au passage suivant. `jobId` fixe : jamais deux alertes.
        const jobId = `page-equipe-30j-${f.id}`;
        const partie = await alerteInterne({
          jobId,
          code: "page_equipe_decision_will",
          titre: TITRE_ALERTE_30_JOURS,
          message: MESSAGE_ALERTE_30_JOURS,
          cibleType: "TeamMember",
          cibleId: f.id,
          chemin: `apporteurs/${f.apporteurReseauId}`,
          maintenant,
        });
        if (!partie && !(await dejaEnvoye(jobId))) {
          bilan.erreurs += 1;
          continue;
        }
        await prisma.teamMemberEvent.create({
          data: {
            memberId: f.id,
            action: ACTION_ALERTE_30_JOURS,
            actor: "systeme",
            details: { message: MESSAGE_ALERTE_30_JOURS, traiteLe: maintenant.toISOString() },
          },
        });
        console.warn(`[equipe-retrait-apporteur] ${MESSAGE_ALERTE_30_JOURS} (fiche ${f.id})`);
        bilan.alertees += 1;
      } catch (err) {
        bilan.erreurs += 1;
        signalerErreurReseau("page équipe d'un apporteur : alerte à 30 jours", err);
      }
    }
  } catch (err) {
    bilan.erreurs += 1;
    signalerErreurReseau("page équipe d'un apporteur : alerte à 30 jours", err);
  }
  return bilan;
}

/** Rejoue les revalidations dont la dernière trace est « à refaire ». */
async function retenterRevalidations(): Promise<void> {
  const demandes = await prisma.teamMemberEvent.findMany({
    where: { action: ACTION_REVALIDATION_A_REFAIRE, memberId: { not: null } },
    select: { memberId: true },
    orderBy: { createdAt: "desc" },
    take: LOT_RATTRAPAGE * 4,
  });
  const vus = new Set<string>();
  for (const d of demandes) {
    const id = d.memberId;
    if (!id || vus.has(id)) continue;
    vus.add(id);
    if (vus.size > LOT_RATTRAPAGE) break;
    const derniere = await prisma.teamMemberEvent.findFirst({
      where: {
        memberId: id,
        action: { in: [ACTION_REVALIDATION_A_REFAIRE, ACTION_REVALIDATION_FAITE] },
      },
      select: { action: true },
      orderBy: { createdAt: "desc" },
    });
    if (derniere?.action !== ACTION_REVALIDATION_A_REFAIRE) continue;
    const m = await prisma.teamMember.findUnique({
      where: { id },
      select: { slug: true, citySlug: true, departmentCode: true, afficherVille: true },
    });
    if (m && (await revalider(m.slug, m))) await noterRevalidation(id, ACTION_REVALIDATION_FAITE);
  }
}
