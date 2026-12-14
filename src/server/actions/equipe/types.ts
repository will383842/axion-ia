"use server";

/**
 * F2 (lot L4) : console « Types de collaborateur ». Créer un type, modifier ses textes (libellé public,
 * titre et phrase du hub, Q/R), sa couleur, son ordre, le désactiver. Son hub `/fr/equipe/<hub_slug>`
 * existe alors SANS travail à la main, dès 2 fiches indexables (interrupteur `equipe.hubs_par_type`).
 *
 * Règles :
 *  - super administrateur seulement, revérifié dans CHAQUE action ;
 *  - Zod + garde lexicale des textes publics (`types-schemas.ts`) ;
 *  - adresse du hub refusée si elle est celle d'une fiche, d'un auteur, d'une page retirée, d'une page
 *    technique ou d'un autre type (`motifAdresseHubPrise`) ;
 *  - adresse FIGÉE dès que le type a une fiche publiée (son hub est alors servi) : la changer exige la case
 *    « forcer », et l'ancienne adresse répond 301 vers la nouvelle (`SiteSetting`, sans migration) ;
 *  - journal d'audit (`ActivityLog`, jamais de contenu personnel) ; revalidation + purge du hub.
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import {
  creationTypeSchema,
  champsTypeSchema,
  typeDepuisFormData,
} from "@/lib/equipe/console/types-schemas";
import { SLUG_CATEGORIE } from "@/lib/equipe/console/schemas";
import { viderCacheTypesCollaborateur } from "@/lib/equipe/types-collaborateur";
import {
  CLE_ANCIENNES_ADRESSES_HUB,
  anciennesAdressesDepuisValeur,
} from "@/lib/equipe/hubs-type-lecture";
import { cheminsFichesDeCategorie } from "@/lib/equipe/hubs-type-lecture";
import { revaliderFichesEquipe } from "@/lib/equipe/revalider";
import { motifAdresseHubPrise } from "@/server/equipe/types/slugs-hubs";

/** Chemin de la console des types (le préfixe d'administration vient du formulaire, vérifié). */
function retour(fd: FormData, suite: string): string {
  const base = fd.get("retour");
  const b =
    typeof base === "string" && /^\/(fr|en)\/[a-z0-9-]+\/collaborateurs\/types$/.test(base)
      ? base
      : null;
  if (!b) return "/";
  return `${b}${suite}`;
}

async function superAdmin(): Promise<string | null> {
  try {
    const session = await auth();
    const role = (session?.user as { role?: string } | undefined)?.role;
    return session?.user?.id && role === "super_admin" ? session.user.id : null;
  } catch {
    return null;
  }
}

function premiereErreur(e: import("zod").ZodError): string {
  const i = e.issues[0];
  return i ? `${String(i.path.join(".") || "formulaire")} : ${i.message}` : "Formulaire invalide.";
}

async function journal(adminId: string, action: string, changes: Record<string, string | boolean>) {
  try {
    await prisma.activityLog.create({
      data: { adminUserId: adminId, action, targetType: "team_member_type", changes },
    });
  } catch {
    // Journal en échec : ignoré, l'écriture est faite.
  }
}

/** Revalide et purge le hub (adresses données), la liste et les plans. Jamais d'exception. */
async function purgerHubs(adresses: ReadonlyArray<string>): Promise<void> {
  try {
    await revalidateAndPurge(
      [
        ...adresses.map((a) => `/fr/equipe/${a}`),
        "/fr/equipe",
        "/sitemap/pages.xml",
        "/llms.txt",
        "/llms-full.txt",
      ],
      revalidatePath,
      "equipe",
    );
  } catch {
    // La revalidation ISR (24 h au plus) reprend la main.
  }
}

/** Le type a-t-il une fiche publiée ? Son hub est alors servi (au moins en aperçu) : adresse figée. */
async function hubDejaPublie(typeSlug: string): Promise<boolean> {
  const n = await prisma.teamMember.count({
    where: { category: typeSlug, status: "publie", erasureRequestedAt: null },
  });
  return n > 0;
}

const msg = (m: string) => `?erreur=${encodeURIComponent(m)}`;

export async function creerTypeAction(fd: FormData): Promise<void> {
  const adminId = await superAdmin();
  if (!adminId) redirect(retour(fd, msg("Réservé au super administrateur.")));
  const p = creationTypeSchema.safeParse(typeDepuisFormData(fd));
  if (!p.success) redirect(retour(fd, msg(premiereErreur(p.error))));
  const v = p.data;

  const existe = await prisma.teamMemberType.findUnique({
    where: { slug: v.slug },
    select: { slug: true },
  });
  if (existe) redirect(retour(fd, msg("Ce type existe déjà.")));
  const motif = await motifAdresseHubPrise(prisma, v.hubSlug, v.slug);
  if (motif) redirect(retour(fd, msg(motif)));

  try {
    await prisma.teamMemberType.create({
      data: {
        slug: v.slug,
        hubSlug: v.hubSlug,
        libelleInterne: v.libelleInterne,
        libellePublic: v.libellePublic,
        titreHub: v.titreHub,
        phraseHub: v.phraseHub,
        faq: v.faq,
        jetonCouleur: v.jetonCouleur,
        forme: v.forme,
        ordre: v.ordre,
        actif: v.actif,
        updatedByAdminId: adminId,
      },
    });
  } catch (e) {
    const conflit = (e as { code?: string }).code === "P2002";
    redirect(
      retour(fd, msg(conflit ? "Adresse ou type déjà pris." : "Enregistrement impossible.")),
    );
  }
  viderCacheTypesCollaborateur();
  await journal(adminId, "equipe.type.cree", { type: v.slug, hub: v.hubSlug });
  await purgerHubs([v.hubSlug]);
  // Un type créé peut recevoir des fiches existantes : leur niveau 3 du fil change (ISR 24 h sinon).
  // Appel SÉPARÉ de la purge des hubs, par lots, jamais bloquant.
  try {
    await revaliderFichesEquipe(await cheminsFichesDeCategorie(v.slug), "equipe-fiches-du-type");
  } catch {
    // L'ISR (24 h au plus) reprend la main.
  }
  redirect(retour(fd, `?ok=${encodeURIComponent(v.slug)}`));
}

