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
 * Pas d'avenant : l'accord à la clause est la case OBLIGATOIRE de la demande, quelle que soit la version du contrat
 * signé (2.8 compris). Le dossier doit être signé (contresigné), non restreint, non retiré du réseau.
 *
 * Preuve d'accord : formulaire/version `team-publication-apporteur-v1` (`CONSENTEMENT_PAGE_EQUIPE`), horodatée.
 *
 * Journaux : ni lien d'espace, ni jeton, ni e-mail, ni contenu. Les limites de débit portent sur des EMPREINTES.
 */
import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { demanderAmelioration } from "@/server/equipe/textes/demander";
import { ecrireTextesOrigine } from "@/server/equipe/textes/ecrire";
import { checkRateLimit } from "@/lib/rate-limit";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp, hashUserAgent } from "@/lib/security/ip-hash";
import {
  TEAM_CONSENT_VERSION_COURANTE,
  controlerGroupesV2,
  schemaReponse,
} from "@/lib/equipe/donnees";
import { aEteEnLigne, noterRedirection } from "@/lib/equipe/redirections";
import { racineSlugPage, textesLibresContiennentFamille } from "@/lib/equipe/regles";
import { prenomAvecMajuscule } from "./page-provisoire-regles";
import {
  Abandon,
  PHOTO_QUESTIONNAIRE_MAX_OCTETS,
  premierSlugLibre,
  resoudreLieu,
  type Tx,
} from "@/server/equipe/questionnaire/questionnaire";
import {
  deposerPhotoCollaborateur,
  traiterPhoto,
  type AvertissementPhoto,
} from "@/server/equipe/photo-collaborateur";

import { lireDossierParLien } from "./donnees";
import { alerterPageEquipeAttendRelecture } from "./alerte-telegram";
import {
  CLAUSE_PAGE_EQUIPE,
  ACCORD_PAGE_V2,
  CONSENTEMENT_PAGE_EQUIPE,
  CONSENTEMENT_PAGE_EQUIPE_V2,
  accordPageEquipeRecevable,
  peutDemanderSaPage,
  prenomPourLaPage,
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
  /** Version de l'accord : « v1 » (défaut, clause du contrat) ou « v2 » (accord autonome). */
  readonly versionAccord?: "v1" | "v2";
  /** Questionnaire de la réponse : « v1 » (défaut) ou « v2 » (« Ma page » v2). */
  readonly questionnaire?: "v1" | "v2";
  /** Statut de la fiche après l'envoi : « a_valider » (défaut) ou « en_apercu » (la personne relit sa page). */
  readonly statutApresEnvoi?: "a_valider" | "en_apercu";
  readonly ip: string;
  readonly userAgent: string | null;
}

export type MotifRefusPage =
  "indisponible" | "limite" | "accord" | "prenom" | "invalide" | "photo" | "erreur";

