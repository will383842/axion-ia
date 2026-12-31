// Unified contact — Server Action (2026-05-24).
//
// Remplace 6 server actions distinctes (submitContactAction,
// subscribeNewsletterAction, submitAuditAction, submitAuditRequestAction,
// submitImplementationAction, submitQuoteRequestAction) par une seule qui
// dispatche sur `type`.
//
// Pattern hérité de submitContactAction (le plus mature) :
//   - rate-limit Redis 3/10min/IP
//   - honeypot (champ `website`)
//   - Cloudflare Turnstile verify
//   - Zod parse (discriminé par type)
//   - encryptPii sur PII (prénom/nom/email/téléphone ; civilité facultative en clair)
//   - hashIp SHA-256 RGPD
//   - UTM funnel + referrerCity capture
//   - Submission.create (table polymorphe, type = `unified-{...}`)
//   - Telegram tag dispatch
//   - Email transactionnel (audit-confirmed | implementation-confirmed | contact-confirmed)
//   - Sentry captureException
//
// Voir _AUDIT/FORMS-UNIFICATION-2026-05-24/02-DESIGN.md §7.

import { headers, cookies } from "next/headers";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { syncFormSubmissionToCrm } from "@/server/crm-sync";
import type { CrmFormType } from "@/server/crm-sync/types";
import { CONSENT_FORM_REFS, recordConsentEvent } from "@/lib/consents";
import { SubmissionType } from "../../../prisma/generated/client";
import {
  unifiedContactSchema,
  type UnifiedContactType,
} from "@/lib/schemas/unified-contact-schema";
import type { z } from "zod";
import { unifiedContactSchemaHerite } from "./schema-herite";
import { unifiedContactSchemaEquipe } from "./schema-equipe";
import { unifiedContactSchemaCourt } from "./schema-court";
import { siretNet, siretValide } from "@/features/apporteurs-reseau/etablissement-presentation";
import { enregistrerDemandePage } from "@/server/equipe/demandes/enregistrer";
import { receptionAppelEnService } from "@/server/equipe/demandes/reception-en-service";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireQuiAppelleDeLaDemande } from "@/server/equipe/demandes/qui-appelle-ligne";
import {
  envoyerCopieInterne,
  resoudreMembreDepuisSource,
} from "@/server/equipe/demandes/copie-interne";
import { alerterDemandeARattraper } from "@/features/apporteurs-reseau/alerte-telegram";
import { checkRateLimit } from "@/lib/rate-limit";
import { cleDeComptage } from "@/lib/client-ip-core";
import { verifyTurnstile } from "@/lib/turnstile";
import { encryptPii } from "@/lib/pii-crypto";
import { CLE_IDENTITE, identitePourDetails } from "@/server/contact/identite-contact";
import { hashIp } from "@/lib/security/ip-hash";
import type { NotifyInput } from "@/server/notifications";
import { notifCategoryFor } from "./categorie-notification";
import { notifyApresReponse } from "@/server/notifications/apres-reponse";
import { enqueueEmail, retirerJobEmailEchoue } from "@/server/queue/queues";
import type { EmailJobName } from "@/server/queue/types";
import { parseLocale } from "@/lib/schemas/locale";
import { getClientIp } from "@/lib/client-ip";
import { arriveeActive, type Arrivee } from "@/lib/arrivee";
import { readArriveeCookie, readUtmCookie, UTM_COOKIE_NAME } from "@/lib/utm";
import { REFERRER_CITY_COOKIE_NAME } from "@/lib/pseo-referrer";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { lireLeurre } from "@/lib/security/nom-du-leurre";
import { MESSAGE_NON_GARDE, retenirEnvoiPiege } from "@/server/securite/envois-pieges";
import { ENTITE_MESSAGE } from "@/lib/contact/accuse-attendu";
import { normaliserTelephone } from "@/lib/telephone";
import { isR2Configured } from "@/lib/r2-storage";
import {
  lireAnnoncePiecesJointes,
  lirePiecesDejaAnnoncees,
  ouvrirEnvoisPiecesJointes,
  PlafondStockageAtteint,
  type AnnoncePiecesJointes,
  type EnvoisOuverts,
} from "@/server/contact/pieces-jointes";
import {
  CLE_ACCUSE_DIFFERE,
  accordDuMembre,
  fenetreRappelAllumee,
  payloadAccuseContact,
  type EquipeAccuse,
} from "@/server/contact/accuse-contact";
import { depuisEmailEquipe } from "@/server/equipe/demandes/depuis";
import { instantRappelAxion, jourRappelEcran, jourRappelEmail } from "@/lib/equipe/jour-rappel";
import { instantRappelRegimeAppel } from "@/server/contact/jour-rappel-regime-appel";
import type { IssueEquipe } from "@/lib/equipe/reussite-client";
import { eventIdDeterministe, uuidV5 } from "@/server/crm-sync/event-id";
import { creerOuRetrouver, empreinteDemande, partagerEnvoi } from "./double-envoi";

/** Rattachement à la page d'un collaborateur, décidé côté serveur (jamais lu du navigateur). */
export interface EquipeResolue {
  memberId: string;
  apporteurId: string;
  slug: string;
  prenom: string;
  publicationConsentVersion: string | null;
  /** Page provisoire : la demande reste chez Axion-IA.com (rien n'est transmis à la personne). */
  provisoire?: boolean;
}

