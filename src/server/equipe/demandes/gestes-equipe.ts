/**
 * Trois gestes de l'équipe sur une demande : REPRENDRE une demande `appel_v4`, AJOUTER le SIRET, NE PLUS RELANCER.
 *
 * Ordre fixe, tenu par chaque geste :
 *   1. session, puis rôle (administrateur ou super administrateur) ; 2. interrupteur `equipe.console_appels` relu
 *   (éteint ou illisible = refus) ; 3. validation (zod) ; 4. transaction Serializable relancée sur conflit de
 *   sérialisation, `verrouillerDemande` en PREMIÈRE requête (SIREN triés, puis demande), heure relue dans la fonction
 *   relancée, toute lecture par `tx`, écriture par `updateMany` conditionnel (count = 1) ; 5. trace APRÈS la
 *   transaction (identifiants et codes seulement) ; 6. rafraîchissement de la liste et de la fiche (injecté).
 *
 * Ce que les gestes ne font JAMAIS : poser une opposition, effacer quoi que ce soit, créer une présentation ou une
 * attribution, noter un appel, écrire à un client. Aucun `delete`. Le même geste rejoué n'écrit rien de plus.
 * Sans `server-only` : la logique se teste sans Next.
 */
import { z } from "zod";

import {
  optionAppelOccupe,
  REGIME_APPEL_V4,
  verrouillerDemande,
} from "@/features/apporteurs-reseau/option-appel";
import { perimetreOccupeParPresentation } from "@/features/apporteurs-reseau/occupation";
import {
  prendreEnChargeDansTx,
  type TxPriseEnCharge,
} from "@/features/apporteurs-reseau/prise-en-charge-societe";
import {
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
  estConflitSerialisation,
} from "@/features/apporteurs-reseau/serialisation";
import { prisma } from "@/lib/prisma";
import { checkSiretFormat } from "@/lib/siret";

import { controlerEtReserverContact, type MotifATrancher } from "./controles-contact";
import { ACTION_PRISE_EN_CHARGE_REFUSEE, ETAT_APPEL_ECHUE } from "./echeance-appel";

export const MOTIF_REPRISE_EQUIPE = "will";
export const ORIGINE_SIRET_EQUIPE = "equipe";
export const MOTIF_EXCLUSION_EQUIPE = "equipe";
export const MOTIF_PRISE_EN_CHARGE_EQUIPE = "reprise par l'équipe";
export const ACTION_REPRISE_EQUIPE = "demande.reprise";
export const ACTION_SIRET_COMPLETE = "demande.siret_complete";
/** Après un contact noté par l'apporteur : la présentation est posée, ou laissée à l'équipe (`a_trancher`). */
export const ACTION_SIRET_CONTACT_RESERVE = "demande.siret_contact_reserve";
export const ACTION_SIRET_CONTACT_A_TRANCHER = "demande.siret_contact_a_trancher";
export const ACTION_EXCLUSION_RELANCES = "demande.exclue_des_relances";

const TENTATIVES_SIREN = 3;
const ETATS_OCCUPANTS = ["option", "essai"];

export type CodeRefusGeste =
  | "acces_refuse"
  | "interrupteur_eteint"
  | "saisie_invalide"
  | "introuvable"
  | "demande_effacee"
  | "conflit"
  // reprise
  | "autre_regime"
  | "contact_deja_note"
  | "client_deja_rappele"
  | "deja_reprise"
  // SIRET
  | "siret_invalide"
  | "autre_entreprise"
  | "siret_deja_pose"
  | "demande_engagee"
  | "autre_demande"
  | "deja_suivie"
  // exclusion
  | "deja_exclue"
  | "colonne_absente";

