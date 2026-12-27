/**
 * Le contact de facturation d'une fiche — SEULE fonction qui écrit
 * `Client.contactNom`, `contactEmail`, `contactTelephone` et `contactFonction`
 * (chantier visio, plan PA-1, ADR 0053).
 *
 * ## Pourquoi une seule porte
 *
 * Depuis le dossier client, une personne est un `ClientContact` (avec ses
 * adresses dans `ClientContactAdresse`). Les quatre colonnes `contact*` de
 * `clients` restent lues partout — devis, factures, relances, lien de
 * signature — et deviennent la COPIE du contact de facturation. Deux écrivains
 * produiraient deux vérités : la fiche enverrait le lien de signature à une
 * adresse que la liste des personnes ne connaît pas. D'où cette fonction, seule
 * autorisée à écrire ces colonnes (garde
 * `tests/unit/ci/personne-n-ecrit-contact-email-hors-de-la-fonction-unique.spec.ts`),
 * et qui écrit la personne ET la copie dans la même transaction.
 *
 * ## Contrat des champs
 *
 *   · `undefined` = ne rien changer ;
 *   · `null`      = effacer (l'adresse effacée est retirée de la personne, et l'accès à l'espace
 *     client ouvert à cette adresse se ferme, dans la même transaction : ADR 0086) ;
 *   · une valeur  = l'écrire.
 *
 * Exception, pour l'identité de salutation (civilité, prénom, nom de famille) :
 * si le nom change réellement (cf. `autreNom`), un champ non
 * transmis est remis à `null` — il appartenait à l'ancien nom. Rien n'est deviné.
 *
 * ## Qui devient le contact de facturation
 *
 *   1. la personne de la fiche qui a DÉJÀ cette adresse (une DAF connue ne se
 *      duplique pas) ;
 *   2. sinon le contact de facturation actuel, si le nom est le même (ou non
 *      transmis) : on lui ajoute l'adresse. « Le même » = `autreNom` rend faux
 *      (casse, accents, espaces, ponctuation, tirets et ordre des mots ne
 *      comptent pas : « DUPONT Anne » = « Anne Dupont »), sur tous les chemins.
 *      Avec `nomCorrige` (« Modifier la fiche »), un nom différent SANS adresse
 *      transmise est lu comme une correction : la personne actuelle est
 *      renommée, elle garde téléphone et adresses, rien n'est créé ;
 *   3. sinon une nouvelle personne, et l'ancien contact garde sa fiche de
 *      personne (il n'est plus « de facturation », il n'est pas supprimé).
 *
 * Idempotente : un second appel avec les mêmes valeurs ne crée rien.
 *
 * ## L'identité de salutation suit le nom
 *
 * Civilité, prénom et nom de famille appartiennent au NOM. Quand le nom change
 * (cf. `autreNom`), ceux de l'ancien nom ne sont pas
 * gardés : chaque champ non transmis est vidé, et la salutation retombe sur
 * « Bonjour, » plutôt que de nommer quelqu'un d'autre.
 *
 * ⚠️ Module NEUTRE (ni `server-only`, ni Next) : il reçoit sa transaction, il
 * est appelé par la porte de création, par `updateClientAction`, et par le
 * script de reprise des contacts.
 */

import type { ContactOrigine, Prisma } from "../../../../prisma/generated/client";
import {
  retirerMembresSansLeurAdresse,
  verrouillerFichePourAcces,
} from "@/features/dossier-client/couper-acces-espace-client";
import { natureAdresse } from "@/lib/email/nature-adresse";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import {
  ecrireTrace,
  ErreurTraceAdresse,
  preparerTraceRemplacement,
} from "@/server/email-manuel/trace-effacement";

/** Nom posé quand seule une adresse est connue : `ClientContact.nom` est obligatoire. */
export const NOM_A_COMPLETER = "Nom à compléter";

