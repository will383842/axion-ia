/**
 * Avenant « option d'appel » (`option-appel-v1`) — la CONSOLE : état, proposition, retrait d'une proposition,
 * renvoi de la confirmation, fin demandée (article 15.4), et l'envoi de la notification (article 15.1).
 *
 * Interrupteur `equipe.avenant_appel` (éteint par défaut, échec de lecture = éteint) : éteint, la vue est
 * `null` (la fiche ne montre rien de neuf) et chaque geste est refusé. Il ne retire JAMAIS un avenant accepté.
 *
 * Une seule ligne ACTIVE par apporteur, toutes versions confondues (index unique partiel) : une proposition
 * `demandes-page-v1` en attente doit d'abord être retirée ; un `demandes-page-v1` ACCEPTÉ se traite à la main.
 *
 * ⚠️ Aucun `server-only` (les tests l'importent). Aucun nom ni donnée d'apporteur dans les journaux.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { STATUTS_JURIDIQUES } from "@/lib/statut-juridique";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { lireAvenantEnregistre } from "../avenant/depot";
import { lireDossier } from "../donnees";
import { envoyer } from "../envois";
import { versionNormalisee } from "../regle-attribution";
import { lireResiliationEnCours } from "../resiliation";
import { retraitDe } from "../retrait";
import { dateFrancaise, estSociete, valeursDuContrat } from "../signature-regles";
import { signalerErreurReseau } from "../signaler";
import {
  AvenantPageErreur,
  changerStatutPage,
  creerPropositionPage,
  lireAvenantPage,
  lireAvenantPageActif,
  transitionAutoriseePage,
  type LigneAvenantPage,
} from "./depot";
import {
  GABARIT_NOTIFICATION_APPEL,
  VARIANTE_NOTIFICATION_APPEL,
  cleNotificationAppel,
  constaterNotificationAppel,
  etatNotificationAppel,
  type EtatNotificationAppel,
} from "./notification-appel";
import { identiteDeLaSociete, MESSAGE_FONCTION_ETEINTE } from "./proposition";
import { VERSION_AVENANT_PAGE } from "./texte";
import {
  VERSION_AVENANT_APPEL,
  remplirPropositionAppel,
  sha256TexteAppel,
  versionContratPourAvenantAppel,
} from "./texte-option-appel";

export type RetourAvenantAppel = { ok: true; message: string } | { ok: false; message: string };

/** Durée du préavis quand la Société met fin à l'option d'appel (article 15.4). */
export const PREAVIS_FIN_SOCIETE_JOURS = 30;

/** Longueur maximale du motif de fin. */
export const MOTIF_FIN_MAX = 500;

export const MESSAGES_AVENANT_APPEL = {
  eteint: MESSAGE_FONCTION_ETEINTE,
  inconnu: "Apporteur inconnu.",
  v1Propose:
    "Une proposition de l'avenant « Demandes reçues par votre page » est en attente pour cet apporteur. Retirez-la d'abord, puis proposez l'option d'appel.",
  v1Accepte:
    "Cet apporteur a accepté l'avenant « Demandes reçues par votre page ». Le passage à l'option d'appel se traite à la main : rien n'a été proposé.",
  dejaActif: "L'avenant d'appel est déjà proposé ou accepté pour cet apporteur.",
  dossierIncomplet: "Le texte de l'avenant n'a pas pu être rempli : dossier incomplet.",
  propose: "Avenant proposé : la personne le lit et l'accepte depuis son espace.",
  rienARetirer: "Aucune proposition en attente à retirer.",
  retire: "Proposition retirée : vous pouvez la refaire.",
  rienARenvoyer: "Aucune confirmation à renvoyer.",
  dejaNotifie: "La confirmation est déjà partie : rien à renvoyer.",
  enCours: "Une confirmation est déjà en cours d'envoi. Attendez quelques minutes.",
  renvoye: "Confirmation remise en file. L'avenant prendra effet à son envoi réussi.",
  renvoiEchoue: "La confirmation n'a pas pu être mise en file. Réessayez plus tard.",
  rienAFinir: "Aucun avenant d'appel accepté à finir.",
  motif: "Indiquez le motif de la fin (500 caractères au plus).",
  initiative: "Indiquez qui met fin à l'avenant : l'apporteur ou la Société.",
  fin: "Fin enregistrée.",
} as const;