export const MESSAGES_GESTES: Readonly<Record<CodeRefusGeste | "erreur", string>> = {
  acces_refuse: "Accès réservé aux administrateurs.",
  interrupteur_eteint: "Ces gestes ne sont pas ouverts pour le moment.",
  saisie_invalide: "Rien n'a été écrit. Vérifiez le formulaire.",
  introuvable: "Cette demande est introuvable.",
  demande_effacee:
    "Cette demande a été effacée à la demande de la personne : rien ne peut y être écrit.",
  conflit:
    "Cette demande a changé pendant que vous la regardiez. Rien n'a été écrit : rechargez la page.",
  autre_regime: "Cette demande ne se reprend pas ici : elle suit un autre circuit.",
  contact_deja_note:
    "Un contact avec le client est déjà noté sur cette demande : elle ne peut pas être reprise.",
  client_deja_rappele: "Le client a déjà été rappelé : la demande ne peut pas être reprise.",
  deja_reprise: "Cette demande a déjà été reprise.",
  siret_invalide: "Ce SIRET n'est pas valable. Il doit avoir 14 chiffres.",
  autre_entreprise: "Ce SIRET n'appartient pas à l'entreprise de la demande.",
  siret_deja_pose: "Cette demande a déjà un SIRET.",
  demande_engagee:
    "Cette demande est déjà suivie (offre, option ou présentation) : le SIRET ne peut plus y être ajouté.",
  autre_demande: "Une autre demande en cours porte déjà ce SIRET. Rien n'a été écrit.",
  deja_suivie: "Cette entreprise est déjà réservée ou suivie. Rien n'a été écrit.",
  deja_exclue: "Cette demande est déjà retirée des relances.",
  colonne_absente:
    "Ce geste n'est pas encore disponible. Rien n'a été écrit : réessayez plus tard.",
  erreur: "Rien n'a été écrit. Réessayez dans un instant.",
};

export type ResultatGeste =
  | {
      ok: true;
      message: string;
      /** Vrai : le geste avait déjà été fait, rien n'a été écrit de plus. */
      deja?: true;
      /** Reprise seulement : la prise en charge de l'entreprise a bien été écrite. */
      priseEnCharge?: boolean;
    }
  | { ok: false; code: CodeRefusGeste | "erreur"; message: string };

export interface SessionGeste {
  readonly userId: string;
  readonly role: string;
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
export interface DbGestes {
  $transaction<T>(
    fn: (tx: Tx) => Promise<T>,
    options?: { isolationLevel: "Serializable" },
  ): Promise<T>;
  teamMemberDemande: Pick<typeof prisma.teamMemberDemande, "findUnique">;
  teamMemberEvent: Pick<typeof prisma.teamMemberEvent, "create">;
}

export interface DepsGestes {
  readonly session: () => Promise<SessionGeste | null>;
  /** `equipe.console_appels`, relu à chaque geste : éteint ou illisible = refus. */
  readonly interrupteur: () => Promise<boolean>;
  readonly db: DbGestes;
  readonly revalider: (chemins: readonly string[]) => void;
  readonly maintenant: () => Date;
  /** E-mail « réservée » à l'apporteur, APRÈS la transaction, quand le SIRET pose la réservation. Facultatif. */
  readonly apresReservation?: (e: {
    demandeId: string;
    presentationId: string;
    contactAt: Date;
  }) => Promise<void>;
}

export const interrupteurGestesEteint = async (): Promise<boolean> => false;

export function depsGestesParDefaut(
  extra: Pick<DepsGestes, "session" | "revalider"> & Partial<Pick<DepsGestes, "interrupteur">>,
): DepsGestes {
  return {
    interrupteur: interrupteurGestesEteint,
    db: prisma as unknown as DbGestes,
    maintenant: () => new Date(),
    // Importé à l'appel : le module des messages tire la file d'e-mails, que les gestes ne chargent pas au démarrage.
    apresReservation: async (e) =>
      (await import("./messages-gestes-appel")).apresReservationTardive(e),
    ...extra,
  };
}

class Refus extends Error {
  constructor(readonly code: CodeRefusGeste) {
    super(code);
  }
}
class SirenChange extends Error {}

const refus = (code: CodeRefusGeste): ResultatGeste => ({
  ok: false,
  code,
  message: MESSAGES_GESTES[code],
});
const codePrisma = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

function enRefus(e: unknown): ResultatGeste {
  if (e instanceof Refus) return refus(e.code);
  if (
    estConflitSerialisation(e) ||
    (e as { name?: unknown } | null)?.name === "ConflitSerialisationError"
  )
    return refus("conflit");
  if (codePrisma(e) === "P2021" || codePrisma(e) === "P2022") return refus("colonne_absente");
  // Journal technique : le seul code d'erreur, jamais le message ni une donnée.
  const code = codePrisma(e) ?? (e instanceof Error ? e.name : "inconnu");
  console.error("[gestes-equipe] erreur inattendue", { code: String(code).slice(0, 40) });
  return { ok: false, code: "erreur", message: MESSAGES_GESTES.erreur };
}

async function acces(d: DepsGestes): Promise<{ s: SessionGeste } | { r: ResultatGeste }> {
  const s = await d.session().catch(() => null);
  if (!s || (s.role !== "admin" && s.role !== "super_admin")) return { r: refus("acces_refuse") };
  let ouvert = false;
  try {
    ouvert = (await d.interrupteur()) === true;
  } catch {
    ouvert = false; // illisible = éteint
  }
  return ouvert ? { s } : { r: refus("interrupteur_eteint") };
}

const uuid = z.string().uuid();
const demandeSchema = z.object({ demandeId: uuid }).strict();
const siretSchema = z.object({ demandeId: uuid, siret: z.string().max(40) }).strict();

/** La liste, la fiche et « À relancer » : les trois écrans où la demande se voit. */
export function cheminsDesGestes(demandeId: string, adminPath: (s: string) => string): string[] {
  return [
    adminPath("collaborateurs/demandes"),
    adminPath(`collaborateurs/demandes/${demandeId}`),
    adminPath("collaborateurs/demandes/a-relancer"),
  ];
}

const sirenNet = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim();
  return /^\d{9}$/.test(t) ? t : null;
};

