/**
 * Qualiopi — Server Actions CRM clients (T2).
 *
 * createClientAction : crée un client prospect avec numérotation AXI-CLI-NNN.
 * updateClientAction : met à jour les champs éditoriaux.
 * Guards RBAC write + audit ActivityLog.
 */

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Prisma } from "../../../../prisma/generated/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { avecMessageDeRetour } from "@/features/dossier-client/message-de-retour";
import {
  AVERTISSEMENT_SIREN_CONTRAIRE,
  SIREN_SAISIE_LONGUEUR_MAX,
  checkSirenFormat,
  normalizeSiret,
  resoudreSiren,
  sirenContreditLeSiret,
  sirenDuClient,
} from "@/lib/siret";
import { siretField } from "@/lib/siret-schema";
import { premierMessageZod } from "@/lib/zod-message";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { SOURCE_ADRESSE_LIBRE } from "@/server/email-manuel/information";
import { inferOpcoDepuisTable } from "@/server/qualiopi/crm/naf-opco";
import { OPCO_IDS, isOpcoId, type OpcoId } from "@/server/qualiopi/financements/opco-referentiel";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import { DELAI_PAIEMENT_MAX_JOURS } from "@/server/qualiopi/financements/conditions-client";
import { retirerMembresEspaceClient } from "@/features/dossier-client/couper-acces-espace-client";
import { definirContactFacturation } from "@/server/qualiopi/crm/contact-facturation";
import { ErreurTraceAdresse } from "@/server/email-manuel/trace-effacement";
import {
  rafraichirEffectifInsee,
  type BaseEffectif,
  type ResultatReleveEffectif,
} from "@/server/qualiopi/crm/effectif-insee";
import {
  CHAMPS_ENTREPRISE,
  SELECT_CHAMPS_EMPLOYEUR,
  champsEmployeurRestants,
  compterPiecesClient,
  motsTries,
  raisonEmployeur,
  raisonPieces,
  type BasePieces,
} from "@/server/qualiopi/crm/changer-type-client";
import { chargeClientAvant, emettreFaitClient } from "@/server/partners-sync/producteurs/client";
import { journaliser, type ContexteJournal } from "@/server/journal/journaliser";
import { contexteRequeteQualiopi } from "@/server/qualiopi/journal/contexte-requete";
import {
  creerOuRetrouverClient,
  ErreurSirenDejaPris,
  exigerSirenLibre,
  type FicheProche,
} from "@/server/qualiopi/crm/porte-client";

type ActionResult<T> = { data: T } | { error: string };

const AVERTISSEMENT_NOM_CONTACT_INCHANGE =
  "L'adresse e-mail a changé, mais le nom du contact est inchangé : vérifiez qu'il s'agit bien de la même personne.";

// ─────────────────────────────────────────────────────────────────────────────
// Schémas Zod
// ─────────────────────────────────────────────────────────────────────────────

const COMPANY_SIZES = ["TPE", "PME", "ETI", "GRANDE_ENTREPRISE"] as const;
const CLIENT_TYPES = ["entreprise", "particulier"] as const;
const CLIENT_STATUTS = [
  "prospect",
  "devis_envoye",
  "client_actif",
  "client_inactif",
  "perdu",
] as const;

/**
 * Cohérence type × champs d'entreprise — garde SERVEUR.
 *
 * 🔴 Aujourd'hui, seule l'interface masque SIRET, NAF, taille, IDCC et OPCO
 * pour un particulier (`ClientEditForm`, `ClientBrancheForm`). Une Server Action
 * est appelable directement : masquer n'est pas interdire. C'est exactement le
 * défaut corrigé au Lot 10 sur les habilitations, appliqué ici aux données.
 *
 * Ce que ces champs signifient : un SIRET identifie un établissement, un IDCC
 * une convention collective de branche, un OPCO l'opérateur qui finance
 * l'obligation de formation d'un EMPLOYEUR. Aucun n'a de sens pour une personne
 * physique qui se forme à titre individuel — et un OPCO posé sur un particulier
 * produirait un dossier de financement qu'aucun financeur n'accepterait.
 *
 * ⚠️ La règle ne mord QUE si le type `particulier` est présent dans la charge :
 * une mise à jour qui ne touche pas au type ne peut pas être refusée à cause de
 * données historiques qu'elle ne modifie pas.
 */

function refuserChampsEntreprisePourParticulier(
  valeurs: Record<string, unknown>,
  ctx: z.RefinementCtx,
): void {
  if (valeurs["type"] !== "particulier") return;
  for (const champ of CHAMPS_ENTREPRISE) {
    const v = valeurs[champ];
    if (v === undefined || v === null || v === "") continue;
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [champ],
      message:
        `« ${champ} » ne s'applique pas à un particulier : ce champ identifie un employeur ` +
        `(établissement, branche, opérateur de compétences). Retirez-le, ou changez le type du client.`,
    });
  }
}

/** Prénom / nom de famille à la création : 80 caractères au plus, vide = absent. */
function texteSalutationCreation() {
  return z
    .string()
    .max(80)
    .transform((v) => (v.trim() === "" ? undefined : v.trim()))
    .optional();
}

const createClientSchema = z
  .object({
    /** entreprise (B2B) | particulier (B2C). Défaut entreprise. */
    type: z.enum(CLIENT_TYPES).optional(),
    raisonSociale: z.string().min(1).max(250),
    // Format + clé de Luhn + rejet des valeurs de remplissage. `max(14)` seul
    // acceptait « 00000000000000 », valeur réellement persistée en production, et
    // qui se propage jusqu'au `<ram:ID schemeID="0009">` du Factur-X — donc à une
    // facture non routable par la Plateforme Agréée. Reste FACULTATIF.
    siret: siretField.optional(),
    /**
     * SIREN saisi à la main (chantier visio). Facultatif : quand un SIRET est
     * saisi, le SIREN en est DÉRIVÉ (`resoudreSiren`) ; un SIREN qui le
     * contredit est refusé avec un message qui dit quoi corriger.
     */
    siren: z.string().max(20).optional(),
    nafCode: z.string().max(6).optional(),
    conventionCollective: z.string().max(200).optional(),
    /** Code IDCC de la branche (précise la convention collective). */
    idcc: z.string().max(10).optional(),
    secteur: z.string().max(200).optional(),
    taille: z.enum(COMPANY_SIZES).optional(),
    adresse: z.string().optional(),
    /** Ville et code postal : l'anti-doublon compare « même nom dans la même ville ». */
    adresseVille: z.string().max(120).optional(),
    adresseCodePostal: z.string().max(12).optional(),
    contactNom: z.string().max(200).optional(),
    contactEmail: z.string().email().optional(),
    contactTelephone: z.string().max(40).optional(),
    contactFonction: z.string().max(150).optional(),
    /**
     * Salutation des e-mails (R2) : données personnelles, saisies à part, JAMAIS déduites de
     * `contactNom`. Vide = absent (rien n'est transmis) ; civilité inconnue refusée.
     */
    contactCivilite: z
      .union([z.enum(["madame", "monsieur"]), z.literal("")])
      .transform((v) => (v === "" ? undefined : v))
      .optional(),
    contactPrenom: texteSalutationCreation(),
    contactNomFamille: texteSalutationCreation(),
    /**
     * OPCO saisi manuellement. Si absent, inféré depuis l'IDCC puis le NAF.
     *
     * `.min(1)` est BLOQUANT, pas cosmétique : une option vide de `<select>`
     * soumettrait `""`, qui serait écrit en base, continuerait d'afficher
     * « À déterminer » (chaîne vide falsy) et surtout désactiverait à vie la
     * ré-inférence de `updateClientAction` (sa garde teste `== null`). Un clic
     * suffirait à briquer le mécanisme.
     */
    opcoIdentifie: z.string().min(1).max(60).optional(),
    opcoNumeroAdherent: z.string().max(80).optional(),
    opcoEnveloppeAnnuelleCents: z.number().int().min(0).optional(),
    source: z.string().max(120).optional(),
    contexteIa: z.string().optional(),
    notes: z.string().optional(),
    /**
     * « Créer quand même » : motif exigé quand l'adresse e-mail est déjà connue
     * sur une autre fiche (≥ 10 caractères, journalisé). Sans effet sur un même
     * SIREN, qui reste refusé.
     */
    motifCreationForcee: z.string().max(300).optional(),
    /**
     * Contrat d'apporteur 2.6 (09/10/2026) : le formulaire de la console exige le SIRET d'une
     * entreprise française (la commission suit l'établissement). Les autres portes d'entrée
     * (synchronisation, devis) ne l'envoient pas : le passage des commissions alerte alors.
     */
    siretObligatoire: z.boolean().optional(),
  })
  .superRefine(refuserChampsEntreprisePourParticulier)
  .superRefine((v, ctx) => {
    if (v.siretObligatoire && v.type !== "particulier" && !v.siret)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["siret"],
        message:
          "Indiquez le SIRET de l'établissement (14 chiffres), ou choisissez « Hors de France » ou « Sans SIRET ».",
      });
  });

