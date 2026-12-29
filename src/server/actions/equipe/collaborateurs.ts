"use server";

/**
 * Actions de la console « Collaborateurs » (fiches publiques de l'équipe).
 *
 * Règles communes :
 *  - rôle administrateur revérifié dans CHAQUE action (`exigerAdministrateur`), avant tout accès base ;
 *  - entrées validées par Zod ; identifiants au format UUID ; lieu recalculé côté serveur ;
 *  - chaque changement = une ligne de `TeamMemberEvent` (champs touchés, jamais de contenu personnel) ;
 *  - tout ce qui change ce que voit le public appelle `revalidatePath` (fiche et hub).
 */
import { redirect } from "next/navigation";
import { z } from "zod";
import { revaliderFicheEquipe, revaliderFichesEquipe } from "@/lib/equipe/revalider";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { cheminsMediasFiche } from "@/lib/equipe/chemins-publics";
import { accordPourPhoto } from "@/lib/equipe/photo-adresse";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

import type { Prisma } from "../../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";
import { alerteInterne } from "@/features/apporteurs-reseau/alerte-interne";
import { TEAM_CONSENT_VERSION_COURANTE } from "@/lib/equipe/donnees";
import { racineSlugPage } from "@/lib/equipe/regles";
import { aEteEnLigne, estSlugRedirige, noterRedirection } from "@/lib/equipe/redirections";
import { slugEstUnHub } from "@/server/equipe/types/slugs-hubs";
import { categorieEquipeValide } from "@/server/equipe/types/categories-ouvertes";
import {
  NOTE_PREUVE_MIN,
  candidatsSlug,
  champsFicheSchema,
  identiteFicheSchema,
  idSchema,
  slugSchema,
} from "@/lib/equipe/console/schemas";
import { cheminsFichesDeCategorie, cheminsHubDeCategorie } from "@/lib/equipe/hubs-type-lecture";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import {
  publierFicheEquipe,
  signalerFicheAuxMoteurs,
  type StatutMoteurs,
} from "@/server/equipe/publier";
import { signalerRetraitAuxMoteurs } from "@/lib/equipe/signaler-retrait";
import { pageModifieeSurLeFond } from "@/server/equipe/textes-page";
import { preparerRefusNouveau } from "@/server/equipe/examen/refus";
import { decryptPii } from "@/lib/pii-crypto";
import { lirePii } from "@/lib/pii-lisible";
import { envoyerPageEnLigne } from "@/features/apporteurs-reseau/envois";
import { informationDemandesDe } from "@/features/apporteurs-reseau/avenant-page/information";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import {
  effacerDefinitivement,
  remettreLienRetrait,
  retirerUnConsentement,
} from "@/server/equipe/retrait/retrait";

export type ResultatAction<T extends object = object> =
  ({ ok: true } & T) | { ok: false; erreur: string; champs?: Record<string, string> };

const ERREUR_ACCES = "Accès réservé aux administrateurs.";

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

function arrondi2(n: number): number {
  return Math.round(n * 100) / 100;
}

const revalider = revaliderFicheEquipe;

type Tx = Pick<
  typeof prisma,
  "teamMember" | "teamMemberEvent" | "city" | "authorProfile" | "teamMemberRedirection"
>;

interface Lieu {
  citySlug: string | null;
  departmentCode: string | null;
  locationLabel: string | null;
  latitude: number | null;
  longitude: number | null;
}

const SANS_LIEU: Lieu = {
  citySlug: null,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
};

/** Centre d'un département : moyenne de ses villes, arrondie à 2 décimales ; `null` si aucune ville. */
async function centreDuDepartement(
  tx: Tx,
  departmentCode: string,
): Promise<{ departmentName: string; latitude: number; longitude: number } | null> {
  const villes = await tx.city.findMany({
    where: { departmentCode },
    select: { departmentName: true, latitude: true, longitude: true },
    take: 500,
  });
  if (villes.length === 0) return null;
  const moy = (cle: "latitude" | "longitude") =>
    arrondi2(villes.reduce((somme, v) => somme + v[cle], 0) / villes.length);
  return {
    departmentName: villes[0]!.departmentName,
    latitude: moy("latitude"),
    longitude: moy("longitude"),
  };
}

/**
 * Ville (table City) ou département (moyenne de ses villes), arrondi à 2 décimales.
 * `masquerVille` (G7) : la ville est connue mais la personne ne l'affiche pas (apporteur sans « Afficher ma
 * ville ») : la position enregistrée est le CENTRE DU DÉPARTEMENT, jamais celle de la ville, pour qu'elle ne
 * puisse pas être devinée depuis la base ni depuis une carte.
 */
async function resoudreLieu(
  tx: Tx,
  citySlug: string | null,
  departmentCode: string | null,
  masquerVille = false,
): Promise<Lieu | "inconnu"> {
  if (citySlug !== null) {
    const ville = await tx.city.findUnique({
      where: { slug: citySlug },
      select: { slug: true, name: true, departmentCode: true, latitude: true, longitude: true },
    });
    if (!ville) return "inconnu";
    const centre = masquerVille ? await centreDuDepartement(tx, ville.departmentCode) : null;
    return {
      citySlug: ville.slug,
      departmentCode: ville.departmentCode,
      locationLabel: `${ville.name} (${ville.departmentCode})`,
      latitude: centre ? centre.latitude : masquerVille ? null : arrondi2(ville.latitude),
      longitude: centre ? centre.longitude : masquerVille ? null : arrondi2(ville.longitude),
    };
  }
  if (departmentCode !== null) {
    const centre = await centreDuDepartement(tx, departmentCode);
    if (!centre) return "inconnu";
    return {
      citySlug: null,
      departmentCode,
      locationLabel: `${centre.departmentName} (${departmentCode})`,
      latitude: centre.latitude,
      longitude: centre.longitude,
    };
  }
  return SANS_LIEU;
}

