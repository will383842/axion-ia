// Verdict d'envoi — la liste de suppression, en MODULE PUR (2026-09-19).
//
// 🔴 POURQUOI CE FICHIER EXISTE À CÔTÉ DE `suppression.ts`
//
// Le worker d'e-mails relit l'opposition AU MOMENT DU DÉPART, parce que c'est la
// SEULE protection d'un job DÉJÀ en file. Les relances J+2 / J+7 et le kit du
// dossier commencé sont des jobs retardés : vérifiés à l'enfilage, puis endormis
// des heures ou des jours dans Redis. L'invitation à l'échange, elle, part tout
// de suite — mais elle peut séjourner en file de validation, et une opposition
// exprimée pendant ce séjour doit la retenir comme les autres. Dans les deux cas,
// l'enfilage seul ne voit que l'état du moment ; le départ voit l'état réel.
//
// Or le worker ne peut pas importer `suppression.ts` : son `signalerRetenue`
// importe paresseusement `alertes-service`, qui tire une garde `next/headers`,
// un fichier `"use server"` et `next-auth`. Sous `tsx`, hors de Next, le worker
// démarrerait, se déclarerait `ready`, puis CHAQUE e-mail du site échouerait —
// convocations et factures comprises. Le verdict descend donc ici, avec pour
// SEULS imports la base et l'empreinte ; `suppression.ts` le réexporte, et
// aucun appelant existant ne change. Gardé par
// `workers/__tests__/email-worker.opposition.graphe-worker.spec.ts`.
//
// Deux motifs, deux portées (arbitrage Will, 2026-09-02) — détail en tête de
// `suppression.ts` : un rebond DUR retient tout ; un désabonnement newsletter
// ne retient que le marketing ; une opposition retient le marketing ET les
// sollicitations du réseau d'apporteurs.
//
// 🔴 Décision de Williams D-STOP-1 (« Ne pas envoyer, réessayer ») : quand l'opposition ou le
// désabonnement ne peut pas être VÉRIFIÉ au moment du départ (`auDepart`), RIEN ne part — l'erreur
// remonte au worker, BullMQ réessaie. Cela vaut pour le marketing et les sollicitations seulement ;
// les envois transactionnels (facture, convocation…) ne lisent jamais ces tables et sont inchangés.
// À l'enfilage (sans `auDepart`), on journalise et on laisse passer : le worker relira au départ.
// Le contrôle des REBONDS, lui, garde son repli ouvert (un rebond n'est pas une opposition).
// Aucun journal de ce module ne porte d'adresse e-mail : un code d'erreur, rien d'autre.

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { estAdresseDuDomaineDEnvoi } from "./domaine-d-envoi";

export type MotifRetenue = "rebond_dur" | "desabonne" | "oppose" | "ecarte_effacement";

export type VerdictEnvoi =
  | { readonly retenu: false }
  | { readonly retenu: true; readonly motif: MotifRetenue; readonly depuis: Date | null };

/**
 * Gabarits qui passent MALGRÉ un désabonnement.
 *
 * 🔑 Lot L2 (amendement de Will du 24/09) — `newsletter-confirm-optin` en est
 * SORTI : il est dormant (plus aucun double opt-in), et c'est désormais
 * l'e-mail « Votre guide » qui porte la porte de réinscription (un bouton,
 * puis un POST). S'il repart un jour, l'y remettre : sans exemption, une
 * confirmation adressée à un désabonné serait retenue.
 */
export const GABARITS_EXEMPTES_DU_DESABONNEMENT: ReadonlySet<string> = new Set([
  // Lot L2 (2026-09-24) — « Votre guide » répond à une DEMANDE (6.1.b) : une
  // personne désabonnée de la lettre qui redemande le guide doit le recevoir.
  // Il ne porte pas le drapeau `marketing`, donc le désabonnement ne le
  // retiendrait déjà pas ; l'exemption le rend EXPLICITE, pour qu'un futur
  // passage en `marketing` ne le fasse pas taire en silence. Le rebond DUR,
  // lui, le retient toujours : il est lu avant cette liste.
  "guide-ia-envoi",
]);