/** Prénom / nom de famille du contact : 80 caractères au plus, vide → `null`. */
function texteSalutation() {
  return z
    .string()
    .max(80)
    .transform((v) => (v.trim() === "" ? null : v.trim()))
    .nullable()
    .optional();
}

const updateClientSchema = z
  .object({
    id: z.string().uuid(),
    type: z.enum(CLIENT_TYPES).optional(),
    raisonSociale: z.string().min(1).max(250).optional(),
    // Même règle qu'à la création : la mise à jour est une porte d'entrée
    // distincte, elle doit être fermée séparément.
    //
    // `.nullable()` en PLUS ici : la chaîne vide rend `undefined` (= « champ non
    // transmis », donc « ne rien changer »), elle ne peut donc pas effacer. Sans
    // `null`, un SIRET erroné saisi une fois serait DÉFINITIF — et un futur écran
    // d'édition pré-rempli avec une valeur invalide (chantier V18) refuserait
    // toute modification de la fiche, y compris des champs sans rapport.
    siret: siretField.nullable().optional(),
    /** Voir `createClientSchema`. `null` efface — seulement sans SIRET. */
    siren: z.string().max(20).nullable().optional(),
    nafCode: z.string().max(6).optional(),
    conventionCollective: z.string().max(200).optional(),
    /** Code IDCC de la branche (précise la convention collective). */
    idcc: z.string().max(10).optional(),
    secteur: z.string().max(200).optional(),
    taille: z.enum(COMPANY_SIZES).optional(),
    adresse: z.string().optional(),
    /**
     * Fiche Modifier (lot A2) : champs déjà en base, jusque-là sans écrivain
     * console. `null` efface (la chaîne vide est traitée côté écran).
     */
    tvaIntracom: z
      .string()
      .max(40)
      .transform((t) => t.replace(/\s/g, "").toUpperCase())
      .refine(
        (t) => !t.startsWith("FR") || /^FR[0-9A-Z]{2}\d{9}$/.test(t),
        "Numéro de TVA : FR suivi de 11 caractères (ex. FR12 345678901).",
      )
      .nullable()
      .optional(),
    adresseRue: z.string().max(300).nullable().optional(),
    adresseCodePostal: z
      .string()
      .max(12)
      .refine((t) => /^\d{5}$/.test(t) || !/^\d+$/.test(t), "Code postal : 5 chiffres.")
      .nullable()
      .optional(),
    adresseVille: z.string().max(120).nullable().optional(),
    delaiPaiementJours: z
      .number({ invalid_type_error: "Délai de paiement : un nombre de jours est attendu." })
      .int("Délai de paiement : un nombre entier de jours est attendu.")
      .min(0, "Délai de paiement : il ne peut pas être négatif.")
      .max(
        DELAI_PAIEMENT_MAX_JOURS,
        "Délai de paiement : 60 jours au plus (art. L441-10 du code de commerce).",
      )
      .nullable()
      .optional(),
    /** Acompte de 0 à 100 % toujours possible (décision de Will). */
    tauxAcomptePct: z
      .number({ invalid_type_error: "Acompte : un pourcentage est attendu." })
      .int("Acompte : un pourcentage entier est attendu.")
      .min(0, "Acompte : il ne peut pas être négatif.")
      .max(100, "Acompte : 100 % au plus.")
      .nullable()
      .optional(),
    modeFacturation: z.enum(["acompte_solde", "solde_unique"]).nullable().optional(),
    contactNom: z.string().max(200).optional(),
    /**
     * `.nullable()` en PLUS, exactement pour le motif déjà écrit sur `siret` : la
     * chaîne vide rend `undefined` (= « ne rien changer »), elle ne peut donc pas
     * effacer, et sans `null` une adresse saisie par erreur serait DÉFINITIVE.
     *
     * 🔴 Ici l'enjeu est plus lourd que pour le SIRET : c'est à cette adresse que
     * part le LIEN DE SIGNATURE du devis. Une adresse fautive qu'on ne peut pas
     * retirer laisserait l'écran d'édition proposer d'envoyer un engagement
     * contractuel à un destinataire dont on sait qu'il est faux.
     */
    contactEmail: z.string().email().nullable().optional(),
    contactTelephone: z.string().max(40).optional(),
    contactFonction: z.string().max(150).optional(),
    /**
     * Salutation des e-mails (B4) : « Bonjour Madame Dupont, ». Saisis à part,
     * JAMAIS déduits de `contactNom`. Vide → `null` (efface) ; civilité inconnue refusée.
     */
    contactCivilite: z
      .union([z.enum(["madame", "monsieur"]), z.literal("")])
      .transform((v) => (v === "" ? null : v))
      .optional(),
    contactPrenom: texteSalutation(),
    contactNomFamille: texteSalutation(),
    /**
     * Voir createClientSchema pour `.min(1)`.
     *
     * `.nullable()` en PLUS ici, et c'est structurant : `null` signifie
     * « remettre en inféré » — on efface la saisie ET on relance le calcul.
     * Sans lui, un OPCO saisi par erreur serait définitif via l'interface (la
     * ré-inférence refuse par construction de toucher une valeur non vide), sur
     * une pièce opposable au financeur et à l'auditeur.
     */
    opcoIdentifie: z.string().min(1).max(60).nullable().optional(),
    /** Lot A7b : `null` efface (bloc « Branche et OPCO » de la fiche). */
    opcoNumeroAdherent: z.string().max(80).nullable().optional(),
    /** CENTIMES entiers ; `null` efface. Un montant en euros à virgule est refusé. */
    opcoEnveloppeAnnuelleCents: z
      .number({ invalid_type_error: "Enveloppe annuelle : un montant est attendu." })
      .int("Enveloppe annuelle : montant en centimes entiers attendu.")
      .min(0, "Enveloppe annuelle : elle ne peut pas être négative.")
      // Colonne `Int` Postgres (32 bits) : au-delà, message clair plutôt qu'une erreur brute.
      .max(2_147_483_647, "Enveloppe annuelle : montant trop élevé.")
      .nullable()
      .optional(),
    /**
     * Lot A7b — adhésion à l'offre de services d'OPCO Mobilités et versement
     * volontaire : `null` = non renseigné (jamais « non »). Leur date de saisie
     * est posée par le serveur.
     */
    opcoAdhesionOffreMobilites: z.boolean().nullable().optional(),
    opcoVersementVolontaire: z.boolean().nullable().optional(),
    /**
     * OPCO TYPÉ (lot OPCO A1) : l'un des 11 du référentiel, `null` efface.
     * Indépendant d'`opcoIdentifie` : l'un ne recopie ni n'écrase l'autre.
     */
    opco: z.enum(OPCO_IDS).nullable().optional(),
    /**
     * Effectif salarié (niveau SIREN), entier ≥ 0 ; `null` efface. Sa source
     * (`saisie`) et sa date de relevé sont posées par le serveur, jamais
     * transmises par l'écran.
     */
    effectif: z
      .number({ invalid_type_error: "Effectif : un nombre entier est attendu." })
      .int("Effectif : un nombre entier est attendu.")
      .min(0, "Effectif : il ne peut pas être négatif.")
      .nullable()
      .optional(),
    statut: z.enum(CLIENT_STATUTS).optional(),
    source: z.string().max(120).optional(),
    contexteIa: z.string().optional(),
    notes: z.string().optional(),
    besoinsIdentifies: z.unknown().optional(),
    /**
     * Applique-t-on les pénalités de retard (art. L.441-10) à ce client ?
     *
     * 🔴 `false` par défaut au schéma, et ce défaut est une décision produit :
     * facturer des pénalités à tout le monde est commercialement destructeur. On
     * coche client par client.
     *
     * ⚠️ Gouverne l'APPLICATION des frais (montant chiffré dans une relance et sur
     * la fiche client), JAMAIS la MENTION légale — obligatoire sur toute facture
     * entre professionnels et imprimée sans condition. Cf. `financements/penalites.ts`.
     */
    penalitesRetardActives: z.boolean().optional(),
  })
  .superRefine(refuserChampsEntreprisePourParticulier);