/** Raison pour laquelle l'apporteur ne peut pas recevoir la proposition (phrase de la console), ou `null`. */
export type NonEligibilite =
  "contrat_non_signe" | "siren_absent" | "retire" | "resiliation" | "version";

export const LIBELLE_NON_ELIGIBLE: Readonly<Record<NonEligibilite, string>> = {
  contrat_non_signe: "Le contrat n'est pas signé des deux parties.",
  siren_absent: "Le SIREN de l'apporteur est absent.",
  retire: "L'apporteur est retiré du réseau.",
  resiliation: "Une résiliation du contrat est en cours.",
  version: "La version du contrat signé n'est pas 2.8, 2.9 ou 2.11.",
};

interface ApporteurLu {
  id: string;
  statut: string;
  siren: string | null;
  signatureApporteur: unknown;
  signeParSocieteAt: Date | null;
}

async function lireApporteur(apporteurId: string): Promise<ApporteurLu | null> {
  return prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      statut: true,
      siren: true,
      signatureApporteur: true,
      signeParSocieteAt: true,
    },
  });
}

/** Contrat signé, SIREN présent, non retiré, pas de résiliation en cours, version 2.8, 2.9 ou 2.11. */
export async function nonEligibiliteAvenantAppel(
  a: ApporteurLu,
  maintenant: Date = new Date(),
): Promise<NonEligibilite | null> {
  if (a.statut !== "signe" || !a.signeParSocieteAt) return "contrat_non_signe";
  if (!a.siren || !/^\d{9}$/.test(a.siren)) return "siren_absent";
  if ((await retraitDe(a.id)) !== null) return "retire";
  if ((await lireResiliationEnCours(a.id)) !== null) return "resiliation";
  const avenants = await lireAvenantEnregistre(a.id);
  if (!versionContratPourAvenantAppel(a.signatureApporteur, avenants, maintenant)) return "version";
  return null;
}

/** L'interrupteur, fermé sur toute erreur. */
export async function avenantAppelActif(): Promise<boolean> {
  try {
    return (await interrupteurEquipeActif(CLES_EQUIPE.avenantAppel)) === true;
  } catch {
    return false;
  }
}

export interface AvenantAppelConsoleVue {
  eligible: boolean;
  motifNonEligible: string | null;
  /** La ligne `option-appel-v1` la plus récente (tout statut), ou `null`. */
  ligne: LigneAvenantPage | null;
  /** État de la ligne `demandes-page-v1` active, s'il y en a une. */
  v1Active: "propose" | "accepte" | null;
  /** Ligne acceptée (en cours ou finie) : l'état de la notification. */
  notification: EtatNotificationAppel | null;
}

