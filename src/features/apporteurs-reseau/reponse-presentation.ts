/**
 * Réseau d'apporteurs — la RÉPONSE à une entreprise présentée : contrôles de « Bien reçu »
 * (`refusBienRecu`), construction des e-mails (`construireEnvoisReponse`) et application
 * (`appliquerReponse`).
 *
 * ⚠️ Atteint par le WORKER (envoi automatique « m'a parlé de vous », lot 4) : AUCUN `server-only`
 * ici, ni dans aucun module qu'il importe. Verrouillé par `le-worker-n-importe-pas-server-only.spec.ts`.
 * `presentations.ts` (console, espace) ré-exporte ces noms : ses appelants ne changent pas.
 */

import { departDepuisDossier, type DepartSixMois } from "./depart-six-mois";
import { lireAvenantEnregistre } from "./avenant/depot";
import { MESSAGE_VAUT_ECHANGE, presentationNeeDUneAcceptation } from "./offre-acceptee";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import type { StatutPresentation } from "../../../prisma/generated/client";

import {
  avecTexteLibre,
  envoyer,
  type EnvoiApporteur,
  type GabaritApporteur,
  type ResultatEnvoi,
} from "./envois";
import { adresseEnOpposition } from "./opposition-adresse";
import { lireEtablissements, type Etablissement } from "./etablissement-presentation";
import { fenetreOuverteParUnAutre, mettreEnAttente } from "./file-attente";
import { avoirEuUneFinDOccupationDepuisLEcartement } from "./file-attente-rang-suivant";
import { ordreDeFile } from "./file-attente-regles";
import { lireFenetrePage, type DbFenetre } from "./fenetre-page";
import {
  clientEtablissements,
  lireAutresOccupants,
  priseEnChargeSocieteOccupe,
  type DbSociete,
} from "./occupation";
import { optionAppelOccupe, type DbOptionAppel } from "./option-appel";
import {
  finReservation,
  optionsFenetre,
  presentationOccupe,
  regleDe,
  avenantEnVigueur,
  versionAuMoins,
  versReservationProvisoire,
  type RegleAttribution,
} from "./regle-attribution";
import { lireReservations, suitLaRegleRendezVous, tableAbsente } from "./reservation-presentation";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { MESSAGE_SOCIETE_PREMIERE } from "./validation-rendez-vous";

export const MESSAGE_OPPOSITION =
  "Cette personne s'est opposée à recevoir nos messages : aucun e-mail ne part vers l'entreprise.";

export type ReponsePresentation =
  | "bien_recu"
  | "deja_connue"
  | "pas_disponible"
  | "hors_champ"
  /** Personne opposée : l'apporteur est prévenu avec la catégorie du refus (art. 3.3 bis). */
  | "sans_suite";

/** « 24 janvier 2027 », heure de Paris (fin de réservation de l'accusé « rendez-vous »). */
export function dateLongue(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

/** « lundi 5 octobre », en heure de Paris (format attendu par les gabarits). */
export function dateGabarit(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });
}

export const MESSAGE_DEJA_ATTRIBUEE =
  "Cette entreprise est déjà attribuée à un autre apporteur : aucune seconde prise de contact ne part. Répondez « Pas disponible » à cet apporteur.";

/**
 * Cette entreprise est-elle déjà attribuée à UN AUTRE apporteur ? Oui si, pour le même SIREN,
 * une autre présentation a déjà reçu « Bien reçu » (prise de contact partie) et court encore
 * (réservée ou confirmée). Une seconde prise de contact nommerait un autre apporteur.
 */
export function dejaAttribueeAUnAutre(
  autres: ReadonlyArray<{
    apporteurId: string;
    statut: StatutPresentation;
    contactEnvoyeAt: Date | null;
  }>,
  apporteurId: string,
): boolean {
  return autres.some(
    (a) =>
      a.apporteurId !== apporteurId &&
      a.contactEnvoyeAt !== null &&
      (a.statut === "reservee" || a.statut === "confirmee"),
  );
}

export const MESSAGE_EN_REPOS =
  "Cette entreprise est encore dans ses 30 jours de repos après la réservation d'un autre apporteur : elle n'est pas disponible. Répondez « Pas disponible » à cet apporteur.";

