// Server Action candidature à une offre d'emploi (multipart + upload CV).
// Calquée sur submitUnifiedContactAction pour rate-limit/honeypot/Turnstile/
// encryptPii/notify/email, mais gère un FICHIER (CV) — net-neuf (aucun upload
// dans les forms existants). Stockage disque dédié (cv-storage), hors web-root.

"use server";

import { z } from "zod";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { getClientIp } from "@/lib/client-ip";
import { cleDeComptage } from "@/lib/client-ip-core";
import { placePourFichiersNonVerifies } from "@/server/careers/volume-non-verifie";
import { parseLocale } from "@/lib/schemas/locale";
// La provenance est LUE, jamais demandée : le cookie est posé par le proxy au
// premier clic, avant tout formulaire. Ajouter un champ « comment nous
// avez-vous connus ? » aurait produit une seconde vérité, divergente et
// facultative — celle du tunnel commercial diverge déjà de ses UTM, et c'est
// justement l'écart qu'on veut pouvoir lire plutôt que subir.
import { readUtmCookie, UTM_COOKIE_NAME } from "@/lib/utm";
import { provenanceDepuisLeTunnel } from "@/lib/careers/provenance";
import { notify } from "@/server/notifications";
import { isVideoFamilyOffer, isVideoFreelanceOffer } from "@/lib/careers/video-editor-offer";
import { lienComplement } from "@/features/job-application/complement";
import { identiteDeLEnvoi } from "@/features/job-application/identite-envoi";
import {
  collectAnswers,
  labeledAnswers,
  missingRequired,
  parseScreeningQuestions,
  prixInvalides,
} from "@/lib/careers/screening-answers";
import { CONSENT_FORM_REFS, recordConsentEvent } from "@/lib/consents";
import { enqueueEmail } from "@/server/queue/queues";
import { adminPath } from "@/lib/admin-path";
import {
  deleteCv,
  storeCv,
  CV_MAX_BYTES,
  CV_ALLOWED_EXTENSIONS,
  CV_ALLOWED_MIME,
} from "@/server/careers/cv-storage";
import type { Prisma } from "../../../prisma/generated/client";
import { lireLeurre } from "@/lib/security/nom-du-leurre";
import { MESSAGE_NON_GARDE, retenirEnvoiPiege } from "@/server/securite/envois-pieges";
import { estCandidatureFormateurFreelance } from "@/lib/careers/formateur-freelance";
import { CATEGORIE_TUNNEL } from "@/server/careers/reponse-poste-pourvu";
import { estOffreIntervenant } from "@/lib/careers/etapes-intervenant";
import {
  decisionsDuDepot,
  lireChampsFormateurFreelance,
} from "@/lib/careers/formulaire-formateur-freelance";
import {
  lireEtatsEntree,
  lireEtatsFormateurs,
} from "@/server/qualiopi/formateurs-independants/etats-entree";
import { lienSuppressionCandidature } from "@/server/careers/lien-suppression-candidature";
import { consignerEvenement } from "@/features/admin-job-applications/journal";
import {
  EVENEMENT_MARQUE,
  MARQUE_ANTISPAM,
  RESUME_ANTISPAM_NON_VERIFIE,
  resumeFichiersEcartes,
} from "@/lib/careers/antispam-non-verifie";

/**
 * Version v2 (lot L4) — FERME, décidée au plan §2.3. Elle recouvre DEUX textes
 * affichés ensemble : la case obligatoire (étude de la candidature) et la case
 * optionnelle, décochée par défaut (conservation en vivier 2 ans).
 *
 * 🔴 Le CRM REJETTE en 422 toute fiche candidat dont la version n'est pas v2 :
 * cette constante et la liste côté CRM doivent bouger ensemble. Elle tient dans
 * `consent_version VARCHAR(40)` (21 caractères).
 */
const CONSENT_VERSION = "careers-v2-2026-08-13";

export type JobApplicationState =
  | {
      ok: true;
      applicationId: string;
      /** Présent si la vérification anti-spam n'a pas abouti : aucun e-mail automatique ne suivra. */
      antispamNonVerifie?: true;
      /** Présent si le CV ou la photo n'ont pas été gardés : l'écran le dit. */
      fichiersNonEnregistres?: true;
    }
  | { ok: false; error: string };

const recue = (
  applicationId: string,
  verifie: boolean,
  fichiersEcartes = false,
): JobApplicationState => ({
  ok: true,
  applicationId,
  ...(verifie ? {} : { antispamNonVerifie: true }),
  ...(fichiersEcartes ? { fichiersNonEnregistres: true } : {}),
});

/** La réponse à un envoi DÉJÀ enregistré, lue sur sa marque. `null` : inconnu, ou base muette. */
async function dejaRecue(id: string): Promise<JobApplicationState | null> {
  const deja = await prisma.jobApplication
    .findUnique({
      where: { id },
      select: { id: true, events: { where: EVENEMENT_MARQUE, select: { meta: true }, take: 1 } },
    })
    .catch(() => null);
  if (!deja) return null;
  const marque = deja.events?.[0];
  const meta = marque?.meta as { fichiersEcartes?: boolean } | null | undefined;
  return recue(deja.id, !marque, meta?.fichiersEcartes === true);
}

const opt = (max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().max(max).optional());

