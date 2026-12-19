/**
 * Moteur des trois gestes d'une demande `appel_v4` : PRENDRE, noter un ESSAI, noter un CONTACT.
 *
 * Branché dans l'espace apporteur par `demandes/appel/gestes.ts` (prise, essai, contact) ; aucun interrupteur n'est touché, aucune migration. Il répond à
 * l'interface `GestesAppel` (contrat de la carte « appel réel ») et à ses codes de refus.
 *
 * Règles communes :
 *  · transaction Serializable dans `avecRelanceSerialisation` ; `verrouillerDemande` est la PREMIÈRE requête (il sérialise les gestes ; l'instantané est pris avant l'attente, la relance Serializable rattrape un instantané ancien) ; le SIREN est
 *    lu hors transaction, relu dedans, et si la valeur a changé la tentative est abandonnée puis refaite ;
 *  · `maintenant` est relu DANS la fonction relancée (jamais capturé avant la relance) ;
 *  · toute lecture passe par `tx` ; traces et alertes viennent APRÈS la transaction ; le régime est lu sur la ligne ;
 *  · `cleEnvoi` est cherchée sous verrou AVANT tout contrôle d'heure : un rejeu rend la même réponse ;
 *  · exactement à l'heure limite (ou après) = `trop_tard` ; un contact tardif laisse seulement une ligne de journal
 *    `non_retenue`, un essai tardif ne prolonge rien ;
 *  · le refus ne nomme jamais un autre apporteur ; aucune donnée personnelle dans les traces ni les alertes ;
 *  · `auteur = "societe"` (saisie interne) écrit le journal mais ne prolonge ni ne réserve.
 *
 * Atteint par le worker éventuellement : aucun `server-only`.
 */
