/**
 * LECTURE du dossier d'un client pour la synchro (console ↔ CRM, 25/10/2026).
 * Module de lecture seul, SANS file d'attente ni émission : le retour du CRM
 * (`retour-dossier.ts`) l'importe sans tirer BullMQ dans sa route.
 *
 * Colonnes en clair seulement, sauf UNE exception autorisée (option A de Will) : le nombre de
 * personnes attendues du questionnaire en cours, compté par `lireSuiviParPersonne` (déchiffrement
 * en mémoire, rien conservé ni journalisé ; seul un entier sort).
 */

import type { FactureFormationStatut } from "../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { sirenTransmis } from "@/server/partners-sync/producteurs/client";

import { HORS_RENCONTRES_DE_TEST } from "@/features/dossier-client/client-test";
import { santeDuCompte } from "@/features/dossier-client/fiche/sante-du-compte";
import { lireSuiviParPersonne } from "@/features/questionnaire-preaudit/suivi-par-personne";

import { erreurSansDonnees } from "./enqueue";
import { adressesOpposees } from "./oppositions-par-lot";
import type {
  ContactPourCrm,
  EntreeInstantaneCrm,
  EtapeCrm,
  FicheCompletePourCrm,
  RoleDecisionCrm,
} from "./instantane-dossier";
import { jourParis } from "./instantane-dossier";

/**
 * Une lecture de la fiche complète : une panne rend `undefined` (la clé est OMISE),
 * elle n'arrête jamais l'envoi du reste du dossier.
 */
async function proteger<T>(lecture: () => Promise<T>): Promise<T | undefined> {
  try {
    return await lecture();
  } catch (e) {
    // Jamais le message brut de l'erreur : il peut contenir des données.
    console.warn("[crm-sync] lecture fiche complète omise :", erreurSansDonnees(e));
    return undefined;
  }
}

/** Minuit (UTC) du jour civil de Paris : `echeance_le` est une colonne DATE. */
function aujourdhuiParis(maintenant: Date): Date {
  return new Date(`${jourParis(maintenant) ?? ""}T00:00:00.000Z`);
}

/**
 * Factures ouvertes (émises, non soldées) : miroir de `STATUTS_FACTURE_OUVERTE`
 * (`qualiopi/financements/statuts-facture.ts`), recopié ici car la synchro ne
 * franchit pas le cloisonnement du domaine Qualiopi. Typé sur l'enum Prisma.
 */
export const STATUTS_FACTURE_OUVERTE = [
  "emise",
  "partiellement_payee",
  "en_retard",
] as const satisfies readonly FactureFormationStatut[];
const estFactureOuverte = (statut: string): boolean =>
  (STATUTS_FACTURE_OUVERTE as readonly string[]).includes(statut);

type MontantsPiece = {
  montantHtCents: number;
  montantTvaCents?: number | null;
  montantTtcCents?: number | null;
};
type FactureSante = MontantsPiece & {
  statut: string;
  avoirDeId: string | null;
  echeanceAt: Date | null;
  avoirs: ReadonlyArray<MontantsPiece & { statut?: string }>;
  payments: ReadonlyArray<{ amountCents: number }>;
};

const ttcCents = (p: MontantsPiece): number =>
  p.montantTtcCents ?? p.montantHtCents + (p.montantTvaCents ?? 0);

/**
 * Éteinte par avoir : miroir de `factureEteinteParAvoir`
 * (`qualiopi/financements/facture-vivante.ts`), recopié pour la même raison que
 * les statuts ci-dessus. Les montants ne servent qu'à ce calcul : aucun ne part.
 */
export function factureEteinteParAvoir(
  f: MontantsPiece & { avoirs: FactureSante["avoirs"] },
): boolean {
  const avoirs = f.avoirs.filter((a) => a.statut !== "annulee");
  if (avoirs.length === 0) return false;
  const ttcNet = avoirs.reduce((somme, a) => somme + ttcCents(a), ttcCents(f));
  const htNet = avoirs.reduce((somme, a) => somme + a.montantHtCents, f.montantHtCents);
  return ttcNet <= 0 || htNet <= 0;
}