/** Ce que l'écran de confirmation de la sous-page peut savoir (aucune coordonnée du collaborateur). */
export type { IssueEquipe };

export type UnifiedContactState =
  | {
      ok: true;
      submissionId: string;
      /**
       * Pièces jointes (2026-10-15) : les URL d'envoi DIRECT vers R2, délivrées
       * seulement après la limite de fréquence, le leurre, Turnstile et
       * l'écriture de la demande. Le navigateur envoie, puis appelle
       * `finaliserPiecesJointesAction`.
       */
      envoiPieces?: EnvoisOuverts;
      /** Pièces annoncées pour lesquelles aucune URL n'a été délivrée. */
      piecesNonRecues?: number;
      /** Présent seulement quand la demande vient de la page d'un collaborateur. */
      equipe?: IssueEquipe;
    }
  | {
      ok: false;
      error: string;
      /** Champ fautif (nom du champ du formulaire), quand le refus en désigne un. */
      champ?: "nom" | "email" | "message" | "telephone";
    };

const CONSENT_VERSION = "v1-2026-05-24";

// ---- Dispatch helpers -----------------------------------------------------

/**
 * La réception « appel » est-elle (peut-elle être) en service ? Lecture illisible = « peut-être » : mieux vaut une phrase
 * sans jour qu'un jour promis sur une demande qui n'a pas été enregistrée. Ne lève jamais.
 */
async function receptionAppelPeutEtreEnService(): Promise<boolean> {
  try {
    return await receptionAppelEnService(undefined, (cle) => interrupteurEquipeActif(cle as never));
  } catch {
    return true;
  }
}

/**
 * Mapping vers l'enum Prisma `SubmissionType` (fermé : audit | implementation |
 * intervention | contact | quote_request). Le type métier unifié réel reste
 * accessible via `details.unifiedType`.
 */
function submissionTypeFor(type: UnifiedContactType): SubmissionType {
  switch (type) {
    case "audit":
      return SubmissionType.audit;
    case "implementation":
      return SubmissionType.implementation;
    case "formation":
    case "un_a_un":
    case "journee_ia":
      return SubmissionType.intervention;
    case "devis":
      return SubmissionType.quote_request;
    // Form v2 (2026-05-28) — les 5 demandes périphériques sont stockées comme
    // `contact` au niveau DB (enum fermé), distinction fine via
    // `details.unifiedType` (audit trail) + dispatch downstream.
    case "partenariat":
    case "presse":
    case "recrutement":
    case "speaker":
    case "investisseur":
    case "support_client":
    case "autre":
      return SubmissionType.contact;
  }
}

/**
 * Type de formulaire envoyé au CRM. `CRM_FORM_TYPES` est le miroir EXACT de
 * `SiteSyncEvent::FORM_TYPES` (autre dépôt) : un type inconnu y est refusé 422
 * et le lead est perdu. `journee_ia` n'y figure pas encore : il part donc sous
 * `formation` (même famille : intervention). Le type réel reste au site, dans
 * `details.unifiedType`. À retirer quand le CRM accepte `journee_ia`.
 */
function crmFormTypeFor(type: UnifiedContactType): CrmFormType {
  return type === "journee_ia" ? "formation" : type;
}

// 🔑 Chaque gabarit rendu ici doit figurer dans `GABARITS_ACCUSE_MESSAGE`
// (`lib/contact/accuse-attendu.ts`), la liste où la console cherche l'accusé :
// un test lit ce `switch` et le vérifie, sinon la console afficherait « aucun
// accusé » sur un message bel et bien accusé.
function emailTemplateFor(type: UnifiedContactType): EmailJobName {
  switch (type) {
    case "audit":
      return "audit-confirmed";
    case "implementation":
      return "implementation-confirmed";
    // `quote-request-received` était écrit et déclaré depuis le sprint Booking,
    // mais appelé NULLE PART : les demandes de devis retombaient sur l'accusé
    // générique. Branché le 2026-08-13.
    case "devis":
      return "quote-request-received";
    // Les autres types gardent l'accusé générique. Le routage interne fin se
    // fait côté Telegram (catégories distinctes).
    case "formation":
    case "un_a_un":
    case "journee_ia":
    case "partenariat":
    case "presse":
    case "recrutement":
    case "speaker":
    case "investisseur":
    case "support_client":
    case "autre":
      return "contact-confirmed";
  }
}

// `hashIp` throw si IP_HASH_SALT absent en prod (doctrine RGPD). Ce wrapper
// garantit qu'un souci de config env ne fasse JAMAIS échouer la capture d'un
// lead : en cas d'échec on logge et on stocke `null` (le hash IP est une
// donnée secondaire, la capture du contact prime). Décision Will 2026-07-01.
function safeHashIp(ip: string | null | undefined): string | null {
  try {
    return hashIp(ip);
  } catch (err) {
    console.error("[unified-contact] hashIp a échoué (IP_HASH_SALT ?):", err);
    return null;
  }
}

// ---- Server action --------------------------------------------------------