/** Nom de la ville d'un lieu (sans le code du département), ou null. */
function villeDe(l: { citySlug: string | null; locationLabel: string | null }): string | null {
  return l.citySlug !== null ? (l.locationLabel ?? "").replace(/\s*\(.*\)$/, "") : null;
}

/** Libre = ni slug ni ancien slug d'une autre fiche, ni slug d'AuthorProfile (réservés : déjà refusés). */
async function slugLibre(tx: Tx, slug: string, exclureId?: string): Promise<boolean> {
  const pris = await tx.teamMember.findFirst({
    where: {
      OR: [{ slug }, { previousSlugs: { has: slug } }],
      ...(exclureId ? { NOT: { id: exclureId } } : {}),
    },
    select: { id: true },
  });
  if (pris) return false;
  if (await estSlugRedirige(tx, slug)) return false;
  // F2 : l'adresse d'un hub par type (actuelle ou ancienne) n'est jamais celle d'une fiche.
  if (await slugEstUnHub(tx, slug)) return false;
  const auteur = await tx.authorProfile.findUnique({ where: { slug }, select: { id: true } });
  return auteur === null;
}

async function premierSlugLibre(tx: Tx, base: string, exclureId?: string): Promise<string | null> {
  for (const candidat of candidatsSlug(base)) {
    if (!slugSchema.safeParse(candidat).success) continue;
    if (await slugLibre(tx, candidat, exclureId)) return candidat;
  }
  return null;
}

function estConflitUnique(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

// ───────────────────────── Lecture : recherche de lieu et slug proposé ─────────────────────────

export interface LieuTrouve {
  type: "ville" | "departement";
  valeur: string;
  libelle: string;
}

export async function rechercherLieux(q: string): Promise<ResultatAction<{ lieux: LieuTrouve[] }>> {
  if (!(await adminOuRefus())) return { ok: false, erreur: ERREUR_ACCES };
  const terme = typeof q === "string" ? q.trim() : "";
  if (terme.length < 2 || terme.length > 60) return { ok: true, lieux: [] };
  const [villes, departements] = await Promise.all([
    prisma.city.findMany({
      where: { name: { contains: terme, mode: "insensitive" } },
      orderBy: { population: "desc" },
      take: 10,
      select: { slug: true, name: true, departmentCode: true },
    }),
    prisma.city.groupBy({
      by: ["departmentCode", "departmentName"],
      where: {
        OR: [
          { departmentCode: { startsWith: terme.toUpperCase() } },
          { departmentName: { contains: terme, mode: "insensitive" } },
        ],
      },
      orderBy: { departmentCode: "asc" },
      take: 5,
    }),
  ]);
  return {
    ok: true,
    lieux: [
      ...villes.map((v) => ({
        type: "ville" as const,
        valeur: v.slug,
        libelle: `${v.name} (${v.departmentCode})`,
      })),
      ...departements.map((d) => ({
        type: "departement" as const,
        valeur: d.departmentCode,
        libelle: `Département : ${d.departmentName} (${d.departmentCode})`,
      })),
    ],
  };
}

/**
 * B1 : la ville n'entre dans l'adresse d'une page d'APPORTEUR que si la personne a coché « Afficher ma ville ».
 * La console ne pose pas cette case : une fiche créée ici la porte à `false` (défaut de la colonne), donc
 * adresse par département. Pour une fiche existante, la vraie valeur de la colonne décide. Les autres catégories
 * gardent la règle d'origine (ville connue = ville dans l'adresse) : la case ne les concerne pas.
 */
function villeDansLAdresse(
  categorie: string,
  citySlug: string | null,
  afficherVilleReel: boolean,
): boolean {
  return categorie === "apporteur" ? afficherVilleReel : citySlug !== null;
}

export async function proposerSlugCollaborateur(entree: {
  firstName: string;
  category: string;
  citySlug?: string | null;
  departmentCode?: string | null;
  excluId?: string;
}): Promise<ResultatAction<{ slug: string }>> {
  if (!(await adminOuRefus())) return { ok: false, erreur: ERREUR_ACCES };
  const parse = identiteFicheSchema.safeParse({
    category: entree?.category,
    firstName: entree?.firstName,
  });
  if (!parse.success) return { ok: false, erreur: "Prénom ou catégorie invalide." };
  const lieu = await resoudreLieu(
    prisma,
    typeof entree.citySlug === "string" && entree.citySlug !== "" ? entree.citySlug : null,
    typeof entree.departmentCode === "string" && entree.departmentCode !== ""
      ? entree.departmentCode
      : null,
  );
  if (lieu === "inconnu") return { ok: false, erreur: "Lieu inconnu." };
  const villeDuLieu =
    lieu.citySlug !== null ? (lieu.locationLabel ?? "").replace(/\s*\(.*\)$/, "") : null;
  const exclure =
    entree.excluId && idSchema.safeParse(entree.excluId).success ? entree.excluId : undefined;
  // Fiche existante (modification) : la vraie case ; sinon (création) : décochée.
  const afficherVilleReel =
    exclure !== undefined
      ? ((
          await prisma.teamMember.findUnique({
            where: { id: exclure },
            select: { afficherVille: true },
          })
        )?.afficherVille ?? false)
      : false;
  const slug = await premierSlugLibre(
    prisma,
    racineSlugPage(parse.data.firstName, {
      ville: villeDuLieu,
      codeDepartement: lieu.departmentCode,
      afficherVille: villeDansLAdresse(parse.data.category, lieu.citySlug, afficherVilleReel),
    }) ?? "collaborateur",
    exclure,
  );
  return slug ? { ok: true, slug } : { ok: false, erreur: "Aucun slug libre trouvé." };
}

// ───────────────────────── Création et modification ─────────────────────────

interface ConsentsExistants {
  publicationConsentAt: Date | null;
  linkedinConsentAt: Date | null;
  consentNote: string | null;
  status: string;
}

/** Calcule les colonnes de consentement. Un accord NOUVEAU saisi ici exige la note de preuve. */
function patchConsentements(
  demande: { consentPublication: boolean; consentLinkedin: boolean; consentNote: string | null },
  existant: ConsentsExistants | null,
  maintenant: Date,
): { erreur: string } | { data: Record<string, unknown>; changes: string[] } {
  const data: Record<string, unknown> = {};
  const changes: string[] = [];
  const nouveau =
    (demande.consentPublication && !existant?.publicationConsentAt) ||
    (demande.consentLinkedin && !existant?.linkedinConsentAt);
  if (nouveau) {
    if ((demande.consentNote ?? "").length < NOTE_PREUVE_MIN) {
      return {
        erreur: `Une note de preuve (${NOTE_PREUVE_MIN} caractères au moins) est obligatoire pour un accord saisi depuis la console.`,
      };
    }
    const note = (demande.consentNote ?? "").trim();
    if (existant?.consentNote && existant.consentNote.includes(note)) {
      return { erreur: "Saisissez une note de preuve nouvelle pour ce nouvel accord." };
    }
    data["consentSource"] = "console";
    // Jamais écrasée : la preuve des accords précédents reste lisible.
    data["consentNote"] = existant?.consentNote
      ? `${existant.consentNote}\n---\n${maintenant.toISOString().slice(0, 10)} : ${note}`
      : note;
  }
  if (demande.consentPublication && !existant?.publicationConsentAt) {
    data["publicationConsentAt"] = maintenant;
    data["publicationConsentVersion"] = TEAM_CONSENT_VERSION_COURANTE.publication.version;
    changes.push("consentement_publication_donne");
  } else if (!demande.consentPublication && existant?.publicationConsentAt) {
    if (existant.status === "publie") {
      return { erreur: "Dépubliez la fiche avant de retirer l'accord de publication." };
    }
    data["publicationConsentAt"] = null;
    data["publicationConsentVersion"] = null;
    changes.push("consentement_publication_retire");
  }
  if (demande.consentLinkedin && !existant?.linkedinConsentAt) {
    data["linkedinConsentAt"] = maintenant;
    data["linkedinConsentVersion"] = TEAM_CONSENT_VERSION_COURANTE.linkedin.version;
    changes.push("consentement_linkedin_donne");
  } else if (!demande.consentLinkedin && existant?.linkedinConsentAt) {
    data["linkedinConsentAt"] = null;
    data["linkedinConsentVersion"] = null;
    changes.push("consentement_linkedin_retire");
  }
  return { data, changes };
}

function messagesZod(e: import("zod").ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of e.issues) out[String(issue.path[0] ?? "_")] ??= issue.message;
  return out;
}