/** Console seulement : la Société occupe l'entreprise, jamais montré à l'apporteur. */
export const MESSAGE_PRISE_EN_CHARGE_SOCIETE =
  "Cette entreprise est prise en charge par la Société : elle n'est pas disponible. Répondez « Pas disponible » à cet apporteur.";

/** Console seulement : ce message n'est jamais montré à l'apporteur. */
export const MESSAGE_FENETRE_PREMIER_RANG =
  "Un apporteur en attente au premier rang dispose encore de son délai de quinze jours (art. 3.5) : répondez « Pas disponible ».";

export const MESSAGE_DECLARATION_PLUS_ANCIENNE =
  "Une déclaration plus ancienne existe encore pour ce SIREN, déposée par un autre apporteur : elle passe en premier (contrat art. 3.5). Traitez d'abord la plus ancienne ; cette entreprise ne peut pas être contactée sur celle-ci tant que l'autre court.";

/**
 * Une déclaration PLUS ANCIENNE (`recueAt`) du même SIREN, d'un autre apporteur, occupe-t-elle
 * encore le SIREN ? Si oui, « Bien reçu » sur la plus récente est refusé (art. 3.5 : la
 * déclaration la plus ancienne est prioritaire). Pur.
 */
export function existeDeclarationPlusAncienne(
  autres: ReadonlyArray<{
    apporteurId: string;
    statut: StatutPresentation;
    protegeeJusquAt?: Date | null;
    recueAt?: Date | null;
    /** Règle par rendez-vous : la réservation de la déclaration, si elle en a une. */
    reservation?: { reserveeJusquAt: Date; rendezVousPrisAt?: Date | null } | null;
  }>,
  moi: { apporteurId: string; recueAt: Date },
  maintenant: Date,
): boolean {
  return autres.some(
    (a) =>
      a.apporteurId !== moi.apporteurId &&
      !!a.recueAt &&
      a.recueAt.getTime() < moi.recueAt.getTime() &&
      presentationOccupe(
        { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt ?? null },
        maintenant,
        a.reservation && a.recueAt ? versReservationProvisoire(a.recueAt, a.reservation) : null,
      ),
  );
}

interface LigneFileAttente {
  id: string;
  siren: string;
  siret: string | null;
  cleFile: string;
  recueAt: Date;
  statut: string;
  clotureeAt?: Date | null;
}

/** La ligne de file vise-t-elle le périmètre de la déclaration répondue ? */
function ligneRecoupePerimetre(l: LigneFileAttente, p: Etablissement): boolean {
  if (p.siret === null || p.entreprise) return true;
  return l.siret === null || l.siret === p.siret;
}

/**
 * Un AUTRE apporteur a-t-il, sur ce périmètre, une déclaration en attente qui serait informée
 * MAINTENANT ? Entre la libération et le passage quotidien (jusqu'à vingt-quatre heures), cette
 * ligne n'est pas encore `informee` : sans ce contrôle, un « Bien reçu » d'un tiers passerait
 * devant le premier rang, qui ne serait jamais prévenu.
 */