export interface ContactFacturationEntree {
  readonly clientId: string;
  readonly nom?: string | null;
  readonly email?: string | null;
  readonly telephone?: string | null;
  readonly fonction?: string | null;
  /** « madame » | « monsieur » (validée par l'appelant) ; jamais déduite du nom. */
  readonly civilite?: string | null;
  readonly prenom?: string | null;
  readonly nomFamille?: string | null;
  /** Origine d'une personne CRÉÉE par cet appel. Défaut : `saisie`. */
  readonly origine?: ContactOrigine;
  readonly parAdminId?: string | null;
  /**
   * Le nom transmis CORRIGE celui de la personne actuelle (écran « Modifier la
   * fiche », qui n'envoie que les champs modifiés, donc pas l'adresse). Sans
   * adresse transmise, la personne actuelle est renommée au lieu d'être
   * remplacée. Avec une adresse nouvelle, une nouvelle personne est toujours
   * créée. Défaut : `false` (porte de création, `creer-prospect`, tour de
   * France, reprise : inchangés).
   */
  readonly nomCorrige?: boolean;
}

export interface ContactFacturationResultat {
  /** La personne de facturation, ou `null` s'il n'y a rien à écrire (ni nom ni adresse). */
  readonly contactId: string | null;
  /** Une personne a été créée. */
  readonly cree: boolean;
  /** L'adresse a changé mais pas le nom du contact : à faire vérifier par l'admin. */
  readonly nomAVerifier?: true;
  /** La fiche avait une civilité, un prénom ou un nom de famille qu'elle n'a plus. */
  readonly identiteVidee?: true;
}

function texteOuNull(v: string | null | undefined): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/**
 * SEULE comparaison des noms de personne. Identiques s'ils ne diffèrent que par
 * la casse, les accents, les espaces, la ponctuation, les tirets ou l'ordre des
 * mots. Aucun mot n'est retiré (« Maria Sa » n'est pas « Maria ») : ne pas la
 * remplacer par la normalisation des raisons sociales.
 */
export function autreNom(avant: string, apres: string): boolean {
  if (avant.trim() === apres.trim()) return false;
  const cle = (x: string) =>
    x
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLocaleLowerCase("fr")
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .sort()
      .join(" ");
  const a = cle(avant);
  return a === "" || a !== cle(apres);
}

// ─────────────────────────────────────────────────────────────────────────────
// Créer ou retrouver une personne de la fiche — le SEUL chemin qui crée un
// `ClientContact` et sa première adresse (contact de facturation ET « Ajouter
// cette personne à la fiche »). Une personne sans nom s'affiche donc toujours
// « Nom à compléter », quel que soit le bouton.
// ─────────────────────────────────────────────────────────────────────────────

const PERSONNE_CHOISIE = {
  id: true,
  nom: true,
  telephone: true,
  fonction: true,
  civilite: true,
  prenom: true,
  nomFamille: true,
} as const;

export interface PersonneTrouvee {
  readonly id: string;
  readonly nom: string;
  readonly telephone: string | null;
  readonly fonction: string | null;
  readonly civilite?: string | null;
  readonly prenom?: string | null;
  readonly nomFamille?: string | null;
}

export interface PersonneACreer {
  readonly clientId: string;
  readonly nom: string | null;
  /** Adresse NORMALISÉE, ou `null`. */
  readonly email: string | null;
  readonly telephone: string | null;
  readonly fonction: string | null;
  /** Salutation des e-mails : saisies à part, jamais déduites de `nom`. */
  readonly civilite?: string | null;
  readonly prenom?: string | null;
  readonly nomFamille?: string | null;
  readonly origine: ContactOrigine;
  readonly estContactFacturation: boolean;
  readonly creeParId: string | null;
}

type TxPersonnes = Pick<Prisma.TransactionClient, "clientContact" | "clientContactAdresse">;

/**
 * La personne de CETTE fiche qui porte déjà cette adresse (empreinte), ou `null`.
 * Plan 39-4 : une adresse neutralisée (`effaceLe`) n'identifie plus personne — une personne
 * effacée qui revient avec le même e-mail est une NOUVELLE personne, jamais « Personne effacée ».
 */
async function personneParAdresse(
  tx: TxPersonnes,
  clientId: string,
  emailHash: string | null,
): Promise<PersonneTrouvee | null> {
  if (emailHash === null) return null;
  return tx.clientContact.findFirst({
    where: { clientId, adresses: { some: { emailHash, effaceLe: null } } },
    select: PERSONNE_CHOISIE,
  });
}

