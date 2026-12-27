/**
 * Destinataires d'un e-mail écrit à la main (fiche F6a) : pour une fiche de la console, les adresses
 * auxquelles on peut écrire, avec la salutation qui va avec.
 *
 * Règles tenues ICI :
 *   · tout est relu en base à partir du couple (type, identifiant) : aucune adresse, aucun nom et
 *     aucune salutation ne vient du navigateur ;
 *   · adresse effacée, neutralisée ou illisible : jamais proposée ;
 *   · stagiaire supprimé et apporteur effacé : refus ; contact parti : proposé avec un avertissement ;
 *   · chaque choix porte les empreintes des adresses connues de la personne, pour que l'opposition
 *     ne se contourne pas en écrivant à une autre de ses adresses : celles de sa fiche, des contacts
 *     clients qui partagent une adresse (de proche en proche), de la demande ou de la candidature
 *     liée, et les adresses quittées par un apporteur ;
 *   · adresse liée illisible, ou trop de fiches à rapprocher : refus ;
 *   · ni les refus ni les erreurs ne portent d'adresse.
 *
 * 🔴 Les liens se suivent dans UN SEUL sens : d'un rendez-vous vers la demande ou la candidature
 * liée, jamais l'inverse. L'adresse de réservation d'un rendez-vous relié à la demande ou à la
 * candidature d'une fiche n'est donc PAS lue ICI ; `personne.ts` suit ces liens dans les deux sens.
 *
 * Limites : d'un formateur, seule la DERNIÈRE adresse remplacée est gardée en base ; l'ancienne
 * adresse d'un stagiaire est écrasée sans trace, et vider l'adresse d'un contact de facturation
 * supprime sa ligne, empreinte comprise ; les adresses propres aux autres fiches d'une personne
 * (apporteur, stagiaire, formateur) ne sont pas rapprochées ICI. `personne.ts` complète cette liste
 * par les e-mails déjà écrits, les autres fiches, les demandes et les candidatures avant tout refus,
 * départ ou masque.
 *
 * Ce module ne contrôle NI le droit d'écrire NI l'interrupteur, et ne lit pas l'opposition : c'est à
 * l'appelant (préparer, voir, envoyer) de le faire avant de rendre quoi que ce soit à l'écran.
 */

import { salutation } from "@/lib/email/salutation";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";

export const ENTITES_DESTINATAIRE = [
  "Client",
  "ClientContact",
  "CalendlyEvent",
  "ApporteurReseau",
  "Trainer",
  "Trainee",
] as const;

export type EntiteDestinataire = (typeof ENTITES_DESTINATAIRE)[number];

export interface ChoixDestinataire {
  /** `client_contact_adresses.id` ; nul hors contact client. */
  readonly adresseId: string | null;
  readonly adresse: string;
  /** `hashEmailForLookup(adresse)`. */
  readonly empreinte: string;
  /** Toutes les empreintes connues de la personne, `empreinte` comprise. */
  readonly empreintesDeLaPersonne: ReadonlyArray<string>;
  readonly nomAffiche: string;
  readonly clientId: string | null;
  readonly contactId: string | null;
  readonly tutoiement: boolean;
  readonly salutation: string;
  readonly avertissement: string | null;
  /** D'où vient l'adresse, quand la personne doit en être informée (art. 14). */
  readonly origineInformation: string | null;
}

export type MotifRefusDestinataire = "inconnu" | "supprime" | "aucune_adresse" | "a_verifier";

export type ResultatDestinataires =
  | { readonly ok: true; readonly choix: ReadonlyArray<ChoixDestinataire> }
  | { readonly ok: false; readonly motif: MotifRefusDestinataire; readonly message: string };

export const AVERTISSEMENT_CONTACT_PARTI = "Cette personne a quitté l'entreprise.";

export const AVERTISSEMENT_ADRESSE_RDV =
  "Adresse saisie au rendez-vous, non confirmée par Calendly : vérifiez-la.";