export async function creerCollaborateur(
  entree: unknown,
): Promise<ResultatAction<{ id: string; slug: string }>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const parse = champsFicheSchema.safeParse(entree);
  if (!parse.success) {
    return { ok: false, erreur: "Fiche invalide.", champs: messagesZod(parse.error) };
  }
  const v = parse.data;
  if (!(await categorieEquipeValide(v.category))) {
    return { ok: false, erreur: "Catégorie inconnue.", champs: { category: "Catégorie inconnue" } };
  }
  const maintenant = new Date();
  try {
    return await prisma.$transaction(async (tx) => {
      // G7 : une fiche d'apporteur est créée sans « Afficher ma ville » : position = centre du département.
      const lieu = await resoudreLieu(tx, v.citySlug, v.departmentCode, v.category === "apporteur");
      if (lieu === "inconnu")
        return {
          ok: false as const,
          erreur: "Lieu inconnu.",
          champs: { citySlug: "Lieu inconnu" },
        };
      if (v.showOnMap && lieu.latitude === null) {
        return {
          ok: false as const,
          erreur: "Choisissez un lieu pour afficher un point sur la carte.",
        };
      }
      const consent = patchConsentements(v, null, maintenant);
      if ("erreur" in consent) return { ok: false as const, erreur: consent.erreur };

      let slug: string | null;
      if (v.slug) {
        slug = (await slugLibre(tx, v.slug)) ? v.slug : null;
        if (!slug)
          return {
            ok: false as const,
            erreur: "Ce slug est déjà pris.",
            champs: { slug: "Déjà pris" },
          };
      } else {
        const villeDuLieu =
          lieu.citySlug !== null ? (lieu.locationLabel ?? "").replace(/\s*\(.*\)$/, "") : null;
        slug = await premierSlugLibre(
          tx,
          racineSlugPage(v.firstName, {
            ville: villeDuLieu,
            codeDepartement: lieu.departmentCode,
            // La console ne pose pas la case : la fiche est créée avec `afficherVille = false` (colonne).
            afficherVille: villeDansLAdresse(v.category, lieu.citySlug, false),
          }) ?? "collaborateur",
        );
        if (!slug) return { ok: false as const, erreur: "Aucun slug libre trouvé." };
      }

      const cree = await tx.teamMember.create({
        data: {
          slug,
          category: v.category,
          status: "brouillon",
          firstName: v.firstName,
          organizationName: v.organizationName,
          jobTitle: v.jobTitle,
          headline: v.headline,
          bioMd: v.bioMd,
          skills: v.skills,
          languages: v.languages,
          websiteUrl: v.websiteUrl,
          linkedinUrl: v.linkedinUrl,
          ...lieu,
          showOnMap: v.showOnMap,
          sortOrder: v.sortOrder,
          ...consent.data,
        },
        select: { id: true, slug: true },
      });
      await tx.teamMemberEvent.create({
        data: {
          memberId: cree.id,
          action: "creation",
          actor: admin.userId,
          details: { categorie: v.category, evenements: consent.changes },
        },
      });
      return { ok: true as const, id: cree.id, slug: cree.slug };
    });
  } catch (e) {
    if (estConflitUnique(e))
      return { ok: false, erreur: "Ce slug est déjà pris.", champs: { slug: "Déjà pris" } };
    throw e;
  }
}

