// ÉCRIRE À PLUSIEURS POSTULANTS D'UN SEUL GESTE — Server Action.
//
// 🔴 UN MODULE À PART, comme `actions-en-masse.ts` et pour la même raison : une
//    erreur unitaire abîme un dossier, une erreur en masse en abîme cinquante.
//    Sauf qu'ici elle ne les abîme pas — elle écrit à cinquante personnes, et
//    ça ne se rattrape pas. Les garde-fous propres à ce risque méritent d'être
//    lisibles ensemble.
//
// ⛔ CE GESTE N'EXISTE QUE DU CÔTÉ EMPLOI. Le pourquoi est écrit en tête de
//    `reponse-en-masse.ts` : un envoi groupé à des apporteurs d'affaires
//    fabrique une pièce du faisceau de requalification.

"use server";

import { z } from "zod";
import { revalidatePath, updateTag } from "next/cache";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { peutOuvrirDossierCandidat } from "@/server/auth/habilitations";
import { INBOX_COUNTS_TAG } from "@/features/admin-inbox/cache-tags";
import { MODELES_REPONSE_IDS, remplirModele } from "@/content/recrutement/modeles-reponse";

import { PLAFOND_EN_MASSE } from "./en-masse";
import { ecrireEtEnfilerReponse } from "./envoyer-reponse";
import { apercevoirReponseCandidat, type ApercuReponseCandidat } from "./rendu-reponse";
import { lienComplement } from "@/features/job-application/complement";
import {
  preparerEnvois,
  type EcartPrepare,
  type EtatReponseEnMasse,
  type DestinatairePrepare,
} from "./reponse-en-masse";

/**
 * 🔴 EXACTEMENT la garde du composeur unitaire, et pas une de moins.
 *
 * Le raisonnement est celui de `requireEcritureCandidature` : répondre expose
 * l'identité du candidat, donc quiconque écrit doit pouvoir lire le dossier.
 * `editor` n'a pas ce droit. Un geste groupé plus PERMISSIF que le geste
 * unitaire qu'il répète cinquante fois serait une porte de service — et c'est
 * la forme que prennent la plupart des escalades de privilège : non pas une
 * garde absente, mais une garde plus faible sur le chemin qu'on a écrit après.
 */
async function requireEcritureCandidature(): Promise<{ userId: string; nom: string }> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role ?? "reader";
  if (!peutOuvrirDossierCandidat(role)) throw new Error("forbidden");
  const nom = (session.user as { name?: string }).name ?? session.user.email ?? session.user.id;
  return { userId: session.user.id, nom };
}

const schema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(PLAFOND_EN_MASSE),
  subject: z.string().min(2).max(120),
  bodyMarkdown: z.string().min(1).max(50_000),
  modele: z.enum(MODELES_REPONSE_IDS).default("libre"),
});

/** Le jeton du lien change à chaque appel : dans l'objet, aucun doublon ne serait reconnu. */
const REFUS_LIEN_DANS_OBJET =
  "La variable {lien_complement} n’est pas permise dans l’objet. Placez-la dans le message.";

/** Fenêtre longue : un lot interrompu se reprend bien après le double clic. */
const FENETRE_DOUBLON_ENVOI_GROUPE_MS = 24 * 3600_000;

/**
 * Dossiers chargés et messages personnalisés, un par destinataire : ce que l'envoi et
 * l'aperçu partagent. `null` : aucun dossier trouvé. Non exporté (fichier `"use server"`).
 */
async function preparerEnMasse(data: z.output<typeof schema>) {
  const dossiers = await prisma.jobApplication.findMany({
    where: { id: { in: data.ids } },
    select: {
      id: true,
      email: true,
      locale: true,
      status: true,
      offerTitleSnap: true,
      firstName: true,
      offer: { select: { id: true, screeningQuestions: true } },
    },
  });
  if (dossiers.length === 0) return null;

  // Le prénom est CHIFFRÉ en base. On le déchiffre ici, dans le processus web
  // qui a la clé, et uniquement pour le substituer : il ne repart pas en base.
  // Le lien n'est signé que s'il est employé : inutile de fabriquer cinquante
  // jetons pour un message qui n'en contient pas.
  const avecLien = data.bodyMarkdown.includes("{lien_complement}");
  const destinataires: DestinatairePrepare[] = await Promise.all(
    dossiers.map(async (d) => ({
      id: d.id,
      prenom: prenomLisible(d.firstName),
      poste: d.offerTitleSnap,
      lienComplement: avecLien ? await lienComplement(d.id, d.offer) : null,
    })),
  );

  const { envois, ecartes } = preparerEnvois(
    destinataires,
    { objet: data.subject, corps: data.bodyMarkdown },
    remplirModele,
  );

  return { dossiers, envois, ecartes };
}

/** Compte rendu de l'envoi, plus les messages identiques que la garde contre le doublon a retenus. */
export type EtatEnvoiGroupe = EtatReponseEnMasse & { dejaEnFile?: number };

