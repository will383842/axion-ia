/**
 * Accepter le règlement d'un challenge (lot 5-E1). La page est commune aux deux espaces.
 *
 * Tout est revérifié ici (interrupteurs, lien, dossier signé, débit) : le navigateur ne décide jamais.
 * « Voir en tant que » un apporteur réel : refusé et inscrit au journal, même en « Agir comme lui ».
 * Aucun e-mail. Formulaire HTML sans JavaScript : l'issue revient par redirection.
 *
 * Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { notFound, redirect } from "next/navigation";

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { accepterReglement } from "@/features/apporteurs-reseau/acceptation-reglement";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JETON = /^[A-Za-z0-9_.-]{1,100}$/;

const texte = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.slice(0, 100) : "");

async function ipHachee(): Promise<string | null> {
  try {
    return hashIp(await getClientIp());
  } catch {
    // Sel absent : aucune IP en clair, jamais.
    return null;
  }
}

export async function accepterReglementAction(fd: FormData): Promise<void> {
  if (!challengesEspaceActifs() || !challengesPaliersActifs()) notFound();
  const id = texte(fd.get("id"));
  const jeton = texte(fd.get("jeton"));
  const challengeId = texte(fd.get("challengeId"));
  if (!UUID.test(id) || !JETON.test(jeton) || !UUID.test(challengeId)) notFound();
  const retour = `/apporteur/dossier/${id}/${jeton}/challenge/reglement/${challengeId}`;

  if (await refusActeEnEmprunt(id, jeton, "acceptation_offre"))
    redirect(`${retour}?refus=emprunt#accord`);
  const ip = await ipHachee();
  const debit = await checkRateLimit(`apporteur-reglement:${ip ?? "sans-ip"}`, {
    limit: 10,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!debit.allowed) redirect(`${retour}?refus=attente#accord`);
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (fd.get("accepte") !== "oui") redirect(`${retour}?refus=case#accord`);

  let issue = "";
  try {
    const r = await accepterReglement({
      challengeId,
      apporteurId: dossier.id,
      ipHash: ip,
      empreinte: texte(fd.get("empreinte")),
    });
    if (!r.ok) issue = r.code === "change" ? "?refus=change" : "?refus=panne";
  } catch (e) {
    // Ni jeton ni identifiant : le nom de l'erreur seul.
    Sentry.captureException(
      new Error(`apporteur-reglement : ${e instanceof Error ? e.name : "inconnue"}`),
      { tags: { service: "apporteur-reglement" } },
    );
    issue = "?refus=panne";
  }
  redirect(`${retour}${issue}#accord`);
}
