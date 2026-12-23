import "server-only";

/**
 * Mise en ligne d'une fiche de l'équipe (PUB-1a) : l'UNIQUE endroit où une fiche passe à « publie ».
 *
 * Will clique « Valider et mettre en ligne » : la transaction écrit, puis (dans cet ordre, avec `await`) le cache
 * est invalidé (fiche, liste, plan du site) et les moteurs sont prévenus si `equipe.signalement_moteurs` est
 * allumé. Aucune donnée personnelle dans les événements du journal.
 *
 * AU22-B : l'examen automatique CONSEILLE (`avis`) et ne bloque pas. Seules les protections de la personne refusent.
 */
import {
  photoBloquePublication,
  MESSAGE_PHOTO_A_VALIDER,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { NOTE_PREUVE_MIN } from "@/lib/equipe/console/schemas";
import { racineSlugPage } from "@/lib/equipe/regles";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { aEteEnLigne } from "@/lib/equipe/redirections";
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { pingIndexNow, signalerAuxMoteurs } from "@/lib/indexnow";
import { planifierControlePublication } from "@/server/seo-pilotage/controle-publication/planifier";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  avisExamen,
  codesConseils,
  lireEtatExamen,
  refusProtection,
  verifierForcage,
} from "@/server/equipe/examen/refus";
import { phraseDeRaison } from "@/server/equipe/examen/libelles";
import { Abandon, premierSlugLibre } from "@/server/equipe/questionnaire/questionnaire";

/** Aucun autre acteur en V1a : pas de publication automatique. */
export type ActeurPublication = {
  readonly type: "admin";
  readonly userId: string;
  /** « Publier quand même » (RED-4i) : revérifié ici, jamais cru sur parole. */
  readonly force?: { readonly examenId: string; readonly motif: string } | undefined;
  /** Adresse de la photo que l'administrateur a sous les yeux : « Valider » la valide du même geste. */
  readonly photoVue?: string | undefined;
  /** Version (`updatedAt`) de la fiche que l'administrateur a relue ; absente : lue à l'entrée. */
  readonly versionAttendue?: string | undefined;
};

export type ResultatPublication =
  | {
      ok: true;
      memberId: string;
      slug: string;
      apporteurReseauId: string | null;
      validatedAt: Date;
      urlsPurgees: number;
      moteursPrevenus: boolean;
      moteurs: StatutMoteurs;
      annonceEteinte: boolean;
      avis: string[];
      /** La ville, non acceptée par la personne, a été retirée de l'adresse. */
      adresseCorrigee: boolean;
      /** La fiche figure vraiment au plan du site. */
      planDuSite: boolean;
    }
  | { ok: false; erreur: string };

export const MESSAGE_FICHE_CHANGEE =
  "La fiche a changé depuis votre lecture. Relisez-la puis validez de nouveau.";
export const AVIS_CACHE_NON_RAFRAICHI =
  "La page est en ligne, mais son affichage n'a pas pu être rafraîchi : il peut prendre un moment.";
const MESSAGE_ACCORD_V2 =
  "Mise en ligne impossible : l'accord de publication v2 de la personne n'est pas enregistré.";
const MESSAGE_EN_PREPARATION =
  "Les agents préparent encore cette page : attendez qu'elle soit à valider.";
const MESSAGE_APERCU = "Mise en ligne impossible : la personne relit encore l'aperçu de sa page.";

export const MESSAGE_SLUG_VILLE_NON_CONSENTIE =
  "Mise en ligne impossible (slug_ville_non_consentie) : l'adresse de la page contient la ville, alors que la personne n'a pas coché « Afficher ma ville ». Corrigez l'adresse avant de publier.";

/**
 * Fiche d'apporteur, ville masquée, dont l'adresse n'est pas celle attendue sans ville : `racine` ou
 * `racine-<n>` (suffixe d'unicité). Comparée à l'adresse attendue, pas à une sous-chaîne : un slug figé
 * `marie-grenoble` reste refusé après suppression de la ville (`citySlug` nul), et un prénom égal au nom de la
 * ville (`nancy-…` à Nancy) n'est plus refusé à tort.
 */
