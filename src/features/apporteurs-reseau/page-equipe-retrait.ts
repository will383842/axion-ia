// ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici, ni dans ce que ce fichier importe,
// et aucun `next/cache` (sans effet hors d'une requête). Les modules `src/server/equipe/**` portent
// `server-only` : ils ne sont PAS importés. Ce qu'ils font pour le retrait (fiche, photo, journal, preuve)
// est refait ici, volontairement en double, avec les mêmes garanties.
/**
 * Lot 39, PR 5 — Retrait de la page « Équipe » d'un apporteur, et effacement de la fiche cachée.
 *
 * `retirerPageEquipeDeLApporteur(apporteurId, motif)` est LA fonction unique. Appelée :
 *   - par l'apporteur qui retire son accord (écran de la PR 4, `motif = "personne"`) ;
 *   - à la PRISE D'EFFET de la résiliation (`motif = "fin_contrat"`), jamais pendant le préavis ;
 *   - quand l'administrateur retire l'apporteur du réseau (`motif = "retrait_reseau"`), tout de suite ;
 *   - par l'étape de rattrapage du passage quotidien, pour la fiche qu'un ancien worker aurait laissée.
 *
 * Effets : fiche `retire` (jamais republiée seule : accords retirés), hors carte, photo effacée TOUT DE SUITE
 * (fichiers puis colonnes), fiche cachée effacée 30 jours plus tard (`effacementPrevuAt`, voir
 * `effacerFichesCacheesEchues`), preuve d'opposition au registre, journal sans donnée personnelle, revalidation
 * de la fiche + du hub + du sitemap (par POST interne : le seul chemin qui marche depuis le worker).
 *
 * Idempotente et JAMAIS bloquante : aucune exception ne sort, l'opération appelante (résiliation, retrait du
 * réseau, purge) ne dépend pas de ce qui se passe ici.
 */
import { createHash } from "node:crypto";
import { rmdir, unlink } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

import { prisma } from "@/lib/prisma";
import { getCvStorageBasePath } from "@/server/careers/cv-storage";
import { revalidateContent } from "@/server/content-gen/shared/revalidate-content";

import { DELAI_EFFACEMENT_FICHE_JOURS, momentRetraitPage } from "./page-equipe-regles";
import { signalerErreurReseau } from "./signaler";

export type MotifRetraitPage = "personne" | "fin_contrat" | "retrait_reseau";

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

const URL_PUBLIQUE = /^\/api\/equipe\/photo\/([a-f0-9]{32})\/(?:256|1024)$/;
const COTES = [256, 1024] as const;
const FORM_REF_TEAM = "team-profile-";
const LOT_RATTRAPAGE = 50;

/** Valeur de `withdrawnBy` (varchar 20). */
const RETIRE_PAR: Record<MotifRetraitPage, string> = {
  personne: "personne",
  fin_contrat: "fin_contrat",
  retrait_reseau: "retrait_reseau",
};

/* ───────────────────── Fichiers de la photo (sans `server-only`) ───────────────────── */

/**
 * Mêmes racines que `racinePrivee` / `racinePublique` de `src/server/equipe/photo-collaborateur.ts`
 * (copiées : ce module est `server-only`). Le dossier des médias d'avis suit `getReviewMediaBasePath`.
 */
function racinePrivee(): string {
  return resolve(
    process.env["TEAM_PHOTO_PRIVATE_PATH"] ?? join(getCvStorageBasePath(), "equipe-photos"),
  );
}
function racinePublique(): string {
  const avis =
    process.env.NODE_ENV === "production"
      ? (process.env.REVIEW_MEDIA_PATH ?? "/var/data/reviews-media")
      : join(process.cwd(), ".reviews-media");
  return resolve(process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(avis, "equipe"));
}

async function supprimerFichier(chemin: string): Promise<boolean> {
  try {
    await unlink(chemin);
    return true;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "ENOENT") return true;
    console.error("[equipe-photo] suppression impossible", code);
    return false;
  }
}

interface FichiersPhoto {
  readonly photoStoragePath: string | null;
  readonly photoUrl256: string | null;
  readonly photoUrl1024: string | null;
}