const appSchema = z.object({
  /**
   * L'offre visée — ABSENTE pour une candidature spontanée.
   *
   * 🔑 `.optional()` et non une chaîne vide : `z.string().uuid()` refuserait
   * `""` avec « Champs invalides », un message qui n'accuse rien et que le
   * candidat ne peut pas corriger.
   */
  offerId: z.preprocess(
    // 🔴 `formData.get()` rend **`null`**, pas `undefined`, quand le champ est
    // absent — et `.optional()` n'accepte que `undefined`. Sans ce
    // prétraitement, toute candidature spontanée était refusée par « Champs
    // invalides », un message qui n'accuse rien et que le candidat ne peut pas
    // corriger. Mesuré : le premier test l'a attrapé immédiatement.
    (v) => (v === "" || v == null ? undefined : v),
    z.string().uuid().optional(),
  ),
  /**
   * Le poste visé, SAISI, quand aucune offre n'est visée.
   *
   * ⚠️ Il alimente `offerTitleSnap`, qui reste NOT NULL : la console, les
   * e-mails et l'export continuent de dire « pour quel poste » sans jamais
   * consulter la table des offres. La cohérence des deux cas est vérifiée par
   * le raffinement ci-dessous — l'un OU l'autre, jamais ni l'un ni l'autre.
   */
  posteVise: opt(160),
  civility: opt(20),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().max(180),
  phone: z.string().min(4).max(40),
  city: opt(120),
  motivation: z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.string().max(4000).optional(),
  ),
  currentRole: opt(200),
  experienceBand: opt(40),
  availability: opt(120),
  linkedinUrl: opt(255),
  salaryExpectation: opt(80),
});

const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo

/** Envois sans vérification anti-spam, par connexion et par heure. */
const ENVOIS_NON_VERIFIES_AVEC_FICHIER = 8;
const ENVOIS_NON_VERIFIES_PAR_HEURE = 30;

/** Validation photo (optionnelle) : taille + magic-bytes JPEG/PNG/WebP. */
function validatePhoto(file: File, buf: Buffer): string | null {
  if (file.size > PHOTO_MAX_BYTES) return "Photo trop volumineuse (5 Mo max).";
  const s = buf.subarray(0, 12);
  const isJpg = s[0] === 0xff && s[1] === 0xd8 && s[2] === 0xff;
  const isPng = s[0] === 0x89 && s[1] === 0x50 && s[2] === 0x4e && s[3] === 0x47;
  const isWebp =
    s[0] === 0x52 &&
    s[1] === 0x49 &&
    s[2] === 0x46 &&
    s[3] === 0x46 &&
    s[8] === 0x57 &&
    s[9] === 0x45 &&
    s[10] === 0x42 &&
    s[11] === 0x50;
  // HEIC/HEIF (photos iPhone prises en direct) : conteneur ISO-BMFF → "ftyp" à l'offset 4.
  const isHeif = s[4] === 0x66 && s[5] === 0x74 && s[6] === 0x79 && s[7] === 0x70;
  if (!isJpg && !isPng && !isWebp && !isHeif)
    return "Photo non supportée (JPG, PNG, WebP ou HEIC).";
  return null;
}

/** Tri-état Oui/Non/(vide) depuis un radio. */
function triState(v: FormDataEntryValue | null): boolean | null {
  if (v === "true" || v === "yes" || v === "on") return true;
  if (v === "false" || v === "no") return false;
  return null;
}

/** Validation basique du fichier CV (taille, extension, MIME, magic-bytes). */
function validateCv(file: File, buf: Buffer): string | null {
  if (file.size > CV_MAX_BYTES) return "CV trop volumineux (8 Mo max).";
  const lower = file.name.toLowerCase();
  const extOk = CV_ALLOWED_EXTENSIONS.some((e) => lower.endsWith(e));
  if (!extOk) return "Format de CV non supporté (PDF, DOC ou DOCX).";
  const mimeOk =
    !file.type || CV_ALLOWED_MIME.includes(file.type as (typeof CV_ALLOWED_MIME)[number]);
  if (!mimeOk) return "Type de fichier CV non supporté.";
  // Magic-bytes : %PDF / PK(zip→docx) / D0CF11E0(ole→doc).
  const sig = buf.subarray(0, 4);
  const isPdf = sig[0] === 0x25 && sig[1] === 0x50 && sig[2] === 0x44 && sig[3] === 0x46;
  const isZip = sig[0] === 0x50 && sig[1] === 0x4b;
  const isOle = sig[0] === 0xd0 && sig[1] === 0xcf && sig[2] === 0x11 && sig[3] === 0xe0;
  if (!isPdf && !isZip && !isOle) return "Fichier CV illisible ou corrompu.";
  return null;
}