/**
 * Reste à réclamer : miroir de `resteReclamableCents` (même fichier que ci-dessus).
 * Les encaissements lus sont les seuls réussis (filtre du `select`).
 */
export function resteReclamableCents(
  f: MontantsPiece & Pick<FactureSante, "avoirs" | "payments">,
): number {
  if (factureEteinteParAvoir(f)) return 0;
  const encaisse = f.payments.reduce((somme, p) => somme + p.amountCents, 0);
  return (
    f.avoirs
      .filter((a) => a.statut !== "annulee")
      .reduce((somme, a) => somme + ttcCents(a), ttcCents(f)) - encaisse
  );
}

const ETAPE_DU_STATUT: Readonly<Record<string, EtapeCrm | undefined>> = {
  prospect: "prospect",
  devis_envoye: "devis_envoye",
  client_actif: "client",
  client_inactif: "client",
  // « perdu » n'a pas d'équivalent côté CRM : la clé est omise, pas inventée.
};

/** Du plus décisif au moins décisif : un contact a UN rôle envoyé, toujours le même. */
const ORDRE_ROLES: readonly RoleDecisionCrm[] = [
  "decideur",
  "financeur",
  "influenceur",
  "bloqueur",
  "referent",
  "utilisateur",
  "autre",
];

function roleDuCrm(role: string): RoleDecisionCrm {
  return (ORDRE_ROLES as readonly string[]).includes(role) ? (role as RoleDecisionCrm) : "autre";
}

/** Rôle de chaque personne (le plus décisif de ses prestations) ; `undefined` si illisible. */
async function lireRoles(
  ids: readonly string[],
): Promise<Map<string, RoleDecisionCrm> | undefined> {
  return proteger(async () => {
    const lignes = await prisma.projetContact.findMany({
      where: { clientId: { in: [...ids] } },
      select: { contactId: true, role: true },
    });
    const roles = new Map<string, RoleDecisionCrm>();
    for (const l of lignes) {
      const r = roleDuCrm(l.role);
      const actuel = roles.get(l.contactId);
      if (actuel === undefined || ORDRE_ROLES.indexOf(r) < ORDRE_ROLES.indexOf(actuel)) {
        roles.set(l.contactId, r);
      }
    }
    return roles;
  });
}

/**
 * Les clés de la fiche complète (lot C1). Chaque lecture est PROTÉGÉE
 * séparément : en panne, sa clé manque et le reste part. Rien de textuel n'est
 * sélectionné (ni intitulé, ni note, ni étiquette, ni responsable, ni montant).
 */