/** Idempotent ; ignore tout chemin hors racine. Rend les chemins qui n'ont PAS pu être supprimés. */
async function purgerFichiersPhoto(photo: FichiersPhoto): Promise<string[]> {
  const restants: string[] = [];
  const pub = racinePublique();
  for (const url of [photo.photoUrl256, photo.photoUrl1024]) {
    const jeton = url ? URL_PUBLIQUE.exec(url)?.[1] : undefined;
    if (!jeton) continue;
    for (const cote of COTES) {
      const chemin = join(pub, `${jeton}-${cote}.webp`);
      if (!(await supprimerFichier(chemin))) restants.push(chemin);
    }
  }
  const prive = photo.photoStoragePath;
  if (prive && resolve(prive).startsWith(racinePrivee() + sep)) {
    if (!(await supprimerFichier(prive))) restants.push(prive);
    try {
      await rmdir(dirname(prive)); // dossier aléatoire de l'original, s'il est vide
    } catch {
      // non vide ou absent : sans effet
    }
  }
  return restants;
}

/* ───────────────────── Revalidation ───────────────────── */

async function revalider(slug: string): Promise<boolean> {
  const r = await revalidateContent({
    paths: [`/fr/equipe/${slug}`, "/fr/equipe", "/sitemap.xml"],
  });
  return r.ok;
}

/* ───────────────────── Retrait ───────────────────── */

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
    if (!m) return { etat: "aucune_fiche" };
    if (m.erasureRequestedAt) return { etat: "en_effacement" };

    const decision = momentRetraitPage(
      motif === "fin_contrat"
        ? { cause: "resiliation", dateEffet: options.dateEffet ?? maintenant, maintenant }
        : { cause: motif, maintenant },
    );
    if (!decision.retirer) return { etat: "pas_encore" };

    const aDesFichiers =
      m.photoStoragePath !== null || m.photoUrl256 !== null || m.photoUrl1024 !== null;
    const aDesAccords = m.publicationConsentAt !== null || m.photoConsentAt !== null || m.showOnMap;
    const dejaPropre =
      m.status === "retire" &&
      !aDesFichiers &&
      !aDesAccords &&
      m.photoKind !== "reelle" &&
      m.effacementPrevuAt !== null;
    if (dejaPropre) return { etat: "retiree", ecritures: false, revalidee: false };

    const restants = await retirerEtMasquer(m, motif, maintenant, decision.effacerFicheApres);
    if (restants === null) return { etat: "erreur" };
    const revalidee = await revalider(m.slug);
    return { etat: "retiree", ecritures: true, revalidee };
  } catch (err) {
    // Jamais d'exception vers l'appelant. Aucune donnée personnelle dans le signalement.
    signalerErreurReseau("page équipe d'un apporteur : retrait", err);
    return { etat: "erreur" };
  }
}

type Fiche = NonNullable<Awaited<ReturnType<typeof prisma.teamMember.findUnique>>>;