export async function submitJobApplicationAction(
  _prev: JobApplicationState,
  formData: FormData,
): Promise<JobApplicationState> {
  const ip = await getClientIp();
  const connexion = cleDeComptage(ip);

  // 1. Anti-martèlement — compteur de TENTATIVES, volontairement large.
  //
  // 🔴 Il était à 3 par 10 minutes, et il était consommé ICI, AVANT le captcha
  // et avant la validation. Autrement dit : le seul compteur du formulaire
  // punissait les gens qui échouaient déjà. Un candidat à qui Cloudflare sert
  // un défi interactif voit « Captcha échoué », réessaie deux fois, et bascule
  // au 4e essai sur « Trop de tentatives » — un second message d'erreur, qui
  // ressemble au premier, et qui verrouille 10 minutes. Deux personnes derrière
  // la même box partagent ce compteur : changer d'ordinateur ne débloque rien.
  // C'est exactement le récit d'un candidat le 2026-08-19.
  //
  // Ce compteur-ci ne sert donc plus qu'à borner le coût d'un flood (un appel
  // Turnstile par essai). Ce qui protège du spam de VRAIES candidatures, c'est
  // le compteur d'envois aboutis, plus bas — celui qu'un échec ne touche pas.
  const attempts = await checkRateLimit(`job-application:attempt:${connexion}`, {
    limit: 20,
    windowSec: 600,
  });
  if (!attempts.allowed)
    return {
      ok: false,
      error:
        "Trop d'essais depuis cette connexion. Patientez quelques minutes, puis réessayez — ou écrivez-nous à contact@axion-ia.com.",
    };

  // 2. Honeypot
  const leurre = lireLeurre(formData);
  if (leurre) {
    // Gardé et marqué « à vérifier », jamais jeté.
    const retenu = await retenirEnvoiPiege("candidature-emploi", leurre, formData);
    if (!retenu) return { ok: false, error: MESSAGE_NON_GARDE };
    return recue("", true, retenu.fichiersNonGardes > 0);
  }

  // 3. Turnstile, souple (décision du 28/12/2026, même principe que le formulaire de contact) :
  // une vraie personne n'est jamais bloquée. Sans vérification, la candidature est enregistrée et
  // marquée, sous une limite de fréquence propre, sans e-mail automatique vers l'adresse saisie.
  const turnstileToken = formData.get("cf-turnstile-response") as string | null;
  const verifie = await verifyTurnstile(turnstileToken, ip).catch(() => false);

  // 4. Consentement RGPD obligatoire
  const consent = formData.get("consent") === "true" || formData.get("consent") === "on";
  if (!consent) return { ok: false, error: "Le consentement RGPD est requis." };

  // 4bis. Accord OPTIONNEL de conservation en vivier (case décochée par
  // défaut, textes v2). Il n'est JAMAIS bloquant : refuser le vivier n'empêche
  // pas de postuler — c'est ce qui en fait un consentement libre, donc valide.
  // Toute absence, valeur vide ou valeur inattendue vaut REFUS.
  const consentVivier =
    formData.get("consentVivier") === "true" || formData.get("consentVivier") === "on";

  // 5. Zod
  const parsed = appSchema.safeParse({
    offerId: formData.get("offerId"),
    // ⚠️ Ajouté au SCHÉMA et oublié ICI dans une première version : le champ
    // n'arrivait jamais, et la candidature spontanée était refusée sans que
    // rien ne dise pourquoi. Un schéma et sa source d'entrée sont deux listes
    // qu'il faut tenir ensemble — c'est le test qui l'a dit, pas la relecture.
    posteVise: formData.get("posteVise"),
    civility: formData.get("civility"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    city: formData.get("city"),
    motivation: formData.get("motivation"),
    currentRole: formData.get("currentRole"),
    experienceBand: formData.get("experienceBand"),
    availability: formData.get("availability"),
    linkedinUrl: formData.get("linkedinUrl"),
    salaryExpectation: formData.get("salaryExpectation"),
  });
  if (!parsed.success)
    return {
      ok: false,
      error: "Champs invalides — vérifiez vos informations.",
    };
  const d = parsed.data;
  const locale = parseLocale(formData.get("locale") ?? "fr");

  // 5bis. Renvoi d'un envoi DÉJÀ enregistré (la réponse s'était perdue) : même
  // réponse que la première fois, et rien d'autre. Avant le contrôle de l'offre
  // et le compteur d'envois aboutis : elle a pu fermer entre-temps, et un renvoi
  // n'est pas une candidature de plus. Lecture en panne : on continue.
  const identite = identiteDeLEnvoi(formData);
  if (identite) {
    const reponse = await dejaRecue(identite);
    if (reponse) return reponse;
  }

  // ── 6. L'OFFRE CIBLE, OU LE POSTE VISÉ ────────────────────────────────────
  //
  // 🔴 UNE CANDIDATURE SPONTANÉE N'A PAS D'OFFRE, ET N'EN CHERCHE DONC AUCUNE.
  //
  // Le contrôle « cette offre est-elle encore ouverte ? » n'a de sens que s'il
  // y a une offre. L'appliquer à une spontanée l'aurait refusée pour un motif
  // qui ne la concerne pas. ⚠️ Et le passer quand même ne « ne trouverait
  // rien » : `findUnique` VALIDE son argument et LÈVE sur `null` — mesuré le
  // 2026-09-04. Le conditionnel n'est donc pas une optimisation, il évite une
  // exception au milieu d'une soumission de candidature.
  //
  // ⚠️ Les deux cas doivent être MUTUELLEMENT EXCLUSIFS et EXHAUSTIFS. Sans ce
  // refus explicite, une soumission sans offre NI poste visé passerait, et
  // `offerTitleSnap` — qui est NOT NULL — ferait échouer l'insertion tout au
  // fond de la pile, sur un message Postgres que le candidat verrait comme
  // « une erreur est survenue ».
  if (!d.offerId && !d.posteVise) {
    return { ok: false, error: "Indiquez le poste qui vous intéresse." };
  }

  const offer = d.offerId
    ? await prisma.jobOffer.findUnique({
        where: { id: d.offerId },
        select: {
          id: true,
          slug: true,
          titleFr: true,
          category: true,
          status: true,
          filledAt: true,
          validThrough: true,
          screeningQuestions: true,
          employmentType: true,
          secondaryEmploymentType: true,
          natureCollaboration: true,
        },
      })
    : null;

  if (d.offerId) {
    const expired = offer?.validThrough != null && offer.validThrough.getTime() < Date.now();
    if (!offer || offer.status !== "published" || offer.filledAt || expired) {
      return {
        ok: false,
        error: "Cette offre n'est plus ouverte aux candidatures.",
      };
    }
  }

  // 6ter. L0c-1 — candidature de formateur indépendant (formulaire en 4 blocs).
  // Seule la page sert ce formulaire, et seulement quand l'interrupteur
  // `formateurs.formulaire_freelance` est allumé ; le serveur n'accepte le mode
  // que pour une offre de formateur freelance (jamais pour une autre offre).
  const [entree, formateurs] = await Promise.all([lireEtatsEntree(), lireEtatsFormateurs()]);
  // 🔑 Le formulaire DIT lequel il est (champ caché `formulaire`), et le serveur
  // ne l'accepte que pour une offre de formateur freelance. Les pages de l'offre
  // sont en cache (ISR 1 h, Cloudflare) : pendant la bascule de l'interrupteur,
  // l'ancien formulaire et le nouveau coexistent, et chacun reste valable.
  const decisions = decisionsDuDepot({
    formulaireEnvoye: formData.get("formulaire"),
    formulaireAllume: entree.formulaire_freelance,
    textesValides: formateurs.textes_valides,
    natureLue: entree.nature_offre,
    offre: offer,
  });
  const modeFormateur = decisions.modeFormateur;
  const champsFormateur = modeFormateur
    ? lireChampsFormateurFreelance((k) => {
        const v = formData.get(k);
        return typeof v === "string" ? v : null;
      })
    : null;
  if (champsFormateur && !champsFormateur.ok) return { ok: false, error: champsFormateur.error };
  const formateur = champsFormateur?.ok ? champsFormateur : null;

  // 6bis. Questions propres à l'offre. Une question `required` manquante est
  // refusée ICI, avant toute écriture disque : l'attribut HTML seul se
  // contourne, et l'offre monteur vidéo exige le prix du candidat.
  const questions = parseScreeningQuestions(offer?.screeningQuestions);
  // Mode formateur : ni questions de l'offre, ni clé `answer_*` du navigateur —
  // seules les réponses contrôlées du formulaire sont écrites.
  const answers = formateur ? { ...formateur.reponses } : collectAnswers(formData);
  const manquante = formateur ? undefined : missingRequired(questions, answers)[0];
  if (manquante) {
    return {
      ok: false,
      error: `Réponse obligatoire manquante : ${manquante.labelFr ?? manquante.labelEn ?? manquante.id}`,
    };
  }
  // Un prix = UN montant. Une fourchette laisserait la négociation ouverte.
  const prixFaux = formateur ? undefined : prixInvalides(questions, answers)[0];
  if (prixFaux) {
    return {
      ok: false,
      error: `Indiquez un seul montant en euros, sans fourchette : ${prixFaux.labelFr ?? prixFaux.labelEn ?? prixFaux.id}`,
    };
  }

  /**
   * Le titre du poste, TOUJOURS connu — c'est l'invariant de tout l'aval.
   *
   * 🔑 Une seule expression pour les deux cas : e-mails, notifications, export
   * et console lisent ce titre sans jamais avoir à savoir s'il y avait une
   * offre derrière. C'est ce qui rend la candidature spontanée presque gratuite
   * en aval.
   */
  const titrePoste = offer?.titleFr ?? (d.posteVise as string);

  // 7. CV (optionnel) — VALIDATION seulement. L'écriture disque est reportée
  // après le compteur d'envois aboutis (§7ter) : un refus ne doit jamais
  // laisser un fichier orphelin hors web-root que plus rien ne référence.
  let cvBuffer: Buffer | null = null;
  // Nom BRUT, tel que reçu : c'est lui que `storeCv` assainit pour nommer le
  // fichier sur disque. La version tronquée à 255 (`cvOriginalName`) ne sert
  // qu'à la colonne — la passer à `storeCv` amputerait l'extension d'un nom
  // très long, et le CV cesserait d'être reconnu comme un PDF.
  let cvRawName = "cv";
  let cvOriginalName: string | null = null;
  let cvMimeType: string | null = null;
  let cvSizeBytes: number | null = null;
  const cv = formData.get("cv");
  if (cv instanceof File && cv.size > 0) {
    // Vérifier la taille AVANT de charger le buffer en mémoire (anti-DoS RAM).
    if (cv.size > CV_MAX_BYTES) return { ok: false, error: "CV trop volumineux (8 Mo max)." };
    const buf = Buffer.from(await cv.arrayBuffer());
    const cvError = validateCv(cv, buf);
    if (cvError) return { ok: false, error: cvError };
    cvBuffer = buf;
    cvRawName = cv.name;
    cvOriginalName = cv.name.slice(0, 255);
    cvMimeType = cv.type || null;
    cvSizeBytes = cv.size;
  }

  // 7bis. Photo (OPTIONNELLE — réutilise le stockage CV, hors web-root, admin-only)
  let photoBuffer: Buffer | null = null;
  let photoRawName = "photo";
  let photoOriginalName: string | null = null;
  let photoMimeType: string | null = null;
  const photo = formateur ? null : formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > PHOTO_MAX_BYTES)
      return { ok: false, error: "Photo trop volumineuse (5 Mo max)." };
    const pbuf = Buffer.from(await photo.arrayBuffer());
    const photoError = validatePhoto(photo, pbuf);
    if (photoError) return { ok: false, error: photoError };
    photoBuffer = pbuf;
    photoRawName = photo.name;
    photoOriginalName = photo.name.slice(0, 255);
    photoMimeType = photo.type || null;
  }

  // 7ter. Anti-spam — compteur d'envois ABOUTIS.
  //
  // C'est LE verrou qui protège du spam de candidatures, et il est atteint
  // seulement quand tout le reste a déjà passé : captcha, champs valides, offre
  // ouverte, pièces jointes lisibles. Un candidat qui bute sur le captcha ou
  // sur un format de CV n'en consomme donc AUCUNE unité — c'est toute la
  // différence avec le compteur unique d'avant, qui comptait les échecs.
  //
  // 8 par heure : très au-dessus d'un usage humain (postuler à plusieurs offres
  // d'affilée reste confortable), très en dessous de ce qui rendrait le spam
  // rentable une fois le captcha franchi.
  //
  // Un envoi vérifié se compte par adresse EXACTE : en IPv6, les personnes d'une même école ou
  // agence partagent un /64 et ne doivent pas se bloquer entre elles.
  //
  // Un envoi non vérifié a son propre compteur, par connexion, et plus large : derrière un réseau
  // qui filtre Cloudflare, plusieurs vraies personnes le partagent. Au-delà de 8 dans l'heure, la
  // candidature est encore enregistrée, mais SANS fichier ; au-delà de 30, elle est refusée.
  const accepted = await checkRateLimit(
    verifie ? `job-application:accepted:${ip}` : `job-application:non-verifie:${connexion}`,
    { limit: verifie ? 8 : ENVOIS_NON_VERIFIES_PAR_HEURE, windowSec: 3600 },
  );
  if (!accepted.allowed)
    return {
      ok: false,
      error:
        "Plusieurs candidatures ont déjà été envoyées dans l'heure depuis cette connexion. Votre saisie est gardée : réessayez plus tard — ou écrivez-nous à contact@axion-ia.com.",
    };

  // 7ter bis. Sans vérification, les fichiers ne sont gardés que pour les premiers envois de
  // l'heure, et sous les seuils de volume.
  const octets = (cvBuffer?.length ?? 0) + (photoBuffer?.length ?? 0);
  const fichiersEcartes =
    !verifie &&
    octets > 0 &&
    (accepted.count > ENVOIS_NON_VERIFIES_AVEC_FICHIER ||
      !(await placePourFichiersNonVerifies(octets, PHOTO_MAX_BYTES)));
  const fichiersPerdus = [cvBuffer ? "CV" : null, photoBuffer ? "photo" : null]
    .filter(Boolean)
    .join(" et ");
  if (fichiersEcartes) {
    cvBuffer = photoBuffer = null;
    cvOriginalName = cvMimeType = cvSizeBytes = null;
    photoOriginalName = photoMimeType = null;
  }

  // 7quater. Écriture disque, maintenant qu'aucun refus ne peut plus survenir
  // avant la création de la ligne.
  let candidatureId: string | null = null;
  const dossier = () =>
    candidatureId ? { type: "JobApplication" as const, id: candidatureId } : null;
  let cvStoragePath: string | null = null;
  let photoStoragePath: string | null = null;
  try {
    if (cvBuffer) cvStoragePath = await storeCv(cvBuffer, cvRawName, "candidature", dossier);
    if (photoBuffer)
      photoStoragePath = await storeCv(photoBuffer, photoRawName, "candidature", dossier);
  } catch (err) {
    await deleteCv(cvStoragePath);
    Sentry.captureException(err, {
      tags: { action: "submitJobApplicationAction", etape: "ecriture-fichier", locale },
    });
    return { ok: false, error: "Une erreur est survenue. Réessayez." };
  }

  // 8. Réponses aux questions de l'offre : collectées et vérifiées au §6bis.

  const userAgent = (await headers()).get("user-agent") ?? null;
  const hasDriverLicense = triState(formData.get("hasDriverLicense"));
  const hasVehicle = triState(formData.get("hasVehicle"));

  // ── LA PROVENANCE — lue, jamais demandée ──────────────────────────────────
  //
  // 🔑 Le cookie est posé par `proxy.ts` au PREMIER clic portant des balises,
  // donc bien avant ce formulaire : il dit ce que le lien PROUVE. Le champ
  // caché `landingPath` dit, lui, quelle page a été cliquée quand aucune balise
  // n'accompagnait le lien — le cas des annonces qui ne savent pas en poser.
  //
  // ⚠️ Best-effort intégral : aucune de ces lectures ne peut faire échouer une
  // candidature. Une provenance perdue coûte une ligne de statistique ; une
  // candidature perdue coûte un candidat.
  const provenance = provenanceDepuisLeTunnel(
    readUtmCookie((await cookies()).get(UTM_COOKIE_NAME)?.value),
    typeof formData.get("landingPath") === "string"
      ? (formData.get("landingPath") as string)
      : null,
  );

  let app: { id: string; submittedAt: Date };
  try {
    const creation = {
      data: {
        ...(identite ? { id: identite } : {}),
        // `null` pour une spontanée : la colonne est nullable depuis la
        // migration `20260904010000_candidature_sans_offre`.
        offerId: offer?.id ?? null,
        offerTitleSnap: titrePoste,
        civility: d.civility ?? null,
        firstName: encryptPii(d.firstName),
        lastName: encryptPii(d.lastName),
        email: encryptPii(d.email),
        // 🔴 `D5-5-03` (2026-08-20) — empreinte de recherche RGPD.
        // `encryptPii` utilise un IV aléatoire : sans cette empreinte, la
        // candidature est INTROUVABLE par son adresse, donc ni exportable
        // (art. 15) ni effaçable (art. 17). Même remède que
        // `contactEmailHash` sur les `Submission`.
        emailHash: hashEmailForLookup(d.email),
        phone: encryptPii(d.phone),
        city: formateur ? formateur.codePostal : (d.city ?? null),
        motivation: formateur ? formateur.formations : (d.motivation ?? null),
        currentRole: formateur ? null : (d.currentRole ?? null),
        experienceBand: formateur ? null : (d.experienceBand ?? null),
        availability: formateur ? null : (d.availability ?? null),
        linkedinUrl: d.linkedinUrl ?? null,
        hasDriverLicense,
        hasVehicle,
        cvStoragePath,
        cvOriginalName,
        cvMimeType,
        cvSizeBytes,
        photoStoragePath,
        photoOriginalName,
        photoMimeType,
        salaryExpectation: formateur ? null : (d.salaryExpectation ?? null),
        // L0c-1 — nature FIGÉE au dépôt (M-G P7), posée seulement allumé.
        ...(decisions.figerNature
          ? {
              natureCollaboration: offer
                ? offer.natureCollaboration
                : estCandidatureFormateurFreelance(titrePoste)
                  ? ("freelance" as const)
                  : null,
            }
          : {}),
        ipHash: hashIp(ip),
        userAgent,
        consentVersion: CONSENT_VERSION,
        // Accord vivier : un HORODATAGE, pas un booléen. « Oui » sans date ne
        // prouve rien ; c'est la date qui fait courir les 2 ans de conservation
        // et qui se transmet au CRM. `null` = refus, et c'est le défaut.
        ...(consentVivier ? { consentVivierAt: new Date() } : {}),
        locale,
        // Lot 5 — d'où vient cette candidature. Les quatre champs sont posés
        // même à `null` : une colonne absente et une colonne nulle se lisent
        // pareil en base, et écrire explicitement « on ne sait pas » évite de
        // se demander plus tard si la capture était branchée ce jour-là.
        utmSource: provenance.utmSource,
        utmMedium: provenance.utmMedium,
        utmCampaign: provenance.utmCampaign,
        landingPath: provenance.landingPath,
        ...(Object.keys(answers).length > 0 ? { answers: answers as Prisma.InputJsonValue } : {}),
      },
    } satisfies Prisma.JobApplicationCreateArgs;
    // Non vérifiée : la candidature et sa marque, ensemble ou pas du tout.
    app = verifie
      ? await prisma.jobApplication.create(creation)
      : await prisma.$transaction(async (tx) => {
          const creee = await tx.jobApplication.create(creation);
          await consignerEvenement(
            {
              applicationId: creee.id,
              type: "note",
              authorId: null,
              authorName: "Formulaire de candidature",
              occurredAt: creee.submittedAt,
              summary: fichiersEcartes
                ? RESUME_ANTISPAM_NON_VERIFIE + resumeFichiersEcartes(fichiersPerdus)
                : RESUME_ANTISPAM_NON_VERIFIE,
              meta: fichiersEcartes
                ? { ...MARQUE_ANTISPAM, fichiersEcartes: true }
                : MARQUE_ANTISPAM,
            },
            tx,
          );
          return creee;
        });
  } catch (err) {
    // Le même envoi, arrivé deux fois en même temps : l'autre l'a enregistré.
    // Les fichiers de CET essai-ci ne sont référencés par rien.
    if (identite && (err as { code?: unknown } | null)?.code === "P2002") {
      await deleteCv(cvStoragePath);
      await deleteCv(photoStoragePath);
      // La marque est celle de l'envoi qui a gagné, pas la nôtre.
      return (await dejaRecue(identite)) ?? recue(identite, verifie);
    }
    Sentry.captureException(err, {
      tags: { action: "submitJobApplicationAction", locale },
    });
    await effacerSiNonRattaches(err, cvStoragePath, photoStoragePath);
    return { ok: false, error: "Une erreur est survenue. Réessayez." };
  }

  candidatureId = app.id;

  // La candidature est enregistrée : plus rien ne doit répondre « réessayez »,
  // le renvoi serait reconnu et ne referait rien. Un incident est signalé.
  const signaler = (err: unknown) => {
    Sentry.captureException(err, {
      tags: { action: "submitJobApplicationAction", etape: "apres-enregistrement", locale },
    });
  };
  try {
    // 8 ter. REGISTRE DE PREUVE (lot L4) — une ligne par consentement recueilli,
    // best-effort : il ne fait jamais échouer une candidature. Les deux accords
    // sont consignés SÉPARÉMENT parce qu'ils ont deux finalités distinctes ;
    // les fondre en une ligne rendrait impossible de prouver lequel a été donné.
    await recordConsentEvent({
      email: d.email,
      formRef: CONSENT_FORM_REFS.jobApplication,
      consentVersion: CONSENT_VERSION,
      action: "optin",
      occurredAt: app.submittedAt,
      ip,
      userAgent,
    });
    if (consentVivier) {
      await recordConsentEvent({
        email: d.email,
        formRef: CONSENT_FORM_REFS.jobApplicationVivier,
        consentVersion: CONSENT_VERSION,
        action: "optin",
        occurredAt: app.submittedAt,
        ip,
        userAgent,
      });
    }

    // ── 8 bis. AUCUNE candidature ne part au CRM Pro ──────────────────────
    //
    // 🔴 Décision de Will, ADR 0047 (révision « aucune candidature ne franchit
    // la frontière »). Le vivier est tenu par la console du site, qui lit
    // `jobApplication` et non l'outbox : la candidature n'est donc pas perdue.
    // Rouvrir cet envoi exige sa validation explicite ; la garde statique
    // `les-candidatures-ne-partent-pas-au-crm.spec.ts` rougit sinon.

    // 9. Telegram (offres vidéo freelance : montage et
    // tournage) — catégorie séparée : salon 🎬 dédié, pas mélangée aux autres
    // candidatures.
    // Non vérifiée : l'alerte le dit, et leur nombre est plafonné (la console les montre toutes).
    // Plafond atteint : une dernière alerte par heure dit que les suivantes attendent en console.
    let alerter = verifie;
    let autresEnAttente = false;
    if (!alerter) {
      const heure = { windowSec: 3600 };
      alerter = (await checkRateLimit("job-application:alerte-antispam", { limit: 10, ...heure }))
        .allowed;
      if (!alerter) {
        alerter = autresEnAttente = (
          await checkRateLimit("job-application:alerte-suite", { limit: 1, ...heure })
        ).allowed;
      }
    }
    const alerte: Parameters<typeof notify>[0] = {
      category:
        offer && isVideoFreelanceOffer(offer.slug)
          ? "VIDEO_EDITOR_APPLICATION_RECEIVED"
          : "JOB_APPLICATION_RECEIVED",
      payload: {
        applicationId: app.id,
        contactName: `${d.firstName} ${d.lastName}`.trim(),
        contactEmail: d.email,
        ...(d.phone ? { contactPhone: d.phone } : {}),
        offerTitle: titrePoste,
        ...(offer ? { offerCategory: offer.category } : {}),
        ...(formateur
          ? { city: formateur.codePostal, motivationExcerpt: formateur.formations.slice(0, 500) }
          : {
              ...(d.city ? { city: d.city } : {}),
              ...(d.salaryExpectation ? { salaryExpectation: d.salaryExpectation } : {}),
              ...(d.motivation ? { motivationExcerpt: d.motivation.slice(0, 500) } : {}),
            }),
        answers: labeledAnswers(questions, answers),
        hasCv: Boolean(cvStoragePath),
        hasPhoto: Boolean(photoStoragePath),
        locale,
        ...(verifie ? {} : { antispamNonVerifie: true as const }),
        ...(fichiersEcartes ? { fichiersEcartes: true as const } : {}),
        ...(autresEnAttente ? { autresEnAttente: true as const } : {}),
      },
      dedupKey: app.id,
    };
    if (alerter) await notify(alerte).catch(signaler);

    // Non vérifiée : l'adresse saisie peut être celle d'un tiers, aucun e-mail automatique.
    if (!verifie) {
      revalidatePath(adminPath("fr", "contacts/candidatures"));
      return recue(app.id, false, fichiersEcartes);
    }

    // 10. Accusé de réception au candidat.
    // 🔴 Gabarit DÉDIÉ depuis le 2026-08-13. Avant, on réutilisait
    // `contact-confirmed`, qui promet « une réponse sous 48 heures ouvrées » —
    // promesse FAUSSE pour un recrutement, et démentie par le stock de
    // candidatures en attente. Le nouveau gabarit n'annonce aucun délai : il
    // dit qu'on lit, qu'on répondra, y compris négativement. C'est le seul
    // engagement tenable.
    //
    // 🔑 L'entité liée (2026-09-18) : c'est ce qui permet à la fiche du
    // candidat de dire, EXACTEMENT, si son accusé est parti — cf.
    // `admin-job-applications/accuse-reception.ts`. Sans elle, la fiche ne
    // peut que le deviner par l'adresse et l'heure.
    const lienDepot =
      offer && isVideoFamilyOffer(offer.slug)
        ? await lienComplement(app.id, offer).catch(() => null)
        : null;
    // « Supprimer ma candidature » (2026-10-11) : le candidat efface son
    // dossier seul, depuis le pied de l'accusé.
    const lienSuppression = await lienSuppressionCandidature(app.id);
    // Double envoi du formulaire (double clic, retour arrière, deux onglets) : la candidature reste
    // enregistrée mais le candidat ne reçoit pas un second accusé pour la même adresse et la même offre
    // dans l'heure. Seul un dépôt PLUS ANCIEN compte : deux envois simultanés gardent chacun l'un l'autre
    // hors de la comparaison, donc au moins un accusé part. Fail-soft : en cas de doute, l'accusé part.
    if (
      await accuseDejaEnvoyeRecemment(
        app.id,
        app.submittedAt,
        d.email,
        offer?.id ?? null,
        titrePoste,
      )
    ) {
      revalidatePath(adminPath("fr", "contacts/candidatures"));
      return { ok: true, applicationId: app.id };
    }
    await enqueueEmail(
      "candidature-recue",
      d.email,
      locale,
      {
        contactName: `${d.firstName} ${d.lastName}`.trim(),
        offerTitle: titrePoste,
        // Métiers de l'image (2026-09-29) : le lien de dépôt des montages dès
        // l'accusé — sans lui, un nouveau candidat ne pouvait pas y accéder.
        ...(lienDepot ? { lienDepot } : {}),
        // L0c-1 — F0 « mission », seulement quand son texte est validé.
        ...(decisions.accuseMission ? { mission: true } : {}),
        // L14 — candidature d'intervenant : l'accusé décrit les vraies étapes.
        ...(estOffreIntervenant(offer)
          ? {
              intervenant: true,
              ...(estCandidatureFormateurFreelance(offer) ? { freelance: true } : {}),
            }
          : {}),
        ...(lienSuppression ? { lienSuppression } : {}),
        // Candidature au tunnel apporteur : seule cette charge explicite donne l'habillage apporteur.
        ...(offer?.category === CATEGORIE_TUNNEL ? { apporteur: true } : {}),
      },
      { entityType: "JobApplication", entityId: app.id },
    );

    revalidatePath(adminPath("fr", "contacts/candidatures"));
  } catch (err) {
    signaler(err);
  }
  return recue(app.id, verifie, fichiersEcartes);
}