/** La vue de la fiche ; `null` si l'interrupteur est éteint (la fiche ne montre alors rien de neuf). */
export async function lireAvenantAppelConsole(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<AvenantAppelConsoleVue | null> {
  if (!(await avenantAppelActif())) return null;
  const a = await lireApporteur(apporteurId);
  if (!a) return null;
  const [raison, ligne, active] = await Promise.all([
    nonEligibiliteAvenantAppel(a, maintenant),
    lireAvenantPage(apporteurId, VERSION_AVENANT_APPEL),
    lireAvenantPageActif(apporteurId),
  ]);
  let notification: EtatNotificationAppel | null = null;
  if (ligne && ligne.accepteAt) {
    // Recopie la date d'envoi réussi dans la preuve, une seule fois (article 15.1).
    await constaterNotificationAppel(ligne.id).catch((e: unknown) =>
      signalerErreurReseau("avenant d'appel : constat de notification", e),
    );
    notification = await etatNotificationAppel(ligne.id, ligne.preuve);
  }
  const v1Active =
    active && active.version === VERSION_AVENANT_PAGE
      ? (active.statut as "propose" | "accepte")
      : null;
  return {
    eligible: raison === null,
    motifNonEligible: raison ? LIBELLE_NON_ELIGIBLE[raison] : null,
    ligne,
    v1Active,
    notification,
  };
}

function libelleStatut(valeur: string): string {
  return STATUTS_JURIDIQUES.find((s) => s.valeur === valeur)?.libelle ?? valeur;
}

const A_COMPLETER = "[à compléter]";

/** Crée la ligne `propose` de l'avenant d'appel. Aucun e-mail : la personne le lit dans son espace. */
export async function proposerAvenantAppel(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenantAppel> {
  if (!(await avenantAppelActif())) return { ok: false, message: MESSAGES_AVENANT_APPEL.eteint };
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: MESSAGES_AVENANT_APPEL.inconnu };
  const raison = await nonEligibiliteAvenantAppel(a, maintenant);
  if (raison) return { ok: false, message: LIBELLE_NON_ELIGIBLE[raison] };

  const active = await lireAvenantPageActif(apporteurId);
  if (active?.version === VERSION_AVENANT_PAGE) {
    return {
      ok: false,
      message:
        active.statut === "accepte"
          ? MESSAGES_AVENANT_APPEL.v1Accepte
          : MESSAGES_AVENANT_APPEL.v1Propose,
    };
  }
  if (active) return { ok: false, message: MESSAGES_AVENANT_APPEL.dejaActif };

  const dossier = await lireDossier(apporteurId);
  const avenants = await lireAvenantEnregistre(apporteurId);
  const version = versionContratPourAvenantAppel(a.signatureApporteur, avenants, maintenant);
  if (!dossier || !version || !a.signeParSocieteAt) {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.dossierIncomplet };
  }
  let texte: string;
  try {
    texte = remplirPropositionAppel(
      partiesDuDossier(dossier, {
        version,
        signeParSocieteAt: a.signeParSocieteAt,
        signature: a.signatureApporteur,
        avenants,
        maintenant,
      }),
    );
    if (texte.includes(A_COMPLETER)) throw new Error("dossier incomplet");
  } catch {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.dossierIncomplet };
  }
  try {
    await creerPropositionPage({
      apporteurId,
      texte,
      texteSha256: sha256TexteAppel(texte),
      proposeAt: maintenant,
      version: VERSION_AVENANT_APPEL,
    });
  } catch (err) {
    if (err instanceof AvenantPageErreur && err.code === "deja_actif") {
      return { ok: false, message: MESSAGES_AVENANT_APPEL.dejaActif };
    }
    throw err;
  }
  return { ok: true, message: MESSAGES_AVENANT_APPEL.propose };
}

/** SIREN en groupes de trois chiffres. */
function sirenLisible(siren: string): string {
  return siren.replace(/(\d{3})(?=\d)/g, "$1 ");
}

/** L'empreinte du contrat signé : celle jointe à l'avenant de contrat qui porte la version, sinon la signature. */
function empreinteDuContrat(
  version: string,
  signature: unknown,
  avenants: unknown,
  contratSigneSha256: string | null,
): string {
  const versionSignature =
    typeof signature === "object" && signature !== null && !Array.isArray(signature)
      ? versionNormalisee((signature as { version?: unknown }).version)
      : null;
  if (versionSignature !== version) {
    const liste = Array.isArray(avenants) ? avenants : [avenants];
    for (const x of [...liste].reverse()) {
      if (typeof x !== "object" || x === null) continue;
      const o = x as { versionCible?: unknown; texteContratSha256?: unknown };
      if (o.versionCible === version && typeof o.texteContratSha256 === "string") {
        return o.texteContratSha256;
      }
    }
  }
  // Un dossier sans empreinte archivée garde une mention explicite plutôt qu'un champ vide.
  return contratSigneSha256 ?? "empreinte non disponible";
}