export function adresseContientLaVilleNonConsentie(m: {
  category?: string | null;
  afficherVille: boolean;
  firstName: string;
  departmentCode: string | null;
  slug: string;
}): boolean {
  if (m.category !== "apporteur" || m.afficherVille) return false;
  const racine = racineSlugPage(m.firstName, {
    ville: null,
    codeDepartement: m.departmentCode,
    afficherVille: false,
  });
  if (!racine) return false;
  return !(m.slug === racine || new RegExp(`^${racine}-\\d+$`).test(m.slug));
}

/**
 * Les deux refus propres à la mise en ligne d'une page de collaborateur, avec LEURS messages : appelée par la
 * transaction ci-dessous ET par `validerEtPublier` (avant toute écriture). `null` = rien à refuser.
 */
export function refusMiseEnLigne(m: {
  status: string;
  apporteurReseauId: string | null;
  publicationConsentVersion: string | null;
}): string | null {
  if (
    m.apporteurReseauId !== null &&
    m.publicationConsentVersion !== TEAM_CONSENT_VERSIONS.publication.apporteurV2.version
  ) {
    return MESSAGE_ACCORD_V2;
  }
  if (m.status === "en_apercu") return MESSAGE_APERCU;
  if (m.status === "en_preparation") return MESSAGE_EN_PREPARATION;
  return null;
}

export const MESSAGE_PHOTO_A_REFAIRE =
  "Vous avez demandé une autre photo : attendez la nouvelle, ou validez celle-ci avec le bouton photo.";
// Sans photo vue (page d'une fiche) : la validation de la photo n'est pas sur l'écran, on dit où elle est.
export const MESSAGE_PHOTO_A_REFAIRE_HORS_FILE =
  "Vous avez demandé une autre photo : attendez la nouvelle, ou validez celle-ci depuis l'écran « À valider », liste « Photos à examiner ».";
export const MESSAGE_PHOTO_A_VALIDER_HORS_FILE =
  "Impossible de publier : la photo n'est pas validée. Elle se valide depuis l'écran « À valider », liste « Photos à examiner ».";
export const MESSAGE_REFUS_DE_PAGE =
  "La personne a refusé d'avoir une page : il faut son nouvel accord.";

export const MESSAGE_PHOTO_OBLIGATOIRE =
  "La photo est obligatoire : ajoutez ou validez une vraie photo avant la mise en ligne.";

/**
 * Décision de Will (13/12/2026) : la photo est le SEUL blocage de publication. Condition, pour TOUTE fiche :
 * `photoKind = "reelle"`, une variante publique affichable (`photoUrl256`) et l'accord photo (`photoConsentAt`).
 * Une fiche d'apporteur exige en plus `photoValideeAt` (posée par `validerPhoto`, qui refuse les fiches non liées
 * à un apporteur) : c'est `photoBloquePublication`, vérifiée juste après. Le forçage de l'examen ne la contourne
 * jamais (elle est vérifiée dans la transaction, après lui).
 */
export function photoObligatoireManque(m: {
  photoConsentAt: Date | null;
  photoKind: string;
  photoUrl256: string | null;
}): boolean {
  return !(
    m.photoConsentAt !== null &&
    m.photoKind === "reelle" &&
    (m.photoUrl256 ?? "").trim() !== ""
  );
}

