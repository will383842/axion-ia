// LA FICHE D'UNE PERSONNE — lecture.
//
// ── Le problème ───────────────────────────────────────────────────────────
// Une même personne laisse plusieurs traces : un premier contact sur le
// tunnel, un dossier apporteur, une candidature à une offre, un message par le
// formulaire de contact, un appel réservé. Chacune vit dans son écran, et rien
// ne dit qu'elles appartiennent au même humain. On rapproche à l'œil, ou pas.
//
// ── Le parti pris — RAPPROCHER, JAMAIS FUSIONNER ──────────────────────────
// Cette fiche montre côte à côte « a candidaté en mars » et « est apporteur
// depuis juin ». Elle ne fait pas de ces deux choses une seule.
//
// 🔴 Ce n'est pas une précaution d'architecture, c'est une contrainte de droit.
// La boîte recrutement impose un vocabulaire de SÉLECTION — `shortlisted`,
// `rejected`, `hired`, et des motifs comme `competences_insuffisantes`. Écrire
// ces mots sur un apporteur d'affaires, c'est écrire dans la base la preuve
// d'un lien de subordination (`docs/partners/ANTI-REQUALIFICATION.md`). Elle
// porte en outre une alerte quotidienne sur les dossiers qui n'ont pas bougé —
// exactement la « relance de dormance » que l'audit a jugée fautive.
//
// ⛔ TROIS INTERDITS, et ils ne sont pas négociables :
//    · pas de statut commun aux deux mondes ;
//    · pas de file de traitement commune ;
//    · pas d'alerte de dormance commune.
// Cette fiche est une VUE. Elle n'écrit rien, ne décide rien, ne classe rien.
//
// ── Pourquoi aucune table « personne » ────────────────────────────────────
// La clé existe déjà : `hashEmailForLookup(email)`, posée sur
// `Submission.contactEmailHash` et `JobApplication.emailHash`, et c'est la même
// valeur que la `person_key` du CRM (`server/crm-sync/index.ts`). Une table
// créerait une troisième vérité à tenir synchronisée avec les deux autres.
//
// ── Ce module n'est PAS `"use server"` ────────────────────────────────────
// Chaque export d'un module `"use server"` devient un point d'entrée réseau.
// Une lecture nue qui y vivrait serait appelable de l'extérieur, et la garde de
// rôle de la page ne la protégerait pas. Même doctrine que
// `admin-job-applications/reads.ts`.

import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { normaliserAdresses } from "@/features/admin-emails/emails-de-la-personne";
import { estApporteur as estDetailsApporteur } from "@/lib/commercial-application/est-apporteur";

/** Les deux mondes, tenus séparés jusque dans le type. */
export type MondeTrace = "apporteur" | "emploi" | "autre";

export interface TracePersonne {
  id: string;
  monde: MondeTrace;
  /** Ce que la trace EST, dans le vocabulaire de SON monde. Jamais traduit. */
  intitule: string;
  /** Précision libre : étape, offre visée, sujet du message. */
  detail: string | null;
  quand: Date;
  /** Où l'ouvrir dans la console, relatif au préfixe admin. */
  chemin: string;
}

export interface FichePersonne {
  empreinte: string;
  /** Le nom le plus récemment donné. Les gens changent d'orthographe. */
  nom: string | null;
  traces: TracePersonne[];
  /** Combien de traces dans chaque monde — l'information de tête. */
  compte: Record<MondeTrace, number>;
  /** Vrai si la personne existe des DEUX côtés : le cas qui justifie la fiche. */
  desDeuxCotes: boolean;
  /**
   * TOUTES les adresses connues de la personne, déchiffrées et normalisées.
   *
   * 🔑 C'est par ADRESSE que se relit son journal d'e-mails (`EmailLog.recipient`
   * est en clair, `citext`) — et pas par entité : l'e-mail « apporteur-issue-retenu »
   * part sur la clé de sa candidature, pas sur celle de son dossier. Les colonnes
   * d'identité, elles, sont chiffrées à IV aléatoire : il faut donc les DÉCHIFFRER
   * avant de bâtir la liste, sans quoi la comparaison ne rendrait jamais rien et la
   * fiche paraîtrait simplement muette.
   *
   * Une personne peut en avoir plusieurs, et elles restent toutes vivantes : le
   * tunnel a enregistré `Submission.contactEmail`, puis le dossier a pris
   * `JobApplication.email` ; un changement d'adresse en cours de route laisse les
   * deux. N'en garder qu'une reproduirait le défaut d'origine — un écran qui dit
   * « 0 » alors que le courrier est parti.
   *
   * Liste VIDE quand aucune adresse n'est relisible : l'appelant ne doit alors
   * rien interroger, surtout pas le journal entier.
   *
   * ⚠️ Bornée aux traces que cette fiche lit (50 par monde, les plus récentes) :
   * une adresse abandonnée au-delà de cette fenêtre n'y est pas. C'est la limite
   * de l'écran, pas un choix de lecture — et elle est dite ici plutôt que de
   * laisser croire à une exhaustivité qu'aucune requête ne peut tenir.
   */
  adresses: string[];
  /**
   * Les DEMANDES ordinaires de la personne (formulaire de contact, devis…), de la plus récente à la
   * plus ancienne : celles dont le fil d'échanges se lit (lot L6). Jamais un dossier apporteur : la
   * fiche apporteur a son propre écran et le fil n'y est pas monté.
   */
  submissionIds: string[];
  /** Le téléphone de sa demande ordinaire la plus récente (à ne montrer qu'à qui voit les coordonnées). */
  telephone: string | null;
  /** La fiche client liée à sa demande la plus récente (`Submission.ficheClientId`). */
  ficheClientId: string | null;
  /** L'adresse de sa demande ordinaire la plus récente, déchiffrée : sert à retrouver sa fiche client. */
  adresseDemande: string | null;
}