export async function traiterContactUnifie(
  formData: FormData,
  options?: {
    equipe?: EquipeResolue;
    /**
     * Demande arrivée par la page d'un collaborateur qui n'est plus actif : mêmes champs que le formulaire de la
     * page, mais AUCUN rattachement à une personne (ni ligne de demande, ni e-mail, ni commission). Elle arrive à
     * Axion-IA.com seule, avec l'accusé de réception neutre.
     */
    repliAxion?: boolean;
  },
): Promise<UnifiedContactState> {
  const equipe = options?.equipe;
  const ip = await getClientIp();

  // 1. Anti-martèlement : compteur de TENTATIVES, large. Il borne le coût d'un flot ; la limite
  // d'envois, plus bas, n'est consommée que par une demande complète.
  const connexion = cleDeComptage(ip);
  const essais = await checkRateLimit(`unified-contact:essai:${connexion}`, {
    limit: 30,
    windowSec: 600,
  });
  if (!essais.allowed) {
    return { ok: false, error: "Trop de tentatives. Réessayez plus tard." };
  }

  // 2. Honeypot — bot silent success
  const leurre = lireLeurre(formData);
  if (leurre) {
    // Gardé et marqué « à vérifier », jamais jeté.
    if (!(await retenirEnvoiPiege("contact", leurre, formData)))
      return { ok: false, error: MESSAGE_NON_GARDE };
    // Les pièces annoncées ne partiront pas (aucune demande à laquelle les rattacher) : c'est dit.
    const { nombre } = lireAnnoncePiecesJointes(formData);
    return { ok: true, submissionId: "", ...(nombre > 0 ? { piecesNonRecues: nombre } : {}) };
  }

  // 3. Cloudflare Turnstile — SOFT-FAIL (décision Will 2026-07-01 : zéro
  // friction client, ne JAMAIS perdre un lead). On vérifie le token pour le
  // monitoring mais on NE BLOQUE PLUS si le challenge échoue (réseau
  // restrictif / extension / DNS filtrant challenges.cloudflare.com). Les
  // couches DURES restent le honeypot (ci-dessus) + le rate-limit (3/10min/IP).
  // Le résultat est journalisé dans `details.turnstilePassed` pour audit.
  const turnstileToken = formData.get("cf-turnstile-response") as string | null;
  const turnstilePassed = await verifyTurnstile(turnstileToken, ip).catch(() => false);

  // 4. Zod parse. Nouveau formulaire : civilité facultative + prénom + nom de
  // famille. Une page ouverte avant la mise en ligne envoie encore `nom` : le
  // schéma hérité l'accepte (zéro demande perdue).
  const nouveau = formData.has("prenom") || formData.has("nomFamille");
  const communs = {
    type: formData.get("type"),
    email: formData.get("email"),
    telephone: formData.get("telephone"),
    ville: formData.get("ville"),
    message: formData.get("message"),
    companyName: formData.get("companyName") || undefined,
    companySize: formData.get("companySize") || undefined,
    companySector: formData.get("companySector") || undefined,
    budgetIndicative: formData.get("budgetIndicative") || undefined,
    timingWeeks: formData.get("timingWeeks") || undefined,
    locale: formData.get("locale") || "fr",
    source: formData.get("source") || undefined,
    subType: formData.get("subType") || undefined,
    consent: formData.get("consent") === "true" || formData.get("consent") === "on",
  };
  // Formulaire court de /contact (3 champs) : il se déclare par `forme=court` et envoie `nom` (jamais prénom/nom de famille).
  const court = !nouveau && formData.get("forme") === "court";
  const schema = equipe || options?.repliAxion ? unifiedContactSchemaEquipe : unifiedContactSchema;
  const parsed = court
    ? unifiedContactSchemaCourt.safeParse({ ...communs, nom: formData.get("nom") })
    : nouveau
      ? schema.safeParse({
          ...communs,
          civilite: formData.get("civilite") || undefined,
          prenom: formData.get("prenom"),
          nomFamille: formData.get("nomFamille"),
        })
      : unifiedContactSchemaHerite.safeParse({ ...communs, nom: formData.get("nom") });
  if (!parsed.success) {
    // Autres formulaires : réponse inchangée. Formulaire court : le refus désigne le champ fautif.
    if (!court) return { ok: false, error: "Champs invalides." };
    const premier = parsed.error.issues[0];
    const cle = premier?.path[0];
    const champ =
      cle === "nom" || cle === "email" || cle === "message" || cle === "telephone"
        ? cle
        : undefined;
    return {
      ok: false,
      error: premier?.message || "Champs invalides.",
      ...(champ ? { champ } : {}),
    };
  }
  // Formulaire court : « Je préfère être rappelé(e) » sans numéro n'a pas de sens (personne à rappeler).
  const rappelCoche = court && ["on", "true", "oui"].includes(String(formData.get("rappel") ?? ""));
  if (rappelCoche && !parsed.data.telephone) {
    return {
      ok: false,
      error: "Indiquez votre téléphone pour être rappelé(e).",
      champ: "telephone",
    };
  }
  // Limite d'ENVOIS. Vérifié : par adresse exacte et large, plusieurs personnes d'une même
  // entreprise ne se gênent pas. Non vérifié : par connexion et serrée.
  const envois = await checkRateLimit(
    turnstilePassed ? `unified-contact:${ip}` : `unified-contact:non-verifie:${connexion}`,
    { limit: turnstilePassed ? 12 : 3, windowSec: 600 },
  );
  if (!envois.allowed) {
    return {
      ok: false,
      error:
        "Plusieurs demandes viennent d'être envoyées depuis cette connexion. Réessayez dans quelques minutes, ou écrivez à contact@axion-ia.com.",
    };
  }

  const data = parsed.data;
  // `contactName` reste « Prénom Nom » (plus de trente consommateurs le lisent) ;
  // prénom et nom de famille vont, chiffrés, dans `details.identite`.
  const identite =
    "prenom" in data
      ? {
          ...(data.civilite ? { civilite: data.civilite } : {}),
          prenom: data.prenom,
          nomFamille: data.nomFamille,
        }
      : null;
  const nomComplet = "prenom" in data ? `${data.prenom} ${data.nomFamille}` : data.nom;

  // Champs lus SEULEMENT pour la page d'un collaborateur : un SIRET invalide est ignoré (jamais
  // bloquant pour le visiteur), la case de rappel vaut « on » ou « true ».
  const siretBrut = equipe ? siretNet(String(formData.get("siret") ?? "")) : null;
  const siret = siretBrut && siretValide(siretBrut) ? siretBrut : null;
  const rappelValeur = equipe ? formData.get("rappelSouhaite") : null;
  const rappelSouhaite = rappelValeur === "on" || rappelValeur === "true";

  // 4 bis. Pièces jointes (2026-10-15) — le formulaire n'envoie que leur
  // ANNONCE (nom, taille) : les fichiers partiront du navigateur vers R2, sur des
  // URL délivrées plus bas. 🔑 Aucune URL sans Turnstile validé (le leurre et la
  // limite de fréquence sont déjà passés), ni sans annonce conforme, ni sans
  // stockage : la demande est enregistrée QUAND MÊME, ses pièces « non reçues ».
  // Sans fichier, rien ne change.
  const annonce = lireAnnoncePiecesJointes(formData);
  const envoisPossibles = annonce.pieces.length > 0 && turnstilePassed && isR2Configured();
  const motifSansEnvoi =
    annonce.nombre === 0 || envoisPossibles
      ? null
      : annonce.refus
        ? "annonce"
        : !turnstilePassed
          ? "turnstile"
          : "stockage";

  // 🔑 UNE SEULE FORME RANGÉE, pour les TROIS destinations de ce champ :
  //    la base (chiffrée), le CRM et la notification Telegram. Depuis que le
  //    formulaire accepte `06 12 34 56 78`, normaliser ici est ce qui évite
  //    que la même personne porte deux numéros différents selon l'écran qui
  //    la regarde — et que Will compose un national depuis l'étranger.
  const telephone = data.telephone ? normaliserTelephone(data.telephone) : null;
  const locale = parseLocale(data.locale);

  // 5. UTM funnel + referrerCity
  const c = await cookies();
  const utm = readUtmCookie(c.get(UTM_COOKIE_NAME)?.value);
  const refCity = c.get(REFERRER_CITY_COOKIE_NAME)?.value;
  const funnel: { utm?: typeof utm; referrerCity?: string; arrivee?: Arrivee } = {};
  if (Object.keys(utm).length > 0) funnel.utm = utm;
  // C7a : page et canal d'arrivée (cookie posé après « Accepter » seulement ; sans accord, rien).
  // Éteint par défaut ; aucune migration (la charge `details` est libre).
  if (arriveeActive()) {
    const arrivee = readArriveeCookie(c.get(UTM_COOKIE_NAME)?.value);
    if (arrivee) funnel.arrivee = arrivee;
  }
  if (refCity && refCity.length > 0 && refCity.length <= 120) funnel.referrerCity = refCity;

  const userAgent = (await headers()).get("user-agent") ?? null;

  // Ce qui fait « la même demande » : tout ce que la personne a rempli, et d'où elle écrit.
  const empreinte = empreinteDemande({
    data,
    nomComplet,
    telephone,
    rappelCoche,
    siret,
    rappelSouhaite,
    membre: equipe?.memberId ?? null,
    // Sans date de modification (navigateur, ancienne page) : nom et taille seuls.
    pieces: annonce.pieces.map((p) =>
      p.modifie === undefined ? [p.nom, p.taille] : [p.nom, p.taille, p.modifie],
    ),
    nombrePieces: annonce.nombre,
  });
  const recue: DemandeRecue = {
    equipe,
    ip,
    data,
    identite,
    nomComplet,
    siret,
    rappelCoche,
    rappelSouhaite,
    annonce,
    envoisPossibles,
    motifSansEnvoi,
    turnstilePassed,
    telephone,
    locale,
    utm,
    funnel,
    userAgent,
    empreinte,
  };
  return partagerEnvoi(empreinte && `${empreinte}:${envoisPossibles}`, () =>
    enregistrerEtPrevenir(recue),
  );
}

