/**
 * Espace client entreprise : LE périmètre (ADR 0044, ADR 0086, lot L1).
 *
 * Toute lecture de l'espace passe par ici ; aucun `where` ne s'écrit ailleurs dans ce dossier.
 * PUR : ce module n'ouvre aucune connexion, il rend des clauses Prisma typées et des prédicats.
 *
 * ## La règle
 *
 * Le périmètre se calcule par INSCRIPTION, jamais par session. En inter-entreprises, filtrer sur
 * le client de la session livrerait à une entreprise les salariés d'une autre.
 *
 * ## Fermé par défaut
 *
 * Une donnée incomplète (inscription inter sans employeur, facture sans client…) n'est montrée à
 * personne. Les listes de valeurs sont POSITIVES : une valeur d'énumération ajoutée demain n'est
 * pas visible tant qu'on ne l'a pas écrite ici. Et en SQL, une négation écarte aussi les NULL :
 * les cas NULL sont donc toujours écrits.
 *
 * ⚠️ Payeur ≠ périmètre : la règle du payeur de la facturation inter retombe sur le client de la
 * session. Elle ne doit JAMAIS servir ici (garde : `__tests__/gardes-statiques.spec.ts`).
 */

import type { TypePrestation } from "@/features/dossier-client/prestations";
import { dayKeyInParis, fromParisLocalInput } from "@/lib/calendar-grid";
import { HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import { financementTypeEffectif } from "@/server/qualiopi/financements/inter-entreprises";

import type {
  ActiviteFacturation,
  ClientType,
  DevisStatut,
  DocumentType,
  FactureFormationStatut,
  FinancementType,
  FormatFichierDocument,
  NatureDocumentProjet,
  Prisma,
} from "../../../../prisma/generated/client";

import { INFORMATION_STAGIAIRES_DEPUIS } from "./information-stagiaires";
import { MENTION_ESPACE_CLIENT_DEPUIS } from "./texte-sur-la-piece";

export type TypeDocument = DocumentType;

/**
 * Depuis cette date, la trace d'un changement de type s'écrit dans sa transaction : pour une fiche créée
 * après, l'absence de trace est une preuve. Mise en ligne, arrondie vers le tard. Un projet plus ancien ne
 * montre aucun document : rien ne prouve que la fiche était déjà cette entreprise.
 */
export const TRACE_SURE_DEPUIS = new Date("2026-12-27T20:00:00Z");

/**
 * Un document de projet plus ancien n'est jamais montré : « envoyé au client » était coché d'office, et ne
 * prouvait rien. Lendemain 00:00 UTC de la mise en ligne de la PR 5419, qui coche « interne ». À REVOIR si
 * elle sort plus tard.
 */
export const DOCUMENTS_SURS_DEPUIS = new Date("2026-12-29T00:00:00Z");

// ── 0. L'information des stagiaires ──────────────────────────────────────────

/** Minuit à Paris, le jour de l'information. `null` : pas encore, ou date illisible. */
function debutDeLInformation(): Date | null {
  const depuis = INFORMATION_STAGIAIRES_DEPUIS;
  if (depuis === null || Number.isNaN(depuis.getTime())) return null;
  return fromParisLocalInput(`${dayKeyInParis(depuis)}T00:00`);
}

/** Le filtre à poser sur `dateDebut` d'une session. Sans information : aucune date ne convient. */
function debutApresInformation(): { gte: Date } | { in: Date[] } {
  const debut = debutDeLInformation();
  return debut === null ? { in: [] } : { gte: debut };
}

/**
 * LA règle des pièces au nom d'un stagiaire (ADR 0086, Q1) : seulement celles des sessions commencées depuis
 * son information. Toute clause d'une pièce nominative la porte : la liste et le téléchargement ensemble.
 */
export const sessionsAuxNomsOuverts = () => ({ dateDebut: debutApresInformation() });

/** Le même contrat, sur une session déjà lue (équivalence testée). */
export function sessionAuxNomsOuverts(dateDebut: Date): boolean {
  const debut = debutDeLInformation();
  return debut !== null && dateDebut >= debut;
}

/**
 * LA preuve qu'un stagiaire a reçu l'information : SA convocation de CETTE session, produite avec la phrase
 * sur l'espace client, jointe à un e-mail (`envoyeAt`, posé à la mise en file), ET un envoi arrivé au journal
 * des e-mails (`envoisDeConvocationArrives`). `convocationEnvoyeeAt` ne suffit pas : sans la convocation v2,
 * l'e-mail ne joint aucune pièce. Une convocation annulée depuis compte : elle est arrivée.
 */
export const CONVOCATION_QUI_INFORME = {
  type: "convocation",
  envoyeAt: { not: null },
  createdAt: { gte: MENTION_ESPACE_CLIENT_DEPUIS },
} satisfies Prisma.DocumentGenereWhereInput;

/** Tous les inscrits, quel que soit leur statut : une pièce déjà produite peut nommer qui est parti depuis. */
export const SELECT_SESSION_A_INFORMER = {
  id: true,
  statut: true,
  enrollments: { select: { id: true, traineeId: true } },
  documents: { where: CONVOCATION_QUI_INFORME, select: { traineeId: true, createdAt: true } },
} satisfies Prisma.TrainingSessionSelect;

export type SessionAInformer = Prisma.TrainingSessionGetPayload<{
  select: typeof SELECT_SESSION_A_INFORMER;
}>;

/** Les convocations parties et non rebondies de ces inscriptions, au journal des e-mails. */
export const envoisDeConvocationArrives = (
  enrollmentIds: readonly string[],
): Prisma.EmailLogWhereInput => ({
  template: "qualiopi-convocation",
  entityType: "Enrollment",
  entityId: { in: [...enrollmentIds] },
  status: "sent",
  bouncedAt: null,
});

export const SELECT_ENVOI_ARRIVE = {
  entityId: true,
  createdAt: true,
} satisfies Prisma.EmailLogSelect;

export type EnvoiArrive = Prisma.EmailLogGetPayload<{ select: typeof SELECT_ENVOI_ARRIVE }>;

export interface InformationSession {
  readonly informes: ReadonlySet<string>;
  /**
   * Faux sans aucun inscrit, et pour une session reportée (ses inscrits sont partis sur la suivante) : rien
   * ne prouve alors que ceux que la pièce nomme ont été informés.
   */
  readonly tousInformes: boolean;
}

/** Par session. Une session qui n'y est pas n'a informé personne. */
export type InformationsSessions = ReadonlyMap<string, InformationSession>;

/** L'envoi doit suivre la convocation : celui d'une session d'avant un report ne prouve rien pour celle-ci. */
export function informationsDe(
  sessions: readonly SessionAInformer[],
  envois: readonly EnvoiArrive[],
): InformationsSessions {
  const dernierEnvoi = new Map<string, number>();
  for (const { entityId, createdAt } of envois) {
    if (entityId === null) continue;
    dernierEnvoi.set(entityId, Math.max(dernierEnvoi.get(entityId) ?? 0, createdAt.getTime()));
  }
  return new Map(
    sessions.map((s) => {
      const informes = new Set(
        s.enrollments.flatMap((e) => {
          const envoi = dernierEnvoi.get(e.id);
          const arrivee =
            envoi !== undefined &&
            s.documents.some((d) => d.traineeId === e.traineeId && d.createdAt.getTime() <= envoi);
          return arrivee ? [e.traineeId] : [];
        }),
      );
      const tousInformes =
        s.statut !== "reportee" &&
        s.enrollments.length > 0 &&
        s.enrollments.every((e) => informes.has(e.traineeId));
      return [s.id, { informes, tousInformes }];
    }),
  );
}

const sessionsToutesInformees = (informations: InformationsSessions): string[] =>
  [...informations].flatMap(([id, i]) => (i.tousInformes ? [id] : []));

// ── 1. Les fiches ────────────────────────────────────────────────────────────

export interface FicheLue {
  readonly id: string;
  readonly type: ClientType;
  readonly siren: string | null;
  /** Date du passage de particulier à entreprise ; `null` si la fiche a toujours été une entreprise. */
  readonly passageEnEntrepriseLe: Date | null;
}

export interface FusionLue {
  readonly absorbantId: string;
  readonly absorbe: FicheLue;
  /** SIREN de la fiche absorbée AVANT la fusion (`ClientFusion.sirenAbsorbeAvant`). */
  readonly sirenAbsorbeAvant: string | null;
  readonly defaiteLe: Date | null;
  /** Projets déplacés par cette fusion (`ClientFusionElement` de type `projet`). */
  readonly projetsDeplaces: readonly string[];
}

interface FicheDuPerimetre {
  readonly clientId: string;
  /** Rien d'émis avant cette date n'est montré. */
  readonly emisDepuis: Date | null;
}

declare const SCEAU: unique symbol;

/** Ne se fabrique que par `construirePerimetre` : jamais une liste d'identifiants du navigateur. */
export interface PerimetreClient {
  readonly [SCEAU]: true;
  readonly fiches: readonly FicheDuPerimetre[];
  /** Projets venus d'une fiche absorbée refusée, ou admise mais bornée par une date de passage. */
  readonly projetsExclus: readonly string[];
  /** Neuf chiffres, ou `null` : une facture de place ne se reconnaît alors pas. */
  readonly siren: string | null;
  /**
   * Sessions intra qui ont été inter, ou qui en reportent une. Ce qui n'y porte pas d'employeur peut être
   * à une autre entreprise : invisible.
   */
  readonly sessionsJadisInter: readonly string[];
}

const versFiche = (f: FicheLue): FicheDuPerimetre => ({
  clientId: f.id,
  emisDepuis: f.passageEnEntrepriseLe,
});

/**
 * La fiche du membre, plus les fiches absorbées par une fusion VIVANTE, de type entreprise et de
 * même SIREN non nul. `null` = pas d'espace (particulier, ou fiche elle-même absorbée).
 *
 * ⚠️ `fusions` décrit ce que la fiche a ABSORBÉ : lue seule, elle ne dit pas si la fiche est
 * elle-même absorbée. L'appelant doit donc le chercher et le dire à part, sans valeur par défaut.
 *
 * ⚠️ Le SIREN se compare à celui d'AVANT la fusion : la case « reporter le SIREN » (cochée par
 * défaut) recopie celui de l'absorbante, et une fusion sans SIREN passerait alors pour une fusion
 * à SIREN égal.
 *
 * ⚠️ Une fusion DÉPLACE les projets sur l'absorbante : ceux d'une fiche refusée portent donc déjà
 * le bon client. Ils sont exclus par leur identifiant. Même chose pour une fiche ADMISE qui a été
 * un particulier : ses projets, passés sous l'absorbante, échapperaient à sa borne de date.
 *
 * @param fusions toutes les fusions de la CHAÎNE (fiches absorbées par une fiche absorbée comprises).
 * @param fusionOuJeSuisAbsorbee la fusion VIVANTE qui absorbe `fiche`, `null` si la base n'en a
 *   aucune. Non `null` = aucun périmètre.
 * @param sessionsJadisInter sans valeur par défaut, pour la même raison : les oublier montrerait des
 *   salariés d'une autre entreprise.
 */
export function construirePerimetre(
  fiche: FicheLue,
  fusions: readonly FusionLue[],
  fusionOuJeSuisAbsorbee: FusionLue | null,
  sessionsJadisInter: readonly string[],
): PerimetreClient | null {
  if (!fiche.id || fiche.type !== "entreprise") return null;
  if (fusionOuJeSuisAbsorbee !== null) return null;
  const vivantes = fusions.filter((f) => f.defaiteLe === null);
  if (vivantes.some((f) => f.absorbe.id === fiche.id)) return null;

  const fiches = [versFiche(fiche)];
  const projetsExclus = new Set<string>();
  const vues = new Set([fiche.id]);

  const parcourir = (absorbantId: string, admise: boolean): void => {
    for (const f of vivantes) {
      if (f.absorbantId !== absorbantId || vues.has(f.absorbe.id)) continue;
      vues.add(f.absorbe.id);
      const retenue =
        admise &&
        Boolean(fiche.siren) &&
        f.absorbe.type === "entreprise" &&
        f.absorbe.siren === fiche.siren &&
        f.sirenAbsorbeAvant === fiche.siren;
      if (retenue) fiches.push(versFiche(f.absorbe));
      if (!retenue || f.absorbe.passageEnEntrepriseLe !== null) {
        for (const id of f.projetsDeplaces) projetsExclus.add(id);
      }
      parcourir(f.absorbe.id, retenue);
    }
  };
  parcourir(fiche.id, true);

  return {
    fiches,
    projetsExclus: [...projetsExclus],
    siren: fiche.siren !== null && /^\d{9}$/.test(fiche.siren) ? fiche.siren : null,
    sessionsJadisInter: [...sessionsJadisInter],
  } as unknown as PerimetreClient;
}

/** La pièce porte-t-elle une fiche du périmètre, et date-t-elle d'après la borne de cette fiche ? */
export function appartientAuPerimetre(
  perimetre: PerimetreClient,
  clientId: string | null,
  emisLe: Date,
): boolean {
  const fiche = perimetre.fiches.find((f) => f.clientId === clientId);
  return fiche !== undefined && (fiche.emisDepuis === null || emisLe >= fiche.emisDepuis);
}

const idsDe = (p: PerimetreClient): string[] => p.fiches.map((f) => f.clientId);

/** Une clause pour les fiches sans borne, puis une par fiche bornée. Jamais vide. */
function parFiche<W>(
  perimetre: PerimetreClient,
  clause: (clientId: { in: string[] }, depuis: { gte: Date } | undefined) => W,
): W[] {
  const sansBorne = perimetre.fiches.filter((f) => f.emisDepuis === null).map((f) => f.clientId);
  return [
    ...(sansBorne.length > 0 ? [clause({ in: sansBorne }, undefined)] : []),
    ...perimetre.fiches.flatMap((f) =>
      f.emisDepuis === null ? [] : [clause({ in: [f.clientId] }, { gte: f.emisDepuis })],
    ),
  ];
}

/** `{ clientId }` borné par la date de création : la forme commune à la plupart des modèles. */
const clientEtDate = (p: PerimetreClient) =>
  parFiche(p, (clientId, depuis) => ({ clientId, ...(depuis ? { createdAt: depuis } : {}) }));

/** Ne correspond à aucune ligne. Vaut pour tous les modèles à clé `id`. */
export const AUCUNE_LIGNE = { id: { in: [] as string[] } };

const clesVraies = <K extends string>(table: Readonly<Record<K, boolean>>): K[] =>
  (Object.keys(table) as K[]).filter((k) => table[k]);

// ── 2. Les inscriptions : la clause unique ───────────────────────────────────

/** En intra, un participant qui se finance lui-même n'est pas donné à l'entreprise. */
const FINANCEMENTS_VISIBLES_EN_INTRA = clesVraies<FinancementType>({
  direct: true,
  opco: true,
  france_travail: true,
  mixte: true,
  cpf: false,
});

/** Le reste de la liste : ce qu'une personne paie elle-même. */
const FINANCEMENTS_PERSONNELS: FinancementType[] = ["cpf"];

/** Tout ce que le périmètre lit d'une inscription, et rien de plus. */
export const SELECT_INSCRIPTION = {
  id: true,
  sessionId: true,
  traineeId: true,
  clientId: true,
  financementType: true,
  createdAt: true,
  session: { select: { interEntreprises: true, clientId: true, financementType: true } },
  trainee: { select: { deletedAt: true } },
  facturesFormation: { select: { destinataire: true } },
} satisfies Prisma.EnrollmentSelect;

export type InscriptionLue = Prisma.EnrollmentGetPayload<{ select: typeof SELECT_INSCRIPTION }>;

/**
 * LA clause unique : les inscriptions que l'entreprise peut voir.
 *
 *   · session INTRA de l'entreprise, inscription non rattachée à une autre, financement effectif
 *     différent de `cpf`, aucune facture adressée au stagiaire. Sans employeur, elle reste visible
 *     (c'est le cas courant), sauf si la session a été inter ;
 *   · session INTER : seulement les inscriptions dont l'employeur est l'entreprise.
 */
export function inscriptionsVisiblesPar(perimetre: PerimetreClient): Prisma.EnrollmentWhereInput {
  return {
    OR: [
      ...parFiche<Prisma.EnrollmentWhereInput>(perimetre, (clientId, depuis) => ({
        ...(depuis ? { createdAt: depuis } : {}),
        session: { interEntreprises: false, clientId },
        facturesFormation: { none: { destinataire: "stagiaire" } },
        AND: [
          {
            OR: [
              { clientId: null, sessionId: { notIn: [...perimetre.sessionsJadisInter] } },
              { clientId: { in: idsDe(perimetre) } },
            ],
          },
          {
            OR: [
              { financementType: { in: FINANCEMENTS_VISIBLES_EN_INTRA } },
              { financementType: null, session: { financementType: null } },
              {
                financementType: null,
                session: { financementType: { in: FINANCEMENTS_VISIBLES_EN_INTRA } },
              },
            ],
          },
        ],
      })),
      ...parFiche<Prisma.EnrollmentWhereInput>(perimetre, (clientId, depuis) => ({
        ...(depuis ? { createdAt: depuis } : {}),
        session: { interEntreprises: true },
        clientId,
      })),
    ],
  };
}

const financementDe = (i: InscriptionLue): FinancementType | null =>
  financementTypeEffectif(i.financementType, i.session.financementType);

/** Intra : un financement non renseigné reste visible, seul le CPF est écarté. */
const financementVisibleEnIntra = (i: InscriptionLue): boolean => {
  const effectif = financementDe(i);
  return effectif === null || FINANCEMENTS_VISIBLES_EN_INTRA.includes(effectif);
};

const factureeAuStagiaire = (i: InscriptionLue): boolean =>
  i.facturesFormation.some((f) => f.destinataire === "stagiaire");

/** Le même contrat que `inscriptionsVisiblesPar`, sur une ligne déjà lue (équivalence testée). */
export function inscriptionEstVisible(perimetre: PerimetreClient, i: InscriptionLue): boolean {
  if (i.session.interEntreprises) {
    return appartientAuPerimetre(perimetre, i.clientId, i.createdAt);
  }
  return (
    appartientAuPerimetre(perimetre, i.session.clientId, i.createdAt) &&
    (i.clientId === null
      ? !perimetre.sessionsJadisInter.includes(i.sessionId)
      : idsDe(perimetre).includes(i.clientId)) &&
    financementVisibleEnIntra(i) &&
    !factureeAuStagiaire(i)
  );
}

/**
 * Le certificat de réalisation ne sort qu'en session INTRA de l'entreprise commanditaire : en inter, il
 * porte l'entreprise de la session. Un stagiaire effacé n'a plus de pièce ici.
 */
export function certificatEstVisible(perimetre: PerimetreClient, i: InscriptionLue): boolean {
  return (
    !i.session.interEntreprises &&
    i.trainee.deletedAt === null &&
    inscriptionEstVisible(perimetre, i)
  );
}

// ── 3. Les objets ────────────────────────────────────────────────────────────

/** Les séances du banc d'essai ne sont jamais des prestations. */
export function sessionsVisiblesPar(perimetre: PerimetreClient): Prisma.TrainingSessionWhereInput {
  return {
    ...HORS_ESSAI,
    OR: [
      ...clientEtDate(perimetre).map((c) => ({ interEntreprises: false, ...c })),
      { interEntreprises: true, enrollments: { some: inscriptionsVisiblesPar(perimetre) } },
    ],
  };
}

export function missionsVisiblesPar(perimetre: PerimetreClient): Prisma.AuditMissionWhereInput {
  return { OR: clientEtDate(perimetre) };
}

export function contratsCoachingVisiblesPar(
  perimetre: PerimetreClient,
): Prisma.CoachingContractWhereInput {
  return { OR: clientEtDate(perimetre) };
}

export function projetsVisiblesPar(perimetre: PerimetreClient): Prisma.ProjetWhereInput {
  return { id: { notIn: [...perimetre.projetsExclus] }, OR: clientEtDate(perimetre) };
}

// ── 4. Les pièces ────────────────────────────────────────────────────────────

const STATUTS_DEVIS_VISIBLES = clesVraies<DevisStatut>({
  brouillon: false,
  envoye: true,
  accepte: true,
  refuse: true,
  expire: true,
  transforme_convention: true,
});

const STATUTS_FACTURE_VISIBLES = clesVraies<FactureFormationStatut>({
  brouillon: false,
  emise: true,
  partiellement_payee: true,
  en_retard: true,
  payee: true,
  annulee: true,
});

export function devisVisiblesPar(perimetre: PerimetreClient): Prisma.DevisWhereInput {
  return { statut: { in: STATUTS_DEVIS_VISIBLES }, OR: clientEtDate(perimetre) };
}

export function devisEstVisible(
  perimetre: PerimetreClient,
  d: { readonly clientId: string; readonly statut: DevisStatut; readonly createdAt: Date },
): boolean {
  return (
    STATUTS_DEVIS_VISIBLES.includes(d.statut) &&
    appartientAuPerimetre(perimetre, d.clientId, d.createdAt)
  );
}

/** Vide si la fiche n'a pas de SIREN : la clause ne montre alors rien. */
const adresseeAuSiren = (p: PerimetreClient) =>
  p.siren === null ? [] : [{ destinataireSiret: { startsWith: p.siren } }];

/** Un SIREN ne dit pas de quelle fiche du périmètre vient la facture : la borne la plus tardive vaut. */
function bornePlusTardive(perimetre: PerimetreClient): { gte: Date } | undefined {
  const bornes = perimetre.fiches.flatMap((f) => (f.emisDepuis === null ? [] : [f.emisDepuis]));
  return bornes.length === 0
    ? undefined
    : { gte: new Date(Math.max(...bornes.map((d) => d.getTime()))) };
}

/** Factures d'origine (jamais un avoir) adressées à l'entreprise. Jamais celle d'une séance d'essai. */
function facturesDOrigine(perimetre: PerimetreClient): Prisma.FactureFormationWhereInput {
  const emise = (depuis: { gte: Date } | undefined) => (depuis ? { emiseAt: depuis } : {});
  return {
    avoirDeId: null,
    destinataire: "entreprise",
    statut: { in: STATUTS_FACTURE_VISIBLES },
    AND: [{ OR: [{ sessionId: null }, { session: HORS_ESSAI }] }],
    OR: [
      ...parFiche<Prisma.FactureFormationWhereInput>(perimetre, (clientId, depuis) => ({
        clientId,
        ...emise(depuis),
      })),
      // Facture historique d'une session intra : le client n'y est que par la session. Une facture de
      // place dont l'inscription a été supprimée a la même forme : le SIREN écrit dessus l'écarte.
      ...parFiche<Prisma.FactureFormationWhereInput>(perimetre, (clientId, depuis) => ({
        clientId: null,
        enrollmentId: null,
        session: {
          interEntreprises: false,
          clientId,
          id: { notIn: [...perimetre.sessionsJadisInter] },
        },
        OR: [{ destinataireSiret: null }, ...adresseeAuSiren(perimetre)],
        ...emise(depuis),
      })),
      // Facture d'une place : elle ne porte pas de client. Seul le SIREN à qui elle est adressée décide,
      // jamais l'inscription : elle a pu changer d'employeur depuis.
      ...adresseeAuSiren(perimetre).map((siren) => ({
        clientId: null,
        enrollmentId: { not: null },
        ...siren,
        ...emise(bornePlusTardive(perimetre)),
      })),
    ],
  };
}

/**
 * LA règle des factures : émise et `destinataire = entreprise`. La facture à l'OPCO n'est pas
 * servie (ADR 0086, Q5). Un avoir est visible si et seulement si sa facture d'origine l'est.
 */
export function facturesVisiblesPar(perimetre: PerimetreClient): Prisma.FactureFormationWhereInput {
  const origine = facturesDOrigine(perimetre);
  return { OR: [origine, { statut: { in: STATUTS_FACTURE_VISIBLES }, avoirDe: origine }] };
}

/**
 * Aucun inscrit que la pièce de session ne doit pas nommer à cette entreprise :
 *   · rattaché à un autre employeur (un employeur non renseigné n'en est pas un, NULL) ;
 *   · effacé ;
 *   · qui paie lui-même : CPF (financement effectif, l'inscription puis la session) ou facture à son nom.
 *     Le complément exact de ce que `inscriptionsVisiblesPar` admet.
 */
const aucunInscritANePasNommer = (p: PerimetreClient) => ({
  none: {
    OR: [
      { clientId: { notIn: idsDe(p) } },
      { trainee: { deletedAt: { not: null } } },
      { facturesFormation: { some: { destinataire: "stagiaire" as const } } },
      { financementType: { in: FINANCEMENTS_PERSONNELS } },
      { financementType: null, session: { financementType: { in: FINANCEMENTS_PERSONNELS } } },
    ],
  },
});

/**
 * Les sessions dont une pièce peut nommer TOUS les inscrits : jamais inter, d'après la même preuve que pour
 * les certificats, et aucun inscrit à ne pas nommer. Vaut pour les conventions, et pour la facture émise au
 * niveau de la session. Jamais une séance d'essai, ni une session d'avant l'information des stagiaires.
 *
 * ⚠️ N'exige pas que chaque inscrit ait REÇU l'information : SQL ne sait pas le dire ici. Qui lit ces
 * sessions le vérifie avec `informationsDe`.
 */
export function sessionsSansAutreEntreprise(
  perimetre: PerimetreClient,
): Prisma.TrainingSessionWhereInput {
  return {
    ...HORS_ESSAI,
    ...sessionsAuxNomsOuverts(),
    interEntreprises: false,
    clientId: { in: idsDe(perimetre) },
    id: { notIn: [...perimetre.sessionsJadisInter] },
    enrollments: aucunInscritANePasNommer(perimetre),
  };
}

/** Liste POSITIVE : tout autre type de pièce de session est tenu pour nommer les inscrits. */
const NE_NOMMENT_PERSONNE: readonly TypeDocument[] = ["programme"];

/**
 * Pièces de session.
 *   · Celle qui ne nomme personne : intra de l'entreprise, ou pièce portant l'entreprise.
 *   · Celle qui nomme les inscrits (les conventions) : seulement si la session est à l'entreprise et n'en a
 *     jamais mêlé une autre. Porter l'entreprise ne suffit pas : la convention d'une session inter la porte,
 *     et nomme aussi les salariés des autres. Sans session, rien ne le prouve : personne ne la voit.
 *     Et seulement si la session a commencé depuis l'information des stagiaires, que chacun l'a REÇUE, et
 *     qu'aucun n'est effacé ni ne paie lui-même.
 */
export function documentsDeSessionVisiblesPar(
  perimetre: PerimetreClient,
  types: readonly TypeDocument[],
  informations: InformationsSessions,
): Prisma.DocumentGenereWhereInput {
  const jamaisInter = { id: { notIn: [...perimetre.sessionsJadisInter] } };
  const informees = sessionsToutesInformees(informations);
  return {
    traineeId: null,
    OR: [
      {
        type: { in: types.filter((t) => NE_NOMMENT_PERSONNE.includes(t)) },
        OR: [
          ...clientEtDate(perimetre),
          ...parFiche<Prisma.DocumentGenereWhereInput>(perimetre, (clientId, depuis) => ({
            clientId: null,
            session: { interEntreprises: false, clientId, ...jamaisInter },
            ...(depuis ? { createdAt: depuis } : {}),
          })),
        ],
      },
      {
        type: { in: types.filter((t) => !NE_NOMMENT_PERSONNE.includes(t)) },
        AND: [{ OR: [{ clientId: null }, { clientId: { in: idsDe(perimetre) } }] }],
        OR: parFiche<Prisma.DocumentGenereWhereInput>(perimetre, (clientId, depuis) => ({
          session: {
            interEntreprises: false,
            clientId,
            id: { ...jamaisInter.id, in: informees },
            dateDebut: debutApresInformation(),
            enrollments: aucunInscritANePasNommer(perimetre),
          },
          ...(depuis ? { createdAt: depuis } : {}),
        })),
      },
    ],
  };
}

/**
 * Pièces nominatives : par couple (session, stagiaire), unique en base. Les inscriptions sont
 * REVÉRIFIÉES ici, quelle que soit la requête qui les a lues. Le coaching passe par
 * `coachingSessionId` et n'est jamais servi. Rien d'une session d'avant l'information des stagiaires, ni
 * d'un stagiaire qui ne l'a pas reçue.
 */
export function documentsNominatifsVisiblesPar(
  perimetre: PerimetreClient,
  types: readonly TypeDocument[],
  inscriptions: readonly InscriptionLue[],
  informations: InformationsSessions,
): Prisma.DocumentGenereWhereInput {
  // Une clause par session, pas une par stagiaire : leur nombre n'est pas borné.
  const parSession = new Map<string, string[]>();
  for (const i of inscriptions) {
    if (!certificatEstVisible(perimetre, i)) continue;
    if (!informations.get(i.sessionId)?.informes.has(i.traineeId)) continue;
    const stagiaires = parSession.get(i.sessionId);
    if (stagiaires) stagiaires.push(i.traineeId);
    else parSession.set(i.sessionId, [i.traineeId]);
  }
  if (parSession.size === 0) return AUCUNE_LIGNE;
  const couples = [...parSession].map(([sessionId, stagiaires]) => ({
    sessionId,
    traineeId: { in: stagiaires },
  }));
  return {
    type: { in: [...types] },
    coachingSessionId: null,
    session: { dateDebut: debutApresInformation() },
    AND: [{ OR: couples }, { OR: [{ clientId: null }, { clientId: { in: idsDe(perimetre) } }] }],
  };
}

/** Une clause par session, pas une par stagiaire : leur nombre n'est pas borné. */
function couplesSessionStagiaires(inscriptions: readonly InscriptionLue[]) {
  const parSession = new Map<string, string[]>();
  for (const i of inscriptions) {
    const stagiaires = parSession.get(i.sessionId);
    if (stagiaires) stagiaires.push(i.traineeId);
    else parSession.set(i.sessionId, [i.traineeId]);
  }
  return [...parSession].map(([sessionId, stagiaires]) => ({
    sessionId,
    traineeId: { in: stagiaires },
  }));
}

/**
 * Les certificats des salariés de l'entreprise inscrits en session inter : jamais servis ici, ils sont remis
 * autrement. Seules SES inscriptions sont lues. Sert à le dire, jamais à les montrer.
 */
export function certificatsRemisAutrement(
  perimetre: PerimetreClient,
  types: readonly TypeDocument[],
  inscriptions: readonly InscriptionLue[],
): Prisma.DocumentGenereWhereInput {
  const couples = couplesSessionStagiaires(
    inscriptions.filter((i) => i.session.interEntreprises && inscriptionEstVisible(perimetre, i)),
  );
  if (couples.length === 0 || types.length === 0) return AUCUNE_LIGNE;
  return { type: { in: [...types] }, coachingSessionId: null, OR: couples };
}

/**
 * Les conventions d'une session de l'entreprise retenues parce qu'un inscrit n'est pas prouvé informé. Sert
 * à le dire, y compris quand la session n'appartient à aucune prestation montrée.
 */
export function conventionsRetenues(
  perimetre: PerimetreClient,
  types: readonly TypeDocument[],
  informations: InformationsSessions,
): Prisma.DocumentGenereWhereInput {
  const jadisInter = new Set(perimetre.sessionsJadisInter);
  const retenues = [...informations].flatMap(([id, i]) =>
    i.tousInformes || jadisInter.has(id) ? [] : [id],
  );
  const nominatifs = types.filter((t) => !NE_NOMMENT_PERSONNE.includes(t));
  if (retenues.length === 0 || nominatifs.length === 0) return AUCUNE_LIGNE;
  return {
    type: { in: nominatifs },
    traineeId: null,
    sessionId: { in: retenues },
    // `informations` couvre aussi des sessions inter : seules les siennes, jamais inter.
    session: { interEntreprises: false, clientId: { in: idsDe(perimetre) } },
    OR: [{ clientId: null }, { clientId: { in: idsDe(perimetre) } }],
  };
}

// ── 5. Les documents de projet ───────────────────────────────────────────────

/**
 * Le compte rendu, et lui seul. Exhaustif : une nature ajoutée demain ne compile pas tant qu'elle n'est pas
 * classée. `pdf` et `autre` restent dehors : un devis dont on a laissé deviner la nature devient `pdf`.
 * En ouvrir une autre demande aussi son titre dans `espace-client/lecture/presentation.ts`.
 */
const NATURES_MONTREES = clesVraies<NatureDocumentProjet>({
  compte_rendu: true,
  pdf: false,
  autre: false,
  devis: false,
  email: false,
  note: false,
  page_en_ligne: false,
});

/** Ni page, ni e-mail, ni texte : un `.eml` peut contenir un échange interne. */
const FORMATS_MONTRES = clesVraies<FormatFichierDocument>({
  pdf: true,
  docx: true,
  xlsx: true,
  pptx: true,
  png: true,
  jpg: true,
  html: false,
  eml: false,
  txt: false,
  md: false,
  csv: false,
});

/** Un coaching est l'affaire d'une personne : rien n'en sort vers son entreprise. */
const TYPES_DE_PROJET_MONTRES = clesVraies<TypePrestation>({
  formation: true,
  audit: true,
  coaching: false,
  integration_automatisation: true,
  site_internet: true,
  conference: true,
  autre: true,
});
const ACTIVITES_DE_PROJET_MONTREES = clesVraies<ActiviteFacturation>({
  formation: true,
  un_a_un: false,
  audit: true,
  implementation: true,
  site_web: true,
});

/** Tout ce qui décide si un projet peut montrer ses documents. Ni titre, ni montant. */
export const SELECT_PROJET_A_DOCUMENTS = {
  id: true,
  clientId: true,
  createdAt: true,
  activite: true,
  suivi: { select: { type: true } },
} satisfies Prisma.ProjetSelect;

export type ProjetADocuments = Prisma.ProjetGetPayload<{
  select: typeof SELECT_PROJET_A_DOCUMENTS;
}> & {
  /**
   * Un de ses devis est celui d'un coaching. Aucune clé ne relie un projet à un contrat de coaching : le
   * devis est le seul chemin. Sans valeur par défaut : l'oublier montrerait un coaching.
   */
  readonly devisDeCoaching: boolean;
};

/** Un devis qui fait du projet un coaching : facturé en un à un, ou dont une séance de coaching est née. */
export const DEVIS_DE_COACHING = {
  OR: [{ activite: "un_a_un" }, { coachingSessions: { some: {} } }],
} satisfies Prisma.DevisWhereInput;

/** Un projet sans suivi n'a pas de type connu : aucun de ses documents ne sort. */
export function projetsADocuments(perimetre: PerimetreClient): Prisma.ProjetWhereInput {
  return {
    AND: [
      projetsVisiblesPar(perimetre),
      { createdAt: { gte: TRACE_SURE_DEPUIS } },
      { suivi: { type: { in: TYPES_DE_PROJET_MONTRES } } },
      { OR: [{ activite: null }, { activite: { in: ACTIVITES_DE_PROJET_MONTREES } }] },
    ],
  };
}

/** Le même contrat que `projetsADocuments`, sur une ligne déjà lue, plus le devis (équivalence testée). */
export function projetMontreSesDocuments(perimetre: PerimetreClient, p: ProjetADocuments): boolean {
  return (
    !perimetre.projetsExclus.includes(p.id) &&
    appartientAuPerimetre(perimetre, p.clientId, p.createdAt) &&
    p.createdAt >= TRACE_SURE_DEPUIS &&
    p.suivi !== null &&
    (TYPES_DE_PROJET_MONTRES as readonly string[]).includes(p.suivi.type) &&
    (p.activite === null || ACTIVITES_DE_PROJET_MONTREES.includes(p.activite)) &&
    !p.devisDeCoaching
  );
}

/**
 * LA clause des documents de projet, pour lister, trouver et servir : un compte rendu déclaré envoyé au
 * client, en fichier, sain, non archivé, assez récent, d'un projet qui montre ses documents. Les projets
 * sont REVÉRIFIÉS ici, quelle que soit la requête qui les a lus.
 */
export function documentsProjetVisiblesPar(
  perimetre: PerimetreClient,
  projets: readonly ProjetADocuments[],
): Prisma.DocumentProjetWhereInput {
  const ids = projets.filter((p) => projetMontreSesDocuments(perimetre, p)).map((p) => p.id);
  if (ids.length === 0) return AUCUNE_LIGNE;
  return {
    cote: "envoye_au_client",
    envoyeLe: { not: null },
    nature: { in: NATURES_MONTREES },
    lienUrl: null,
    fichierFormat: { in: FORMATS_MONTRES },
    archiveLe: null,
    analyseAntivirus: "sain",
    projetId: { in: ids },
    createdAt: { gte: DOCUMENTS_SURS_DEPUIS },
    OR: clientEtDate(perimetre),
  };
}