async function trace(
  d: DepsGestes,
  memberId: string,
  action: string,
  s: SessionGeste,
  details: { [k: string]: string | number | boolean | null },
) {
  try {
    // Identifiants et codes fermés seulement : jamais un nom, une adresse ou un texte libre.
    await d.db.teamMemberEvent.create({ data: { memberId, action, actor: s.userId, details } });
  } catch {
    // La trace manque, le geste est écrit : on ne le défait pas.
  }
}

/**
 * Cadre commun : SIREN lu hors transaction, verrous (SIREN triés puis demande) en première requête, SIREN relu dedans
 * (changé = tentative abandonnée puis refaite), heure relue à chaque relance.
 */
async function executer<T>(
  d: DepsGestes,
  demandeId: string,
  sirensEnPlus: readonly string[],
  corps: (tx: Tx, maintenant: Date, siren: string | null) => Promise<T>,
): Promise<T> {
  for (let essai = 1; ; essai++) {
    const lue = await d.db.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: { siren: true, siret: true },
    });
    if (!lue) throw new Refus("introuvable");
    const sirenLu = sirenNet(lue.siren) ?? sirenNet(lue.siret?.slice(0, 9));
    try {
      return await avecRelanceSerialisation(() =>
        d.db.$transaction(async (tx) => {
          await verrouillerDemande(tx, {
            siren: [sirenLu, ...sirensEnPlus],
            demandeId,
            avecDemande: true,
          });
          const maintenant = d.maintenant(); // relue ICI : une relance relit l'heure
          const ligne = await tx.teamMemberDemande.findUnique({
            where: { id: demandeId },
            select: { siren: true, siret: true },
          });
          if (!ligne) throw new Refus("introuvable");
          const sirenSous = sirenNet(ligne.siren) ?? sirenNet(ligne.siret?.slice(0, 9));
          if (sirenSous !== sirenLu) throw new SirenChange();
          return corps(tx, maintenant, sirenSous);
        }, OPTIONS_SERIALIZABLE),
      );
    } catch (err) {
      if (err instanceof SirenChange && essai < TENTATIVES_SIREN) continue;
      if (err instanceof SirenChange) throw new Refus("conflit");
      throw err;
    }
  }
}

const SELECTION = {
  id: true,
  memberId: true,
  submissionId: true,
  regime: true,
  siren: true,
  siret: true,
  siretOrigine: true,
  apporteurId: true,
  presentationId: true,
  appelEtat: true,
  appelContactId: true,
  repriseAt: true,
  rappelPersonneAt: true,
  gardeJusquAt: true,
  campagneExclueAt: true,
  campagneExclueMotif: true,
} as const;

/** Lit la demande sous verrou ; refuse une demande absente ou effacée (soumission effacée ou mise en corbeille). */
async function lireDemandeVivante(tx: Tx, demandeId: string) {
  const dem = await tx.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: SELECTION,
  });
  if (!dem) throw new Refus("introuvable");
  if (dem.campagneExclueMotif === "effacement") throw new Refus("demande_effacee");
  const sub = await tx.submission.findUnique({
    where: { id: dem.submissionId },
    select: { deletedAt: true },
  });
  if (!sub || sub.deletedAt !== null) throw new Refus("demande_effacee");
  return dem;
}

// ───────────────────────── 1. Reprendre cette demande ─────────────────────────