/**
 * Retrouve la personne de la fiche par son adresse, sinon la crée — avec son
 * adresse, et `Nom à compléter` si seul l'e-mail est connu. À appeler DANS une
 * transaction.
 */
export async function creerOuRetrouverPersonne(
  tx: TxPersonnes,
  p: PersonneACreer,
): Promise<{ personne: PersonneTrouvee; cree: boolean }> {
  const emailHash = p.email !== null ? hashEmailForLookup(p.email) : null;
  const existante = await personneParAdresse(tx, p.clientId, emailHash);
  if (existante !== null) return { personne: existante, cree: false };
  const personne = await tx.clientContact.create({
    data: {
      clientId: p.clientId,
      nom: p.nom ?? NOM_A_COMPLETER,
      fonction: p.fonction,
      telephone: p.telephone,
      ...(p.civilite ? { civilite: p.civilite } : {}),
      ...(p.prenom ? { prenom: p.prenom } : {}),
      ...(p.nomFamille ? { nomFamille: p.nomFamille } : {}),
      origine: p.origine,
      estContactFacturation: p.estContactFacturation,
      creeParId: p.creeParId,
    },
    select: PERSONNE_CHOISIE,
  });
  if (p.email !== null && emailHash !== null) {
    await tx.clientContactAdresse.create({
      data: { contactId: personne.id, email: p.email, emailHash, nature: natureAdresse(p.email) },
    });
  }
  return { personne, cree: true };
}

/**
 * Définit (ou met à jour) le contact de facturation d'une fiche, et recopie ses
 * coordonnées dans `Client.contact*`. À appeler DANS une transaction.
 */
