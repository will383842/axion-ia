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
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { pingIndexNow } from "@/lib/indexnow";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/** Aucun autre acteur en V1a : pas de publication automatique. */
export type ActeurPublication = { readonly type: "admin"; readonly userId: string };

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
const MESSAGE_APERCU = "Mise en ligne impossible : la personne relit encore l'aperçu de sa page.";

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
  return null;
}

export async function publierFicheEquipe(
  memberId: string,
  acteur: ActeurPublication,
  maintenant: Date = new Date(),
): Promise<ResultatPublication> {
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
    aRevalider = { slug: m.slug, apporteurReseauId: m.apporteurReseauId };
    // L-REG : les pages de région et de ville de la personne se mettent à jour avec la sienne.
    zone = cheminsZoneCollaborateur(m);
    return { ok: true as const, slug: m.slug, apporteurReseauId: m.apporteurReseauId };
  });
  if (!res.ok || !aRevalider) return res.ok ? { ok: false, erreur: "Fiche introuvable." } : res;

  // Dans cet ordre, avec `await` : le cache d'abord, les moteurs ensuite (ils viendront lire la page à jour).
  const inv = await revaliderFicheEquipe(res.slug, zone);
  const moteurs = await signalerFicheAuxMoteurs(res.slug, zone);
  await prisma.teamMemberEvent
    .create({
      data: {
        memberId,
        action: "mise_en_ligne_signalee",
        actor: acteur.userId,
        details: { urlsPurgees: inv.urlsPurgees.length, edge: inv.edgeConfigure, moteurs },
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

/**
 * Prévient IndexNow et Bing de la fiche et de la liste (plus les chemins en plus : région, ville, ancienne adresse).
 * « Prévenus » = l'interrupteur est allumé et le signalement est lancé, pas « Bing a répondu ».
 */
export async function signalerFicheAuxMoteurs(
  slug: string,
  extras: ReadonlyArray<string> = [],
): Promise<boolean> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.signalementMoteurs))) return false;
  pingIndexNow(
    [
      `${SITE_URL}/fr/equipe/${slug}`,
      `${SITE_URL}/fr/equipe`,
      ...extras.map((c) => `${SITE_URL}${c}`),
    ],
    "equipe",
  );
  return true;
}