/**
 * 🔴 Réponses à un DROIT exercé par la personne elle-même (décision du 11/11/2026).
 *
 * Une personne mise à l'écart après une demande d'effacement ne reçoit plus rien — SAUF la
 * réponse à sa propre demande d'accès : le lien d'export de ses données, sans aucun contenu
 * commercial. Ensemble FERMÉ et nommé : tout autre modèle reste bloqué, y compris
 * `rgpd-effacement-confirme` (dormant : il affirmerait un effacement qui n'a pas eu lieu).
 * Ne lève que la mise à l'écart : rebond dur, désabonnement et opposition restent lus après.
 */
export const MODELES_REPONSE_A_UN_DROIT: ReadonlySet<string> = new Set(["gdpr-export-link"]);

/**
 * 🔴 2026-09-19 — Sollicitations du réseau d'apporteurs : non marketing, mais
 * soumises à l'OPPOSITION.
 *
 * Les relances « ton dossier t'attend » (J+2, J+7) et l'invitation à l'échange
 * de 15 minutes partent en famille B, sans le drapeau `marketing` : elles
 * répondent à une démarche de la personne, pas à une campagne. Mais la page
 * d'opposition promet de ne plus SOLLICITER, pas seulement de ne plus faire de
 * marketing : sa portée est donc plus large que le drapeau `marketing`.
 *
 * Ces gabarits honorent donc l'opposition (et seulement elle : un
 * désabonnement de la NEWSLETTER n'est pas un refus d'être recontacté au sujet
 * d'une candidature). L'accusé immédiat d'une démarche (`lead-apporteur-recu`
 * sans variante, `candidature-commercial-confirmee`) n'y est pas : une personne
 * qui dépose un nouveau dossier après s'être opposée reprend elle-même contact.
 */
export const GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION: ReadonlySet<string> = new Set([
  "lead-apporteur-relance",
  // Pages des collaborateurs, E7a : relances J+2 / J+7 d'une entreprise qui a écrit depuis une page.
  "entreprise-demande-page-relance",
  "apporteur-invitation-appel",
  // 2026-09-27 — les rappels J+3 / J+7 de l'invitation : une personne opposée
  // ne les reçoit pas, et l'opposition est relue au départ par le worker.
  "apporteur-invitation-relance",
  // 2026-12-08 — « après notre échange » et ses rappels J+3 / J+5 : une personne opposée ne les
  // reçoit pas (l'opposition est relue à l'enfilage et au départ du worker).
  "apporteur-apres-echange",
  // Invitation et rappels de la page : sollicitation facultative, l'opposition les retient à l'enfilage et au départ.
  "apporteur-page-invitation",
  // 2026-09-28 — « on t'a attendu, on reprend un créneau ? » : une nouvelle
  // proposition, donc une sollicitation. Retenu / non retenu, eux, RÉPONDENT à
  // l'échange que la personne a elle-même réservé : ils n'y sont pas.
  "apporteur-issue-absent",
  // 2026-10-26 — les relances du questionnaire avant audit : l'opposition globale les arrête
  // aussi. L'invitation (clic de Will) et la confirmation de réception restent des messages
  // de service, hors de cette liste.
  "questionnaire-avant-audit-relance",
  // 2026-12-04 — le PREMIER message à l'entreprise présentée par un apporteur : c'est une
  // sollicitation adressée à un tiers qui n'a rien demandé. L'opposition de la personne le retient
  // à l'enfilage (retenue signalée par `signalerRetenue`) ET au départ du worker. Le gabarit
  // lui-même est écrit ailleurs : l'inscrire ici avant son arrivée est sans effet, et le jour où il
  // part, il ne peut pas partir sans cette garde.
  "entreprise-information-coordonnees",
  // 2026-12-05 (chantier « Avis », réserve 1 du verdict de #2996, M06) — les DEMANDES D'AVIS (et leur
  // relance, même gabarit) sont des sollicitations facultatives : une personne opposée ne les
  // reçoit ni à l'enfilage ni au départ du worker. Le gabarit client porte déjà le lien
  // d'opposition (châssis famille B). Ajouter ICI tout nouveau gabarit de demande d'avis ;
  // le test « tous les gabarits de sollicitation d'avis y figurent » le vérifie.
  "avis-demande-client",
  "apporteur-demande-avis",
  // Accueil après la contresignature (lot 11-C1) : information facultative, jamais à une personne opposée.
  "apporteur-accueil",
  // 2026-12-09 (R-03) — l'annonce d'un challenge à tout le réseau : un envoi de masse décidé par
  // Will, sans démarche de la personne. Son pied de page porte déjà le lien d'opposition ; une
  // personne opposée ne la reçoit ni à l'enfilage ni au départ du worker (issue « retenu »).
  "apporteur-challenge-annonce",
  // Lot 2 de la déclaration : information sur la réservation ; une personne opposée ne la reçoit pas.
  "apporteur-declaration-accuse",
  "apporteur-reservation-j10",
  "apporteur-reservation-terminee",
  // 2026-12-16 (audit e-mails, n°26) — l'invitation au questionnaire d'un collaborateur porte un
  // `List-Unsubscribe` : une personne opposée ne la reçoit pas (« Renvoyer » compris).
  "equipe-questionnaire-invitation",
  // E-mail écrit à la main depuis la console : une personne opposée ne le reçoit jamais, même
  // avec un échange en cours. Relu à l'enfilage et au départ.
  "email-manuel",
]);

