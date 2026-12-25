/**
 * Actions de la page de l'avenant « Demandes reçues par votre page » (E9a).
 *
 * Chaque action passe la limite de débit par IP HACHÉE, puis appelle `deciderAvenantPage`, qui revérifie tout
 * (lien, dossier signé, proposition en attente, éligibilité, case, empreinte). Le navigateur ne décide jamais.
 * Aucun e-mail n'est envoyé ici. Formulaires HTML sans JavaScript : l'issue revient par redirection.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { notFound, redirect } from "next/navigation";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import {
  LIBELLE_REFUS_AVENANT_PAGE,
  type RefusAvenantPage,
} from "@/features/apporteurs-reseau/avenant-page/regles";
import {
  deciderAvenantPage,
  type DecisionAvenantPage,
} from "@/features/apporteurs-reseau/avenant-page/acceptation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JETON = /^[A-Za-z0-9_.-]{1,100}$/;

async function ipHachee(): Promise<string | null> {
  try {
    return hashIp(await getClientIp());
  } catch (e) {
    // Sel absent en production (`hashIp` lève) : aucune IP en clair, jamais.
    Sentry.captureException(
      new Error(
        `apporteur-avenant-page : IP non hachée (${e instanceof Error ? e.name : "inconnue"})`,
      ),
      { tags: { service: "apporteur-avenant-page", etape: "ip-hachee" } },
    );
    return null;
  }
}

const texte = (v: FormDataEntryValue | null, max: number) =>
  typeof v === "string" ? v.slice(0, max) : "";

function empreinteLueDe(v: FormDataEntryValue | null): string {
  return typeof v === "string" && /^[0-9a-f]{1,64}$/i.test(v) ? v.toLowerCase() : "";
}

async function decider(fd: FormData, decision: DecisionAvenantPage): Promise<void> {
  const id = texte(fd.get("id"), 40);
  const jeton = texte(fd.get("jeton"), 100);
  // Le lien de retour se construit avec ces deux valeurs : elles sont validées avant tout usage.
  if (!UUID.test(id) || !JETON.test(jeton)) notFound();
  const retour = `/apporteur/dossier/${id}/${jeton}/avenant-page`;

  const cle = `apporteur-avenant-page:${decision}:${(await ipHachee()) ?? "sans-ip"}`;
  const debit = await checkRateLimit(cle, { limit: 6, windowSec: 900, surPanne: "refuser" });
  if (!debit.allowed) redirect(`${retour}?refus=${debit.panne ? "panne" : "debit"}`);

  let issue: string;
  try {
    const r = await deciderAvenantPage({
      apporteurId: id,
      jeton,
      decision,
      cases: fd
        .getAll("cases")
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.slice(0, 60))
        .slice(0, 10),
      ipHash: await ipHachee(),
      userAgent: await getClientUserAgent(),
      empreinteLue: empreinteLueDe(fd.get("empreinteLue")),
    });
    // Jamais le texte du message dans l'adresse : un code de la liste fermée, que la page traduit.
    const code = (Object.keys(LIBELLE_REFUS_AVENANT_PAGE) as RefusAvenantPage[]).find(
      (k) => LIBELLE_REFUS_AVENANT_PAGE[k] === (r.ok ? "" : r.message),
    );
    issue = r.ok ? "" : `?refus=${code ?? r.raison}`;
  } catch (e) {
    // Contexte MINIMAL : ni jeton, ni identifiant, ni case — le nom de l'erreur seul.
    Sentry.captureException(
      new Error(
        `apporteur-avenant-page : décision échouée (${e instanceof Error ? e.name : "inconnue"})`,
      ),
      { tags: { service: "apporteur-avenant-page", etape: "decision" } },
    );
    issue = "?refus=panne";
  }
  redirect(`${retour}${issue}`);
}

export async function accepterAvenantPageAction(fd: FormData): Promise<void> {
  return decider(fd, "accepte");
}

export async function declinerAvenantPageAction(fd: FormData): Promise<void> {
  return decider(fd, "decline");
}
