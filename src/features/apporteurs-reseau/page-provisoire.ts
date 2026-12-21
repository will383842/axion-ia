/**
 * Création de la page provisoire à la contresignature (conception « page provisoire », PR 4).
 *
 * Appelée par `verification.ts` (étape non bloquante, son propre `try/catch`) et par le filet quotidien
 * (`rattraperPagesProvisoires`). Elle ne fait RIEN sans :
 *   · l'interrupteur `equipe.page_provisoire` (éteint par défaut) ;
 *   · le contrat contresigné (`statut = signe`), sans préavis, retrait ni refus ;
 *   · l'accord FACULTATIF donné à la signature (`apporteur_page_provisoire_accords`, non retiré) : D19, une personne
 *     sans case acceptée n'a jamais de page ;
 *   · aucune fiche équipe déjà liée à ce dossier.
 *
 * La fiche créée porte `status = "provisoire"`, un avatar (jamais de photo), le lieu choisi à la signature
 * (département par défaut, ville seulement si choisie) et `provisoireEnLigneAt`. Elle n'a PAS
 * `publicationConsentAt` : la publication définitive reste réservée à `publierFicheEquipe` et à son accord v2.
 * Le slug est figé dès cette création (D4) : « Ma page » ne le recalcule plus.
 *
 * Ce module n'envoie aucun e-mail, ne prévient aucun moteur de recherche (D5) et n'écrit aucune donnée du registre.
 */
// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only`, aucun `next/cache` importé ici.
// La revalidation est INJECTÉE : l'application passe `revaliderFicheEquipe`, le worker `revaliderFicheDepuisLeWorker`.
import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { coordonneesDe } from "@/lib/equipe/geo";
import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { racineSlugPage } from "@/lib/equipe/regles";
import { candidatsSlug, slugSchema } from "@/lib/equipe/console/schemas";
import { estSlugRedirige } from "@/lib/equipe/redirections";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { slugEstUnHub } from "@/server/equipe/types/slugs-hubs";

import { exclusionsCommunesPage } from "./page-equipe-eligibilite";
import { prenomPourLaPage } from "./page-equipe-regles";
import {
  GABARIT_PROVISOIRE,
  STATUT_PROVISOIRE,
  STATUTS_PARCOURS_PROVISOIRE,
  demissionNotifiee,
  etatPublic,
  peutCreerProvisoire,
  type MotifNonCreation,
} from "./page-provisoire-regles";
import { signalerErreurReseau } from "./signaler";

export type ResultatCreationProvisoire =
  | { cree: true; slug: string; memberId: string }
  | {
      cree: false;
      motif: MotifNonCreation | "prenom_refuse" | "exclu" | "dossier_introuvable" | "conflit";
    };

/** Revalidation du cache public d'une fiche : `(slug, chemins de zone)`. Jamais bloquante pour l'appelant. */
export type Revalidateur = (slug: string, extras: ReadonlyArray<string>) => Promise<unknown>;