/**
 * ANIMATION du réseau d'apporteurs : les seuls gabarits que coupe l'opposition « réseau » reçue du
 * CRM (`apporteur_reseau_opposition`). Liste FERMÉE : relevés, avenants, contrats et tout message
 * d'exécution n'y entrent jamais.
 */
export const GABARITS_ANIMATION_RESEAU: ReadonlySet<string> = new Set([
  "apporteur-challenge-annonce",
  "apporteur-accueil",
]);

/** Date de l'opposition « réseau » de l'apporteur qui porte cette adresse, sinon `null`. */
async function dateOppositionReseau(adresse: string): Promise<Date | null> {
  const empreinte = hashEmailForLookup(adresse);
  if (empreinte === null) return null;
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { emailHash: empreinte },
    select: { id: true },
  });
  if (!apporteur) return null;
  try {
    const ligne = await prisma.apporteurReseauOpposition.findUnique({
      where: { apporteurId: apporteur.id },
      select: { opposeeLe: true },
    });
    return ligne?.opposeeLe ?? null;
  } catch (e) {
    // Table pas encore migrée : comme avant son arrivée.
    if ((e as { code?: unknown } | null)?.code === "P2021") return null;
    throw e;
  }
}

/**
 * CAMP-1 — les sollicitations des FORMATEURS INDÉPENDANTS (F1, F2, F7, F22, F55), tenues
 * dans leur propre liste : celle des apporteurs ne bouge pas.
 *
 * ⚠️ Copie LOCALE de `GABARITS_SOLLICITATION_FORMATEUR`
 * (`lib/email/templates/formateur-independant-textes.ts`) : ce module n'importe que la base
 * et l'empreinte (garde « module pur » de `verdict-envoi.spec.ts`). L'égalité des deux est
 * vérifiée par `email-worker.formateur-au-depart.spec.ts`.
 */
export const GABARITS_SOLLICITATION_FORMATEUR_LOCAL: ReadonlySet<string> = new Set([
  "formateur-invitation-echange",
  "formateur-invitation-relance",
  "formateur-invitation-rattrapage",
  "formateur-issue-absent",
  "formateur-presentation-methode",
]);

/**
 * Variante du kit envoyé 30 minutes après l'écran 1 d'un dossier non terminé.
 *
 * ⚠️ Copie LOCALE de `VARIANTE_DOSSIER_COMMENCE` (`kit-apporteur.ts`), et c'est
 * voulu : ce module est chargé par le worker, et le kit tire des chemins de
 * page et de document qui n'ont rien à faire sur ce trajet. L'égalité des deux
 * valeurs est vérifiée par `verdict-envoi.spec.ts` — si l'une bouge seule, le
 * test rougit.
 */
