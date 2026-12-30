// Webhook des rebonds ZeptoMail (2026-08-20, constat `D5-3-02`).
//
// ## Le défaut que cette route ferme
//
// Un rebond dur était **indiscernable d'une remise réussie**. Le relais
// acceptait le message — `EmailLog.status = "sent"` — le serveur destinataire le
// refusait ensuite, et rien ne revenait dans le système.
//
// Une convocation « envoyée » pouvait n'être jamais arrivée. Et la console
// offrait un filtre « Rejeté » (`SubmissionReplyStatus.bounced`) qu'aucun code
// n'écrivait : l'état avait été prévu à la conception — son commentaire dit
// « confirmation delivery via webhook bounce/delivery » — et le webhook n'a
// jamais été construit.
//
// ## Forme, calquée sur `api/calendly/webhook`
//
// Même doctrine, parce qu'elle a été payée : `text()` et jamais `json()` (la
// signature porte sur les octets), garde-fou de volume AVANT le calcul du HMAC,
// limite de débit par IP, et 200 muet quand la clé n'est pas configurée — un 404
// ou un 500 répété fait désabonner le fournisseur.

import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { notify } from "@/server/notifications";
import { creerOuDedup } from "@/server/qualiopi/alertes/alertes-service";
import { cibleIdAlerteDepuisTexte } from "@/lib/alertes/cible-id";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import { noterRebondSurAlerteOuverte } from "@/server/email/fermeture-alertes-rebonds";
import { verifierSignatureZeptomail } from "@/server/email/zeptomail-webhook-signature";
import {
  lireRebonds,
  estEvenementDeRebondIllisible,
  type RebondZeptomail,
  lirePlainte,
  nomEvenementPourJournal,
  FENETRE_RATTACHEMENT_HEURES,
} from "@/server/email/bounce-service";
import { estAdresseDuDomaineDEnvoi } from "@/server/email/domaine-d-envoi";
import { consignerRebondDur, GABARIT_REBOND_CONSIGNE } from "@/server/email/rebond-dur";
import {
  demandesDeLAdresse,
  noterPlainteSurReponses,
  noterRebondSurReponses,
} from "@/server/email/livraison-reponse";
import { enregistrerOppositionPourAdresse } from "@/server/email/opposition";
import { redactEmail } from "@/lib/pii-redaction";
import { masquerMotifLivraison } from "@/lib/email/etat-livraison";
import { noterRebondSurAbonne } from "@/server/newsletter/rebonds";
import {
  noterAppelRecu,
  noterAppelWebhook,
  noterRefusSignature,
} from "@/server/email/webhook-battement";
import { ipDepuisEntetes } from "@/lib/client-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Un payload de rebond fait quelques kilo-octets ; au-delà, ce n'en est pas un. */
const MAX_BODY_BYTES = 128 * 1024;

/**
 * Sonde d'accessibilité — 🔴 SANS ELLE, LE WEBHOOK NE PEUT PAS ÊTRE CRÉÉ.
 *
 * ZeptoMail interroge l'URL AVANT d'accepter la création d'un webhook, et
 * exige un `200`. Mesuré sur la production le 2026-09-01, avant ce correctif :
 *
 *     GET  /api/zeptomail/webhook  → 405   (la route n'exportait que POST)
 *     POST /api/zeptomail/webhook  → 401   (signature exigée, absente)
 *
 * Aucune des deux réponses ne satisfait la sonde : le panneau affichait
 * « URL cannot be reached » et le bouton « Ajouter » ne créait rien.
 *
 * 🔑 C'est ce qui explique le vrai mystère de la journée : le compteur
 * `dernier appel webhook` valait `JAMAIS` non pas parce que les appels
 * étaient refusés, mais parce que **le webhook n'a jamais pu exister**. On a
 * cherché longtemps du côté de la clé et de la signature — c'est-à-dire d'une
 * étape qu'on n'avait jamais atteinte.
 *
 * Ce que cette route rend, et pourquoi c'est sûr : un objet constant, sans
 * aucune donnée du système. Elle ne dit même pas si une clé est configurée —
 * un point d'entrée public ne renseigne pas sur son propre armement.
 *
 * ⚠️ Elle NE contourne PAS la vérification de signature : le `POST` ci-dessous
 * est inchangé. Un `GET` ne transporte pas de rebond ; accepter de dire
 * « je suis là » n'est pas accepter de dire « j'ai reçu ça ».
 */
