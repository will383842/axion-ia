/**
 * Le super administrateur ouvre, puis clôt, l'examen d'un appel déclaré (`team_member_demande_appels`).
 *
 * Fichier NON BRANCHÉ à une page. Ordre fixe, tenu par `ouvrirExamen` et `cloreExamen` :
 *   1. session, puis rôle ET statut relus en base (super_admin actif seulement) ; 2. interrupteur relu (éteint par
 *   défaut, injecté) ; 3. validation ; 4. transaction Serializable, relancée sur conflit de sérialisation, verrou de la
 *   demande en PREMIÈRE requête, heure lue dans la fonction relancée ; 5. trace ; 6. rafraîchissement (injecté).
 *
 * Ouverture : `controle` coherent ou a_controler (date vide) → doute. Clôture : doute → coherent (maintenir) ou non_retenue. La clôture réécrit
 * `controle_at` et `controle_par` : la date d'ouverture reste donc dans TeamMemberEvent (date, identifiants, codes) ;
 * le motif d'ouverture reste dans le texte chiffré, où celui de clôture s'ajoute à la suite.
 *
 * AUCUNE décision automatique, aucun compteur ni statistique par apporteur. Seul e-mail : à la clôture « ne pas
 * retenir », le courrier à l'APPORTEUR (faits, droit de contester, réponse sous trente jours : `courrier-examen-defavorable.ts`),
 * envoyé APRÈS la transaction ; jamais à l'entreprise ; jamais le motif interne. Suites sur la commission
 * (`appel-non-retenu.ts`, après la transaction) : « ne pas retenir » passe la présentation née de l'appel à « dementie »
 * dans la MÊME transaction, puis applique ses suites (rejouables au passage quotidien) ; l'ouverture ne touche rien,
 * elle alerte seulement si une commission liée est déjà versée. Aucun `delete`. Une ligne remplacée par une
 * correction n'est pas examinable.
 */
import { z } from "zod";

