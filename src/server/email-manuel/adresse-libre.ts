/**
 * « Écrire à une nouvelle adresse » (F8) : une adresse saisie à la main, sans fiche.
 *
 * Ordre, et il compte :
 *   1. droit et interrupteur ; 2. une adresse valide et une origine ;
 *   3. opposition, mise à l'écart, rebond, effacement : refus AVANT toute création ;
 *   4. adresse déjà connue : on propose la fiche (ou l'écran de réponse), rien n'est créé ;
 *   5. adresse personnelle : seulement si la personne l'a demandé, avec un motif ;
 *   6. fiche prospect par la porte unique `creerOuRetrouverClient`, puis le brouillon, qui porte
 *      `premier_contact` et l'origine de l'adresse.
 * Toute lecture impossible = refus. Rien n'est supprimé : après un échec, la fiche reste.
 */

import { z } from "zod";

import {
  MOTIF_PERSONNELLE_MIN,
  PRECISION_MAX,
  PRECISION_MIN,
  phraseOrigine,
  type Provenance,
} from "@/lib/email-manuel/adresse-libre";
import { adressesWeb } from "@/lib/email-manuel/composeur";
import { natureAdresse } from "@/lib/email/nature-adresse";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { journaliser } from "@/server/journal/journaliser";
import { creerOuRetrouverClient } from "@/server/qualiopi/crm/porte-client";

import { ouvrirBrouillon } from "./brouillon";
import { garde, type ActeurBrouillon } from "./commun";
import { elargirAuxContacts } from "./destinataires";
import { AVANT_APERCU, BLOCAGES, blocageEnvoi } from "./eligibilite";
import { SOURCE_ADRESSE_LIBRE, informationDue } from "./information";

export interface EntreeAdresseLibre {
  readonly acteur: ActeurBrouillon;
  readonly adresse: string;
  readonly raisonSociale: string;
  readonly prenom: string;
  readonly nomFamille: string;
  readonly provenance: Provenance;
  readonly precision: string;
  /** « Cette personne m'a demandé de lui écrire » : exigé pour une adresse personnelle. */
  readonly demandeExplicite: boolean;
  readonly motif: string;
  readonly cleIdempotence: string;
}

/** Une fiche déjà connue : `chemin` est relatif à la console. */
export interface Proposition {
  readonly libelle: string;
  readonly chemin: string;
}

export type ResultatAdresseLibre =
  | { readonly ok: true; readonly statut: "cree"; readonly clientId: string }
  | {
      readonly ok: true;
      readonly statut: "connue";
      readonly propositions: ReadonlyArray<Proposition>;
    }
  | {
      readonly ok: false;
      readonly message: string;
      readonly propositions?: ReadonlyArray<Proposition>;
    };

const refuser = (message: string, propositions?: ReadonlyArray<Proposition>) =>
  ({ ok: false, message, ...(propositions ? { propositions } : {}) }) as const;

const ficheClient = (id: string, libelle = "Ouvrir la fiche client"): Proposition => ({
  libelle,
  chemin: `qualiopi/clients/${id}`,
});

const MOTS = (texte: string): string[] =>
  texte
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 3);

/** Le motif est journalisé : il ne porte ni adresse, ni le nom de la personne. */
function motifNommeLaPersonne(motif: string, adresse: string, e: EntreeAdresseLibre): boolean {
  if (motif.includes("@")) return true;
  const interdits = new Set(MOTS(`${e.prenom} ${e.nomFamille} ${adresse.split("@")[0]}`));
  return MOTS(motif).some((m) => interdits.has(m));
}

interface Connue {
  readonly propositions: ReadonlyArray<Proposition>;
  /** Adresse effacée ou fiche effacée quelque part : on n'écrit pas. */
  readonly effacee: boolean;
  /** Fiches clients trouvées, pour la reprise d'une création restée sans brouillon. */
  readonly clients: ReadonlyArray<string>;
}