export async function reprendreDemandeAppel(
  brut: unknown,
  d: DepsGestes,
  adminPath: (s: string) => string,
): Promise<ResultatGeste> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const p = demandeSchema.safeParse(brut);
  if (!p.success) return refus("saisie_invalide");
  const { demandeId } = p.data;

  let memberId: string;
  let priseEnCharge: boolean;
  let sansEntreprise = false;
  let refusPec: string | null = null;
  try {
    const sorti = await executer(d, demandeId, [], async (tx, maintenant, siren) => {
      const l = await lireDemandeVivante(tx, demandeId);
      if (l.regime !== REGIME_APPEL_V4) throw new Refus("autre_regime");
      if (l.appelContactId !== null) throw new Refus("contact_deja_note");
      if (l.repriseAt !== null) throw new Refus("deja_reprise");
      if (l.rappelPersonneAt !== null) throw new Refus("client_deja_rappele");
      const r = await tx.teamMemberDemande.updateMany({
        where: {
          id: demandeId,
          regime: REGIME_APPEL_V4,
          repriseAt: null,
          rappelPersonneAt: null,
          appelContactId: null,
        },
        data: {
          repriseAt: maintenant,
          repriseMotif: MOTIF_REPRISE_EQUIPE,
          reprisePar: a.s.userId,
          appelEtat: ETAT_APPEL_ECHUE, // libère la place de l'index unique des options
        },
      });
      if (r.count !== 1) throw new Refus("conflit");
      // La prise en charge, dans la MÊME transaction : une panne au milieu n'écrit rien.
      let pec = false;
      let motif: string | null = null;
      if (siren !== null) {
        const res = await prendreEnChargeDansTx(
          tx as unknown as TxPriseEnCharge,
          siren,
          l.siret ?? null,
          a.s.userId,
          MOTIF_PRISE_EN_CHARGE_EQUIPE,
          maintenant,
        );
        pec = res.ok;
        motif = res.ok ? null : res.motif;
      }
      return { memberId: l.memberId, pec, motif, sansEntreprise: siren === null };
    });
    memberId = sorti.memberId;
    priseEnCharge = sorti.pec;
    refusPec = sorti.motif;
    sansEntreprise = sorti.sansEntreprise;
  } catch (err) {
    return enRefus(err);
  }

  await trace(d, memberId, ACTION_REPRISE_EQUIPE, a.s, { demandeId, motif: MOTIF_REPRISE_EQUIPE });
  if (refusPec !== null) {
    await trace(d, memberId, ACTION_PRISE_EN_CHARGE_REFUSEE, a.s, { demandeId, motif: refusPec });
  }
  d.revalider(cheminsDesGestes(demandeId, adminPath));
  return {
    ok: true,
    priseEnCharge,
    message: priseEnCharge
      ? "Demande reprise. L'entreprise est maintenant suivie par Axion-IA.com."
      : sansEntreprise
        ? "Demande reprise. Aucune entreprise identifiée : ajoutez le SIRET."
        : "Demande reprise. L'entreprise n'a pas pu être mise en suivi : elle est déjà réservée ou suivie.",
  };
}

// ───────────────────────── 2. Ajouter le SIRET ─────────────────────────

const MOTIFS_A_TRANCHER: Readonly<Record<MotifATrancher, string>> = {
  non_habilite: "l'apporteur ne peut pas réserver cette entreprise.",
  occupee: "l'entreprise est déjà réservée ou suivie.",
  reservation_finie: "le délai de réservation, compté depuis son appel, est déjà passé.",
  appel_examine: "l'appel est en examen ou n'a pas été retenu.",
};

/**
 * La demande a un contact noté PAR L'APPORTEUR, sans présentation ni reprise : le premier SIRET rejoue alors les
 * contrôles du contact. Lecture sous verrou (`tx`). `null` : cas ordinaire (aucun contact, ou noté par l'équipe).
 */
async function lireContactSansSuite(
  tx: Tx,
  l: {
    regime: string | null;
    apporteurId: string | null;
    appelContactId: string | null;
    presentationId: string | null;
    repriseAt: Date | null;
  },
) {
  if (
    l.regime !== REGIME_APPEL_V4 ||
    !l.apporteurId ||
    !l.appelContactId ||
    l.presentationId !== null ||
    l.repriseAt !== null
  )
    return null;
  const ligne = await tx.teamMemberDemandeAppel.findUnique({
    where: { id: l.appelContactId },
    select: { auteur: true, nature: true, declareAt: true, controle: true },
  });
  if (!ligne || ligne.auteur !== "apporteur" || ligne.nature !== "contact") return null;
  const remplacee = await tx.teamMemberDemandeAppel.findFirst({
    where: { remplaceId: l.appelContactId },
    select: { id: true },
  });
  return {
    apporteurId: l.apporteurId,
    ligne: { declareAt: ligne.declareAt, controle: remplacee ? "remplacee" : ligne.controle },
  };
}