export async function publierFicheEquipe(
  memberId: string,
  acteur: ActeurPublication,
  maintenant: Date = new Date(),
): Promise<ResultatPublication> {
  // Examen avant mise en ligne : il conseille (RED-4i, AU22-B). « Publier quand même » reste revérifié.
  let forceExamenId: string | null = null;
  const avis: string[] = [];
  // La version est lue AVANT le contrôle des textes : une écriture entre les deux fait refuser.
  let version = acteur.versionAttendue;
  if (version === undefined) {
    const lue = await prisma.teamMember.findUnique({
      where: { id: memberId },
      select: { updatedAt: true },
    });
    if (!lue) return { ok: false, erreur: "Fiche introuvable." };
    version = lue.updatedAt.toISOString();
  }
  const etatExamen = await lireEtatExamen(memberId);
  if (etatExamen.interrupteurActif) {
    if (acteur.force) {
      const v = await verifierForcage({
        memberId,
        userId: acteur.userId,
        examenId: acteur.force.examenId,
        motif: acteur.force.motif,
      });
      if (!v.ok) return { ok: false, erreur: v.erreur };
      forceExamenId = v.examenId;
    } else {
      avis.push(...avisExamen(etatExamen));
    }
  }
  const nombreAvisExamen = avis.length;
  const conseilsIgnores = etatExamen.interrupteurActif ? codesConseils(etatExamen) : [];
  const refusTextes = await refusProtection(memberId);
  if (refusTextes) return { ok: false, erreur: refusTextes };
  let aRevalider: { slug: string; apporteurReseauId: string | null } | null = null;
  let zone: string[] = [];
  let ancienSlug: string | null = null;
  let dejaPublique = false;
  let photoValideeIci = false;
  let planDuSite = false;
  const transaction = prisma.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({ where: { id: memberId } });
    if (!m) return { ok: false as const, erreur: "Fiche introuvable." };
    if (m.status === "publie") return { ok: false as const, erreur: "La fiche est déjà publiée." };
    if (m.updatedAt.getTime() !== Date.parse(version)) {
      return { ok: false as const, erreur: MESSAGE_FICHE_CHANGEE };
    }
    if (m.erasureRequestedAt) {
      return {
        ok: false as const,
        erreur: "Une demande d'effacement est en cours : publication impossible.",
      };
    }
    if (!m.publicationConsentAt) {
      return {
        ok: false as const,
        erreur: "Impossible de publier sans l'accord de publication de la personne.",
      };
    }
    const refus = refusMiseEnLigne(m);
    if (refus) return { ok: false as const, erreur: refus };
    if (m.status === "retire" && m.withdrawnAt && m.publicationConsentAt <= m.withdrawnAt) {
      return {
        ok: false as const,
        erreur: "Une fiche retirée ne se republie qu'avec un NOUVEL accord de publication.",
      };
    }
    if (m.consentSource === "console" && (m.consentNote ?? "").trim().length < NOTE_PREUVE_MIN) {
      return { ok: false as const, erreur: "La note de preuve de l'accord est manquante." };
    }
    // La personne a dit ne pas vouloir de page : seul un accord postérieur à ce refus permet la mise en ligne.
    if (m.apporteurReseauId) {
      const refusDePage = await tx.teamPageRefus.findUnique({
        where: { apporteurId: m.apporteurReseauId },
        select: { refuseAt: true, annuleAt: true },
      });
      if (
        refusDePage &&
        refusDePage.annuleAt === null &&
        refusDePage.refuseAt >= m.publicationConsentAt
      ) {
        return { ok: false as const, erreur: MESSAGE_REFUS_DE_PAGE };
      }
    }
    if (photoObligatoireManque(m)) {
      return { ok: false as const, erreur: MESSAGE_PHOTO_OBLIGATOIRE };
    }
    // Lot 39 : une fiche liée à un apporteur ne se publie qu'avec une photo validée par un administrateur.
    // « Valider » vaut validation de la photo affichée (et d'elle seule), jamais d'une photo « à refaire ».
    const validerLaPhoto = photoBloquePublication(m);
    if (validerLaPhoto) {
      if (m.photoEtat === "a_refaire") {
        const erreur = acteur.photoVue
          ? MESSAGE_PHOTO_A_REFAIRE
          : MESSAGE_PHOTO_A_REFAIRE_HORS_FILE;
        return { ok: false as const, erreur };
      }
      if (!acteur.photoVue) {
        return { ok: false as const, erreur: MESSAGE_PHOTO_A_VALIDER_HORS_FILE };
      }
      if (acteur.photoVue !== m.photoUrl256) {
        return { ok: false as const, erreur: MESSAGE_PHOTO_A_VALIDER };
      }
    }
    // B1 (RGPD, décision n° 4) : la ville d'une personne qui a décoché « Afficher ma ville » ne doit jamais se
    // trouver dans l'adresse de sa page (URL, canonique, plan du site, JSON-LD, noms de fichiers). L'adresse est
    // corrigée ici. L'adresse enregistrée de la photo est un jeton, sans slug : rien à reprendre de ce côté.
    let slug = m.slug;
    if (adresseContientLaVilleNonConsentie(m)) {
      const corrige = await adresseSansVille(tx, m);
      if (!corrige) return { ok: false as const, erreur: MESSAGE_SLUG_VILLE_NON_CONSENTIE };
      slug = corrige;
      ancienSlug = m.slug;
      dejaPublique = aEteEnLigne(m);
    }
    const r = await tx.teamMember.updateMany({
      where: {
        id: m.id,
        status: m.status,
        updatedAt: m.updatedAt,
        publicationConsentAt: { not: null },
        erasureRequestedAt: null,
        ...(validerLaPhoto ? { photoKind: "reelle", photoUrl256: m.photoUrl256 } : {}),
      },
      data: {
        status: "publie",
        ...(ancienSlug !== null ? { slug } : {}),
        // Une adresse jamais publique n'est pas redirigée : elle ne doit apparaître nulle part.
        ...(ancienSlug !== null && dejaPublique ? { previousSlugs: { push: ancienSlug } } : {}),
        ...(validerLaPhoto
          ? {
              photoEtat: "validee",
              photoValideeAt: maintenant,
              photoValideeParAdminId: acteur.userId,
              photoRefusMotif: null,
            }
          : {}),
        // Bascule de la page provisoire (même adresse, même fiche) : la mise en ligne provisoire s'éteint, la page
        // définitive prend le relais ; le premier signalement aux moteurs part plus bas, à CE moment (D5).
        provisoireEnLigneAt: null,
        publishedAt: m.publishedAt ?? maintenant,
        validatedAt: maintenant,
        validatedByAdminId: acteur.userId,
        withdrawnAt: null,
        withdrawnBy: null,
        // Le point apparaît à la PREMIÈRE mise en ligne dès que le DÉPARTEMENT est connu (jamais par
        // coordonnées). Une republication ne le remet pas : le retrait par Will est respecté.
        showOnMap:
          m.apporteurReseauId !== null && m.publishedAt === null
            ? typeof m.departmentCode === "string" && m.departmentCode.trim() !== ""
            : m.showOnMap,
      },
    });
    if (r.count !== 1)
      return { ok: false as const, erreur: "La fiche a changé entre-temps, rechargez la page." };
    if (validerLaPhoto) {
      await tx.teamMemberEvent.create({
        data: { memberId: m.id, action: "photo_validee", actor: acteur.userId },
      });
    }
    if (ancienSlug !== null && dejaPublique) {
      await tx.teamMemberEvent.create({
        data: { memberId: m.id, action: "changement_adresse", actor: acteur.userId, details: {} },
      });
    }
    await tx.teamMemberEvent.create({
      data: {
        memberId: m.id,
        action: "publication",
        actor: acteur.userId,
        // Codes seulement : jamais le texte d'un conseil.
        details: {
          depuis: m.status,
          acteur: acteur.type,
          ...(etatExamen.interrupteurActif
            ? {
                avis: nombreAvisExamen,
                verdict: etatExamen.examen?.verdict ?? null,
                examen: etatExamen.examen?.id ?? null,
                conseilsIgnores,
              }
            : {}),
        },
      },
    });
    if (forceExamenId !== null && acteur.force) {
      // « Publier quand même » : la trace s'écrit DANS la transaction ; sans elle, la page ne se met pas en ligne.
      // Le motif reste dans la ligne de l'examen ; ni le journal de la fiche ni le journal d'activité ne le portent.
      await tx.teamPageExamen.update({
        where: { id: forceExamenId },
        data: {
          forceLe: maintenant,
          forcePar: acteur.userId,
          forceMotif: acteur.force.motif.trim(),
        },
      });
      await tx.teamMemberEvent.create({
        data: {
          memberId,
          action: "publication_forcee",
          actor: acteur.userId,
          details: { examenId: forceExamenId },
        },
      });
      await tx.activityLog.create({
        data: {
          adminUserId: acteur.userId,
          action: "equipe.publication.forcee",
          targetType: "team_member",
          targetId: memberId,
          changes: { examenId: forceExamenId },
        },
      });
    }
    photoValideeIci = validerLaPhoto;
    planDuSite = figureAuPlan({ ...m, slug });
    aRevalider = { slug, apporteurReseauId: m.apporteurReseauId };
    // L-REG : les pages de région et de ville de la personne se mettent à jour avec la sienne.
    zone = cheminsZoneCollaborateur(m);
    return { ok: true as const, slug, apporteurReseauId: m.apporteurReseauId };
  });
  const res = await transaction.catch((e: unknown) => {
    // Adresse prise entre la recherche et l'écriture : rien n'est écrit, l'administrateur recommence.
    if ((e as { code?: unknown } | null)?.code !== "P2002") throw e;
    return { ok: false as const, erreur: "La fiche a changé entre-temps, rechargez la page." };
  });
  if (!res.ok || !aRevalider) return res.ok ? { ok: false, erreur: "Fiche introuvable." } : res;

  // Dans cet ordre, avec `await` : le cache d'abord, les moteurs ensuite (ils viendront lire la page à jour).
  // La page est déjà en ligne : un cache en échec ne se présente jamais comme une mise en ligne ratée.
  let urlsPurgees = 0;
  let edge = false;
  try {
    const inv = await revaliderFicheEquipe(res.slug, zone);
    urlsPurgees = inv.urlsPurgees.length;
    edge = inv.edgeConfigure;
    if (ancienSlug !== null) await revaliderFicheEquipe(ancienSlug, zone);
  } catch (e) {
    console.error(
      "[equipe] revalidation après mise en ligne en échec",
      e instanceof Error ? e.name : "erreur",
    );
    avis.push(AVIS_CACHE_NON_RAFRAICHI);
  }
  // L'ancienne adresse n'est signalée (pour sa redirection) que si elle a été publique.
  const extras = ancienSlug !== null && dejaPublique ? [...zone, `/fr/equipe/${ancienSlug}`] : zone;
  // La page est déjà en ligne : une annonce en échec ne doit jamais le masquer.
  const { prevenus: moteurs, statut: statutMoteurs } = await signalerFicheAvecStatut(
    res.slug,
    extras,
  ).catch(() => ({
    prevenus: true,
    statut: { indexnow: "inconnu", bing: "inconnu" } as StatutMoteurs,
  }));
  // V5-1 : contrôle de la page ~60 s après la mise en ligne, indépendant du signalement aux moteurs.
  await planifierControlePublication([
    { url: `${SITE_URL}/fr/equipe/${res.slug}`, type: "equipe", origine: "equipe" },
  ]);
  await prisma.teamMemberEvent
    .create({
      data: {
        memberId,
        action: "mise_en_ligne_signalee",
        actor: acteur.userId,
        details: {
          urlsPurgees,
          edge,
          moteurs,
          indexnow: statutMoteurs.indexnow,
          bing: statutMoteurs.bing,
        },
      },
    })
    .catch(() => undefined);
  return {
    ok: true,
    memberId,
    slug: res.slug,
    apporteurReseauId: res.apporteurReseauId,
    validatedAt: maintenant,
    urlsPurgees,
    moteursPrevenus: moteurs,
    moteurs: statutMoteurs,
    annonceEteinte: !moteurs,
    // Une photo validée par ce clic ne se signale plus comme « à valider ».
    avis: photoValideeIci ? avis.filter((a) => a !== phraseDeRaison("photo_a_valider")) : avis,
    adresseCorrigee: ancienSlug !== null,
    planDuSite,
  };
}