import {
  causeUnicite,
  APPEL_ETATS_OCCUPANT,
  optionAppelOccupe,
  REGIME_APPEL_V4,
  verrouillerDemande,
} from "@/features/apporteurs-reseau/option-appel";
import {
  lireEtablissements,
  memePerimetre,
} from "@/features/apporteurs-reseau/etablissement-presentation";
import { perimetreOccupe } from "@/features/apporteurs-reseau/occupation";
import {
  ConflitSerialisationError,
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "@/features/apporteurs-reseau/serialisation";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { prolongationApresEssai } from "@/lib/equipe/garde-demande";
import { prisma } from "@/lib/prisma";

import { occupeeParUnAutre } from "./garde-occupation";
import { preparerParoleAppel } from "./parole-appel";
import { reserverPresentation } from "./appel-reservation";
import {
  apresContact,
  apresEssai,
  apresPrise,
  envoyerMessageClientReserve,
  messagesAppelAllumes,
  reserverMessageClient,
} from "./messages-gestes-appel";

// ───────────────────────── types (conformes à `GestesAppel`, contrat-appel) ─────────────────────────

export type CodeRefusAppel =
  | "trop_tard"
  | "deja_prise"
  | "reprise_equipe"
  | "conflit"
  | "non_prenable"
  | "essai_trop_tot"
  | "essais_epuises"
  | "saisie"
  | "emprunt"
  | "indisponible"
  | "refus";
export type CodeFaitAppel = "pris" | "essai" | "contact" | "message" | "deja";
export type ResultatGesteAppel =
  { ok: true; fait: CodeFaitAppel; deja: boolean } | { ok: false; code: CodeRefusAppel };

export const MOYENS_ESSAI_APPEL = ["telephone", "sms", "email", "numero_faux"] as const;
export const MOYENS_CONTACT_APPEL = ["telephone", "visio", "presence", "ecrit"] as const;
export const SUITES_CONTACT_APPEL = [
  "rdv",
  "rappel",
  "documentation",
  "ne_plus_contacter",
  "rien",
] as const;
export const MOTIFS_SANS_SUITE_APPEL = ["budget", "moment", "equipe", "interet", "autre"] as const;

export type AuteurAppel = "apporteur" | "societe";

/** Champs facultatifs d'une saisie INTERNE (hors interface publique : l'espace de l'apporteur ne les passe jamais). */
interface Interne {
  auteur?: AuteurAppel;
  /** Identifiant d'administrateur, jamais un nom. */
  saisiPar?: string | null;
}

export interface EntreePrise {
  demandeId: string;
  apporteurId: string;
}
export interface EntreeEssai extends Interne {
  demandeId: string;
  apporteurId: string;
  cleEnvoi: string;
  prolongationsVues: 0 | 1 | 2;
  moyen: (typeof MOYENS_ESSAI_APPEL)[number];
  faitAt: Date;
}
export interface EntreeContact extends Interne {
  demandeId: string;
  apporteurId: string;
  cleEnvoi: string;
  moyen: (typeof MOYENS_CONTACT_APPEL)[number];
  faitAt: Date;
  personneJointe: string | null;
  suite: (typeof SUITES_CONTACT_APPEL)[number];
  motifSansSuite: (typeof MOTIFS_SANS_SUITE_APPEL)[number] | null;
  suiteAt: Date | null;
  note: string | null;
  certifie: true;
}

export interface EntreeMessage {
  demandeId: string;
  apporteurId: string;
}

export interface MoteurGestesAppel {
  prendre(e: EntreePrise): Promise<ResultatGesteAppel>;
  noterEssai(e: EntreeEssai): Promise<ResultatGesteAppel>;
  noterContact(e: EntreeContact): Promise<ResultatGesteAppel>;
  demanderMessage(e: EntreeMessage): Promise<ResultatGesteAppel>;
}

// ───────────────────────── constantes ─────────────────────────

export const PERSONNE_MAX_APPEL = 120;
export const NOTE_MAX_APPEL = 500;
/** Au plus 2 essais « pas de réponse » prolongent l'option (`PROLONGATIONS_MAX`). */
const ESSAIS_MAX = 2;
const TENTATIVES_SIREN = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIREN = /^\d{9}$/;
const CONTROLE_A_CONTROLER = "a_controler";
const CONTROLE_NON_RETENUE = "non_retenue";
export const CERTIFICATION_VERSION_APPEL = "appel-v4";

const ETATS = APPEL_ETATS_OCCUPANT as readonly string[];
const occupe = (etat: string | null): boolean => etat !== null && ETATS.includes(etat);

// ───────────────────────── outils ─────────────────────────

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Signal interne : annule la transaction (rien n'est écrit) et porte le code de refus. */
class RefusGeste extends Error {
  constructor(readonly code: CodeRefusAppel) {
    super(code);
  }
}
/** Le SIREN de la ligne a changé entre la lecture hors transaction et celle sous verrou. */
class SirenChange extends Error {}

const refus = (code: CodeRefusAppel): ResultatGesteAppel => ({ ok: false, code });
const fait = (f: CodeFaitAppel, deja: boolean): ResultatGesteAppel => ({ ok: true, fait: f, deja });

const net = (v: string | null | undefined): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? null : t;
};
const sirenNet = (v: string | null | undefined): string | null => {
  const t = net(v);
  return t && SIREN.test(t) ? t : null;
};
const dateOk = (d: unknown): d is Date => d instanceof Date && Number.isFinite(d.getTime());
/** Minute pleine (secondes et millisecondes à zéro) de l'instant. */
const minute = (d: Date): number => Math.floor(d.getTime() / 60_000) * 60_000;
/** Date de suite : jamais dans le passé (à la minute), au plus un an après maintenant. */
function controlerSuiteAt(suiteAt: Date | null, maintenant: Date): void {
  if (suiteAt === null) return;
  const limite = new Date(maintenant.getTime());
  limite.setUTCFullYear(limite.getUTCFullYear() + 1);
  if (minute(suiteAt) < minute(maintenant) || suiteAt.getTime() > limite.getTime())
    throw new RefusGeste("saisie");
}
/** Texte borné, sans caractère de contrôle (hors retour à la ligne et tabulation). */
const texteBorne = (v: string | null, max: number): boolean | string | null => {
  if (v === null) return null;
  const t = v.trim();
  if (t.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(t)) return false;
  return t === "" ? null : t;
};

/** Une trace sans donnée personnelle (identifiants, codes et nombres seulement), APRÈS la transaction. */
async function tracer(
  memberId: string | null,
  demandeId: string,
  action: string,
  details: { [k: string]: string | number | boolean | null } = {},
): Promise<void> {
  try {
    await prisma.teamMemberEvent.create({
      data: { memberId, action, actor: "collaborateur", details: { demandeId, ...details } },
    });
  } catch {
    // La trace manque, le fait est écrit : on ne défait rien.
  }
}

/** Un refus qui laisse une trace : code fermé et identifiant de demande seulement, APRÈS la transaction. */
function refuserAvecTrace(
  apres: Apres[],
  memberId: string | null,
  demandeId: string,
  action: string,
  code: CodeRefusAppel,
): ResultatGesteAppel {
  apres.push(() => tracer(memberId, demandeId, action, { code }));
  return refus(code);
}

function alerter(contexte: string): void {
  signalerErreurReseau(contexte, new Error(contexte));
}

/** SIREN de la ligne, lu HORS transaction (sert à choisir les verrous). */
async function lireSirenHorsTx(demandeId: string): Promise<string | null | undefined> {
  const l = await prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: { siren: true },
  });
  return l === null ? undefined : sirenNet(l.siren);
}

