import "server-only";

/**
 * Lot 39, PR 3 — « Demander ma page » depuis l'espace de l'apporteur : le SERVEUR.
 *
 * Écrit exactement ce qu'écrit `soumettreQuestionnaire` (fiche `a_valider` jamais publiée seule, réponse conservée,
 * un `ConsentEvent` par accord, journal sans donnée personnelle), avec trois différences :
 *  - l'identité vient du dossier (lien personnel de l'espace), pas d'un jeton de questionnaire ni de Turnstile ;
 *  - la case d'accord est OBLIGATOIRE : c'est la confirmation d'une clause du contrat ; elle couvre aussi la photo
 *    et jamais LinkedIn (aucun accord LinkedIn n'est proposé aux apporteurs) ;
 *  - la fiche est reliée au dossier (`apporteurReseauId`).
 *
 * ⛔ LA CLAUSE EST ÉTEINTE. `peutDemanderSaPage` lit `CLAUSE_PAGE_EQUIPE_EN_VIGUEUR` (faux) : tant que l'avenant 2.9
 * n'existe pas, AUCUNE page n'est demandable en production. Ce module ne contourne jamais ce drapeau ; seul le
 * second argument de `demanderMaPage` peut le lever, et SEULEMENT quand `NODE_ENV === "test"` : hors tests il est
 * ignoré, donc un appel public ne peut jamais éteindre le verrou.
 *
 * Preuve d'accord : formulaire/version `team-publication-apporteur-v1` (`CONSENTEMENT_PAGE_EQUIPE`), horodatée.
 *
 * Journaux : ni lien d'espace, ni jeton, ni e-mail, ni contenu. Les limites de débit portent sur des EMPREINTES.
 */
import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp, hashUserAgent } from "@/lib/security/ip-hash";
import { TEAM_CONSENT_VERSION_COURANTE, schemaReponse } from "@/lib/equipe/donnees";
import { baseSlug } from "@/lib/equipe/console/schemas";
import {
  Abandon,
  PHOTO_QUESTIONNAIRE_MAX_OCTETS,
  premierSlugLibre,
  resoudreLieu,
  type Tx,
} from "@/server/equipe/questionnaire/questionnaire";
import { deposerPhotoCollaborateur, traiterPhoto } from "@/server/equipe/photo-collaborateur";

import { lireDossierParLien } from "./donnees";
import { alerterPageEquipeAttendRelecture } from "./alerte-telegram";
import {
  CLAUSE_PAGE_EQUIPE,
  CLAUSE_PAGE_EQUIPE_EN_VIGUEUR,
  CONSENTEMENT_PAGE_EQUIPE,
  accordPageEquipeRecevable,
  peutDemanderSaPage,
  prenomPourLaPage,
  versionContratEffective,
} from "./page-equipe-regles";
import { retraitDe } from "./retrait";

const IP_PAR_HEURE = 10;
const DEMANDES_PAR_HEURE = 6;
/** Anti double clic : une seule demande à la fois par apporteur. */
const FENETRE_DOUBLE_CLIC_SEC = 15;
const HEURE = 3600;
const QUESTIONNAIRE_APPORTEUR = "v1";
export const SOURCE_ESPACE_APPORTEUR = "espace_apporteur";
const ACTEUR = "espace_apporteur";

export interface DemandePage {
  readonly apporteurId: string;
  readonly jeton: string;
  /** Objet brut `{ commun, categorie }` : validé ici. Les accords sont posés par le serveur, jamais crus. */
  readonly reponse: unknown;
  /** La case obligatoire (clause du contrat). Seul le booléen `true` vaut accord. */
  readonly accord: unknown;
  readonly photo: Buffer | null;
  /** Ville affichée seulement si l'apporteur la choisit ; sinon le département. */
  readonly afficherVille?: boolean;
  readonly ip: string;
  readonly userAgent: string | null;
}

export type MotifRefusPage =
  "indisponible" | "limite" | "accord" | "prenom" | "invalide" | "photo" | "erreur";

export type ResultatDemandePage =
  | {
      readonly ok: true;
      readonly photo: "aucune" | "deposee" | "non-appliquee" | "echec";
      /** Faux : fiche déjà publiée, rien n'a été modifié (aucune relecture à promettre). */
      readonly appliquee: boolean;
    }
  | { readonly ok: false; readonly motif: MotifRefusPage; readonly message: string };