// ─────────────────────────────────────────────────────────────────────────────
// Actions
// ─────────────────────────────────────────────────────────────────────────────

/** Une fiche proche, telle que l'écran l'affiche (« c'est peut-être déjà… »). */
export type FicheProcheAffichee = FicheProche;

/**
 * Résultat de la création. En cas de refus, `proches` dit POURQUOI et vers
 * quelle fiche aller ; `motifRequis` dit que « créer quand même » est possible
 * avec un motif (signal « même adresse e-mail »), jamais pour un même SIREN.
 */
export type ResultatCreationClient =
  | { data: { id: string; numero: string } }
  | { error: string; proches?: FicheProcheAffichee[]; motifRequis?: boolean };

/**
 * Crée un client prospect — PAR LA PORTE UNIQUE (`creerOuRetrouverClient`).
 * - Même SIREN qu'une fiche existante : refus, avec la fiche à ouvrir.
 * - Même adresse e-mail : refus, sauf motif de « créer quand même » journalisé.
 * - Numéro alloué séquentiellement : AXI-CLI-NNN (borne haute + 1, sans millésime).
 * - opcoIdentifie inféré via inferOpcoDepuisTable (IDCC lu dans `idcc_opco`,
 *   repli NAF) si absent.
 * - Statut initial : prospect.
 * - Le contact saisi devient la première personne de la fiche et son contact
 *   de facturation (`definirContactFacturation`, même transaction).
 */
export async function createClientAction(
  // `z.input` et non `z.infer` : `siretField` porte un `.transform()`, donc le
  // type d'ENTRÉE (ce que l'appelant fournit) diverge du type de SORTIE (ce que
  // Zod rend). Avec `exactOptionalPropertyTypes`, `z.infer` compilerait par
  // coïncidence aujourd'hui et casserait au premier champ transformé suivant.
  input: z.input<typeof createClientSchema>,
): Promise<ResultatCreationClient> {
  const session = await requireAdminWrite();
  const parsed = createClientSchema.safeParse(input);
  // Remonter le message du premier champ fautif : avec « Données invalides » en
  // dur, l'admin ne saurait pas que c'est le SIRET qui est refusé, et la
  // validation serait active mais inexploitable. Surface admin-only.
  if (!parsed.success) return { error: premierMessageZod(parsed.error) };
  const v = parsed.data;

  // SIREN (chantier visio) : dérivé du SIRET quand il y en a un ; un SIREN
  // saisi qui le contredit est refusé AVANT toute écriture.
  const sirenResolu = resoudreSiren(v.siret, v.siren);
  if (!sirenResolu.ok) return { error: sirenResolu.message };
  const siren = sirenResolu.siren;

  // Inférer l'OPCO si non fourni manuellement. L'IDCC prime : c'est la
  // convention collective qui rattache légalement à un OPCO.
  const opcoIdentifie =
    v.opcoIdentifie ?? (await inferOpcoDepuisTable(prisma, { idcc: v.idcc, naf: v.nafCode }));
  // Lot A7a : l'inférence pose AUSSI l'OPCO typé (une fiche neuve n'en a pas).
  // Une saisie en texte n'est pas une inférence : elle ne le pose pas.
  const opcoTypeInfere =
    v.opcoIdentifie === undefined && isOpcoId(opcoIdentifie) ? opcoIdentifie : null;

  // ⚠️ `numero` est alloué PAR LA PORTE, dans sa transaction, avec la même
  // borne haute que V20 (série `client` sans millésime : voir `nextNumero`).
  const resultat = await creerOuRetrouverClient(
    prisma,
    {
      raisonSociale: v.raisonSociale,
      ...(v.type !== undefined ? { type: v.type } : {}),
      ...(v.siret !== undefined ? { siret: v.siret } : {}),
      ...(siren !== undefined ? { siren } : {}),
      ...(v.nafCode !== undefined ? { nafCode: v.nafCode } : {}),
      ...(v.conventionCollective !== undefined
        ? { conventionCollective: v.conventionCollective }
        : {}),
      ...(v.idcc !== undefined ? { idcc: v.idcc } : {}),
      ...(v.secteur !== undefined ? { secteur: v.secteur } : {}),
      ...(v.taille !== undefined ? { taille: v.taille } : {}),
      ...(v.adresse !== undefined ? { adresse: v.adresse } : {}),
      ...(v.adresseVille !== undefined ? { adresseVille: v.adresseVille } : {}),
      ...(v.adresseCodePostal !== undefined ? { adresseCodePostal: v.adresseCodePostal } : {}),
      ...(opcoIdentifie !== null ? { opcoIdentifie } : {}),
      ...(opcoTypeInfere !== null ? { opco: opcoTypeInfere } : {}),
      ...(v.opcoNumeroAdherent !== undefined ? { opcoNumeroAdherent: v.opcoNumeroAdherent } : {}),
      ...(v.opcoEnveloppeAnnuelleCents !== undefined
        ? { opcoEnveloppeAnnuelleCents: v.opcoEnveloppeAnnuelleCents }
        : {}),
      ...(v.source !== undefined ? { source: v.source } : {}),
      ...(v.contexteIa !== undefined ? { contexteIa: v.contexteIa } : {}),
      ...(v.notes !== undefined ? { notes: v.notes } : {}),
    },
    {
      ...(v.contactNom !== undefined ? { nom: v.contactNom } : {}),
      ...(v.contactEmail !== undefined ? { email: v.contactEmail } : {}),
      ...(v.contactTelephone !== undefined ? { telephone: v.contactTelephone } : {}),
      ...(v.contactFonction !== undefined ? { fonction: v.contactFonction } : {}),
      ...(v.contactCivilite !== undefined ? { civilite: v.contactCivilite } : {}),
      ...(v.contactPrenom !== undefined ? { prenom: v.contactPrenom } : {}),
      ...(v.contactNomFamille !== undefined ? { nomFamille: v.contactNomFamille } : {}),
    },
    {
      parAdminId: session.userId,
      ...(v.motifCreationForcee !== undefined
        ? { motifCreationForcee: v.motifCreationForcee }
        : {}),
    },
  );

  if (resultat.statut === "refuse_siren") {
    return { error: resultat.message, proches: [resultat.fiche] };
  }
  if (resultat.statut === "motif_requis") {
    return { error: resultat.message, proches: [...resultat.proches], motifRequis: true };
  }

  await logQualiopiActivity({
    action: "qualiopi.client.create",
    targetType: "Client",
    targetId: resultat.id,
    changes: {
      numero: resultat.numero,
      // Type de départ de la fiche. Absent de la saisie : la valeur par défaut de la base.
      type: v.type ?? "entreprise",
      // Pour un particulier, la « raison sociale » est le NOM d'une personne : jamais au journal.
      ...(v.type === "particulier"
        ? { nomDePersonneNonRecopie: true }
        : { raisonSociale: v.raisonSociale }),
      opcoIdentifie,
      ...(opcoTypeInfere !== null ? { opco: opcoTypeInfere } : {}),
      ...(siren !== undefined ? { siren } : {}),
      ...(resultat.creationForcee ? { creationForcee: true } : {}),
      // Identité de salutation : une donnée personnelle, jamais écrite en clair au journal.
      ...(v.contactCivilite !== undefined ? { contactCivilite: { modifie: true } } : {}),
      ...(v.contactPrenom !== undefined ? { contactPrenom: { modifie: true } } : {}),
      ...(v.contactNomFamille !== undefined ? { contactNomFamille: { modifie: true } } : {}),
    },
    session,
  });

  // Lot OPCO A7d : effectif relevé à l'INSEE (borne basse de la tranche) si la
  // fiche a un SIREN. APRÈS la création, jamais sur son chemin : l'annuaire est
  // borné à 3 s, et une panne — ou toute exception — laisse la fiche telle quelle.
  // Lot A9 : la même règle de lecture que la fiche (`sirenDuClient`).
  if (sirenDuClient({ siren: siren ?? null, siret: v.siret ?? null }) !== null) {
    await releverEffectifInseeEtTracer(resultat.id, session).catch(() => null);
  }

  return { data: { id: resultat.id, numero: resultat.numero } };
}

