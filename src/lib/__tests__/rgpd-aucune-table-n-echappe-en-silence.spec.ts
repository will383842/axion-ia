/**
 * CLIQUET — aucune table portant une adresse ne peut échapper au RGPD en silence.
 *
 * ## Pourquoi ce fichier existe : TROIS FOIS LE MÊME DÉFAUT
 *
 * La route d'effacement (art. 17) et celle d'export (art. 15) énumèrent toutes
 * deux ce qu'elles font et ce qu'elles excluent. Trois fois, une table portant
 * les données d'une personne a manqué aux DEUX listes :
 *
 *   · `D5-5-03` (2026-08-20) — les **candidatures** : CV, photo, téléphone. Le
 *     courriel de confirmation énumérait ce qui avait été effacé. Le commentaire
 *     écrit alors dit tout : « une liste qui se donne pour exhaustive et qui omet
 *     le CV est pire qu'une absence de liste ».
 *   · `D5-5-01` (2026-08-24) — **`email_logs`** : l'adresse en clair survivait à
 *     la demande d'effacement, pendant que la réponse affirmait « vos données
 *     identifiantes ont été effacées ».
 *   · `D5-5-02` (2026-08-24) — **`email_outbox`** : l'adresse ET la charge utile
 *     complète du message — nom, formation, dates, liens personnels.
 *
 * 🔑 Le défaut n'est jamais « on a oublié une table ». C'est qu'une liste
 * **présentée comme exhaustive** puisse être fausse sans que rien ne rougisse.
 * Corriger les trois cas sans garder la classe garantit un quatrième.
 *
 * ## 🔴 2026-08-24 — CE CLIQUET S'EST TROMPÉ DANS LES DEUX SENS
 *
 * Il comptait **trois tables qui n'existent pas**, et en ignorait une qui porte
 * de la donnée personnelle. Son motif testait le PREMIER MOT de chaque ligne
 * sans jamais regarder le TYPE :
 *
 *   · `recipient   DocumentRecipient @relation(...)` — un champ de RELATION.
 *     Deux tables comptées à tort (`RessourcesMagicLink`,
 *     `RessourceTelechargement`), qui ne portent aucune adresse.
 *   · `destinataire  FactureFormationDestinataire` — un ENUM à quatre valeurs
 *     (`entreprise | opco | stagiaire | france_travail`). Une de plus.
 *
 * Trois des douze entrées « à instruire » étaient donc des fantômes : elles
 * gonflaient la dette d'un quart et envoyaient le prochain lecteur instruire du
 * vide. C'est la RÉCIDIVE de ce que ce fichier documente lui-même à propos
 * d'`EmargementToken`, deux paragraphes plus bas — j'avais écrit
 * l'avertissement et refait la faute.
 *
 * Le remède ne pouvait pas être une liste d'exclusions écrite à la main : ce
 * dépôt a déjà payé deux fois qu'une liste en dur prenne du retard. La
 * détection est donc **dérivée du schéma** (`TYPES_NON_TEXTE`).
 *
 * ⚠️ ET L'ERREUR INVERSE RESTE : `FactureFormation` porte `destinataireNom` et
 * `destinataireAdresse` — nom et adresse postale en clair — que ce motif ne
 * verra JAMAIS. Le périmètre de ce cliquet est l'ADRESSE E-MAIL, rien d'autre.
 * La facture est couverte par une exception déclarée dans la route (obligation
 * comptable), mais **aucun inventaire ne couvre aujourd'hui les colonnes de nom
 * et d'adresse postale**. C'est une lacune nommée, pas une lacune traitée.
 *
 * ## Ce que ce cliquet fait, et ce qu'il NE fait PAS
 *
 * Il fige l'inventaire des modèles Prisma portant une colonne d'adresse en clair,
 * et exige que chacun porte un STATUT explicite. Un vingt-septième modèle ne peut
 * plus apparaître sans que son auteur réponde à la question.
 *
 * ⚠️ IL NE PRÉTEND PAS QUE LES 26 SONT CONFORMES. Huit sont traités par la chaîne
 * d'effacement, mesurés. Les autres portent `a-instruire` — ce qui veut dire
 * **non vérifié**, pas « sans objet ». Un inventaire faux serait pire qu'une
 * absence d'inventaire : ces entrées disent honnêtement ce qu'on ignore, et elles
 * se comptent.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COLONNES_SCELLEES_DOCUMENT } from "@/server/qualiopi/documents/signature/document-reconstruction";

const SCHEMA = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

/**
 * Les noms de colonnes qui portent une adresse **en clair**. Les colonnes
 * `...Sha256` en sont exclues : une empreinte n'identifie personne, et c'est
 * précisément le traitement qu'on applique quand on doit conserver la preuve.
 */