export function GET(): Response {
  return Response.json({ ok: true, endpoint: "zeptomail-webhook" });
}

export async function POST(req: NextRequest): Promise<Response> {
  const cle = process.env["ZEPTOMAIL_WEBHOOK_KEY"]?.trim();

  // Non configuré → 200 muet, comme pour Calendly. ZeptoMail désabonne un
  // webhook qui échoue plusieurs fois de suite : répondre 500 tant que la clé
  // n'est pas posée détruirait l'abonnement que Will vient de créer.
  if (!cle) return Response.json({ ok: true, skipped: "not_configured" });

  // 🔑 Battement des appels RECUS, pose AVANT le controle de taille, avant la
  // limite de debit et surtout avant la signature.
  //
  // Sans lui, un appel refuse ne laissait AUCUNE trace lisible : le battement
  // n'est appele qu'apres une signature valide, et cette route rend `200` sur
  // signature invalide (choix delibere, cf. plus bas). ZeptoMail lisait donc un
  // succes, ne reessayait pas, et le battement affichait `JAMAIS` — exactement
  // comme si personne n'avait appele. Deux pannes opposees, un seul zero :
  // « ils ne nous appellent pas » et « ils nous appellent et on les refuse »
  // demandent des gestes contraires (creer l'abonnement / resynchroniser la cle).
  //
  // Mesure du 2026-09-07 qui a rendu ce battement necessaire : la cle EST posee
  // sur les deux conteneurs, la route EST armee, le battement authentifie disait
  // `JAMAIS` — et rien, nulle part, ne permettait de trancher laquelle des deux
  // pannes on regardait. Les journaux applicatifs n'aident pas : en production
  // Next ne journalise aucune requete.
  void noterAppelRecu();

  const longueurDeclaree = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(longueurDeclaree) && longueurDeclaree > MAX_BODY_BYTES) {
    return new Response("payload_too_large", { status: 413 });
  }

  const ip = ipDepuisEntetes(req.headers);
  const rl = await checkRateLimit(`zeptomail-webhook:${ip}`, { limit: 120, windowSec: 60 });
  if (!rl.allowed) return new Response("rate_limited", { status: 429 });

  // 🔴 `text()` et surtout PAS `json()` : la signature porte sur les octets
  // exacts. Un `JSON.parse` suivi d'un `stringify` réordonne les clés.
  let corpsBrut: string;
  try {
    corpsBrut = await req.text();
  } catch {
    return new Response("unreadable_body", { status: 400 });
  }
  if (corpsBrut.length > MAX_BODY_BYTES) {
    return new Response("payload_too_large", { status: 413 });
  }

  const verdict = verifierSignatureZeptomail(corpsBrut, req.headers.get("Producer-Signature"), cle);
  if (!verdict.ok) {
    // Signature présente mais refusée : un vrai rejet a pu se perdre. Sans en-tête (sonde de
    // création du webhook, appel quelconque), rien n'est noté.
    if (req.headers.get("Producer-Signature")) void noterRefusSignature();
    // Signature invalide sur un endpoint public : soit une clé désynchronisée
    // après rotation, soit quelqu'un qui tente sa chance. Les deux méritent
    // d'être vus. IP HACHÉE, jamais en clair — une alerte de sécurité n'a besoin
    // que de savoir si c'est toujours la même source.
    void notify({
      category: "SECURITY_ALERT",
      payload: {
        kind: "zeptomail_webhook_signature_invalid",
        details: { reason: verdict.reason, ipHash: hashIp(ip) ?? "unknown" },
      },
    });
    // 🔴 200, PAS 401 — et c'est ce qui permet au webhook d'exister.
    //
    // ZeptoMail interroge cette URL en POST avant d'accepter la création d'un
    // webhook. Cette sonde n'est PAS signée, et elle ne peut pas l'être : la
    // « Clé d'authentification » ne se configure qu'APRÈS la création. Un 401
    // sur cette sonde ferme donc un cercle : pas de clé sans webhook, pas de
    // webhook sans clé. Mesuré le 2026-09-01 — le panneau affichait « URL
    // cannot be reached », la boîte se fermait sans rien créer, et rien
    // n'indiquait que la cause était notre code de rejet.
    //
    // 🔑 Le contrat de sécurité est INCHANGÉ : on ne traite toujours
    // rien. La charge n'est pas lue, aucun rebond n'est enregistré, l'alerte
    // ci-dessus part quand même. Ce qui change est le CODE rendu, pas le
    // comportement — et c'est la doctrine déjà écrite en tête de ce fichier :
    // « un 404 ou un 500 répété fait désabonner le fournisseur ». Le 401 était
    // une incohérence avec cette règle, pas une protection.
    //
    // Accessoirement, un 200 uniforme en dit MOINS à un attaquant qu'un 401 :
    // celui-ci confirmait que la vérification est active et que la tentative
    // avait échoué. Ici, rien ne distingue une charge acceptée d'une charge
    // ignorée — seule l'alerte hors bande le dit, à nous.
    return Response.json({ ok: true, ignored: "invalid_signature" });
  }

  // ── Battement ────────────────────────────────────────────────
  //
  // Posé ICI — après la signature, AVANT l'analyse du contenu — et c'est
  // délibéré. Ce qu'on mesure n'est pas le rebond, c'est l'ABONNEMENT : un
  // appel de test depuis la console ZeptoMail, ou un événement qui n'est pas un
  // rebond, prouve que la route est atteinte tout aussi bien qu'un vrai rebond.
  // Le placer plus bas ne laisserait aucune trace des appels `not_a_bounce`.
  //
  // `void` : le battement ne doit ni ralentir ni faire échouer la réponse. Un
  // 500 répété fait désabonner ZeptoMail — on détruirait l'abonnement qu'on
  // cherche justement à surveiller.
  //
  // 🔴 Cette ligne a été PERDUE une fois, le 2026-09-01 : la PR qui a
  // ajouté la sonde `GET` ci-dessus a été construite à partir d'une copie
  // périmée de ce fichier, prise dans un arbre de travail partagé qui était
  // resté sur une autre branche. Le module `webhook-battement.ts` est demeuré
  // parfait et DÉBRANCHÉ — état rigoureusement indiscernable d'un module
  // branché, tant qu'on ne teste que le module. D'où la garde de câblage dans
  // `route.spec.ts`, qui lit CE fichier et exige l'appel.
  void noterAppelWebhook();

  let payload: unknown;
  try {
    payload = JSON.parse(corpsBrut);
  } catch {
    return new Response("invalid_json", { status: 400 });
  }

  // 🔴 La charge réelle est faite de TABLEAUX et peut porter plusieurs événements : on les lit tous.
  const rebonds = lireRebonds(payload);
  // Pas un rebond (l'agent peut être abonné à d'autres événements) : on accuse
  // réception. Répondre en erreur ferait retenter puis désabonner.
  if (rebonds.length === 0) {
    // Plainte pour spam : l'adresse sort des sollicitations (opposition), sans e-mail au plaignant.
    // L'opposition ne vise que les sollicitations : factures et pièces partent toujours.
    const plainte = lirePlainte(payload);
    if (plainte !== null) return traiterPlainte(plainte.destinataire);
    // Événement inconnu : on garde le seul NOM (borné), pour découvrir le vrai nom de l'événement.
    console.warn(`[zeptomail-webhook] événement ignoré : ${nomEvenementPourJournal(payload)}`);
    // 🔴 Message AUTHENTIFIÉ qu'on ne sait pas lire alors qu'il ressemble à un rebond (ou sans nom
    // d'événement) : trace VISIBLE. Sans elle, une adresse morte restait sollicitée en silence.
    if (estEvenementDeRebondIllisible(payload)) {
      void alerterMessageNonReconnu(nomEvenementPourJournal(payload));
    }
    return Response.json({ ok: true, ignored: "not_a_bounce" });
  }

  const resultats: Array<{ type: "hard" | "soft"; rattache: boolean }> = [];
  for (const rebond of rebonds) resultats.push(await traiterRebond(rebond));
  const premier = resultats[0]!;
  return Response.json({
    ok: true,
    type: premier.type,
    rattache: premier.rattache,
    ...(resultats.length > 1 ? { nombre: resultats.length } : {}),
  });
}

