/**
 * « J'autorise Axion-IA.com à faire ma facture » : l'accord d'un clic.
 *
 * Tout est revérifié ici (interrupteur, lien, dossier signé, débit) et dans `donnerAccord` (la prime est
 * bien celle de CETTE personne, le texte et le montant viennent du serveur). « Voir en tant que » un
 * apporteur réel : refusé et inscrit au journal, même en « Agir comme lui ». Formulaire HTML sans
 * JavaScript : l'issue revient par redirection.
 *
 * Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { donnerAccord } from "@/features/apporteurs-reseau/accord-facture-prime";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { accordFacturePrimeActif } from "@/features/apporteurs-reseau/interrupteur-accord-facture-prime";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";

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

export async function autoriserFactureDePrimeAction(fd: FormData): Promise<void> {
  if (!accordFacturePrimeActif()) notFound();
  const id = texte(fd.get("id"));
  const jeton = texte(fd.get("jeton"));
  const challengeId = texte(fd.get("challengeId"));
  if (!UUID.test(id) || !JETON.test(jeton) || !UUID.test(challengeId)) notFound();
  const retour = `/apporteur/dossier/${id}/${jeton}/mes-commissions`;

  if (await refusActeEnEmprunt(id, jeton, "acceptation_offre"))
    redirect(`${retour}?accord=emprunt#accord`);
  const ip = await ipHachee();
  const debit = await checkRateLimit(`apporteur-accord-facture:${ip ?? "sans-ip"}`, {
    limit: 10,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!debit.allowed) redirect(`${retour}?accord=panne#accord`);
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();

  let issue = "";
  try {
    const r = await donnerAccord({
      apporteurId: dossier.id,
      challengeId,
      canal: "espace_clic",
      ipHash: ip,
      empreinte: texte(fd.get("empreinte")),
    });
    // « change » : la page se recharge avec le texte à jour, rien n'est enregistré.
    if (!r.ok)
      issue = r.code === "ferme" ? "?accord=ferme" : r.code === "change" ? "" : "?accord=panne";
  } catch (e) {
    // Ni jeton ni identifiant : le nom de l'erreur seul.
    Sentry.captureException(
      new Error(`apporteur-accord-facture : ${e instanceof Error ? e.name : "inconnue"}`),
      { tags: { service: "apporteur-accord-facture" } },
    );
    issue = "?accord=panne";
  }
  // Même adresse, seule l'ancre change : sans cela, le navigateur garderait la carte d'avant le clic.
  revalidatePath(retour);
  redirect(`${retour}${issue}#accord`);
}