export const VARIANTE_KIT_DIFFERE = "dossier-commence";

/**
 * Variante A1 du tunnel vidéo (« il vous manque une étape », 30 minutes après
 * l'étape 1 sans l'étape 2) — même gabarit que l'accusé immédiat, et même
 * nature que le kit différé : elle part sans nouvelle démarche de la personne.
 * Copie LOCALE de `VARIANTE_VSL_ABANDON` (`vsl-apporteur.ts`) pour la même
 * raison ; l'égalité est vérifiée par `verdict-envoi.spec.ts` (2026-10-10).
 */
export const VARIANTE_VSL_ABANDON_DIFFEREE = "vsl-abandon";

/** Variantes de `lead-apporteur-recu` qui partent en DIFFÉRÉ : des sollicitations. */
const VARIANTES_DIFFEREES: ReadonlySet<unknown> = new Set([
  VARIANTE_KIT_DIFFERE,
  VARIANTE_VSL_ABANDON_DIFFEREE,
]);

/**
 * Cet envoi est-il une SOLLICITATION, que l'opposition doit retenir ?
 *
 * Le kit du dossier commencé partage son gabarit avec l'accusé immédiat
 * (`lead-apporteur-recu`) : seul le payload les distingue. Le kit part 30
 * minutes APRÈS, sans nouvelle démarche de la personne — c'est une
 * sollicitation ; l'accusé répond à la démarche qu'elle vient de faire — ce
 * n'en est pas une.
 */
export function estSollicitationSoumiseAOpposition(
  template: string,
  payload: Record<string, unknown> | null | undefined,
): boolean {
  if (GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION.has(template)) return true;
  // CAMP-1 — les sollicitations des formateurs indépendants (F1, F2, F7, F22, F55),
  // tenues dans leur propre liste : celle des apporteurs ne bouge pas.
  if (GABARITS_SOLLICITATION_FORMATEUR_LOCAL.has(template)) return true;
  // Guide demandé par message privé d'un réseau (payload `reseau: true`) : la personne n'a
  // pas rempli le formulaire du site, l'opposition le retient à l'enfilage et au départ.
  if (template === "guide-ia-envoi") {
    return (payload as { reseau?: unknown } | null | undefined)?.reseau === true;
  }
  if (template !== "lead-apporteur-recu") return false;
  return VARIANTES_DIFFEREES.has((payload as { variante?: unknown } | null | undefined)?.variante);
}

/** Code d'erreur seul (jamais le message : une erreur de base peut citer l'adresse). */
function codeDErreur(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code;
  return e instanceof Error ? e.name : "erreur";
}

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

export interface ContexteEnvoi {
  readonly template: string;
  readonly marketing: boolean;
  /**
   * L'envoi est une sollicitation soumise à l'opposition.
   *
   * Les DEUX chemins d'envoi — l'enfilage (`queues.ts`) et le départ
   * (`email-worker.ts`) — le passent désormais explicitement, calculé par
   * `estSollicitationSoumiseAOpposition`, qui voit aussi la VARIANTE du payload
   * (le kit du dossier commencé partage son gabarit avec l'accusé immédiat).
   *
   * Absent : repli sur le seul nom du gabarit. Code de REPLI, plus atteint par
   * aucun appelant du dépôt — gardé pour ne pas rendre le contrat dépendant de
   * l'ordre des arguments d'un appelant tiers, et parce que perdre le drapeau
   * doit retenir quand même, pas laisser passer.
   */
  readonly sollicitation?: boolean;
  /**
   * Appel fait par le worker au moment du départ : une panne de lecture de la mise à l'écart, du
   * désabonnement ou de l'opposition est RELANCÉE (BullMQ réessaie) au lieu de sauter le contrôle.
   */
  readonly auDepart?: boolean;
}