/** `alertes_systeme.cible_id` est un UUID : dérivé de l'empreinte de l'adresse (rien en clair). */
function cibleIdPourAdresse(adresse: string | null | undefined): string {
  const empreinte = adresse ? hashEmailForLookup(adresse) : null;
  return empreinte ? cibleIdAlerteDepuisEmpreinte(empreinte) : cibleIdAlerteDepuisTexte("inconnu");
}

/**
 * Alerte « webhook reçu mais illisible » — SANS donnée personnelle : seul le nom d'événement, borné
 * et réduit à des caractères sûrs (cf. `nomEvenementPourJournal`), part dans le message.
 */
async function alerterMessageNonReconnu(nom: string): Promise<void> {
  await creerOuDedup({
    code: "webhook_zeptomail_non_reconnu",
    niveau: "important",
    titre: "Un message ZeptoMail authentifié n'a pas pu être lu",
    message:
      `ZeptoMail a envoyé un message signé (événement « ${nom || "sans nom"} ») dont la forme n'est pas reconnue. ` +
      "Si c'est un rebond, l'adresse n'a pas été bloquée : à vérifier dans ZeptoMail (Webhooks, journal des appels).",
    cibleType: "ZeptoMailWebhook",
    cibleId: cibleIdAlerteDepuisTexte(nom || "sans-nom"),
  }).catch(() => {});
}