export async function premierRangEnAttenteQuiSeraitInforme(
  db: Pick<typeof prisma, "presentationEntreprise" | "declarationEnAttente">,
  p: { siren: string; apporteurId: string },
  perimetre: Etablissement,
): Promise<boolean> {
  const file = db.declarationEnAttente as typeof db.declarationEnAttente | undefined;
  // Table absente (fenêtre app/worker) : aucune file, aucun blocage.
  if (!file) return false;
  let lignes: LigneFileAttente[];
  try {
    lignes = (await file.findMany({
      where: {
        siren: p.siren,
        statut: "en_attente",
        apporteurId: { not: p.apporteurId },
      },
      orderBy: [{ recueAt: "asc" }, { id: "asc" }],
      take: 50,
    })) as LigneFileAttente[];
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
  const premier = ordreDeFile(lignes.filter((l) => ligneRecoupePerimetre(l, perimetre)))[0];
  if (!premier) return false;
  try {
    return await avoirEuUneFinDOccupationDepuisLEcartement(db, premier);
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

/**
 * Le refus éventuel de « Bien reçu » (message), ou `null`. Lu dans `db` : appelé DANS la
 * transaction qui prend la ligne, pour que deux clics simultanés (sur deux apporteurs du même
 * SIREN) ne passent pas tous les deux.
 */
export async function refusBienRecu(
  db: Pick<typeof prisma, "presentationEntreprise" | "declarationEnAttente" | "teamMemberDemande">,
  presentationId: string,
  maintenant: Date,
): Promise<string | null> {
  const p = await db.presentationEntreprise.findUnique({
    where: { id: presentationId },
    select: { siren: true, apporteurId: true, recueAt: true },
  });
  if (!p) return null;
  const { autres, reservations } = await lireAutresOccupants(db, {
    siren: p.siren,
    presentationId,
    saufApporteurId: p.apporteurId,
  });
  if (dejaAttribueeAUnAutre(autres, p.apporteurId)) return MESSAGE_DEJA_ATTRIBUEE;
  // G (art. 3.5) : une prise en charge VIVANTE de la Société occupe le périmètre ; « Bien reçu »
  // laisserait l'apporteur et la Société sur la même entreprise.
  const perimetre = (await lireEtablissements([presentationId], clientEtablissements(db))).get(
    presentationId,
  )!;
  // E9b : ce que la Société a enregistré après la transmission de la demande n'est pas opposable.
  const fenetre = await lireFenetrePage(presentationId, db as unknown as DbFenetre);
  const optionsPage = optionsFenetre(fenetre, p.recueAt);
  // Le verrou advisory par SIREN est pris par l'appelant, en toute première requête de la
  // transaction (`appliquerReponse`) : pris ici, après une lecture, il serait posé sur un snapshot figé.
  if (
    await priseEnChargeSocieteOccupe(
      { siren: p.siren, siret: perimetre.siret, entreprise: perimetre.entreprise },
      maintenant,
      db as unknown as DbSociete,
      optionsPage,
    )
  )
    return MESSAGE_PRISE_EN_CHARGE_SOCIETE;
  // Défense en profondeur : la Société tenait-elle l'entreprise À LA RÉCEPTION de la déclaration ?
  // (créée avant ce correctif, ou par un chemin qui ne passe pas par `creerPresentation`).
  if (
    await priseEnChargeSocieteOccupe(
      { siren: p.siren, siret: perimetre.siret, entreprise: perimetre.entreprise },
      p.recueAt,
      db as unknown as DbSociete,
      optionsPage,
    )
  )
    return MESSAGE_SOCIETE_PREMIERE;
  // Une option d'appel d'un autre apporteur (même échue, tant qu'elle n'est pas reprise) occupe aussi le périmètre :
  // refus neutre, le texte existant, jamais l'autre apporteur nommé.
  if (
    await optionAppelOccupe(db as unknown as DbOptionAppel, {
      siren: p.siren,
      siret: perimetre.entreprise ? null : perimetre.siret,
      saufApporteurId: p.apporteurId,
      maintenant,
    })
  )
    return MESSAGE_DEJA_ATTRIBUEE;
  // Contrat 2.8 (art. 3.2 / 3.5) : une présentation `terminee` encore dans ses 30 jours de repos
  // occupe toujours l'entreprise (même garde que la saisie : `presentationOccupe`).
  const terminees = autres.filter((a) => a.statut === "terminee");
  if (
    terminees.some((a) =>
      presentationOccupe(
        { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt ?? null },
        maintenant,
        versReservationProvisoire(a.recueAt ?? p.recueAt, reservations.get(a.id)),
      ),
    )
  )
    return MESSAGE_EN_REPOS;
  if (
    existeDeclarationPlusAncienne(
      autres,
      { apporteurId: p.apporteurId, recueAt: p.recueAt },
      maintenant,
    )
  )
    return MESSAGE_DECLARATION_PLUS_ANCIENNE;
  // Art. 3.5 : le premier rang de la file d'attente d'une AUTRE déclaration dispose encore de ses 15 jours.
  if (
    await fenetreOuverteParUnAutre(
      { siren: p.siren, apporteurId: p.apporteurId },
      perimetre,
      maintenant,
    )
  )
    return MESSAGE_FENETRE_PREMIER_RANG;
  // Art. 3.5 : le premier rang est prévenu dès la libération ; entre cette libération et le
  // passage quotidien, sa ligne est encore `en_attente` mais lui revient de droit.
  if (
    await premierRangEnAttenteQuiSeraitInforme(
      db,
      { siren: p.siren, apporteurId: p.apporteurId },
      perimetre,
    )
  )
    return MESSAGE_FENETRE_PREMIER_RANG;
  return null;
}

export type Civilite = "" | "Monsieur" | "Madame";

export interface OptionsReponse {
  /** Prise de contact de l'entreprise : « Bonjour Madame Durand » (vide → prénom). */
  civilite: Civilite;
  nomFamille: string;
  /** Textes réécrits par Will, par gabarit (déjà validés). Absent = texte par défaut. */
  textes?: Partial<Record<GabaritApporteur, string>>;
}

interface DonneesEnvoi {
  presentation: {
    id: string;
    denomination: string;
    recueAt: Date;
    personneNom: string;
    personneEmail: string;
  };
  apporteur: { id: string; prenom: string; nom: string; email: string };
  /**
   * La règle de l'apporteur (`regleDe`, calculée au chargement). Absent ou `null` : la règle en
   * vigueur (contrat 2.6, « 30 jours »), textes INCHANGÉS.
   */
  regle?: RegleAttribution;
  /** Point de départ des 6 mois selon le contrat (`depart-six-mois`). Absent : « selon votre contrat ». */
  departSixMois?: DepartSixMois;
}

/**
 * Le texte de « Sans suite » : il dit la catégorie du refus (art. 3.3 bis). Il remplace le corps du
 * gabarit de refus (`texteLibre`), qu'un worker déjà en ligne sait rendre.
 */
export function texteSansSuite(entreprise: string, datePresentation: string): string {
  return [
    `Merci pour votre présentation de ${entreprise} du ${datePresentation}.`,
    "Nous ne pouvons pas y donner suite : la personne présentée est inscrite à notre registre d'opposition au démarchage.",
    "Si vous pensez qu'il y a une erreur, répondez à cet e-mail : nous vous répondrons dans les 30 jours.",
    "Cela ne change rien à vos autres présentations.",
  ].join("\n\n");
}

const MOTIF_PAR_REPONSE = {
  sans_suite: "deja-connue",
  deja_connue: "deja-connue",
  pas_disponible: "pas-disponible",
  hors_champ: "hors-champ",
} as const;

/** Les e-mails d'une réponse, dans l'ordre d'envoi. Pur. */
export function construireEnvoisReponse(
  d: DonneesEnvoi,
  reponse: ReponsePresentation,
  o: OptionsReponse,
): EnvoiApporteur[] {
  const nomApporteur = `${d.apporteur.prenom} ${d.apporteur.nom}`.trim();
  const commun = {
    entityType: "PresentationEntreprise" as const,
    entityId: d.presentation.id,
  };
  const versApporteur = {
    destinataire: d.apporteur.email,
    ...commun,
  };
  const datePresentation = dateGabarit(d.presentation.recueAt);
  if (reponse === "bien_recu") {
    return [
      {
        gabarit: "entreprise-prise-de-contact-apporteur",
        destinataire: d.presentation.personneEmail,
        payload: avecTexteLibre(
          {
            ...(o.civilite && o.nomFamille.trim()
              ? { civilite: o.civilite, nomFamille: o.nomFamille.trim() }
              : {}),
            contactName: d.presentation.personneNom,
            nomApporteur,
            entreprise: d.presentation.denomination,
          },
          o.textes?.["entreprise-prise-de-contact-apporteur"],
        ),
        ...commun,
        jobId: `entreprise-contact-apporteur-${d.presentation.id}`,
      },
      // `d.regle` : « reservation » (2.11) y est déjà ramenée à « rendez_vous » (`chargerDonneesEnvoi`).
      d.regle === "rendez_vous"
        ? {
            // Validation par rendez-vous (contrat ≥ 2.8, interrupteur allumé) : l'accusé « 60 jours ».
            // Pas de texte réécrit : le gabarit n'en porte pas (lot 7a, relu par le dirigeant).
            gabarit: "apporteur-presentation-recue-rendez-vous",
            payload: {
              contactName: nomApporteur,
              entreprise: d.presentation.denomination,
              // `finReservation` est déjà la fin du 60e jour (jour 1 = la saisie, minuit Paris, N1).
              dateFinReservation: dateLongue(finReservation(d.presentation.recueAt)),
              departSixMois: d.departSixMois ?? "contrat",
            },
            ...versApporteur,
            jobId: `apporteur-presentation-recue-${d.presentation.id}`,
          }
        : {
            gabarit: "apporteur-presentation-recue",
            payload: avecTexteLibre(
              {
                contactName: nomApporteur,
                entreprise: d.presentation.denomination,
                datePresentation,
                personnePresentee: d.presentation.personneNom,
              },
              o.textes?.["apporteur-presentation-recue"],
            ),
            ...versApporteur,
            jobId: `apporteur-presentation-recue-${d.presentation.id}`,
          },
    ];
  }
  return [
    {
      gabarit: "apporteur-presentation-refusee",
      payload: avecTexteLibre(
        {
          contactName: nomApporteur,
          entreprise: d.presentation.denomination,
          datePresentation,
          motif: MOTIF_PAR_REPONSE[reponse],
          // Champ FACULTATIF (titre et aperçu de l'e-mail) : un worker plus ancien l'ignore.
          ...(reponse === "sans_suite" ? { opposition: true } : {}),
        },
        o.textes?.["apporteur-presentation-refusee"] ??
          (reponse === "sans_suite"
            ? texteSansSuite(d.presentation.denomination, datePresentation)
            : undefined),
      ),
      ...versApporteur,
      jobId: `apporteur-presentation-refusee-${d.presentation.id}`,
    },
  ];
}

/** Le point de départ des 6 mois selon le contrat en vigueur à la date de la déclaration (texte seul). */
async function departALaDate(
  apporteurId: string,
  signature: unknown,
  date: Date,
): Promise<DepartSixMois> {
  try {
    const avenant = avenantEnVigueur(await lireAvenantEnregistre(apporteurId), date);
    return departDepuisDossier({
      contratSigne2_11: versionAuMoins(signature, "2.11", avenant),
      contratDepuis2_8: versionAuMoins(signature, "2.8", avenant),
    });
  } catch {
    // Avenant illisible : la phrase qui ne se trompe pour personne, l'envoi n'est pas bloqué.
    return "contrat";
  }
}

export async function chargerDonneesEnvoi(id: string): Promise<
  | (DonneesEnvoi & {
      statut: StatutPresentation;
      contactEnvoyeAt: Date | null;
      siren: string;
      /** SIREN de l'apporteur (null si non renseigné) : sert à écarter les dossiers d'essai. */
      apporteurSiren: string | null;
    })
  | null
> {
  const p = await prisma.presentationEntreprise.findUnique({
    where: { id },
    include: {
      apporteur: {
        select: {
          id: true,
          prenom: true,
          nom: true,
          email: true,
          siren: true,
          signatureApporteur: true,
        },
      },
    },
  });
  if (!p) return null;
  // L'accusé suit la règle de CETTE présentation : une ligne de réservation « rendez_vous »
  // (déclaration après l'effet de l'avenant, ou présentation basculée) vaut pour un apporteur
  // dont la signature seule est 2.6. Sans ligne : la règle de l'apporteur, inchangée.
  const reservations = await lireReservations([p.id]);
  // Voulu : « reservation » (2.11) est ramenée à « rendez_vous » ici ; l'accusé des 60 jours est le même.
  const regle: RegleAttribution = suitLaRegleRendezVous(reservations.get(p.id))
    ? "rendez_vous"
    : regleDe(p.apporteur.signatureApporteur, validationParRendezVousActive());
  return {
    departSixMois: await departALaDate(p.apporteur.id, p.apporteur.signatureApporteur, p.recueAt),
    statut: p.statut,
    contactEnvoyeAt: p.contactEnvoyeAt,
    siren: p.siren,
    apporteurSiren: p.apporteur.siren ?? null,
    presentation: {
      id: p.id,
      denomination: p.denomination,
      recueAt: p.recueAt,
      personneNom: decryptPii(p.personneNom) ?? "",
      personneEmail: decryptPii(p.personneEmail) ?? "",
    },
    apporteur: {
      id: p.apporteur.id,
      prenom: decryptPii(p.apporteur.prenom) ?? "",
      nom: decryptPii(p.apporteur.nom) ?? "",
      email: decryptPii(p.apporteur.email) ?? "",
    },
    regle,
  };
}

export const ATTENTE_PAYLOAD = { en_attente: "conservee", file_complete: "file_complete" } as const;

const PARTI: ReadonlySet<ResultatEnvoi> = new Set(["envoye", "en-validation"]);

/** Un e-mail qui ne partira jamais : dit en clair, et « Renvoyer » n'est pas proposé. */
const JAMAIS: Partial<Record<ResultatEnvoi, string>> = {
  "fiche-retiree": "l'apporteur est retiré du réseau",
  retenu: "son adresse est bloquée (opposition ou rejet)",
};

export async function appliquerReponse(
  id: string,
  reponse: ReponsePresentation,
  o: OptionsReponse,
  maintenant: Date = new Date(),
): Promise<{ ok: true; message: string; aRenvoyer?: true } | { ok: false; message: string }> {
  const d = await chargerDonneesEnvoi(id);
  if (!d) return { ok: false, message: "Présentation introuvable." };
  // Verdict n° 2 : « Bien reçu » envoie l'e-mail 7.2 à l'entreprise. Une présentation née de l'acceptation d'une offre de
  // priorité (avenant [X].3 et [X].7) n'en reçoit aucun : même fermeture que le démenti.
  if (reponse === "bien_recu" && (await presentationNeeDUneAcceptation(id))) {
    return { ok: false, message: MESSAGE_VAUT_ECHANGE };
  }
  if (!d.presentation.personneEmail && reponse === "bien_recu") {
    return { ok: false, message: "La personne présentée n'a pas d'adresse e-mail lisible." };
  }
  // Registre d'opposition (art. 3.3 bis d) : contrôlé AVANT tout e-mail à l'entreprise, y compris
  // au clic « Bien reçu ». La ligne reste « à traiter » : rien n'est pris, rien ne part.
  if (reponse === "bien_recu" && (await adresseEnOpposition(d.presentation.personneEmail))) {
    return { ok: false, message: MESSAGE_OPPOSITION };
  }
  if (reponse === "sans_suite" && !(await adresseEnOpposition(d.presentation.personneEmail))) {
    return { ok: false, message: "Cette réponse ne sert que pour une personne opposée." };
  }
  const envois = construireEnvoisReponse(d, reponse, o);
  // 🔑 La ligne est « prise » AVANT tout envoi, par une écriture conditionnelle :
  // deux clics (ou deux onglets) ne répondent jamais deux fois.
  const prendre = (db: Pick<typeof prisma, "presentationEntreprise">) =>
    db.presentationEntreprise.updateMany({
      where: { id, statut: "reservee", contactEnvoyeAt: null },
      data:
        reponse === "bien_recu"
          ? { contactEnvoyeAt: maintenant }
          : {
              // « Pas disponible » : la présentation est refusée (déjà attribuée ou connue).
              statut: reponse === "hors_champ" ? "hors_champ" : "deja_connue",
            },
    });
  let prise: { count: number };
  // Art. 3.5 : « Pas disponible » conserve la déclaration en attente (2 au plus par entreprise).
  let attente: "en_attente" | "file_complete" | null = null;
  if (reponse === "bien_recu" || reponse === "pas_disponible") {
    // « Bien reçu » : vérification (déjà attribuée / déclaration plus ancienne) ET prise de la ligne dans une
    // même transaction sérialisable : deux « Bien reçu » simultanés sur un même SIREN ne passent
    // pas tous les deux (l'un échoue et rend la main).
    // « Pas disponible » : la prise de la ligne ET la mise en attente, dans la même transaction : deux
    // réponses simultanées sur une même entreprise n'excèdent jamais deux déclarations en attente.
    try {
      const r = await prisma.$transaction(
        async (tx) => {
          if (reponse === "pas_disponible") {
            const p = await prendre(tx);
            if (p.count === 1) attente = await mettreEnAttente(tx, id, maintenant);
            return { prise: p } as const;
          }
          // Même verrou advisory par SIREN que `prendreEnCharge` et la saisie : il SÉRIALISE les
          // écrivains, rien de plus. En Serializable l'instantané est pris à la première requête,
          // avant l'attente du verrou : la détection du conflit lecture/écriture avec une prise en
          // charge créée pendant l'attente vient de Serializable des DEUX côtés (`prendreEnCharge`
          // et la saisie le sont aussi) ; le perdant reçoit P2034 (message de réessai ci-dessous).
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${d.siren}`}))`;
          const refus = await refusBienRecu(tx, id, maintenant);
          if (refus) return { refus } as const;
          return { prise: await prendre(tx) } as const;
        },
        { isolationLevel: "Serializable", timeout: 15_000 },
      );
      if ("refus" in r) return { ok: false, message: r.refus };
      prise = r.prise;
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code === "P2034")
        return {
          ok: false,
          message: "Une autre réponse est en cours sur ce SIREN : réessayez dans un instant.",
        };
      throw err;
    }
  } else {
    prise = await prendre(prisma);
  }
  if (prise.count !== 1)
    return { ok: false, message: "Cette présentation a déjà reçu une réponse." };

  if (reponse === "bien_recu") {
    const [versEntreprise, versApporteur] = envois as [EnvoiApporteur, EnvoiApporteur];
    const r1 = await envoyer(versEntreprise);
    if (!PARTI.has(r1)) {
      // Sans prise de contact, le délai de 30 jours ne court pas : on rend la main.
      await prisma.presentationEntreprise.update({
        where: { id },
        data: { contactEnvoyeAt: null },
      });
      return {
        ok: false,
        message: `Le message à l'entreprise n'est pas parti (${r1}). Réessayez plus tard.`,
      };
    }
    const r2 = await envoyer(versApporteur);
    if (PARTI.has(r2)) return { ok: true, message: "Entreprise contactée, apporteur prévenu." };
    return JAMAIS[r2]
      ? {
          ok: true,
          message: `Entreprise contactée. Aucun accusé à l'apporteur : ${JAMAIS[r2]}.`,
        }
      : {
          ok: true,
          message: `Entreprise contactée, mais l'accusé à l'apporteur n'est pas parti (${r2}).`,
          aRenvoyer: true,
        };
  }
  // Champ FACULTATIF de la charge : un worker plus ancien l'ignore.
  const premier = envois[0]!;
  const r = await envoyer(
    attente
      ? { ...premier, payload: { ...premier.payload, attente: ATTENTE_PAYLOAD[attente] } }
      : premier,
  );
  if (JAMAIS[r])
    return {
      ok: true,
      message: `Statut enregistré. Aucun e-mail à l'apporteur : ${JAMAIS[r]}.`,
    };
  return PARTI.has(r)
    ? { ok: true, message: "Réponse envoyée à l'apporteur." }
    : {
        ok: true,
        message: `Statut enregistré, mais l'e-mail n'est pas parti (${r}).`,
        aRenvoyer: true,
      };
}

/**
 * Renvoie l'e-mail d'une réponse DÉJÀ enregistrée et non partie : même gabarit, même clé d'envoi
 * (un e-mail parti entre-temps n'est pas doublé). Aucune écriture de statut.
 */
export async function renvoyerReponse(
  id: string,
  reponse: ReponsePresentation,
  o: OptionsReponse,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const d = await chargerDonneesEnvoi(id);
  if (!d) return { ok: false, message: "Présentation introuvable." };
  const attendus: Record<string, ReadonlyArray<string>> = {
    deja_connue: ["deja_connue"],
    pas_disponible: ["deja_connue"],
    hors_champ: ["hors_champ"],
    sans_suite: ["deja_connue"],
  };
  // « Bien reçu » : seul l'accusé à l'apporteur se renvoie (l'entreprise est déjà contactée).
  const accuse = reponse === "bien_recu";
  const aRenvoyer = accuse
    ? !!d.contactEnvoyeAt && d.statut === "reservee"
    : !d.contactEnvoyeAt && !!attendus[reponse]?.includes(d.statut);
  if (!aRenvoyer) return { ok: false, message: "Cette réponse n'est plus à renvoyer." };
  if (reponse === "sans_suite" && !(await adresseEnOpposition(d.presentation.personneEmail))) {
    return { ok: false, message: "Cette réponse ne sert que pour une personne opposée." };
  }
  const premier = construireEnvoisReponse(d, reponse, o)[accuse ? 1 : 0]!;
  // « Pas disponible » : la mise en attente faite à la réponse se relit (une ligne par présentation).
  const attente =
    reponse === "pas_disponible"
      ? (await prisma.declarationEnAttente.findUnique({
          where: { presentationId: id },
          select: { id: true },
        }))
        ? ("en_attente" as const)
        : ("file_complete" as const)
      : null;
  const r = await envoyer(
    attente
      ? { ...premier, payload: { ...premier.payload, attente: ATTENTE_PAYLOAD[attente] } }
      : premier,
  );
  if (JAMAIS[r]) return { ok: false, message: `Cet e-mail ne partira pas : ${JAMAIS[r]}.` };
  return PARTI.has(r)
    ? { ok: true, message: "E-mail de réponse envoyé à l'apporteur." }
    : { ok: false, message: `L'e-mail n'est toujours pas parti (${r}).` };
}
