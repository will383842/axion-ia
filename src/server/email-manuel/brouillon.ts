/**
 * Brouillons d'e-mails écrits à la main : créer ou retrouver, modifier.
 *
 * Règles tenues ICI, jamais dans l'écran :
 *   · acte `ecrire_email_manuel` et interrupteur `EMAIL_MANUEL_ACTIF` (refus net, rien n'est lu) ;
 *   · le destinataire est choisi UNIQUEMENT parmi les adresses de la fiche, relues en base ;
 *   · opposition, effacement, rebond et fiche d'essai : lus à l'ouverture ;
 *   · une ligne n'est visible et modifiable que par son AUTEUR : sinon « introuvable » ;
 *   · toute réécriture se fait sous le verrou de la ligne, journal d'effacement relu ensuite ;
 *   · double clic : la clé d'idempotence rend la même ligne ; un brouillon resté vierge est repris ;
 *   · rien n'est supprimé.
 */

import { randomUUID } from "node:crypto";

import { env } from "@/env";
import {
  CORPS_MAX,
  FORME_CLE_IDEMPOTENCE,
  OBJET_MAX,
  corpsSansTexte,
  nettoyerObjet,
  type DestinataireDuComposeur,
} from "@/lib/email-manuel/composeur";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import {
  echec,
  estUuid,
  garde,
  journaliserGeste,
  type ActeurBrouillon,
  type Echec,
} from "./commun";
import { AVANT_APERCU, BLOCAGES, blocageEnvoi } from "./eligibilite";
import { choixDeLaFiche, type ChoixFiche } from "./fiche";
import { empreintesEffacees, memeNomRenseigne } from "./information";
import { suivrePersonne } from "./personne";
import { estFicheClient } from "./type-fiche";
import { prestationRefusee } from "./projet";
import { OPTIONS_TRANSACTION, brouillonNeutralise, lireEmailVerrouille } from "./verrou-email";
import { lireTrace } from "./trace-effacement";

export interface VueBrouillon {
  readonly id: string;
  readonly entiteType: string;
  readonly entiteId: string;
  readonly statut: string;
  readonly adresseId: string | null;
  readonly objet: string;
  readonly corpsSource: string;
  readonly tutoiement: boolean;
  readonly premierContact: boolean;
  readonly apercuHtml: string | null;
  /** Objet, texte, aperçu et noms des pièces ne doivent pas sortir (effacement, ou doute). */
  readonly masque: boolean;
}

const SELECTION = {
  id: true,
  cleIdempotence: true,
  entiteType: true,
  entiteId: true,
  clientId: true,
  contactId: true,
  projetId: true,
  destinataireHash: true,
  statut: true,
  objet: true,
  corpsSource: true,
  tutoiement: true,
  premierContact: true,
  corpsHtml: true,
  ecritParId: true,
} as const;

async function lire(where: { id: string } | { cleIdempotence: string }) {
  return prisma.emailManuel.findUnique({ where, select: SELECTION });
}
type Ligne = NonNullable<Awaited<ReturnType<typeof lire>>>;

/**
 * Motifs qui ne laissent sortir ni nom ni adresse : effacement demandé ou fait, et vérification
 * impossible (on ne sait pas si un effacement est demandé). Les autres motifs gardent le nom, que
 * la fiche client montre déjà.
 */
const BLOCAGES_MASQUES: ReadonlySet<string> = new Set([
  BLOCAGES.effacement,
  BLOCAGES.effacee,
  BLOCAGES.personneEffacee,
  BLOCAGES.verification,
]);

const choixDeLaLigne = (l: Ligne, choix: ReadonlyArray<ChoixFiche>) =>
  choix.find((c) => c.contactId === l.contactId && c.empreinte === l.destinataireHash);

/**
 * La personne de la LIGNE est-elle effacée, ou a-t-elle demandé l'effacement ? Jugé sur son
 * CONTACT (une adresse effacée sur la fiche, même si ce n'est plus celle de la ligne) et sur toutes
 * les adresses connues de la personne, anciennes comprises (`personne.ts`) ; une fiche liée vidée
 * par un effacement masque aussi ; sans contact sur la ligne, sur son empreinte. Une adresse corrigée ou retirée ne masque pas, ni la même adresse effacée
 * sur une autre fiche. Contact introuvable, liste incomplète ou lecture impossible : masquer.
 */