/**
 * Date de mise à l'écart (demande d'effacement) d'une adresse, ou `null`.
 *
 * Les modèles de `MODELES_REPONSE_A_UN_DROIT` ne sont jamais retenus. Lecture SÉPARÉE
 * (`findFirst`).
 *
 * Repli OUVERT sur UNE seule erreur : `P2022` (colonne absente) — le worker atterrit avant que
 * l'application ne migre `effacement_demande_le`, aucune marque n'a pu être posée non plus, et les
 * autres contrôles (rebond, désabonnement, opposition) tiennent. TOUTE AUTRE erreur (délai dépassé,
 * connexion perdue, pool saturé) est RELANCÉE : sauter le contrôle enverrait une facture à une
 * personne écartée, alors que BullMQ sait réessayer. Exportée : le worker la relit au départ.
 */
export async function dateDeMiseAEcart(adresse: string, template: string): Promise<Date | null> {
  if (estStub()) return null;
  const a = adresse.trim();
  if (a === "" || MODELES_REPONSE_A_UN_DROIT.has(template)) return null;
  const empreinte = hashEmailForLookup(a);
  if (empreinte === null) return null;
  try {
    const ligne = await prisma.emailOpposition.findFirst({
      where: { emailHash: empreinte, effacementDemandeLe: { not: null } },
      select: { effacementDemandeLe: true },
    });
    return ligne?.effacementDemandeLe ?? null;
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2022") {
      console.error(
        "[email-suppression] colonne effacement_demande_le absente (migration en cours) — contrôle sauté",
      );
      return null;
    }
    throw e;
  }
}

/**
 * LA lecture du blocage « rebond dur » — une seule requête, partagée par l'enfilage
 * (`verdictAvantEnvoi`) et le départ du worker (`rebondDurDepuis`), pour qu'elles retiennent
 * exactement les mêmes lignes (une ligne « hard » sans date compte pour les deux).
 *
 * Jamais pour une adresse du domaine d'envoi. Une ligne levée à la main porte
 * `bounceType = "hard_leve"` : elle n'est plus lue. Peut lever (l'appelant a son repli).
 */
export async function lireRebondDur(adresse: string): Promise<{ depuis: Date | null } | null> {
  if (estAdresseDuDomaineDEnvoi(adresse)) return null;
  // `recipient` est en citext : l'égalité est insensible à la casse.
  const ligne = await prisma.emailLog.findFirst({
    where: { recipient: adresse, status: "bounced", bounceType: "hard" },
    orderBy: { bouncedAt: "desc" },
    select: { bouncedAt: true },
  });
  if (ligne !== null) return { depuis: ligne.bouncedAt };
  // Les e-mails écrits à la main ne sont pas au journal : leur rebond est sur leur propre table.
  const empreinte = hashEmailForLookup(adresse);
  if (empreinte === null) return null;
  const manuel = await prisma.emailManuel.findFirst({
    where: { destinataireHash: empreinte, statut: "rebondi", rebondType: "hard" },
    orderBy: { rebondiLe: "desc" },
    select: { rebondiLe: true },
  });
  return manuel === null ? null : { depuis: manuel.rebondiLe };
}