// 🔴 `inviteeEmail` AJOUTÉ LE 2026-08-28, et c'est tout ce qu'il fallait.
//
// Ce motif est ANCRÉ. `calendly_events.invitee_email` — nom, adresse en clair et
// indexée, téléphone, réponses libres de chaque prospect — n'y correspondait
// pas. La garde tournait, passait, et n'avait JAMAIS examiné cette table. Un
// fichier qui s'appelle « aucune table n'échappe en silence » et qui reste vert
// parce qu'il ne regarde pas est le pire état possible d'un garde-fou.
//
// ⚠️ ON AJOUTE UNE ALTERNATIVE, ON N'ÉLARGIT PAS LE MOTIF. Passer à `/email$/i`
// ferait entrer sept tables d'un coup sous un plafond `a-instruire ≤ 0`, et
// fabriquerait un faux positif (`ProspectionCompany.hasEmail`, un Boolean, que
// `TYPES_NON_TEXTE` ne connaît pas). C'est la récidive exacte des « trois
// fantômes » du 2026-08-24. Mesuré avant d'écrire cette ligne : l'ajout ciblé
// fait passer l'inventaire de 21 à 22 modèles, et le seul delta est
// `CalendlyEvent`.
const COLONNE_ADRESSE =
  /^(email|recipient|contactEmail|inviteeEmail|signataireEmail|destinataire|destinataireEmail)$/i;

type Statut =
  /** Effacé ou anonymisé par la chaîne art. 17 — vérifié. */
  | "traite"
  /** Conservé pour un motif déclaré dans la route — vérifié. */
  | "exception-declaree"
  /** ⚠️ NON VÉRIFIÉ. Ni confirmé traité, ni confirmé exempté. */
  | "a-instruire";