/** Levée dans la transaction d'enregistrement pour l'annuler. */
class EnregistrementRefuse extends Error {}

export async function modifierCollaborateur(
  id: unknown,
  entree: unknown,
  version: unknown,
): Promise<ResultatAction<{ slug: string; version?: string | undefined }>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  if (typeof version !== "string" || Number.isNaN(Date.parse(version))) {
    return { ok: false, erreur: "Version de la fiche manquante : rechargez la page." };
  }
  const parse = champsFicheSchema.safeParse(entree);
  if (!parse.success) {
    return { ok: false, erreur: "Fiche invalide.", champs: messagesZod(parse.error) };
  }
  const v = parse.data;
  const maintenant = new Date();
  const aRevalider: string[] = [];
  let extras: string[] = [];
  let slugFinal: string | null = null;
  let ancienneAdresse: string | null = null;
  // Ancienne catégorie (lue AVANT la mise à jour) si elle change : ses fiches restantes sont revalidées.
  let ancienTypeAQuitter: string | null = null;
  try {
    const res = await prisma.$transaction(async (tx) => {
      const actuel = await tx.teamMember.findUnique({ where: { id: idOk.data } });
      if (!actuel) return { ok: false as const, erreur: "Fiche introuvable." };
      if (actuel.updatedAt.toISOString() !== new Date(version as string).toISOString()) {
        return {
          ok: false as const,
          erreur: "La fiche a changé depuis l'ouverture du formulaire : rechargez la page.",
        };
      }
      if (actuel.erasureRequestedAt) {
        return {
          ok: false as const,
          erreur: "Une demande d'effacement est en cours : fiche verrouillée.",
        };
      }
      if (!(await categorieEquipeValide(v.category, actuel.category))) {
        return {
          ok: false as const,
          erreur: "Catégorie inconnue.",
          champs: { category: "Catégorie inconnue" },
        };
      }

      // G7 : même règle que `creerCollaborateur` (qui part de `afficherVille = false`) : un apporteur sans
      // « Afficher ma ville » est au centre de son département ; dès que la case est cochée (colonne), la
      // position réelle de la ville est rétablie à l'enregistrement suivant.
      const lieu = await resoudreLieu(
        tx,
        v.citySlug,
        v.departmentCode,
        v.category === "apporteur" && !actuel.afficherVille,
      );
      if (lieu === "inconnu")
        return {
          ok: false as const,
          erreur: "Lieu inconnu.",
          champs: { citySlug: "Lieu inconnu" },
        };
      if (v.showOnMap && lieu.latitude === null) {
        return {
          ok: false as const,
          erreur: "Choisissez un lieu pour afficher un point sur la carte.",
        };
      }
      const consent = patchConsentements(v, actuel, maintenant);
      if ("erreur" in consent) return { ok: false as const, erreur: consent.erreur };

      let slug = actuel.slug;
      // D10 : une page en ligne d'un collaborateur change d'adresse avec sa ville (W7).
      let changementAdresse = false;
      if (
        actuel.publishedAt !== null &&
        actuel.category === "apporteur" &&
        (!v.slug || v.slug === actuel.slug)
      ) {
        const racineNouvelle = racineSlugPage(actuel.firstName, {
          ville: villeDe(lieu),
          codeDepartement: lieu.departmentCode,
          afficherVille: actuel.afficherVille,
        });
        const racineActuelle = racineSlugPage(actuel.firstName, {
          ville: villeDe({
            citySlug: actuel.citySlug,
            locationLabel: actuel.locationLabel,
          }),
          codeDepartement: actuel.departmentCode,
          afficherVille: actuel.afficherVille,
        });
        const lieuChange =
          actuel.citySlug !== lieu.citySlug || actuel.departmentCode !== lieu.departmentCode;
        if (racineNouvelle !== null && racineNouvelle !== racineActuelle && lieuChange) {
          const libre = await premierSlugLibre(tx, racineNouvelle, actuel.id);
          if (libre === null) {
            return { ok: false as const, erreur: "Aucun slug libre trouvé." };
          }
          slug = libre;
          changementAdresse = true;
        }
      }
      if (v.slug && v.slug !== actuel.slug) {
        if (actuel.publishedAt !== null) {
          return {
            ok: false as const,
            // D10 : seule une page de collaborateur suit sa ville ; les autres gardent le gel d'avant.
            erreur:
              actuel.category === "apporteur"
                ? "L'adresse est figée après la première mise en ligne, sauf changement de ville."
                : "Le slug est figé après la première publication.",
            champs: { slug: "Figé" },
          };
        }
        if (!(await slugLibre(tx, v.slug, actuel.id))) {
          return {
            ok: false as const,
            erreur: "Ce slug est déjà pris.",
            champs: { slug: "Déjà pris" },
          };
        }
        slug = v.slug;
      }

      // Le lien LinkedIn n'est conservé que s'il est saisi ; il n'est AFFICHÉ qu'avec l'accord.
      const touches: string[] = [];
      const compare: Array<[string, unknown, unknown]> = [
        ["categorie", actuel.category, v.category],
        ["prenom", actuel.firstName, v.firstName],
        ["structure", actuel.organizationName, v.organizationName],
        ["intitule", actuel.jobTitle, v.jobTitle],
        ["accroche", actuel.headline, v.headline],
        ["presentation", actuel.bioMd, v.bioMd],
        ["competences", actuel.skills.join("|"), v.skills.join("|")],
        ["langues", actuel.languages.join("|"), v.languages.join("|")],
        ["site", actuel.websiteUrl, v.websiteUrl],
        ["linkedin", actuel.linkedinUrl, v.linkedinUrl],
        [
          "lieu",
          `${actuel.citySlug}|${actuel.departmentCode}`,
          `${lieu.citySlug}|${lieu.departmentCode}`,
        ],
        ["carte", actuel.showOnMap, v.showOnMap],
        ["slug", actuel.slug, slug],
        ["ordre", actuel.sortOrder, v.sortOrder],
      ];
      for (const [nom, avant, apres] of compare) if (avant !== apres) touches.push(nom);

      // Page en ligne : l'état des protections AVANT l'écriture, pour ne refuser que ce qu'elle ajoute.
      const refusNouveau =
        actuel.status === "publie" ? await preparerRefusNouveau(actuel.id, tx) : null;
      const ecrit = await tx.teamMember.updateMany({
        where: { id: actuel.id, status: actuel.status, updatedAt: actuel.updatedAt },
        data: {
          slug,
          ...(changementAdresse ? { previousSlugs: { push: actuel.slug } } : {}),
          category: v.category,
          firstName: v.firstName,
          organizationName: v.organizationName,
          jobTitle: v.jobTitle,
          headline: v.headline,
          bioMd: v.bioMd,
          skills: v.skills,
          languages: v.languages,
          websiteUrl: v.websiteUrl,
          linkedinUrl: v.linkedinUrl,
          ...lieu,
          showOnMap: v.showOnMap,
          sortOrder: v.sortOrder,
          ...consent.data,
        },
      });
      if (ecrit.count !== 1) {
        return { ok: false as const, erreur: "La fiche a changé entre-temps, rechargez la page." };
      }
      // Page en ligne : mêmes protections qu'à la mise en ligne, jugées sur la fiche telle qu'elle serait
      // enregistrée. Un refus annule la transaction entière.
      if (refusNouveau) {
        const refus = await refusNouveau();
        if (refus) throw new EnregistrementRefuse(refus);
      }
      // Adresse d'une page provisoire changée à la main : si l'ancienne a été en ligne, elle garde son renvoi 307
      // vers le contact (jamais une redirection permanente vers la nouvelle adresse, jamais de 404).
      if (!changementAdresse && slug !== actuel.slug && aEteEnLigne(actuel)) {
        await noterRedirection(tx, actuel.slug, "retrait");
      }
      if (changementAdresse) {
        await tx.teamMemberEvent.create({
          data: {
            memberId: actuel.id,
            action: "changement_adresse",
            actor: admin.userId,
            details: {},
          },
        });
      }
      await tx.teamMemberEvent.create({
        data: {
          memberId: actuel.id,
          action: "modification",
          actor: admin.userId,
          details: { champs: touches, evenements: consent.changes },
        },
      });
      if (actuel.status === "publie") {
        aRevalider.push(slug);
        if (changementAdresse) {
          aRevalider.push(actuel.slug);
          slugFinal = slug;
          ancienneAdresse = actuel.slug;
        }
        // L-REG : l'ancienne ET la nouvelle région / ville (le lieu a pu changer).
        // F2 : changement de catégorie → le hub de l'ANCIEN type est purgé aussi (le nouveau l'est par la fiche).
        const hubAncienType =
          actuel.category !== v.category ? await cheminsHubDeCategorie(actuel.category) : [];
        if (actuel.category !== v.category) ancienTypeAQuitter = actuel.category;
        extras = [
          ...new Set([
            ...hubAncienType,
            ...cheminsZoneCollaborateur(actuel),
            ...cheminsZoneCollaborateur({ ...lieu, afficherVille: actuel.afficherVille }),
          ]),
        ];
      }
      // La version écrite par CE geste : la mise en ligne qui suit refuse toute autre.
      const ecrite = await tx.teamMember.findUnique({
        where: { id: actuel.id },
        select: { updatedAt: true },
      });
      return { ok: true as const, slug, version: ecrite?.updatedAt?.toISOString() };
    });
    if (res.ok) {
      // Ancienne adresse d'abord (elle redirige désormais), puis la nouvelle.
      const ordre = ancienneAdresse
        ? [ancienneAdresse, ...aRevalider.filter((s) => s !== ancienneAdresse)]
        : aRevalider;
      // Les `extras` (hubs, zones) ne partent qu'avec le premier appel : les rejouer au second doublerait la purge.
      for (const [i, s] of ordre.entries()) await revalider(s, i === 0 ? extras : []);
      // Fiches restantes de l'ANCIEN type (leur fil dépend du nombre de fiches du type) : appel séparé.
      if (ancienTypeAQuitter) {
        try {
          await revaliderFichesEquipe(
            await cheminsFichesDeCategorie(ancienTypeAQuitter),
            "equipe-ancien-type",
          );
        } catch {
          // Jamais bloquant : l'ISR reprend la main.
        }
      }
      if (slugFinal && ancienneAdresse) {
        await signalerFicheAuxMoteurs(slugFinal, [
          `/fr/equipe/${ancienneAdresse}`,
          ...extras,
        ]).catch(() => false);
      }
    }
    return res;
  } catch (e) {
    if (e instanceof EnregistrementRefuse) {
      return {
        ok: false,
        erreur: `Rien n'a été enregistré. ${e.message.replace("puis validez", "puis enregistrez")}`,
      };
    }
    if (estConflitUnique(e))
      return { ok: false, erreur: "Ce slug est déjà pris.", champs: { slug: "Déjà pris" } };
    throw e;
  }
}