/**
 * Répond à une sélection de candidatures — un message par personne.
 *
 * ── 🔴 CE QUI DIFFÈRE DU GESTE DE STATUT GROUPÉ, ET POURQUOI ──────────────
 * Le geste de statut est « tout passe ou rien ne passe », une seule
 * transaction. Ici c'est IMPOSSIBLE, et prétendre le contraire serait pire que
 * de l'assumer : un e-mail remis à la file est parti. Il n'existe pas de
 * transaction qui le rappelle.
 *
 * On procède donc destinataire par destinataire, et on rend un compte rendu à
 * QUATRE nombres qui ne se mélangent pas :
 *
 *   · `envoyees`  — écrites en base ET acceptées par la file ;
 *   · `ecartees`  — écartées AVANT tout envoi, rien n'a été écrit pour elles ;
 *   · `echouees`  — écrites, mais refusées par la file : elles portent `failed`
 *                   et la fiche propose de les rejouer.
 *   · `dejaEnFile` — retenues par la garde contre le doublon, rien n'a été écrit.
 *
 * Un seul total « 50 traitées » aurait été un mensonge utile à personne. C'est
 * précisément ce compte rendu qu'on relit quand un candidat dit « je n'ai rien
 * reçu ».
 *
 * ── UN MESSAGE PAR PERSONNE, JAMAIS UNE COPIE CARBONE ─────────────────────
 * Chaque destinataire reçoit son propre envoi, personnalisé depuis SON dossier.
 * Aucun `cc`, aucun `bcc` : mettre quinze candidats à la même offre en copie
 * leur apprendrait mutuellement leur candidature. Le chemin d'écriture ne le
 * permet d'ailleurs pas — il pose une adresse par ligne — et c'est heureux.
 *
 * ── ORDRE ET INTERRUPTION ─────────────────────────────────────────────────
 * Les envois sont séquentiels et non parallèles. Ce n'est pas de la prudence
 * de débutant : cinquante `$transaction` simultanées épuisent le pool Prisma,
 * et l'échec qui en sort accuse la base au lieu du parallélisme. Cinquante
 * envois séquentiels tiennent largement dans le budget d'une Server Action.
 */
export async function repondreEnMasseAction(
  _prev: EtatEnvoiGroupe,
  formData: FormData,
): Promise<EtatEnvoiGroupe> {
  let acteur: { userId: string; nom: string };
  try {
    acteur = await requireEcritureCandidature();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }

  const parsed = schema.safeParse({
    ids: formData.getAll("ids").map(String),
    subject: formData.get("subject"),
    bodyMarkdown: formData.get("bodyMarkdown"),
    modele: formData.get("modele") ?? undefined,
  });
  if (!parsed.success) {
    // Le cas le plus fréquent est « aucune case cochée » : le dire, plutôt que
    // « champs invalides », qui envoie relire le formulaire.
    const aucun = formData.getAll("ids").length === 0;
    if (aucun) return { ok: false, error: "Aucune candidature sélectionnée." };
    if (formData.getAll("ids").length > PLAFOND_EN_MASSE) {
      return { ok: false, error: `Au plus ${PLAFOND_EN_MASSE} destinataires par envoi.` };
    }
    return { ok: false, error: "Objet et message sont obligatoires." };
  }

  if (parsed.data.subject.includes("{lien_complement}")) {
    return { ok: false, error: REFUS_LIEN_DANS_OBJET };
  }

  const prepare = await preparerEnMasse(parsed.data);
  if (!prepare) return { ok: false, error: "Aucune candidature trouvée." };
  const { dossiers, envois, ecartes } = prepare;

  const parId = new Map(dossiers.map((d) => [d.id, d]));
  const details: EcartPrepare[] = [...ecartes];

  // Sélectionné puis disparu entre le clic et l'envoi. Sans cette ligne, l'écran
  // dirait « 47 envoyées » sur une sélection de 50 et laisserait chercher les
  // trois manquantes dans les logs.
  for (const id of parsed.data.ids) {
    if (!parId.has(id)) details.push({ id, motif: "dossier_introuvable", variables: [] });
  }
  let envoyees = 0;
  let echouees = 0;
  let dejaEnFile = 0;

  for (const envoi of envois) {
    const dossier = parId.get(envoi.id);
    if (!dossier) continue;

    // 🔴 La garde de l'envoi unitaire, élargie pour la reprise d'un lot : 24 h et « issue
    // inconnue ». Elle compare le texte AVANT le remplacement de `{lien_complement}`, dont le
    // jeton change à chaque appel.
    const issue = await ecrireEtEnfilerReponse(
      dossier,
      acteur,
      {
        subject: envoi.objet,
        bodyMarkdown: envoi.corps,
        texteSaisi: remplirModele(parsed.data.bodyMarkdown, {
          prenom: prenomLisible(dossier.firstName),
          poste: dossier.offerTitleSnap,
        }),
        modele: parsed.data.modele,
      },
      {
        garderContreDoublon: true,
        fenetreEnvoyeMs: FENETRE_DOUBLON_ENVOI_GROUPE_MS,
        retenirIssueInconnue: true,
        retenirDepartRecent: true,
      },
    );

    if (!issue.ecrit && issue.error === "doublon") {
      dejaEnFile += 1;
      continue;
    }
    if (!issue.ecrit) {
      // Rien n'a été écrit pour cette personne. Elle rejoint les écartées, avec
      // SON motif — « adresse illisible » et « variable non résolue » appellent
      // deux gestes de rattrapage différents, et les confondre ferait chercher
      // le défaut au mauvais endroit.
      details.push({
        id: envoi.id,
        motif:
          issue.error === "invalid_recipient" ? "destinataire_injoignable" : "ecriture_impossible",
        variables: [],
      });
      continue;
    }
    if (issue.enfile) envoyees += 1;
    else echouees += 1;
  }

  revalidatePath(adminPath("fr", "contacts/candidatures"));
  updateTag(INBOX_COUNTS_TAG);

  return {
    ok: true,
    envoyees,
    ecartees: details.length,
    echouees,
    details,
    dejaEnFile,
  };
}