type DonneesContact =
  | z.infer<typeof unifiedContactSchema>
  | z.infer<typeof unifiedContactSchemaEquipe>
  | z.infer<typeof unifiedContactSchemaCourt>
  | z.infer<typeof unifiedContactSchemaHerite>;

/** Une demande contrôlée, prête à être enregistrée. */
interface DemandeRecue {
  equipe: EquipeResolue | undefined;
  ip: string;
  data: DonneesContact;
  identite: { civilite?: "madame" | "monsieur"; prenom: string; nomFamille: string } | null;
  nomComplet: string;
  siret: string | null;
  rappelCoche: boolean;
  rappelSouhaite: boolean;
  annonce: AnnoncePiecesJointes;
  envoisPossibles: boolean;
  motifSansEnvoi: string | null;
  turnstilePassed: boolean;
  telephone: string | null;
  locale: ReturnType<typeof parseLocale>;
  utm: ReturnType<typeof readUtmCookie>;
  funnel: { utm?: ReturnType<typeof readUtmCookie>; referrerCity?: string; arrivee?: Arrivee };
  userAgent: string | null;
  /** `null` : pas d'anti-doublon possible, la demande est créée. */
  empreinte: string | null;
}

/**
 * Écrit la demande, puis ses suites. 🔑 Rejouable : un double envoi, ou un nouvel essai après une
 * panne, repasse ici sur la MÊME ligne. Toute suite ajoutée doit porter un identifiant tiré de la
 * demande, sinon elle partirait deux fois.
 */