/** Traite UN rebond : rattachement à l'envoi, blocage de l'adresse, alerte. Ne lève jamais. */
async function traiterRebond(
  rebond: RebondZeptomail,
): Promise<{ type: "hard" | "soft"; rattache: boolean }> {
  const survenuLe = rebond.survenuLe ?? new Date();
  let rattache = false;
  // `true` si l'adresse est bloquée par une ligne consignée faute d'envoi rattaché.
  let bloquee = false;
  // `true` si l'adresse est bloquée par le rebond d'un e-mail écrit à la main.
  let bloqueeParManuel = false;
  // Lot L2 — `true` si une réponse à un candidat a été marquée « rejetée ».
  // Distinct de `rattache` (qui ne parle que du journal des envois) pour que la
  // réponse rendue à ZeptoMail et le texte de l'alerte restent identiques
  // quand aucun candidat n'est concerné.
  let reponseCandidatRejetee = false;

  // ── Rattachement à l'envoi ────────────────────────────────────────────────
  //
  // ⚠️ Par DESTINATAIRE et FENÊTRE DE TEMPS, faute de mieux : le dépôt ne pose
  // pas de `client_reference` à l'envoi, donc aucune corrélation exacte n'est
  // possible. On retient l'envoi le plus RÉCENT dans la fenêtre — deux envois au
  // même destinataire s'y départagent ainsi.
  //
  // 🔑 Un rebond non rattaché n'est JAMAIS perdu : l'alerte part quand même.
  // Perdre le lien vaut mieux que perdre le fait.
  if (rebond.destinataire !== null) {
    const depuis = new Date(survenuLe.getTime() - FENETRE_RATTACHEMENT_HEURES * 3600_000);
    // E-mail écrit à la main plus récent que tout envoi du journal : c'est lui qui a rebondi, le
    // journal n'est pas touché. Lecture à part, avec son filet.
    let manuel: EmailManuelVise | null = null;
    try {
      manuel = await lireEmailManuelVise(rebond.destinataire, depuis, survenuLe);
    } catch {
      // Jamais d'erreur rendue à ZeptoMail.
    }

    try {
      const envoi =
        manuel !== null
          ? null
          : await prisma.emailLog.findFirst({
              where: {
                recipient: rebond.destinataire,
                createdAt: { gte: depuis, lte: survenuLe },
                // On ne « rebondit » que ce qui est parti. Un `pending` n'a pas encore
                // quitté la file : le marquer rebondi masquerait une panne d'envoi
                // derrière un refus du destinataire.
                status: "sent",
              },
              orderBy: { createdAt: "desc" },
              select: { id: true },
            });
      if (envoi !== null) {
        await prisma.emailLog.update({
          where: { id: envoi.id },
          data: {
            status: "bounced",
            bounceType: rebond.type,
            bounceReason: rebond.motif ?? rebond.diagnostic,
            bouncedAt: survenuLe,
          },
        });
        rattache = true;
      }

      // La réponse à un message de contact porte son propre état, et c'est LUI
      // que la console filtre sous « Rejeté ». Le mettre à jour aussi : sinon le
      // filtre resterait vide alors que le rebond est connu.
      // 🔴 Lot 2 (2026-09-02) — `toEmail` est la PII CHIFFRÉE de la demande
      // (`encryptPii`, non déterministe) : la comparer à une adresse en clair
      // ne pouvait JAMAIS correspondre, et ce bloc n'a rattaché aucun rebond
      // depuis sa naissance. On passe par l'empreinte de recherche que porte la
      // demande (`contactEmailHash`), faite pour ça.
      const empreinte = hashEmailForLookup(rebond.destinataire);
      if (empreinte !== null) {
        const demandes = await prisma.submission.findMany({
          where: { contactEmailHash: empreinte },
          select: { id: true },
        });
        if (demandes.length > 0) {
          // Lot L4b — dur : « rejetée » sur la DERNIÈRE réponse partie dans la fenêtre seulement ;
          // mou : état inchangé, l'événement est noté. Voir `livraison-reponse.ts`. Filet à part :
          // un échec ici ne retire rien au reste (l'alerte ci-dessous part quand même).
          try {
            await noterRebondSurReponses({
              demandeIds: demandes.map((d) => d.id),
              type: rebond.type,
              survenuLe,
              depuis,
              motif: rebond.motif ?? rebond.diagnostic,
            });
          } catch {
            // Même doctrine : jamais d'erreur rendue à ZeptoMail.
          }
        }
      }
    } catch {
      // Base indisponible : on ne perd pas le rebond pour autant, l'alerte
      // ci-dessous part quand même. Répondre en erreur ferait retenter — et
      // ZeptoMail finirait par désabonner.
    }

    // Lot L2 « Candidatures unifiées » (2026-10-07) — la réponse écrite à un
    // CANDIDAT depuis la console porte elle aussi son état, et la frise de la
    // candidature affiche « rejetée par le serveur du destinataire » pour
    // `bounced`. Jusqu'ici aucun code n'écrivait cette valeur : une réponse à
    // une adresse morte restait « remise ».
    //
    // Bloc À PART, avec son propre filet : un échec ici ne doit rien retirer au
    // rattachement ci-dessus (journal des envois, réponses aux demandes), ni
    // l'inverse. Voir `rebondirReponseCandidature` plus bas.
    try {
      reponseCandidatRejetee = await rebondirReponseCandidature(
        rebond.destinataire,
        depuisRebond(survenuLe),
        survenuLe,
      );
    } catch {
      // Même doctrine que ci-dessus : jamais d'erreur rendue à ZeptoMail.
    }

    // E-mail écrit à la main depuis la console : il porte son propre état. Bloc à part, avec son
    // filet, comme ci-dessus. S'il bloque l'adresse, une ligne est posée au journal (quel que soit
    // le motif) : c'est d'elle que part « Lever le blocage ».
    try {
      if (manuel !== null) {
        bloqueeParManuel = await noterRebondSurEmailManuel(manuel, rebond.type, survenuLe);
      }
      if (bloqueeParManuel) {
        bloquee = await consignerRebondDur({
          destinataire: rebond.destinataire,
          motif: [rebond.motif, rebond.diagnostic].filter(Boolean).join(" — ") || null,
          survenuLe,
          dejaBloquee: true,
        });
      }
    } catch {
      // Jamais d'erreur rendue à ZeptoMail.
    }

    // Lot L3 (2026-09-24) — le rebond se lit AUSSI sur l'abonné à la lettre :
    // dur → `bounced`, mou → compteur. Jusque-là, le statut « Rejeté » n'était
    // posé par aucun code. Fail-soft, hors du bloc ci-dessus : un échec du
    // rattachement à l'envoi ne doit pas empêcher celui-ci, ni l'inverse.
    await noterRebondSurAbonne(rebond.destinataire, rebond.type, survenuLe);

    // 🔴 Rebond DUR sans envoi rattaché : l'adresse doit être bloquée quand même. `verdictAvantEnvoi`
    // ne lit que le journal : sans ligne « bounced / hard », les rappels J-1 / H-1 partaient vers
    // une adresse morte. On consigne une ligne dédiée (sans migration).
    if (rebond.type === "hard" && !rattache && !bloqueeParManuel) {
      try {
        bloquee = await consignerRebondDur({
          destinataire: rebond.destinataire,
          motif: [rebond.motif, rebond.diagnostic].filter(Boolean).join(" — ") || null,
          survenuLe,
        });
      } catch {
        // Base muette : l'alerte part quand même.
      }
    }
  } else if (rebond.type === "hard") {
    // Rebond dur lu mais sans adresse : impossible à bloquer, donc visible.
    void alerterMessageNonReconnu("hardbounce-sans-adresse");
  }

  // ── Alerte ────────────────────────────────────────────────────────────────
  //
  // Un rebond DUR seulement. Un rebond doux est transitoire par définition —
  // alerter dessus apprendrait à ignorer la catégorie, et c'est le dur qui
  // signale une adresse morte : le stagiaire ne recevra ni convocation, ni
  // attestation, tant que personne ne corrige.
  if (rebond.type === "hard") {
    const cibleId = cibleIdPourAdresse(rebond.destinataire);
    const alerte = {
      code: "email_rebond_dur",
      niveau: "important",
      titre: "Un e-mail a définitivement rebondi",
      message:
        // 🔴 L4b (critique C14) : adresse MASQUÉE, objet retiré. Si ce niveau part un jour par
        // e-mail groupé, aucune adresse ne voyage. Le motif du serveur est masqué aussi (un
        // diagnostic SMTP cite souvent l'adresse).
        `L'adresse « ${rebond.destinataire !== null ? redactEmail(rebond.destinataire) : "inconnue"} » a refusé définitivement un envoi. ` +
        `Motif du serveur : ${masquerMotifLivraison(rebond.motif ?? rebond.diagnostic) ?? "non communiqué"}. ` +
        `${bloqueeParManuel && !estAdresseDuDomaineDEnvoi(rebond.destinataire ?? "") ? "L'e-mail écrit à la main correspondant est marqué « rebond » : l'adresse est bloquée (plus aucun envoi). Si elle est correcte, lever le blocage depuis « E-mails envoyés »." : rattache ? "L'envoi correspondant est marqué « rebond »." : bloquee ? "Aucun envoi n'a pu être rattaché — l'adresse est bloquée quand même (plus aucun envoi). Si elle est correcte, lever le blocage depuis « E-mails envoyés »." : estAdresseDuDomaineDEnvoi(rebond.destinataire ?? "") ? "Adresse du domaine d'envoi : jamais bloquée, alerte seule — vérifier la boîte et les MX." : "Aucun envoi n'a pu être rattaché — le rebond est consigné ici."} ` +
        `Tant que l'adresse n'est pas corrigée, cette personne ne recevra ni convocation, ni attestation.` +
        (reponseCandidatRejetee
          ? ` La dernière réponse envoyée à ce candidat est marquée « rejetée » sur sa candidature.`
          : ""),
      cibleType: "EmailLog",
      // Dédoublonnage par ADRESSE : dix envois à une boîte morte produisent dix
      // rebonds, et une alerte par envoi rendrait la liste illisible pour un
      // seul geste à poser.
      cibleId,
    } as const;
    void creerOuDedup(alerte)
      // Alerte déjà ouverte : le rejet y est daté, même sans ligne à laquelle le rattacher.
      // Fermée entre les deux lectures : on en ouvre une.
      .then(async (creee) => {
        if (creee !== null) return;
        if (!(await noterRebondSurAlerteOuverte(cibleId, survenuLe))) await creerOuDedup(alerte);
      })
      .catch(() => {});
  } else if (!rattache && rebond.destinataire !== null) {
    // Rejet temporaire sans envoi rattaché : daté sur l'alerte ouverte, sinon l'envoi passerait
    // pour arrivé.
    await noterRebondSurAlerteOuverte(cibleIdPourAdresse(rebond.destinataire), survenuLe).catch(
      () => {},
    );
  }

  return { type: rebond.type, rattache };
}