export async function modifierTypeAction(fd: FormData): Promise<void> {
  const adminId = await superAdmin();
  if (!adminId) redirect(retour(fd, msg("Réservé au super administrateur.")));
  const brutSlug = fd.get("typeSlug");
  const typeSlug = typeof brutSlug === "string" ? brutSlug : "";
  if (!SLUG_CATEGORIE.test(typeSlug)) redirect(retour(fd, msg("Type introuvable.")));
  const p = champsTypeSchema.safeParse(typeDepuisFormData(fd));
  if (!p.success) {
    redirect(retour(fd, `/${typeSlug}${msg(premiereErreur(p.error))}`));
  }
  const v = p.data;

  const actuel = await prisma.teamMemberType.findUnique({ where: { slug: typeSlug } });
  if (!actuel) redirect(retour(fd, msg("Type introuvable.")));

  const changeAdresse = v.hubSlug !== actuel.hubSlug;
  if (changeAdresse) {
    if ((await hubDejaPublie(typeSlug)) && fd.get("forcer") !== "on") {
      redirect(
        retour(
          fd,
          `/${typeSlug}${msg("Adresse figée : ce hub est déjà en ligne. Cochez « forcer » pour la changer (l'ancienne adresse sera redirigée).")}`,
        ),
      );
    }
    const motif = await motifAdresseHubPrise(prisma, v.hubSlug, typeSlug);
    if (motif) redirect(retour(fd, `/${typeSlug}${msg(motif)}`));
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.teamMemberType.update({
        where: { slug: typeSlug },
        data: {
          hubSlug: v.hubSlug,
          libelleInterne: v.libelleInterne,
          libellePublic: v.libellePublic,
          titreHub: v.titreHub,
          phraseHub: v.phraseHub,
          faq: v.faq,
          jetonCouleur: v.jetonCouleur,
          forme: v.forme,
          ordre: v.ordre,
          actif: v.actif,
          updatedByAdminId: adminId,
        },
      });
      if (changeAdresse) {
        // L'ancienne adresse redirige vers ce type ; la nouvelle n'est plus une « ancienne ».
        const l = await tx.siteSetting.findUnique({
          where: { key: CLE_ANCIENNES_ADRESSES_HUB },
          select: { value: true },
        });
        const adresses = anciennesAdressesDepuisValeur(l?.value);
        adresses[actuel.hubSlug] = typeSlug;
        delete adresses[v.hubSlug];
        const commun = {
          category: "general" as const,
          description: "Chantier pages des collaborateurs — anciennes adresses des hubs par type",
          updatedByAdminId: adminId,
        };
        await tx.siteSetting.upsert({
          where: { key: CLE_ANCIENNES_ADRESSES_HUB },
          create: { key: CLE_ANCIENNES_ADRESSES_HUB, value: { adresses }, ...commun },
          update: { value: { adresses }, ...commun },
        });
      }
    });
  } catch (e) {
    const conflit = (e as { code?: string }).code === "P2002";
    redirect(
      retour(
        fd,
        `/${typeSlug}${msg(conflit ? "Adresse déjà prise." : "Enregistrement impossible.")}`,
      ),
    );
  }
  viderCacheTypesCollaborateur();
  await journal(adminId, "equipe.type.modifie", {
    type: typeSlug,
    ...(changeAdresse ? { hubAvant: actuel.hubSlug, hubApres: v.hubSlug } : {}),
    ...(actuel.actif !== v.actif ? { actif: v.actif } : {}),
  });
  await purgerHubs(changeAdresse ? [v.hubSlug, actuel.hubSlug] : [v.hubSlug]);
  // Les fiches du type (ISR 24 h) gardent sinon un niveau 3 vers un hub 404, 301 ou à l'ancien libellé.
  // Appel SÉPARÉ de la purge des hubs, par lots, jamais bloquant.
  if (changeAdresse || actuel.actif !== v.actif || actuel.libellePublic !== v.libellePublic) {
    try {
      await revaliderFichesEquipe(
        await cheminsFichesDeCategorie(typeSlug),
        "equipe-fiches-du-type",
      );
    } catch {
      // L'ISR (24 h au plus) reprend la main.
    }
  }
  redirect(retour(fd, `?ok=${encodeURIComponent(typeSlug)}`));
}
