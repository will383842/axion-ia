/**
 * Lot 3 du changement d'e-mail : les actions de « Mon adresse e-mail » (espace apporteur).
 *
 * Formulaire 100 % serveur : l'action lit le dossier PAR SON LIEN, appelle le cœur (lot 2) puis redirige vers
 * `?email=<code>#email`. Le code est fermé ; l'adresse saisie n'est JAMAIS dans l'URL ni dans une réponse.
 * Interrupteur éteint : le cœur rend « ferme », rien n'est lu ni écrit.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { redirect } from "next/navigation";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import {
  annulerChangementEmail,
  demanderChangementEmail,
} from "@/features/apporteurs-reseau/changement-email";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { changementEmailActif } from "@/features/apporteurs-reseau/interrupteur-changement-email";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";

import type { CodeEmail } from "./textes-email";

const lien = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.slice(0, 100) : "");
const ADRESSE_MAX = 254;

async function dossierSigne(id: string, jeton: string) {
  const d = await lireDossierParLien(id, jeton);
  return d && !d.restreint && etatDeLaPage(d.statut) === "signe" ? d : null;
}

async function ipSure(): Promise<string | null> {
  try {
    return (await getClientIp()) ?? null;
  } catch {
    return null;
  }
}

async function uaSur(): Promise<string | null> {
  try {
    return (await getClientUserAgent()) ?? null;
  } catch {
    return null;
  }
}

/** Retour à l'espace avec un code fermé : jamais l'adresse. */
function retour(id: string, jeton: string, code: CodeEmail): never {
  const base = `/apporteur/dossier/${id}/${jeton}`;
  // V10 : la carte e-mail vit dans « Mes documents » ; la racine (accueil) ne l'affiche pas.
  redirect(
    espaceV10Pour(id) ? `${base}/documents?email=${code}#email` : `${base}?email=${code}#email`,
  );
}

const CODES_CONNUS = new Set([
  "ferme",
  "invalide",
  "trop",
  "iban-en-cours",
  "deja",
  "impossible",
  "recent",
  "plafond",
  "technique",
  "confirmee",
]);

function codeDuRefus(code: string | undefined): CodeEmail {
  return code && CODES_CONNUS.has(code) ? (code as CodeEmail) : "impossible";
}

/** Interrupteur éteint : aucune lecture, aucun appel du cœur ; retour à l'espace avec le code « ferme ». */
function siEteint(id: string, jeton: string): void {
  if (!changementEmailActif()) {
    const base = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
    redirect(
      espaceV10Pour(id) ? `${base}/documents?email=ferme#email` : `${base}?email=ferme#email`,
    );
  }
}

export async function demanderChangementEmailAction(fd: FormData): Promise<void> {
  const id = lien(fd.get("id"));
  const jeton = lien(fd.get("jeton"));
  siEteint(id, jeton);
  const dossier = await dossierSigne(id, jeton);
  if (!dossier) redirect("/apporteur/dossier/retrouver");
  // Emprunt d'un apporteur RÉEL : jamais de changement d'adresse (aucun e-mail ne part).
  if (await refusActeEnEmprunt(dossier.id, jeton, "changement_email")) {
    retour(dossier.id, jeton, "emprunt");
  }
  const brut = fd.get("email");
  const adresse = typeof brut === "string" ? brut.slice(0, ADRESSE_MAX + 1) : "";
  const r = await demanderChangementEmail({
    apporteurId: dossier.id,
    nouvelleAdresse: adresse,
    ip: await ipSure(),
    userAgent: await uaSur(),
    origine: "espace",
  });
  retour(dossier.id, jeton, r.ok ? "envoye" : codeDuRefus(r.code));
}

export async function annulerChangementEmailAction(fd: FormData): Promise<void> {
  const id = lien(fd.get("id"));
  const jeton = lien(fd.get("jeton"));
  siEteint(id, jeton);
  const dossier = await dossierSigne(id, jeton);
  if (!dossier) redirect("/apporteur/dossier/retrouver");
  if (await refusActeEnEmprunt(dossier.id, jeton, "annulation_changement_email")) {
    retour(dossier.id, jeton, "emprunt");
  }
  const r = await annulerChangementEmail({
    apporteurId: dossier.id,
    demandeId: lien(fd.get("demandeId")),
    ip: await ipSure(),
  });
  retour(dossier.id, jeton, r.ok ? "annule" : codeDuRefus(r.code));
}