import { dechiffrerParole } from "@/lib/chiffrer-parole";
import { prisma } from "@/lib/prisma";
import {
  verrouillerDemande as verrouillerSirenEtDemande,
  REGIME_APPEL_V4,
} from "@/features/apporteurs-reseau/option-appel";
import {
  avecRelanceSerialisation,
  estConflitSerialisation,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import { CONTROLE_EN_EXAMEN, cheminsARafraichir } from "./appel-equipe";
import { controlerEtReserverContact, type MotifATrancher } from "./controles-contact";
import { ACTION_COURRIER_EXAMEN, FAITS_MAX, FAITS_MIN } from "./courrier-examen-defavorable-pur";
import { MOTIF_EXAMEN_MAX, MOTIF_EXAMEN_MIN } from "./examen-appel-delai";
import { preparerParoleAppel } from "./parole-appel";

export { CONTROLE_EN_EXAMEN };
export const CONTROLE_COHERENT = "coherent";
/** Un appel noté par l'apporteur naît « a_controler » : l'équipe peut l'examiner, comme une ligne « coherent ». */
const CONTROLE_A_CONTROLER = "a_controler";
const CONTROLES_OUVRABLES = [CONTROLE_COHERENT, CONTROLE_A_CONTROLER];
export const CONTROLE_NON_RETENUE = "non_retenue";
export { MOTIF_EXAMEN_MAX, MOTIF_EXAMEN_MIN };
const DECISIONS = ["maintenir", "ne_pas_retenir"] as const;
export type Decision = (typeof DECISIONS)[number];

type CodeRefusExamen =
  | "acces_refuse"
  | "interrupteur_eteint"
  | "saisie_invalide"
  | "motif_court"
  | "faits_manquants"
  | "deja_ouvert"
  | "deja_clos"
  | "conflit"
  | "introuvable";

const MESSAGES_EXAMEN: Readonly<Record<CodeRefusExamen | "erreur", string>> = {
  acces_refuse: "Accès réservé au super administrateur.",
  interrupteur_eteint: "L'examen des appels n'est pas ouvert pour le moment.",
  saisie_invalide: "L'examen n'a pas été modifié. Vérifiez les champs du formulaire.",
  motif_court: `Le motif doit faire au moins ${MOTIF_EXAMEN_MIN} caractères.`,
  faits_manquants: `Écrivez les faits qui seront communiqués à l'apporteur (${FAITS_MIN} caractères au moins). Ce texte est envoyé tel quel.`,
  deja_ouvert: "Un examen est déjà ouvert sur cet appel.",
  deja_clos: "L'examen de cet appel est déjà clos.",
  conflit:
    "Le journal a changé pendant votre saisie. Rien n'a été écrit : relisez-le, votre texte est gardé.",
  introuvable: "Cet appel est introuvable, remplacé par une correction, ou sans examen ouvert.",
  erreur: "L'examen n'a pas été modifié. Votre texte est gardé : réessayez.",
};

export type ResultatExamen =
  | {
      ok: true;
      message: string;
      ligneId: string;
      /** Vrai : l'examen est clos, mais le courrier à l'apporteur n'est pas parti (rejoué, l'équipe est prévenue). */
      courrierNonParti?: true;
      /** Vrai : l'examen est écrit, mais la suite sur la commission n'a pas pu se faire (l'équipe est prévenue). */
      suiteEchouee?: true;
    }
  | {
      ok: false;
      code: CodeRefusExamen | "erreur";
      message: string;
      /** Refus « conflit » : la vraie dernière ligne du journal (vide = aucune). */
      derniereLigneId?: string | null;
    };

interface SessionExamen {
  readonly userId: string;
  readonly role: string;
}

interface LigneExamen {
  id: string;
  auteur?: string;
  nature?: string;
  demandeId: string;
  declareAt: Date;
  controle: string;
  controleAt: Date | null;
  controleMotif: string | null;
}
interface DemandeExamen {
  memberId: string;
  siren?: string | null;
  siret?: string | null;
  apporteurId?: string | null;
  submissionId?: string;
  repriseAt?: Date | null;
  regime: string;
  presentationId: string | null;
  appelContactId: string | null;
}
/** @internal Forme minimale de la transaction, pour les essais. */
export interface TxExamen {
  $queryRaw(...a: unknown[]): Promise<unknown>;
  $executeRaw(...a: unknown[]): Promise<number>;
  teamMemberDemande: {
    findUnique(a: Record<string, unknown>): Promise<DemandeExamen | null>;
    updateMany(a: Record<string, unknown>): Promise<{ count: number }>;
  };
  /** Les faits du courrier sont gardés (chiffrés) dans la transaction de clôture : un rejeu sait quoi envoyer. */
  teamMemberEvent?: { create(a: { data: Record<string, unknown> }): Promise<unknown> };
  /** La fiche existe-t-elle encore ? Une page retirée laisse la demande ; la trace ne s'y rattache alors pas. */
  teamMember?: { findUnique(a: Record<string, unknown>): Promise<{ id: string } | null> };
  presentationEntreprise: {
    findUnique(a: Record<string, unknown>): Promise<{ recueAt: Date } | null>;
    updateMany(a: Record<string, unknown>): Promise<{ count: number }>;
  };
  apporteurAffectationForcee: {
    findFirst(a: Record<string, unknown>): Promise<{ presentationId: string } | null>;
  };
  teamMemberDemandeAppel: {
    findUnique(a: Record<string, unknown>): Promise<LigneExamen | null>;
    findFirst(a: Record<string, unknown>): Promise<{ id: string } | null>;
    updateMany(a: Record<string, unknown>): Promise<{ count: number }>;
  };
}
/** @internal Forme minimale de la base, pour les essais. */
export interface DbExamen {
  $transaction<T>(
    fn: (tx: TxExamen) => Promise<T>,
    options?: { isolationLevel: string },
  ): Promise<T>;
  adminUser: {
    findUnique(a: Record<string, unknown>): Promise<{ role: string; status: string } | null>;
  };
  /** Lecture du SIREN HORS transaction : il sert à poser les verrous dans le bon ordre (relu sous verrou). */
  teamMemberDemande: {
    findUnique(a: Record<string, unknown>): Promise<{
      siren: string | null;
      siret: string | null;
    } | null>;
  };
  teamMemberEvent: { create(a: { data: Record<string, unknown> }): Promise<unknown> };
}
/** Ce que les suites sur la commission ont réellement fait (compteurs seulement). */
interface BilanSuite {
  readonly applique?: boolean;
  readonly annulees?: number;
  readonly retenues?: number;
  readonly dejaVersees?: number;
  /** Vrai seulement si l'alerte « déjà versée » est réellement partie (ou déjà partie plus tôt). */
  readonly alerte?: boolean;
}

/** Les deux portes d'une suite : l'alerte d'échec dit laquelle, car la reprise n'est pas la même. */
export type EtapeSuite = "ouverture" | "cloture";
export interface DepsExamen {
  readonly session: () => Promise<SessionExamen | null>;
  /** Éteint par défaut : `equipe.console_appels` est passé par dépendance. */
  readonly interrupteur: () => Promise<boolean>;
  readonly db: DbExamen;
  /**
   * Suites sur la commission, APRÈS la transaction et la trace. Facultatives : sans elles, l'examen s'écrit seul
   * (les suites sont rejouées par le passage quotidien). Une panne ne défait jamais l'examen.
   */
  readonly suites?: {
    readonly apresOuverture?: (presentationId: string) => Promise<unknown>;
    readonly apresNonRetenu?: (presentationId: string) => Promise<BilanSuite | void>;
    /** Prévient l'équipe quand une suite échoue : un code et un identifiant, jamais un texte ni un motif. */
    readonly alerterEchec?: (
      presentationId: string,
      code: string,
      etape: EtapeSuite,
    ) => Promise<unknown>;
  };
  readonly revalider: (chemins: readonly string[]) => void;
  /**
   * Courrier à l'apporteur après une clôture « non retenu », APRÈS la transaction. « echec » : rejoué et signalé.
   * Absent : aucun courrier (les essais qui ne le visent pas).
   */
  readonly courrierNonRetenu?: (e: {
    demandeId: string;
    ligneId: string;
    faits: string;
  }) => Promise<"envoye" | "deja" | "retenu" | "echec">;
  /**
   * Décision « maintenir » communiquée à l'apporteur (A10b), APRÈS la transaction. Derrière l'interrupteur des e-mails de
   * suivi des demandes d'appel ; ne lève jamais d'échec visible : l'examen est écrit. « ne pas retenir » a son courrier.
   */
  readonly decisionMaintenue?: (e: { ligneId: string }) => Promise<unknown>;
  /** Prévient l'équipe d'un courrier non parti : identifiants seulement. */
  readonly alerterCourrierNonParti?: (demandeId: string, ligneId: string) => Promise<unknown>;
  readonly maintenant: () => Date;
  /** E-mail « réservée » à l'apporteur, APRÈS la transaction, quand la clôture « maintenir » pose la réservation. */
  readonly apresReservation?: (e: {
    demandeId: string;
    presentationId: string;
    contactAt: Date;
  }) => Promise<void>;
  /** Prévient l'équipe quand la réservation est impossible à la clôture : un code et un identifiant seulement. */
  readonly alerterReservationImpossible?: (
    demandeId: string,
    motif: MotifATrancher,
  ) => Promise<unknown>;
}

/** Textes écrits pour l'apporteur (jamais le motif interne) quand l'équipe maintient une déclaration d'appel. */
export const DECISION_MAINTENUE_TEXTE = "Nous maintenons l'appel que vous avez noté.";
export const DECISION_MAINTENUE_MOTIF =
  "Après examen, il est cohérent avec ce que nous savons de la demande.";

const interrupteurExamenEteint = async (): Promise<boolean> => false;

export function depsExamenParDefaut(
  extra: Pick<DepsExamen, "session" | "revalider"> & Partial<Pick<DepsExamen, "interrupteur">>,
): DepsExamen {
  return {
    interrupteur: interrupteurExamenEteint,
    db: prisma as unknown as DbExamen,
    suites: {
      // Importé à l'appel : le module des suites tire la facturation, qu'une page d'examen ne charge pas au démarrage.
      apresOuverture: async (id) =>
        (await import("@/features/apporteurs-reseau/appel-non-retenu")).alerterSiDejaVerse(id),
      apresNonRetenu: async (id) =>
        (await import("@/features/apporteurs-reseau/appel-non-retenu")).appliquerAppelNonRetenu(id),
      alerterEchec: async (id, code, etape) => {
        const jobId = `appel-suite-echec-${etape}-${id}`;
        const { alerteInterne } = await import("@/features/apporteurs-reseau/alerte-interne");
        const partie = await alerteInterne({
          jobId,
          code: "apporteur_appel_suite_echec",
          titre: "Suite d'un examen d'appel à reprendre",
          message:
            etape === "cloture"
              ? `La suite sur la commission n'a pas pu être faite (code ${code}). Elle sera rejouée au passage quotidien : à vérifier dans la console (Apporteurs › Commissions).`
              : `La suite de l'ouverture d'un examen n'a pas pu être faite (code ${code}). Rien ne sera rejoué seul : à vérifier à la main dans la console (Apporteurs › Commissions).`,
          cibleType: "PresentationEntreprise",
          cibleId: id,
          niveau: "important",
          chemin: "apporteurs/commissions",
          maintenant: new Date(),
        });
        if (partie) return true;
        // Faux = déjà envoyée (l'équipe est prévenue) ou mise en file en panne (elle ne l'est pas) : on relit la clé.
        const { dejaEnvoye } = await import("@/features/apporteurs-reseau/commissions");
        return dejaEnvoye(jobId);
      },
    },
    maintenant: () => new Date(),
    courrierNonRetenu: async (e) =>
      (await import("./courrier-examen-defavorable")).envoyerCourrierExamen(e),
    decisionMaintenue: async (e) =>
      (await import("./emetteurs-appel")).emettreDecisionDeclaration(
        e.ligneId,
        DECISION_MAINTENUE_TEXTE,
        DECISION_MAINTENUE_MOTIF,
      ),
    alerterCourrierNonParti: async (demandeId, ligneId) =>
      (await import("./courrier-examen-defavorable")).signalerCourrierExamenNonParti(
        demandeId,
        ligneId,
      ),
    // Importé à l'appel : le module des messages tire la file d'e-mails, qu'une page d'examen ne charge pas au démarrage.
    apresReservation: async (e) =>
      (await import("./messages-gestes-appel")).apresReservationTardive(e),
    alerterReservationImpossible: async (demandeId, motif) => {
      const { alerteInterne } = await import("@/features/apporteurs-reseau/alerte-interne");
      return alerteInterne({
        jobId: `appel-examen-reservation-impossible-${demandeId}`,
        code: "apporteur_appel_reservation_a_trancher",
        titre: "Réservation à trancher après un examen d'appel",
        message: `L'examen est clos « maintenu », mais la réservation n'a pas pu être posée (code ${motif}). L'équipe doit trancher dans la console (Apporteurs › Entreprises).`,
        cibleType: "TeamMemberDemande",
        cibleId: demandeId,
        niveau: "important",
        chemin: "apporteurs/commissions",
        maintenant: new Date(),
      });
    },
    ...extra,
  };
}

class Refus extends Error {
  constructor(
    readonly code: CodeRefusExamen,
    readonly derniereLigneId?: string | null,
  ) {
    super(code);
  }
}
const refus = (code: CodeRefusExamen, derniereLigneId?: string | null): ResultatExamen => ({
  ok: false,
  code,
  message: MESSAGES_EXAMEN[code],
  ...(derniereLigneId === undefined ? {} : { derniereLigneId }),
});

const uuid = z.string().uuid();
const entreeBase = {
  demandeId: uuid,
  ligneId: uuid,
  /** Dernière ligne du journal vue par l'écran ; vide = aucune. */
  derniereLigneId: uuid.nullable(),
  motif: z.string().nullable(),
};
const ouvertureSchema = z.object(entreeBase).strict();
const clotureSchema = z
  .object({ ...entreeBase, decision: z.enum(DECISIONS), faits: z.string().nullable().optional() })
  .strict();

/** Les faits : blancs répétés ramenés à un, retours de ligne gardés. Vides ou trop courts : refusés. */
function validerFaits(
  brut: string | null | undefined,
): { ok: true; faits: string } | { ok: false } {
  const faits = (brut ?? "").replace(/\r\n?/g, "\n").trim();
  if (faits.replace(/\s+/g, " ").length < FAITS_MIN) return { ok: false };
  return { ok: true, faits };
}

type Valide<T> = { ok: true; v: T; motif: string } | { ok: false; r: ResultatExamen };

/** Validation seule, sans base. Le saut de ligne du navigateur (CRLF) est ramené à un seul caractère. */
function valider<S extends z.ZodTypeAny>(schema: S, brut: unknown): Valide<z.infer<S>> {
  const p = schema.safeParse(brut);
  if (!p.success) return { ok: false, r: refus("saisie_invalide") };
  const motif = ((p.data.motif as string | null) ?? "").replace(/\r\n?/g, "\n").trim();
  // Les blancs répétés ne comptent que pour un : deux lettres et treize espaces ne font pas un motif.
  if (motif.replace(/\s+/g, " ").length < MOTIF_EXAMEN_MIN)
    return { ok: false, r: refus("motif_court") };
  if (motif.length > MOTIF_EXAMEN_MAX) return { ok: false, r: refus("saisie_invalide") };
  return { ok: true, v: p.data, motif };
}

/** Session, puis rôle ET statut relus en base : la session seule ne suffit pas. */
async function acces(
  d: Pick<DepsExamen, "session" | "interrupteur" | "db">,
): Promise<{ s: SessionExamen } | { r: ResultatExamen }> {
  const s = await d.session().catch(() => null);
  if (!s || s.role !== "super_admin") return { r: refus("acces_refuse") };
  try {
    const u = await d.db.adminUser.findUnique({
      where: { id: s.userId },
      select: { role: true, status: true },
    });
    if (!u || u.role !== "super_admin" || u.status !== "active")
      return { r: refus("acces_refuse") };
  } catch {
    return { r: refus("acces_refuse") }; // illisible = refusé
  }
  let ouvert = false;
  try {
    ouvert = (await d.interrupteur()) === true;
  } catch {
    ouvert = false; // illisible = éteint
  }
  return ouvert ? { s } : { r: refus("interrupteur_eteint") };
}

class SirenChange extends Error {}
const TENTATIVES_SIREN = 3;
const sirenNet = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim();
  return /^\d{9}$/.test(t) ? t : null;
};
const sirenDe = (l: { siren?: string | null; siret?: string | null }): string | null =>
  sirenNet(l.siren) ?? sirenNet(l.siret?.slice(0, 9));