async function personneEffacee(
  l: Pick<Ligne, "contactId" | "destinataireHash" | "entiteType" | "entiteId">,
): Promise<boolean> {
  try {
    // Hors fiche client, la ligne n'a pas de contact : les autres adresses viennent de la fiche.
    let deLaFiche: ReadonlyArray<string> = [];
    if (!estFicheClient(l.entiteType)) {
      const fiche = await choixDeLaFiche(l.entiteType, l.entiteId);
      if (!fiche.ok) return true;
      deLaFiche = fiche.choix.flatMap((c) => c.empreintesDeLaPersonne);
    }
    const contact = l.contactId
      ? await prisma.clientContact.findUnique({
          where: { id: l.contactId },
          select: { adresses: { select: { emailHash: true } } },
        })
      : { adresses: [] };
    if (!contact) return true;
    const personne = await suivrePersonne({
      empreintes: [l.destinataireHash, ...deLaFiche, ...contact.adresses.map((a) => a.emailHash)],
      contactId: l.contactId,
      fiche: l,
    });
    if (personne === null || personne.ficheVidee) return true;
    const trace = await lireTrace(personne);
    if (trace === "effacement" || trace === "inconnu") return true;
    const connues = personne.empreintes;
    const [effacee, demande, constatees] = await Promise.all([
      prisma.clientContactAdresse.findFirst({
        where: {
          ...(l.contactId ? { contactId: l.contactId } : { emailHash: l.destinataireHash }),
          effaceLe: { not: null },
        },
        select: { id: true },
      }),
      prisma.emailOpposition.findFirst({
        where: { emailHash: { in: connues }, effacementDemandeLe: { not: null } },
        select: { id: true },
      }),
      // Même règle que le refus : un effacement constaté sur un e-mail déjà écrit à la personne.
      empreintesEffacees(connues),
    ]);
    return effacee !== null || demande !== null || constatees.size > 0;
  } catch (e) {
    console.error(
      "[email-manuel] vérification d'effacement impossible :",
      e instanceof Error ? e.name : "erreur",
    );
    return true;
  }
}

/** Même règle qu'à l'ouverture, relue pour un brouillon déjà ouvert. Doute = masqué. */
export async function brouillonMasque(emailManuelId: string): Promise<boolean> {
  try {
    const l = await lire({ id: emailManuelId });
    return l === null || (await personneEffacee(l));
  } catch (e) {
    console.error(
      "[email-manuel] vérification d'effacement impossible :",
      e instanceof Error ? e.name : "erreur",
    );
    return true;
  }
}

async function vue(
  l: Ligne,
  choix: ReadonlyArray<ChoixFiche>,
  masques: ReadonlySet<string> = new Set(),
): Promise<VueBrouillon> {
  const adresseId = choixDeLaLigne(l, choix)?.adresseId ?? null;
  // Objet, texte (salutation) et aperçu (lien d'opposition) portent le nom ou l'adresse.
  const masque = (adresseId !== null && masques.has(adresseId)) || (await personneEffacee(l));
  return {
    id: l.id,
    entiteType: l.entiteType,
    entiteId: l.entiteId,
    statut: l.statut,
    adresseId,
    objet: masque ? "" : l.objet,
    corpsSource: masque ? "" : l.corpsSource,
    tutoiement: l.tutoiement,
    premierContact: l.premierContact,
    apercuHtml: masque ? null : l.corpsHtml,
    masque,
  };
}

export interface EntreeOuverture {
  readonly acteur: ActeurBrouillon;
  readonly entiteType: string;
  readonly entiteId: string;
  readonly cleIdempotence: string;
  /** Depuis la page d'une prestation du client, et seulement là. */
  readonly projetId?: string | null;
  /**
   * Adresse saisie sans fiche (F8) : posé par le serveur seulement, jamais lu du navigateur. Le
   * brouillon vise le contact qui porte CETTE adresse, ou rien.
   */
  readonly saisie?: { readonly empreinte: string; readonly origine: string };
}

export type ResultatOuvertureBrouillon =
  | {
      readonly ok: true;
      readonly brouillon: VueBrouillon;
      readonly destinataires: ReadonlyArray<DestinataireDuComposeur>;
    }
  | Echec;

/** Dernier brouillon du même auteur sur la même fiche (et la même prestation), resté sans objet, sans texte et sans pièce. */
async function brouillonVierge(
  acteurId: string,
  entiteType: string,
  entiteId: string,
  projetId: string | null,
  saisie: EntreeOuverture["saisie"],
) {
  const candidats = await prisma.emailManuel.findMany({
    where: {
      ecritParId: acteurId,
      entiteType,
      entiteId,
      projetId,
      // Une adresse saisie ne reprend qu'un brouillon portant déjà cette adresse et cette origine.
      ...(saisie ? { destinataireHash: saisie.empreinte, origineAdresse: saisie.origine } : {}),
      statut: "brouillon",
      objet: "",
      piecesJointes: { none: {} },
    },
    orderBy: { creeLe: "desc" },
    take: 5,
    select: SELECTION,
  });
  // Un brouillon vidé par un effacement a un corps vide, sans salutation : on ne le reprend pas.
  return candidats.find((c) => c.corpsSource.trim() !== "" && corpsSansTexte(c.corpsSource));
}