/** Même filtre que le plan du site ; au moindre doute, on ne l'affirme pas. */
function figureAuPlan(m: unknown): boolean {
  try {
    return membresIndexablesEquipe([m as MembrePublic]).length === 1;
  } catch {
    return false;
  }
}

/** Adresse sans la ville, libre et vérifiée ; `null` : aucune. */
async function adresseSansVille(
  tx: Parameters<typeof premierSlugLibre>[0],
  m: Parameters<typeof adresseContientLaVilleNonConsentie>[0],
): Promise<string | null> {
  const base = racineSlugPage(m.firstName, {
    ville: null,
    codeDepartement: m.departmentCode,
    afficherVille: false,
  });
  if (!base) return null;
  try {
    const slug = await premierSlugLibre(tx, base);
    return adresseContientLaVilleNonConsentie({ ...m, slug }) ? null : slug;
  } catch (e) {
    if (e instanceof Abandon) return null;
    throw e;
  }
}

export type StatutMoteur = "accepte" | "refuse" | "non_tente" | "inconnu";
export type StatutMoteurs = { indexnow: StatutMoteur; bing: StatutMoteur };

function urlsSignalees(slug: string, extras: ReadonlyArray<string>): string[] {
  return [
    `${SITE_URL}/fr/equipe/${slug}`,
    `${SITE_URL}/fr/equipe`,
    // Plan des images des collaborateurs : les photos publiées y figurent.
    `${SITE_URL}/sitemaps/images-equipe.xml`,
    ...extras.map((c) => `${SITE_URL}${c}`),
  ];
}