/**
 * L'enregistrement a échoué : efface les fichiers écrits par CET envoi, sauf si un dossier les
 * porte (écriture passée, réponse perdue). Base muette : on n'efface que si l'erreur prouve que
 * rien n'a été écrit ; dans le doute, le fichier reste.
 */
async function effacerSiNonRattaches(
  erreur: unknown,
  cv: string | null,
  photo: string | null,
): Promise<void> {
  if (!cv && !photo) return;
  try {
    const rattache = await prisma.jobApplication.findFirst({
      where: {
        OR: [
          ...(cv ? [{ cvStoragePath: cv }] : []),
          ...(photo ? [{ photoStoragePath: photo }] : []),
        ],
      },
      select: { id: true },
    });
    if (rattache) return;
  } catch {
    const e = erreur as { name?: string; code?: string; errorCode?: string } | null;
    const rienEcrit =
      e?.name === "PrismaClientInitializationError" ||
      e?.name === "PrismaClientValidationError" ||
      // Base injoignable, ou aucune connexion libre.
      ["P1001", "P2024"].includes(e?.code ?? e?.errorCode ?? "");
    if (!rienEcrit) return;
  }
  await deleteCv(cv);
  await deleteCv(photo);
}

/** Fenêtre pendant laquelle un second dépôt identique ne redonne pas d'accusé. */
const FENETRE_DOUBLE_ENVOI_MS = 60 * 60 * 1000;

