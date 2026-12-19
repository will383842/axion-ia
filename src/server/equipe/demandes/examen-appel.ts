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
 * AUCUNE décision automatique, aucun compteur ni statistique par apporteur, aucun e-mail, aucun effet sur une
 * commission. Aucun `delete`. Une ligne remplacée par une correction n'est pas examinable.
 */
import { z } from "zod";

import { dechiffrerParole } from "@/lib/chiffrer-parole";
import { prisma } from "@/lib/prisma";
import {
  avecRelanceSerialisation,
  estConflitSerialisation,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import { CONTROLE_EN_EXAMEN, cheminsARafraichir } from "./appel-equipe";
import { MOTIF_EXAMEN_MAX, MOTIF_EXAMEN_MIN } from "./examen-appel-delai";
import { preparerParoleAppel } from "./parole-appel";

export { CONTROLE_EN_EXAMEN };
export const CONTROLE_COHERENT = "coherent";
/** Un appel noté par l'apporteur naît « a_controler » : l'équipe peut l'examiner, comme une ligne « coherent ». */
export const CONTROLE_A_CONTROLER = "a_controler";
const CONTROLES_OUVRABLES = [CONTROLE_COHERENT, CONTROLE_A_CONTROLER];
export const CONTROLE_NON_RETENUE = "non_retenue";
export { MOTIF_EXAMEN_MAX, MOTIF_EXAMEN_MIN };
export const DECISIONS = ["maintenir", "ne_pas_retenir"] as const;
export type Decision = (typeof DECISIONS)[number];

export type CodeRefusExamen =
  | "acces_refuse"
  | "interrupteur_eteint"
  | "saisie_invalide"
  | "motif_court"
  | "deja_ouvert"
  | "deja_clos"
  | "conflit"
  | "introuvable";

export const MESSAGES_EXAMEN: Readonly<Record<CodeRefusExamen | "erreur", string>> = {
  acces_refuse: "Accès réservé au super administrateur.",
  interrupteur_eteint: "L'examen des appels n'est pas ouvert pour le moment.",
  saisie_invalide: "L'examen n'a pas été modifié. Vérifiez les champs du formulaire.",
  motif_court: `Le motif doit faire au moins ${MOTIF_EXAMEN_MIN} caractères.`,
  deja_ouvert: "Un examen est déjà ouvert sur cet appel.",
  deja_clos: "L'examen de cet appel est déjà clos.",
  conflit:
    "Le journal a changé pendant votre saisie. Rien n'a été écrit : relisez-le, votre texte est gardé.",
  introuvable: "Cet appel est introuvable, remplacé par une correction, ou sans examen ouvert.",
  erreur: "L'examen n'a pas été modifié. Votre texte est gardé : réessayez.",
};

export type ResultatExamen =
  | { ok: true; message: string; ligneId: string }
  | {
      ok: false;
      code: CodeRefusExamen | "erreur";
      message: string;
      /** Refus « conflit » : la vraie dernière ligne du journal (vide = aucune). */
      derniereLigneId?: string | null;
    };

export interface SessionExamen {
  readonly userId: string;
  readonly role: string;
}

interface LigneExamen {
  id: string;
  demandeId: string;
  controle: string;
  controleAt: Date | null;
  controleMotif: string | null;
}
export interface TxExamen {
  $queryRaw(...a: unknown[]): Promise<unknown>;
  teamMemberDemande: {
    findUnique(a: Record<string, unknown>): Promise<{ memberId: string } | null>;
  };
  teamMemberDemandeAppel: {
    findUnique(a: Record<string, unknown>): Promise<LigneExamen | null>;
    findFirst(a: Record<string, unknown>): Promise<{ id: string } | null>;
    updateMany(a: Record<string, unknown>): Promise<{ count: number }>;
  };
}
export interface DbExamen {
  $transaction<T>(
    fn: (tx: TxExamen) => Promise<T>,
    options?: { isolationLevel: string },
  ): Promise<T>;
  adminUser: {
    findUnique(a: Record<string, unknown>): Promise<{ role: string; status: string } | null>;
  };
  teamMemberEvent: { create(a: { data: Record<string, unknown> }): Promise<unknown> };
}
export interface DepsExamen {
  readonly session: () => Promise<SessionExamen | null>;
  /** Éteint par défaut : `equipe.console_appels` est passé par dépendance. */
  readonly interrupteur: () => Promise<boolean>;
  readonly db: DbExamen;
  readonly revalider: (chemins: readonly string[]) => void;
  readonly maintenant: () => Date;
}

export const interrupteurExamenEteint = async (): Promise<boolean> => false;

export function depsExamenParDefaut(
  extra: Pick<DepsExamen, "session" | "revalider"> & Partial<Pick<DepsExamen, "interrupteur">>,
): DepsExamen {
  return {
    interrupteur: interrupteurExamenEteint,
    db: prisma as unknown as DbExamen,
    maintenant: () => new Date(),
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
export const ouvertureSchema = z.object(entreeBase).strict();
export const clotureSchema = z.object({ ...entreeBase, decision: z.enum(DECISIONS) }).strict();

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
async function acces(d: DepsExamen): Promise<{ s: SessionExamen } | { r: ResultatExamen }> {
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

/** Le verrou de la demande : PREMIÈRE requête de la transaction. Rend l'identifiant du membre pour la trace. */
async function verrouillerDemande(tx: TxExamen, demandeId: string): Promise<string> {
  await tx.$queryRaw`SELECT id FROM team_member_demandes WHERE id = ${demandeId}::uuid FOR UPDATE`;
  const dem = await tx.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: { memberId: true },
  });
  if (!dem) throw new Refus("introuvable");
  return dem.memberId;
}

/** La ligne, sa demande, son remplacement éventuel et la dernière ligne vue : tout relu sous le verrou. */
async function lireLigne(
  tx: TxExamen,
  e: { demandeId: string; ligneId: string; derniereLigneId: string | null },
) {
  const ligne = await tx.teamMemberDemandeAppel.findUnique({
    where: { id: e.ligneId },
    select: { id: true, demandeId: true, controle: true, controleAt: true, controleMotif: true },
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
  try {
    const sorti = await avecRelanceSerialisation(() =>
      d.db.$transaction(async (tx) => {
        const membre = await verrouillerDemande(tx, e.demandeId);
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
        return { membre, maintenant };
      }, OPTIONS_SERIALIZABLE),
    );
    memberId = sorti.membre;
    ouvertAt = sorti.maintenant;
  } catch (err) {
    return enRefus(err);
  }
  await trace(d, memberId, "demande.appel_examen_ouvert", a.s, {
    demandeId: e.demandeId,
    ligneId: e.ligneId,
    controle: CONTROLE_EN_EXAMEN,
    ouvertLe: ouvertAt.toISOString(),
  });
  d.revalider(cheminsARafraichir(e.demandeId, adminPath));
  return { ok: true, message: "Examen ouvert.", ligneId: e.ligneId };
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
  const cible = e.decision === "maintenir" ? CONTROLE_COHERENT : CONTROLE_NON_RETENUE;

  let memberId: string;
  let ouvertAt: Date | null;
  let closAt: Date;
  try {
    const sorti = await avecRelanceSerialisation(() =>
      d.db.$transaction(async (tx) => {
        const membre = await verrouillerDemande(tx, e.demandeId);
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
        return { membre, ouvertAt: ligne.controleAt, maintenant };
      }, OPTIONS_SERIALIZABLE),
    );
    memberId = sorti.membre;
    ouvertAt = sorti.ouvertAt;
    closAt = sorti.maintenant;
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
  d.revalider(cheminsARafraichir(e.demandeId, adminPath));
  return {
    ok: true,
    message: e.decision === "maintenir" ? "Appel maintenu." : "Appel non retenu.",
    ligneId: e.ligneId,
  };
}