function dechiffrer(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    const clair = decryptPii(v);
    return typeof clair === "string" && clair.length > 0 ? clair : null;
  } catch {
    return null;
  }
}

/** Le premier numéro lisible, déchiffré ; le texte « clé manquante » est écarté. */
function premierNumeroLisible(valeurs: Array<string | null | undefined>): string | null {
  for (const v of valeurs) {
    const clair = dechiffrer(v);
    if (clair !== null && clair !== PII_DECRYPT_PLACEHOLDER) return clair;
  }
  return null;
}

/**
 * Une adresse relue — et REJETÉE si ce n'en est pas une.
 *
 * ⚠️ `decryptPii` ne lève pas quand la clé manque : il rend
 * `PII_DECRYPT_PLACEHOLDER`, « [encrypted — key missing] ». Sans ce filtre, ce
 * texte entrerait dans la liste des adresses : il s'afficherait comme si c'était
 * celle de la personne, et partirait dans un `recipient IN (…)` qui ne peut rien
 * trouver. Une adresse qu'on ne sait pas relire est une adresse qu'on n'a pas.
 */
function adresseDechiffree(v: string | null | undefined): string | null {
  const clair = dechiffrer(v);
  return clair !== null && isDecryptedEmailUsable(clair) ? clair : null;
}

/**
 * Rassemble ce que le site sait d'une personne, par son empreinte d'e-mail.
 *
 * 🔑 Par EMPREINTE, jamais par adresse : les colonnes d'identité sont chiffrées
 * avec un IV aléatoire, aucune égalité SQL n'y est possible. Une recherche en
 * clair ne rendrait JAMAIS rien — et la fiche paraîtrait simplement vide, sans
 * la moindre erreur.
 *
 * @param voitCandidatsApporteurs `peutOuvrirRubriqueApporteurs(role)`. Faux : aucune trace
 *   apporteur, et ni le nom ni l'adresse n'en viennent. Absent = faux, le seul défaut sûr.
 */