function partiesDuDossier(
  dossier: NonNullable<Awaited<ReturnType<typeof lireDossier>>>,
  c: {
    version: string;
    signeParSocieteAt: Date;
    signature: unknown;
    avenants: unknown;
    maintenant: Date;
  },
): Parameters<typeof remplirPropositionAppel>[0] {
  const { version, signeParSocieteAt, avenants, maintenant } = c;
  const v = valeursDuContrat(dossier, maintenant);
  const societe = dossier.statutJuridique ? estSociete(dossier.statutJuridique) : false;
  const lieu = v.siret
    ? `établissement SIRET ${v.siret}, situé ${v.siege}`
    : `dont le siège est ${v.siege}`;
  return {
    societeIdentite: identiteDeLaSociete(),
    apporteurPartie: societe ? (v.denomination ?? A_COMPLETER) : v.identite,
    apporteurStatut: libelleStatut(v.statutJuridique),
    apporteurSiren: sirenLisible(v.siren),
    apporteurEtablissement: lieu,
    apporteurRepresentant: societe
      ? `, représentée par ${v.identite}`
      : ", agissant en son nom propre",
    versionSignee: version,
    dateContresignature: dateFrancaise(signeParSocieteAt),
    contratSigneSha256: empreinteDuContrat(
      version,
      c.signature,
      avenants,
      dossier.contratSigneSha256,
    ),
  };
}

/** Retire une proposition encore en attente (`propose` → `retire`). */
export async function retirerPropositionAvenantAppel(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenantAppel> {
  if (!(await avenantAppelActif())) return { ok: false, message: MESSAGES_AVENANT_APPEL.eteint };
  const ligne = await lireAvenantPage(apporteurId, VERSION_AVENANT_APPEL);
  if (!ligne || ligne.statut !== "propose") {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.rienARetirer };
  }
  try {
    await changerStatutPage(ligne.id, "propose", "retire", {
      maintenant,
      version: VERSION_AVENANT_APPEL,
    });
  } catch (err) {
    if (err instanceof AvenantPageErreur) {
      return { ok: false, message: MESSAGES_AVENANT_APPEL.rienARetirer };
    }
    throw err;
  }
  return { ok: true, message: MESSAGES_AVENANT_APPEL.retire };
}

/**
 * Met en file la notification (article 15.1) d'une ligne ACCEPTÉE : gabarit existant
 * `apporteur-avenant-enregistre`, variante option d'appel, copie du texte accepté dans la charge.
 * Clé d'envoi propre à la ligne et à la tentative. Ne lève jamais : rend le résultat de la mise en file.
 */
export async function notifierAcceptationAppel(
  ligneId: string,
  tentative: string,
): Promise<"envoye" | "en-validation" | "echec"> {
  try {
    const l = await prisma.teamPageAvenant.findUnique({
      where: { id: ligneId },
      select: { apporteurId: true, version: true, statut: true, preuve: true },
    });
    const preuve = l?.preuve as { texteRempli?: unknown } | null | undefined;
    if (
      !l ||
      l.version !== VERSION_AVENANT_APPEL ||
      l.statut !== "accepte" ||
      typeof preuve?.texteRempli !== "string"
    ) {
      return "echec";
    }
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: l.apporteurId },
      select: { prenom: true, email: true },
    });
    const destinataire = a ? (decryptPii(a.email) ?? "") : "";
    if (!a || !destinataire) return "echec";
    const r = await envoyer({
      gabarit: GABARIT_NOTIFICATION_APPEL,
      destinataire,
      entityType: "ApporteurReseau",
      entityId: l.apporteurId,
      jobId: cleNotificationAppel(ligneId, tentative),
      payload: {
        prenom: decryptPii(a.prenom) ?? "",
        avenant: VARIANTE_NOTIFICATION_APPEL,
        texteAvenant: preuve.texteRempli,
      },
    });
    return r === "envoye" || r === "en-validation" ? r : "echec";
  } catch (e) {
    signalerErreurReseau("avenant d'appel : notification", e);
    return "echec";
  }
}

