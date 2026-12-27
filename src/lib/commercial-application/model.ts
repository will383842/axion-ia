// Candidature commerciale — modèle partagé client/serveur (tunnel sans CV,
// Mémorial de l’Isère 2026-08-12).
//
// Vit dans `lib/` (frontière de modules) : le wizard (`components/forms/…`) et
// la Server Action (`features/commercial-application/…`) consomment tous deux
// ces constantes + le schéma Zod, sans jamais s’importer l’un l’autre.
//
// Règle absolue du brief : AUCUNE mention de « PME » nulle part — on s’adresse
// à toutes les entreprises, tous types de clients.

import { z } from "zod";
import {
  B2B_ANNEES_OPTIONS,
  CARNET_DIRIGEANTS_OPTIONS,
  DEPLACEMENT_OPTIONS,
  IA_OUTILS_OPTIONS,
  INFORMATIQUE_USAGES_OPTIONS,
  SOURCE_OPTIONS,
  STATUT_OPTIONS,
  TYPES_CLIENTS_OPTIONS,
} from "./options";

// Listes et libellés : `./options` (sans Zod, pour le navigateur).
export * from "./options";

/**
 * Valeur de `Submission.details.subType` pour une candidature commerciale.
 *
 * SSOT : elle est ÉCRITE par `features/commercial-application/actions.ts` et
 * LUE par deux écrans d'administration (le listing et l'agrégation par
 * annonce). Les trois doivent filtrer sur la même chaîne, sinon ils
 * décriraient des populations différentes en prétendant parler de la même.
 *
 * 🔴 Elle vit ICI et non dans un fichier d'actions, pour une raison de
 * compilation autant que de conception : un module `"use server"` ne peut
 * exporter QUE des fonctions asynchrones. Y exporter une constante casse le
 * build — c'est le défaut déjà corrigé par le commit 950101098 (« une fonction
 * synchrone dans un module "use server" »), et je l'ai reproduit le
 * 2026-08-23 avant que le serveur de dev ne me le rappelle.
 */
export const CANDIDATURE_COMMERCIALE_SUBTYPE = "candidature-commerciale";

/**
 * Version du consentement RGPD affiché par le formulaire.
 *
 * v3 (19/09, décisions B2 et B4) — elle ne couvre plus QUE l'étude de la
 * candidature : « J'accepte que mes informations soient utilisées pour l'étude
 * de ma candidature », seul texte affiché, à l'écran 1 seulement depuis le 29/09. La
 * case optionnelle « vivier 2 ans » de la v2 (`memo-v2-2026-08-13`) est
 * retirée : elle n'existait que pour le CRM, et le dossier apporteur ne part
 * plus au CRM.
 *
 * v4 (25/11, lot L5a) — « J'accepte que mes informations soient utilisées pour
 * l'étude de ma demande d'apport d'affaires. » ; même périmètre que la v3, seul
 * le libellé change.
 *
 * 🔑 Le couplage avec le CRM, qui refusait en 422 toute version inconnue, ne
 * s'applique donc plus : cette valeur ne franchit plus la frontière. Elle vit
 * dans `details.consentVersion` et dans le registre de preuve — changer le
 * texte affiché, c'est changer cette valeur (≤ 40 caractères, borne pinnée
 * par `lib/consents/__tests__/consents.test.ts`).
 */
export const COMMERCIAL_APPLICATION_CONSENT_VERSION = "memo-v4-2026-11-25";

// ── Schéma Zod (source de vérité serveur, réutilisé côté client) ────────────

const MOIS_ANNEE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const experienceSchema = z
  .object({
    entreprise: z.string().trim().min(1).max(120),
    ville: z.string().trim().min(1).max(120),
    poste: z.string().trim().min(1).max(120),
    debut: z.string().regex(MOIS_ANNEE),
    fin: z.string().regex(MOIS_ANNEE).optional(),
    posteActuel: z.boolean(),
    typesClients: z
      .array(z.enum(TYPES_CLIENTS_OPTIONS.map((o) => o.id) as [string, ...string[]]))
      .max(TYPES_CLIENTS_OPTIONS.length)
      .optional(),
  })
  .refine((e) => e.posteActuel || Boolean(e.fin), {
    message: "Indiquez la date de fin ou cochez « activité en cours ».",
    path: ["fin"],
  });

export type ExperienceInput = z.infer<typeof experienceSchema>;