export async function verdictAvantEnvoi(
  destinataire: string,
  contexte: ContexteEnvoi,
): Promise<VerdictEnvoi> {
  if (estStub()) return { retenu: false };
  const adresse = destinataire.trim();
  if (adresse === "") return { retenu: false };

  // 🔴 Décision de Williams du 11/11/2026 — une DEMANDE D'EFFACEMENT met la personne à l'écart
  // au lieu de supprimer ses données (`server/rgpd/ecarter-au-lieu-d-effacer.ts`). Elle ne doit
  // plus rien recevoir, QUEL QUE SOIT le gabarit : convocation, facture et guide compris. Lu en
  // premier, pour tous les envois.
  //
  // Lecture SÉPARÉE (`findFirst`, pas la `findUnique` de l'opposition plus bas) et en repli
  // OUVERT : le worker atterrit avant que l'application ne migre la colonne
  // `effacement_demande_le`. Pendant cette fenêtre, la lecture échoue — aucune marque n'a pu
  // être posée non plus — et les autres contrôles (rebond, désabonnement, opposition) tiennent.
  // Panne autre que « colonne absente » : au DÉPART (`auDepart`) l'erreur remonte au worker, le
  // job est réessayé ; à l'enfilage, le contrôle est sauté (le worker le relira au départ).
  let ecartee: Date | null = null;
  try {
    ecartee = await dateDeMiseAEcart(adresse, contexte.template);
  } catch (e) {
    if (contexte.auDepart === true) throw e;
    console.error(
      "[email-suppression] lecture de la mise à l'écart impossible à l'enfilage — relue au départ :",
      e instanceof Error ? e.name : "erreur",
    );
  }
  if (ecartee !== null) {
    return { retenu: true, motif: "ecarte_effacement", depuis: ecartee };
  }

  try {
    const rebond = await lireRebondDur(adresse);
    if (rebond !== null) {
      return { retenu: true, motif: "rebond_dur", depuis: rebond.depuis };
    }
  } catch (e) {
    console.error(
      "[email-suppression] lecture des rebonds impossible — envoi maintenu :",
      codeDErreur(e),
    );
  }

  const marketing =
    contexte.marketing && !GABARITS_EXEMPTES_DU_DESABONNEMENT.has(contexte.template);
  const sollicitation =
    contexte.sollicitation ?? estSollicitationSoumiseAOpposition(contexte.template, undefined);
  if (marketing || sollicitation) {
    try {
      // Le désabonnement newsletter ne vaut que pour le marketing.
      if (marketing) {
        const abonne = await prisma.newsletterSubscriber.findUnique({
          where: { email: adresse },
          select: { status: true, unsubscribedAt: true },
        });
        if (abonne?.status === "unsubscribed") {
          return { retenu: true, motif: "desabonne", depuis: abonne.unsubscribedAt };
        }
      }
      // Lot 1b : l'opposition à la prospection, exprimée depuis n'importe quel
      // e-mail, retient les envois marketing au même titre que le désabonnement
      // — ET, depuis le 2026-09-19, les SOLLICITATIONS du réseau d'apporteurs,
      // qui ne portent pas le drapeau `marketing`. Sa portée est donc plus large
      // que celle du désabonnement : c'est ce que la page d'opposition promet.
      // Lecture DIRECTE : `opposition.ts` tire la synchronisation CRM, qui tire
      // les files, qui tirent ce module — un cycle, et une chaîne d'imports qui
      // n'a rien à faire sur le chemin d'enfilage. La table ne porte que
      // l'empreinte de recherche : aucune adresse lisible n'y dort.
      const empreinte = hashEmailForLookup(adresse);
      const opposition =
        empreinte === null
          ? null
          : await prisma.emailOpposition.findUnique({
              where: { emailHash: empreinte },
              select: { id: true },
            });
      if (opposition !== null) {
        return { retenu: true, motif: "oppose", depuis: null };
      }
    } catch (e) {
      // D-STOP-1 : au départ, une opposition non vérifiable = rien ne part. Le job est réessayé.
      if (contexte.auDepart === true) throw e;
      console.error(
        // Le `try` couvre les DEUX lectures — désabonnement newsletter et
        // opposition. Nommer la seule première laisserait chercher du côté de la
        // newsletter un incident qui peut venir de `email_opposition`.
        "[email-suppression] lecture du désabonnement ou de l'opposition impossible à l'enfilage — relue au départ :",
        codeDErreur(e),
      );
    }
  }

  if (GABARITS_ANIMATION_RESEAU.has(contexte.template)) {
    try {
      const depuis = await dateOppositionReseau(adresse);
      if (depuis !== null) return { retenu: true, motif: "oppose", depuis };
    } catch (e) {
      // Comme l'opposition d'adresse : au départ rien ne part (le job est réessayé).
      if (contexte.auDepart === true) throw e;
      console.error(
        "[email-suppression] lecture de l'opposition réseau impossible à l'enfilage — relue au départ :",
        codeDErreur(e),
      );
    }
  }

  return { retenu: false };
}