/** « Renvoyer la confirmation » : seulement si aucun envoi n'a réussi et qu'aucun n'est en cours. */
export async function renvoyerConfirmationAvenantAppel(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenantAppel> {
  if (!(await avenantAppelActif())) return { ok: false, message: MESSAGES_AVENANT_APPEL.eteint };
  const ligne = await lireAvenantPage(apporteurId, VERSION_AVENANT_APPEL);
  if (!ligne || ligne.statut !== "accepte") {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.rienARenvoyer };
  }
  if (await constaterNotificationAppel(ligne.id)) {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.dejaNotifie };
  }
  const etat = await etatNotificationAppel(ligne.id, ligne.preuve);
  if (etat.etat === "notifiee") return { ok: false, message: MESSAGES_AVENANT_APPEL.dejaNotifie };
  if (etat.etat === "en_cours") return { ok: false, message: MESSAGES_AVENANT_APPEL.enCours };
  const r = await notifierAcceptationAppel(ligne.id, String(maintenant.getTime()));
  return r === "echec"
    ? { ok: false, message: MESSAGES_AVENANT_APPEL.renvoiEchoue }
    : { ok: true, message: MESSAGES_AVENANT_APPEL.renvoye };
}

export type InitiativeFin = "apporteur" | "societe";

/**
 * « Enregistrer la fin demandée » (article 15.4) : `accepte` → `retire`, pour cette seule version.
 * L'apporteur met fin : effet immédiat. La Société met fin : effet trente jours plus tard (préavis écrit).
 * Le passé ne bouge pas : `retire_at` borne seulement les demandes reçues APRÈS (`avenantAppelEnVigueur`).
 * Le motif est gardé dans la preuve, jamais dans un journal.
 */
export async function enregistrerFinAvenantAppel(
  apporteurId: string,
  e: { initiative: unknown; motif: unknown },
  maintenant: Date = new Date(),
): Promise<RetourAvenantAppel & { initiative?: InitiativeFin }> {
  if (!(await avenantAppelActif())) return { ok: false, message: MESSAGES_AVENANT_APPEL.eteint };
  if (e.initiative !== "apporteur" && e.initiative !== "societe") {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.initiative };
  }
  const motif = typeof e.motif === "string" ? e.motif.replace(/\r\n?/g, "\n").trim() : "";
  if (!motif || motif.length > MOTIF_FIN_MAX) {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.motif };
  }
  const ligne = await lireAvenantPage(apporteurId, VERSION_AVENANT_APPEL);
  if (
    !ligne ||
    ligne.statut !== "accepte" ||
    !transitionAutoriseePage("accepte", "retire", VERSION_AVENANT_APPEL)
  ) {
    return { ok: false, message: MESSAGES_AVENANT_APPEL.rienAFinir };
  }
  const finAt =
    e.initiative === "societe"
      ? new Date(maintenant.getTime() + PREAVIS_FIN_SOCIETE_JOURS * 86_400_000)
      : maintenant;
  const fin = {
    initiative: e.initiative,
    motif,
    demandeeAt: maintenant.toISOString(),
    effetAt: finAt.toISOString(),
  };
  // Une seule requête, conditionnée par le statut et la version : la preuve d'acceptation est COMPLÉTÉE
  // (jamais remplacée), la date de notification déjà posée reste.
  const n = await prisma.$executeRaw`
    UPDATE "team_page_avenants"
       SET "statut" = 'retire',
           "retire_at" = ${finAt},
           "preuve" = COALESCE("preuve"::jsonb, '{}'::jsonb) || jsonb_build_object('fin', ${JSON.stringify(fin)}::jsonb),
           "maj_at" = now()
     WHERE "id" = ${ligne.id}::uuid
       AND "statut" = 'accepte'
       AND "version" = ${VERSION_AVENANT_APPEL}`;
  if (n !== 1) return { ok: false, message: MESSAGES_AVENANT_APPEL.rienAFinir };
  return {
    ok: true,
    message:
      e.initiative === "societe"
        ? `${MESSAGES_AVENANT_APPEL.fin} Effet le ${dateFrancaise(finAt)} (préavis de trente jours).`
        : `${MESSAGES_AVENANT_APPEL.fin} Effet immédiat.`,
    initiative: e.initiative,
  };
}