// ───────────────────────── Publier, dépublier, carte ─────────────────────────

/** Issue de la remise du lien personnel de retrait, rapportée par `publierCollaborateur`. */
export type LienRetraitStatut =
  | "ok"
  | "echec_envoi"
  | "sans_email"
  | "introuvable"
  | "email_page_en_ligne"
  | "email_page_en_ligne_echec";

/** Ce que l'écran dit d'une mise en ligne réussie. */
export type BilanMiseEnLigne = {
  slug: string;
  lienRetrait: LienRetraitStatut;
  moteurs: StatutMoteurs;
  annonceEteinte: boolean;
  avis: string[];
  adresseCorrigee: boolean;
  planDuSite: boolean;
};

function statutLienRetrait(r: Awaited<ReturnType<typeof remettreLienRetrait>>): LienRetraitStatut {
  if (r.ok) return "ok";
  return r.raison === "envoi" ? "echec_envoi" : r.raison;
}

export async function publierCollaborateur(
  id: unknown,
  /** « Publier quand même » (RED-4i) : revérifié dans `publierFicheEquipe`, jamais cru sur parole. */
  force?: unknown,
  /** Adresse de la photo affichée à l'administrateur : la validation de la page vaut alors pour elle. */
  photoVue?: unknown,
  /** Version de la fiche affichée à l'administrateur (`updatedAt`). */
  version?: unknown,
): Promise<ResultatAction<BilanMiseEnLigne>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  // La transaction, l'invalidation du cache et le signalement aux moteurs vivent dans `publierFicheEquipe`.
  const forceLu =
    typeof force === "object" && force !== null
      ? (force as { examenId?: unknown; motif?: unknown })
      : null;
  const res = await publierFicheEquipe(idOk.data, {
    type: "admin",
    userId: admin.userId,
    photoVue: typeof photoVue === "string" ? photoVue : undefined,
    versionAttendue:
      typeof version === "string" && !Number.isNaN(Date.parse(version)) ? version : undefined,
    force:
      forceLu && typeof forceLu.examenId === "string" && typeof forceLu.motif === "string"
        ? { examenId: forceLu.examenId, motif: forceLu.motif }
        : undefined,
  });
  if (!res.ok) return res;
  const bilan = {
    slug: res.slug,
    moteurs: res.moteurs,
    annonceEteinte: res.annonceEteinte,
    avis: res.avis,
    adresseCorrigee: res.adresseCorrigee,
    planDuSite: res.planDuSite,
  };
  // Le lien personnel de retrait est remis à la publication (sans adresse : rien n'est envoyé).
  // L'échec d'envoi ne défait pas la publication : il est rapporté à l'écran (lienRetrait).
  // Fiche d'apporteur et « Ma page » v2 allumée : l'e-mail « Votre page est en ligne » (PUB-1b), un seul par mise en
  // ligne, à la place de l'ancien (`remettreLienRetrait` n'est alors pas appelé).
  if (res.apporteurReseauId !== null && (await maPageV2Active())) {
    return {
      ok: true as const,
      ...bilan,
      lienRetrait: await mettrePageEnLigneEnFile({
        apporteurId: res.apporteurReseauId,
        memberId: res.memberId,
        slug: res.slug,
        validatedAt: res.validatedAt,
      }),
    };
  }
  const lien = await remettreLienRetrait(idOk.data);
  return { ok: true as const, ...bilan, lienRetrait: statutLienRetrait(lien) };
}