/** Relève l'effectif INSEE et trace l'écriture quand il y en a une. */
async function releverEffectifInseeEtTracer(
  clientId: string,
  session: { userId: string; role: string },
): Promise<ResultatReleveEffectif> {
  const r = await rafraichirEffectifInsee(prisma as unknown as BaseEffectif, clientId);
  if (r.statut === "pose") {
    await logQualiopiActivity({
      action: "qualiopi.client.effectif_insee",
      targetType: "Client",
      targetId: clientId,
      changes: { effectif: r.effectif, effectifSource: "insee", trancheInsee: r.tranche },
      session,
    });
  }
  return r;
}

/** Message affiché après « Rafraîchir depuis l'INSEE », par issue. */
const MESSAGE_RELEVE_EFFECTIF: Record<ResultatReleveEffectif["statut"], string> = {
  pose: "Effectif relevé à l'INSEE.",
  saisie_conservee:
    "L'effectif a été saisi à la main : il est conservé. Effacez-le pour reprendre le relevé INSEE.",
  sans_siren: "Le relevé INSEE demande une entreprise dont le SIREN est connu.",
  indisponible: "L'annuaire des entreprises ne répond pas pour l'instant. Réessayez plus tard.",
  tranche_inconnue: "L'INSEE ne publie pas de tranche d'effectif pour ce SIREN.",
};

/**
 * « Rafraîchir depuis l'INSEE » (lot OPCO A7d). Seul autre moment, avec la
 * création, où l'annuaire est interrogé pour l'effectif. Une saisie n'est
 * jamais écrasée (garde dans `rafraichirEffectifInsee`).
 */
export async function rafraichirEffectifInseeAction(
  clientId: string,
): Promise<
  { data: { statut: ResultatReleveEffectif["statut"]; message: string } } | { error: string }
> {
  const session = await requireAdminWrite();
  if (!z.string().uuid().safeParse(clientId).success) return { error: "Client introuvable." };
  try {
    const r = await releverEffectifInseeEtTracer(clientId, session);
    return { data: { statut: r.statut, message: MESSAGE_RELEVE_EFFECTIF[r.statut] } };
  } catch {
    return { error: MESSAGE_RELEVE_EFFECTIF.indisponible };
  }
}

const AVERTISSEMENT_ACCES_FERMES = "Les accès à l'espace client ont été fermés.";

/** La trace d'un changement de SIREN ou de SIRET n'a pas pu être écrite : la transaction est annulée. */
class ErreurTraceSiren extends Error {
  constructor() {
    super(
      "La fiche n'a pas été enregistrée : la trace du changement de SIREN ou de SIRET n'a pas pu être écrite. Aucune modification faite. Réessayez ; si le refus persiste, signalez-le.",
    );
    this.name = "ErreurTraceSiren";
  }
}

/** Joue une étape de la trace ; en échec, un refus lisible (l'erreur d'origine peut citer des valeurs). */
async function exigerTraceSiren<T>(etape: () => Promise<T>): Promise<T> {
  try {
    return await etape();
  } catch (err) {
    console.error(
      "[qualiopi.client.siren_change] fiche non modifiée, trace impossible :",
      err instanceof Error ? err.name : "erreur",
    );
    throw new ErreurTraceSiren();
  }
}

/**
 * ADR 0086, point 13 : un SIREN remplacé ou vidé, ou le SIRET d'une autre entreprise, ferme tous les
 * accès à l'espace client. Relit la fiche, que l'appelant a DÉJÀ verrouillée. Rend ce qui doit être
 * tracé, `null` si l'entreprise ne change pas.
 */
async function fermerAccesSiAutreEntreprise(
  tx: Prisma.TransactionClient,
  id: string,
  ecrit: { readonly siren: string | null | undefined; readonly siret: string | null | undefined },
  parAdminId: string,
) {
  const enBase = await tx.client.findUnique({
    where: { id },
    select: { siren: true, siret: true },
  });
  const sirenBrut = enBase?.siren ?? null;
  const siretAvant = enBase?.siret ?? null;
  const sirenAvant = sirenDuClient({ siren: sirenBrut, siret: siretAvant });
  const sirenApres = sirenDuClient({
    siren: ecrit.siren !== undefined ? ecrit.siren : sirenBrut,
    siret: ecrit.siret !== undefined ? ecrit.siret : siretAvant,
  });
  // Lot A9 : le SIREN en base est conservé, mais le SIRET écrit désigne une autre entreprise. Le même
  // SIRET réenregistré ne compte pas : chaque enregistrement de la fiche couperait les accès.
  const sirenDuSiretEcrit = sirenDuClient({ siret: ecrit.siret ?? null });
  const siretDUneAutre =
    sirenAvant !== null &&
    sirenDuSiretEcrit !== null &&
    sirenDuSiretEcrit !== sirenAvant &&
    normalizeSiret(ecrit.siret ?? "") !== normalizeSiret(siretAvant ?? "");
  if (sirenAvant === sirenApres && !siretDUneAutre) return null;

  // Premier SIREN posé (aucun avant) : la même entreprise, enfin identifiée. Rien n'est coupé.
  const accesEspaceClientRetires =
    sirenAvant === null
      ? 0
      : await retirerMembresEspaceClient(tx, { clientId: id }, "entreprise_changee", parAdminId);
  // Mal formé, le SIREN en base compte comme vide ; la trace garde ce qui était écrit.
  const malForme = sirenBrut !== null && sirenDuClient({ siren: sirenBrut }) === null;
  return {
    sirenAvant,
    ...(malForme ? { sirenAvantBrut: sirenBrut } : {}),
    sirenApres,
    ...(siretDUneAutre ? { siretAvant, siretApres: ecrit.siret } : {}),
    accesEspaceClientRetires,
  };
}