export async function completerSiret(
  brut: unknown,
  d: DepsGestes,
  adminPath: (s: string) => string,
): Promise<ResultatGeste> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const p = siretSchema.safeParse(brut);
  if (!p.success) return refus("saisie_invalide");
  const { demandeId } = p.data;
  const controle = checkSiretFormat(p.data.siret);
  if (!controle.ok) return refus("siret_invalide");
  const siret = controle.value;
  const sirenNeuf = siret.slice(0, 9);

  let memberId: string;
  let contact: {
    affectation: "gardee" | "a_trancher";
    motif: MotifATrancher | null;
    reservee: { presentationId: string; contactAt: Date } | null;
  } | null = null;
  try {
    const sorti = await executer(
      d,
      demandeId,
      [sirenNeuf],
      async (tx, maintenant, sirenDemande) => {
        const l = await lireDemandeVivante(tx, demandeId);
        // Le même SIRET déjà posé par l'équipe : le geste rejoué ne change rien.
        if (l.siret === siret && l.siretOrigine === ORIGINE_SIRET_EQUIPE)
          return { memberId: l.memberId, deja: true as const, contact: null };
        if (l.siret !== null) throw new Refus("siret_deja_pose");
        // Un SIRET d'une autre entreprise que celle de la demande n'est jamais ajouté.
        if (sirenDemande !== null && sirenDemande !== sirenNeuf)
          throw new Refus("autre_entreprise");
        // Contact noté par l'apporteur, sans présentation ni reprise : le SIRET qui arrive rejoue les contrôles du contact.
        const contact = await lireContactSansSuite(tx, l);
        if (contact) {
          const issue =
            contact.ligne.controle === "remplacee"
              ? ({
                  presentationId: null,
                  affectation: "a_trancher",
                  motif: "appel_examine",
                  creee: false,
                } as const)
              : await controlerEtReserverContact(tx, {
                  apporteurId: contact.apporteurId,
                  demandeId,
                  submissionId: l.submissionId,
                  siren: sirenNeuf,
                  siret,
                  declareAt: contact.ligne.declareAt,
                  maintenant,
                  controle: contact.ligne.controle,
                });
          const r = await tx.teamMemberDemande.updateMany({
            where: {
              id: demandeId,
              siret: null,
              presentationId: null,
              repriseAt: null,
              appelContactId: l.appelContactId,
              AND: [{ OR: [{ siren: null }, { siren: sirenNeuf }] }],
            },
            data: {
              siret,
              siretOrigine: ORIGINE_SIRET_EQUIPE,
              siren: sirenNeuf,
              ...(issue.presentationId ? { presentationId: issue.presentationId } : {}),
              affectation: issue.affectation,
              affectationAt: maintenant,
            },
          });
          if (r.count !== 1) throw new Refus("conflit"); // annule aussi la présentation créée
          return {
            memberId: l.memberId,
            deja: false as const,
            contact: {
              affectation: issue.affectation,
              motif: issue.motif,
              // Réservation NEUVE posée par ce geste (une réservation déjà là a déjà eu son e-mail).
              reservee:
                issue.creee && issue.presentationId
                  ? { presentationId: issue.presentationId, contactAt: contact.ligne.declareAt }
                  : null,
            },
          };
        }
        // Une option, une offre ou une présentation déjà là : on n'y touche pas.
        if (
          l.presentationId !== null ||
          (l.appelEtat !== null && ETATS_OCCUPANTS.includes(l.appelEtat)) ||
          (l.regime === REGIME_APPEL_V4 && l.repriseAt === null && l.gardeJusquAt !== null)
        )
          throw new Refus("demande_engagee");
        const autre = await tx.teamMemberDemande.findFirst({
          where: {
            id: { not: demandeId },
            regime: REGIME_APPEL_V4,
            repriseAt: null,
            siret,
            OR: [
              { appelEtat: { in: ETATS_OCCUPANTS } },
              { appelEtat: null, promesseClientAt: { not: null } },
            ],
          },
          select: { id: true },
        });
        if (
          autre ||
          (await optionAppelOccupe(tx, {
            siren: sirenNeuf,
            siret,
            saufDemandeId: demandeId,
            maintenant,
          }))
        )
          throw new Refus("autre_demande");
        if (
          await perimetreOccupeParPresentation(
            tx,
            { siren: sirenNeuf, siret, entreprise: false },
            maintenant,
          )
        )
          throw new Refus("deja_suivie");
        // La colonne `siren`, si elle est vide, est écrite dans le MÊME updateMany ; un SIREN différent n'est jamais
        // remplacé (la condition l'exclut, et le refus `autre_entreprise` est levé plus haut).
        const r = await tx.teamMemberDemande.updateMany({
          where: {
            id: demandeId,
            siret: null,
            presentationId: null,
            AND: [
              { OR: [{ appelEtat: null }, { appelEtat: { notIn: ETATS_OCCUPANTS } }] },
              { OR: [{ siren: null }, { siren: sirenNeuf }] },
            ],
          },
          data: { siret, siretOrigine: ORIGINE_SIRET_EQUIPE, siren: sirenNeuf },
        });
        if (r.count !== 1) throw new Refus("conflit");
        return { memberId: l.memberId, deja: false as const, contact: null };
      },
    );
    memberId = sorti.memberId;
    if (sorti.deja) return { ok: true, deja: true, message: "Ce SIRET est déjà ajouté." };
    contact = sorti.contact;
  } catch (err) {
    return enRefus(err);
  }

  await trace(d, memberId, ACTION_SIRET_COMPLETE, a.s, {
    demandeId,
    origine: ORIGINE_SIRET_EQUIPE,
  });
  if (contact) {
    // Codes fermés et identifiant de demande seulement.
    await trace(
      d,
      memberId,
      contact.affectation === "gardee"
        ? ACTION_SIRET_CONTACT_RESERVE
        : ACTION_SIRET_CONTACT_A_TRANCHER,
      a.s,
      { demandeId, motif: contact.motif },
    );
  }
  // E-mail « réservée » : après la transaction et la trace, une seule fois ; une panne ne défait pas le geste.
  if (contact?.reservee && d.apresReservation) {
    try {
      await d.apresReservation({ demandeId, ...contact.reservee });
    } catch {
      // le SIRET est écrit : on ne le défait pas
    }
  }
  d.revalider(cheminsDesGestes(demandeId, adminPath));
  return {
    ok: true,
    message: contact
      ? contact.affectation === "gardee"
        ? "SIRET ajouté. L'entreprise est réservée à l'apporteur, à compter de la date de son appel."
        : `SIRET ajouté. Aucune réservation n'a été posée : ${MOTIFS_A_TRANCHER[contact.motif ?? "occupee"]} L'équipe doit trancher.`
      : "SIRET ajouté à la demande.",
  };
}