export async function lireFichePersonne(
  empreinte: string,
  voitCandidatsApporteurs = false,
): Promise<FichePersonne> {
  const vide: FichePersonne = {
    empreinte,
    nom: null,
    traces: [],
    compte: { apporteur: 0, emploi: 0, autre: 0 },
    desDeuxCotes: false,
    adresses: [],
    submissionIds: [],
    telephone: null,
    ficheClientId: null,
    adresseDemande: null,
  };
  if (!empreinte || !/^[0-9a-f]{64}$/i.test(empreinte)) return vide;

  const [lues, candidatures, participations] = await Promise.all([
    prisma.submission.findMany({
      where: { contactEmailHash: empreinte },
      select: {
        id: true,
        type: true,
        details: true,
        submittedAt: true,
        contactName: true,
        contactPhone: true,
        ficheClientId: true,
        // CHIFFRÉE (`encryptPii`) : lue ici pour être déchiffrée, jamais comparée.
        contactEmail: true,
      },
      orderBy: { submittedAt: "desc" },
      take: 50,
    }),
    prisma.jobApplication.findMany({
      where: { emailHash: empreinte },
      select: {
        id: true,
        status: true,
        submittedAt: true,
        firstName: true,
        lastName: true,
        offerTitleSnap: true,
        // CHIFFRÉE elle aussi (IV aléatoire) — même raison.
        email: true,
      },
      orderBy: { submittedAt: "desc" },
      take: 50,
    }),
    // 2026-09-29 (chantier visio, PR 4) — ses RENDEZ-VOUS du dossier client,
    // par la même empreinte. Date et titre SEULEMENT : ce qui s'y est dit reste
    // dans le dossier, réservé aux administrateurs (décision A2).
    prisma.rencontreParticipant.findMany({
      where: { emailHash: empreinte, role: { not: "axion" } },
      select: { rencontreId: true },
      take: 50,
    }),
  ]);
  const submissions = voitCandidatsApporteurs
    ? lues
    : lues.filter((s) => !estDetailsApporteur(s.details));
  const rencontres =
    participations.length > 0
      ? await prisma.rencontre.findMany({
          where: { id: { in: [...new Set(participations.map((p) => p.rencontreId))] } },
          select: { id: true, titre: true, debutPrevu: true, createdAt: true },
        })
      : [];

  const traces: TracePersonne[] = [];
  const demandes: typeof submissions = [];
  let nom: string | null = null;

  for (const s of submissions) {
    const d = s.details as {
      unifiedType?: string;
      subType?: string;
      etape?: string;
      origine?: string;
    } | null;
    // ⛔ `unifiedType === "recrutement"` NE SUFFIT PAS, et le croire fait de
    // cette vue l'écran de fusion qu'elle interdit. Cette valeur est aussi
    // l'une des rubriques du formulaire de contact public : `unified-contact`
    // écrit `unifiedType: data.type`, et « recrutement » y est un choix offert
    // au visiteur. Un « je cherche un poste » posté depuis /contact produirait
    // donc un « Dossier apporteur » et un lien vers la file commerciale.
    //
    // Le discriminant réel est `details.subType`, écrit par les quatre
    // producteurs du monde apporteur (`commercial-application/*-actions.ts`) et
    // jamais posé par le formulaire public. C'est déjà le filtre de la file
    // commerciale de la console (`admin-job-applications/actions.ts`) : cette
    // vue lit donc la MÊME population, sans redéfinir la sienne. Les quatre
    // producteurs écrivent les DEUX clés : on exige les deux — par le
    // prédicat UNIQUE (2026-09-19), celui de la liste et de la fiche.
    const estApporteur = estDetailsApporteur(d);
    nom ??= dechiffrer(s.contactName);
    if (!estApporteur) demandes.push(s);
    traces.push({
      id: s.id,
      monde: estApporteur ? "apporteur" : "autre",
      // Vocabulaire du monde apporteur : « premier contact », « dossier ».
      // Jamais « candidature », jamais un statut de sélection.
      intitule: estApporteur
        ? d?.etape === "premier-contact"
          ? "Premier contact apporteur"
          : "Candidature apporteur"
        : "Message reçu",
      detail: d?.origine ?? null,
      quand: s.submittedAt,
      chemin: estApporteur ? `contacts/commercial/${s.id}` : `contacts/messages/${s.id}`,
    });
  }

  for (const c of candidatures) {
    nom ??=
      [dechiffrer(c.firstName), dechiffrer(c.lastName)].filter(Boolean).join(" ").trim() || null;
    traces.push({
      id: c.id,
      monde: "emploi",
      // Vocabulaire du monde emploi, et il RESTE de ce côté : ce statut ne doit
      // jamais s'appliquer, ni même s'afficher, sur une trace apporteur.
      intitule: "Candidature à une offre",
      detail: c.offerTitleSnap ?? null,
      quand: c.submittedAt,
      chemin: `contacts/candidatures/${c.id}`,
    });
  }

  for (const r of rencontres) {
    traces.push({
      id: r.id,
      monde: "autre",
      // Un rendez-vous client : ni monde apporteur, ni monde emploi.
      intitule: "Rendez-vous",
      detail: r.titre,
      quand: r.debutPrevu ?? r.createdAt,
      chemin: `rendez-vous/rencontres/${r.id}`,
    });
  }

  traces.sort((a, b) => b.quand.getTime() - a.quand.getTime());

  const compte: Record<MondeTrace, number> = { apporteur: 0, emploi: 0, autre: 0 };
  for (const t of traces) compte[t.monde] += 1;

  // Les adresses de la personne : celles de ses messages reçus, puis celles de
  // ses candidatures à une offre. Les rendez-vous n'en portent aucune (seule
  // leur empreinte est enregistrée) : il n'y a rien de plus à lire de ce côté.
  // `normaliserAdresses` (le SSOT) met en minuscules, dédoublonne et écarte les
  // vides — sans lui, deux écritures de la même adresse feraient deux adresses.
  const adresses = normaliserAdresses([
    ...submissions.map((s) => adresseDechiffree(s.contactEmail)),
    ...candidatures.map((c) => adresseDechiffree(c.email)),
  ]);

  return {
    empreinte,
    nom,
    traces,
    compte,
    desDeuxCotes: compte.apporteur > 0 && compte.emploi > 0,
    adresses,
    submissionIds: demandes.map((s) => s.id),
    // Chiffré en base (`encryptPii`) : relu ici, jamais rendu tel quel. Le texte de remplacement
    // « clé manquante » n'est pas un numéro : il est écarté, et on passe à la demande suivante.
    telephone: premierNumeroLisible(demandes.map((s) => s.contactPhone)),
    ficheClientId: demandes[0]?.ficheClientId ?? null,
    // De la plus récente à la plus ancienne (`submittedAt desc`) : la première adresse lisible.
    adresseDemande:
      demandes.map((s) => adresseDechiffree(s.contactEmail)).find((a) => a !== null) ?? null,
  };
}