/**
 * Met à jour les champs éditoriaux d'un client existant
 * (notes, contexteIa, statut, coordonnées, OPCO, etc.).
 */
export async function updateClientAction(
  // `z.input` : voir createClientAction (transform sur siretField).
  input: z.input<typeof updateClientSchema>,
): Promise<ActionResult<{ id: string; avertissement?: string }>> {
  const session = await requireAdminWrite();
  const parsed = updateClientSchema.safeParse(input);
  if (!parsed.success) return { error: premierMessageZod(parsed.error) };
  const { id, ...fields } = parsed.data;

  // Le type ne change plus ici : `changerTypeClientAction` vérifie pièces, fusion et champs
  // d'employeur sous verrou. Le MÊME type passe (les formulaires qui le renvoient restent valides).
  if (fields.type !== undefined) {
    const typeEnBase = (await prisma.client.findUnique({ where: { id }, select: { type: true } }))
      ?.type;
    if (typeEnBase !== undefined && typeEnBase !== fields.type) {
      return { error: "Utilisez « Changer le type » : le type d'une fiche ne se modifie pas ici." };
    }
  }

  // ── SIREN (chantier visio) ────────────────────────────────────────────────
  //  • SIRET transmis        → SIREN dérivé ; un SIREN saisi contraire = refus
  //  • SIRET effacé (`null`) → le SIREN n'est touché que s'il est transmis
  //  • SIREN seul            → comparé au SIRET déjà en base
  //  • Lot A9 : SIRET transmis SANS SIREN (formulaire « Éditer ») et SIREN en
  //    base qui le contredit → le SIREN en base est CONSERVÉ, avec un
  //    avertissement ; jamais écrasé en silence par le SIRET.
  let sirenAEcrire: string | null | undefined;
  let avertissement: string | undefined;
  if (typeof fields.siret === "string") {
    const r = resoudreSiren(fields.siret, fields.siren);
    if (!r.ok) return { error: r.message };
    sirenAEcrire = r.siren;
    if (fields.siren === undefined && sirenAEcrire !== undefined) {
      const enBase =
        (await prisma.client.findUnique({ where: { id }, select: { siren: true } }))?.siren ?? null;
      if (sirenContreditLeSiret({ siren: enBase, siret: fields.siret })) {
        sirenAEcrire = undefined;
        avertissement = AVERTISSEMENT_SIREN_CONTRAIRE;
      }
    }
  } else if (fields.siren !== undefined) {
    const enBase =
      fields.siret === null
        ? null
        : ((
            await prisma.client.findUnique({
              where: { id },
              select: { siret: true },
            })
          )?.siret ?? null);
    if (fields.siren === null || fields.siren.trim() === "") {
      if (enBase !== null) {
        return {
          error:
            "SIREN : il est tiré du SIRET de la fiche. Pour l'effacer, effacez d'abord le SIRET.",
        };
      }
      sirenAEcrire = null;
    } else {
      const r = resoudreSiren(enBase, fields.siren);
      if (!r.ok) return { error: r.message };
      sirenAEcrire = r.siren;
    }
  }

  // La provenance « email-manuel » porte l'obligation d'informer la personne : elle ne change pas.
  if (fields.source !== undefined && fields.source !== SOURCE_ADRESSE_LIBRE) {
    const enBase = await prisma.client.findUnique({ where: { id }, select: { source: true } });
    if (enBase?.source === SOURCE_ADRESSE_LIBRE) {
      return {
        error:
          "La provenance « email-manuel » ne se change pas : elle rappelle que cette personne doit être informée de l'origine de son adresse.",
      };
    }
  }

  // P-5 : une fiche dont le type EN BASE est « particulier » ne reçoit ni SIREN
  // ni SIRET, même si la charge ne dit rien du type (« C'est elle » ne
  // transmet que le SIREN de l'annuaire). Repasser la fiche en entreprise dans
  // la même charge N'EST PLUS possible : le type ne change que par `changerTypeClientAction`.
  // Lot OPCO A1 : même règle pour l'effectif et l'OPCO typé, qui n'ont de sens
  // que pour un employeur — refus SERVEUR, pas seulement masquage du formulaire.
  // Lot A7b : même règle pour l'enveloppe, le n° d'adhérent et les deux faits OPCO.
  const identifiantEntreprise =
    (typeof sirenAEcrire === "string" && sirenAEcrire !== "") ||
    (typeof fields.siret === "string" && fields.siret !== "") ||
    (typeof fields.tvaIntracom === "string" && fields.tvaIntracom.trim() !== "") ||
    typeof fields.effectif === "number" ||
    typeof fields.opco === "string" ||
    typeof fields.opcoEnveloppeAnnuelleCents === "number" ||
    (typeof fields.opcoNumeroAdherent === "string" && fields.opcoNumeroAdherent !== "") ||
    typeof fields.opcoAdhesionOffreMobilites === "boolean" ||
    typeof fields.opcoVersementVolontaire === "boolean";
  if (identifiantEntreprise && fields.type !== "entreprise") {
    const typeEnBase =
      fields.type ??
      (await prisma.client.findUnique({ where: { id }, select: { type: true } }))?.type;
    if (typeEnBase === "particulier") {
      return {
        error:
          "Cette fiche est celle d'un particulier : un SIREN, un SIRET, un numéro de TVA, un effectif ou un OPCO ne s'y pose pas. " +
          "Changez d'abord le type du client si c'est une entreprise.",
      };
    }
  }

  // ── OPCO : trois entrées possibles, UNE seule sortie (`opcoAEcrire`) ───────
  //  • chaîne  → saisie explicite de l'admin, écrite telle quelle
  //  • null    → option « — (inféré) » : on efface la saisie ET on recalcule
  //  • absente → on ne recalcule QUE si le champ est vide en base
  //
  // La ré-inférence sur champ vide est le vrai correctif de F6 : sans elle, un
  // client créé sans NAF restait « À déterminer » à vie, même une fois sa
  // branche saisie — l'inférence ne tournait QU'À LA CRÉATION.
  //
  // 🔴 La garde « seulement si vide » est NON NÉGOCIABLE : sans elle, une
  // correction manuelle d'OPCO serait silencieusement annulée au prochain
  // enregistrement de la branche. Le `trim() === ""` couvre les lignes
  // historiques où une chaîne vide a pu être écrite (le schéma l'autorisait).
  let opcoAEcrire: string | null | undefined;
  // Lot A7a : quand l'INFÉRENCE écrit `opcoIdentifie`, elle pose aussi l'OPCO
  // typé — seulement s'il est vide en base et absent de la charge. 🔴 Une saisie
  // de l'OPCO typé n'est JAMAIS écrasée (y compris par « remettre en inféré ») :
  // faute d'origine « inféré / confirmé » en base, une valeur posée est traitée
  // comme une saisie.
  let opcoTypeInfere: OpcoId | undefined;
  if (typeof fields.opcoIdentifie === "string") {
    opcoAEcrire = fields.opcoIdentifie;
  } else if (
    fields.opcoIdentifie === null ||
    fields.nafCode !== undefined ||
    fields.idcc !== undefined
  ) {
    const reinferenceDemandee = fields.opcoIdentifie === null;
    const actuel = await prisma.client.findUnique({
      where: { id },
      select: { nafCode: true, idcc: true, opcoIdentifie: true, opco: true },
    });
    if (
      actuel !== null &&
      (reinferenceDemandee || actuel.opcoIdentifie == null || actuel.opcoIdentifie.trim() === "")
    ) {
      const infere = await inferOpcoDepuisTable(prisma, {
        idcc: fields.idcc ?? actuel.idcc,
        naf: fields.nafCode ?? actuel.nafCode,
      });
      // Sur demande explicite on écrit même `null` (retour à « à déterminer ») ;
      // sinon on n'écrit que si l'inférence a trouvé quelque chose.
      if (reinferenceDemandee || infere !== null) opcoAEcrire = infere;
      if (fields.opco === undefined && actuel.opco == null && isOpcoId(infere)) {
        opcoTypeInfere = infere;
      }
    }
  }

  // ── Effectif (lot OPCO A1) : la provenance suit la valeur ─────────────────
  // Saisi en console → source `saisie`, relevé daté du jour civil de Paris
  // (colonne `@db.Date`, donc minuit UTC). Effacé → source et date effacées :
  // une date de relevé sans effectif ne dirait rien de vrai.
  const effectifAEcrire =
    fields.effectif === undefined
      ? {}
      : fields.effectif === null
        ? { effectif: null, effectifSource: null, effectifReleveLe: null }
        : {
            effectif: fields.effectif,
            effectifSource: "saisie" as const,
            effectifReleveLe: new Date(`${parisDateISO(new Date())}T00:00:00.000Z`),
          };

  // ── Offre Mobilités / versement volontaire (lot OPCO A7b) ──────────────────
  // La date de saisie suit les deux faits : jour civil de Paris, posée ici.
  const adhesionsTransmises =
    fields.opcoAdhesionOffreMobilites !== undefined || fields.opcoVersementVolontaire !== undefined;
  const adhesionsAEcrire = adhesionsTransmises
    ? {
        ...(fields.opcoAdhesionOffreMobilites !== undefined
          ? { opcoAdhesionOffreMobilites: fields.opcoAdhesionOffreMobilites }
          : {}),
        ...(fields.opcoVersementVolontaire !== undefined
          ? { opcoVersementVolontaire: fields.opcoVersementVolontaire }
          : {}),
        opcoAdhesionsRenseigneesLe: new Date(`${parisDateISO(new Date())}T00:00:00.000Z`),
      }
    : {};

  // ── Contact : par la fonction unique, jamais en écriture directe ──────────
  // `Client.contact*` est la COPIE du contact de facturation (dossier client,
  // PA-1). Les écrire ici à côté de lui ferait deux vérités.
  const contactTransmis =
    fields.contactNom !== undefined ||
    fields.contactEmail !== undefined ||
    fields.contactTelephone !== undefined ||
    fields.contactFonction !== undefined ||
    fields.contactCivilite !== undefined ||
    fields.contactPrenom !== undefined ||
    fields.contactNomFamille !== undefined;

  let nomAVerifier = false;
  let identiteContactVidee = false;
  // Type relu à l'écriture. Sans certitude, le nom est traité comme celui d'une personne.
  let ficheEntreprise = false;
  const identifiantTransmis = sirenAEcrire !== undefined || fields.siret !== undefined;
  let accesFermes = 0;
  try {
    // Lu AVANT la transaction : les en-têtes n'ont pas à allonger les verrous.
    const contexte: ContexteJournal | null = identifiantTransmis
      ? await exigerTraceSiren(contexteRequeteQualiopi)
      : null;
    await prisma.$transaction(async (tx) => {
      // B18 : un SIREN écrit sur une fiche EXISTANTE passe par le même verrou et
      // la même recherche que la création — jamais deux fiches vivantes au même
      // SIREN (« C'est elle », SIRET saisi dans « Éditer »).
      if (typeof sirenAEcrire === "string") await exigerSirenLibre(tx, id, sirenAEcrire);
      // Espace client (ADR 0086, point 13). Verrous : SIREN, puis fiche, puis membres. FOR UPDATE dès le
      // premier : le retrait des accès l'exige, et un verrou qui se renforce s'interbloque avec l'ajout
      // d'une facture (40P01).
      let traceSiren: Awaited<ReturnType<typeof fermerAccesSiAutreEntreprise>> = null;
      if (identifiantTransmis) {
        await tx.$queryRaw`SELECT 1 FROM clients WHERE id = ${id}::uuid FOR UPDATE`;
        const ecrit = { siren: sirenAEcrire, siret: fields.siret };
        traceSiren = await fermerAccesSiAutreEntreprise(tx, id, ecrit, session.userId);
        accesFermes = traceSiren?.accesEspaceClientRetires ?? 0;
      }
      // Axion Partners (INT-T03) : la charge AVANT l'écriture (rien n'est lu canal fermé).
      const avant = await chargeClientAvant(tx, id);
      const ecrite = await tx.client.update({
        where: { id },
        data: {
          // Pas de `type` ici : seul le MÊME type est accepté (contrôle plus haut, hors verrou),
          // donc il n'y a rien à écrire. Le type ne s'écrit que dans `changerTypeClientAction`.
          ...(fields.raisonSociale !== undefined ? { raisonSociale: fields.raisonSociale } : {}),
          ...(fields.siret !== undefined ? { siret: fields.siret } : {}),
          ...(sirenAEcrire !== undefined ? { siren: sirenAEcrire } : {}),
          ...(fields.nafCode !== undefined ? { nafCode: fields.nafCode } : {}),
          ...(fields.conventionCollective !== undefined
            ? { conventionCollective: fields.conventionCollective }
            : {}),
          ...(fields.idcc !== undefined ? { idcc: fields.idcc } : {}),
          ...(fields.secteur !== undefined ? { secteur: fields.secteur } : {}),
          ...(fields.taille !== undefined ? { taille: fields.taille } : {}),
          ...(fields.adresse !== undefined ? { adresse: fields.adresse } : {}),
          ...(fields.tvaIntracom !== undefined ? { tvaIntracom: fields.tvaIntracom } : {}),
          ...(fields.adresseRue !== undefined ? { adresseRue: fields.adresseRue } : {}),
          ...(fields.adresseCodePostal !== undefined
            ? { adresseCodePostal: fields.adresseCodePostal }
            : {}),
          ...(fields.adresseVille !== undefined ? { adresseVille: fields.adresseVille } : {}),
          ...(fields.delaiPaiementJours !== undefined
            ? { delaiPaiementJours: fields.delaiPaiementJours }
            : {}),
          ...(fields.tauxAcomptePct !== undefined ? { tauxAcomptePct: fields.tauxAcomptePct } : {}),
          ...(fields.modeFacturation !== undefined
            ? { modeFacturation: fields.modeFacturation }
            : {}),
          ...(opcoAEcrire !== undefined ? { opcoIdentifie: opcoAEcrire } : {}),
          ...(fields.opcoNumeroAdherent !== undefined
            ? { opcoNumeroAdherent: fields.opcoNumeroAdherent }
            : {}),
          ...(fields.opcoEnveloppeAnnuelleCents !== undefined
            ? { opcoEnveloppeAnnuelleCents: fields.opcoEnveloppeAnnuelleCents }
            : {}),
          ...(fields.opco !== undefined ? { opco: fields.opco } : {}),
          ...(opcoTypeInfere !== undefined ? { opco: opcoTypeInfere } : {}),
          ...effectifAEcrire,
          ...adhesionsAEcrire,
          ...(fields.statut !== undefined ? { statut: fields.statut } : {}),
          ...(fields.source !== undefined ? { source: fields.source } : {}),
          ...(fields.contexteIa !== undefined ? { contexteIa: fields.contexteIa } : {}),
          ...(fields.notes !== undefined ? { notes: fields.notes } : {}),
          ...(fields.besoinsIdentifies !== undefined
            ? { besoinsIdentifies: fields.besoinsIdentifies as never }
            : {}),
          ...(fields.penalitesRetardActives !== undefined
            ? { penalitesRetardActives: fields.penalitesRetardActives }
            : {}),
        },
      });
      ficheEntreprise = ecrite.type === "entreprise";
      if (contactTransmis) {
        const contact = await definirContactFacturation(tx, {
          clientId: id,
          ...(fields.contactNom !== undefined ? { nom: fields.contactNom } : {}),
          // « Modifier la fiche » corrige un nom : sans nouvelle adresse, c'est
          // la même personne, pas une nouvelle.
          nomCorrige: true,
          ...(fields.contactEmail !== undefined ? { email: fields.contactEmail } : {}),
          ...(fields.contactTelephone !== undefined ? { telephone: fields.contactTelephone } : {}),
          ...(fields.contactFonction !== undefined ? { fonction: fields.contactFonction } : {}),
          ...(fields.contactCivilite !== undefined ? { civilite: fields.contactCivilite } : {}),
          ...(fields.contactPrenom !== undefined ? { prenom: fields.contactPrenom } : {}),
          ...(fields.contactNomFamille !== undefined
            ? { nomFamille: fields.contactNomFamille }
            : {}),
          parAdminId: session.userId,
        });
        nomAVerifier = contact?.nomAVerifier === true;
        identiteContactVidee = contact?.identiteVidee === true;
      }
      // La trace du SIREN, exigée : si elle échoue, tout est annulé et aucun fait n'est émis.
      if (traceSiren !== null) {
        const changes = traceSiren;
        await exigerTraceSiren(() =>
          journaliser(
            tx,
            {
              action: "qualiopi.client.siren_change",
              targetType: "Client",
              targetId: id,
              changes,
              session,
            },
            { exiger: true, ...(contexte !== null ? { contexte: () => contexte } : {}) },
          ),
        );
      }
      // `client.mis_a_jour` si la charge a changé. APRÈS la dernière écriture de la fiche :
      // la clé du fait est son `updatedAt` relu.
      await emettreFaitClient(tx, id, { avant });
    });
  } catch (e) {
    if (e instanceof ErreurSirenDejaPris) return { error: e.message };
    if (e instanceof ErreurTraceAdresse) return { error: e.message };
    if (e instanceof ErreurTraceSiren) return { error: e.message };
    throw e;
  }
  if (avertissement !== undefined && accesFermes > 0) {
    avertissement = `${avertissement} ${AVERTISSEMENT_ACCES_FERMES}`;
  }

  await logQualiopiActivity({
    action: "qualiopi.client.update",
    targetType: "Client",
    targetId: id,
    // L'OPCO effectivement écrit doit apparaître dans l'audit : c'est le log
    // d'audit qui a prouvé, sur AXI-CLI-002, que l'inférence tournait et rendait
    // null. Une écriture non tracée est un angle mort pour l'auditeur.
    changes: {
      ...fields,
      // Pour un particulier, la « raison sociale » est le NOM d'une personne : jamais au journal.
      ...(fields.raisonSociale !== undefined && !ficheEntreprise
        ? { raisonSociale: { modifie: true } }
        : {}),
      // Identité du contact : une donnée personnelle, jamais écrite en clair au journal.
      ...(fields.contactNom !== undefined ? { contactNom: { modifie: true } } : {}),
      ...(fields.contactCivilite !== undefined ? { contactCivilite: { modifie: true } } : {}),
      ...(fields.contactPrenom !== undefined ? { contactPrenom: { modifie: true } } : {}),
      ...(fields.contactNomFamille !== undefined ? { contactNomFamille: { modifie: true } } : {}),
      // Indicateur seul : un changement de nom vide l'identité sans que la saisie la porte.
      ...(identiteContactVidee ? { identiteContactVidee: true } : {}),
      ...(opcoAEcrire !== undefined ? { opcoIdentifie: opcoAEcrire } : {}),
      ...(opcoTypeInfere !== undefined ? { opco: opcoTypeInfere } : {}),
      ...(sirenAEcrire !== undefined ? { siren: sirenAEcrire } : {}),
    },
    session,
  });

  if (nomAVerifier) {
    avertissement = [avertissement, AVERTISSEMENT_NOM_CONTACT_INCHANGE].filter(Boolean).join(" ");
  }

  return { data: { id, ...(avertissement !== undefined ? { avertissement } : {}) } };
}

const changerTypeSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(CLIENT_TYPES),
  raisonSociale: z.string().trim().min(1, "Indiquez le nom.").max(250),
  motif: z.string().trim().max(300).optional(),
  /** SIREN facultatif, saisi en passant en entreprise (espaces tolérés ; contrôlé plus bas). */
  siren: z.string().max(SIREN_SAISIE_LONGUEUR_MAX).optional(),
});

/** Les modèles de pièces lus par `compterPiecesClient`, tels que `tx` les expose. */
type TxPieces = Prisma.TransactionClient & BasePieces;

/** La trace d'un changement de type n'a pas pu être écrite : la transaction est annulée. */
class ErreurTraceChangementType extends Error {
  constructor() {
    super(
      "Le type n'a pas été changé : la trace du changement n'a pas pu être enregistrée. Aucune modification faite. Réessayez ; si le refus persiste, signalez-le.",
    );
    this.name = "ErreurTraceChangementType";
  }
}

/** Joue une étape de la trace ; en échec, un refus lisible (l'erreur d'origine peut citer un nom). */
async function exigerTraceChangementType<T>(etape: () => Promise<T>): Promise<T> {
  try {
    return await etape();
  } catch (err) {
    console.error(
      "[qualiopi.client.type_change] type non changé, trace impossible :",
      err instanceof Error ? err.name : "erreur",
    );
    throw new ErreurTraceChangementType();
  }
}