type Apres = () => Promise<void>;

/**
 * Contrôle d'apporteur commun à la prise, à l'essai et au contact : signé, non refusé, non résilié, non effacé, sans retrait
 * ouvert, et SIREN différent de celui de la demande (deux SIREN vides ne sont JAMAIS « le même »).
 * `sirenExige` : la PRISE exige un SIREN exploitable (pas de contrat actif sans lui) ; l'essai et le contact d'un client
 * déjà pris, non : un SIREN seulement devenu inactif bloque les nouvelles prises, pas la suite d'une prise déjà faite.
 */
async function apporteurAutorise(
  tx: Tx,
  apporteurId: string,
  sirenDemande: string | null,
  sirenExige: boolean,
): Promise<boolean> {
  const a = await tx.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, siren: true, refuseAt: true, resilieAt: true, effaceLe: true },
  });
  if (!a || a.statut !== "signe" || a.refuseAt || a.resilieAt || a.effaceLe) return false;
  const retrait = await tx.apporteurReseauRetrait.findUnique({
    where: { apporteurId },
    select: { remisLe: true },
  });
  if (retrait && !retrait.remisLe) return false;
  const sirenApporteur = sirenNet(a.siren);
  if (!sirenApporteur) return !sirenExige;
  return !(sirenDemande !== null && sirenDemande === sirenApporteur);
}

/**
 * Cadre commun : verrou en première requête (il sérialise ; la relance rattrape l'instantané ancien), relecture du SIREN, `maintenant` relu à chaque relance, traduction des
 * erreurs. Rend le résultat ; les effets « après transaction » (traces, alertes) sont lancés ici une fois la transaction close.
 */
async function executer(
  horloge: () => Date,
  demandeId: string,
  corps: (tx: Tx, maintenant: Date, apres: Apres[]) => Promise<ResultatGesteAppel>,
  options: { traduireOption?: boolean } = {},
): Promise<ResultatGesteAppel> {
  if (!UUID.test(demandeId)) return refus("saisie");
  try {
    for (let essai = 1; ; essai++) {
      const sirenLu = await lireSirenHorsTx(demandeId);
      if (sirenLu === undefined) return refus("refus");
      let apres: Apres[] = [];
      try {
        const r = await avecRelanceSerialisation(() =>
          prisma.$transaction(async (tx) => {
            apres = []; // relance : les effets d'une tentative annulée ne sont jamais joués
            await verrouillerDemande(tx, { siren: sirenLu, demandeId, avecDemande: true });
            // Relu DANS la fonction relancée, une fois le verrou tenu.
            const maintenant = horloge();
            const ligne = await tx.teamMemberDemande.findUnique({
              where: { id: demandeId },
              select: { siren: true },
            });
            if ((ligne ? sirenNet(ligne.siren) : null) !== sirenLu) throw new SirenChange();
            return corps(tx, maintenant, apres);
          }, OPTIONS_SERIALIZABLE),
        );
        for (const a of apres) await a();
        return r;
      } catch (err) {
        if (err instanceof SirenChange) {
          if (essai >= TENTATIVES_SIREN) return refus("conflit");
          continue; // abandon, nouvel essai avec le SIREN relu
        }
        if (err instanceof RefusGeste) return refus(err.code);
        // Traduit HORS relance : `avecRelanceSerialisation` ne rejoue jamais un P2002.
        const cause = causeUnicite(err);
        if (cause === "option_occupee" && options.traduireOption) return refus("deja_prise");
        if (cause === "cle_envoi" && essai < TENTATIVES_SIREN) continue; // le rejeu verra la ligne
        throw err;
      }
    }
  } catch (err) {
    if (err instanceof ConflitSerialisationError) return refus("conflit");
    // Rien de personnel au journal : le nom de l'erreur seulement.
    signalerErreurReseau("appel-gestes : geste non enregistré", err);
    return refus("indisponible");
  }
}