/**
 * Une plainte pour spam, signature déjà vérifiée. Adresse absente : 200, rien. Jamais d'erreur
 * rendue à ZeptoMail (il retenterait, puis désabonnerait).
 */
async function traiterPlainte(destinataire: string | null): Promise<Response> {
  if (destinataire === null) return Response.json({ ok: true, ignored: "not_a_bounce" });
  let opposee = false;
  try {
    const r = await enregistrerOppositionPourAdresse(destinataire, { origine: "plainte-spam" });
    opposee = r.ok;
  } catch {
    // Même doctrine que le reste de la route.
  }
  // Lot L4b — la dernière réponse écrite à la main, partie dans les 30 jours, passe « signalée
  // comme indésirable ». Filet à part : l'opposition et l'alerte ci-dessous ne dépendent pas de lui.
  try {
    await noterPlainteSurReponses({ demandeIds: await demandesDeLAdresse(destinataire) });
  } catch {
    // Même doctrine que le reste de la route.
  }
  // Une alerte par ADRESSE (dédoublonnée) ; l'adresse y est masquée.
  void creerOuDedup({
    code: "email_plainte_spam",
    niveau: "important",
    titre: "Une plainte pour spam a été reçue",
    message:
      `L'adresse « ${redactEmail(destinataire)} » a signalé un e-mail comme indésirable. ` +
      (opposee
        ? "Elle est désormais écartée des sollicitations ; les factures et pièces continuent de partir."
        : "L'enregistrement de l'opposition a échoué : à faire à la main depuis la console."),
    cibleType: "EmailOpposition",
    // Empreinte, pas l'adresse : aucune adresse lisible dans l'alerte.
    cibleId: cibleIdPourAdresse(destinataire),
  }).catch(() => {});
  return Response.json({ ok: true, type: "plainte", opposee });
}

