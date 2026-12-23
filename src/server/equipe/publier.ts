import "server-only";

/**
 * Mise en ligne d'une fiche de l'équipe (PUB-1a) : l'UNIQUE endroit où une fiche passe à « publie ».
 *
 * Will clique « Valider et mettre en ligne » : la transaction écrit, puis (dans cet ordre, avec `await`) le cache
 * est invalidé (fiche, liste, plan du site) et les moteurs sont prévenus si `equipe.signalement_moteurs` est
 * allumé. Aucune donnée personnelle dans les événements du journal.
 */
import {
  photoBloquePublication,
  MESSAGE_PHOTO_A_VALIDER,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { NOTE_PREUVE_MIN } from "@/lib/equipe/console/schemas";
import { racineSlugPage } from "@/lib/equipe/regles";
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { pingIndexNow, signalerAuxMoteurs } from "@/lib/indexnow";
import { planifierControlePublication } from "@/server/seo-pilotage/controle-publication/planifier";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireEtatExamen, refusExamen, verifierForcage } from "@/server/equipe/examen/refus";

/** Aucun autre acteur en V1a : pas de publication automatique. */
export type ActeurPublication = {
  readonly type: "admin";
  readonly userId: string;
  /** « Publier quand même » (RED-4i) : revérifié ici, jamais cru sur parole. */
  readonly force?: { readonly examenId: string; readonly motif: string } | undefined;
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
    }
  | { ok: false; erreur: string };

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
  // Examen avant mise en ligne (RED-4i) : éteint ⇒ aucun effet. Allumé ⇒ « prête » et fraîche, ou forçage vérifié.
  let forceExamenId: string | null = null;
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
      const refusDeLExamen = refusExamen(etatExamen);
      if (refusDeLExamen) return { ok: false, erreur: refusDeLExamen };
    }
  }
  let aRevalider: { slug: string; apporteurReseauId: string | null } | null = null;
  let zone: string[] = [];
  const res = await prisma.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({ where: { id: memberId } });
    if (!m) return { ok: false as const, erreur: "Fiche introuvable." };
    if (m.status === "publie") return { ok: false as const, erreur: "La fiche est déjà publiée." };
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
    // B1 (RGPD, décision n° 4) : la ville d'une personne qui a décoché « Afficher ma ville » ne doit jamais se
    // trouver dans l'adresse de sa page (URL, canonique, plan du site, JSON-LD, noms de fichiers).
    if (adresseContientLaVilleNonConsentie(m)) {
      return { ok: false as const, erreur: MESSAGE_SLUG_VILLE_NON_CONSENTIE };
    }
    if (photoObligatoireManque(m)) {
      return { ok: false as const, erreur: MESSAGE_PHOTO_OBLIGATOIRE };
    }
    // Lot 39 : une fiche liée à un apporteur ne se publie qu'avec une photo validée par un administrateur.
    if (photoBloquePublication(m)) {
      return { ok: false as const, erreur: MESSAGE_PHOTO_A_VALIDER };
    }
    const r = await tx.teamMember.updateMany({
      where: {
        id: m.id,
        status: m.status,
        updatedAt: m.updatedAt,
        publicationConsentAt: { not: null },
        erasureRequestedAt: null,
      },
      data: {
        status: "publie",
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
    await tx.teamMemberEvent.create({
      data: {
        memberId: m.id,
        action: "publication",
        actor: acteur.userId,
        details: { depuis: m.status, acteur: acteur.type },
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
    aRevalider = { slug: m.slug, apporteurReseauId: m.apporteurReseauId };
    // L-REG : les pages de région et de ville de la personne se mettent à jour avec la sienne.
    zone = cheminsZoneCollaborateur(m);
    return { ok: true as const, slug: m.slug, apporteurReseauId: m.apporteurReseauId };
  });
  if (!res.ok || !aRevalider) return res.ok ? { ok: false, erreur: "Fiche introuvable." } : res;

  // Dans cet ordre, avec `await` : le cache d'abord, les moteurs ensuite (ils viendront lire la page à jour).
  const inv = await revaliderFicheEquipe(res.slug, zone);
  const { prevenus: moteurs, statut: statutMoteurs } = await signalerFicheAvecStatut(
    res.slug,
    zone,
  );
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
          urlsPurgees: inv.urlsPurgees.length,
          edge: inv.edgeConfigure,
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
    urlsPurgees: inv.urlsPurgees.length,
    moteursPrevenus: moteurs,
  };
}

export type StatutMoteur = "accepte" | "refuse" | "non_tente" | "inconnu";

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
): Promise<{ prevenus: boolean; statut: { indexnow: StatutMoteur; bing: StatutMoteur } }> {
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