/** Jamais d'exception : la page est déjà en ligne. */
async function mettrePageEnLigneEnFile(e: {
  apporteurId: string;
  memberId: string;
  slug: string;
  validatedAt: Date;
}): Promise<LienRetraitStatut> {
  try {
    const dossier = await prisma.apporteurReseau.findUnique({
      where: { id: e.apporteurId },
      select: { prenom: true, email: true },
    });
    const destinataire = dossier ? (decryptPii(dossier.email) ?? "") : "";
    if (!dossier || !destinataire.includes("@")) return "email_page_en_ligne_echec";
    const r = await envoyerPageEnLigne({
      apporteurId: e.apporteurId,
      memberId: e.memberId,
      destinataire,
      prenom: lirePii(dossier.prenom) ?? "",
      slug: e.slug,
      validatedAt: e.validatedAt,
      modifieeSurLeFond: await pageModifieeSurLeFond(e.memberId),
      informationDemandes: await informationDemandesDe(e.apporteurId, e.validatedAt),
    });
    return r === "envoye" || r === "en-validation"
      ? "email_page_en_ligne"
      : "email_page_en_ligne_echec";
  } catch {
    return "email_page_en_ligne_echec";
  }
}

export async function depublierCollaborateur(
  id: unknown,
): Promise<ResultatAction<{ slug: string }>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  let aRevalider: string | null = null;
  let extras: string[] = [];
  let apporteurId: string | null = null;
  const res = await prisma.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({
      where: { id: idOk.data },
      select: {
        id: true,
        slug: true,
        status: true,
        publishedAt: true,
        provisoireEnLigneAt: true,
        provisoireGabarit: true,
        citySlug: true,
        departmentCode: true,
        afficherVille: true,
        apporteurReseauId: true,
      },
    });
    if (!m) return { ok: false as const, erreur: "Fiche introuvable." };
    if (m.status !== "publie") return { ok: false as const, erreur: "La fiche n'est pas publiée." };
    const r = await tx.teamMember.updateMany({
      where: { id: m.id, status: "publie" },
      data: { status: "retire", withdrawnAt: new Date(), withdrawnBy: "admin" },
    });
    if (r.count !== 1)
      return { ok: false as const, erreur: "La fiche a changé entre-temps, rechargez la page." };
    await tx.teamMemberEvent.create({
      data: { memberId: m.id, action: "depublication", actor: admin.userId },
    });
    if (aEteEnLigne(m)) await noterRedirection(tx, m.slug, "retrait");
    aRevalider = m.slug;
    apporteurId = m.apporteurReseauId;
    extras = cheminsZoneCollaborateur(m);
    return { ok: true as const, slug: m.slug };
  });
  if (res.ok && aRevalider) {
    await revalider(aRevalider, extras);
    // Les moteurs apprennent le retrait ; une panne ne défait jamais le retrait.
    // B3 : annoncé dès que la mise en ligne l'a été, quel que soit l'interrupteur `equipe.signalement_moteurs`.
    await signalerRetraitAuxMoteurs(aRevalider, extras).catch(() => false);
  }
  // La personne n'est pas prévenue par e-mail : on le rappelle à Williams, sans rien lui envoyer à elle.
  if (res.ok && apporteurId) {
    await alerteInterne({
      jobId: `page-depubliee-${idOk.data}-${Date.now()}`,
      code: "apporteur_page_depubliee",
      titre: "Page web d'un apporteur dépubliée",
      message:
        "Aucun e-mail n'a prévenu la personne. Écrivez-lui depuis sa fiche : son QR code mène encore vers la page retirée.",
      cibleType: "ApporteurReseau",
      cibleId: apporteurId,
      chemin: `apporteurs/${apporteurId}`,
      maintenant: new Date(),
    });
  }
  return res;
}