/** Début de la fenêtre de rattachement — même calcul que le bloc principal. */
function depuisRebond(survenuLe: Date): Date {
  return new Date(survenuLe.getTime() - FENETRE_RATTACHEMENT_HEURES * 3600_000);
}

/** Marge sur l'heure du rebond : `envoyeLe` est écrit APRÈS la réponse du relais. */
const MARGE_REFUS_IMMEDIAT_MS = 5 * 60_000;

interface EmailManuelVise {
  readonly id: string;
  readonly statut: string;
  readonly rebondType: string | null;
}

/**
 * La DERNIÈRE ligne d'`emails_manuels` partie vers cette adresse dans la fenêtre, ou `null` si un
 * envoi du journal est aussi récent ou plus récent (c'est alors lui qui a rebondi).
 */
async function lireEmailManuelVise(
  destinataire: string,
  depuis: Date,
  survenuLe: Date,
): Promise<EmailManuelVise | null> {
  const empreinte = hashEmailForLookup(destinataire);
  if (empreinte === null) return null;
  const manuel = await prisma.emailManuel.findFirst({
    where: {
      destinataireHash: empreinte,
      statut: { in: ["envoye", "rebondi"] },
      envoyeLe: { gte: depuis, lte: new Date(survenuLe.getTime() + MARGE_REFUS_IMMEDIAT_MS) },
    },
    orderBy: { envoyeLe: "desc" },
    select: { id: true, statut: true, rebondType: true, envoyeLe: true },
  });
  if (manuel === null || manuel.envoyeLe === null) return null;
  // `bounced` compris : un webhook répété ne doit pas se reporter sur l'autre table.
  const filtre = {
    recipient: destinataire,
    status: { in: ["sent", "bounced"] as Array<"sent" | "bounced"> },
    template: { not: GABARIT_REBOND_CONSIGNE },
  };
  // On compare des DÉPARTS : un rappel est créé bien avant de partir. Une ligne sans `sentAt`
  // retombe sur sa date de création.
  const [parti, sansDate] = await Promise.all([
    prisma.emailLog.findFirst({
      where: { ...filtre, sentAt: { gte: depuis, lte: survenuLe } },
      orderBy: { sentAt: "desc" },
      select: { sentAt: true },
    }),
    prisma.emailLog.findFirst({
      where: { ...filtre, sentAt: null, createdAt: { gte: depuis, lte: survenuLe } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  const dernier = Math.max(parti?.sentAt?.getTime() ?? 0, sansDate?.createdAt.getTime() ?? 0);
  if (dernier >= manuel.envoyeLe.getTime()) return null;
  return manuel;
}

/**
 * Note le rebond sur la ligne visée. Dur : `rebondi` (l'adresse est alors retenue pour tous les
 * envois, `lireRebondDur`) ; mou : noté, état inchangé. Déjà `rebondi` (webhook reçu deux fois) :
 * rien. Rend `true` si cette ligne bloque l'adresse.
 */
async function noterRebondSurEmailManuel(
  vise: EmailManuelVise,
  type: "hard" | "soft",
  survenuLe: Date,
): Promise<boolean> {
  if (vise.statut !== "envoye") return type === "hard" && vise.rebondType === "hard";
  const { count } = await prisma.emailManuel.updateMany({
    where: { id: vise.id, statut: "envoye" },
    data: {
      ...(type === "hard" ? { statut: "rebondi" } : {}),
      rebondType: type,
      rebondiLe: survenuLe,
      modifieLe: new Date(),
    },
  });
  return type === "hard" && count > 0;
}

/**
 * Lot L2 — marque « rejetée » la DERNIÈRE réponse envoyée à un candidat dont
 * l'adresse vient de rebondir. Rend `true` si une réponse a changé d'état.
 *
 * ## Pourquoi l'empreinte, et pas `providerMessageId`
 *
 * `JobApplicationReply.toEmail` est chiffré à IV aléatoire : aucune égalité SQL
 * n'y est possible. Et `providerMessageId` porte le `Message-ID` SMTP rendu par
 * nodemailer, pas le `request_id` que ZeptoMail met dans le rebond : les deux
 * ne se comparent pas. On passe donc, comme pour les demandes de contact, par
 * l'empreinte de recherche (`JobApplication.emailHash`, même
 * `hashEmailForLookup`) et la fenêtre de temps.
 *
 * ## Les trois règles
 *
 *  · Seule la DERNIÈRE réponse partie dans la fenêtre est candidate. Un `pending`
 *    ou un `failed` n'a pas de `sentAt` et n'est jamais touché : marquer rejeté
 *    ce qui n'est pas parti masquerait une panne d'envoi.
 *  · Idempotent : si cette dernière réponse est DÉJÀ `bounced` (ZeptoMail
 *    retente un webhook), on ne descend PAS à la réponse précédente — sinon un
 *    simple renvoi du même rebond marquerait à tort un message plus ancien.
 *  · Écriture gardée par `deliveryStatus: "sent"` : si l'état a changé entre la
 *    lecture et l'écriture (renvoi manuel, par exemple), on n'écrase rien.
 *
 * Le journal de la candidature (en ajout seul) n'est pas touché : le plan
 * (§ 4.2) ne prévoit que l'état de la réponse, que la frise lit déjà.
 */
async function rebondirReponseCandidature(
  destinataire: string,
  depuis: Date,
  survenuLe: Date,
): Promise<boolean> {
  const empreinte = hashEmailForLookup(destinataire);
  if (empreinte === null) return false;

  const derniere = await prisma.jobApplicationReply.findFirst({
    where: {
      application: { emailHash: empreinte },
      sentAt: { gte: depuis, lte: survenuLe },
      deliveryStatus: { in: ["sent", "bounced"] },
    },
    orderBy: { sentAt: "desc" },
    select: { id: true, deliveryStatus: true },
  });
  if (derniere === null || derniere.deliveryStatus !== "sent") return false;

  const { count } = await prisma.jobApplicationReply.updateMany({
    where: { id: derniere.id, deliveryStatus: "sent" },
    data: { deliveryStatus: "bounced" },
  });
  return count > 0;
}
