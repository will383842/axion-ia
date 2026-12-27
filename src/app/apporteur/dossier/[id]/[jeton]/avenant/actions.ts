/**
 * Les actions de la page d'acceptation de l'avenant 2.8 (lot S2, PR 2512).
 *
 * Chaque action passe la limite de débit par IP HACHÉE, puis appelle `deciderAvenant`,
 * qui revérifie tout (lien, dossier signé, avenant « propose », cases, empreinte).
 * Le navigateur ne décide jamais. Aucun e-mail n'est envoyé ici.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import {
  deciderAvenant,
  type DecisionAvenant,
} from "@/features/apporteurs-reseau/avenant/acceptation";

export type Resultat = { ok: true } | { ok: false; message: string };

const TROP: Resultat = { ok: false, message: "Trop de demandes. Réessayez dans quelques minutes." };
// Limiteur en panne : la personne n'a pas fait « trop de demandes ».
const PANNE: Resultat = {
  ok: false,
  message:
    "Nous n'avons pas pu enregistrer votre demande pour le moment. Réessayez dans quelques minutes.",
};

async function ipHachee(): Promise<string | null> {
  try {
    return hashIp(await getClientIp());
  } catch (e) {
    // Sel absent en production (`hashIp` lève) : aucune IP en clair, jamais. Sans sel,
    // toutes les IP partagent la même clé de débit : on alerte (sans donnée personnelle).
    Sentry.captureException(
      new Error(`apporteur-avenant : IP non hachée (${e instanceof Error ? e.name : "inconnue"})`),
      { tags: { service: "apporteur-avenant", etape: "ip-hachee" } },
    );
    return null;
  }
}

const lien = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.slice(0, 100) : "");

/** L'empreinte du texte affiché : 64 caractères hexadécimaux au plus, sinon chaîne vide. */
function empreinteLueDe(v: FormDataEntryValue | null): string {
  return typeof v === "string" && /^[0-9a-f]{1,64}$/i.test(v) ? v.toLowerCase() : "";
}

function casesDe(fd: FormData): string[] {
  return fd
    .getAll("cases")
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.slice(0, 60))
    .slice(0, 10);
}

async function decider(fd: FormData, decision: DecisionAvenant): Promise<Resultat> {
  const cle = `apporteur-avenant:${decision}:${(await ipHachee()) ?? "sans-ip"}`;
  const debit = await checkRateLimit(cle, {
    limit: 6,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!debit.allowed) return debit.panne ? PANNE : TROP;
  try {
    const r = await deciderAvenant({
      apporteurId: lien(fd.get("id")),
      jeton: lien(fd.get("jeton")),
      decision,
      cases: casesDe(fd),
      ipHash: await ipHachee(),
      userAgent: await getClientUserAgent(),
      empreinteLue: empreinteLueDe(fd.get("empreinteLue")),
      ...(fd.has("ficheLue") ? { ficheLue: empreinteLueDe(fd.get("ficheLue")) } : {}),
    });
    return r.ok ? { ok: true } : { ok: false, message: r.message };
  } catch (e) {
    // Contexte MINIMAL : ni jeton, ni identifiant, ni case — le nom de l'erreur seul.
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-avenant : décision échouée (${nom})`), {
      tags: { service: "apporteur-avenant", etape: "decision" },
    });
    return {
      ok: false,
      message:
        "Votre réponse n'a pas pu être enregistrée. Réessayez dans quelques minutes ; si elle bloque encore, répondez à notre e-mail.",
    };
  }
}

export async function accepterAvenantAction(fd: FormData): Promise<Resultat> {
  return decider(fd, "accepte");
}

export async function declinerAvenantAction(fd: FormData): Promise<Resultat> {
  return decider(fd, "decline");
}