/**
 * Change le type « particulier / entreprise » d'une fiche SANS pièce.
 *
 * Écrit `type` et `raisonSociale`, rien d'autre : ni les personnes, ni les champs d'employeur
 * (vers « particulier », s'il en reste, c'est un refus — rien n'est effacé). La synchro vers le
 * CRM Pro n'est pas appelée ici : le balayage du worker prend la fiche au passage suivant.
 *
 * La trace `qualiopi.client.type_change` est écrite DANS la transaction et exigée : pas de
 * changement sans trace, pas de trace sans changement (ADR 0086, point 7).
 */
export async function changerTypeClientAction(
  input: z.input<typeof changerTypeSchema>,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireAdminWrite();
  const parsed = changerTypeSchema.safeParse(input);
  if (!parsed.success) return { error: premierMessageZod(parsed.error) };
  const { id, type, raisonSociale, motif } = parsed.data;

  // SIREN facultatif (passage en entreprise seulement) : espaces retirés, 9 chiffres, clé de Luhn.
  // Une fiche qui repasse en particulier ne reçoit jamais de SIREN.
  const sirenSaisi = (parsed.data.siren ?? "").trim();
  let sirenAEcrire: string | undefined;
  if (sirenSaisi !== "") {
    if (type === "particulier") {
      return { error: "Une fiche de particulier ne porte pas de SIREN : rien n'est écrit." };
    }
    const controle = checkSirenFormat(sirenSaisi);
    if (!controle.ok) return { error: controle.message };
    sirenAEcrire = controle.value;
  }

  let resultat;
  try {
    // Lu AVANT la transaction : les en-têtes n'ont pas à allonger les verrous.
    const contexte = await exigerTraceChangementType(contexteRequeteQualiopi);
    resultat = await prisma.$transaction(async (db) => {
      const tx = db as TxPieces;
      // ORDRE DES VERROUS, le même que `updateClientAction` et que la création : le SIREN
      // d'abord (verrou consultatif de `exigerSirenLibre`), puis la ligne de la fiche.
      // Deux sessions qui prennent les deux verrous en sens inverse s'interbloquent.
      if (sirenAEcrire !== undefined) await exigerSirenLibre(tx, id, sirenAEcrire);

      // Verrou de la ligne : deux changements, ou un changement et une pièce créée, se suivent.
      await tx.$queryRaw`SELECT 1 FROM clients WHERE id = ${id}::uuid FOR UPDATE`;

      const fiche = await tx.client.findUnique({
        where: { id },
        select: { type: true, raisonSociale: true, contactNom: true, ...SELECT_CHAMPS_EMPLOYEUR },
      });
      if (fiche === null) return { error: "Client introuvable." } as const;
      if (fiche.type === type) {
        return { error: "La fiche est déjà de ce type : rien à changer." } as const;
      }

      const absorbee = await tx.clientFusion.findFirst({
        where: { absorbeId: id, defaiteLe: null },
        select: { id: true },
      });
      if (absorbee !== null) {
        return {
          error: "Cette fiche a été absorbée. Changez le type sur la fiche principale.",
        } as const;
      }

      const absorbees = await tx.clientFusion.findMany({
        where: { absorbantId: id, defaiteLe: null },
        select: { absorbeId: true },
      });
      const pieces = await compterPiecesClient(tx, [id, ...absorbees.map((f) => f.absorbeId)]);
      if (pieces.length > 0) return { error: raisonPieces(pieces) } as const;

      if (type === "entreprise") {
        const nouveau = motsTries(raisonSociale);
        if (nouveau === "") return { error: "Nom de l'entreprise : indiquez un nom." } as const;
        if (nouveau === motsTries(fiche.contactNom)) {
          return {
            error:
              "Nom de l'entreprise : indiquez celui de la société, pas le nom du contact (le contact garde son nom).",
          } as const;
        }
        if (nouveau === motsTries(fiche.raisonSociale)) {
          return {
            error: "Nom de l'entreprise : il est identique à l'ancien nom de la fiche.",
          } as const;
        }
      } else {
        const restants = champsEmployeurRestants(fiche);
        if (restants.length > 0) return { error: raisonEmployeur(restants) } as const;
      }

      // Cohérence du SIREN saisi avec ce que la fiche porte déjà (lu sous le verrou de la ligne).
      if (sirenAEcrire !== undefined) {
        const r = resoudreSiren(fiche.siret, sirenAEcrire);
        if (!r.ok) return { error: r.message } as const;
        if (fiche.siren != null && fiche.siren !== "" && fiche.siren !== sirenAEcrire) {
          return {
            error:
              "SIREN : la fiche porte déjà un autre SIREN. Corrigez-le depuis « Modifier la fiche », ou laissez ce champ vide.",
          } as const;
        }
      }

      // Axion Partners : la charge AVANT l'écriture, le fait APRÈS, dans la même transaction.
      const avant = await chargeClientAvant(tx, id);
      // Espace client (ADR 0086) : un particulier n'en a pas. Les accès se ferment pour de bon, sinon
      // une ancienne session revivrait au retour en entreprise. La fiche est déjà verrouillée.
      const accesRetires = await retirerMembresEspaceClient(
        tx,
        { clientId: id },
        "entreprise_changee",
        session.userId,
      );
      await tx.client.update({
        where: { id },
        data: {
          type,
          raisonSociale,
          ...(sirenAEcrire !== undefined ? { siren: sirenAEcrire } : {}),
        },
      });
      // La trace, exigée : si elle échoue, le changement est annulé et aucun fait n'est émis.
      await exigerTraceChangementType(() =>
        journaliser(
          tx,
          {
            action: "qualiopi.client.type_change",
            targetType: "Client",
            targetId: id,
            changes: {
              typeAvant: fiche.type,
              typeApres: type,
              // Pour un particulier, la « raison sociale » est le NOM d'une personne : jamais
              // recopié au journal. Seule une raison sociale d'entreprise (publique) y figure ;
              // sinon on n'écrit qu'un drapeau. Les lignes DÉJÀ écrites restent telles quelles.
              ...(fiche.type === "entreprise" ? { raisonSocialeAvant: fiche.raisonSociale } : {}),
              ...(type === "entreprise" ? { raisonSocialeApres: raisonSociale } : {}),
              ...(fiche.type !== "entreprise" || type !== "entreprise"
                ? { nomDePersonneNonRecopie: true }
                : {}),
              // Donnée d'entreprise, publique : elle peut figurer au journal.
              ...(sirenAEcrire !== undefined ? { siren: sirenAEcrire } : {}),
              ...(motif !== undefined && motif !== "" ? { motif } : {}),
              ...(accesRetires > 0 ? { accesEspaceClientRetires: accesRetires } : {}),
            },
            session,
          },
          { exiger: true, contexte: () => contexte },
        ),
      );
      await emettreFaitClient(tx, id, { avant });
      return { ok: true } as const;
    });
  } catch (e) {
    if (e instanceof ErreurSirenDejaPris) {
      // Le numéro de la fiche seulement : jamais son nom.
      return {
        error:
          `Ce SIREN est déjà celui de la fiche ${e.fiche.numero}. Ouvrez-la et utilisez ` +
          "« Fusionner cette fiche » pour regrouper les deux : une entreprise n'a qu'une fiche.",
      };
    }
    if (e instanceof ErreurTraceChangementType) return { error: e.message };
    throw e;
  }
  if ("error" in resultat) return { error: resultat.error };

  revalidatePath(adminPath("fr", `qualiopi/clients/${id}`));
  revalidatePath(adminPath("fr", `qualiopi/clients/${id}/edit`));
  return { data: { id } };
}