export type ResultatDemandePage =
  | {
      readonly ok: true;
      readonly photo: "aucune" | "deposee" | "non-appliquee" | "echec";
      /** Identifiant de la fiche écrite ou retrouvée. */
      readonly memberId: string;
      /** Faux : fiche déjà publiée, rien n'a été modifié (aucune relecture à promettre). */
      readonly appliquee: boolean;
      /** Avertissements sur la photo reçue (« petite », « floue ») : jamais bloquants. */
      readonly avertissementsPhoto: readonly AvertissementPhoto[];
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
  publishedAt: true,
  /** Page provisoire en ligne : l'adresse est figée (D4), « Ma page » ne la recalcule plus. */
  provisoireEnLigneAt: true,
  /** Trace d'une page provisoire déjà mise en ligne, gardée après son retrait. */
  provisoireGabarit: true,
  afficherVille: true,
  citySlug: true,
  departmentCode: true,
  locationLabel: true,
  latitude: true,
  longitude: true,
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

export async function demanderMaPage(entree: DemandePage): Promise<ResultatDemandePage> {
  // 1. Le lien de l'espace, puis l'éligibilité. Un seul message pour tout refus.
  const dossier = await lireDossierParLien(entree.apporteurId, entree.jeton);
  if (!dossier) return refus("indisponible", MESSAGE_PAGE_INDISPONIBLE);
  const retire = (await retraitDe(dossier.id)) !== null;
  if (
    !peutDemanderSaPage({
      statut: dossier.statut,
      restreint: dossier.restreint === true,
      retireDuReseau: retire,
    })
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
  const v2 = entree.versionAccord === "v2";
  if (!accordPageEquipeRecevable(entree.accord)) {
    return refus(
      "accord",
      v2
        ? "Cochez la case pour donner votre accord de publication."
        : "Cochez la case pour confirmer la clause « Ma page dans l'équipe ».",
    );
  }
  const questionnaire = entree.questionnaire ?? QUESTIONNAIRE_APPORTEUR;
  const questionnaireV2 = questionnaire === "v2";
  const schema = questionnaireV2
    ? schemaReponse("apporteur", "v2")
    : schemaReponse("apporteur", QUESTIONNAIRE_APPORTEUR);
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
  // Forme commune aux deux versions : la v2 n'a pas `apport` (elle porte `presenteeComme`).
  const v = parse.data as {
    commun: {
      prenom: string;
      lieu: string;
      intitule: string;
      presentation: string;
      langues: string[];
      apport?: string;
      presenteeComme?: string;
    };
    categorie: Record<string, string | undefined>;
  };
  if (questionnaireV2 && controlerGroupesV2(v.categorie).length > 0) {
    return refus(
      "invalide",
      "Certaines réponses sont incomplètes ou invalides. Vérifiez le formulaire.",
    );
  }
  const prenom = prenomPourLaPage(v.commun.prenom, `${dossier.prenom} ${dossier.nom}`);
  if (!prenom.ok) {
    return refus("prenom", "Indiquez votre prénom seulement, sans votre nom de famille.");
  }
  // E3 : aucun texte libre ne porte le nom de famille du dossier (le prénom est contrôlé ci-dessus). Le message
  // ne cite jamais le nom.
  const textesLibres = [
    v.commun.presentation,
    v.commun.intitule,
    v.commun.apport,
    v.commun.presenteeComme,
    ...Object.values(v.categorie),
  ];
  if (
    textesLibresContiennentFamille(textesLibres, dossier.prenom, `${dossier.prenom} ${dossier.nom}`)
  ) {
    return refus(
      "prenom",
      "Votre nom de famille ne doit pas figurer dans vos textes : la page se présente à votre prénom seulement.",
    );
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
  let avertissementsPhoto: readonly AvertissementPhoto[] = [];
  if (entree.photo !== null) {
    if (entree.photo.length > PHOTO_QUESTIONNAIRE_MAX_OCTETS) {
      return refus("photo", "La photo dépasse 5 Mo.");
    }
    const t = await traiterPhoto(entree.photo);
    if (!t.ok) return refus("photo", t.erreur);
    avertissementsPhoto = t.avertissements;
  }

  // 4. Effet : une seule transaction.
  const maintenant = new Date();
  const accord = v2 ? CONSENTEMENT_PAGE_EQUIPE_V2 : CONSENTEMENT_PAGE_EQUIPE;
  const versionClause = v2 ? ACCORD_PAGE_V2.version : CLAUSE_PAGE_EQUIPE.version;
  const versionPhoto = TEAM_CONSENT_VERSION_COURANTE.photo;
  const emailHash = hashEmailForLookup(dossier.email);
  const personKey =
    emailHash ?? createHash("sha256").update(`apporteur-page:${dossier.id}`).digest("hex");
  const avecPhoto = entree.photo !== null;
  const statutApresEnvoi = entree.statutApresEnvoi ?? "a_valider";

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

      // Les agents préparent la page : une nouvelle soumission attend la fin de leur passage.
      if (existant?.status === "en_preparation") throw new Abandon("en_preparation");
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
        const { communeNom, departementAPreciser, ...lieuSaisi } = await resoudreLieu(
          t,
          v.commun.lieu,
        );
        // E : commune ambiguë dans « Ma page » : tant que la fiche est une page générique en ligne, elle garde son
        // ancien département (et son point) ; la saisie ambiguë n'efface rien (« département à préciser » reste signalé).
        const gardeLeLieu = !!existant?.provisoireEnLigneAt && departementAPreciser === true;
        const lieu = gardeLeLieu
          ? {
              citySlug: existant!.citySlug,
              departmentCode: existant!.departmentCode,
              locationLabel: existant!.locationLabel,
              latitude: existant!.latitude,
              longitude: existant!.longitude,
            }
          : lieuSaisi;
        const donnees = {
          status: statutApresEnvoi,
          firstName: prenomAvecMajuscule(prenom.prenom),
          jobTitle: v.commun.intitule,
          bioMd: v.commun.presentation,
          languages: v.commun.langues,
          categoryAnswers: {
            ...(questionnaireV2
              ? { commun: { presenteeComme: v.commun.presenteeComme }, categorie: v.categorie }
              : { commun: { apport: v.commun.apport }, categorie: v.categorie }),
            // Remonté à la console « À valider » (bandeau « Département à préciser »), sans colonne nouvelle.
            ...(departementAPreciser ? { lieu: { departementAPreciser: true } } : {}),
          },
          questionnaireVersion: questionnaire,
          ...lieu,
          afficherVille: entree.afficherVille === true,
          apporteurReseauId: dossier.id,
          contactEmailEnc: encryptPii(dossier.email),
          contactEmailHash: emailHash,
          publicationConsentAt: maintenant,
          publicationConsentVersion: accord.version,
          pageClauseAccordAt: maintenant,
          pageClauseAccordVersion: versionClause,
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
          // B1 : tant que la page n'a JAMAIS été en ligne, l'adresse suit la case « Afficher ma ville » de la
          // dernière demande (coché puis décoché ⇒ plus de ville dans l'URL). Une adresse déjà publiée est figée
          // (D9/D10 : redirections). L'adresse actuelle est gardée si elle est déjà la bonne (racine ou racine-N).
          // Une page provisoire déjà en ligne fige l'adresse dès sa mise en ligne (D4) : elle est partagée depuis
          // le premier jour, la changer la mettrait en 404.
          if (existant.publishedAt === null && !existant.provisoireEnLigneAt) {
            const racine =
              racineSlugPage(prenom.prenom, {
                ville: communeNom ?? null,
                codeDepartement: lieu.departmentCode,
                afficherVille: entree.afficherVille === true,
              }) ?? "collaborateur";
            const dejaBonne =
              existant.slug === racine ||
              (existant.slug.startsWith(`${racine}-`) &&
                /^\d+$/.test(existant.slug.slice(racine.length + 1)));
            if (!dejaBonne) {
              Object.assign(donnees, { slug: await premierSlugLibre(t, racine) });
              // Page provisoire retirée puis redemandée sous une autre adresse : l'ancienne a été en ligne, elle garde
              // son renvoi 307 (un retrait antérieur à l'empreinte n'en avait pas noté).
              if (aEteEnLigne(existant)) await noterRedirection(t, existant.slug, "retrait");
            }
          }
          // D4 : la page provisoire est déjà partagée, mais la ville a été retirée depuis : l'adresse est recalculée
          // sans la ville et l'ancienne redirige (308, `previousSlugs`). Une adresse sans ville n'est jamais touchée.
          if (
            existant.publishedAt === null &&
            existant.provisoireEnLigneAt &&
            existant.afficherVille &&
            entree.afficherVille !== true
          ) {
            const racine =
              racineSlugPage(prenom.prenom, {
                ville: null,
                codeDepartement: lieu.departmentCode,
                afficherVille: false,
              }) ?? "collaborateur";
            const nouveau = await premierSlugLibre(t, racine);
            if (nouveau !== existant.slug) {
              Object.assign(donnees, {
                slug: nouveau,
                previousSlugs: { push: existant.slug },
              });
            }
          }
          const r = await t.teamMember.updateMany({
            where: {
              id: existant.id,
              erasureRequestedAt: null,
              status: { notIn: ["publie", "en_preparation"] },
              // Une fiche retrouvée par l'empreinte ne doit pas être prise à un autre dossier entre-temps.
              OR: [{ apporteurReseauId: null }, { apporteurReseauId: dossier.id }],
            },
            data: donnees,
          });
          if (r.count !== 1) throw new Abandon("indisponible");
        } else {
          const villeDuLieu = communeNom ?? null;
          const nouveauSlug = await premierSlugLibre(
            t,
            racineSlugPage(prenom.prenom, {
              ville: villeDuLieu,
              codeDepartement: lieu.departmentCode,
              afficherVille: entree.afficherVille === true,
            }) ?? "collaborateur",
          );
          const cree = await t.teamMember.create({
            data: { slug: nouveauSlug, category: "apporteur", ...donnees, showOnMap: false },
            select: { id: true },
          });
          memberId = cree.id;
        }
      }
      // Textes d'origine, question par question (TXT-1), dans la MÊME transaction que la fiche. Seulement si la
      // demande est appliquée : une fiche déjà publiée ne change pas. Les non-textes (langues…) sont ignorés par TXT-1.
      if (questionnaireV2 && !publiee) {
        const plat: Record<string, string> = {};
        for (const [cle, valeur] of Object.entries({ ...v.commun, ...v.categorie })) {
          if (typeof valeur === "string") plat[cle] = valeur;
        }
        await ecrireTextesOrigine(tx, memberId, plat);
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
          questionnaireVersion: questionnaire,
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
          questionnaireVersion: questionnaire,
          answers: {
            ...v,
            clause: { version: versionClause, at: maintenant.toISOString() },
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
            version: questionnaire,
            photo_jointe: avecPhoto,
            clause: versionClause,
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
      if (e.message === "en_preparation") {
        return refus(
          "indisponible",
          "Votre page est en cours de préparation : vous pourrez la modifier dans un instant.",
        );
      }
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

  // 5 bis. Amélioration automatique des textes (RED-1c) : APRÈS la transaction, sans jamais bloquer l'envoi.
  // La fiche reste « en_apercu » ; l'alerte à Will part au clic « C'est bon pour moi », pas ici.
  if (questionnaireV2 && effet.appliquee) {
    await demanderAmelioration({
      memberId: effet.memberId,
      origine: "envoi_reponses",
      demandePar: "personne",
    }).catch(() => undefined);
  }

  // 6. Alerte « Apporteurs » : prénom + initiale seulement ; fail-soft, jamais bloquante.
  // Seulement si la demande a été appliquée : une fiche déjà publiée n'attend aucune relecture.
  // Et seulement si la photo n'a pas échoué : la fiche est alors revenue en arrière, rien à relire.
  // En v2 la fiche est « en_apercu » : l'alerte part plus tard, au clic « C'est bon pour moi ».
  if (effet.appliquee && photo !== "echec" && statutApresEnvoi === "a_valider") {
    await alerterPageEquipeAttendRelecture({
      memberId: effet.memberId,
      prenom: dossier.prenom,
      nom: dossier.nom,
    }).catch(() => undefined);
  }

  return {
    ok: true,
    photo,
    memberId: effet.memberId,
    appliquee: effet.appliquee,
    avertissementsPhoto,
  };
}