/** Une fiche absorbée par une fusion est remplacée par celle qui reste. */
async function fichesRestantes(ids: ReadonlyArray<string>): Promise<string[]> {
  const vues = new Set<string>();
  const restantes = new Set<string>();
  for (let id of ids) {
    while (!vues.has(id)) {
      vues.add(id);
      const f = await prisma.clientFusion.findFirst({
        where: { absorbeId: id, defaiteLe: null },
        orderBy: { le: "desc" },
        select: { absorbantId: true },
      });
      if (f === null) restantes.add(id);
      else id = f.absorbantId;
    }
  }
  return [...restantes];
}

/** Cette adresse est-elle déjà sur une fiche ? Une lecture impossible LÈVE. */
async function chercher(adresse: string, empreinte: string): Promise<Connue> {
  const meme = { equals: adresse };
  const [contacts, clients, apporteurs, formateurs, stagiaires, rdvs, demandes, candidatures] =
    await Promise.all([
      prisma.clientContactAdresse.findMany({
        where: { emailHash: empreinte },
        select: { effaceLe: true, contact: { select: { clientId: true } } },
      }),
      prisma.client.findMany({ where: { contactEmail: meme }, select: { id: true }, take: 5 }),
      prisma.apporteurReseau.findMany({
        where: { emailHash: empreinte },
        select: { id: true, effaceLe: true },
      }),
      prisma.trainer.findMany({
        where: { OR: [{ email: meme }, { emailHash: empreinte }, { emailRemplace: meme }] },
        select: { id: true },
        take: 5,
      }),
      prisma.trainee.findMany({
        where: { email: meme },
        select: { id: true, deletedAt: true },
        take: 5,
      }),
      prisma.calendlyEvent.findMany({
        where: { inviteeEmail: meme },
        orderBy: { capturedAt: "desc" },
        select: { id: true },
        take: 3,
      }),
      prisma.submission.findMany({
        where: { contactEmailHash: empreinte, deletedAt: null },
        orderBy: { submittedAt: "desc" },
        select: { id: true },
        take: 3,
      }),
      prisma.jobApplication.findMany({
        where: { emailHash: empreinte },
        orderBy: { submittedAt: "desc" },
        select: { id: true },
        take: 3,
      }),
    ]);
  const idsClients = await fichesRestantes([
    ...contacts.filter((c) => c.effaceLe === null).map((c) => c.contact.clientId),
    ...clients.map((c) => c.id),
  ]);
  return {
    effacee:
      contacts.some((c) => c.effaceLe !== null) ||
      apporteurs.some((a) => a.effaceLe !== null) ||
      stagiaires.some((s) => s.deletedAt !== null),
    clients: idsClients,
    propositions: [
      ...idsClients.map((id) => ficheClient(id)),
      ...apporteurs.map((a) => ({
        libelle: "Ouvrir la fiche apporteur",
        chemin: `apporteurs/${a.id}`,
      })),
      ...formateurs.map((f) => ({
        libelle: "Ouvrir la fiche formateur",
        chemin: `qualiopi/formateurs/${f.id}`,
      })),
      ...stagiaires.map((s) => ({
        libelle: "Ouvrir la fiche stagiaire",
        chemin: `qualiopi/stagiaires/${s.id}`,
      })),
      ...rdvs.map((r) => ({ libelle: "Ouvrir le rendez-vous", chemin: `contacts/appels/${r.id}` })),
      ...demandes.map((d) => ({
        libelle: "Répondre depuis la demande",
        chemin: `contacts/messages/${d.id}`,
      })),
      ...candidatures.map((c) => ({
        libelle: "Répondre depuis la candidature",
        chemin: `contacts/candidatures/${c.id}`,
      })),
    ],
  };
}

/**
 * Une fiche née ici dont le premier brouillon n'a jamais été écrit : on le reprend, seulement pour
 * le contact qui porte l'adresse saisie et qui n'a aucune origine enregistrée. La même adresse vue
 * sur un rendez-vous, une demande ou une candidature n'empêche pas la reprise.
 */