export async function basculerPointCarte(
  id: unknown,
  actif: unknown,
  version: unknown,
): Promise<ResultatAction> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success || typeof actif !== "boolean" || typeof version !== "string")
    return { ok: false, erreur: "Demande invalide." };
  let aRevalider: string | null = null;
  const res = await prisma.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({
      where: { id: idOk.data },
      select: {
        id: true,
        slug: true,
        status: true,
        latitude: true,
        longitude: true,
        updatedAt: true,
        erasureRequestedAt: true,
      },
    });
    if (!m) return { ok: false as const, erreur: "Fiche introuvable." };
    if (m.updatedAt.toISOString() !== new Date(version as string).toISOString()) {
      return {
        ok: false as const,
        erreur: "La fiche a changé depuis l'affichage de la liste : rechargez la page.",
      };
    }
    if (m.erasureRequestedAt) {
      return {
        ok: false as const,
        erreur: "Une demande d'effacement est en cours : fiche verrouillée.",
      };
    }
    if (actif && (m.latitude === null || m.longitude === null)) {
      return { ok: false as const, erreur: "Choisissez d'abord un lieu pour cette fiche." };
    }
    const ecrit = await tx.teamMember.updateMany({
      where: { id: m.id, updatedAt: m.updatedAt },
      data: { showOnMap: actif },
    });
    if (ecrit.count !== 1) {
      return { ok: false as const, erreur: "La fiche a changé entre-temps, rechargez la page." };
    }
    await tx.teamMemberEvent.create({
      data: {
        memberId: m.id,
        action: actif ? "carte_activee" : "carte_desactivee",
        actor: admin.userId,
      },
    });
    if (m.status === "publie") aRevalider = m.slug;
    return { ok: true as const };
  });
  if (res.ok && aRevalider) await revalider(aRevalider);
  return res;
}

// ───────────────────────── Retrait d'un consentement, effacement réel ─────────────────────────

/** Retire UN consentement : « photo » (retour à l'avatar), « linkedin », ou « total » (dépublication). */
// ───────────────────────── Présentation sur le site (accord) ─────────────────────────

const choixAccordSchema = z.enum(["collaboratrice", "collaborateur"]);

function objetOuVide(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/**
 * « Une femme » ou « un homme », choisi en console : écrit UNIQUEMENT
 * `categoryAnswers.commun.presenteeComme` ; toutes les autres réponses restent telles quelles.
 */
export async function choisirAccordCollaborateur(
  id: unknown,
  choix: unknown,
  version: unknown,
): Promise<ResultatAction<{ version?: string | undefined }>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  const choixOk = choixAccordSchema.safeParse(choix);
  if (!idOk.success || !choixOk.success || typeof version !== "string")
    return { ok: false, erreur: "Demande invalide." };
  let aRevalider: { slug: string; extras: string[] } | null = null;
  const res = await prisma.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({ where: { id: idOk.data } });
    if (!m) return { ok: false as const, erreur: "Fiche introuvable." };
    if (m.updatedAt.getTime() !== new Date(version).getTime()) {
      return {
        ok: false as const,
        erreur: "La fiche a changé depuis l'ouverture du formulaire : rechargez la page.",
      };
    }
    if (m.erasureRequestedAt) {
      return {
        ok: false as const,
        erreur: "Une demande d'effacement est en cours : fiche verrouillée.",
      };
    }
    if (m.category !== "apporteur") {
      return { ok: false as const, erreur: "Ce choix ne concerne que les collaborateurs." };
    }
    const reponses = objetOuVide(m.categoryAnswers);
    const ecrit = await tx.teamMember.updateMany({
      where: { id: m.id, updatedAt: m.updatedAt },
      data: {
        categoryAnswers: {
          ...reponses,
          commun: { ...objetOuVide(reponses["commun"]), presenteeComme: choixOk.data },
        } as Prisma.InputJsonObject,
      },
    });
    if (ecrit.count !== 1) {
      return { ok: false as const, erreur: "La fiche a changé entre-temps, rechargez la page." };
    }
    await tx.teamMemberEvent.create({
      data: { memberId: m.id, action: "accord_choisi", actor: admin.userId },
    });
    // Une page provisoire en ligne porte aussi l'accord : mêmes chemins, sinon une heure d'ancien texte.
    if (m.status === "publie" || m.provisoireEnLigneAt) {
      // Le nom du fichier de la photo porte le mot de l'accord : les adresses à l'ANCIEN mot sont purgées.
      const jeton = jetonDeUrl(m.photoUrl256);
      const photo = jeton ? { jeton, accord: accordPourPhoto(m.categoryAnswers) } : null;
      aRevalider = {
        slug: m.slug,
        extras: [...cheminsMediasFiche(m.slug, photo), ...cheminsZoneCollaborateur(m)],
      };
    }
    const ecrite = await tx.teamMember.findUnique({
      where: { id: m.id },
      select: { updatedAt: true },
    });
    return { ok: true as const, version: ecrite?.updatedAt?.toISOString() };
  });
  const cible = aRevalider as { slug: string; extras: string[] } | null;
  if (res.ok && cible) await revalider(cible.slug, cible.extras);
  return res;
}