/**
 * Verrous de la demande, PREMIÈRE requête de la transaction, dans le même ordre que les gestes de l'équipe et de
 * l'apporteur : verrous consultatifs du SIREN puis de la demande (`verrouillerDemande` partagé), puis la ligne en
 * `FOR UPDATE`. La ligne n'est verrouillée qu'APRÈS les verrous consultatifs : aucun geste ne la tient en attendant
 * un verrou du SIREN, donc aucun interblocage. Rend la demande (membre pour la trace, lien vers la présentation).
 */
async function verrouillerDemande(
  tx: TxExamen,
  demandeId: string,
  sirenLu: string | null,
): Promise<DemandeExamen> {
  await verrouillerSirenEtDemande(tx as never, {
    siren: [sirenLu],
    demandeId,
    avecDemande: true,
  });
  await tx.$queryRaw`SELECT id FROM team_member_demandes WHERE id = ${demandeId}::uuid FOR UPDATE`;
  const dem = await tx.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: {
      memberId: true,
      regime: true,
      presentationId: true,
      appelContactId: true,
      siren: true,
      siret: true,
      apporteurId: true,
      submissionId: true,
      repriseAt: true,
    },
  });
  if (!dem) throw new Refus("introuvable");
  if (sirenDe(dem) !== sirenLu) throw new SirenChange();
  return dem;
}