const SELECT_DEMANDE = {
  id: true,
  memberId: true,
  apporteurId: true,
  regime: true,
  siren: true,
  siret: true,
  submissionId: true,
  presentationId: true,
  repriseAt: true,
  gardeJusquAt: true,
  promesseClientAt: true,
  appelEtat: true,
  appelPrisAt: true,
  appelJusquAt: true,
  appelProlongations: true,
  appelContactId: true,
  c2DemandeAt: true,
  c2EnvoyeAt: true,
} as const;

async function lireDemande(tx: Tx, demandeId: string, apporteurId: string) {
  const d = await tx.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: SELECT_DEMANDE,
  });
  // Jamais de précision sur une demande d'un AUTRE : même réponse qu'une demande absente.
  if (!d || d.apporteurId === null || d.apporteurId !== apporteurId) throw new RefusGeste("refus");
  if (d.regime !== REGIME_APPEL_V4) throw new RefusGeste("non_prenable");
  return d;
}

// ───────────────────────── PRISE ─────────────────────────

export async function prendreAppel(
  e: EntreePrise,
  horloge: () => Date = () => new Date(),
): Promise<ResultatGesteAppel> {
  if (!UUID.test(e.apporteurId ?? "")) return refus("refus");
  return executer(
    horloge,
    e.demandeId,
    async (tx, maintenant, apres) => {
      const d = await lireDemande(tx, e.demandeId, e.apporteurId);
      if (d.repriseAt) return refus("reprise_equipe");
      // Rejeu : déjà prise (ou plus loin) par la même personne.
      if (d.appelPrisAt && d.appelEtat !== null) return fait("pris", true);
      if (d.appelEtat !== null) return refus("non_prenable");
      if (!d.gardeJusquAt || d.gardeJusquAt.getTime() <= maintenant.getTime())
        return refus("trop_tard");
      if (!d.promesseClientAt) return refus("non_prenable");
      // Pause posée après l'arrivée de l'offre : la prise est refusée (relue ici, sous verrou, avec `tx`). Rien n'est écrit.
      // Une demande déjà prise avant la pause est sortie plus haut (rejeu) et continue normalement. Une erreur de lecture
      // fait échouer la transaction : dans le doute, pas de prise.
      if (d.memberId) {
        const reglage = await tx.teamMemberReglage.findUnique({
          where: { memberId: d.memberId },
          select: { information: true },
        });
        if (reglage?.information === "pause") return refus("non_prenable");
      }

      const sirenDemande = sirenNet(d.siren);
      if (!(await apporteurAutorise(tx, e.apporteurId, sirenDemande, true)))
        return refus("non_prenable");

      if (sirenDemande) {
        const perimetre = {
          siren: sirenDemande,
          siret: net(d.siret),
          entreprise: net(d.siret) === null,
        };
        const autre =
          (await perimetreOccupe(tx as never, perimetre, maintenant, {
            saufApporteurId: e.apporteurId,
            saufDemandeId: d.id,
          })) ||
          (await occupeeParUnAutre(tx as never, {
            siren: sirenDemande,
            siret: net(d.siret),
            apporteurId: e.apporteurId,
            maintenant,
          })) ||
          // « aucune autre option » : y compris une autre option de la MÊME personne sur ce périmètre.
          (await optionAppelOccupe(tx as never, {
            siren: sirenDemande,
            siret: net(d.siret),
            saufDemandeId: d.id,
            maintenant,
          }));
        if (autre) return refus("deja_prise"); // jamais le nom de l'occupant
      }

      const n = await tx.teamMemberDemande.updateMany({
        where: {
          id: d.id,
          apporteurId: e.apporteurId,
          regime: REGIME_APPEL_V4,
          appelEtat: null,
          appelPrisAt: null,
          repriseAt: null,
          gardeJusquAt: { gt: maintenant },
        },
        data: {
          appelPrisAt: maintenant,
          appelEtat: "option",
          // À la prise, la fin de l'option EST l'heure limite de garde : le 2e essai se mesure sur `gardeJusquAt`
          // (« fin initiale »), donc aucun écrivain ne doit la déplacer sous `appel_v4` (test : appelJusquAt = gardeJusquAt).
          appelJusquAt: d.gardeJusquAt,
          appelProlongations: 0,
        },
      });
      if (n.count !== 1) throw new RefusGeste("conflit");
      apres.push(() => tracer(d.memberId, d.id, "demande.appel_prise"));
      // Les messages partent APRÈS la transaction ; un rejeu (« déjà prise ») n'arrive jamais jusqu'ici.
      apres.push(() =>
        apresPrise({
          demandeId: d.id,
          apporteurId: e.apporteurId,
          submissionId: d.submissionId,
          limite: d.gardeJusquAt as Date,
          maintenant,
        }),
      );
      return fait("pris", false);
    },
    { traduireOption: true },
  );
}