export const commercialApplicationSchema = z
  .object({
    prenom: z.string().trim().min(1).max(60),
    nom: z.string().trim().min(1).max(60),
    email: z.string().trim().email().max(180),
    telephone: z.string().trim().min(6).max(40),
    /** FACULTATIF (décision Will 2026-08-12 — réserve légale levée par l’option). */
    dateNaissance: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    /** FACULTATIF (décision Will 2026-08-12). */
    nationalite: z.string().trim().max(80).optional(),
    ville: z.string().trim().min(1).max(120),
    codePostal: z
      .string()
      .trim()
      .regex(/^[0-9A-Za-z][0-9A-Za-z -]{2,9}$/),
    b2bDejaVendu: z.boolean(),
    b2bAnnees: z.enum(B2B_ANNEES_OPTIONS.map((o) => o.id) as [string, ...string[]]).optional(),
    /**
     * FACULTATIF côté schéma, volontairement.
     *
     * C'est le meilleur signal de scoring (25 points sur 100), mais le rendre
     * bloquant ferait abandonner ceux qui ne savent pas quoi répondre — or une
     * candidature sans carnet déclaré reste exploitable, elle passe simplement
     * par le webinaire au lieu d'un appel prioritaire. Un champ obligatoire
     * coûterait plus de candidatures qu'il n'apporterait de précision.
     *
     * ⚠️ `.optional()` sur un `z.enum()` rejette la chaîne vide avec un message
     * générique qui ne désigne pas le champ fautif (défaut constaté sur le
     * formulaire de contact le 2026-08-17). L'UI est en chips et n'émet jamais
     * `""` — elle omet la clé. Ne pas relâcher cette garantie côté wizard.
     */
    carnetDirigeants: z
      .enum(CARNET_DIRIGEANTS_OPTIONS.map((o) => o.id) as [string, ...string[]])
      .optional(),
    experiences: z.array(experienceSchema).min(1).max(8),
    iaUtilise: z.boolean(),
    iaOutils: z
      .array(z.enum(IA_OUTILS_OPTIONS.map((o) => o.id) as [string, ...string[]]))
      .max(IA_OUTILS_OPTIONS.length)
      .optional(),
    iaOutilAutre: z.string().trim().max(120).optional(),
    iaUsage: z.string().trim().max(600).optional(),
    informatiqueUtilise: z.boolean(),
    informatiqueUsages: z
      .array(z.enum(INFORMATIQUE_USAGES_OPTIONS.map((o) => o.id) as [string, ...string[]]))
      .max(INFORMATIQUE_USAGES_OPTIONS.length)
      .optional(),
    informatiqueAutre: z.string().trim().max(120).optional(),
    zoneMobile: z.boolean(),
    /** Labels lisibles (« Isère (38) », « Auvergne-Rhône-Alpes »). */
    zones: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    /**
     * OBLIGATOIRE (Will 2026-08-18). Métier de terrain : une candidature sans
     * réponse ici n'est pas exploitable côté recrutement.
     *
     * ⚠️ PAS de `.optional()` — et surtout pas d'`z.enum().optional()` sur un
     * champ dont l'UI peut renvoyer la chaîne vide : ce couple rejette `""`
     * avec un message générique, sans jamais désigner le champ fautif (défaut
     * constaté sur le formulaire de contact le 2026-08-17). Ici l'UI est en
     * chips et le wizard garantit une valeur non vide avant l'envoi.
     */
    deplacement: z.enum(DEPLACEMENT_OPTIONS.map((o) => o.id) as [string, ...string[]]),
    pitch: z.string().trim().min(150).max(800),
    messageLibre: z.string().trim().max(2000).optional(),
    disponibilite: z.string().regex(MOIS_ANNEE),
    /**
     * IGNORÉ depuis le 11/11/2026 — Williams retire la question « permis et
     * véhicule » du formulaire. Même contrat que `consentVivier` ci-dessous : un
     * onglet ouvert avant le déploiement envoie encore la clé, on la tolère sans
     * la lire ni l'enregistrer. Les dossiers déjà reçus gardent leur réponse en
     * base (`details.candidature.permisVehicule`) : rien n'est effacé.
     */
    permisVehicule: z.boolean().optional(),
    statut: z.enum(STATUT_OPTIONS.map((o) => o.id) as [string, ...string[]]).optional(),
    linkedin: z.string().trim().max(255).optional(),
    sourceConnaissance: z.enum(SOURCE_OPTIONS.map((o) => o.id) as [string, ...string[]]).optional(),
    consent: z.literal(true),
    /**
     * IGNORÉ depuis le 19/09 — la case vivier est retirée du formulaire (B2).
     *
     * Gardé dans le schéma, et optionnel, pour une seule raison : un onglet
     * ouvert avant le déploiement sert encore l'ancien JS, qui envoie la clé.
     * Le schéma n'étant pas `.strict()`, la retirer ne ferait rien refuser
     * aujourd'hui — mais la DÉCLARER écrit ce contrat avec l'ancien JS : qui
     * passerait le schéma en `.strict()` ferait refuser ces candidatures par
     * « Champs invalides », un message que la personne ne peut pas corriger.
     * Le serveur ne la lit plus (`features/commercial-application/actions.ts`) :
     * ni horodatage en base, ni preuve vivier.
     */
    consentVivier: z.boolean().optional(),
  })
  .refine((d) => d.zoneMobile || (d.zones?.length ?? 0) > 0, {
    message: "Choisissez au moins une zone, ou « Peu importe, je suis mobile ».",
    path: ["zones"],
  })
  // « Pourquoi, et pour quoi faire ? » est OBLIGATOIRE quand la réponse IA
  // est Oui (retour Will 2026-08-13) — gardé aussi côté serveur.
  .refine((d) => !d.iaUtilise || Boolean(d.iaUsage && d.iaUsage.trim().length > 0), {
    message: "Expliquez en quelques mots pourquoi, et pour quoi faire.",
    path: ["iaUsage"],
  });

export type CommercialApplicationInput = z.infer<typeof commercialApplicationSchema>;

/** Résumé de la zone pour notification / récap (« Isère (38), Drôme (26) »). */
export function zoneResume(d: Pick<CommercialApplicationInput, "zoneMobile" | "zones">): string {
  if (d.zoneMobile) return "Peu importe — mobile";
  const zones = d.zones ?? [];
  if (zones.length === 0) return "—";
  if (zones.length <= 4) return zones.join(", ");
  return `${zones.slice(0, 4).join(", ")} +${zones.length - 4}`;
}