const INVENTAIRE: ReadonlyArray<{ modele: string; statut: Statut; note: string }> = [
  // ── Traités par la chaîne d'effacement, mesuré le 2026-08-24 ───────────────
  {
    modele: "Submission",
    statut: "traite",
    note: "anonymisation in-place (`eraseSubmissionsForEmail`).",
  },
  {
    modele: "CalendlyEvent",
    statut: "traite",
    note:
      "anonymisation in-place (`eraseCalendlyEventsForEmail`) : coordonnees, lieu, " +
      "notes, provenance et liens d annulation neutralises, charge brute ecrasee. " +
      "La ligne survit parce que la supprimer la ferait RECREER par le sondage " +
      "Calendly, avec les donnees en clair.",
  },
  {
    modele: "NewsletterSubscriber",
    statut: "traite",
    note: "suppression (`eraseNewsletterForEmail`).",
  },
  {
    // Lot L2 (2026-09-24) — la demande du guide IA porte l'adresse (il faut
    // pouvoir renvoyer le guide). Supprimée avec l'abonné par la même fonction.
    modele: "GuideRequest",
    statut: "traite",
    note: "suppression (`eraseNewsletterForEmail`, par adresse ET empreinte).",
  },
  { modele: "ChatEscalation", statut: "traite", note: "anonymisation (`eraseChatDataForEmail`)." },
  {
    modele: "JobApplication",
    statut: "traite",
    note: "effacement (`effacerCandidaturesPour`) — `D5-5-03`.",
  },
  {
    modele: "EmailLog",
    statut: "traite",
    note: "adresse PSEUDONYMISÉE, ligne conservée comme preuve Qualiopi — `D5-5-01`.",
  },
  { modele: "EmailOutbox", statut: "traite", note: "SUPPRIMÉ, charge utile comprise — `D5-5-02`." },
  {
    // Chantier visio (2026-09-29) — les adresses d'une personne du dossier
    // client. Plan 39-4 : NEUTRALISÉES (jamais supprimées) EN DERNIER par `effacerCibleParAdresses`,
    // après que ses paroles, ses faits et son nom ont été effacés : si
    // l'effacement échouait en cours de route, une nouvelle demande la
    // retrouverait encore par elles.
    modele: "ClientContactAdresse",
    statut: "traite",
    note: "NEUTRALISÉES (`effacerCibleParAdresses`, plan 39-4), après le reste du dossier de la personne.",
  },
  {
    // Réseau d'apporteurs (2026-10-05) — l'adresse est CHIFFRÉE (`encryptPii`) et porte une
    // empreinte de recherche ; `eraseReseauApporteurForEmail` efface l'apporteur, ou, si le
    // contrat est contresigné ou des commissions existent, conserve l'identité (obligation
    // légale) en supprimant pièces, téléphone et notes.
    modele: "ApporteurReseau",
    statut: "traite",
    note: "effacement ou conservation légale motivée (`eraseReseauApporteurForEmail`).",
  },

  {
    // Questionnaire de pré-audit (2026-10-24) — l'adresse à qui Will a envoyé le lien est
    // CHIFFRÉE (`destinataire`) avec une empreinte de recherche. L'export art. 15 rend les
    // réponses du dirigeant (`rgpd-dossier-client.ts`) ; l'effacement supprime ses réponses et
    // met l'adresse et l'empreinte à NULL (`eraseCalendlyEventsForEmail`).
    modele: "QuestionnaireAvantAudit",
    statut: "traite",
    note: "adresse et empreinte mises à NULL, réponses du dirigeant supprimées (`eraseCalendlyEventsForEmail`).",
  },
  {
    // Lot « e-mails non rangés » (2026-12-28) — `destinataire` est une boîte de l'entreprise ; l'adresse
    // de l'expéditeur est CHIFFRÉE (`adresseChiffree`) avec une empreinte. Exportée (`emailsNonRanges`).
    modele: "EmailNonRange",
    statut: "traite",
    note: "MIS À L’ÉCART par l’empreinte (`ecarterEmailsNonRangesPour`), jamais supprimé ; une demande réservée ouverte reste, nom et adresse masqués.",
  },

  // ── Comptes internes : ce ne sont pas des personnes concernées par la route
  //    publique d'exercice des droits, mais des accès de l'organisme. ─────────
  {
    modele: "AdminUser",
    statut: "exception-declaree",
    note: "compte d'administration de l'organisme.",
  },
  {
    modele: "Trainer",
    statut: "exception-declaree",
    note: "formateur — relation contractuelle, pas un visiteur.",
  },
  { modele: "Author", statut: "exception-declaree", note: "auteur éditorial interne." },
  { modele: "EdMembre", statut: "exception-declaree", note: "membre de la console éditoriale." },
  { modele: "EdInvite", statut: "exception-declaree", note: "invitation à la console éditoriale." },

  // ── ⚠️ NON VÉRIFIÉS. Chacun porte une adresse en clair, aucun n'a été instruit.
  //    Les nommer les rend comptables ; les taire les rendrait invisibles.
  //
  //    ⚠️ `EmargementToken` a d'abord figuré ici — À TORT, et c'est le
  //    contre-témoin ci-dessous qui l'a dit. Il ne porte que
  //    `destinataireEmailSha256` : une empreinte, jamais l'adresse. C'est
  //    exactement le traitement qu'on cherche ailleurs, pas un manque. ────────
  // 🔴 2026-08-24, VÉRIFIÉ APRÈS COUP — CETTE ENTRÉE ÉTAIT FAUSSE.
  // Je l'avais classée `a-instruire` en la présentant comme « la première à
  // reprendre ». Le stagiaire a en réalité SA PROPRE chaîne RGPD, complète et
  // câblée : `qualiopi/portail/rgpd-service.ts` anonymise nom, prénom, e-mail,
  // téléphone, entreprise, fonction, handicap et consentements, pose `deletedAt`,
  // et RÉVOQUE tous les accès portail — un jeton de 90 j resterait sinon
  // exploitable sur un stagiaire « supprimé ». Un export art. 15 dédié existe
  // aussi. Appelée depuis `actions/qualiopi/appreciations.ts`.
  //
  // 🔑 Un inventaire qui déclare « non vérifié » ce qui est TRAITÉ n'est pas
  // prudent : il est faux, et il envoie le prochain lecteur refaire un travail
  // déjà fait. La prudence n'excuse pas l'inexactitude.
  {
    modele: "Trainee",
    statut: "traite",
    note: "chaîne DÉDIÉE `portail/rgpd-service.ts` : anonymisation PII + `deletedAt` + révocation des accès portail (jamais de DELETE physique — intégrité comptable). Export art. 15 dédié.",
  },
  // ── INSTRUITS le 2026-08-24. Les douze entrées ci-dessous portaient toutes
  //    `a-instruire`, c'est-à-dire « non vérifié ». Elles le sont désormais, et
  //    la réponse n'a pas été la même trois fois de suite. ────────────────────

  // ── Traités par la chaîne d'effacement ────────────────────────────────────
  {
    modele: "PodcastRequest",
    statut: "traite",
    note:
      "SUPPRIMÉ intégralement — `D5-5-04`. Le seul VRAI trou des douze : formulaire " +
      "public, aucun contrat, aucune pièce comptable, et la table n'était NI effacée " +
      "NI exemptée. Fallait en outre lui donner un `emailHash` : l'adresse est " +
      "chiffrée à IV aléatoire, la ligne était INTROUVABLE.",
  },
  {
    modele: "TourDemande",
    statut: "traite",
    note:
      "VIDÉE (jamais supprimée : ordre du propriétaire) par `anonymiserDemandesTour` — " +
      "Tour France IA, 2026-10-27. Nom, e-mail et téléphone sont chiffrés à IV aléatoire : la " +
      "ligne est retrouvée par `emailHash`, écrit à la création. Les clés de comptage par ville " +
      "deviennent opaques (propres à la ligne) et la ligne reste comptée, pour que le compteur " +
      "ne recule pas (décision D3 du plan).",
  },
  // BookingOption : entrée RETIRÉE le 2026-08-26 — le modèle a disparu du
  // schéma avec le système Booking (table vide en dev et en prod, mesuré).
  // Le cliquet ci-dessous vérifie justement qu'aucun modèle inventorié ne
  // survit à son schéma : un inventaire faux est pire qu'une absence.
  {
    modele: "DocumentSignatureToken",
    statut: "traite",
    note:
      "RÉVOQUÉ puis pseudonymisé (`eraseSignatureTokensForEmail`). Le jeton n'est pas " +
      "une preuve : `tokenHash` est l'empreinte du jeton, pas d'un tuple scellé. " +
      "Révocation d'abord — un lien vivant permettrait de resceller l'adresse dans " +
      "une signature neuve. `destinataireEmailSha256` part aussi : non salé, donc " +
      "réidentifiable par dictionnaire.",
  },

  // ── Conservés pour un motif désormais ÉCRIT dans la route ─────────────────
  //
  //    ⚠️ Les quatre suivants étaient déjà pratiqués ainsi. Aucun n'était faux ;
  //    aucun n'était DÉCLARÉ. Or une exception qu'on applique sans la dire est
  //    indiscernable d'un oubli — c'est exactement sous cette forme qu'ont vécu
  //    les quatre défauts `D5-5-01` à `D5-5-04`.
  {
    modele: "EmargementSignature",
    statut: "exception-declaree",
    note:
      "adresse SCELLÉE dans le tuple haché (`COLONNES_SCELLEES`). L'effacer rendrait " +
      "`empreinte_invalide` sur chaque feuille — soit, devant un contrôle, « pièces " +
      "modifiées après coup » sur des pièces intactes. Ce dépôt a déjà payé ce défaut " +
      "exact. Art. 17(3)(b) et (e) ; l'IMAGE du tracé, elle, est purgée.",
  },
  {
    modele: "DocumentSignature",
    statut: "exception-declaree",
    note:
      "idem — l'identité du signataire est scellée dans l'empreinte de la pièce " +
      "(`COLONNES_SCELLEES_DOCUMENT`) : `signataireEmail`, `signataireNom` et, pour le devis " +
      "à formules (V4), `declarationNom` et `declarationFonction` (la déclaration de pouvoir). " +
      "Art. 1366 du code civil, art. 17(3)(e) RGPD. Seule l'image de la signature est purgeable.",
  },
  {
    modele: "SousTraitant",
    statut: "exception-declaree",
    note:
      "dossier du signataire d'un contrat de sous-traitance : art. 17(3)(b) — pièces " +
      "exigées par la certification (indicateur 27) — et 17(3)(e), `contactFonction` " +
      "étant FIGÉE à la signature pour porter l'opposabilité du pouvoir de signer. " +
      "⚠️ Réserve : l'exception est fondée mais NON BORNÉE — `actif` est un booléen " +
      "sans date, donc les 5 ans n'ont aucun point de départ calculable.",
  },

  // ── ✅ LES TROIS DERNIÈRES ONT ÉTÉ INSTRUITES LE 2026-08-25. ─────────────
  //
  // 🔑 La clé qui a débloqué les trois d'un coup : les blocages écrits ici
  // supposaient tous une PURGE PÉRIODIQUE. Or la route d'effacement est
  // déclenchée par une DEMANDE (adresse + jeton HMAC + confirmation littérale).
  // « Aucune date de fin de relation, donc les 5 ans sont incalculables » ne
  // s'oppose qu'à un traitement automatique — et la purge automatique a été
  // écartée par le propriétaire en connaissance de cause.
  //
  // *On instruisait un obstacle qui barrait une route qu'on ne prendrait pas.*
  {
    modele: "Client",
    statut: "traite",
    note:
      "pseudonymisation du CONTACT (nom, adresse, téléphone, fonction, notes, " +
      "contexte). La personne MORALE — raison sociale, SIRET, adresse de " +
      "l'établissement — n'est pas une donnée personnelle et reste. ⚠️ SAUF si " +
      '`type === "particulier"` : la « raison sociale » est alors le nom de la ' +
      "personne, et elle est pseudonymisée. Rétention DÉCLARÉE, pas tue : une " +
      "fiche rattachée à une facture est retenue (art. L.123-22 C.com, 10 ans, " +
      "réservé par l'art. 17(3)(b)) et le compte rendu la compte à part. Le " +
      "critère est la pièce comptable ÉMISE, jamais le statut commercial — un " +
      "`perdu` facturé une fois retient, un `prospect` sans facture ne retient rien.",
  },
  {
    modele: "DocumentRecipient",
    statut: "traite",
    note:
      "pseudonymisation SANS suppression, et c'est tout l'arbitrage. Un " +
      "`deleteMany` emporterait en cascade `RessourceTelechargement`, l'accusé " +
      "de lecture qui peut valoir PREUVE DE DIFFUSION Qualiopi : détruire la " +
      "preuve d'un engagement pour honorer un droit n'est pas une sortie. Le " +
      "RGPD ne réclame pas la destruction de la ligne, il réclame que la " +
      "personne ne soit plus identifiable — l'accusé survit rattaché à " +
      "personne. Accès coupé (`actif: false`) et liens magiques révoqués AVANT " +
      "la pseudonymisation : un lien passwordless survivant rouvrirait l'espace " +
      "au nom d'une personne effacée.",
  },
  {
    modele: "CoachingSeanceSignature",
    statut: "traite",
    note:
      "pseudonymisation. L'argument du tuple scellé qui protège les autres " +
      "signatures NE S'APPLIQUE PAS ici : la table porte bien `prevHash`/" +
      "`selfHash`, mais plus aucun code ne les recalcule — mesuré le 2026-08-25, " +
      "aucune ligne de `src/` ne la lit ni ne l'écrit depuis le retrait du " +
      "module AFEST 1-to-1 le 2026-08-10, et elle compte ZÉRO ligne en " +
      "production. Une chaîne que personne ne vérifie ne prouve rien, donc ne " +
      "s'oppose pas à une demande. ⚠️ « Faut-il retirer la table du schéma » " +
      "reste ouvert : supprimer un modèle est irréversible et se décide à froid.",
  },
  {
    modele: "ProspectionHealthPractitioner",
    statut: "exception-declaree",
    note: "prospection — conservation SANS LIMITE, décision assumée du propriétaire en connaissance de l'art. 5.1.e. Ne pas rouvrir.",
  },
];