// ───────────────────────── ESSAI ─────────────────────────

type LigneJournal = { id: string; nature: string; controle: string };

async function ligneDeCle(
  tx: Tx,
  demandeId: string,
  cleEnvoi: string,
): Promise<LigneJournal | null> {
  return tx.teamMemberDemandeAppel.findUnique({
    where: { demandeId_cleEnvoi: { demandeId, cleEnvoi } },
    select: { id: true, nature: true, controle: true },
  });
}

/** `faitAt` entre la minute de la prise et maintenant, sinon `saisie`. */
function controlerFaitAt(faitAt: Date, prisAt: Date | null, maintenant: Date): void {
  if (!dateOk(faitAt)) throw new RefusGeste("saisie");
  if (faitAt.getTime() > maintenant.getTime()) throw new RefusGeste("saisie");
  if (!prisAt || faitAt.getTime() < minute(prisAt)) throw new RefusGeste("saisie");
}

export async function noterEssaiAppel(
  e: EntreeEssai,
  horloge: () => Date = () => new Date(),
): Promise<ResultatGesteAppel> {
  if (!UUID.test(e.cleEnvoi ?? "")) return refus("saisie");
  if (!(MOYENS_ESSAI_APPEL as readonly string[]).includes(e.moyen)) return refus("saisie");
  if (![0, 1, 2].includes(e.prolongationsVues)) return refus("saisie");
  if (!dateOk(e.faitAt)) return refus("saisie");
  const auteur: AuteurAppel = e.auteur === "societe" ? "societe" : "apporteur";

  return executer(horloge, e.demandeId, async (tx, maintenant, apres) => {
    const d = await lireDemande(tx, e.demandeId, e.apporteurId);
    // Rejeu AVANT tout contrôle d'heure : même réponse que la première fois.
    const rejeu = await ligneDeCle(tx, d.id, e.cleEnvoi);
    if (rejeu) {
      if (rejeu.nature !== "essai") return refus("saisie");
      return rejeu.controle === CONTROLE_NON_RETENUE ? refus("trop_tard") : fait("essai", true);
    }
    if (d.repriseAt) return refus("reprise_equipe");
    if (!occupe(d.appelEtat))
      return refuserAvecTrace(
        apres,
        d.memberId,
        d.id,
        "demande.appel_essai_refuse",
        d.appelEtat === null ? "non_prenable" : "refus",
      );
    controlerFaitAt(e.faitAt, d.appelPrisAt, maintenant);

    const donneesLigne = {
      demandeId: d.id,
      apporteurId: e.apporteurId,
      auteur,
      saisiPar: auteur === "societe" ? (net(e.saisiPar)?.slice(0, 64) ?? null) : null,
      nature: "essai",
      faitAt: e.faitAt,
      declareAt: maintenant,
      moyen: e.moyen,
      cleEnvoi: e.cleEnvoi,
    };

    // Heure limite atteinte (à la milliseconde) : plus rien ne se prolonge.
    if (!d.appelJusquAt || d.appelJusquAt.getTime() <= maintenant.getTime()) {
      await tx.teamMemberDemandeAppel.create({
        data: { ...donneesLigne, controle: CONTROLE_NON_RETENUE, controleAt: maintenant },
      });
      apres.push(() => tracer(d.memberId, d.id, "demande.appel_essai_tardif"));
      return refus("trop_tard");
    }

    const dejaFaits = d.appelProlongations ?? 0;
    if (dejaFaits >= ESSAIS_MAX) return refus("essais_epuises");
    // 2e essai : strictement APRÈS l'heure limite de départ, comparée À LA MINUTE (l'heure déclarée est saisie sans secondes).
    // Contrôlé AVANT la comparaison d'écran : un formulaire resté ouvert (écran plus à jour) apprend ainsi à partir de quand
    // un autre essai sera possible, au lieu d'un « réessayez » inutile. Rien n'est écrit.
    if (dejaFaits === 1) {
      if (!d.gardeJusquAt) return refus("refus");
      if (minute(e.faitAt) <= minute(d.gardeJusquAt)) return refus("essai_trop_tot");
    }
    if (dejaFaits !== e.prolongationsVues) return refus("conflit"); // l'écran n'est plus à jour
    // Apporteur toujours habilité (signé, sans retrait ni même SIREN) : avant toute prolongation.
    if (
      auteur === "apporteur" &&
      !(await apporteurAutorise(tx, e.apporteurId, sirenNet(d.siren), false))
    )
      return refus("non_prenable");

    let nouvelleFin: Date | null = null;
    if (auteur === "apporteur") {
      const p = prolongationApresEssai(d.appelJusquAt, dejaFaits, maintenant);
      if (!p.accordee) return refus(p.motif === "maximum" ? "essais_epuises" : "trop_tard");
      nouvelleFin = p.nouvelleFin;
    }

    await tx.teamMemberDemandeAppel.create({
      data: { ...donneesLigne, controle: CONTROLE_A_CONTROLER },
    });
    if (auteur === "apporteur" && nouvelleFin) {
      // Écriture conditionnelle : à 0 ligne, la ligne de journal est annulée avec la transaction.
      const n = await tx.teamMemberDemande.updateMany({
        where: {
          id: d.id,
          apporteurId: e.apporteurId,
          regime: REGIME_APPEL_V4,
          repriseAt: null,
          appelEtat: { in: [...APPEL_ETATS_OCCUPANT] },
          appelJusquAt: { gt: maintenant },
          ...(dejaFaits === 0
            ? { OR: [{ appelProlongations: null }, { appelProlongations: 0 }] }
            : { appelProlongations: dejaFaits }),
        },
        data: { appelProlongations: dejaFaits + 1, appelJusquAt: nouvelleFin, appelEtat: "essai" },
      });
      if (n.count !== 1) throw new RefusGeste("conflit");
    }
    apres.push(() =>
      tracer(d.memberId, d.id, "demande.appel_essai", {
        prolongations: auteur === "apporteur" ? dejaFaits + 1 : dejaFaits,
      }),
    );
    if (auteur === "apporteur" && nouvelleFin) {
      // Le message au client se RÉSERVE ici, dans la transaction (écriture conditionnelle `c2DemandeAt null`) : annulée
      // avec elle, une seule fois par demande. Il est mis en file après.
      const reserve = await reserverMessageClient(tx, d.id, maintenant);
      const numero = dejaFaits + 1;
      const limite = nouvelleFin;
      apres.push(() =>
        apresEssai({
          demandeId: d.id,
          apporteurId: e.apporteurId,
          submissionId: d.submissionId,
          numero,
          limite,
          maintenant,
          messageReserveAt: reserve ? maintenant : null,
        }),
      );
    }
    return fait("essai", false);
  });
}