/**
 * Un dépôt plus ancien, de la même adresse pour la même offre (ou le même poste visé, pour une spontanée),
 * a-t-il déjà donné lieu à un accusé dans l'heure ? Ne lève jamais : sans réponse de la base, faux.
 */
async function accuseDejaEnvoyeRecemment(
  applicationId: string,
  deposeLe: Date,
  email: string,
  offerId: string | null,
  titrePoste: string,
): Promise<boolean> {
  try {
    const anciens = await prisma.jobApplication.findMany({
      where: {
        id: { not: applicationId },
        emailHash: hashEmailForLookup(email),
        offerId,
        offerTitleSnap: titrePoste,
        submittedAt: {
          gte: new Date(deposeLe.getTime() - FENETRE_DOUBLE_ENVOI_MS),
          lt: deposeLe,
        },
      },
      select: { id: true },
    });
    if (anciens.length === 0) return false;
    // Se fonder sur l'ENVOI réel, pas sur la seule existence d'une candidature plus ancienne : si le
    // premier essai a échoué après l'écriture de la ligne (ou si son accusé a échoué), aucun accusé n'est
    // parti et celui-ci doit partir. Même lecture que `admin-job-applications/accuse-reception.ts`.
    const envoi = await prisma.emailLog.findFirst({
      where: {
        template: "candidature-recue",
        entityType: "JobApplication",
        entityId: { in: anciens.map((a) => a.id) },
        status: { not: "failed" },
      },
      select: { id: true },
    });
    return envoi !== null;
  } catch {
    return false;
  }
}