const refus = (motif: MotifRefusPage, message: string): ResultatDemandePage => ({
  ok: false,
  motif,
  message,
});

/** UN message pour tout ce qui ne dépend pas de la personne : lien faux, contrat non signé, résilié, retiré, clause éteinte. */
export const MESSAGE_PAGE_INDISPONIBLE =
  "Cette demande n'est pas disponible pour le moment. Si vous pensez qu'il s'agit d'une erreur, écrivez-nous depuis votre espace.";

/** Ce que la fiche existante porte, lu dans la transaction. */
const SELECTION_EXISTANT = {
  id: true,
  slug: true,
  status: true,
  category: true,
  erasureRequestedAt: true,
  withdrawnAt: true,
  photoConsentAt: true,
  photoEtat: true,
  photoKind: true,
  photoStoragePath: true,
  // Pour revenir en arrière si le dépôt de la photo échoue.
  photoValideeAt: true,
  photoValideeParAdminId: true,
  photoRefusMotif: true,
  photoConsentVersion: true,
  contactEmailHash: true,
  apporteurReseauId: true,
} as const;

/** Les versions du contrat lues en base : signature (`version`) et avenant ENREGISTRÉ (`versionCible`). */
export async function versionDuContrat(apporteurId: string): Promise<string> {
  const [a, avenant] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    }),
    prisma.apporteurAvenant.findFirst({
      where: { apporteurId, statut: "enregistre" },
      orderBy: { enregistreAt: "desc" },
      select: { versionCible: true },
    }),
  ]);
  const sig = a?.signatureApporteur;
  const versionSignature =
    sig && typeof sig === "object" && !Array.isArray(sig) && Object.hasOwn(sig, "version")
      ? (sig as { version?: unknown }).version
      : undefined;
  return versionContratEffective(
    typeof versionSignature === "string" ? versionSignature : null,
    avenant?.versionCible ?? null,
  );
}

