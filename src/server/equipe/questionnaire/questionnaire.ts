/**
 * Questionnaire public d'une fiche collaborateur, par lien personnel. ROUTE PUBLIQUE, SANS COMPTE.
 *
 * Garanties (la relecture sécurité porte sur ce fichier) :
 *  - le jeton n'est jamais stocké : la recherche se fait par `sha256(jeton)` ; un jeton mal formé ne
 *    touche pas la base ;
 *  - UN SEUL message pour inconnu, expiré, révoqué, déjà utilisé, fiche en cours d'effacement :
 *    la réponse ne dit jamais lequel ;
 *  - l'envoi exige Turnstile, une limite par IP hachée (5 / heure) et par jeton (3 / heure) ;
 *  - validation Zod stricte (schéma versionné), attestation de responsabilité ET consentement de
 *    publication contrôlés côté serveur ; photo sans case « photo » cochée refusée ;
 *  - UNE transaction : invitation consommée (usage unique, même en double envoi simultané), fiche
 *    créée ou mise à jour en « a_valider » (JAMAIS publiée automatiquement ; une fiche déjà publiée
 *    n'est pas touchée), réponse conservée, un `ConsentEvent` par accord + l'attestation, journal ;
 *  - la photo passe par la fonction serveur de la console (signature lue dans les octets, ré-encodage
 *    sans EXIF, original privé), appelée après la transaction ;
 *  - aucune adresse e-mail n'est lue, écrite ni journalisée ici ; le journal ne contient jamais de contenu.
 */
import "server-only";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";

import { alerterPageEquipeAttendRelecture } from "@/features/apporteurs-reseau/alerte-telegram";
import { prisma } from "@/lib/prisma";
import { estSlugRedirige } from "@/lib/equipe/redirections";
import { slugEstUnHub } from "@/server/equipe/types/slugs-hubs";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { hashIp, hashUserAgent } from "@/lib/security/ip-hash";
import {
  TEAM_ATTESTATION_VERSION_COURANTE,
  TEAM_CONSENT_VERSION_COURANTE,
  estCategorieEquipe,
  getQuestionnaire,
  schemaReponse,
  type TeamCategory,
  type Question,
} from "@/lib/equipe/donnees";
import { candidatsSlug, slugSchema } from "@/lib/equipe/console/schemas";
import { racineSlugPage } from "@/lib/equipe/regles";
import {
  deposerPhotoCollaborateur,
  retirerPhotoCollaborateur,
  traiterPhoto,
} from "../photo-collaborateur";
import { hacherJetonQuestionnaire } from "./jeton";

export const PHOTO_QUESTIONNAIRE_MAX_OCTETS = 5 * 1024 * 1024;
const FORME_JETON = /^[A-Za-z0-9_-]{43}$/;
const IP_PAR_HEURE = 5;
const TENTATIVES_PAR_JETON = 3;
const HEURE = 3600;

export const MESSAGE_NEUTRE =
  "Ce lien n'est plus valable. Si vous pensez qu'il s'agit d'une erreur, demandez-en un nouveau à la personne qui vous l'a envoyé.";

export interface InvitationOuverte {
  readonly id: string;
  readonly categorie: TeamCategory;
  readonly version: string;
  readonly questions: readonly Question[];
}

export type LectureInvitation =
  { readonly etat: "neutre" } | { readonly etat: "ok"; readonly invitation: InvitationOuverte };

const NEUTRE = { etat: "neutre" } as const;