// ───────────────────────── CONTACT ─────────────────────────

/** Présentation de cet apporteur sur le même périmètre, déjà réservée ou suivie : on la lie, on n'en crée pas. */
async function presentationExistante(
  tx: Tx,
  apporteurId: string,
  siren: string,
  siret: string,
): Promise<string | null> {
  const ps = await tx.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: { id: true },
    orderBy: { recueAt: "asc" },
  });
  if (ps.length === 0) return null;
  const etabs = await lireEtablissements(
    ps.map((p) => p.id),
    tx as never,
  );
  const moi = { siret, entreprise: false, exclus: [] as string[] };
  for (const p of ps) {
    const e = etabs.get(p.id);
    if (e && memePerimetre(moi, e)) return p.id;
  }
  return null;
}

export async function noterContactAppel(
  e: EntreeContact,
  horloge: () => Date = () => new Date(),
): Promise<ResultatGesteAppel> {
  // Contrôles de forme (aucun état lu) : refus `saisie` avant d'ouvrir une transaction.
  if (!UUID.test(e.cleEnvoi ?? "")) return refus("saisie");
  if (!(MOYENS_CONTACT_APPEL as readonly string[]).includes(e.moyen)) return refus("saisie");
  if (!(SUITES_CONTACT_APPEL as readonly string[]).includes(e.suite)) return refus("saisie");
  if (e.certifie !== true || !dateOk(e.faitAt)) return refus("saisie");
  if (e.suiteAt !== null) {
    // Une date de suite n'a de sens que pour une vraie suite : jamais avec « rien » ni « ne_plus_contacter ».
    if (!dateOk(e.suiteAt) || e.suite === "rien" || e.suite === "ne_plus_contacter")
      return refus("saisie");
    if (e.suiteAt.getTime() < e.faitAt.getTime()) return refus("saisie");
  }
  if (
    e.motifSansSuite !== null &&
    !(MOTIFS_SANS_SUITE_APPEL as readonly string[]).includes(e.motifSansSuite)
  )
    return refus("saisie");
  if ((e.suite === "rien") !== (e.motifSansSuite !== null)) return refus("saisie");
  const personne = texteBorne(e.personneJointe, PERSONNE_MAX_APPEL);
  const note = texteBorne(e.note, NOTE_MAX_APPEL);
  if (personne === false || note === false) return refus("saisie");
  const auteur: AuteurAppel = e.auteur === "societe" ? "societe" : "apporteur";

  return executer(horloge, e.demandeId, async (tx, maintenant, apres) => {
    const d = await lireDemande(tx, e.demandeId, e.apporteurId);
    const rejeu = await ligneDeCle(tx, d.id, e.cleEnvoi);
    if (rejeu) {
      if (rejeu.nature !== "contact") return refus("saisie");
      return rejeu.controle === CONTROLE_NON_RETENUE ? refus("trop_tard") : fait("contact", true);
    }
    if (d.repriseAt) return refus("reprise_equipe");
    // Un contact est déjà noté (autre clé d'envoi) : aucun double, réponse « déjà noté ».
    if (d.appelContactId) return fait("deja", true);
    if (!occupe(d.appelEtat))
      return refuserAvecTrace(
        apres,
        d.memberId,
        d.id,
        "demande.appel_contact_refuse",
        d.appelEtat === null ? "non_prenable" : "refus",
      );
    const base = {
      demandeId: d.id,
      apporteurId: e.apporteurId,
      auteur,
      saisiPar: auteur === "societe" ? (net(e.saisiPar)?.slice(0, 64) ?? null) : null,
      nature: "contact",
      faitAt: e.faitAt,
      declareAt: maintenant,
      moyen: e.moyen,
      cleEnvoi: e.cleEnvoi,
    };

    // À l'heure exacte ou après : une ligne `non_retenue` SEULE (aucune coordonnée, aucun texte), rien d'autre.
    if (!d.appelJusquAt || d.appelJusquAt.getTime() <= maintenant.getTime()) {
      await tx.teamMemberDemandeAppel.create({
        data: { ...base, controle: CONTROLE_NON_RETENUE, controleAt: maintenant },
      });
      apres.push(() => tracer(d.memberId, d.id, "demande.appel_contact_tardif"));
      return refus("trop_tard");
    }

    // Les contrôles de date viennent APRÈS « trop tard » : un contact tardif garde sa ligne `non_retenue`.
    controlerFaitAt(e.faitAt, d.appelPrisAt, maintenant);
    controlerSuiteAt(e.suiteAt, maintenant);

    const ligne = await tx.teamMemberDemandeAppel.create({
      data: {
        ...base,
        personneJointe: preparerParoleAppel("personneJointe", personne as string | null),
        suite: e.suite,
        motifSansSuite: e.motifSansSuite,
        suiteAt: e.suiteAt,
        note: preparerParoleAppel("note", note as string | null),
        certificationVersion: CERTIFICATION_VERSION_APPEL,
        controle: CONTROLE_A_CONTROLER,
      },
      select: { id: true },
    });

    let presentationId: string | null = d.presentationId;
    let affectation: string | null = null;
    let occupeeEntreTemps = false;
    let apporteurNonHabilite = false;
    const siren = sirenNet(d.siren);
    const siret = net(d.siret);
    // Une saisie de la Société ne réserve pas ; sans SIRET, aucune présentation (la Société cherche le SIRET).
    if (auteur === "apporteur" && siren && siret && !presentationId) {
      // L'apporteur peut avoir changé depuis la prise (résilié, retrait…) : journal gardé, aucune présentation, l'équipe tranche.
      const habilite = await apporteurAutorise(tx, e.apporteurId, siren, false);
      const existante = habilite
        ? await presentationExistante(tx, e.apporteurId, siren, siret)
        : null;
      if (!habilite) {
        affectation = "a_trancher";
        apporteurNonHabilite = true;
      } else if (existante) {
        presentationId = existante; // liée telle quelle : ses dates ne bougent pas
        affectation = "gardee";
      } else if (
        (await perimetreOccupe(tx as never, { siren, siret, entreprise: false }, maintenant, {
          saufApporteurId: e.apporteurId,
          saufDemandeId: d.id,
        })) ||
        (await occupeeParUnAutre(tx as never, {
          siren,
          siret,
          apporteurId: e.apporteurId,
          maintenant,
        }))
      ) {
        occupeeEntreTemps = true; // journal gardé, pas de réservation
        affectation = "a_trancher";
      } else {
        presentationId = await reserverPresentation(
          tx,
          { submissionId: d.submissionId, siret },
          siren,
          e.apporteurId,
          maintenant,
        );
        affectation = "gardee";
      }
    }

    const n = await tx.teamMemberDemande.updateMany({
      where: {
        id: d.id,
        apporteurId: e.apporteurId,
        regime: REGIME_APPEL_V4,
        repriseAt: null,
        appelContactId: null,
        appelEtat: { in: [...APPEL_ETATS_OCCUPANT] },
        appelJusquAt: { gt: maintenant },
      },
      data: {
        appelContactId: ligne.id,
        appelEtat: "contact",
        rappelPersonneAt: maintenant,
        ...(presentationId && !d.presentationId ? { presentationId } : {}),
        ...(affectation ? { affectation, affectationAt: maintenant } : {}),
      },
    });
    if (n.count !== 1) throw new RefusGeste("conflit"); // annule aussi la ligne de journal et la présentation
    apres.push(() =>
      tracer(d.memberId, d.id, "demande.appel_contact", { sansSiret: siret === null }),
    );
    if (apporteurNonHabilite) {
      apres.push(() => tracer(d.memberId, d.id, "demande.appel_contact_apporteur_refuse"));
    }
    if (auteur === "apporteur") {
      const lieeAt = affectation === "gardee" ? presentationId : null;
      apres.push(() =>
        apresContact({
          demandeId: d.id,
          apporteurId: e.apporteurId,
          submissionId: d.submissionId,
          faitAt: e.faitAt,
          moyen: e.moyen,
          suite: e.suite,
          presentationId: lieeAt,
          aControler: apporteurNonHabilite,
        }),
      );
    }
    if (occupeeEntreTemps) {
      apres.push(async () => {
        await tracer(d.memberId, d.id, "demande.appel_contact_occupe");
        alerter("appel-gestes : contact noté, périmètre occupé entre-temps, aucune réservation");
      });
    }
    return fait("contact", false);
  });
}