/** Formulaire serveur du bloc « Type de fiche » (aucun JavaScript) : le message revient scellé. */
export async function changerTypeClientFormAction(formData: FormData): Promise<void> {
  const clientId = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(clientId).success) {
    redirect(adminPath("fr", "qualiopi/clients"));
  }
  const edit = adminPath("fr", `qualiopi/clients/${clientId}/edit`);
  const r = await changerTypeClientAction({
    id: clientId,
    type: String(formData.get("type") ?? "") as "entreprise" | "particulier",
    raisonSociale: String(formData.get("raisonSociale") ?? ""),
    motif: String(formData.get("motif") ?? ""),
    siren: String(formData.get("siren") ?? ""),
  });
  if ("error" in r) redirect(avecMessageDeRetour(edit, "erreur", r.error));
  redirect(avecMessageDeRetour(edit, "message", "Le type de la fiche a été changé."));
}

/**
 * Bouton « Rafraîchir depuis l'INSEE » de la fiche client (formulaire serveur,
 * aucun JavaScript). Le message revient scellé, à côté de l'effectif
 * (`?releve=insee`).
 */
export async function rafraichirEffectifInseeFormAction(formData: FormData): Promise<void> {
  const clientId = String(formData.get("clientId") ?? "");
  if (!z.string().uuid().safeParse(clientId).success) {
    redirect(adminPath("fr", "qualiopi/clients"));
  }
  const base = adminPath("fr", `qualiopi/clients/${clientId}`);
  const r = await rafraichirEffectifInseeAction(clientId);
  revalidatePath(base);
  const ok = "data" in r && r.data.statut === "pose";
  redirect(
    avecMessageDeRetour(
      `${base}?releve=insee`,
      ok ? "message" : "erreur",
      "data" in r ? r.data.message : r.error,
    ),
  );
}
