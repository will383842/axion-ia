/**
 * L'ENVOI des réponses au questionnaire de cadrage en ligne (2026-10-01).
 *
 * Une seule action, appelée par les deux formulaires de la page (la version
 * pas à pas, avec JavaScript, et la version d'un seul tenant, sans) :
 *
 *   1. limite de débit par IP HACHÉE (`hashIp`, jamais l'IP en clair dans la
 *      clé) — le limiteur commun du site (`checkRateLimit`) ;
 *   2. l'écriture : `enregistrerReponsesEnLigne`, qui revérifie le jeton,
 *      refuse un questionnaire clos, dépassé ou déjà répondu, borne chaque
 *      réponse et n'écrit que les questions de CE questionnaire ;
 *   3. un e-mail INTERNE court à contact@axion-ia.com — client et projet, un
 *      lien vers la console, AUCUNE réponse ;
 *   4. un accusé au contact désigné du questionnaire, s'il y en a un ;
 *   5. retour sur la page (`?envoye=1` : « Merci, c'est reçu ») — un POST sans
 *      JavaScript reçoit ainsi une page, jamais un écran blanc.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";

import { adminPath } from "@/lib/admin-path";
import { getClientIp } from "@/lib/client-ip";
import { ADRESSE_INTERNE_PAR_DEFAUT } from "@/lib/destinataires-internes";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { SITE_URL } from "@/lib/site-url";
import { enqueueEmail } from "@/server/queue/queues";
import {
  MAX_CHAMPS_ENVOI,
  MAX_QUI_REPOND,
  MAX_REPONSE,
} from "@/server/visio/questionnaire-en-ligne/constantes";
import {
  ADRESSES_UTILISABLES,
  adresseDeLAccuse,
} from "@/server/visio/questionnaire-en-ligne/destinataire";
import { enregistrerReponsesEnLigne } from "@/server/visio/questionnaire-en-ligne/reponses";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const JETON = /^[A-Za-z0-9_-]{43}$/;
const CHAMP_REPONSE = /^reponse_([0-9a-f-]{36})$/;

/**
 * 8 envois par quart d'heure et par IP : un client en envoie un seul.
 *
 * Panne de Redis : LAISSER PASSER, écrit ici à dessein (avis de l'architecte,
 * C2 ; écart à R78 consigné dans l'ADR). L'écriture est gardée par le jeton et
 * UNIQUE (un second envoi ne réécrit rien), un jeton forgé ne coûte aucune
 * requête, et un refus pendant une panne ferait perdre sa saisie au client sans
 * JavaScript.
 */
const LIMITE: RateLimitConfig = { limit: 8, windowSec: 900, surPanne: "laisser-passer" };

/** La clé du limiteur : l'empreinte de l'IP, jamais l'IP. */
async function cleDeDebit(): Promise<string> {
  try {
    return `questionnaire-en-ligne:${hashIp(await getClientIp()) ?? "sans-ip"}`;
  } catch {
    // Sel absent en production (`hashIp` lève) : un seul compteur commun plutôt
    // qu'une IP en clair dans Redis.
    return "questionnaire-en-ligne:sans-sel";
  }
}

/**
 * L'e-mail interne. Classé AUTOMATIQUE (`EMAILS_AUTOMATIQUES_PAR_DEFAUT`) et
 * enfilé SANS `clientId` : une règle « validation » posée pour ce client ne
 * doit pas garer une notification interne. Rattaché au PROJET, pas au
 * questionnaire : la garde d'essai ne retient jamais cette alerte. Une panne de file ne fait pas
 * échouer un envoi déjà écrit : elle part chez Sentry.
 */
async function prevenirAxion(questionnaireId: string, clientId: string, projetId: string) {
  try {
    const projet = await prisma.projet.findUnique({
      where: { id: projetId },
      select: { titre: true, client: { select: { raisonSociale: true } } },
    });
    const cheminConsole = adminPath(
      "fr",
      `qualiopi/clients/${clientId}/projets/${projetId}?vue=questionnaire`,
    );
    await enqueueEmail(
      "questionnaire-reponses-recues",
      ADRESSE_INTERNE_PAR_DEFAUT,
      "fr",
      {
        client: projet?.client.raisonSociale ?? "",
        projet: projet?.titre ?? "",
        consoleUrl: `${SITE_URL.replace(/\/+$/, "")}${cheminConsole}`,
      },
      {
        jobId: `questionnaire-reponses-recues-${questionnaireId}`,
        entityType: "Projet",
        entityId: projetId,
        clientId: null,
      },
    );
  } catch (e) {
    // Contexte MINIMAL (veto sécurité PR 1258) : une erreur neuve, sans cause
    // ni pile d'origine (qui pourraient porter des valeurs), et l'identifiant
    // du questionnaire seulement — jamais le jeton, les réponses ni le nom. La
    // requête elle-même est purgée par `piiScrubBeforeSend` (route secrète).
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(
      new Error(`questionnaire-en-ligne : e-mail interne non enfilé (${nom})`),
      {
        tags: { service: "questionnaire-en-ligne", etape: "e-mail" },
        extra: { questionnaireId },
      },
    );
  }
}