async function enregistrerEtPrevenir(recue: DemandeRecue): Promise<UnifiedContactState> {
  const { equipe, ip, data, identite, nomComplet, siret, rappelCoche, rappelSouhaite } = recue;
  const { annonce, envoisPossibles, motifSansEnvoi, turnstilePassed, telephone, locale } = recue;
  const { utm, funnel, userAgent, empreinte } = recue;

  // 6. Persist Submission (table polymorphe)
  try {
    const { submission, reprise } = await creerOuRetrouver(empreinte, {
      type: submissionTypeFor(data.type),
      locale,
      companyName: data.companyName ?? "—",
      contactName: encryptPii(nomComplet),
      contactEmail: encryptPii(data.email),
      contactEmailHash: hashEmailForLookup(data.email),
      contactPhone: telephone === null ? null : encryptPii(telephone),
      sector: data.companySector ?? null,
      employeesCount: data.companySize ?? null,
      details: {
        unifiedType: data.type,
        subType: data.subType,
        ville: data.ville,
        message: data.message,
        budgetIndicative: data.budgetIndicative,
        timingWeeks: data.timingWeeks,
        source: data.source,
        consentVersion: CONSENT_VERSION,
        // Formulaire court : la case « Je préfère être rappelé(e) » n'a pas de colonne ; elle voyage dans `details`.
        ...(rappelCoche ? { rappelSouhaite: true } : {}),
        ...(identite ? { [CLE_IDENTITE]: identitePourDetails(identite) } : {}),
        // Turnstile soft-fail : trace si le captcha n'a pas validé (audit abus).
        ...(turnstilePassed ? {} : { turnstilePassed: false }),
        // Pièces jointes (2026-10-15) : combien annoncées ; si aucune URL n'a été
        // délivrée, pourquoi (la console dit « pièces non reçues ») ; et, quand
        // elles vont arriver, le gabarit de l'accusé qui les attendra.
        ...(annonce.nombre > 0 ? { piecesJointesAnnoncees: annonce.nombre } : {}),
        ...(motifSansEnvoi ? { piecesJointesNonRecues: motifSansEnvoi } : {}),
        ...(envoisPossibles
          ? { [CLE_ACCUSE_DIFFERE]: equipe ? "contact-confirmed" : emailTemplateFor(data.type) }
          : {}),
        ...(Object.keys(funnel).length > 0 ? { funnel: funnel as unknown as object } : {}),
        // Aucune donnée du collaborateur ici : seulement son slug public.
        ...(equipe
          ? { equipe: { slug: equipe.slug, ...(siret ? { siret } : {}), rappelSouhaite } }
          : {}),
      } as object,
      ipAddress: ip,
      // hashIp défensif : ne doit JAMAIS faire échouer la capture du lead
      // (throw si IP_HASH_SALT absent). En cas d'échec → null + log.
      ipHash: safeHashIp(ip),
      userAgent,
    });

    // 6 ante. Page d'un collaborateur : enregistrement de la demande (corps provisoire, cf. E2).
    // Jamais bloquant : la demande est déjà en base.
    let issueEquipe: IssueEquipe | null = null;
    let rappelLe: string | undefined;
    let nomCollaborateur = "";
    let copieInterneMise = false;
    // Repli `/contact?depuis=equipe-<slug>` : pas de rattachement serveur, mais la source
    // `equipe-page:<slug>` retrouve le membre ; même copie interne (fail-soft).
    let pageRepli: { slug: string; apporteurId: string } | null = null;
    if (!equipe && data.source?.startsWith("equipe-page:")) {
      pageRepli = await resoudreMembreDepuisSource(data.source);
      if (pageRepli) {
        const copie = await envoyerCopieInterne({
          submissionId: submission.id,
          slug: pageRepli.slug,
          apporteurId: pageRepli.apporteurId,
          message: data.message ?? "",
          visiteur: nomComplet,
          entreprise: data.companyName ?? null,
          ville: data.ville ?? null,
          email: data.email,
          telephone,
        });
        nomCollaborateur = copie.nom;
        copieInterneMise = copie.mis;
      }
    }
    if (equipe) {
      let informe = false;
      // [DEM-1h] La fenêtre de 4 h de la personne s'ouvre pour une demande AVEC coordonnées (#7) ;
      // à la réception, rien n'est encore transmis : `informe` ne peut pas en tenir lieu.
      let avecCoordonnees = false;
      let regimeAppel: { promesseClientAt: Date | null } | undefined;
      let enregistrementEchoue = false;
      try {
        ({ informe, avecCoordonnees, regimeAppel } = await enregistrerDemandePage({
          submissionId: submission.id,
          membre: {
            id: equipe.memberId,
            slug: equipe.slug,
            prenom: equipe.prenom,
            apporteurReseauId: equipe.apporteurId,
            publicationConsentVersion: equipe.publicationConsentVersion,
            ...(equipe.provisoire ? { provisoire: true } : {}),
          },
          siret,
          rappelSouhaite,
          contact: { nom: nomComplet, email: data.email, telephone },
          message: data.message,
          ville: data.ville ?? null,
          entreprise: data.companyName ?? null,
        }));
      } catch (err) {
        enregistrementEchoue = true;
        Sentry.captureException(err, {
          tags: { action: "traiterContactUnifie", step: "demande-page", type: data.type },
        });
        // La ligne n'est pas écrite : la demande est à rattraper à la main. Alerte courte,
        // sans donnée personnelle (l'identifiant de la Submission seulement). Jamais bloquant.
        try {
          await alerterDemandeARattraper(submission.id);
        } catch {
          // Telegram muet : Sentry a déjà la trace.
        }
      }
      // « Qui appelle ? » : seulement sous le régime d'appel (sinon `null`, texte inchangé). Ne lève jamais.
      const quiAppelle = await lireQuiAppelleDeLaDemande(submission.id);
      // Copie interne à Axion-IA.com : TOUJOURS, quel que soit le motif « informé ».
      const copie = await envoyerCopieInterne({
        submissionId: submission.id,
        quiAppelle,
        slug: equipe.slug,
        apporteurId: equipe.apporteurId,
        message: data.message ?? "",
        visiteur: nomComplet,
        entreprise: data.companyName ?? null,
        ville: data.ville ?? null,
        email: data.email,
        telephone,
      });
      nomCollaborateur = copie.nom;
      copieInterneMise = copie.mis;
      issueEquipe = {
        prenom: equipe.prenom,
        informe,
        avecCoordonnees: false,
        // Sans coordonnées transmises, la personne n'est pas informée du souhait de rappel.
        rappelSouhaite: rappelSouhaite && avecCoordonnees,
      };
      // [DEM-1h] Interrupteur éteint (ou illisible) : textes actuels, aucun jour promis.
      if (rappelSouhaite && (await fenetreRappelAllumee())) {
        // [D10] Régime « garde + appel » : le jour vient de l'heure annoncée au client (`garde-demande.ts`), écrite sur
        // la ligne ; si elle n'est pas connue, phrase sans jour. Régime ancien : fenêtre de rappel, texte inchangé.
        if (regimeAppel) {
          if (regimeAppel.promesseClientAt) {
            const quand = instantRappelRegimeAppel(regimeAppel.promesseClientAt);
            issueEquipe.rappelJour = jourRappelEcran(quand, submission.submittedAt);
            rappelLe = jourRappelEmail(quand);
          }
        } else if (enregistrementEchoue && (await receptionAppelPeutEtreEnService())) {
          // Enregistrement en échec alors que la réception « appel » est en service (ou illisible) : le régime est
          // inconnu et aucune heure n'est écrite. Phrase SANS jour : jamais « aujourd'hui » sur une demande non enregistrée.
        } else {
          const quand = instantRappelAxion(submission.submittedAt, avecCoordonnees);
          issueEquipe.rappelJour = jourRappelEcran(quand, submission.submittedAt);
          rappelLe = jourRappelEmail(quand);
        }
      }
    }

    // 6bis. Synchro CRM (lot L2) — outbox locale, best-effort, JAMAIS bloquante.
    // Aucun try/catch ici : `syncFormSubmissionToCrm` ne lève pas, et ne fait
    // rien du tout tant que `CRM_SYNC_ENABLED` n'est pas à "true".
    await syncFormSubmissionToCrm({
      subjectRef: `site:submission:${submission.id}`,
      eventId: eventIdDeterministe(`form_submission:${submission.id}`),
      formType: crmFormTypeFor(data.type),
      occurredAt: submission.submittedAt,
      person: {
        email: data.email,
        fullName: nomComplet,
        ...(identite ? { firstName: identite.prenom, lastName: identite.nomFamille } : {}),
        phone: telephone,
      },
      company: {
        name: data.companyName ?? null,
        city: data.ville ?? null,
        sizeCategory: data.companySize ?? null,
        sector: data.companySector ?? null,
      },
      consent: {
        version: CONSENT_VERSION,
        at: submission.submittedAt,
        textRef: "unified-contact-form",
      },
      payload: {
        ...(data.subType ? { subType: data.subType } : {}),
        // Demande venue d'une page de collaborateur : une origine lisible, jamais `source`
        // (`equipe:<slug>` contient le prénom) ni aucune autre donnée du collaborateur.
        ...(equipe || data.source?.startsWith("equipe-page:")
          ? { origine: "page-collaborateur" }
          : data.source
            ? { source: data.source }
            : {}),
        ...(Object.keys(funnel).length > 0 ? { funnel } : {}),
      },
    });

    // 6 bis. REGISTRE DE PREUVE (lot L4) — best-effort, jamais bloquant. La
    // version vivait jusqu'ici dans `details.consentVersion`, un JSON : lisible
    // à l'unité, inexploitable pour répondre « prouvez le consentement de cette
    // personne ». Elle est désormais AUSSI dans un registre indexé par personne.
    await recordConsentEvent({
      id: uuidV5(submission.id, "consentement"),
      email: data.email,
      formRef: CONSENT_FORM_REFS.unifiedContact,
      consentVersion: CONSENT_VERSION,
      action: "optin",
      occurredAt: submission.submittedAt,
      ip,
      userAgent,
    });

    // 6 ter. Pièces jointes — les URL d'envoi, APRÈS la demande, jamais
    // bloquant : la demande est en base quoi qu'il arrive au stockage
    // (cf. `server/contact/pieces-jointes.ts`).
    let envoiPieces: EnvoisOuverts | null = null;
    // Demande reprise dont les pièces sont déjà entre les mains du premier envoi : leur accusé
    // partira avec leur nombre, donc pas d'accusé immédiat ici.
    const dejaAnnoncees =
      reprise && annonce.nombre > 0
        ? await lirePiecesDejaAnnoncees(submission.id).catch(() => ({
            traitees: true,
            nonRecues: annonce.nombre,
            aRedeposer: false,
          }))
        : null;
    if (envoisPossibles && (!dejaAnnoncees?.traitees || dejaAnnoncees.aRedeposer)) {
      try {
        envoiPieces = await ouvrirEnvoisPiecesJointes(submission.id, annonce.pieces);
        // Le premier envoi n'avait pas pu ouvrir ses pièces : l'accusé les attend désormais.
        if (reprise && !dejaAnnoncees) {
          const attente = JSON.stringify({
            [CLE_ACCUSE_DIFFERE]: equipe ? "contact-confirmed" : emailTemplateFor(data.type),
          });
          await prisma.$executeRaw`
            UPDATE submissions
            SET details = (details - 'piecesJointesNonRecues') || ${attente}::jsonb
            WHERE id = ${submission.id}::uuid`;
        }
      } catch (err) {
        // Plafond 24 h : déjà alerté (une fois par jour) par le module ; la
        // demande part, les pièces sont « non reçues ».
        if (!(err instanceof PlafondStockageAtteint)) {
          Sentry.captureException(err, {
            tags: { action: "submitUnifiedContactAction", step: "pieces-jointes", type: data.type },
          });
        }
      }
    }
    const piecesNonRecues = envoiPieces
      ? 0
      : dejaAnnoncees?.traitees
        ? dejaAnnoncees.nonRecues
        : annonce.nombre;

    // 7. Telegram notification — via hub typé (cf. ADR 0027).
    // dedupKey = submission.id : une demande reprise (double envoi, nouvel essai)
    // repasse ici, et l'alerte ne part qu'une fois.
    const category = notifCategoryFor(data.type);
    const notifPayload = {
      submissionId: submission.id,
      contactName: nomComplet,
      contactEmail: data.email,
      ...(telephone ? { contactPhone: telephone } : {}),
      // Le message INTÉGRAL (décision Will 15/10) : le salon « Clients » le
      // découpe en plusieurs messages au besoin. Les autres salons ne
      // l'affichent jamais (gabarit allégé du 11/10/2026).
      ...(data.message ? { message: data.message } : {}),
      ...(data.ville ? { ville: data.ville } : {}),
      ...(data.companyName ? { companyName: data.companyName } : {}),
      ...(data.companySize ? { companySize: data.companySize } : {}),
      ...(data.budgetIndicative ? { budgetIndicative: data.budgetIndicative } : {}),
      ...(data.timingWeeks ? { timingWeeks: data.timingWeeks } : {}),
      ...(data.subType ? { subType: data.subType } : {}),
      ...(data.source ? { source: data.source } : {}),
      // Rappel souhaité : visible de l'équipe dans l'alerte (salon « Clients »).
      ...(rappelCoche || rappelSouhaite ? { rappelSouhaite: true } : {}),
      // Demande venue d'une page de collaborateur : la ligne « Page de » du salon « Clients ».
      // Prénom seul (le libellé « Page de » est ajouté par le format) + nom complet et identifiant réseau.
      ...(equipe
        ? { pageDe: `${nomCollaborateur || equipe.prenom} · apporteur ${equipe.apporteurId}` }
        : pageRepli
          ? { pageDe: `${nomCollaborateur || pageRepli.slug} · apporteur ${pageRepli.apporteurId}` }
          : {}),
      // Copie interne réellement mise en file : seul cas où le doublon générique se tait.
      ...(copieInterneMise ? { copieInterneMise: true } : {}),
      // Le type de demande en clair, pour toutes les catégories (« Formation
      // IA » et « Coaching 1 to 1 » partagent INTERVENTION_REQUEST_SUBMITTED).
      formType: data.type,
      ...(data.companySector ? { companySector: data.companySector } : {}),
      ...(utm.utm_source ? { utmSource: utm.utm_source } : {}),
      ...(utm.utm_medium ? { utmMedium: utm.utm_medium } : {}),
      ...(utm.utm_campaign ? { utmCampaign: utm.utm_campaign } : {}),
      ...(utm.utm_content ? { utmContent: utm.utm_content } : {}),
      ...(funnel.referrerCity ? { referrerCity: funnel.referrerCity } : {}),
      submittedAt: submission.submittedAt.toISOString(),
      ...(category === "QUOTE_REQUEST_RECEIVED" && data.budgetIndicative
        ? { budget: data.budgetIndicative }
        : {}),
      locale,
      // Pièces jointes ANNONCÉES (2026-10-15) : le nombre seulement (règle du
      // 11/10/2026). L'alerte part tout de suite : elle n'attend pas les fichiers.
      // Les noms (ANNONCÉS, assainis) restent en fin de payload pour le salon
      // « Clients » (#1553) ; le format actuel ne les affiche pas.
      ...(annonce.nombre > 0 ? { piecesJointes: annonce.nombre } : {}),
      ...(annonce.pieces.length > 0 ? { piecesJointesNoms: annonce.pieces.map((p) => p.nom) } : {}),
    };
    // 7 & 8 = BEST-EFFORT : la notif Telegram et l'email de confirmation NE
    // DOIVENT PAS faire échouer la soumission (le lead est déjà en base). Un
    // échec (Redis/BullMQ/Telegram down) est loggé mais l'utilisateur voit
    // « Succès ». Décision Will 2026-07-01 (robustesse / zéro perte de lead).
    // Après la réponse (`after`) : les relances Telegram du salon « Clients »
    // ne doivent pas faire attendre le visiteur (relecture PR 1553).
    notifyApresReponse(
      {
        category,
        payload: notifPayload,
        dedupKey: submission.id,
      } as NotifyInput,
      "unified-contact",
    );

    // Des fichiers vont arriver : l'accusé les attend (il dira combien sont
    // reçus) — cf. `server/contact/accuse-contact.ts`. Sinon, il part maintenant.
    try {
      if (!envoiPieces && !dejaAnnoncees) {
        // Demande venue d'une page : toujours l'accusé fusionné, quel que soit le type (E2).
        let equipeAccuse: EquipeAccuse | undefined;
        if (equipe && issueEquipe) {
          const accord = await accordDuMembre(equipe.memberId);
          equipeAccuse = {
            prenom: equipe.prenom,
            ...(accord ? { accord } : {}),
            informe: issueEquipe.informe,
            rappelSouhaite: issueEquipe.rappelSouhaite,
            depuis: depuisEmailEquipe(equipe.slug),
            ...(rappelLe ? { rappelLe } : {}),
          };
        }
        const lien = { entityType: ENTITE_MESSAGE, entityId: submission.id };
        const jobId = `accuse-contact-${submission.id}`;
        // Demande reprise : un accusé resté en échec dans la file bloquerait le nouvel ajout.
        if (reprise) await retirerJobEmailEchoue(jobId);
        await enqueueEmail(
          equipe ? "contact-confirmed" : emailTemplateFor(data.type),
          data.email,
          locale,
          payloadAccuseContact({
            nom: nomComplet,
            ...(identite ?? {}),
            submissionId: submission.id,
            companyName: data.companyName,
            type: data.type,
            subType: data.subType,
            size: data.companySize,
            industry: data.companySector,
            equipe: equipeAccuse,
          }),
          // 🔑 L'entité liée (2026-09-18) : la fiche du message dit alors EXACTEMENT
          // si l'accusé est parti — cf. `admin-submissions/accuse-reception.ts`.
          // `jobId` : le même que l'accusé différé, un seul accusé par demande.
          { ...lien, jobId },
        );
      }
    } catch (mailErr) {
      console.error("[unified-contact] enqueueEmail best-effort a échoué:", mailErr);
      Sentry.captureException(mailErr, {
        tags: { action: "submitUnifiedContactAction", step: "email", type: data.type },
      });
    }

    return {
      ok: true,
      submissionId: submission.id,
      ...(envoiPieces ? { envoiPieces } : {}),
      ...(piecesNonRecues > 0 ? { piecesNonRecues } : {}),
      ...(issueEquipe ? { equipe: issueEquipe } : {}),
    };
  } catch (err) {
    // Seul un échec de l'écriture DB (capture du lead) arrive ici = vraie erreur.
    // Journal : un code court seulement, jamais l'erreur brute (elle peut contenir des données de la demande).
    // Le détail va à Sentry, qui le filtre.
    const code = (err as { code?: unknown } | null)?.code;
    console.error(
      `[unified-contact] échec persistance Submission (${typeof code === "string" ? code.slice(0, 16) : "sans-code"})`,
    );
    // Jamais l'erreur brute : elle peut reprendre les valeurs écrites (message, ville, entreprise).
    Sentry.captureException(
      new Error(
        `persistance Submission : ${err instanceof Error ? err.name : "erreur"} (${typeof code === "string" ? code.slice(0, 16) : "sans-code"})`,
      ),
      { tags: { action: "submitUnifiedContactAction", step: "persist", type: data.type, locale } },
    );
    return {
      ok: false,
      error: "Une erreur est survenue. Réessayez ou écrivez à contact@axion-ia.com.",
    };
  }
}