export async function retirerConsentementCollaborateur(
  id: unknown,
  consentement: unknown,
): Promise<ResultatAction<{ slug: string }>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  if (consentement !== "photo" && consentement !== "linkedin" && consentement !== "total") {
    return { ok: false, erreur: "Consentement inconnu." };
  }
  return retirerUnConsentement({
    memberId: idOk.data,
    consentement,
    acteur: admin.userId,
  });
}

/**
 * EFFACEMENT RÉEL, sur demande de la personne (RGPD) : exception décidée par le propriétaire à la
 * règle de non-suppression, pour les fiches collaborateurs seulement. Rôle `super_admin` seulement
 * (audit ZA S2 : « jamais de purge sans Will » ; publier et dépublier restent ouverts à `admin`),
 * confirmation explicite (« EFFACER ») revérifiée ici.
 */
export async function effacerCollaborateurDefinitivement(
  id: unknown,
  confirmation: unknown,
  demandeLe?: unknown,
): Promise<ResultatAction<{ photosNonSupprimees: number; photosGardees: number | null }>> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  if (admin.role !== "super_admin") {
    return { ok: false, erreur: "L'effacement définitif est réservé au super-administrateur." };
  }
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  if (typeof confirmation !== "string") return { ok: false, erreur: "Confirmation manquante." };
  return effacerDefinitivement({
    memberId: idOk.data,
    confirmation,
    acteur: admin.userId,
    demandeLe: typeof demandeLe === "string" && demandeLe !== "" ? demandeLe : null,
  });
}

/**
 * Renvoie le lien personnel de retrait à l'adresse de la fiche (réutilise `remettreLienRetrait`).
 * Existe parce que « dépublier puis republier » exige un NOUVEL accord de publication : il faut donc
 * une action dédiée pour renvoyer le lien sans toucher au consentement.
 */
export async function renvoyerLienRetraitCollaborateur(id: unknown): Promise<ResultatAction> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  // Rien n'est envoyé pour une fiche non publiée (ou en cours d'effacement) : le lien de retrait
  // n'a de sens que pour une page en ligne.
  const fiche = await prisma.teamMember.findUnique({
    where: { id: idOk.data },
    select: { status: true, erasureRequestedAt: true },
  });
  if (fiche && (fiche.status !== "publie" || fiche.erasureRequestedAt !== null)) {
    return { ok: false, erreur: "Fiche non publiée : aucun lien à renvoyer." };
  }
  const r = await remettreLienRetrait(idOk.data);
  if (r.ok) return { ok: true };
  if (r.raison === "introuvable") {
    return { ok: false, erreur: "Fiche introuvable : impossible de renvoyer le lien de retrait." };
  }
  if (r.raison === "sans_email") {
    return {
      ok: false,
      erreur: "Aucune adresse e-mail sur cette fiche : le lien de retrait ne peut pas être envoyé.",
    };
  }
  return {
    ok: false,
    erreur:
      "L'e-mail contenant le lien de retrait n'est pas parti : vérifiez l'adresse de la fiche puis réessayez.",
  };
}

// ───────────────────────── Posts à retirer à la main (G7) ─────────────────────────

/** « Je l'ai retiré » : date et auteur du retrait manuel d'un post paru, une ligne au journal de la fiche. */
export async function marquerPostRetireAction(fd: FormData): Promise<void> {
  const admin = await adminOuRefus();
  if (!admin) throw new Error("forbidden");
  const id = fd.get("id");
  const postId = fd.get("postId");
  if (typeof id !== "string" || !idSchema.safeParse(id).success)
    throw new Error("identifiant invalide");
  if (typeof postId !== "string" || !idSchema.safeParse(postId).success)
    throw new Error("identifiant invalide");
  const prefixe = String(fd.get("adminPrefix") ?? "");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(prefixe)) throw new Error("préfixe invalide");
  const fiche = `/${fd.get("locale") === "en" ? "en" : "fr"}/${prefixe}/collaborateurs/${id}`;
  const acteur = admin.userId.slice(0, 64);
  const maintenant = new Date();
  await prisma.$transaction(async (tx) => {
    const ecrit = await tx.teamPagePost.updateMany({
      where: { id: postId, memberId: id, etat: "publie", retireAMainLe: null },
      data: { retireAMainLe: maintenant, retireAMainPar: acteur, majLe: maintenant },
    });
    if (ecrit.count !== 1) return;
    await tx.teamMemberEvent.create({
      data: { memberId: id, action: "post_retire_a_la_main", actor: acteur },
    });
  });
  redirect(`${fiche}?posts=ok`);
}