export type EtatApercuEnMasse =
  | {
      ok: true;
      /** Combien de personnes recevront l'e-mail. */
      nombre: number;
      /** Ces personnes, pour choisir laquelle regarder. */
      choix: readonly { id: string; libelle: string }[];
      /** `null` quand personne ne recevrait rien. */
      apercu: (ApercuReponseCandidat & { id: string; destinataire: string }) | null;
      /** Les dossiers cochés qui ne recevront rien, avec le motif que l'envoi donnerait. */
      ecartes: readonly EcartPrepare[];
    }
  | {
      ok: false;
      error: string;
      /** Présents quand seul le rendu a échoué : les écartés sont déjà connus. */
      nombre?: number;
      ecartes?: readonly EcartPrepare[];
    };

const schemaApercu = schema.extend({ voir: z.string().uuid().optional() });

/**
 * Aperçu d'un envoi groupé, pour UN destinataire au choix : même garde, même préparation et
 * même rendu que l'envoi. N'écrit rien, ne met rien en file, ne journalise rien.
 */
export async function apercuReponseEnMasseAction(
  input: z.input<typeof schemaApercu>,
): Promise<EtatApercuEnMasse> {
  try {
    await requireEcritureCandidature();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }
  const parsed = schemaApercu.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Objet, message et sélection sont obligatoires." };
  if (parsed.data.subject.includes("{lien_complement}")) {
    return { ok: false, error: REFUS_LIEN_DANS_OBJET };
  }
  const prepare = await preparerEnMasse(parsed.data);
  if (!prepare) return { ok: false, error: "Aucune candidature trouvée." };

  const parId = new Map(prepare.dossiers.map((d) => [d.id, d]));
  // Même tri que l'envoi : une adresse illisible n'est pas comptée.
  const ecartes: EcartPrepare[] = [...prepare.ecartes];
  for (const id of parsed.data.ids) {
    if (!parId.has(id)) ecartes.push({ id, motif: "dossier_introuvable", variables: [] });
  }
  const recoivent = prepare.envois.flatMap((envoi) => {
    const dossier = parId.get(envoi.id);
    if (!dossier) return [];
    const destinataire = decryptPii(dossier.email);
    if (!isDecryptedEmailUsable(destinataire)) {
      ecartes.push({ id: envoi.id, motif: "destinataire_injoignable", variables: [] });
      return [];
    }
    return [{ envoi, dossier, destinataire }];
  });
  const choix = recoivent.map(({ dossier }) => ({
    id: dossier.id,
    libelle: `${prenomLisible(dossier.firstName) ?? "Sans prénom"} (${dossier.id.slice(0, 8)})`,
  }));
  const vu = recoivent.find((r) => r.envoi.id === parsed.data.voir) ?? recoivent[0];
  if (!vu) return { ok: true, nombre: 0, choix, apercu: null, ecartes };
  try {
    const apercu = await apercevoirReponseCandidat(vu.dossier, {
      subject: vu.envoi.objet,
      bodyMarkdown: vu.envoi.corps,
    });
    return {
      ok: true,
      nombre: recoivent.length,
      choix,
      apercu: { id: vu.envoi.id, destinataire: vu.destinataire, ...apercu },
      ecartes,
    };
  } catch {
    return {
      ok: false,
      error: "L’aperçu n’a pas pu être rendu.",
      nombre: recoivent.length,
      ecartes,
    };
  }
}

/** Prénom en clair, ou `null` si absent ou indéchiffrable. */
function prenomLisible(chiffre: string | null): string | null {
  if (!chiffre) return null;
  try {
    const clair = decryptPii(chiffre);
    return typeof clair === "string" && clair.trim().length > 0 ? clair : null;
  } catch {
    return null;
  }
}