/** Transaction Serializable relancée sur conflit ; SIREN lu hors transaction, relu sous verrou (changé = on recommence). */
async function sousVerrous<T>(
  d: Pick<DepsExamen, "db">,
  demandeId: string,
  corps: (tx: TxExamen, dem: DemandeExamen, sirenSous: string | null) => Promise<T>,
): Promise<T> {
  for (let essai = 1; ; essai++) {
    const lue = await d.db.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: { siren: true, siret: true },
    });
    const sirenLu = lue ? sirenDe(lue) : null;
    try {
      return await avecRelanceSerialisation(() =>
        d.db.$transaction(async (tx) => {
          const dem = await verrouillerDemande(tx, demandeId, sirenLu);
          return corps(tx, dem, sirenLu);
        }, OPTIONS_SERIALIZABLE),
      );
    } catch (err) {
      if (err instanceof SirenChange && essai < TENTATIVES_SIREN) continue;
      if (err instanceof SirenChange) throw new Refus("conflit");
      throw err;
    }
  }
}

/** Statuts d'une présentation que « ne pas retenir » fait passer à « dementie » (ceux du constat de manquement). */
const STATUTS_DEMENTIBLES = ["reservee", "confirmee", "terminee"];

/**
 * La présentation NÉE de cet appel, par la règle exacte d'`examen-commission.ts` : la demande est de régime `appel_v4`,
 * sa ligne `appelContactId` est celle examinée, la présentation a été reçue à la date de déclaration de la ligne et n'a
 * pas d'affectation forcée. Sinon `null` : rien d'autre n'est jamais touché. Lu sous le verrou de la demande.
 */
