/**
 * Accord « page sur le site » donné DEPUIS l'espace (après la signature) : même case, mêmes textes, même preuve
 * qu'à la signature (`validerLieuProvisoire` puis `enregistrerAccordProvisoire`), puis `creerPageProvisoire` si
 * `equipe.page_provisoire` est allumé.
 *
 * Autorisation SERVEUR, limitée au dossier du lien : le dossier est relu par `lireDossierParLien(id, jeton)` ; l'identifiant
 * écrit en base est celui de CE dossier, jamais une valeur du formulaire. Tout est derrière
 * `equipe.accord_provisoire_signature` : éteint, rien n'est lu ni écrit. La case n'est jamais pré-cochée : sans
 * `pageProvisoire=1`, rien n'est enregistré. Aucune donnée personnelle dans Sentry ni dans les journaux.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { captureException } from "@sentry/nextjs";
import { redirect } from "next/navigation";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { creerPageProvisoire } from "@/features/apporteurs-reseau/page-provisoire";
import {
  enregistrerAccordProvisoire,
  validerLieuProvisoire,
} from "@/features/apporteurs-reseau/page-provisoire-accord";
import { surLeSiteProposable } from "@/features/apporteurs-reseau/page-provisoire-espace";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

function texte(fd: FormData, nom: string, max: number): string {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Un segment d'adresse sûr (le lien est recomposé, jamais repris tel quel d'une valeur libre). */
function segment(v: string): string {
  return encodeURIComponent(v);
}

async function ipHachee(): Promise<string | null> {
  try {
    return hashIp(await getClientIp());
  } catch {
    // Sel absent : aucune IP en clair, jamais.
    return null;
  }
}

function signalerErreur(): void {
  captureException(new Error("apporteur-page-provisoire : accord depuis l'espace échoué"), {
    tags: { service: "apporteur-page-provisoire" },
  });
}

export async function accorderSurLeSiteAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id", 64);
  const jeton = texte(fd, "jeton", 200);
  const ecran = `/apporteur/dossier/${segment(id)}/${segment(jeton)}/ma-page/sur-le-site`;
  if (!id || !jeton || id.toLowerCase() === ID_DOSSIER_EXEMPLE) redirect(`${ecran}?e=indisponible`);

  // Autorisation : le lien, rien d'autre. Le dossier lu ici est le SEUL dont on écrit l'accord.
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    redirect(`${ecran}?e=indisponible`);
  }
  const base = `/apporteur/dossier/${dossier.id}/${segment(jeton)}/ma-page/sur-le-site`;

  // Interrupteur éteint : aucun effet.
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.accordProvisoireSignature))) {
    redirect(`${base}?e=indisponible`);
  }
  // Un acte de la personne : jamais fait à sa place en « Agir comme lui » sur un dossier réel.
  if (await refusActeEnEmprunt(dossier.id, jeton, "consentement_publication")) {
    redirect(`${base}?e=emprunt`);
  }
  const limite = await checkRateLimit(`apporteur-page-provisoire:${dossier.id}`, {
    limit: 10,
    windowSec: 3600,
    surPanne: "laisser-passer",
  });
  if (!limite.allowed) redirect(`${base}?e=erreur`);

  // La case n'est jamais pré-cochée : sans elle, rien n'est enregistré.
  if (fd.get("pageProvisoire") !== "1") redirect(`${base}?e=case`);

  let resultat: "ok" | "ok_sans_page" = "ok";
  try {
    if (!(await surLeSiteProposable(dossier.id))) redirect(`${base}?e=deja`);
    const lieu = await validerLieuProvisoire({
      accepte: true,
      departementCode: texte(fd, "provisoireDepartement", 3),
      commune: texte(fd, "provisoireCommune", 120),
      afficherVille: fd.get("provisoireVille") === "1",
    });
    if (!lieu.ok) redirect(`${base}?e=lieu`);
    await enregistrerAccordProvisoire({
      apporteurId: dossier.id,
      lieu,
      ipHash: await ipHachee(),
      userAgent: await getClientUserAgent(),
    });
    // La page n'est créée que si `equipe.page_provisoire` est allumé ; l'accord, lui, est acquis.
    resultat = "ok_sans_page";
    if (await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire)) {
      const r = await creerPageProvisoire(dossier.id);
      if (r.cree) resultat = "ok";
    }
  } catch (e) {
    if (typeof e === "object" && e !== null && "digest" in e) throw e; // la redirection de Next
    signalerErreur();
    redirect(`${base}?e=erreur`);
  }
  redirect(`${base}?ok=${resultat === "ok" ? "1" : "2"}`);
}