/** Application : `revaliderFicheEquipe` (import paresseux : `next/cache` n'est jamais chargé par le worker). */
export const revalidateurApplication: Revalidateur = async (slug, extras) => {
  const { revaliderFicheEquipe } = await import("@/lib/equipe/revalider");
  return revaliderFicheEquipe(slug, extras);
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

const arrondi2 = (n: number) => Math.round(n * 100) / 100;

/** Jeu d'avatar : stable, jamais dérivé d'une donnée du dossier (le slug est public, l'identifiant ne l'est pas). */
function graineAvatar(slug: string): string {
  return createHash("sha256").update(`avatar:${slug}`).digest("hex").slice(0, 16);
}

/**
 * Crée la fiche provisoire d'un dossier contresigné. Idempotente : une fiche déjà liée au dossier n'est jamais
 * recréée ni modifiée (`fiche_existante`). Ne lève jamais pour un refus de règle ; une panne de base remonte à
 * l'appelant, qui l'attrape.
 */
export async function creerPageProvisoire(
  apporteurId: string,
  maintenant: Date = new Date(),
  revalider: Revalidateur = revalidateurApplication,
): Promise<ResultatCreationProvisoire> {
  const interrupteurAllume = await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire);
  if (!interrupteurAllume) return { cree: false, motif: "interrupteur_eteint" };

  const dossier = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, statut: true, prenom: true, nom: true, email: true, resilieAt: true },
  });
  if (!dossier) return { cree: false, motif: "dossier_introuvable" };

  const [accord, fiche, exclusion] = await Promise.all([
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
      select: { id: true },
    }),
    exclusionsCommunesPage(apporteurId),
  ]);

  const verdict = peutCreerProvisoire({
    statut: dossier.statut,
    preavisOuvert: exclusion === "preavis" || dossier.resilieAt !== null,
    ficheExistante: fiche !== null,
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
  if (!accord) return { cree: false, motif: "sans_accord" };

  // Prénom et nom sont chiffrés au repos (`enc:v…`) : sans déchiffrement, le chiffré échoue toujours à la règle
  // « lettres seulement » et aucune page n'est jamais créée (recette 3823, D1).
  const prenomClair = decryptPii(dossier.prenom) ?? "";
  const nomClair = decryptPii(dossier.nom) ?? "";
  const prenom = prenomPourLaPage(prenomClair, `${prenomClair} ${nomClair}`);
  if (!prenom.ok) return { cree: false, motif: "prenom_refuse" };

  // Lieu : la commune seulement si choisie ET retrouvée par son code INSEE ; sinon le département.
  let commune: { nom: string; latitude: number; longitude: number } | null = null;
  if (accord.afficherVille && accord.communeInsee) {
    commune = await prisma.communeGeo.findUnique({
      where: { codeInsee: accord.communeInsee },
      select: { nom: true, latitude: true, longitude: true },
    });
  }
  const afficherVille = commune !== null;
  const dep = accord.departementCode;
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

  try {
    const resultat = await prisma.$transaction(async (tx) => {
      const t = tx as unknown as ClientSlug & Pick<typeof prisma, "teamMemberEvent">;
      // Une seule fiche par dossier : relu dans la transaction (course avec « Ma page »).
      const deja = await t.teamMember.findUnique({
        where: { apporteurReseauId: apporteurId },
        select: { id: true },
      });
      if (deja) return null;
      const racine =
        racineSlugPage(prenom.prenom, {
          ville: commune?.nom ?? null,
          codeDepartement: dep,
          afficherVille,
        }) ?? "collaborateur";
      const slug = await premiereAdresseLibre(t, racine);
      if (slug === null) return "adresse";
      const cree = await t.teamMember.create({
        data: {
          slug,
          category: "apporteur",
          status: STATUT_PROVISOIRE,
          firstName: prenom.prenom,
          // Champ obligatoire, jamais affiché par le gabarit de la page provisoire.
          jobTitle: "Collaborateur Axion-IA.com",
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
          consentSource: "provisoire_signature",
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
          details: { gabarit: GABARIT_PROVISOIRE },
        },
      });
      return cree;
    });
    if (resultat === null) return { cree: false, motif: "fiche_existante" };
    if (resultat === "adresse") return { cree: false, motif: "conflit" };
    // Cache : la carte et la fiche se mettent à jour d'un coup. Jamais bloquant, jamais d'IndexNow (D5).
    try {
      await revalider(
        resultat.slug,
        cheminsZoneCollaborateur({
          departmentCode: dep,
          citySlug: ville?.slug ?? null,
          afficherVille,
        }),
      );
    } catch (err) {
      signalerErreurReseau("page provisoire : cache non revalidé", err);
    }
    return { cree: true, slug: resultat.slug, memberId: resultat.id };
  } catch (err) {
    // Course sur l'adresse ou sur la fiche liée (contrainte unique) : le filet quotidien reprend.
    if ((err as { code?: unknown } | null)?.code === "P2002")
      return { cree: false, motif: "conflit" };
    throw err;
  }
}

/**
 * Filet quotidien : crée les pages provisoires manquées (la contresignature a réussi, la création a échoué).
 * Borné : 50 dossiers par passage ; chaque dossier dans son `try/catch`. Éteint = aucun appel à la base.
 */
export async function rattraperPagesProvisoires(
  maintenant: Date = new Date(),
  revalider: Revalidateur = revalidateurApplication,
): Promise<{ examines: number; crees: number }> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire)))
    return { examines: 0, crees: 0 };
  const accords = await prisma.apporteurPageProvisoireAccord.findMany({
    where: { retireAt: null },
    select: { apporteurId: true },
    orderBy: { accordAt: "asc" },
    take: 500,
  });
  if (accords.length === 0) return { examines: 0, crees: 0 };
  const ids = accords.map((a) => a.apporteurId);
  const liees = await prisma.teamMember.findMany({
    where: { apporteurReseauId: { in: ids } },
    select: { apporteurReseauId: true },
  });
  const dejaFaits = new Set(liees.map((l) => l.apporteurReseauId));
  const signes = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids.filter((i) => !dejaFaits.has(i)) }, statut: "signe" },
    select: { id: true },
    take: 50,
  });
  let crees = 0;
  for (const s of signes) {
    try {
      const r = await creerPageProvisoire(s.id, maintenant, revalider);
      if (r.cree) crees += 1;
    } catch (err) {
      signalerErreurReseau("page provisoire : filet quotidien", err);
    }
  }
  return { examines: signes.length, crees };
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