async function presentationNeeDeLAppel(
  tx: TxExamen,
  dem: DemandeExamen,
  ligne: LigneExamen,
): Promise<string | null> {
  if (dem.regime !== "appel_v4" || !dem.presentationId || dem.appelContactId !== ligne.id)
    return null;
  const p = await tx.presentationEntreprise.findUnique({
    where: { id: dem.presentationId },
    select: { recueAt: true },
  });
  if (!p || p.recueAt.getTime() !== ligne.declareAt.getTime()) return null;
  const forcee = await tx.apporteurAffectationForcee.findFirst({
    where: { presentationId: dem.presentationId },
    select: { presentationId: true },
  });
  return forcee ? null : dem.presentationId;
}

/** La ligne, sa demande, son remplacement éventuel et la dernière ligne vue : tout relu sous le verrou. */
async function lireLigne(
  tx: TxExamen,
  e: { demandeId: string; ligneId: string; derniereLigneId: string | null },
) {
  const ligne = await tx.teamMemberDemandeAppel.findUnique({
    where: { id: e.ligneId },
    select: {
      id: true,
      demandeId: true,
      declareAt: true,
      auteur: true,
      nature: true,
      controle: true,
      controleAt: true,
      controleMotif: true,
    },
  });
  if (!ligne || ligne.demandeId !== e.demandeId) throw new Refus("introuvable");
  const derniere = await tx.teamMemberDemandeAppel.findFirst({
    where: { demandeId: e.demandeId },
    orderBy: [{ declareAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  if ((derniere?.id ?? null) !== e.derniereLigneId)
    throw new Refus("conflit", derniere?.id ?? null);
  const remplacee = await tx.teamMemberDemandeAppel.findFirst({
    where: { remplaceId: e.ligneId },
    select: { id: true },
  });
  if (remplacee) throw new Refus("conflit", derniere?.id ?? null);
  return ligne;
}

function enRefus(e: unknown): ResultatExamen {
  if (e instanceof Refus) return refus(e.code, e.derniereLigneId);
  if (
    estConflitSerialisation(e) ||
    (e as { name?: unknown } | null)?.name === "ConflitSerialisationError"
  )
    return refus("conflit");
  // Journal technique : le seul code d'erreur, jamais le message ni une donnée.
  const code = (e as { code?: unknown } | null)?.code ?? (e instanceof Error ? e.name : "inconnu");
  console.error("[examen-appel] erreur inattendue", { code: String(code).slice(0, 40) });
  return { ok: false, code: "erreur", message: MESSAGES_EXAMEN.erreur };
}

async function trace(
  d: DepsExamen,
  memberId: string,
  action: string,
  s: SessionExamen,
  details: object,
) {
  try {
    // Dates, identifiants et codes fermés seulement : jamais le motif.
    await d.db.teamMemberEvent.create({ data: { memberId, action, actor: s.userId, details } });
  } catch {
    // La trace manque, l'examen est écrit : on ne le défait pas.
  }
}

type IssueSuite =
  { fait: true; bilan: BilanSuite | undefined } | { fait: false; prevenue: boolean };

/**
 * Suite sur la commission, après la transaction : une panne est journalisée (code seul), l'équipe est prévenue
 * (code et identifiant seulement), l'examen reste écrit.
 */
async function suite(
  d: DepsExamen,
  f: ((presentationId: string) => Promise<unknown>) | undefined,
  presentationId: string,
  etape: EtapeSuite,
): Promise<IssueSuite> {
  if (!f) return { fait: true, bilan: undefined };
  try {
    const bilan = await f(presentationId);
    // L'alerte « déjà versée » ne lève jamais : elle rend « erreur ». Rien n'est parti = la suite a échoué.
    if (bilan === "erreur") throw Object.assign(new Error("alerte"), { code: "alerte_non_partie" });
    return {
      fait: true,
      bilan: bilan && typeof bilan === "object" ? (bilan as BilanSuite) : undefined,
    };
  } catch (err) {
    const code = String(
      (err as { code?: unknown } | null)?.code ?? (err instanceof Error ? err.name : "inconnu"),
    ).slice(0, 40);
    console.error("[examen-appel] suite sur la commission non faite", { code });
    let prevenue = false;
    try {
      // Seul un « vrai » prouve que l'alerte est partie (ou l'était déjà) : sans lui, l'écran ne dit pas « prévenue ».
      prevenue = (await d.suites?.alerterEchec?.(presentationId, code, etape)) === true;
    } catch {
      // L'alerte manque aussi : l'écran le dit.
    }
    return { fait: false, prevenue };
  }
}

const MESSAGE_SUITE_ECHEC =
  "La suite sur la commission n'a pas pu être faite. L'examen est bien enregistré, l'équipe est prévenue.";
const MESSAGE_SUITE_ECHEC_SANS_ALERTE =
  "La suite sur la commission n'a pas pu être faite. L'examen est bien enregistré, mais l'équipe n'a pas pu être prévenue : à vérifier dans Apporteurs › Commissions.";
const messageEchec = (i: { prevenue: boolean }): string =>
  i.prevenue ? MESSAGE_SUITE_ECHEC : MESSAGE_SUITE_ECHEC_SANS_ALERTE;
const MESSAGE_VERSEE_PREVENUE =
  "une commission déjà versée est laissée telle quelle, l'équipe est prévenue";
const MESSAGE_VERSEE_A_EXAMINER =
  "une commission déjà versée est laissée telle quelle, à examiner dans Apporteurs › Commissions";

/** Ce qui s'est réellement passé après « Ne pas retenir », dit en clair. */
function messageNonRetenu(presentationId: string | null, issue: IssueSuite | null): string {
  if (!presentationId)
    return "Appel non retenu. Aucune présentation n'était liée à cet appel : rien d'autre n'a changé.";
  const debut = "Appel non retenu. La présentation liée à cet appel est terminée.";
  if (!issue || !issue.fait) return `${debut} ${messageEchec(issue ?? { prevenue: false })}`;
  const b = issue.bilan;
  if (!b || b.applique === false) return `${debut} Aucune commission n'a été modifiée.`;
  const faits: string[] = [];
  if (b.annulees) faits.push("la commission non facturée est annulée");
  if (b.retenues) faits.push("la commission facturée est reprise par un avoir");
  if (b.dejaVersees)
    faits.push(b.alerte === true ? MESSAGE_VERSEE_PREVENUE : MESSAGE_VERSEE_A_EXAMINER);
  if (faits.length === 0) return `${debut} Aucune commission n'a été modifiée.`;
  const phrase = faits.join(" ; ");
  return `${debut} ${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
}

const ETIQUETTE_OUVERTURE = "Ouverture : ";
const ETIQUETTE_CLOTURE: Record<Decision, string> = {
  maintenir: "\nClôture (maintenu) : ",
  ne_pas_retenir: "\nClôture (non retenu) : ",
};

export async function ouvrirExamen(
  brut: unknown,
  d: DepsExamen,
  adminPath: (s: string) => string,
): Promise<ResultatExamen> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const v = valider(ouvertureSchema, brut);
  if (!v.ok) return v.r;
  const e = v.v;

  let memberId: string;
  let ouvertAt: Date;
  let presentationId: string | null;
  try {
    const sorti = await sousVerrous(d, e.demandeId, async (tx, dem) => {
      const maintenant = d.maintenant(); // lue ICI : une relance relit l'heure
      const ligne = await lireLigne(tx, e);
      if (ligne.controle === CONTROLE_EN_EXAMEN) throw new Refus("deja_ouvert");
      if (!CONTROLES_OUVRABLES.includes(ligne.controle) || ligne.controleAt !== null)
        throw new Refus("deja_clos");
      const r = await tx.teamMemberDemandeAppel.updateMany({
        where: { id: e.ligneId, controle: { in: CONTROLES_OUVRABLES }, controleAt: null },
        data: {
          controle: CONTROLE_EN_EXAMEN,
          controleAt: maintenant,
          controlePar: a.s.userId,
          controleMotif: preparerParoleAppel("controleMotif", ETIQUETTE_OUVERTURE + v.motif),
        },
      });
      if (r.count !== 1) throw new Refus("deja_ouvert");
      return {
        membre: dem.memberId,
        maintenant,
        presentationId: await presentationNeeDeLAppel(tx, dem, ligne),
      };
    });
    memberId = sorti.membre;
    ouvertAt = sorti.maintenant;
    presentationId = sorti.presentationId;
  } catch (err) {
    return enRefus(err);
  }
  await trace(d, memberId, "demande.appel_examen_ouvert", a.s, {
    demandeId: e.demandeId,
    ligneId: e.ligneId,
    controle: CONTROLE_EN_EXAMEN,
    ouvertLe: ouvertAt.toISOString(),
  });
  const issue = presentationId
    ? await suite(d, d.suites?.apresOuverture, presentationId, "ouverture")
    : null;
  d.revalider(cheminsARafraichir(e.demandeId, adminPath));
  if (issue && !issue.fait)
    return {
      ok: true,
      message: `Examen ouvert. ${messageEchec(issue)}`,
      ligneId: e.ligneId,
      suiteEchouee: true,
    };
  return { ok: true, message: "Examen ouvert.", ligneId: e.ligneId };
}

interface Reservation {
  presentationId: string | null;
  creee: boolean;
  contactAt: Date;
  /** Renseigné quand la réservation est impossible : l'équipe tranche (alerte après la transaction). */
  motif: MotifATrancher | null;
}

/**
 * Clôture « maintenir » : la demande a un SIRET, un contact noté par l'apporteur (cette ligne), ni présentation ni
 * reprise → les contrôles du contact sont rejoués dans la transaction (même règle que l'ajout du SIRET).
 * Sinon `null` : rien d'autre n'est touché.
 */
async function rejouerReservation(
  tx: TxExamen,
  dem: DemandeExamen,
  sirenSous: string | null,
  ligne: LigneExamen,
  maintenant: Date,
): Promise<Reservation | null> {
  if (
    dem.regime !== REGIME_APPEL_V4 ||
    !dem.apporteurId ||
    !dem.submissionId ||
    !dem.siret ||
    !sirenSous ||
    dem.presentationId !== null ||
    dem.repriseAt != null ||
    dem.appelContactId !== ligne.id ||
    ligne.auteur !== "apporteur" ||
    ligne.nature !== "contact"
  )
    return null;
  const issue = await controlerEtReserverContact(tx as never, {
    apporteurId: dem.apporteurId,
    demandeId: ligne.demandeId,
    submissionId: dem.submissionId,
    siren: sirenSous,
    siret: dem.siret,
    declareAt: ligne.declareAt,
    maintenant,
    controle: CONTROLE_COHERENT, // la ligne vient d'être maintenue : plus de doute qui coupe la réservation
  });
  const r = await tx.teamMemberDemande.updateMany({
    where: {
      id: ligne.demandeId,
      siret: dem.siret,
      presentationId: null,
      repriseAt: null,
      appelContactId: ligne.id,
    },
    data: {
      ...(issue.presentationId ? { presentationId: issue.presentationId } : {}),
      affectation: issue.affectation,
      affectationAt: maintenant,
    },
  });
  if (r.count !== 1) throw new Refus("conflit"); // annule aussi la présentation créée
  return {
    presentationId: issue.presentationId,
    creee: issue.creee,
    contactAt: ligne.declareAt,
    motif: issue.affectation === "a_trancher" ? issue.motif : null,
  };
}

export async function cloreExamen(
  brut: unknown,
  d: DepsExamen,
  adminPath: (s: string) => string,
): Promise<ResultatExamen> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const v = valider(clotureSchema, brut);
  if (!v.ok) return v.r;
  const e = v.v;
  // « Ne pas retenir » : les faits communiqués à l'apporteur sont obligatoires, séparés du motif interne.
  let faits: string | null = null;
  if (e.decision === "ne_pas_retenir") {
    const f = validerFaits(e.faits);
    if (!f.ok) return refus("faits_manquants");
    if (f.faits.length > FAITS_MAX) return refus("saisie_invalide");
    faits = f.faits;
  }
  const cible = e.decision === "maintenir" ? CONTROLE_COHERENT : CONTROLE_NON_RETENUE;

  let memberId: string;
  let ouvertAt: Date | null;
  let closAt: Date;
  let presentationNonRetenue: string | null = null;
  let reservation: Reservation | null = null;
  try {
    const sorti = await sousVerrous(d, e.demandeId, async (tx, dem, sirenSous) => {
      const maintenant = d.maintenant();
      const ligne = await lireLigne(tx, e);
      if (ligne.controle !== CONTROLE_EN_EXAMEN) {
        // Jamais ouvert : rien à clore. Déjà clos (maintenu après examen, ou non retenu) : refus net.
        const dejaClos = ligne.controle === CONTROLE_NON_RETENUE || ligne.controleAt !== null;
        throw new Refus(dejaClos ? "deja_clos" : "introuvable");
      }
      // L'ouverture reste dans le texte chiffré : la clôture s'y ajoute à la suite.
      const ancien = ligne.controleMotif === null ? "" : dechiffrerParole(ligne.controleMotif);
      const r = await tx.teamMemberDemandeAppel.updateMany({
        where: { id: e.ligneId, controle: CONTROLE_EN_EXAMEN },
        data: {
          controle: cible,
          controleAt: maintenant,
          controlePar: a.s.userId,
          controleMotif: preparerParoleAppel(
            "controleMotif",
            ancien + ETIQUETTE_CLOTURE[e.decision] + v.motif,
          ),
        },
      });
      if (r.count !== 1) throw new Refus("deja_clos");
      // Les faits à communiquer sont gardés ICI, dans la même transaction : un rejeu ne dépend d'aucune mémoire.
      if (faits !== null) {
        if (!tx.teamMemberEvent) throw new Error("[examen-appel] trace du courrier impossible");
        // Fiche retirée depuis la demande (la demande n'a pas de clé étrangère vers la fiche, la trace si) : la trace
        // est gardée sans rattachement plutôt que de faire échouer la clôture.
        const fiche = tx.teamMember
          ? await tx.teamMember.findUnique({ where: { id: dem.memberId }, select: { id: true } })
          : { id: dem.memberId };
        await tx.teamMemberEvent.create({
          data: {
            memberId: fiche ? dem.memberId : null,
            action: ACTION_COURRIER_EXAMEN,
            actor: a.s.userId,
            details: {
              demandeId: e.demandeId,
              ligneId: e.ligneId,
              faits: preparerParoleAppel("note", faits),
            },
          },
        });
      }
      // « Ne pas retenir » : la présentation née de l'appel passe « dementie » dans CETTE transaction, sous le même
      // verrou : aucun passage ne peut plus la voir protégée une fois la ligne non retenue.
      let nee: string | null = null;
      if (e.decision === "ne_pas_retenir") {
        nee = await presentationNeeDeLAppel(tx, dem, ligne);
        if (nee)
          await tx.presentationEntreprise.updateMany({
            where: { id: nee, statut: { in: STATUTS_DEMENTIBLES } },
            data: { statut: "dementie" },
          });
      }
      // « Maintenir » : un SIRET ajouté PENDANT l'examen n'a jamais rejoué la réservation (le contrôle `doute` la
      // coupait). Elle est rejouée ici, sous les mêmes verrous (SIREN, puis demande).
      const reservation =
        e.decision === "maintenir"
          ? await rejouerReservation(tx, dem, sirenSous, ligne, maintenant)
          : null;
      return {
        membre: dem.memberId,
        ouvertAt: ligne.controleAt,
        maintenant,
        nee,
        reservation,
      };
    });
    memberId = sorti.membre;
    ouvertAt = sorti.ouvertAt;
    closAt = sorti.maintenant;
    presentationNonRetenue = sorti.nee;
    reservation = sorti.reservation;
  } catch (err) {
    return enRefus(err);
  }
  await trace(d, memberId, "demande.appel_examen_clos", a.s, {
    demandeId: e.demandeId,
    ligneId: e.ligneId,
    decision: e.decision,
    controle: cible,
    ouvertLe: ouvertAt ? ouvertAt.toISOString() : null,
    closLe: closAt.toISOString(),
  });
  const issue = presentationNonRetenue
    ? await suite(d, d.suites?.apresNonRetenu, presentationNonRetenue, "cloture")
    : null;
  // Après la transaction et la trace : l'e-mail « réservée » (une seule fois), ou l'alerte quand rien n'a pu être posé.
  if (reservation?.presentationId && reservation.creee && d.apresReservation) {
    try {
      await d.apresReservation({
        demandeId: e.demandeId,
        presentationId: reservation.presentationId,
        contactAt: reservation.contactAt,
      });
    } catch {
      // l'examen est écrit : on ne le défait pas
    }
  }
  if (reservation?.motif && d.alerterReservationImpossible) {
    try {
      await d.alerterReservationImpossible(e.demandeId, reservation.motif);
    } catch {
      // idem
    }
  }
  // Le courrier à l'apporteur : après la transaction et la trace. Un échec est rejoué (passage des e-mails d'appel) et signalé.
  let courrier: "envoye" | "deja" | "retenu" | "echec" | null = null;
  if (faits !== null && d.courrierNonRetenu) {
    try {
      courrier = await d.courrierNonRetenu({
        demandeId: e.demandeId,
        ligneId: e.ligneId,
        faits,
      });
    } catch {
      courrier = "echec";
    }
    if (courrier === "echec") {
      try {
        await d.alerterCourrierNonParti?.(e.demandeId, e.ligneId);
      } catch {
        // L'équipe verra le rejeu échouer : l'examen est écrit.
      }
    }
  }
  if (e.decision === "maintenir" && d.decisionMaintenue) {
    try {
      await d.decisionMaintenue({ ligneId: e.ligneId });
    } catch {
      // L'examen est écrit : on ne le défait pas.
    }
  }
  d.revalider(cheminsARafraichir(e.demandeId, adminPath));
  const suiteMessage =
    courrier === "echec"
      ? " Le courrier à l'apporteur n'est pas parti : il sera renvoyé, l'équipe est prévenue."
      : courrier === "envoye" || courrier === "deja"
        ? " Le courrier à l'apporteur est parti."
        : courrier === "retenu"
          ? " Aucun courrier n'est parti : l'apporteur s'y est opposé."
          : "";
  return {
    ok: true,
    message:
      e.decision === "maintenir"
        ? "Appel maintenu."
        : `${messageNonRetenu(presentationNonRetenue, issue)}${suiteMessage}`,
    ligneId: e.ligneId,
    ...(issue && !issue.fait ? { suiteEchouee: true as const } : {}),
    ...(courrier === "echec" ? { courrierNonParti: true as const } : {}),
  };
}

// Gardes partagées avec la question à l'apporteur (`question-appel.ts`) : même accès, mêmes verrous, même relecture.
export {
  acces as accesExamen,
  enRefus as enRefusExamen,
  lireLigne as lireLigneExamen,
  Refus as RefusExamen,
  sousVerrous as sousVerrousExamen,
};