/**
 * Noms de MODÈLES et d'ENUMS du schéma — tous les types qu'une colonne peut
 * porter sans être une chaîne de caractères.
 *
 * 🔴 2026-08-24 — CE JEU N'EXISTAIT PAS, ET LA GARDE COMPTAIT TROIS FANTÔMES.
 * Voir la section « ce cliquet s'est trompé DANS LES DEUX SENS » en tête.
 */
const TYPES_NON_TEXTE: ReadonlySet<string> = new Set([
  ...[...SCHEMA.matchAll(/^model (\w+) \{/gm)].map((m) => m[1] ?? ""),
  ...[...SCHEMA.matchAll(/^enum (\w+) \{/gm)].map((m) => m[1] ?? ""),
]);

/**
 * Une ligne de modèle porte-t-elle vraiment une ADRESSE, ou seulement un nom
 * qui y ressemble ?
 *
 * Deux pièges, tous deux payés le 2026-08-24 :
 *   · `recipient   DocumentRecipient @relation(...)` — un champ de RELATION. Le
 *     nom matche, la ligne ne contient aucune donnée. Deux tables comptées.
 *   · `destinataire  FactureFormationDestinataire` — un ENUM à quatre valeurs
 *     (`entreprise | opco | stagiaire | france_travail`). Aucune adresse.
 *
 * Le remède ne pouvait pas être une liste d'exclusions écrite à la main : ce
 * dépôt a déjà payé deux fois qu'une liste en dur prenne du retard sur ce
 * qu'elle couvre. On DÉRIVE donc du schéma lui-même — un type qui est un modèle
 * ou un enum déclaré n'est pas une chaîne, donc pas une adresse.
 */
function ligneEstUneAdresse(ligne: string): boolean {
  const jetons = ligne.split(/\s+/);
  if (!COLONNE_ADRESSE.test(jetons[0] ?? "")) return false;
  // Ceinture REDONDANTE, et mesuree comme telle : l'eprouver seule laisse le
  // test vert, parce que le filtre par type ci-dessous suffit deja (le type
  // d'un champ de relation EST un nom de modele). On la garde pour le jour ou
  // une relation porterait un type absent du schema, mais un lecteur doit
  // savoir laquelle des deux lignes porte reellement la garde : c'est la
  // suivante.
  if (ligne.includes("@relation")) return false;
  const type = (jetons[1] ?? "").replace(/[?[\]]/g, "");
  return !TYPES_NON_TEXTE.has(type);
}

/** Les modèles du schéma portant une colonne d'adresse en clair. */
function modelesAvecAdresse(): string[] {
  const trouves: string[] = [];
  for (const m of SCHEMA.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const nom = m[1];
    const corps = m[2];
    if (nom === undefined || corps === undefined) continue;
    const porte = corps
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l !== "" && !l.startsWith("//") && !l.startsWith("@@"))
      .some(ligneEstUneAdresse);
    if (porte) trouves.push(nom);
  }
  return trouves.sort();
}

/**
 * Garde « une demande d'effacement ne supprime rien » : retourne les fautes d'un fichier.
 * Refuse : import de `@/lib/rgpd-erase` autre que les fonctions `ecarter…` (nommé, `* as`,
 * par défaut, dynamique) ; import d'un module destructeur connu ; `.delete(` / `.deleteMany(` ;
 * `$executeRaw` / `$executeRawUnsafe` portant un DELETE.
 */
const MODULES_DESTRUCTEURS = [
  "candidature-rgpd",
  "effacement-par-le-candidat",
  "rgpd-dossier-client",
  "rgpd-formateur-independant",
  "rgpd-reseau-apporteur",
  "rgpd-guide-reseau",
  "podcast-request/rgpd",
  "tour-de-france/rgpd",
  "portail/rgpd-service",
  "compte-rendu-gestes",
  "newsletter/retention",
  "purgerPilote",
];

function fautesDeSuppression(source: string): string[] {
  const src = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const fautes: string[] = [];
  for (const m of src.matchAll(
    /import\s*(?:type\s*)?(?:(\{[^}]*\})|(\*\s*as\s+\w+)|(\w+))\s*from\s*["']@\/lib\/rgpd-erase["']/g,
  )) {
    const noms = m[1];
    if (noms === undefined) {
      fautes.push("import de rgpd-erase hors imports nommés");
      continue;
    }
    for (const n of noms
      .replace(/[{}]/g, "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)) {
      if (!/^ecarter\w*$/.test(n)) fautes.push(`import destructif « ${n} »`);
    }
  }
  if (/import\(\s*["']@\/lib\/rgpd-erase["']\s*\)/.test(src)) {
    fautes.push("import dynamique de rgpd-erase");
  }
  for (const mod of MODULES_DESTRUCTEURS) {
    if (new RegExp(`(?:from|import\\()\\s*["'][^"']*${mod}["']`).test(src)) {
      fautes.push(`import du module destructeur « ${mod} »`);
    }
  }
  if (/\.(delete|deleteMany)\s*\(/.test(src)) fautes.push("delete / deleteMany");
  if (/\$executeRaw(?:Unsafe)?[\s\S]{0,300}?\bDELETE\b/i.test(src)) {
    fautes.push("$executeRaw avec DELETE");
  }
  return fautes;
}

describe("aucune table portant une adresse n'échappe au RGPD en silence", () => {
  const reels = modelesAvecAdresse();

  it("le balayage du schéma trouve bien des modèles", () => {
    // Contre-témoin : un motif cassé rendrait une liste vide, et le test suivant
    // passerait au vert sans avoir regardé une seule table. C'est la panne que ce
    // dépôt a payée cinq fois.
    expect(
      reels.length,
      "aucun modèle portant une adresse trouvé dans `schema.prisma` : le motif " +
        "`COLONNE_ADRESSE` ne reconnaît plus rien",
    ).toBeGreaterThanOrEqual(20);
  });

  it("aucun modèle NOUVEAU ne s'ajoute sans statut", () => {
    const connus = new Set(INVENTAIRE.map((e) => e.modele));
    const inconnus = reels.filter((m) => !connus.has(m));
    expect(
      inconnus,
      "modèle(s) portant une adresse en clair sans statut RGPD déclaré. Trois " +
        "fois déjà, une table a manqué À LA FOIS à la route d'effacement et à sa " +
        "liste d'exceptions — candidatures (CV, photo, téléphone), `email_logs`, " +
        "`email_outbox`. Avant d'ajouter une entrée ici, répondre : **que devient " +
        "cette adresse quand la personne exerce son droit à l'effacement ?** Les " +
        "trois réponses admises sont « effacée ou pseudonymisée » (`traite`), " +
        "« conservée pour un motif écrit dans la route » (`exception-declaree`), " +
        "et « je ne sais pas encore » (`a-instruire`) — la troisième étant " +
        "honnête, pas confortable.",
    ).toEqual([]);
  });

  it("aucun modèle inventorié n'a DISPARU du schéma", () => {
    // Symétrique : un modèle renommé sortirait du balayage sans un mot, et
    // l'inventaire décrirait un schéma qui n'existe plus.
    const presents = new Set(reels);
    const disparus = INVENTAIRE.filter((e) => !presents.has(e.modele)).map((e) => e.modele);
    expect(
      disparus,
      "modèle(s) inventorié(s) ici mais absent(s) du schéma : renommage ou " +
        "suppression. Mettre l'inventaire à jour — un inventaire faux est pire " +
        "qu'une absence d'inventaire.",
    ).toEqual([]);
  });

  it("les six tables traitées le sont RÉELLEMENT par l'outil d'effacement à la main", () => {
    // 🔑 Sans ceci, l'inventaire serait une déclaration d'intention : on pourrait
    // écrire `traite` sur n'importe quoi. On vérifie que le code mute bien ces
    // modèles — c'est exactement ce qui manquait aux trois défauts d'origine.
    // 🔴 11/11/2026 : ces fonctions sont l'OUTIL du geste humain. La route `gdpr-erase` ne les
    // appelle plus (elle met à l'écart) : elle n'est donc plus lue ici, et la garde ci-dessous
    // vérifie qu'aucun chemin automatique ne les rappelle.
    const chaine = [
      "src/lib/rgpd-erase.ts",
      "src/server/careers/candidature-rgpd.ts",
      // 🔴 2026-08-24 — LE STAGIAIRE A SA PROPRE CHAÎNE, ET CE CLIQUET NE LA
      // VOYAIT PAS. Il a donc refusé un `traite` pourtant EXACT, en exigeant
      // une déclaration fausse. Une garde dont le périmètre est plus étroit que
      // la règle qu'elle garde pousse à mentir pour la satisfaire — c'est un
      // défaut de garde, pas un défaut de code.
      "src/server/qualiopi/portail/rgpd-service.ts",
      // Meme raison, une table plus loin : les demandes de podcast ont leur
      // propre module, parce que leur adresse est chiffree et exige une
      // empreinte + un balayage borne. Sans cette ligne, le cliquet refuserait
      // un `traite` EXACT -- il l'a deja fait une fois pour `Trainee`.
      "src/features/podcast-request/rgpd.ts",
      // Tour France IA (2026-10-27) : même raison, adresse chiffrée + empreinte. Ligne vidée.
      "src/features/tour-de-france/rgpd.ts",
    ]
      .map((f) => readFileSync(join(process.cwd(), f), "utf8"))
      .join("\n");

    const traites = INVENTAIRE.filter((e) => e.statut === "traite").map((e) => e.modele);
    // Une mutation compte qu'elle passe par le client global (`prisma.`) ou par
    // celui d'une transaction (`tx.`). INT-T03 a placé l'effacement d'une fiche
    // client dans une `$transaction`, pour y émettre son fait vers Partners : la
    // table est toujours mutée, et exiger `prisma.` refuserait un `traite` EXACT.
    const nonMutes = traites.filter((modele) => {
      const accesseur = modele.charAt(0).toLowerCase() + modele.slice(1);
      return !new RegExp(
        `\\b(prisma|tx)\\.${accesseur}\\.(updateMany|deleteMany|update|delete)\\b`,
      ).test(chaine);
    });
    expect(
      nonMutes,
      "modèle(s) déclaré(s) `traite` que l'outil d'effacement à la main ne mute jamais. " +
        "C'est la forme exacte du défaut : une liste qui affirme un traitement " +
        "qui n'a pas lieu.",
    ).toEqual([]);
  });

  it("🔴 aucun chemin AUTOMATIQUE (route gdpr-erase, console Lettre, module d'écart) ne supprime ni n'importe un effaceur", () => {
    // Décision de Williams (11/11/2026) : une demande d'effacement met à l'écart, elle ne
    // supprime rien. Les fonctions de `rgpd-erase.ts` ne servent qu'au geste humain.
    // Seules les mises à l'écart (`ecarter…`) et les constantes d'affichage sont permises.
    const chemins = [
      "src/app/api/gdpr-erase/route.ts",
      "src/server/newsletter/effacer.ts",
      "src/features/admin-newsletter/actions.ts",
      "src/server/rgpd/ecarter-au-lieu-d-effacer.ts",
      // Les modules que le module d'écart appelle : une suppression ajoutée demain ici
      // passerait sinon au vert.
      "src/server/email/opposition.ts",
      "src/server/guides-reseau/mise-a-l-ecart.ts",
      // Le troisième chemin automatique (message privé d'un réseau) et le geste de console.
      "src/server/guides-reseau/effacement.ts",
      "src/features/conformite-rgpd/actions-ecart-adresse.ts",
    ];
    const fautifs = chemins.flatMap((f) =>
      fautesDeSuppression(readFileSync(join(process.cwd(), f), "utf8")).map((x) => `${f} : ${x}`),
    );
    // Et le CORPS des fonctions `ecarter*` de `rgpd-erase.ts` (le reste du fichier, lui, est
    // l'outil du geste humain et supprime légitimement).
    const erase = readFileSync(join(process.cwd(), "src/lib/rgpd-erase.ts"), "utf8");
    const corps = [...erase.matchAll(/export (?:async )?function ecarter\w+[\s\S]*?\n\}\n/g)];
    expect(corps.length, "aucune fonction `ecarter*` trouvée dans rgpd-erase.ts").toBeGreaterThan(
      0,
    );
    for (const c of corps) {
      for (const x of fautesDeSuppression(c[0])) fautifs.push(`rgpd-erase.ts (ecarter*) : ${x}`);
    }
    expect(
      fautifs,
      "chemin(s) automatique(s) qui suppriment ou importent un effaceur : une demande " +
        "d'effacement doit mettre à l'écart, jamais supprimer.",
    ).toEqual([]);
  });

  it("🔴 la garde contre la suppression ROUGIT sur chaque contournement connu (preuve)", () => {
    const rouge = (src: string) => fautesDeSuppression(src).length > 0;
    // Import nommé destructif, import espace de noms, import dynamique, import par défaut.
    expect(rouge('import { effacerCibleX } from "@/lib/rgpd-erase";')).toBe(true);
    expect(rouge('import * as rgpd from "@/lib/rgpd-erase";')).toBe(true);
    expect(rouge('const m = await import("@/lib/rgpd-erase");')).toBe(true);
    expect(rouge('import rgpd from "@/lib/rgpd-erase";')).toBe(true);
    // Modules destructeurs connus.
    expect(rouge('import { x } from "@/server/careers/candidature-rgpd";')).toBe(true);
    expect(rouge('import { x } from "@/server/careers/effacement-par-le-candidat";')).toBe(true);
    expect(rouge('import { x } from "@/lib/rgpd-dossier-client";')).toBe(true);
    // Suppression écrite directement.
    expect(rouge("await prisma.autreModele.deleteMany({ where: {} });")).toBe(true);
    expect(rouge("await prisma.autreModele.delete({ where: { id } });")).toBe(true);
    expect(rouge("await prisma.$executeRaw`DELETE FROM x WHERE y = 1`;")).toBe(true);
    expect(rouge('await prisma.$executeRawUnsafe("delete from x");')).toBe(true);
    // Ce qui reste permis.
    expect(rouge('import { ecarterRapportsAvantAuditPourEmail } from "@/lib/rgpd-erase";')).toBe(
      false,
    );
    expect(rouge('import { prisma } from "@/lib/prisma";\nawait prisma.a.updateMany({});')).toBe(
      false,
    );
    // Les commentaires ne comptent pas.
    expect(rouge("// prisma.x.deleteMany(")).toBe(false);
  });

  it("l'ampleur de ce qui reste à instruire est CHIFFRÉE, pas dissimulée", () => {
    // Ce test ne bloque rien : il rend le reste visible et le fait décroître de
    // façon mesurable. Le jour où l'on instruit une table, on baisse ce plafond —
    // et il devient impossible d'en ajouter une nouvelle sous couvert du flou.
    const aInstruire = INVENTAIRE.filter((e) => e.statut === "a-instruire").map((e) => e.modele);
    expect(
      aInstruire.length,
      `${aInstruire.length} table(s) portant une adresse en clair ne sont NI ` +
        `traitées NI exemptées avec un motif : ${aInstruire.join(", ")}. Ce nombre ` +
        "ne doit que DÉCROÎTRE. Il est à ZÉRO depuis le 2026-08-25 : toute " +
        "table qui réapparaît ici est une NOUVELLE dette, pas un reliquat. " +
        "Instruire veut dire l'un des trois : l'effacer, la pseudonymiser, ou " +
        "déclarer l'obligation légale qui s'y oppose — jamais la laisser sans " +
        "mention.",
    ).toBeLessThanOrEqual(0);
  });

  it("l'exception DocumentSignature nomme TOUTES les colonnes d'identité scellées, déclaration comprise", () => {
    const exception = INVENTAIRE.find((m) => m.modele === "DocumentSignature");
    for (const colonne of [
      "signataireEmail",
      "signataireNom",
      "declarationNom",
      "declarationFonction",
    ] as const) {
      // Scellée dans le tuple…
      expect(COLONNES_SCELLEES_DOCUMENT).toContain(colonne);
      // …et déclarée dans l'exception : une colonne scellée non dite est indiscernable d'un oubli.
      expect(exception?.note).toContain(colonne);
    }
  });
});