/** Attente maximale du résultat du signalement : la mise en ligne n'attend pas davantage. */
const ATTENTE_STATUT_MS = 8_000;

/**
 * Comme `signalerFicheAuxMoteurs`, mais attend (au plus 8 s) le résultat pour le recopier dans
 * l'événement `mise_en_ligne_signalee`. Hors délai ou erreur : statut « inconnu », jamais d'échec.
 */
export async function signalerFicheAvecStatut(
  slug: string,
  extras: ReadonlyArray<string> = [],
): Promise<{ prevenus: boolean; statut: StatutMoteurs }> {
  const inconnu = { indexnow: "inconnu", bing: "inconnu" } as const;
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.signalementMoteurs))) {
    return { prevenus: false, statut: { indexnow: "non_tente", bing: "non_tente" } };
  }
  const host = SITE_URL.replace(/^https?:\/\//, "");
  const key = process.env["INDEXNOW_KEY"];
  try {
    const rapport = await Promise.race([
      signalerAuxMoteurs(host, key, urlsSignalees(slug, extras), "equipe"),
      new Promise<null>((r) => setTimeout(() => r(null), ATTENTE_STATUT_MS)),
    ]);
    if (!rapport) return { prevenus: true, statut: inconnu };
    const { indexnow, bing } = rapport;
    return {
      prevenus: true,
      statut: {
        indexnow: indexnow ? (indexnow.accepted ? "accepte" : "refuse") : "non_tente",
        bing:
          bing && bing.configured
            ? bing.failed === 0 && bing.submitted > 0
              ? "accepte"
              : "refuse"
            : "non_tente",
      },
    };
  } catch {
    return { prevenus: true, statut: inconnu };
  }
}

/**
 * Prévient IndexNow et Bing de la fiche et de la liste (plus les chemins en plus : région, ville, ancienne adresse).
 * « Prévenus » = l'interrupteur est allumé et le signalement est lancé, pas « Bing a répondu ».
 */
export async function signalerFicheAuxMoteurs(
  slug: string,
  extras: ReadonlyArray<string> = [],
): Promise<boolean> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.signalementMoteurs))) return false;
  pingIndexNow(urlsSignalees(slug, extras), "equipe");
  return true;
}