/** Crée le brouillon, ou retrouve celui de la même clé, ou le brouillon vierge de cette fiche. */
export async function ouvrirBrouillon(
  entree: EntreeOuverture,
): Promise<ResultatOuvertureBrouillon> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur, entiteType, entiteId, cleIdempotence } = entree;
  if (typeof cleIdempotence !== "string" || !FORME_CLE_IDEMPOTENCE.test(cleIdempotence)) {
    return echec("inconnu");
  }
  const fiche = await choixDeLaFiche(entiteType, entiteId);
  if (!fiche.ok) return fiche;
  const projetId = entree.projetId ?? null;
  // Une prestation ne se vise que depuis la fiche de son client ou d'un de ses contacts.
  if (projetId !== null && !estFicheClient(entiteType)) return echec("projet");
  // Toutes les adresses d'une fiche client sont celles du même client.
  if (await prestationRefusee(projetId, fiche.choix[0]?.clientId)) return echec("projet");

  const { saisie } = entree;
  const visee = (c: ChoixFiche) => !saisie || c.empreinte === saisie.empreinte;
  const blocages = await Promise.all(
    fiche.choix.map(async (c) => {
      const b = await blocageEnvoi({
        choix: c,
        clientId: c.clientId,
        entiteType,
        entiteId,
        rendu: AVANT_APERCU,
      });
      // L'origine que l'on apporte est celle qui manquait.
      return b === BLOCAGES.origineInconnue && saisie && visee(c) ? null : b;
    }),
  );
  const masques = new Set<string>();
  const destinataires: DestinataireDuComposeur[] = fiche.choix.map((c, i) => {
    const blocage = blocages[i] ?? null;
    if (blocage !== null && BLOCAGES_MASQUES.has(blocage)) {
      masques.add(c.adresseId);
      return { adresseId: c.adresseId, blocage };
    }
    return {
      adresseId: c.adresseId,
      contactId: c.contactId,
      nom: c.nomAffiche,
      email: c.adresse,
      salutation: c.salutation,
      avertissement: c.avertissement,
      origineInformation: c.origineInformation,
      blocage,
    };
  });
  const reprise = async (l: Ligne): Promise<ResultatOuvertureBrouillon> =>
    l.ecritParId === acteur.id &&
    l.entiteType === entiteType &&
    l.entiteId === entiteId &&
    l.projetId === projetId
      ? { ok: true, brouillon: await vue(l, fiche.choix, masques), destinataires }
      : // Même clé, autre auteur ou autre fiche : on ne révèle rien.
        echec("inconnu");

  const existant = await lire({ cleIdempotence });
  if (existant) return reprise(existant);

  // Présent d'abord (l'ordre vient de `resoudreDestinataires`), et jamais une personne bloquée.
  const premier = fiche.choix.find((c, i) => visee(c) && blocages[i] === null);
  if (!premier) {
    const rang = fiche.choix.findIndex(visee);
    if (rang >= 0) return echec("bloque", blocages[rang] ?? undefined);
    return echec("bloque", "Cette adresse n'est pas disponible sur la fiche : rien n'est préparé.");
  }

  const vierge = await brouillonVierge(acteur.id, entiteType, entiteId, projetId, saisie);
  // Repris seulement si sa personne est encore sur la fiche et qu'on peut lui écrire.
  const choixVierge = vierge ? choixDeLaLigne(vierge, fiche.choix) : undefined;
  if (vierge && choixVierge && blocages[fiche.choix.indexOf(choixVierge)] === null) {
    return { ok: true, brouillon: await vue(vierge, fiche.choix), destinataires };
  }

  try {
    const cree = await prisma.emailManuel.create({
      data: {
        id: randomUUID(),
        cleIdempotence,
        entiteType,
        entiteId,
        clientId: premier.clientId,
        contactId: premier.contactId,
        projetId,
        destinataireChiffre: encryptPii(premier.adresse),
        destinataireHash: premier.empreinte,
        destinataireNom: premier.nomAffiche.slice(0, 200),
        expediteurNom: env.EMAIL_MANUEL_NOM_EXPEDITEUR.slice(0, 80),
        objet: "",
        corpsSource: `${premier.salutation}\n\n`,
        tutoiement: premier.tutoiement,
        ...(saisie ? { premierContact: true, origineAdresse: saisie.origine } : {}),
        ecritParId: acteur.id,
        ecritParNom: acteur.nom.slice(0, 255),
      },
      select: SELECTION,
    });
    await journaliserGeste(prisma, "brouillon", acteur.id, cree.id);
    return { ok: true, brouillon: await vue(cree, fiche.choix), destinataires };
  } catch (e) {
    // Deux ouvertures simultanées : la seconde bute sur l'unicité de la clé ; on relit la gagnante.
    if ((e as { code?: unknown } | null)?.code === "P2002") {
      const gagnante = await lire({ cleIdempotence });
      return gagnante ? reprise(gagnante) : echec("inconnu");
    }
    throw e;
  }
}