export async function demanderMaPage(
  entree: DemandePage,
  options: { readonly clauseEnVigueur?: boolean } = {},
): Promise<ResultatDemandePage> {
  // Le verrou ne se lève que sous Vitest ; partout ailleurs l'option est ignorée.
  const clause =
    process.env.NODE_ENV === "test"
      ? (options.clauseEnVigueur ?? CLAUSE_PAGE_EQUIPE_EN_VIGUEUR)
      : CLAUSE_PAGE_EQUIPE_EN_VIGUEUR;

  // 1. Le lien de l'espace, puis l'éligibilité. Un seul message pour tout refus.
  const dossier = await lireDossierParLien(entree.apporteurId, entree.jeton);
  if (!dossier) return refus("indisponible", MESSAGE_PAGE_INDISPONIBLE);
  const retire = (await retraitDe(dossier.id)) !== null;
  const versionContrat = await versionDuContrat(dossier.id);
  if (
    !peutDemanderSaPage(
      {
        statut: dossier.statut,
        versionContrat,
        restreint: dossier.restreint === true,
        retireDuReseau: retire,
      },
      clause,
    )
  ) {
    return refus("indisponible", MESSAGE_PAGE_INDISPONIBLE);
  }

  // 2. Limite par IP d'abord (empreinte, jamais l'adresse en clair). Les limites par apporteur et anti double clic
  // viennent APRÈS la validation : une demande invalide (case oubliée…) ne doit pas consommer le créneau.
  // Sans empreinte (adresse absente ou illisible), on n'invente pas une clé commune « inconnue » : elle ferait
  // partager une même limite à tous les inconnus. Seule la limite par apporteur s'applique alors.
  const empreinteIp = hashIp(entree.ip);
  if (empreinteIp) {
    const parIp = await checkRateLimit(`apporteur-page-equipe:ip:${empreinteIp}`, {
      limit: IP_PAR_HEURE,
      windowSec: HEURE,
    });
    if (!parIp.allowed) return refus("limite", "Trop de tentatives. Réessayez dans une heure.");
  }

  // 3. Validation stricte, avant tout effet.
  if (!accordPageEquipeRecevable(entree.accord)) {
    return refus("accord", "Cochez la case pour confirmer la clause « Ma page dans l'équipe ».");
  }
  const schema = schemaReponse("apporteur", QUESTIONNAIRE_APPORTEUR);
  if (!schema) return refus("erreur", MESSAGE_PAGE_INDISPONIBLE);
  const brut =
    entree.reponse && typeof entree.reponse === "object" && !Array.isArray(entree.reponse)
      ? (entree.reponse as Record<string, unknown>)
      : {};
  // Les accords sont posés ICI : la case unique couvre publication et photo ; jamais LinkedIn.
  const parse = schema.safeParse({
    ...brut,
    consentements: { publication: true, photo: entree.photo !== null, linkedin: false },
  });
  if (!parse.success) {
    return refus(
      "invalide",
      "Certaines réponses sont incomplètes ou invalides. Vérifiez le formulaire.",
    );
  }
  const v = parse.data;
  const prenom = prenomPourLaPage(v.commun.prenom, `${dossier.prenom} ${dossier.nom}`);
  if (!prenom.ok) {
    return refus("prenom", "Indiquez votre prénom seulement, sans votre nom de famille.");
  }
  // Limites par apporteur et anti double clic : après la validation, avant tout effet.
  const parApporteur = await checkRateLimit(`apporteur-page-equipe:id:${dossier.id}`, {
    limit: DEMANDES_PAR_HEURE,
    windowSec: HEURE,
    surPanne: "refuser",
  });
  if (!parApporteur.allowed) {
    return refus("limite", "Trop de tentatives. Réessayez dans une heure.");
  }
  const simultane = await checkRateLimit(`apporteur-page-equipe:clic:${dossier.id}`, {
    limit: 1,
    windowSec: FENETRE_DOUBLE_CLIC_SEC,
    surPanne: "refuser",
  });
  if (!simultane.allowed) {
    return refus("limite", "Votre demande est déjà en cours d'envoi. Patientez un instant.");
  }
  if (entree.photo !== null) {
    if (entree.photo.length > PHOTO_QUESTIONNAIRE_MAX_OCTETS) {
      return refus("photo", "La photo dépasse 5 Mo.");
    }
    const t = await traiterPhoto(entree.photo);
    if (!t.ok) return refus("photo", t.erreur);
  }

  // 4. Effet : une seule transaction.
  const maintenant = new Date();
  const accord = CONSENTEMENT_PAGE_EQUIPE;
  const versionPhoto = TEAM_CONSENT_VERSION_COURANTE.photo;
  const emailHash = hashEmailForLookup(dossier.email);
  const personKey =
    emailHash ?? createHash("sha256").update(`apporteur-page:${dossier.id}`).digest("hex");
  const avecPhoto = entree.photo !== null;

  const transaction = () =>
    prisma.$transaction(async (tx) => {
      const t = tx as unknown as Tx;
      // Par lien d'abord ; sinon la fiche née de l'ancien lien e-mail (même adresse, pas encore reliée).
      let existant = await t.teamMember.findUnique({
        where: { apporteurReseauId: dossier.id },
        select: SELECTION_EXISTANT,
      });
      if (!existant && emailHash) {
        existant = await t.teamMember.findFirst({
          where: { contactEmailHash: emailHash, category: "apporteur", apporteurReseauId: null },
          select: SELECTION_EXISTANT,
        });
      }
      if (existant && (existant.erasureRequestedAt !== null || existant.category !== "apporteur")) {
        throw new Abandon("indisponible");
      }

      // La photo est OBLIGATOIRE : sans photo envoyée, il faut que la fiche en ait déjà une.
      // Photo refusée ou fiche retirée : une nouvelle photo est exigée, le serveur ne s'en remet pas à l'écran.
      if (
        !avecPhoto &&
        (!existant?.photoStoragePath ||
          existant.photoRefusMotif ||
          existant.withdrawnAt ||
          existant.status === "retire")
      ) {
        throw new Abandon("photo");
      }

      const publiee = existant?.status === "publie";
      let memberId = existant?.id ?? "";
      // Fiche déjà publiée retrouvée par l'empreinte de l'adresse, pas encore reliée : on la relie, sans toucher
      // au contenu (le `where` garde la jointure atomique : un lien posé entre-temps n'est jamais écrasé).
      if (existant && publiee && existant.apporteurReseauId === null) {
        const lien = await t.teamMember.updateMany({
          where: { id: existant.id, apporteurReseauId: null },
          data: { apporteurReseauId: dossier.id },
        });
        if (lien.count !== 1) throw new Abandon("indisponible");
      }
      if (!existant || !publiee) {
        const lieu = await resoudreLieu(t, v.commun.lieu);
        const donnees = {
          status: "a_valider",
          firstName: prenom.prenom,
          jobTitle: v.commun.intitule,
          bioMd: v.commun.presentation,
          languages: v.commun.langues,
          categoryAnswers: { commun: { apport: v.commun.apport }, categorie: v.categorie },
          questionnaireVersion: QUESTIONNAIRE_APPORTEUR,
          ...lieu,
          afficherVille: entree.afficherVille === true,
          apporteurReseauId: dossier.id,
          contactEmailEnc: encryptPii(dossier.email),
          contactEmailHash: emailHash,
          publicationConsentAt: maintenant,
          publicationConsentVersion: accord.version,
          pageClauseAccordAt: maintenant,
          pageClauseAccordVersion: CLAUSE_PAGE_EQUIPE.version,
          consentSource: SOURCE_ESPACE_APPORTEUR,
          // Jamais de LinkedIn pour un apporteur.
          linkedinUrl: null,
          linkedinConsentAt: null,
          linkedinConsentVersion: null,
          // Une page redemandée après un retrait repart de zéro.
          withdrawnAt: null,
          withdrawnBy: null,
          effacementPrevuAt: null,
          ...(avecPhoto
            ? {
                photoConsentAt: maintenant,
                photoConsentVersion: versionPhoto.version,
                photoEtat: "a_valider",
                photoValideeAt: null,
                photoValideeParAdminId: null,
                photoRefusMotif: null,
              }
            : {}),
        };
        if (existant) {
          const r = await t.teamMember.updateMany({
            where: {
              id: existant.id,
              erasureRequestedAt: null,
              status: { not: "publie" },
              // Une fiche retrouvée par l'empreinte ne doit pas être prise à un autre dossier entre-temps.
              OR: [{ apporteurReseauId: null }, { apporteurReseauId: dossier.id }],
            },
            data: donnees,
          });
          if (r.count !== 1) throw new Abandon("indisponible");
        } else {
          const nouveauSlug = await premierSlugLibre(t, baseSlug([prenom.prenom]), "apporteur");
          const cree = await t.teamMember.create({
            data: { slug: nouveauSlug, category: "apporteur", ...donnees, showOnMap: false },
            select: { id: true },
          });
          memberId = cree.id;
        }
      }
      // Plus de double chemin : l'invitation e-mail encore active pour la même adresse est révoquée (plan, PR 3, §5).
      if (emailHash) {
        await t.teamQuestionnaireInvite.updateMany({
          where: { emailHash, category: "apporteur", usedAt: null, revokedAt: null },
          data: { revokedAt: maintenant },
        });
      }
      // `inviteId` est obligatoire sur une réponse : une ligne d'invitation « déjà utilisée », sans jeton
      // (empreinte aléatoire jamais communiquée), porte la trace de la demande faite depuis l'espace.
      const trace = await t.teamQuestionnaireInvite.create({
        data: {
          memberId,
          category: "apporteur",
          questionnaireVersion: QUESTIONNAIRE_APPORTEUR,
          tokenHash: createHash("sha256").update(randomBytes(32)).digest("hex"),
          emailHash,
          expiresAt: maintenant,
          usedAt: maintenant,
          createdByAdminId: ACTEUR,
          source: SOURCE_ESPACE_APPORTEUR,
        },
        select: { id: true },
      });
      await t.teamQuestionnaireSubmission.create({
        data: {
          inviteId: trace.id,
          memberId,
          questionnaireVersion: QUESTIONNAIRE_APPORTEUR,
          answers: {
            ...v,
            clause: { version: CLAUSE_PAGE_EQUIPE.version, at: maintenant.toISOString() },
          },
          status: "recue",
          ipHash: hashIp(entree.ip),
          userAgent: hashUserAgent(entree.userAgent),
        },
      });
      await t.consentEvent.createMany({
        data: [
          {
            personKey,
            formRef: accord.formRef,
            consentVersion: accord.version,
            action: "optin",
            occurredAt: maintenant,
            ipHash: hashIp(entree.ip),
            userAgent: null,
          },
          // Fiche déjà publiée : la photo n'est pas appliquée, donc aucun accord photo n'est tracé.
          ...(avecPhoto && !publiee
            ? [
                {
                  personKey,
                  formRef: versionPhoto.formRef,
                  consentVersion: versionPhoto.version,
                  action: "optin",
                  occurredAt: maintenant,
                  ipHash: hashIp(entree.ip),
                  userAgent: null,
                },
              ]
            : []),
        ],
      });
      await t.teamMemberEvent.create({
        data: {
          memberId,
          action: publiee ? "page_apporteur_recue_sans_ecrasement" : "page_apporteur_recue",
          actor: ACTEUR,
          // Aucun contenu, aucun nom, aucune adresse : des faits.
          details: {
            version: QUESTIONNAIRE_APPORTEUR,
            photo_jointe: avecPhoto,
            clause: CLAUSE_PAGE_EQUIPE.version,
            accord: accord.version,
          },
        },
      });
      return {
        memberId,
        appliquee: !publiee,
        photoEtatAvant: existant?.photoEtat ?? "aucune",
        photoConsentAvant: existant?.photoConsentAt ?? null,
        photoAvant: {
          photoValideeAt: existant?.photoValideeAt ?? null,
          photoValideeParAdminId: existant?.photoValideeParAdminId ?? null,
          photoRefusMotif: existant?.photoRefusMotif ?? null,
          photoConsentVersion: existant?.photoConsentVersion ?? null,
        },
        personKey,
      };
    });

  let effet: {
    memberId: string;
    appliquee: boolean;
    photoEtatAvant: string;
    photoConsentAvant: Date | null;
    photoAvant: {
      photoValideeAt: Date | null;
      photoValideeParAdminId: string | null;
      photoRefusMotif: string | null;
      photoConsentVersion: string | null;
    };
    personKey: string;
  };
  try {
    try {
      effet = await transaction();
    } catch (e) {
      // Double clic qui a franchi la fenêtre : la fiche vient d'être créée par l'autre appel (unicité du lien).
      if ((e as { code?: string } | null)?.code !== "P2002") throw e;
      effet = await transaction();
    }
  } catch (e) {
    if (e instanceof Abandon) {
      return e.message === "photo"
        ? refus("photo", "Ajoutez votre photo : elle est nécessaire pour votre page.")
        : refus("indisponible", MESSAGE_PAGE_INDISPONIBLE);
    }
    if ((e as { code?: string } | null)?.code === "P2002") {
      return refus("erreur", "Un problème est survenu. Réessayez dans quelques minutes.");
    }
    throw e;
  }

  // 5. Photo, après la transaction (original privé, variantes non servies tant que rien n'est publié ET validé).
  let photo: "aucune" | "deposee" | "non-appliquee" | "echec" = "aucune";
  if (entree.photo !== null) {
    if (!effet.appliquee) {
      photo = "non-appliquee";
    } else {
      const r = await deposerPhotoCollaborateur({
        memberId: effet.memberId,
        octets: entree.photo,
        acteur: ACTEUR,
      }).catch(() => ({ ok: false as const, erreur: "" }));
      photo = r.ok ? "deposee" : "echec";
      if (!r.ok) {
        // Le dépôt a échoué : la fiche ne doit pas rester « photo à valider » avec un accord photo sans fichier.
        await prisma.teamMember
          .updateMany({
            where: { id: effet.memberId, status: { not: "publie" } },
            data: {
              photoEtat: effet.photoEtatAvant,
              photoConsentAt: effet.photoConsentAvant,
              ...effet.photoAvant,
            },
          })
          .catch(() => undefined);
        // L'accord photo tracé dans la transaction n'a plus d'objet : on le note comme retiré.
        await prisma.consentEvent
          .create({
            data: {
              personKey: effet.personKey,
              formRef: versionPhoto.formRef,
              consentVersion: versionPhoto.version,
              action: "optout",
              occurredAt: new Date(),
              ipHash: hashIp(entree.ip),
              userAgent: null,
            },
          })
          .catch(() => undefined);
        await prisma.teamMemberEvent
          .create({
            data: { memberId: effet.memberId, action: "photo_apporteur_echec", actor: ACTEUR },
          })
          .catch(() => undefined);
      }
    }
  }

  // 6. Alerte « Apporteurs » : prénom + initiale seulement ; fail-soft, jamais bloquante.
  // Seulement si la demande a été appliquée : une fiche déjà publiée n'attend aucune relecture.
  // Et seulement si la photo n'a pas échoué : la fiche est alors revenue en arrière, rien à relire.
  if (effet.appliquee && photo !== "echec") {
    await alerterPageEquipeAttendRelecture({
      memberId: effet.memberId,
      prenom: dossier.prenom,
      nom: dossier.nom,
    }).catch(() => undefined);
  }

  return { ok: true, photo, appliquee: effet.appliquee };
}