// ───────────────────────── 3. Ne plus relancer ─────────────────────────

export async function exclureDesRelances(
  brut: unknown,
  d: DepsGestes,
  adminPath: (s: string) => string,
): Promise<ResultatGeste> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const p = demandeSchema.safeParse(brut);
  if (!p.success) return refus("saisie_invalide");
  const { demandeId } = p.data;

  let memberId: string;
  try {
    const sorti = await executer(d, demandeId, [], async (tx, maintenant) => {
      const l = await lireDemandeVivante(tx, demandeId);
      if (l.campagneExclueAt !== null) {
        // Même motif « equipe » : l'état voulu est atteint, le geste rejoué ne change rien.
        if (l.campagneExclueMotif === MOTIF_EXCLUSION_EQUIPE)
          return { memberId: l.memberId, deja: true as const };
        throw new Refus("deja_exclue");
      }
      const r = await tx.teamMemberDemande.updateMany({
        where: { id: demandeId, campagneExclueAt: null },
        data: {
          campagneExclueAt: maintenant,
          campagneExclueMotif: MOTIF_EXCLUSION_EQUIPE,
          campagneExcluePar: a.s.userId,
        },
      });
      if (r.count !== 1) throw new Refus("deja_exclue");
      return { memberId: l.memberId, deja: false as const };
    });
    memberId = sorti.memberId;
    if (sorti.deja)
      return { ok: true, deja: true, message: "Cette demande est déjà retirée des relances." };
  } catch (err) {
    return enRefus(err);
  }

  await trace(d, memberId, ACTION_EXCLUSION_RELANCES, a.s, {
    demandeId,
    motif: MOTIF_EXCLUSION_EQUIPE,
  });
  d.revalider(cheminsDesGestes(demandeId, adminPath));
  return { ok: true, message: "Cette demande ne sera plus relancée." };
}