async function ficheRestee(connue: Connue, empreinte: string): Promise<string | null> {
  const autresFiches = connue.propositions.filter((p) => !p.chemin.startsWith("contacts/"));
  if (connue.clients.length !== 1 || autresFiches.length !== 1) return null;
  const clientId = connue.clients[0]!;
  const contacts = await prisma.clientContact.findMany({
    where: { clientId, adresses: { some: { emailHash: empreinte } } },
    select: { id: true },
  });
  for (const { id: contactId } of contacts) {
    const information = await informationDue({
      empreinte,
      contactId,
      clientId,
      origineInformation: null,
    });
    if (!information.due || information.origine !== null) continue;
    const ecrite = await prisma.emailManuel.findFirst({
      where: { OR: [{ destinataireHash: empreinte }, { contactId }], premierContact: true },
      select: { id: true },
    });
    if (ecrite === null) return clientId;
  }
  return null;
}

/** Caractère de contrôle (nul compris) ; le motif, saisi en texte libre, garde tabulations et retours. */
const porteUnControle = (texte: string): boolean => /\p{Cc}/u.test(texte);

async function traiter(e: EntreeAdresseLibre): Promise<ResultatAdresseLibre> {
  // Refusé AVANT toute création : la base rejette ces caractères après la naissance de la fiche.
  if (
    [e.raisonSociale, e.prenom, e.nomFamille, e.precision].some((v) => porteUnControle(v.trim())) ||
    porteUnControle(e.motif.replace(/[\t\n\r]/g, " "))
  ) {
    return refuser("Un champ contient un caractère invisible : ressaisissez-le à la main.");
  }
  const adresse = normalizeEmail(e.adresse);
  const empreinte = hashEmailForLookup(adresse);
  if (!z.string().email().max(254).safeParse(adresse).success || empreinte === null) {
    return refuser("Saisissez une seule adresse e-mail valide.");
  }
  const raisonSociale = e.raisonSociale.trim();
  if (raisonSociale.length < 2 || raisonSociale.length > 200) {
    return refuser("Indiquez le nom de l'entreprise ou de l'organisation.");
  }
  const precision = e.precision.trim();
  if (precision.length < PRECISION_MIN || precision.length > PRECISION_MAX) {
    return refuser("Précisez d'où vient l'adresse (3 à 120 caractères) : sans origine, rien.");
  }
  const origine = phraseOrigine(e.provenance, precision);
  if (adressesWeb(origine, true).length > 0) {
    return refuser("L'origine de l'adresse ne doit pas contenir d'adresse web.");
  }

  // Refus AVANT toute création, sur toutes les adresses connues de la personne.
  const elargies = await elargirAuxContacts([[empreinte]]);
  if (elargies === null) return refuser(BLOCAGES.verification);
  const blocage = await blocageEnvoi({
    choix: {
      adresse,
      empreinte,
      empreintesDeLaPersonne: elargies[0]!,
      origineInformation: null,
      contactId: null,
    },
    clientId: null,
    entiteType: "Client",
    entiteId: "",
    rendu: AVANT_APERCU,
  });
  // « Origine inconnue » est jugée en dernier : c'est ce que la saisie apporte (reprise).
  if (blocage !== null && blocage !== BLOCAGES.origineInconnue) return refuser(blocage);

  const connue = await chercher(adresse, empreinte);
  if (connue.effacee) return refuser(BLOCAGES.effacee);
  const restee = await ficheRestee(connue, empreinte);
  if (restee === null && connue.propositions.length > 0) {
    return { ok: true, statut: "connue", propositions: connue.propositions };
  }
  // « Origine inconnue » sans rien à reprendre (effacement) : on ne recrée pas la personne.
  if (restee === null && blocage !== null) return refuser(blocage);

  const personnelle = natureAdresse(adresse) === "perso";
  const motif = e.motif.replace(/\s+/g, " ").trim();
  if (personnelle) {
    if (!e.demandeExplicite || motif.length < MOTIF_PERSONNELLE_MIN || motif.length > 500) {
      return refuser(
        "Adresse personnelle : cochez « cette personne m'a demandé de lui écrire » et expliquez en 10 caractères au moins.",
      );
    }
    if (motifNommeLaPersonne(motif, adresse, e)) {
      return refuser("Le motif ne doit contenir ni nom ni adresse.");
    }
  }

  // La reprise passe par les mêmes contrôles (case, motif, ci-dessus) et le même journal.
  let clientId = restee;
  if (clientId === null) {
    const cree = await creerLaFiche(e, adresse, raisonSociale);
    if (typeof cree !== "string") return cree;
    clientId = cree;
  }

  try {
    if (personnelle) {
      await journaliser(
        prisma,
        {
          action: "email-manuel.adresse_personnelle",
          targetType: "Client",
          targetId: clientId,
          changes: { motif },
          session: { userId: e.acteur.id },
        },
        { exiger: true },
      );
    }
    return await brouillonDe(clientId, e, { empreinte, origine });
  } catch (err) {
    console.error("[email-manuel] brouillon impossible :", err instanceof Error ? err.name : "err");
    return refuser("La fiche est créée, mais pas le brouillon. Recommencez avec la même adresse.", [
      ficheClient(clientId),
    ]);
  }
}

