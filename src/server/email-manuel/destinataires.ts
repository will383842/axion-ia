/**
 * Destinataires d'un e-mail écrit à la main (fiche F6a) : pour une fiche de la console, les adresses
 * auxquelles on peut écrire, avec la salutation qui va avec.
 *
 * Règles tenues ICI :
 *   · tout est relu en base à partir du couple (type, identifiant) : aucune adresse, aucun nom et
 *     aucune salutation ne vient du navigateur ;
 *   · adresse effacée, neutralisée ou illisible : jamais proposée ;
 *   · stagiaire supprimé et apporteur effacé : refus ; contact parti : proposé avec un avertissement ;
 *   · chaque choix porte les empreintes de TOUTES les adresses connues de la personne, pour que
 *     l'opposition ne se contourne pas en écrivant à une autre de ses adresses ;
 *   · ni les refus ni les erreurs ne portent d'adresse.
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

export type MotifRefusDestinataire = "inconnu" | "supprime" | "aucune_adresse";

export type ResultatDestinataires =
  | { readonly ok: true; readonly choix: ReadonlyArray<ChoixDestinataire> }
  | { readonly ok: false; readonly motif: MotifRefusDestinataire; readonly message: string };

export const AVERTISSEMENT_CONTACT_PARTI = "Cette personne a quitté l'entreprise.";

export const ORIGINE_MENTION =
  "Votre adresse a été citée lors d'un rendez-vous auquel vous ne participiez pas.";

const MESSAGES: Readonly<Record<MotifRefusDestinataire, string>> = {
  inconnu: "Fiche introuvable.",
  supprime: "Cette fiche a été effacée : on ne peut plus lui écrire.",
  aucune_adresse: "Cette fiche n'a aucune adresse e-mail utilisable.",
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

/**
 * Hors fiche contact : si l'adresse est aussi celle d'un contact client, la personne est la même et
 * ses autres adresses comptent pour l'opposition.
 */
async function empreintesAvecContacts(connues: string[]): Promise<string[]> {
  const contacts = await prisma.clientContact.findMany({
    where: { adresses: { some: { emailHash: { in: connues } } } },
    select: { adresses: { select: { emailHash: true } } },
  });
  return empreintes(...connues, ...contacts.flatMap((c) => c.adresses.map((a) => a.emailHash)));
}

/** La fiche qui ne porte qu'une adresse (rendez-vous, apporteur, formateur, stagiaire). */
async function choixUnique(f: {
  readonly adresse: string | null;
  readonly autresEmpreintes?: ReadonlyArray<string | null | undefined>;
  readonly nomAffiche: string;
  readonly prenom?: string;
  readonly clientId?: string | null;
  readonly tutoiement?: boolean;
}): Promise<ResultatDestinataires> {
  const adresse = adresseUtilisable(f.adresse);
  const empreinte = hashEmailForLookup(adresse);
  if (adresse === null || empreinte === null) return refus("aucune_adresse");
  return {
    ok: true,
    choix: [
      {
        adresseId: null,
        adresse,
        empreinte,
        empreintesDeLaPersonne: await empreintesAvecContacts(
          empreintes(empreinte, ...(f.autresEmpreintes ?? [])),
        ),
        nomAffiche: f.nomAffiche,
        clientId: f.clientId ?? null,
        contactId: null,
        tutoiement: f.tutoiement ?? false,
        salutation: salutation({ prenom: f.prenom }, "fr"),
        avertissement: null,
        origineInformation: null,
      },
    ],
  };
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

function choixDesContacts(contacts: ReadonlyArray<ContactLu>): ResultatDestinataires {
  const choix = contacts.flatMap((c) => {
    const lisibles = c.adresses.flatMap((a) => {
      const adresse = a.effaceLe === null ? adresseUtilisable(a.email) : null;
      const empreinte = hashEmailForLookup(adresse);
      return adresse === null || empreinte === null ? [] : [{ a, adresse, empreinte }];
    });
    // Les adresses effacées gardent leur empreinte : elle compte toujours pour l'opposition.
    const dEnBase = c.adresses.map((a) => a.emailHash);
    const recalculees = lisibles.map((l) => l.empreinte);
    const deLaPersonne = empreintes(...recalculees, ...dEnBase);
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
      const contacts = await prisma.clientContact.findMany({
        where: { clientId: entiteId },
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
          rencontre: { select: { clientId: true } },
          linkedSubmission: { select: { ficheClientId: true } },
        },
      });
      if (!rdv) return refus("inconnu");
      // Le nom tient en un seul champ : il s'affiche, il ne sert jamais à saluer.
      return choixUnique({
        adresse: rdv.inviteeEmail,
        nomAffiche: rdv.inviteeName?.trim() ?? "",
        clientId: rdv.rencontre?.clientId ?? rdv.linkedSubmission?.ficheClientId ?? null,
      });
    }
    case "ApporteurReseau": {
      const apporteur = await prisma.apporteurReseau.findUnique({
        where,
        select: { prenom: true, nom: true, email: true, emailHash: true, effaceLe: true },
      });
      if (!apporteur) return refus("inconnu");
      if (apporteur.effaceLe !== null) return refus("supprime");
      const prenom = nomLisible(apporteur.prenom);
      return choixUnique({
        adresse: apporteur.email,
        autresEmpreintes: [apporteur.emailHash],
        nomAffiche: `${prenom} ${nomLisible(apporteur.nom)}`.trim(),
        prenom,
        tutoiement: true,
      });
    }
    case "Trainer": {
      const formateur = await prisma.trainer.findUnique({
        where,
        select: { prenom: true, nom: true, email: true, emailHash: true, emailRemplace: true },
      });
      if (!formateur) return refus("inconnu");
      return choixUnique({
        adresse: formateur.email,
        autresEmpreintes: [
          formateur.emailHash,
          hashEmailForLookup(adresseUtilisable(formateur.emailRemplace)),
        ],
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