// ───────────────────────── MESSAGE AU CLIENT (« demander le message ») ─────────────────────────

/**
 * « Nous avons essayé de vous joindre », demandé par l'apporteur après un essai. Une seule fois par demande : la
 * réservation (`c2DemandeAt`) s'écrit dans la transaction, la mise en file vient après. Déjà réservé ou envoyé : « déjà ».
 */
export async function demanderMessageAppel(
  e: EntreeMessage,
  horloge: () => Date = () => new Date(),
): Promise<ResultatGesteAppel> {
  return executer(horloge, e.demandeId, async (tx, maintenant, apres) => {
    const d = await lireDemande(tx, e.demandeId, e.apporteurId);
    if (d.repriseAt) return refus("reprise_equipe");
    if (d.c2DemandeAt || d.c2EnvoyeAt) return fait("deja", true);
    // Le message ne se demande qu'après un essai, tant que l'option court.
    if (d.appelEtat !== "essai") return refus("non_prenable");
    if (!d.appelJusquAt || d.appelJusquAt.getTime() <= maintenant.getTime())
      return refus("trop_tard");
    // Apporteur toujours habilité : avant la réservation du message (comme la prise, l'essai et le contact).
    if (!(await apporteurAutorise(tx, e.apporteurId, sirenNet(d.siren), false)))
      return refus("non_prenable");
    if (!(await messagesAppelAllumes(tx))) return refus("indisponible");
    if (!(await reserverMessageClient(tx, d.id, maintenant))) return fait("deja", true);
    apres.push(() => envoyerMessageClientReserve(d.id, maintenant));
    return fait("message", false);
  });
}

/** Les gestes, avec une horloge injectable (les tests la figent ; la production garde `new Date()`). */
export function creerGestesAppel(horloge: () => Date = () => new Date()): MoteurGestesAppel {
  return {
    prendre: (e) => prendreAppel(e, horloge),
    noterEssai: (e) => noterEssaiAppel(e, horloge),
    noterContact: (e) => noterContactAppel(e, horloge),
    demanderMessage: (e) => demanderMessageAppel(e, horloge),
  };
}
