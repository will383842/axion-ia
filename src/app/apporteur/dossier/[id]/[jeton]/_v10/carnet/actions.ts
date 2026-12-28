/**
 * Les gestes de « Mon carnet » (lot 10-D3) : lien contrôlé, puis le service du carnet pour
 * l'apporteur de ce lien. La réponse revient dans l'adresse (`?carnet=`), jamais une saisie.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { notFound, redirect } from "next/navigation";

import { carnetOuvertPour } from "@/features/apporteurs-reseau/carnet/ouverture";
import {
  ajouterEntreprise,
  ajouterPersonne,
  effacerCarnet,
  effacerPersonne,
  modifierEntreprise,
  modifierPersonne,
  retirerEntreprise,
} from "@/features/apporteurs-reseau/carnet/service";
import { transmettreContact } from "@/features/apporteurs-reseau/carnet/transmission";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { checkRateLimit } from "@/lib/rate-limit";

import type { ReponseCarnet } from "../textes-v10/carnet";

/** Une saisie trop longue est bornée ici, puis par le service. */
const champ = (fd: FormData, nom: string, max = 700) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.slice(0, max) : "";
};

const entrepriseSaisie = (fd: FormData) => ({
  entreprise: champ(fd, "entreprise"),
  ville: champ(fd, "ville"),
  numero: champ(fd, "numero", 40),
});

const personneSaisie = (fd: FormData) => ({
  prenom: champ(fd, "prenom"),
  nom: champ(fd, "nom"),
  fonction: champ(fd, "fonction"),
  email: champ(fd, "email"),
  telephone: champ(fd, "telephone", 100),
});

/**
 * Lien personnel, contrat signé et non restreint, nouvel espace ouvert pour lui, interrupteur allumé
 * et contrat en vigueur qui prévoit le carnet, jamais en emprunt.
 */
async function geste(
  fd: FormData,
  agir: (apporteurId: string) => Promise<ReponseCarnet>,
  { plafonne = true }: { plafonne?: boolean } = {},
): Promise<never> {
  const jeton = champ(fd, "jeton", 200);
  if (jeton === JETON_EMPRUNT) notFound();
  const dossier = await lireDossierParLien(champ(fd, "id", 100), jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();
  if (!(await carnetOuvertPour(dossier.id))) notFound();
  let reponse: ReponseCarnet = "indisponible";
  try {
    // Plafond technique contre l'écriture en rafale ; jamais montré comme un quota.
    const permis =
      !plafonne ||
      (
        await checkRateLimit(`apporteur-carnet:${dossier.id}`, {
          limit: 300,
          windowSec: 86_400,
          surPanne: "refuser",
        })
      ).allowed;
    if (permis) reponse = await agir(dossier.id);
  } catch (e) {
    // Le nom de l'erreur seulement : ni saisie ni identifiant.
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-carnet : échec (${nom})`), {
      tags: { service: "apporteur-carnet" },
    });
  }
  redirect(`/apporteur/dossier/${dossier.id}/${jeton}/entreprises?vue=carnet&carnet=${reponse}`);
}

/** L'entreprise, puis la personne si un de ses champs est rempli. Seul le nom est obligatoire. */
export async function ajouterContactAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) => {
    const e = await ajouterEntreprise(apporteurId, entrepriseSaisie(fd));
    if (!e.ok) return e.refus;
    const personne = personneSaisie(fd);
    if (Object.values(personne).every((v) => v.trim() === "")) return "ajoutee";
    const p = await ajouterPersonne(apporteurId, e.id, personne);
    if (p.ok) return "ajoutee";
    if (p.refus === "nom") return "personneNom";
    if (p.refus === "email") return "personneEmail";
    if (p.refus === "telephone") return "personneTelephone";
    return "personneAutre";
  });
}

export async function modifierEntrepriseAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) => {
    const r = await modifierEntreprise(apporteurId, champ(fd, "ligne", 50), entrepriseSaisie(fd));
    if (r.ok) return "enregistree";
    // Réponses à part : le formulaire d'AJOUT ne doit pas se rouvrir pour une modification.
    if (r.refus === "nom") return "modifNom";
    if (r.refus === "numero") return "modifNumero";
    if (r.refus === "deja") return "modifDeja";
    return r.refus;
  });
}

export async function ajouterPersonneAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) => {
    const r = await ajouterPersonne(apporteurId, champ(fd, "ligne", 50), personneSaisie(fd));
    return r.ok ? "ajoutee" : r.refus === "nom" ? "modifNom" : r.refus;
  });
}

export async function modifierPersonneAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) => {
    const r = await modifierPersonne(apporteurId, champ(fd, "personne", 50), personneSaisie(fd));
    return r.ok ? "enregistree" : r.refus === "nom" ? "modifNom" : r.refus;
  });
}

export async function effacerPersonneAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) =>
    (await effacerPersonne(apporteurId, champ(fd, "personne", 50))) ? "effacee" : "indisponible",
  );
}

export async function retirerEntrepriseAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) =>
    (await retirerEntreprise(apporteurId, champ(fd, "ligne", 50))) ? "retiree" : "indisponible",
  );
}

/** « Transmettre n'est pas déclarer ». La case « J'ai informé cette personne » est exigée ici aussi. */
export async function transmettreContactAction(fd: FormData): Promise<void> {
  await geste(fd, (apporteurId) =>
    transmettreContact(apporteurId, champ(fd, "personne", 50), champ(fd, "informee", 5) === "oui"),
  );
}

/**
 * La case de confirmation est exigée ici aussi, pas seulement à l'écran. Hors du plafond de gestes :
 * effacer ses données reste toujours possible.
 */
export async function effacerCarnetAction(fd: FormData): Promise<void> {
  await geste(
    fd,
    async (apporteurId) =>
      champ(fd, "confirme", 5) === "oui" && (await effacerCarnet(apporteurId))
        ? "toutEfface"
        : "indisponible",
    { plafonne: false },
  );
}