export async function definirContactFacturation(
  tx: Prisma.TransactionClient,
  entree: ContactFacturationEntree,
): Promise<ContactFacturationResultat> {
  const nom = texteOuNull(entree.nom);
  const telephone = texteOuNull(entree.telephone);
  const fonction = texteOuNull(entree.fonction);
  // Seules « madame » et « monsieur » sont admises : toute autre valeur est écrite null.
  const civiliteBrute = texteOuNull(entree.civilite);
  const civilite =
    civiliteBrute === undefined
      ? undefined
      : civiliteBrute === "madame" || civiliteBrute === "monsieur"
        ? civiliteBrute
        : null;
  const prenom = texteOuNull(entree.prenom);
  const nomFamille = texteOuNull(entree.nomFamille);
  const identite = {
    ...(civilite !== undefined ? { civilite } : {}),
    ...(prenom !== undefined ? { prenom } : {}),
    ...(nomFamille !== undefined ? { nomFamille } : {}),
  };
  const emailBrut = texteOuNull(entree.email);
  const email = typeof emailBrut === "string" ? normalizeEmail(emailBrut) : emailBrut;
  const emailHash = typeof email === "string" ? hashEmailForLookup(email) : null;

  // Une adresse va être retirée : la fiche se verrouille d'abord, avant les personnes (ADR 0086).
  if (email === null) await verrouillerFichePourAcces(tx, entree.clientId);

  const fiche = await tx.client.findUnique({
    where: { id: entree.clientId },
    select: {
      contactNom: true,
      contactEmail: true,
      contactTelephone: true,
      contactFonction: true,
      contactCivilite: true,
      contactPrenom: true,
      contactNomFamille: true,
    },
  });
  if (fiche === null) throw new Error("contact de facturation : fiche client introuvable");

  const emailChange =
    typeof email === "string" &&
    !!fiche.contactEmail &&
    email !== normalizeEmail(fiche.contactEmail);
  const signalement = (nomApres: string | null): { nomAVerifier?: true } =>
    emailChange && fiche.contactNom && nomApres && !autreNom(fiche.contactNom, nomApres)
      ? { nomAVerifier: true }
      : {};

  const actuel = await tx.clientContact.findFirst({
    where: { clientId: entree.clientId, estContactFacturation: true },
    select: PERSONNE_CHOISIE,
  });

  // 1. La personne qui porte déjà cette adresse sur CETTE fiche.
  const parAdresse = await personneParAdresse(tx, entree.clientId, emailHash);

  // Plan 39-4 : le contact actuel dont l'adresse (même empreinte) est neutralisée est une
  // personne EFFACÉE : on ne lui repose pas l'adresse, la nouvelle personne est créée (autre
  // `contactId`, donc aucune collision avec `@@unique([contactId, emailHash])`, rien n'est supprimé).
  const actuelEfface =
    actuel !== null &&
    emailHash !== null &&
    (await tx.clientContactAdresse.findFirst({
      where: { contactId: actuel.id, emailHash, effaceLe: { not: null } },
      select: { id: true },
    })) !== null;

  // 2. Le contact actuel, si c'est la même personne (ou si le nom n'est pas transmis).
  const actuelConvient =
    actuel !== null &&
    !actuelEfface &&
    (nom === undefined ||
      nom === null ||
      actuel.nom === NOM_A_COMPLETER ||
      !autreNom(actuel.nom, nom));
  // Correction de nom sans adresse : la même personne, renommée (chemin de mise à jour).
  const correction =
    entree.nomCorrige === true &&
    parAdresse === null &&
    actuel !== null &&
    (email === undefined || email === null);
  let cible = parAdresse ?? (actuelConvient || correction ? actuel : null);

  // Rien à écrire : ni personne connue, ni nom, ni adresse.
  const nomACreer = typeof nom === "string" ? nom : (fiche.contactNom ?? null);
  const adresseACreer = typeof email === "string" ? email : null;
  if (cible === null && nomACreer === null && adresseACreer === null) {
    // Aucune personne à créer (fiche d'avant le dossier client, pas encore
    // reprise) : on applique quand même ce qui est demandé sur la copie —
    // effacer une adresse fautive doit toujours être possible.
    const copie = {
      ...(email !== undefined ? { contactEmail: email } : {}),
      ...(nom === null ? { contactNom: null } : {}),
      ...(telephone !== undefined ? { contactTelephone: telephone } : {}),
      ...(fonction !== undefined ? { contactFonction: fonction } : {}),
      ...(civilite !== undefined ? { contactCivilite: civilite } : {}),
      ...(prenom !== undefined ? { contactPrenom: prenom } : {}),
      ...(nomFamille !== undefined ? { contactNomFamille: nomFamille } : {}),
    };
    if (Object.keys(copie).length > 0) {
      await tx.client.update({ where: { id: entree.clientId }, data: copie });
    }
    return { contactId: null, cree: false };
  }

  // Un seul contact de facturation par fiche (index partiel) : on retire
  // d'abord la marque de l'ancien, AVANT de la poser sur le nouveau.
  if (actuel !== null && (cible === null || cible.id !== actuel.id)) {
    await tx.clientContact.update({
      where: { id: actuel.id },
      data: { estContactFacturation: false },
    });
  }

  let cree = false;
  if (cible === null) {
    // Personne n'a cette adresse sur la fiche (étape 1) : création, par le
    // chemin unique — l'adresse est posée avec elle.
    ({ personne: cible, cree } = await creerOuRetrouverPersonne(tx, {
      clientId: entree.clientId,
      nom: nomACreer,
      email: adresseACreer,
      // Première personne de la fiche : elle hérite des coordonnées déjà
      // saisies sur la fiche. Une personne qui en REMPLACE une autre n'hérite
      // de rien (la fonction de l'ancienne DAF n'est pas celle du nouveau).
      fonction: fonction !== undefined ? fonction : actuel === null ? fiche.contactFonction : null,
      telephone:
        telephone !== undefined ? telephone : actuel === null ? fiche.contactTelephone : null,
      origine: entree.origine ?? "saisie",
      estContactFacturation: true,
      creeParId: entree.parAdminId ?? null,
    }));
    // La personne créée par le chemin unique : on y pose l'identité de salutation.
    // Première personne de la fiche : pour chaque champ non transmis, elle reprend
    // celui de la fiche (comme `fonction` et `telephone`). Une personne qui en
    // REMPLACE une autre n'hérite jamais de l'identité de l'ancienne, ni une
    // personne dont le nom diffère de celui que porte la fiche.
    const reprise =
      actuel === null &&
      !(
        typeof nom === "string" &&
        typeof fiche.contactNom === "string" &&
        autreNom(fiche.contactNom, nom)
      );
    const identiteCreation = {
      civilite:
        civilite !== undefined ? civilite : reprise ? (fiche.contactCivilite ?? null) : null,
      prenom: prenom !== undefined ? prenom : reprise ? (fiche.contactPrenom ?? null) : null,
      nomFamille:
        nomFamille !== undefined ? nomFamille : reprise ? (fiche.contactNomFamille ?? null) : null,
    };
    if (
      identiteCreation.civilite !== null ||
      identiteCreation.prenom !== null ||
      identiteCreation.nomFamille !== null
    ) {
      cible = await tx.clientContact.update({
        where: { id: cible.id },
        data: identiteCreation,
        select: PERSONNE_CHOISIE,
      });
    }
  } else {
    // Un nom réellement remplacé emporte l'identité de salutation de l'ancien.
    // Nommer une personne encore sans nom ne remplace rien.
    const identitePerimee =
      typeof nom === "string" && cible.nom !== NOM_A_COMPLETER && autreNom(cible.nom, nom);
    cible = await tx.clientContact.update({
      where: { id: cible.id },
      data: {
        estContactFacturation: true,
        ...(typeof nom === "string" && nom !== cible.nom ? { nom } : {}),
        ...(telephone !== undefined ? { telephone } : {}),
        ...(fonction !== undefined ? { fonction } : {}),
        ...(identitePerimee ? { civilite: null, prenom: null, nomFamille: null } : {}),
        ...identite,
      },
      select: PERSONNE_CHOISIE,
    });
  }
  // L'adresse : ajoutée si elle manque, retirée si on l'efface.
  if (typeof email === "string" && emailHash !== null) {
    const connue = await tx.clientContactAdresse.findFirst({
      // Une ligne neutralisée n'est pas « connue » (plan 39-4). `cible` n'est jamais la personne
      // effacée de cette empreinte (cf. `actuelEfface`) : pas de collision d'unicité.
      where: { contactId: cible.id, emailHash, effaceLe: null },
      select: { id: true },
    });
    if (connue === null) {
      await tx.clientContactAdresse.create({
        data: { contactId: cible.id, email, emailHash, nature: natureAdresse(email) },
      });
    }
  } else if (email === null && fiche.contactEmail) {
    const ancienne = hashEmailForLookup(fiche.contactEmail);
    if (ancienne !== null) {
      const retiree = { contactId: cible.id, emailHash: ancienne };
      // La ligne va disparaître : la trace d'abord, seulement si la personne est déjà interdite.
      if (await tx.clientContactAdresse.findFirst({ where: retiree, select: { id: true } })) {
        const trace = await preparerTraceRemplacement(
          { adresses: [fiche.contactEmail], contactId: cible.id },
          "contact_adresse",
          cible.id,
        );
        try {
          await ecrireTrace(tx, trace);
        } catch {
          throw new ErreurTraceAdresse();
        }
      }
      await tx.clientContactAdresse.deleteMany({ where: retiree });
      await retirerMembresSansLeurAdresse(tx, entree.clientId, entree.parAdminId);
    }
  }

  // La copie sur la fiche, écrite depuis la personne : jamais l'inverse.
  await tx.client.update({
    where: { id: entree.clientId },
    data: {
      contactNom: cible.nom === NOM_A_COMPLETER ? null : cible.nom,
      contactTelephone: cible.telephone,
      contactFonction: cible.fonction,
      contactCivilite: cible.civilite ?? null,
      contactPrenom: cible.prenom ?? null,
      contactNomFamille: cible.nomFamille ?? null,
      ...(email !== undefined ? { contactEmail: email } : {}),
    },
  });

  const identiteVidee =
    (!!fiche.contactCivilite && !cible.civilite) ||
    (!!fiche.contactPrenom && !cible.prenom) ||
    (!!fiche.contactNomFamille && !cible.nomFamille);

  return {
    contactId: cible.id,
    cree,
    ...(identiteVidee ? { identiteVidee: true as const } : {}),
    ...signalement(cible.nom === NOM_A_COMPLETER ? null : cible.nom),
  };
}