/**
 * Pages provisoires MASQUÉES par `etatPublic` (90 jours écoulés, préavis ouvert, accord retiré, dossier plus signé) :
 * le point de carte est retiré (`showOnMap = false`) et le cache de la carte (`carte-collaborateurs`) est expiré par
 * la revalidation injectée. La fiche et l'accord restent (rien n'est effacé). Idempotent : seules les fiches encore
 * placées sur la carte sont reprises. Sans effet si aucune page provisoire n'est en ligne.
 */
export async function masquerPagesProvisoiresInvisibles(
  maintenant: Date = new Date(),
  revalider: Revalidateur = revalidateurApplication,
): Promise<{ examines: number; masquees: number }> {
  const l = await prisma.teamMember.findMany({
    where: {
      category: "apporteur",
      showOnMap: true,
      provisoireEnLigneAt: { not: null },
      status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
      apporteurReseauId: { not: null },
    },
    select: {
      id: true,
      slug: true,
      status: true,
      provisoireEnLigneAt: true,
      erasureRequestedAt: true,
      apporteurReseauId: true,
      departmentCode: true,
      citySlug: true,
      afficherVille: true,
    },
    take: 200,
  });
  if (l.length === 0) return { examines: 0, masquees: 0 };
  const ids = l.map((m) => m.apporteurReseauId!);
  const dossiers = new Map(
    (
      await prisma.apporteurReseau.findMany({
        where: { id: { in: ids } },
        select: { id: true, statut: true, resilieAt: true, effaceLe: true },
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
  let masquees = 0;
  for (const m of l) {
    const d = dossiers.get(m.apporteurReseauId!);
    const etat = etatPublic(
      {
        status: m.status,
        provisoireEnLigneAt: m.provisoireEnLigneAt,
        erasureRequestedAt: m.erasureRequestedAt,
      },
      {
        dossierSigne: d?.statut === "signe" && !d.effaceLe,
        maintenant,
        accordRetireAt: accords.has(m.apporteurReseauId!)
          ? accords.get(m.apporteurReseauId!)!
          : maintenant,
        preavisOuvert: (d?.resilieAt ?? null) !== null || demissions.has(m.apporteurReseauId!),
      },
    );
    if (etat !== "invisible") continue;
    try {
      await prisma.teamMember.update({ where: { id: m.id }, data: { showOnMap: false } });
      masquees += 1;
      await revalider(
        m.slug,
        cheminsZoneCollaborateur({
          departmentCode: m.departmentCode,
          citySlug: m.citySlug,
          afficherVille: m.afficherVille,
        }),
      );
    } catch (err) {
      signalerErreurReseau("page provisoire : point de carte non retiré", err);
    }
  }
  return { examines: l.length, masquees };
}