export interface EntreeModification {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
  readonly adresseId: string;
  readonly objet: string;
  readonly corpsSource: string;
}

/** Lit un brouillon de CET auteur, encore brouillon. Sinon : `null`. */
export async function lireBrouillonDeLAuteur(acteur: ActeurBrouillon, emailManuelId: string) {
  if (!estUuid(emailManuelId) || !estUuid(acteur?.id)) return null;
  return prisma.emailManuel.findFirst({
    where: { id: emailManuelId, ecritParId: acteur.id, statut: "brouillon" },
  });
}

export type ResultatModification = { readonly ok: true; readonly brouillon: VueBrouillon } | Echec;

/** Enregistre destinataire, objet et texte. Le rendu figé précédent est périmé : il est effacé. */
export async function modifierBrouillon(entree: EntreeModification): Promise<ResultatModification> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur } = entree;
  const ligne = await lireBrouillonDeLAuteur(acteur, entree.emailManuelId);
  if (!ligne) return echec("inconnu");
  const objet = nettoyerObjet(entree.objet ?? "");
  const corps = typeof entree.corpsSource === "string" ? entree.corpsSource : "";
  if (objet.length > OBJET_MAX || corps.length > CORPS_MAX || !estUuid(entree.adresseId)) {
    return echec("invalide");
  }
  // Le destinataire se choisit parmi les adresses de CETTE fiche, et seulement elles.
  const fiche = await choixDeLaFiche(ligne.entiteType, ligne.entiteId);
  if (!fiche.ok) return fiche;
  const choix = fiche.choix.find((c) => c.adresseId === entree.adresseId);
  if (!choix) return echec("inconnu");
  if (await prestationRefusee(ligne.projetId, choix.clientId)) return echec("projet");
  // L'origine saisie (F8) reste attachée à SA personne : la ligne ne change pas de destinataire.
  const autrePersonne =
    choix.contactId !== ligne.contactId ||
    (choix.empreinte !== ligne.destinataireHash &&
      !memeNomRenseigne(choix.nomAffiche, ligne.destinataireNom));
  if (ligne.origineAdresse && autrePersonne) {
    return echec(
      "invalide",
      "Ce brouillon est le premier message à une personne : pour écrire à quelqu'un d'autre, partez de son contact.",
    );
  }
  // Lu AVANT d'écrire : aucune nouvelle copie des données d'une personne bloquée.
  const blocage = await blocageEnvoi({
    choix,
    clientId: choix.clientId,
    entiteType: ligne.entiteType,
    entiteId: ligne.entiteId,
    rendu: AVANT_APERCU,
  });
  if (blocage !== null) return echec("bloque", blocage);

  const resultat = await prisma.$transaction(async (tx): Promise<Echec | null> => {
    const v = await lireEmailVerrouille(tx, ligne.id);
    if (!v || v.ecrit_par_id !== acteur.id) return echec("inconnu");
    if (brouillonNeutralise(v)) return echec("neutralise");
    // `statut: "brouillon"` dans la condition : un e-mail parti entre-temps n'est jamais réécrit.
    const n = await tx.emailManuel.updateMany({
      where: { id: ligne.id, ecritParId: acteur.id, statut: "brouillon" },
      data: {
        clientId: choix.clientId,
        contactId: choix.contactId,
        destinataireChiffre: encryptPii(choix.adresse),
        destinataireHash: choix.empreinte,
        // Figé avec l'origine : c'est lui qui dit à QUI elle appartient.
        ...(ligne.origineAdresse ? {} : { destinataireNom: choix.nomAffiche.slice(0, 200) }),
        objet,
        corpsSource: corps,
        tutoiement: choix.tutoiement,
        // Le bloc du premier contact suit la personne : l'aperçu le recalcule.
        ...(choix.contactId === ligne.contactId ? {} : { premierContact: false }),
        corpsHtml: null,
        corpsTexte: null,
        messageId: null,
        modifieLe: new Date(),
      },
    });
    if (n.count !== 1) return echec("inconnu");
    await journaliserGeste(tx, "modification", acteur.id, ligne.id, { exiger: true });
    return null;
  }, OPTIONS_TRANSACTION);
  if (resultat) return resultat;
  const maj = await lire({ id: ligne.id });
  if (!maj) return echec("inconnu");
  return { ok: true, brouillon: await vue(maj, fiche.choix) };
}