/** La fiche prospect, par la porte unique : son identifiant, ou le refus à montrer. */
async function creerLaFiche(
  e: EntreeAdresseLibre,
  adresse: string,
  raisonSociale: string,
): Promise<string | ResultatAdresseLibre> {
  const prenom = e.prenom.trim();
  const nomFamille = e.nomFamille.trim();
  const nom = [prenom, nomFamille].filter(Boolean).join(" ");
  const creation = await creerOuRetrouverClient(
    prisma,
    { raisonSociale, source: SOURCE_ADRESSE_LIBRE },
    {
      email: adresse,
      ...(nom ? { nom } : {}),
      ...(prenom ? { prenom } : {}),
      ...(nomFamille ? { nomFamille } : {}),
    },
    { parAdminId: e.acteur.id, origineContact: "saisie" },
  );
  if (creation.statut !== "cree") {
    // Un autre clic l'a créée entre-temps (ou la porte la refuse) : on y conduit.
    // Seules les fiches à la MÊME adresse : un même domaine n'est pas la même personne.
    const fiches =
      creation.statut === "refuse_siren"
        ? [creation.fiche]
        : creation.proches.filter((f) => f.signal === "email");
    return refuser(
      creation.message,
      fiches.map((f) => ficheClient(f.ficheId, `Ouvrir la fiche ${f.numero}`)),
    );
  }
  return creation.id;
}

async function brouillonDe(
  clientId: string,
  e: EntreeAdresseLibre,
  saisie: { readonly empreinte: string; readonly origine: string },
): Promise<ResultatAdresseLibre> {
  const r = await ouvrirBrouillon({
    acteur: e.acteur,
    entiteType: "Client",
    entiteId: clientId,
    cleIdempotence: e.cleIdempotence,
    saisie,
  });
  if (r.ok) return { ok: true, statut: "cree", clientId };
  return refuser(r.message, [ficheClient(clientId)]);
}

/** Ne lève jamais : une lecture en panne refuse. */
export async function ecrireAAdresseLibre(e: EntreeAdresseLibre): Promise<ResultatAdresseLibre> {
  const refus = garde(e.acteur);
  if (refus) return refuser(refus.message);
  try {
    return await traiter(e);
  } catch (err) {
    console.error("[email-manuel] adresse libre :", err instanceof Error ? err.name : "erreur");
    return refuser(BLOCAGES.verification);
  }
}