/** Trace d'un accusé non envoyé : le questionnaire et le motif, aucune donnée de personne. */
function tracerSansAccuse(questionnaireId: string, motif: string): void {
  console.warn(
    `[questionnaire-en-ligne] accusé non envoyé (${motif}) — questionnaire ${questionnaireId}`,
  );
}

/**
 * L'accusé au client (L5c), au SEUL contact désigné du questionnaire, à
 * l'adresse de SA fiche — jamais à une adresse saisie dans les réponses. Aucune
 * réponse dans la charge. La clé de tâche est fixe : un accusé par
 * questionnaire. Rien ici ne fait échouer un envoi déjà écrit.
 *
 * Avec `clientId` : un réglage « à valider » posé pour ce client s'applique.
 * La liste de suppression est celle d'`enqueueEmail`. Sa garde d'essai retient
 * cet envoi pour un recueil du besoin dont toutes les sessions du projet sont
 * d'essai (hors liste blanche) ; un cadrage ordinaire part toujours.
 */
async function accuserReception(questionnaireId: string, clientId: string) {
  try {
    const q = await prisma.questionnaireCadrage.findUnique({
      where: { id: questionnaireId },
      select: { contactDestinataireId: true },
    });
    if (!q?.contactDestinataireId) {
      return tracerSansAccuse(questionnaireId, "aucun contact désigné");
    }
    const contact = await prisma.clientContact.findFirst({
      // `clientId` dans le filtre : le contact doit être celui de CE client.
      where: { id: q.contactDestinataireId, clientId },
      select: {
        statut: true,
        civilite: true,
        prenom: true,
        nomFamille: true,
        adresses: ADRESSES_UTILISABLES,
      },
    });
    if (!contact) return tracerSansAccuse(questionnaireId, "contact introuvable chez ce client");
    if (contact.statut !== "actif") return tracerSansAccuse(questionnaireId, "contact parti");
    const adresse = adresseDeLAccuse(contact.adresses);
    if (!adresse) return tracerSansAccuse(questionnaireId, "contact sans adresse");

    const issue = await enqueueEmail(
      "questionnaire-cadrage-recu",
      adresse,
      "fr",
      {
        ...(contact.civilite ? { civilite: contact.civilite } : {}),
        ...(contact.prenom ? { prenom: contact.prenom } : {}),
        ...(contact.nomFamille ? { nomFamille: contact.nomFamille } : {}),
        gabaritRepli: "contact-confirmed",
      },
      {
        jobId: `questionnaire-cadrage-recu-${questionnaireId}`,
        entityType: "QuestionnaireCadrage",
        entityId: questionnaireId,
        clientId,
      },
    );
    if (!issue.enqueued && !issue.garePourValidation) {
      tracerSansAccuse(
        questionnaireId,
        issue.retenu
          ? `adresse retenue : ${issue.retenu}`
          : issue.essaiBloque
            ? "essai"
            : issue.corbeilleIndisponible
              ? "corbeille indisponible"
              : "file indisponible",
      );
    }
  } catch (e) {
    // Même contexte MINIMAL que l'alerte interne : ni cause, ni adresse, ni nom.
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`questionnaire-en-ligne : accusé non enfilé (${nom})`), {
      tags: { service: "questionnaire-en-ligne", etape: "accuse" },
      extra: { questionnaireId },
    });
  }
}

export async function envoyerReponsesAction(fd: FormData): Promise<never> {
  const id = String(fd.get("questionnaireId") ?? "").toLowerCase();
  const jeton = String(fd.get("jeton") ?? "");
  // Le chemin de retour ne reprend que des valeurs de forme vérifiée : jamais
  // une adresse fournie par la requête (redirection ouverte).
  const chemin =
    UUID.test(id) && JETON.test(jeton)
      ? `/questionnaire/${id}/${jeton}`
      : "/questionnaire/lien/invalide";

  const debit = await checkRateLimit(await cleDeDebit(), LIMITE);
  if (!debit.allowed) redirect(`${chemin}?erreur=trop`);

  const reponses = new Map<string, string>();
  for (const [cle, valeur] of fd.entries()) {
    const m = CHAMP_REPONSE.exec(cle);
    if (!m?.[1] || typeof valeur !== "string") continue;
    reponses.set(m[1], valeur.slice(0, MAX_REPONSE * 2));
    // Au-delà, le module refuse sans lire la base : inutile de tout parcourir.
    if (reponses.size > MAX_CHAMPS_ENVOI) break;
  }
  const brut = fd.get("repondant");
  const repondant = typeof brut === "string" ? brut.slice(0, MAX_QUI_REPOND * 4) : "";

  const issue = await enregistrerReponsesEnLigne(prisma, {
    questionnaireId: id,
    jeton,
    reponses,
    repondant,
  });

  if (issue.issue === "enregistre") {
    await prevenirAxion(id, issue.clientId, issue.projetId);
    await accuserReception(id, issue.clientId);
    redirect(`${chemin}?envoye=1`);
  }
  if (issue.issue === "vide") redirect(`${chemin}?erreur=vide`);
  // `deja_envoye`, `introuvable` et `questions_changees` : la page, rechargée,
  // dit d'elle-même ce qu'il en est (et montre les nouvelles questions, le
  // brouillon du client restant sur son appareil).
  redirect(chemin);
}