async function lireFicheComplete(
  clientId: string,
  ids: readonly string[],
  statutClient: string,
  maintenant: Date,
  facturesFormation: ReadonlyArray<FactureSante> | undefined,
  rendezVousTenus: Date | null | undefined,
): Promise<FicheCompletePourCrm> {
  const aujourdhui = aujourdhuiParis(maintenant);
  const ouvertes = { clientId, faiteLe: null } as const;

  const [
    profil,
    prochaine,
    nbOuvertes,
    nbEnRetard,
    nbEmails,
    nbNotes,
    dernierEmail,
    cloture,
    questionnaire,
  ] = await Promise.all([
    proteger(() =>
      prisma.clientProfil.findUnique({ where: { clientId }, select: { archiveLe: true } }),
    ),
    proteger(() =>
      prisma.clientTache.findFirst({
        where: ouvertes,
        orderBy: [{ echeanceLe: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        // L'origine (relance, manuelle…) : jamais l'intitulé.
        select: { origine: true, echeanceLe: true },
      }),
    ),
    proteger(() => prisma.clientTache.count({ where: ouvertes })),
    proteger(() =>
      prisma.clientTache.count({ where: { ...ouvertes, echeanceLe: { lt: aujourdhui } } }),
    ),
    proteger(() =>
      prisma.emailOutbox.count({ where: { clientId, statut: "envoye", effaceLe: null } }),
    ),
    proteger(() => prisma.clientNote.count({ where: { clientId } })),
    proteger(() =>
      prisma.emailOutbox.findFirst({
        where: {
          clientId,
          statut: "envoye",
          effaceLe: null,
          envoyeAt: { not: null, lte: maintenant },
        },
        orderBy: { envoyeAt: "desc" },
        select: { envoyeAt: true },
      }),
    ),
    proteger(() =>
      prisma.projetSuivi.findFirst({
        where: {
          cloturePrevueLe: { not: null },
          projet: { clientId: { in: [...ids] }, statut: { in: ["ouvert", "gagne"] } },
        },
        orderBy: { cloturePrevueLe: "asc" },
        select: { cloturePrevueLe: true },
      }),
    ),
    proteger(() =>
      prisma.questionnaireAvantAudit.findFirst({
        where: {
          envoyeLe: { not: null },
          OR: [{ clientId: { in: [...ids] } }, { rencontre: { clientId: { in: [...ids] } } }],
        },
        orderBy: [{ envoyeLe: "desc" }, { id: "asc" }],
        // Une date et l'identifiant : jamais `donnees` ni `html`.
        select: { id: true, expireLe: true },
      }),
    ),
  ]);

  // Attendus : le calcul de l'écran (`suivreParPersonne().total`), pour le seul questionnaire
  // envoyé et non terminé. Les réponses sont déchiffrées EN MÉMOIRE pour compter, puis perdues :
  // seul l'entier sort (déjà borné 1..1000 par `nombreAttendus`). Lecture seule, jamais journalisée.
  const attendus =
    questionnaire === undefined || questionnaire === null
      ? undefined
      : await proteger(async () => {
          const lu = (await lireSuiviParPersonne([questionnaire.id])).get(questionnaire.id);
          // Une réponse illisible fausserait le compte : mieux vaut omettre la clé que mentir.
          if (lu === undefined || lu.controle.illisibles > 0) return undefined;
          const total = lu.suivi.total;
          return total.recus < total.attendus ? total.attendus : undefined;
        });

  const fiche: { -readonly [K in keyof FicheCompletePourCrm]: FicheCompletePourCrm[K] } = {};

  // Étape : « archive » gagne sur le statut ; profil illisible ⇒ clé omise (pas de devinette).
  if (profil !== undefined) {
    fiche.etape = profil?.archiveLe ? "archive" : (ETAPE_DU_STATUT[statutClient] ?? null);
  }
  if (cloture !== undefined) fiche.cloturePrevue = cloture?.cloturePrevueLe ?? null;
  if (prochaine !== undefined) {
    fiche.prochaineTache =
      prochaine === null ? null : { origine: prochaine.origine, echeanceLe: prochaine.echeanceLe };
  }
  // Lecture réussie à 0 ⇒ `nb: 0` (le CRM remplace le bloc, la prochaine date repart vide) ;
  // seule une PANNE omet la clé.
  if (nbOuvertes !== undefined) fiche.nbTachesOuvertes = nbOuvertes;
  if (nbEmails !== undefined) fiche.nbEmailsConsole = nbEmails;
  if (nbNotes !== undefined) fiche.nbNotesConsole = nbNotes;
  if (questionnaire !== undefined) fiche.questionnaireDateLimite = questionnaire?.expireLe ?? null;
  if (attendus !== undefined) fiche.questionnaireAttendus = attendus;

  // Santé : seulement si TOUTES ses entrées sont lues (une entrée manquante ne vaut pas « bonne »).
  if (
    nbEnRetard !== undefined &&
    dernierEmail !== undefined &&
    facturesFormation !== undefined &&
    rendezVousTenus !== undefined
  ) {
    const dates = [rendezVousTenus, dernierEmail?.envoyeAt ?? null].filter(
      (d): d is Date => d instanceof Date,
    );
    // Miroir de `factureEnRetard` (`qualiopi/financements/retard-facture.ts`) : jour de Paris,
    // le statut stocké ne décide que pour une facture sans échéance.
    const nbFacturesEnRetard = facturesFormation.filter(
      (f) =>
        f.avoirDeId === null &&
        estFactureOuverte(f.statut) &&
        resteReclamableCents(f) > 0 &&
        (f.echeanceAt === null
          ? f.statut === "en_retard"
          : aujourdhuiParis(f.echeanceAt).getTime() < aujourdhui.getTime()),
    ).length;
    fiche.sante = santeDuCompte({
      maintenant,
      dernierEchangeLe:
        dates.length === 0 ? null : new Date(Math.max(...dates.map((d) => d.getTime()))),
      nbFacturesEnRetard,
      nbTachesEnRetard: nbEnRetard,
    }).niveau;
  }
  return fiche;
}

function plusRecent(dates: ReadonlyArray<Date | null | undefined>, repli: Date): Date {
  let max = 0;
  for (const d of dates) if (d instanceof Date && d.getTime() > max) max = d.getTime();
  return new Date(max === 0 ? repli.getTime() : Math.min(max, repli.getTime()));
}

/**
 * Case « Facture établie hors console » (`client_factures_hors_console`, PR
 * #1684). La table peut ne pas exister encore (la migration atterrit avant le
 * code, mais pas forcément avant celui-ci) : absente ⇒ « non », jamais une
 * erreur. Lecture seule, une colonne (l'existence de la ligne).
 */
async function factureHorsConsole(clientIds: readonly string[]): Promise<boolean> {
  const lignes = await prisma.$queryRaw<Array<{ ok: boolean }>>`
    SELECT CASE WHEN to_regclass('client_factures_hors_console') IS NULL THEN false
           ELSE EXISTS (SELECT 1 FROM client_factures_hors_console WHERE client_id = ANY(${clientIds as string[]}::uuid[]))
           END AS ok`;
  return lignes[0]?.ok === true;
}

/**
 * Lit un client et en fait l'entrée de la photo. `null` : à ne pas synchroniser.
 *
 * `commeEntreprise` (aperçu « Passer en entreprise », lecture seule) : lit une fiche particulier
 * comme si elle était déjà une entreprise. Défaut `false` : la synchro garde sa sortie.
 */
export async function lireEntreeDossier(
  clientId: string,
  maintenant: Date,
  options: { readonly commeEntreprise?: boolean } = {},
): Promise<{ entree: EntreeInstantaneCrm; dernierChangement: Date } | null> {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: {
      id: true,
      numero: true,
      type: true,
      raisonSociale: true,
      siren: true,
      siret: true,
      adresseRue: true,
      adresseCodePostal: true,
      adresseVille: true,
      effectif: true,
      statut: true,
      updatedAt: true,
      // Fusion non défaite : cette fiche est absorbée (rien n'est émis) ou absorbante
      // (elle lit aussi les pièces des fiches qu'elle a absorbées).
      fusionsAbsorbee: { where: { defaiteLe: null }, select: { id: true } },
      fusionsAbsorbante: { where: { defaiteLe: null }, select: { absorbeId: true } },
      contacts: {
        select: {
          id: true,
          nom: true,
          fonction: true,
          telephone: true,
          statut: true,
          origine: true,
          partiLe: true,
          updatedAt: true,
          adresses: {
            // Plan 39-4 : une adresse neutralisée (`erased:<empreinte>@erased.local`) ne part
            // JAMAIS au CRM (ni l'e-mail pseudonyme, ni l'empreinte), ne choisit pas d'adresse
            // et ne sert pas à l'opposition.
            where: { effaceLe: null },
            select: { email: true, nature: true, ajouteeLe: true },
            orderBy: { ajouteeLe: "asc" },
          },
        },
      },
    },
  });
  if (client === null) return null;
  if (client.type !== "entreprise" && options.commeEntreprise !== true) return null;
  // Une fiche absorbée est un doublon fusionné : elle ne part pas comme dossier à part.
  if (client.fusionsAbsorbee.length > 0) return null;
  // Factures, case hors console et questionnaires : la fiche ET ses fiches absorbées.
  const ids = [clientId, ...client.fusionsAbsorbante.map((f) => f.absorbeId)];

  const [factures, horsConsole, questionnaires] = await Promise.all([
    prisma.factureFormation.findMany({
      where: {
        clientId: { in: ids },
        statut: { notIn: ["brouillon", "annulee"] },
        emiseAt: { not: null },
      },
      select: { emiseAt: true },
    }),
    factureHorsConsole(ids),
    prisma.questionnaireAvantAudit.findMany({
      where: { OR: [{ clientId: { in: ids } }, { rencontre: { clientId: { in: ids } } }] },
      select: {
        envoyeLe: true,
        // Des dates et des modes : jamais `donnees`.
        envois: { where: { ecarteLe: null }, select: { mode: true, recuLe: true } },
      },
    }),
  ]);

  const envoyes = questionnaires.flatMap((q) => (q.envoyeLe ? [q.envoyeLe] : []));
  const recus = questionnaires.flatMap((q) => q.envois.map((e) => e.recuLe));
  const equipe = questionnaires.reduce(
    (n, q) => n + q.envois.filter((e) => e.mode === "emp").length,
    0,
  );

  // L'opposition gagne : registre `email_oppositions`, sur TOUTES les adresses de
  // chaque contact (une personne opposée l'est quelle que soit l'adresse).
  const opposees = await adressesOpposees(
    client.contacts.flatMap((c) => c.adresses.map((a) => a.email)),
  );

  // Fiche complète : lectures PROTÉGÉES, une panne omet sa clé sans arrêter l'envoi.
  const [facturesFormation, rendezVousTenus, roles] = await Promise.all([
    proteger(() =>
      prisma.factureFormation.findMany({
        where: { clientId: { in: ids } },
        select: {
          statut: true,
          avoirDeId: true,
          echeanceAt: true,
          montantHtCents: true,
          montantTvaCents: true,
          montantTtcCents: true,
          // Sert au seul reste à réclamer : aucun montant ne part.
          payments: { where: { status: "succeeded" }, select: { amountCents: true } },
          avoirs: {
            where: { statut: { not: "annulee" } },
            select: { montantHtCents: true, montantTvaCents: true, montantTtcCents: true },
          },
        },
      }),
    ),
    proteger(async () => {
      const r = await prisma.rencontre.findFirst({
        where: {
          clientId: { in: ids },
          statut: "tenu",
          ...HORS_RENCONTRES_DE_TEST,
          debutPrevu: { not: null, lte: maintenant },
        },
        orderBy: { debutPrevu: "desc" },
        select: { debutPrevu: true },
      });
      return r?.debutPrevu ?? null;
    }),
    lireRoles(ids),
  ]);
  const fiche = await lireFicheComplete(
    clientId,
    ids,
    client.statut,
    maintenant,
    facturesFormation,
    rendezVousTenus,
  );

  const contacts: ContactPourCrm[] = client.contacts.map((c) => {
    // Pro d'abord ; une adresse non pro est repérée comme telle et ne part pas.
    const choisie = c.adresses.find((a) => a.nature === "pro") ?? c.adresses[0] ?? null;
    const email = choisie?.email ?? null;
    return {
      id: c.id,
      nom: c.nom,
      fonction: c.fonction,
      telephone: c.telephone,
      email,
      emailType: choisie === null ? null : choisie.nature === "pro" ? "pro" : "perso",
      origine: c.origine,
      emailHash: email === null ? null : hashEmailForLookup(email),
      oppose: c.adresses.some((a) => opposees.has(a.email.trim().toLowerCase())),
      parti: c.statut !== "actif" || c.partiLe !== null,
      roleDecision: roles?.get(c.id) ?? null,
    };
  });

  const entree: EntreeInstantaneCrm = {
    clientId: client.id,
    numero: client.numero,
    type: "entreprise",
    raisonSociale: client.raisonSociale,
    siren: sirenTransmis({ siren: client.siren, siret: client.siret }).siren,
    adresseRue: client.adresseRue,
    adresseCodePostal: client.adresseCodePostal,
    adresseVille: client.adresseVille,
    telephone: null,
    effectif: client.effectif,
    factureEmise: factures.length > 0,
    factureHorsConsole: horsConsole,
    questionnaire:
      questionnaires.length === 0
        ? null
        : {
            envoyeLe: envoyes.length
              ? new Date(Math.max(...envoyes.map((d) => d.getTime())))
              : null,
            recuLe: recus.length ? new Date(Math.max(...recus.map((d) => d.getTime()))) : null,
            nbReponsesEquipe: equipe,
          },
    contacts,
    fiche,
  };

  const dernierChangement = plusRecent(
    [
      client.updatedAt,
      ...client.contacts.map((c) => c.updatedAt),
      ...factures.map((f) => f.emiseAt),
      ...envoyes,
      ...recus,
    ],
    maintenant,
  );
  return { entree, dernierChangement };
}