/** `null` = écriture impossible (fiche modifiée en parallèle) ; sinon le nombre de fichiers non supprimés. */
async function retirerEtMasquer(
  m: Fiche,
  motif: MotifRetraitPage,
  maintenant: Date,
  effacerFicheApres: Date | null,
): Promise<number | null> {
  // 1. La fiche est CACHÉE d'abord (le public ne voit plus rien), fichiers ensuite.
  const ok = await prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: { id: m.id, updatedAt: m.updatedAt, erasureRequestedAt: null },
      data: {
        status: "retire",
        // Un retrait antérieur garde sa date et son auteur : la trace ne se réécrit pas.
        ...(m.status === "retire" && m.withdrawnAt
          ? {}
          : { withdrawnAt: maintenant, withdrawnBy: RETIRE_PAR[motif] }),
        showOnMap: false,
        withdrawTokenHash: null,
        // Republier exigera un NOUVEL accord de publication et un NOUVEL accord photo.
        publicationConsentAt: null,
        publicationConsentVersion: null,
        photoConsentAt: null,
        photoConsentVersion: null,
        photoKind: "avatar",
        photoUrl256: null,
        photoUrl1024: null,
        photoAlt: null,
        photoEtat: "aucune",
        photoValideeAt: null,
        photoValideeParAdminId: null,
        photoRefusMotif: null,
        effacementPrevuAt: m.effacementPrevuAt ?? effacerFicheApres,
        // `photoStoragePath` reste tant que le fichier privé n'est pas supprimé (reprise au passage suivant).
      },
    });
    if (r.count !== 1) return false;
    await tx.teamMemberEvent.create({
      data: {
        memberId: m.id,
        action: "page_apporteur_retiree",
        actor: motif === "personne" ? "personne" : "systeme",
        details: { motif },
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
  if (!ok) return null;

  // 2. Photo effacée TOUT DE SUITE (variantes publiques + original privé, et photo proposée conservée
  // dans les réponses : sinon elle survivrait jusqu'à l'effacement de la fiche).
  const soumissions = await prisma.teamQuestionnaireSubmission.findMany({
    where: { memberId: m.id, photoStoragePath: { not: null } },
    select: { id: true, photoStoragePath: true },
  });
  const restants = await purgerFichiersPhoto(m);
  const soumisesEffacees: string[] = [];
  for (const s of soumissions) {
    const r = await purgerFichiersPhoto({
      photoStoragePath: s.photoStoragePath,
      photoUrl256: null,
      photoUrl1024: null,
    });
    if (r.length === 0) soumisesEffacees.push(s.id);
    else restants.push(...r);
  }
  if (soumisesEffacees.length > 0) {
    await prisma.teamQuestionnaireSubmission.updateMany({
      where: { id: { in: soumisesEffacees } },
      data: { photoStoragePath: null },
    });
  }
  if (restants.length === 0 && (m.photoStoragePath !== null || m.photoUrl256 !== null)) {
    await prisma.teamMember.updateMany({
      where: { id: m.id },
      data: { photoStoragePath: null, photoEffaceeAt: maintenant },
    });
  } else if (restants.length > 0) {
    console.error("[equipe-retrait-apporteur] fichiers photo non supprimés", restants);
  }
  return restants.length;
}

/* ───────────────────── Rattrapage et effacement (passage quotidien) ───────────────────── */

export interface BilanPagesEquipe {
  retirees: number;
  effacees: number;
  erreurs: number;
}

/**
 * Étape du passage quotidien, idempotente.
 *  1. Rattrapage : toute fiche liée à un apporteur `resilie` (effet passé) ou retiré du réseau, et encore
 *     visible ou portant encore une photo, est retirée (un ancien worker ne connaît pas ce retrait).
 *  2. Effacement : toute fiche cachée dont l'échéance (`effacementPrevuAt`) est passée est effacée pour de bon.
 */
export async function rattraperPagesEquipeApporteurs(
  maintenant: Date = new Date(),
): Promise<BilanPagesEquipe> {
  const bilan: BilanPagesEquipe = { retirees: 0, effacees: 0, erreurs: 0 };
  try {
    const liees = await prisma.teamMember.findMany({
      where: {
        apporteurReseauId: { not: null },
        erasureRequestedAt: null,
        OR: [
          { status: { not: "retire" } },
          { photoStoragePath: { not: null } },
          { photoUrl256: { not: null } },
          { effacementPrevuAt: null },
        ],
      },
      select: { apporteurReseauId: true },
      orderBy: { updatedAt: "asc" },
      take: LOT_RATTRAPAGE * 4,
    });
    const ids = liees.map((l) => l.apporteurReseauId).filter((v): v is string => v !== null);
    if (ids.length > 0) {
      const [resilies, classes] = await Promise.all([
        prisma.apporteurReseau.findMany({
          where: { id: { in: ids }, statut: "resilie" },
          select: { id: true, resilieAt: true },
        }),
        prisma.apporteurReseauRetrait.findMany({
          where: { apporteurId: { in: ids } },
          select: { apporteurId: true },
        }),
      ]);
      const aTraiter: Array<{ id: string; motif: MotifRetraitPage; dateEffet: Date | null }> = [
        ...classes.map((c) => ({
          id: c.apporteurId,
          motif: "retrait_reseau" as const,
          dateEffet: null,
        })),
        ...resilies
          .filter((r) => !classes.some((c) => c.apporteurId === r.id))
          .map((r) => ({ id: r.id, motif: "fin_contrat" as const, dateEffet: r.resilieAt })),
      ].slice(0, LOT_RATTRAPAGE);
      for (const a of aTraiter) {
        const r = await retirerPageEquipeDeLApporteur(a.id, a.motif, {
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
    const echues = await prisma.teamMember.findMany({
      where: {
        apporteurReseauId: { not: null },
        status: "retire",
        erasureRequestedAt: null,
        effacementPrevuAt: { lte: maintenant },
      },
      select: { id: true },
      orderBy: { effacementPrevuAt: "asc" },
      take: LOT_RATTRAPAGE,
    });
    for (const f of echues) {
      try {
        if (await effacerFicheCachee(f.id, maintenant)) bilan.effacees += 1;
      } catch (err) {
        bilan.erreurs += 1;
        signalerErreurReseau("page équipe d'un apporteur : effacement", err);
      }
    }
  } catch (err) {
    bilan.erreurs += 1;
    signalerErreurReseau("page équipe d'un apporteur : effacement", err);
  }
  return bilan;
}

/** Clé de personne des preuves de consentement d'une invitation (même formule que le retrait de l'app). */
function clePersonneInvitation(inviteId: string): string {
  return createHash("sha256").update(`team-invite:${inviteId}`).digest("hex");
}

/**
 * Effacement réel d'une fiche retirée et liée à un apporteur, dont l'échéance est passée : fichiers d'abord,
 * puis UNE transaction (fiche, réponses, invitations, journal, preuves liées) qui ne laisse qu'une ligne minimale
 * sans prénom, e-mail ni identifiant. Refuse (sans rien effacer) si la fiche n'est plus retirée, si l'échéance n'est
 * pas passée, ou si une autre fiche porte la même empreinte d'e-mail.
 */
async function effacerFicheCachee(memberId: string, maintenant: Date): Promise<boolean> {
  const m = await prisma.teamMember.findUnique({ where: { id: memberId } });
  if (
    !m ||
    m.status !== "retire" ||
    m.apporteurReseauId === null ||
    m.erasureRequestedAt !== null ||
    m.effacementPrevuAt === null ||
    m.effacementPrevuAt.getTime() > maintenant.getTime()
  ) {
    return false;
  }
  if (m.contactEmailHash) {
    const autre = await prisma.teamMember.findFirst({
      where: { contactEmailHash: m.contactEmailHash, id: { not: m.id } },
      select: { id: true },
    });
    if (autre) {
      signalerErreurReseau(
        "page équipe d'un apporteur : effacement refusé (autre fiche, même e-mail)",
        new Error("empreinte partagée"),
      );
      return false;
    }
  }
  const [invites, soumissions] = await Promise.all([
    prisma.teamQuestionnaireInvite.findMany({
      where: {
        OR: [
          { memberId: m.id },
          ...(m.contactEmailHash ? [{ emailHash: m.contactEmailHash }] : []),
        ],
      },
      select: { id: true, emailHash: true },
    }),
    prisma.teamQuestionnaireSubmission.findMany({
      where: { memberId: m.id },
      select: { photoStoragePath: true },
    }),
  ]);

  const restants = await purgerFichiersPhoto(m);
  for (const s of soumissions) {
    restants.push(
      ...(await purgerFichiersPhoto({
        photoStoragePath: s.photoStoragePath,
        photoUrl256: null,
        photoUrl1024: null,
      })),
    );
  }
  if (restants.length > 0) {
    console.error("[equipe-effacement] fichiers photo non supprimés", restants);
  }

  const cles = new Set<string>();
  if (m.contactEmailHash) cles.add(m.contactEmailHash);
  for (const i of invites) {
    cles.add(clePersonneInvitation(i.id));
    if (i.emailHash) cles.add(i.emailHash);
  }
  await prisma.$transaction(async (tx) => {
    const verrou = await tx.teamMember.updateMany({
      where: { id: m.id, updatedAt: m.updatedAt, status: "retire" },
      data: { erasureRequestedAt: m.effacementPrevuAt },
    });
    if (verrou.count !== 1) throw new Error("fiche-modifiee");
    await tx.consentEvent.deleteMany({
      where: { personKey: { in: [...cles] }, formRef: { startsWith: FORM_REF_TEAM } },
    });
    await tx.teamQuestionnaireSubmission.deleteMany({ where: { memberId: m.id } });
    await tx.teamQuestionnaireInvite.deleteMany({
      where: { id: { in: invites.map((i) => i.id) } },
    });
    await tx.teamMemberEvent.deleteMany({ where: { memberId: m.id } });
    await tx.teamMember.delete({ where: { id: m.id } });
    await tx.teamMemberEvent.create({
      data: {
        memberId: null,
        action: "effacement",
        actor: "systeme",
        details: {
          cause: "fin_contrat_apporteur",
          delaiJours: DELAI_EFFACEMENT_FICHE_JOURS,
          traiteLe: maintenant.toISOString(),
          fichiersRestants: [...restants],
        },
      },
    });
  });
  return true;
}