/** Ouvre le lien : message neutre identique pour tout refus ; note la première ouverture. */
export async function lireInvitation(jeton: string): Promise<LectureInvitation> {
  if (!FORME_JETON.test(jeton)) return NEUTRE;
  const invite = await prisma.teamQuestionnaireInvite.findUnique({
    where: { tokenHash: hacherJetonQuestionnaire(jeton) },
  });
  if (!invite || invite.usedAt !== null || invite.revokedAt !== null) return NEUTRE;
  if (invite.expiresAt.getTime() <= Date.now()) return NEUTRE;
  if (!estCategorieEquipe(invite.category)) return NEUTRE;
  const questionnaire = getQuestionnaire(invite.category, invite.questionnaireVersion);
  if (!questionnaire) return NEUTRE;
  if (invite.firstOpenedAt === null) {
    await prisma.teamQuestionnaireInvite.updateMany({
      where: { id: invite.id, firstOpenedAt: null },
      data: { firstOpenedAt: new Date() },
    });
  }
  return {
    etat: "ok",
    invitation: {
      id: invite.id,
      categorie: invite.category,
      version: invite.questionnaireVersion,
      questions: questionnaire.questions,
    },
  };
}

export interface EntreeSoumission {
  readonly jeton: string;
  /** Objet brut `{ commun, categorie, consentements }` : validé ici, jamais cru. */
  readonly reponse: unknown;
  readonly attestation: boolean;
  readonly photo: Buffer | null;
  readonly turnstile: string | null;
  readonly ip: string;
  readonly userAgent: string | null;
}

export type ResultatSoumission =
  | { readonly ok: true; readonly photo: "aucune" | "deposee" | "non-appliquee" | "echec" }
  | {
      readonly ok: false;
      readonly motif: "neutre" | "limite" | "turnstile" | "invalide";
      readonly message: string;
    };

const refus = (
  motif: "neutre" | "limite" | "turnstile" | "invalide",
  message: string,
): ResultatSoumission => ({ ok: false, motif, message });

export type Tx = Pick<
  typeof prisma,
  | "teamMember"
  | "teamMemberRedirection"
  | "teamMemberEvent"
  | "teamQuestionnaireInvite"
  | "teamQuestionnaireSubmission"
  | "consentEvent"
  | "city"
  | "communeGeo"
  | "authorProfile"
>;

export class Abandon extends Error {}

const arrondi2 = (n: number) => Math.round(n * 100) / 100;

export interface Lieu {
  citySlug: string | null;
  departmentCode: string | null;
  locationLabel: string;
  latitude: number | null;
  longitude: number | null;
  /** Nom de la commune reconnue (table `City` ou `CommuneGeo`) ; jamais écrit en base. */
  communeNom?: string;
  /** Plusieurs communes portent ce nom : texte libre gardé, département à préciser, rien d'inventé. Jamais écrit en base. */
  departementAPreciser?: boolean;
}

const TAILLE_PAGE = 200;
const PAGES_LARGE_MAX = 10;