export const ORIGINE_MENTION =
  "Votre adresse a été citée lors d'un rendez-vous auquel vous ne participiez pas.";

const MESSAGES: Readonly<Record<MotifRefusDestinataire, string>> = {
  inconnu: "Fiche introuvable.",
  supprime: "Cette fiche a été effacée : on ne peut plus lui écrire.",
  aucune_adresse: "Cette fiche n'a aucune adresse e-mail utilisable.",
  a_verifier:
    "Impossible de vérifier toutes les adresses de cette personne : à vérifier avant d'écrire.",
};

function refus(motif: MotifRefusDestinataire): ResultatDestinataires {
  return { ok: false, motif, message: MESSAGES[motif] };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Les rendez-vous portent un identifiant `cuid`, pas un UUID. */
const CUID = /^c[a-z0-9]{8,40}$/;

/** L'adresse en clair, ou `null` si elle est effacée, neutralisée ou illisible. */
function adresseUtilisable(brute: string | null | undefined): string | null {
  if (!brute) return null;
  let claire: string;
  try {
    claire = decryptPii(brute).trim();
  } catch {
    // Jamais l'erreur d'origine : elle pourrait décrire la valeur lue.
    return null;
  }
  if (!isDecryptedEmailUsable(claire)) return null;
  const basse = normalizeEmail(claire);
  if (basse.startsWith("erased:") || basse.endsWith("@anonymise.invalid")) return null;
  return claire;
}

/** Un nom chiffré ou non ; vide s'il est illisible. */
function nomLisible(brut: string | null | undefined): string {
  try {
    const clair = decryptPii(brut ?? "").trim();
    return clair.startsWith("[") ? "" : clair;
  } catch {
    return "";
  }
}

/** Les empreintes encore exploitables (une ligne neutralisée porte `erased:…` à la place). */
function empreintes(...valeurs: ReadonlyArray<string | null | undefined>): string[] {
  return [...new Set(valeurs.filter((v): v is string => !!v && !v.startsWith("erased:")))];
}

interface AdresseLiee {
  readonly empreinte: string | null | undefined;
  readonly adresse: string | null | undefined;
}

/**
 * Empreintes d'adresses rattachées à la personne sans être celle où l'on écrit. Sans empreinte en
 * base, elle est recalculée ; `null` si l'adresse existe mais ne se lit pas.
 */
function empreintesLiees(...liees: ReadonlyArray<AdresseLiee>): string[] | null {
  const trouvees: Array<string | null> = [];
  for (const l of liees) {
    if (l.empreinte) {
      trouvees.push(l.empreinte);
      continue;
    }
    if (!l.adresse) continue;
    let claire: string;
    try {
      claire = decryptPii(l.adresse).trim();
    } catch {
      return null;
    }
    if (claire.startsWith("[")) return null;
    trouvees.push(hashEmailForLookup(adresseUtilisable(claire)));
  }
  return empreintes(...trouvees);
}

const PAS_MAX = 5;
const CONTACTS_MAX = 200;

/**
 * Pour chaque personne (ses empreintes connues), ajoute les autres adresses des contacts clients
 * qui en partagent une, de proche en proche. `null` si la liste ne peut pas être dite complète
 * (trop de fiches ou de pas) : l'appelant refuse, il ne tronque jamais.
 */
export async function elargirAuxContacts(
  personnes: ReadonlyArray<ReadonlyArray<string>>,
): Promise<string[][] | null> {
  let union = empreintes(...personnes.flat());
  let groupes: string[][] = [];
  for (let pas = 0; ; pas += 1) {
    if (pas === PAS_MAX) return null;
    const contacts = await prisma.clientContact.findMany({
      where: { adresses: { some: { emailHash: { in: union } } } },
      select: { adresses: { select: { emailHash: true } } },
      take: CONTACTS_MAX,
    });
    if (contacts.length >= CONTACTS_MAX) return null;
    groupes = contacts.map((c) => empreintes(...c.adresses.map((a) => a.emailHash)));
    const suivante = empreintes(...union, ...groupes.flat());
    if (suivante.length === union.length) break;
    union = suivante;
  }
  return personnes.map((connues) => {
    const siennes = new Set(connues);
    let taille = -1;
    while (siennes.size !== taille) {
      taille = siennes.size;
      for (const g of groupes) {
        if (g.some((e) => siennes.has(e))) g.forEach((e) => siennes.add(e));
      }
    }
    return [...siennes];
  });
}

/** La fiche qui ne porte qu'une adresse (rendez-vous, apporteur, formateur, stagiaire). */
async function choixUnique(f: {
  readonly adresse: string | null;
  readonly autresEmpreintes?: ReadonlyArray<string | null | undefined>;
  readonly nomAffiche: string;
  readonly prenom?: string;
  readonly clientId?: string | null;
  readonly tutoiement?: boolean;
  readonly avertissement?: string | null;
}): Promise<ResultatDestinataires> {
  const adresse = adresseUtilisable(f.adresse);
  const empreinte = hashEmailForLookup(adresse);
  if (adresse === null || empreinte === null) return refus("aucune_adresse");
  const elargies = await elargirAuxContacts([empreintes(empreinte, ...(f.autresEmpreintes ?? []))]);
  if (elargies === null) return refus("a_verifier");
  const deLaPersonne = elargies[0] ?? [empreinte];
  // La même adresse portée par un contact « mention » : l'information reste due (art. 14).
  const citee = await prisma.clientContact.findFirst({
    where: { origine: "mention", adresses: { some: { emailHash: { in: deLaPersonne } } } },
    select: { id: true },
  });
  return {
    ok: true,
    choix: [
      {
        adresseId: null,
        adresse,
        empreinte,
        empreintesDeLaPersonne: deLaPersonne,
        nomAffiche: f.nomAffiche,
        clientId: f.clientId ?? null,
        contactId: null,
        tutoiement: f.tutoiement ?? false,
        salutation: salutation({ prenom: f.prenom }, "fr"),
        avertissement: f.avertissement ?? null,
        origineInformation: citee ? ORIGINE_MENTION : null,
      },
    ],
  };
}

/**
 * La fiche qui a absorbé celle-ci (fusions non défaites), de proche en proche. `null` si la chaîne
 * ne se termine pas : on ne désigne pas de fiche au hasard.
 */
async function ficheApresFusions(clientId: string): Promise<string | null> {
  let courant = clientId;
  for (let pas = 0; pas < PAS_MAX; pas += 1) {
    const fusion = await prisma.clientFusion.findFirst({
      where: { absorbeId: courant, defaiteLe: null },
      orderBy: { le: "desc" },
      select: { absorbantId: true },
    });
    if (!fusion) return courant;
    courant = fusion.absorbantId;
  }
  return null;
}

const SELECTION_CONTACT = {
  id: true,
  clientId: true,
  nom: true,
  civilite: true,
  prenom: true,
  nomFamille: true,
  statut: true,
  partiLe: true,
  origine: true,
  adresses: {
    orderBy: { ajouteeLe: "asc" },
    select: { id: true, email: true, emailHash: true, effaceLe: true },
  },
} as const;

interface ContactLu {
  readonly id: string;
  readonly clientId: string;
  readonly nom: string;
  readonly civilite: string | null;
  readonly prenom: string | null;
  readonly nomFamille: string | null;
  readonly statut: string;
  readonly partiLe: Date | null;
  readonly origine: string;
  readonly adresses: ReadonlyArray<{
    readonly id: string;
    readonly email: string;
    readonly emailHash: string;
    readonly effaceLe: Date | null;
  }>;
}

async function choixDesContacts(
  contacts: ReadonlyArray<ContactLu>,
): Promise<ResultatDestinataires> {
  const lus = contacts.map((c) => {
    const lisibles = c.adresses.flatMap((a) => {
      const adresse = a.effaceLe === null ? adresseUtilisable(a.email) : null;
      const empreinte = hashEmailForLookup(adresse);
      return adresse === null || empreinte === null ? [] : [{ a, adresse, empreinte }];
    });
    // Les adresses effacées gardent leur empreinte : elle compte toujours pour l'opposition.
    const dEnBase = c.adresses.map((a) => a.emailHash);
    const recalculees = lisibles.map((l) => l.empreinte);
    return { c, lisibles, connues: empreintes(...recalculees, ...dEnBase) };
  });
  const elargies = await elargirAuxContacts(lus.map((l) => l.connues));
  if (elargies === null) return refus("a_verifier");
  const choix = lus.flatMap(({ c, lisibles, connues }, rang) => {
    const deLaPersonne = elargies[rang] ?? connues;
    const parti = c.statut === "parti" || c.partiLe !== null;
    return lisibles.map(({ a, adresse, empreinte }): ChoixDestinataire => ({
      adresseId: a.id,
      adresse,
      empreinte,
      empreintesDeLaPersonne: deLaPersonne,
      nomAffiche: c.nom,
      clientId: c.clientId,
      contactId: c.id,
      tutoiement: false,
      // Jamais `nom` découpé : seuls les champs saisis comme tels servent à saluer.
      salutation: salutation(
        { civilite: c.civilite, prenom: c.prenom, nomFamille: c.nomFamille },
        "fr",
      ),
      avertissement: parti ? AVERTISSEMENT_CONTACT_PARTI : null,
      origineInformation: c.origine === "mention" ? ORIGINE_MENTION : null,
    }));
  });
  return choix.length > 0 ? { ok: true, choix } : refus("aucune_adresse");
}

export async function resoudreDestinataires(entree: {
  readonly entiteType: EntiteDestinataire;
  readonly entiteId: string;
}): Promise<ResultatDestinataires> {
  const { entiteType, entiteId } = entree;
  const forme = entiteType === "CalendlyEvent" ? CUID : UUID;
  if (typeof entiteId !== "string" || !forme.test(entiteId)) return refus("inconnu");
  const where = { id: entiteId };

  switch (entiteType) {
    case "Client": {
      const client = await prisma.client.findUnique({ where, select: { id: true } });
      if (!client) return refus("inconnu");
      // Une fusion déplace les contacts ; la ligne d'e-mail, elle, garde la fiche absorbée.
      const actuelle = await ficheApresFusions(entiteId);
      if (actuelle === null) return refus("a_verifier");
      const contacts = await prisma.clientContact.findMany({
        where: { clientId: actuelle },
        // Les présents d'abord (`actif` précède `parti` dans l'énumération), la facturation en tête.
        orderBy: [{ statut: "asc" }, { estContactFacturation: "desc" }, { createdAt: "asc" }],
        select: SELECTION_CONTACT,
      });
      return choixDesContacts(contacts);
    }
    case "ClientContact": {
      const contact = await prisma.clientContact.findUnique({ where, select: SELECTION_CONTACT });
      return contact ? choixDesContacts([contact]) : refus("inconnu");
    }
    case "CalendlyEvent": {
      const rdv = await prisma.calendlyEvent.findUnique({
        where,
        select: {
          inviteeEmail: true,
          inviteeName: true,
          source: true,
          rencontre: { select: { clientId: true } },
          linkedSubmission: {
            select: { ficheClientId: true, contactEmail: true, contactEmailHash: true },
          },
          linkedJobApplication: { select: { email: true, emailHash: true } },
        },
      });
      if (!rdv) return refus("inconnu");
      const liees = empreintesLiees(
        {
          empreinte: rdv.linkedSubmission?.contactEmailHash,
          adresse: rdv.linkedSubmission?.contactEmail,
        },
        {
          empreinte: rdv.linkedJobApplication?.emailHash,
          adresse: rdv.linkedJobApplication?.email,
        },
      );
      if (liees === null) return refus("a_verifier");
      // `ficheClientId` ne suit pas les fusions : on le confronte à leur journal.
      let clientId = rdv.rencontre?.clientId ?? null;
      if (clientId === null && rdv.linkedSubmission?.ficheClientId) {
        clientId = await ficheApresFusions(rdv.linkedSubmission.ficheClientId);
        if (clientId === null) return refus("a_verifier");
      }
      // Le nom tient en un seul champ : il s'affiche, il ne sert jamais à saluer.
      return choixUnique({
        adresse: rdv.inviteeEmail,
        autresEmpreintes: liees,
        nomAffiche: rdv.inviteeName?.trim() ?? "",
        clientId,
        // Seul le widget du site écrit une adresse que Calendly n'a pas confirmée.
        avertissement: rdv.source === "embed_js" ? AVERTISSEMENT_ADRESSE_RDV : null,
      });
    }
    case "ApporteurReseau": {
      const apporteur = await prisma.apporteurReseau.findUnique({
        where,
        select: {
          prenom: true,
          nom: true,
          email: true,
          emailHash: true,
          effaceLe: true,
          submissionId: true,
        },
      });
      if (!apporteur) return refus("inconnu");
      if (apporteur.effaceLe !== null) return refus("supprime");
      // Les adresses QUITTÉES (changement confirmé) et celle de la candidature : jamais les nouvelles
      // adresses demandées, qui peuvent être celles d'un tiers. Une lecture en panne lève.
      const quittees = await prisma.apporteurChangementEmail.findMany({
        where: { apporteurId: entiteId, statut: "confirmee" },
        select: { ancienEmailHash: true },
      });
      const candidature = apporteur.submissionId
        ? await prisma.submission.findUnique({
            where: { id: apporteur.submissionId },
            select: { contactEmail: true, contactEmailHash: true },
          })
        : null;
      const deLaCandidature = empreintesLiees({
        empreinte: candidature?.contactEmailHash,
        adresse: candidature?.contactEmail,
      });
      if (deLaCandidature === null) return refus("a_verifier");
      const prenom = nomLisible(apporteur.prenom);
      return choixUnique({
        adresse: apporteur.email,
        autresEmpreintes: [
          apporteur.emailHash,
          ...quittees.map((q) => q.ancienEmailHash),
          ...deLaCandidature,
        ],
        nomAffiche: `${prenom} ${nomLisible(apporteur.nom)}`.trim(),
        prenom,
        tutoiement: true,
      });
    }
    case "Trainer": {
      const formateur = await prisma.trainer.findUnique({
        where,
        select: {
          prenom: true,
          nom: true,
          email: true,
          emailHash: true,
          emailRemplace: true,
          candidatureOrigine: { select: { email: true, emailHash: true } },
          candidatures: { select: { email: true, emailHash: true } },
        },
      });
      if (!formateur) return refus("inconnu");
      const liees = empreintesLiees(
        { empreinte: null, adresse: formateur.emailRemplace },
        ...[formateur.candidatureOrigine, ...formateur.candidatures].map((c) => ({
          empreinte: c?.emailHash,
          adresse: c?.email,
        })),
      );
      if (liees === null) return refus("a_verifier");
      return choixUnique({
        adresse: formateur.email,
        autresEmpreintes: [formateur.emailHash, ...liees],
        nomAffiche: `${formateur.prenom} ${formateur.nom}`.trim(),
        prenom: formateur.prenom,
      });
    }
    case "Trainee": {
      const stagiaire = await prisma.trainee.findUnique({
        where,
        select: { prenom: true, nom: true, email: true, deletedAt: true },
      });
      if (!stagiaire) return refus("inconnu");
      if (stagiaire.deletedAt !== null) return refus("supprime");
      return choixUnique({
        adresse: stagiaire.email,
        nomAffiche: `${stagiaire.prenom} ${stagiaire.nom}`.trim(),
        prenom: stagiaire.prenom,
      });
    }
    default:
      return refus("inconnu");
  }
}