const sansAccent = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Clé de comparaison d'un nom de commune : sans accent, sans casse, sans tiret ni apostrophe, « St » → « saint ». */
function cleCommune(t: string): string {
  return sansAccent(t)
    .toLowerCase()
    .replace(/[’'-]/g, " ")
    .replace(/\bst\b/g, "saint")
    .replace(/\bste\b/g, "sainte")
    .replace(/\s+/g, " ")
    .trim();
}

/** « Lyon 3e », « Paris 15 », « Marseille 8ème arrondissement » → la commune (« Lyon », « Paris », « Marseille »). */
function communeDeLaSaisie(saisie: string): string {
  return saisie
    .trim()
    .replace(/\s+\d{1,2}\s*(?:er|e|ème|eme|è)?(?:\s+arr(?:ondissement|\.)?)?$/i, "")
    .trim();
}

/**
 * Préfiltre SQL large (la comparaison `insensitive` de Postgres ne gomme pas les accents, et `unaccent`
 * n'est pas posée sur ces tables) : les groupes de consonnes (2 lettres et plus, à défaut isolées) de la saisie, sans accent.
 * Les voyelles et le « c » (ç) sont exclus des fragments, donc quelle que soit la place des accents
 * (« Saint-Remy-les-Chevreuse » → « Saint-Rémy-lès-Chevreuse », « Evian » → « Évian », « Ile-de… » → « Île-de… »,
 * apostrophes et tirets inclus), la ligne est retenue. La décision se prend ensuite en JS sur `cleCommune`
 * des deux côtés. Saisie sans fragment (« Eu », « Aÿ ») : égalité sur la saisie et sa forme sans accent.
 */
function prefiltreNom(commune: string): Array<{ equals: string } | { contains: string }[]> {
  const tous = new Set<string>();
  for (const mot of cleCommune(commune).split(" ")) {
    for (const f of mot.split(/[aeiouyc]+/)) if (f) tous.add(f);
  }
  // Groupes de 2 lettres et plus ; à défaut (« L'Haÿ-les-Roses »), les consonnes isolées.
  const longs = [...tous].filter((f) => f.length >= 2);
  const fragments = new Set(longs.length > 0 ? longs : tous);
  const egalites = [...new Set([commune, sansAccent(commune)])].map((n) => ({ equals: n }));
  const retenus = [...fragments].sort((x, y) => y.length - x.length).slice(0, 4);
  return retenus.length > 0 ? [...egalites, retenus.map((contains) => ({ contains }))] : egalites;
}

/**
 * Ville ou département reconnus par leur nom ; sinon libellé seul, sans coordonnées (jamais d'adresse).
 * Ordre : `City` (communes de 5 000 habitants et plus), puis `CommuneGeo` (toutes les communes), puis
 * les départements. `City` ne contient que les communes de 5 000 habitants et plus : une ville trouvée
 * dans `City` est donc AUSSI cherchée dans `CommuneGeo`, car une petite commune du même nom dans un autre
 * département rend le choix ambigu. Homonymes : texte libre et `departementAPreciser`, jamais un
 * département choisi au hasard. Accents, casse, tirets et arrondissements (« Lyon 3e ») sont tolérés.
 */
export async function resoudreLieu(tx: Tx, saisie: string, masquerVille = false): Promise<Lieu> {
  const libre: Lieu = {
    citySlug: null,
    departmentCode: null,
    locationLabel: saisie.slice(0, 120),
    latitude: null,
    longitude: null,
  };
  const commune = communeDeLaSaisie(saisie);
  const cle = cleCommune(commune);
  const prefiltre = prefiltreNom(commune);
  // OU : égalité (insensible à la casse) ou ET de tous les fragments ; le tri final se fait sur `cleCommune`.
  // `exact` ne garde que les égalités : requête étroite, jamais noyée par des « Saint-Pierre-de-… ».
  const filtreNom = <C extends string>(champ: C, exact: boolean) => ({
    OR: prefiltre
      .filter((c) => !exact || !Array.isArray(c))
      .map((c) =>
        Array.isArray(c)
          ? { AND: c.map((f) => ({ [champ]: { ...f, mode: "insensitive" as const } })) }
          : { [champ]: { ...c, mode: "insensitive" as const } },
      ),
  });
  const memeNom = <T extends { name?: string; nom?: string }>(rows: T[] | undefined): T[] =>
    (rows ?? []).filter((r) => cleCommune(r.name ?? r.nom ?? "") === cle);
  // D'abord l'égalité (take 60) ; la requête large (préfiltre à fragments, qui peut ramener des
  // centaines de noms voisins sans tri) ne sert que si l'égalité ne trouve rien, pour les variantes
  // d'accents ou de tirets que `equals` ne voit pas.
  const chercher = async <R extends { name?: string; nom?: string }>(
    lire: (where: object, page: { skip: number; take: number }) => Promise<R[] | undefined>,
    champ: "name" | "nom",
  ): Promise<R[]> => {
    const exactes = memeNom(await lire(filtreNom(champ, true), { skip: 0, take: 60 }));
    if (exactes.length > 0) return exactes;
    // Requête large : triée (ordre stable) et PARCOURUE page par page, jamais bornée à un échantillon
    // arbitraire : « Saint-Etienne » (sans accent) doit trouver « Saint-Étienne » même derrière
    // des centaines de noms voisins. Plafond de sécurité : 10 pages.
    const trouvees: R[] = [];
    for (let i = 0; i < PAGES_LARGE_MAX; i++) {
      const page =
        (await lire(filtreNom(champ, false), { skip: i * TAILLE_PAGE, take: TAILLE_PAGE })) ?? [];
      trouvees.push(...memeNom(page));
      if (page.length < TAILLE_PAGE) break;
    }
    return trouvees;
  };

  const villes = await chercher(
    (where, page) =>
      tx.city.findMany({
        where,
        select: { slug: true, name: true, departmentCode: true, latitude: true, longitude: true },
        orderBy: [{ name: "asc" }, { slug: "asc" }],
        ...page,
      }),
    "name",
  );
  const communes = await chercher(
    (where, page) =>
      tx.communeGeo.findMany({
        where,
        select: { nom: true, departement: true, latitude: true, longitude: true },
        orderBy: [{ nom: "asc" }, { codeInsee: "asc" }],
        ...page,
      }),
    "nom",
  );
  if (villes.length > 1) return { ...libre, departementAPreciser: true };
  if (villes.length === 1) {
    const v = villes[0]!;
    // Une commune du même nom dans un autre département (petite commune absente de `City`) : ambigu.
    if (communes.some((c) => c.departement !== v.departmentCode)) {
      return { ...libre, departementAPreciser: true };
    }
    if (masquerVille) {
      // G7 : ville non affichée (apporteur sans « Afficher ma ville ») : centre du DÉPARTEMENT, jamais la ville.
      const dep = await tx.city.findMany({
        where: { departmentCode: v.departmentCode },
        select: { latitude: true, longitude: true },
        take: 500,
      });
      const moyD = (cle: "latitude" | "longitude") =>
        dep.length === 0 ? null : arrondi2(dep.reduce((s, x) => s + x[cle], 0) / dep.length);
      return {
        citySlug: v.slug,
        departmentCode: v.departmentCode,
        locationLabel: `${v.name} (${v.departmentCode})`,
        latitude: moyD("latitude"),
        longitude: moyD("longitude"),
      };
    }
    return {
      citySlug: v.slug,
      departmentCode: v.departmentCode,
      locationLabel: `${v.name} (${v.departmentCode})`,
      latitude: arrondi2(v.latitude),
      longitude: arrondi2(v.longitude),
      communeNom: v.name,
    };
  }
  if (communes.length > 0) {
    if (new Set(communes.map((c) => c.departement)).size > 1) {
      return { ...libre, departementAPreciser: true };
    }
    const c = communes[0]!;
    return {
      citySlug: null,
      departmentCode: c.departement,
      locationLabel: `${c.nom} (${c.departement})`,
      latitude: arrondi2(c.latitude),
      longitude: arrondi2(c.longitude),
      communeNom: c.nom,
    };
  }
  const dep = await tx.city.findMany({
    where: { departmentName: { equals: saisie, mode: "insensitive" } },
    select: { departmentName: true, departmentCode: true, latitude: true, longitude: true },
    take: 500,
  });
  if (dep.length === 0) return libre;
  const moy = (cle: "latitude" | "longitude") =>
    arrondi2(dep.reduce((s, v) => s + v[cle], 0) / dep.length);
  return {
    citySlug: null,
    departmentCode: dep[0]!.departmentCode,
    locationLabel: `${dep[0]!.departmentName} (${dep[0]!.departmentCode})`,
    latitude: moy("latitude"),
    longitude: moy("longitude"),
  };
}

async function slugLibre(tx: Tx, slug: string): Promise<boolean> {
  const pris = await tx.teamMember.findFirst({
    where: { OR: [{ slug }, { previousSlugs: { has: slug } }] },
    select: { id: true },
  });
  if (pris) return false;
  if (await estSlugRedirige(tx, slug)) return false;
  // F2 : jamais l'adresse d'un hub par type.
  if (await slugEstUnHub(tx, slug)) return false;
  return (await tx.authorProfile.findUnique({ where: { slug }, select: { id: true } })) === null;
}

export async function premierSlugLibre(tx: Tx, base: string): Promise<string> {
  for (const c of candidatsSlug(base)) {
    if (!slugSchema.safeParse(c).success) continue;
    if (await slugLibre(tx, c)) return c;
  }
  throw new Abandon("slug");
}

export async function soumettreQuestionnaire(
  entree: EntreeSoumission,
): Promise<ResultatSoumission> {
  if (!FORME_JETON.test(entree.jeton)) return refus("neutre", MESSAGE_NEUTRE);
  const tokenHash = hacherJetonQuestionnaire(entree.jeton);

  // 1. Limite par adresse IP hachée (jamais l'adresse en clair dans Redis).
  const empreinteIp = hashIp(entree.ip) ?? "inconnue";
  const parIp = await checkRateLimit(`equipe-questionnaire:ip:${empreinteIp}`, {
    limit: IP_PAR_HEURE,
    windowSec: HEURE,
  });
  if (!parIp.allowed) return refus("limite", "Trop de tentatives. Réessayez dans une heure.");

  // 2. Turnstile, strict : sans lui, rien n'est lu.
  const humain = await verifyTurnstile(entree.turnstile, entree.ip).catch(() => false);
  if (!humain) return refus("turnstile", "La vérification anti-robot a échoué. Réessayez.");

  // 3. Invitation (même message neutre pour tout refus) puis limite par jeton.
  const invite = await prisma.teamQuestionnaireInvite.findUnique({ where: { tokenHash } });
  if (
    !invite ||
    invite.usedAt !== null ||
    invite.revokedAt !== null ||
    invite.expiresAt.getTime() <= Date.now() ||
    !estCategorieEquipe(invite.category)
  ) {
    return refus("neutre", MESSAGE_NEUTRE);
  }
  const parJeton = await checkRateLimit(`equipe-questionnaire:jeton:${tokenHash}`, {
    limit: TENTATIVES_PAR_JETON,
    windowSec: HEURE,
    surPanne: "refuser",
  });
  if (!parJeton.allowed) return refus("limite", "Trop de tentatives. Réessayez dans une heure.");

  // 4. Validation stricte, avant tout effet.
  const schema = schemaReponse(invite.category, invite.questionnaireVersion);
  if (!schema) return refus("neutre", MESSAGE_NEUTRE);
  const parse = schema.safeParse(entree.reponse);
  if (!parse.success) {
    return refus(
      "invalide",
      "Certaines réponses sont incomplètes ou invalides. Vérifiez le formulaire.",
    );
  }
  const v = parse.data;
  if (entree.attestation !== true) {
    return refus("invalide", "L'attestation de responsabilité est obligatoire.");
  }
  if (entree.photo !== null) {
    if (!v.consentements.photo) {
      return refus("invalide", "Cochez l'accord pour la photo, ou retirez la photo.");
    }
    if (entree.photo.length > PHOTO_QUESTIONNAIRE_MAX_OCTETS) {
      return refus("invalide", "La photo dépasse 5 Mo.");
    }
    const t = await traiterPhoto(entree.photo);
    if (!t.ok) return refus("invalide", t.erreur);
  }

  // 5. Effet : une seule transaction.
  const maintenant = new Date();
  const version = {
    publication: TEAM_CONSENT_VERSION_COURANTE.publication,
    photo: TEAM_CONSENT_VERSION_COURANTE.photo,
    linkedin: TEAM_CONSENT_VERSION_COURANTE.linkedin,
    attestation: TEAM_ATTESTATION_VERSION_COURANTE,
  };
  let effet: { memberId: string; slug: string; appliquee: boolean; photoARetirer: boolean };
  try {
    effet = await prisma.$transaction(async (tx) => {
      const existant = invite.memberId
        ? await tx.teamMember.findUnique({
            where: { id: invite.memberId },
            select: {
              id: true,
              slug: true,
              status: true,
              category: true,
              afficherVille: true,
              erasureRequestedAt: true,
              photoConsentAt: true,
              linkedinConsentAt: true,
              photoKind: true,
              photoStoragePath: true,
              contactEmailHash: true,
            },
          })
        : null;
      if (invite.memberId && (!existant || existant.erasureRequestedAt !== null)) {
        throw new Abandon("neutre");
      }
      // L'invitation et la fiche doivent parler de la même catégorie.
      if (existant && existant.category !== invite.category) throw new Abandon("neutre");
      // Usage unique : la condition est dans l'UPDATE, donc deux envois simultanés ne passent pas tous les deux.
      const consommee = await tx.teamQuestionnaireInvite.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null, expiresAt: { gt: maintenant } },
        data: { usedAt: maintenant },
      });
      if (consommee.count !== 1) throw new Abandon("neutre");

      const publiee = existant?.status === "publie";
      let memberId = existant?.id ?? "";
      let slug = existant?.slug ?? "";
      if (!existant || !publiee) {
        // G7 : une fiche d'apporteur dont la ville n'est pas affichée n'enregistre que le centre du département.
        const { communeNom, departementAPreciser, ...lieu } = await resoudreLieu(
          tx,
          v.commun.lieu,
          (existant?.category ?? invite.category) === "apporteur" && !existant?.afficherVille,
        );
        const donnees = {
          status: "a_valider",
          firstName: v.commun.prenom,
          jobTitle: v.commun.intitule,
          bioMd: v.commun.presentation,
          languages: v.commun.langues,
          categoryAnswers: {
            commun: { apport: v.commun.apport },
            categorie: v.categorie,
            // Remonté à la console « À valider » (bandeau « Département à préciser »), sans colonne nouvelle.
            ...(departementAPreciser ? { lieu: { departementAPreciser: true } } : {}),
          },
          questionnaireVersion: invite.questionnaireVersion,
          ...lieu,
          publicationConsentAt: maintenant,
          publicationConsentVersion: version.publication.version,
          consentSource: "questionnaire",
          // Case cochée : accord enregistré. Case décochée : tout accord antérieur est retiré.
          ...(v.consentements.photo
            ? { photoConsentAt: maintenant, photoConsentVersion: version.photo.version }
            : { photoConsentAt: null, photoConsentVersion: null }),
          ...(v.consentements.linkedin
            ? {
                linkedinUrl: v.commun.linkedin ?? null,
                linkedinConsentAt: maintenant,
                linkedinConsentVersion: version.linkedin.version,
              }
            : { linkedinUrl: null, linkedinConsentAt: null, linkedinConsentVersion: null }),
        };
        if (existant) {
          const r = await tx.teamMember.updateMany({
            where: { id: existant.id, erasureRequestedAt: null, status: { not: "publie" } },
            data: donnees,
          });
          if (r.count !== 1) throw new Abandon("neutre");
        } else {
          const villeDuLieu = communeNom ?? null;
          const nouveauSlug = await premierSlugLibre(
            tx,
            racineSlugPage(v.commun.prenom, {
              ville: villeDuLieu,
              codeDepartement: lieu.departmentCode,
              afficherVille: true,
            }) ?? "collaborateur",
          );
          const cree = await tx.teamMember.create({
            data: { slug: nouveauSlug, category: invite.category, ...donnees, showOnMap: false },
            select: { id: true, slug: true },
          });
          memberId = cree.id;
          slug = cree.slug;
        }
      }
      await tx.teamQuestionnaireSubmission.create({
        data: {
          inviteId: invite.id,
          memberId,
          questionnaireVersion: invite.questionnaireVersion,
          answers: {
            ...v,
            attestation: { version: version.attestation.version, at: maintenant.toISOString() },
          },
          status: "recue",
          ipHash: hashIp(entree.ip),
          userAgent: hashUserAgent(entree.userAgent),
        },
      });

      // Preuve : une ligne par accord donné + l'attestation. Pas d'e-mail : la clé est celle de l'invitation.
      const personKey =
        invite.emailHash ??
        existant?.contactEmailHash ??
        createHash("sha256").update(`team-invite:${invite.id}`).digest("hex");
      const preuve = (c: { formRef: string; version: string }, action = "optin") => ({
        personKey,
        formRef: c.formRef,
        consentVersion: c.version,
        action,
        occurredAt: maintenant,
        ipHash: hashIp(entree.ip),
        userAgent: null,
      });
      await tx.consentEvent.createMany({
        data: [
          preuve(version.publication),
          ...(v.consentements.photo ? [preuve(version.photo)] : []),
          ...(v.consentements.linkedin ? [preuve(version.linkedin)] : []),
          // Case décochée alors qu'un accord existait : le retrait est tracé.
          ...(!publiee && existant?.photoConsentAt && !v.consentements.photo
            ? [preuve(version.photo, "optout")]
            : []),
          ...(!publiee && existant?.linkedinConsentAt && !v.consentements.linkedin
            ? [preuve(version.linkedin, "optout")]
            : []),
          preuve(version.attestation),
        ],
      });

      await tx.teamMemberEvent.create({
        data: {
          memberId,
          action: publiee ? "questionnaire_recu_sans_ecrasement" : "questionnaire_recu",
          actor: "questionnaire",
          details: {
            version: invite.questionnaireVersion,
            souhait_carte: v.commun.souhaitCarte,
            photo_jointe: entree.photo !== null,
            consentements: {
              publication: true,
              photo: v.consentements.photo,
              linkedin: v.consentements.linkedin,
            },
          },
        },
      });
      const photoARetirer =
        !publiee &&
        !v.consentements.photo &&
        existant !== null &&
        (existant.photoKind === "reelle" ||
          existant.photoStoragePath !== null ||
          existant.photoConsentAt !== null);
      return { memberId, slug, appliquee: !publiee, photoARetirer };
    });
  } catch (e) {
    if ((e as { code?: string } | null)?.code === "P2002") {
      return refus("invalide", "Un problème est survenu. Réessayez dans quelques minutes.");
    }
    if (e instanceof Abandon) {
      return e.message === "slug"
        ? refus("invalide", "Un problème est survenu. Réessayez dans quelques minutes.")
        : refus("neutre", MESSAGE_NEUTRE);
    }
    throw e;
  }

  // 6. Photo, après la transaction. Une fiche déjà publiée garde sa photo jusqu'à la relecture.
  if (effet.photoARetirer) {
    await retirerPhotoCollaborateur({ memberId: effet.memberId, acteur: "questionnaire" }).catch(
      () => undefined,
    );
  }
  let photo: "aucune" | "deposee" | "non-appliquee" | "echec" = "aucune";
  if (entree.photo !== null) {
    if (!effet.appliquee) {
      photo = "non-appliquee";
    } else {
      const r = await deposerPhotoCollaborateur({
        memberId: effet.memberId,
        octets: entree.photo,
        acteur: "questionnaire",
      }).catch(() => ({ ok: false as const, erreur: "" }));
      photo = r.ok ? "deposee" : "echec";
      if (!r.ok) {
        // L'invitation est consommée : la trace permet à l'équipe de recontacter la personne.
        await prisma.teamMemberEvent
          .create({
            data: {
              memberId: effet.memberId,
              action: "photo_questionnaire_echec",
              actor: "questionnaire",
            },
          })
          .catch(() => undefined);
      }
    }
  }
  // Alerte existante « une page attend la relecture » : prénom seul, jamais bloquante.
  if (effet.appliquee) {
    await alerterPageEquipeAttendRelecture({
      memberId: effet.memberId,
      prenom: v.commun.prenom,
      nom: "",
    }).catch(() => undefined);
  }
  revalidatePath("/fr/equipe");
  return { ok: true, photo };
}
