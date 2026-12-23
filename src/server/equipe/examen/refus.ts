/**
 * L'examen avant mise en ligne (RED-4i) CONSEILLE et ne bloque pas : `avisExamen` rend les conseils affichés après
 * la mise en ligne. Seule `refusProtection` refuse (SIREN, e-mail, téléphone dans les textes). `refusExamen` sert
 * à dire si la page est « prête ». `verifierForcage` est la seule porte de « Publier quand même » ; elle revérifie tout, y compris l'étage 0,
 * sur l'état réel de la fiche au moment de l'appel.
 *
 * Éteint (`equipe.examen_pages`) : aucun refus, la mise en ligne se comporte comme avant.
 */
import { prisma } from "@/lib/prisma";
import { contientEmailOuTelephone, contientNumeroEntreprise, gardesLegales } from "./gardes";
import { construireDossierPage } from "./dossier";
import { phraseDeRaison } from "./libelles";
import {
  CLES_EQUIPE,
  interrupteurEquipeActif,
  lireAutorisesForcage,
} from "@/server/equipe/interrupteurs";

export const MESSAGE_EXAMEN_NON_PRETE =
  "La page ne peut pas encore être mise en ligne : la relecture automatique ne l'a pas déclarée prête. Ouvrez la fiche, cliquez sur « Relancer l'examen », attendez le résultat, puis réessayez.";
export const MESSAGE_FORCAGE_RESERVE = "Action réservée.";
export const MOTIF_FORCAGE_MIN = 20;
export const MOTIF_FORCAGE_MAX = 500;

export interface ExamenPourPublication {
  readonly id: string;
  readonly etat: string;
  readonly verdict: string | null;
  readonly empreinteDossier: string | null;
  readonly codesGardes?: unknown;
  readonly raisons?: unknown;
}

export interface EtatExamenPourPublication {
  readonly interrupteurActif: boolean;
  readonly examen: ExamenPourPublication | null;
  /** Empreinte de la page telle qu'elle est maintenant ; `null` : non calculable. */
  readonly empreinteActuelle: string | null;
}

/** Vrai si l'examen jugeait une autre version de la page que celle d'aujourd'hui (ou si on ne sait pas). */
export function examenPerime(e: EtatExamenPourPublication): boolean {
  const x = e.examen;
  if (!x || !x.empreinteDossier || !e.empreinteActuelle) return true;
  return x.empreinteDossier !== e.empreinteActuelle;
}

/** `null` : rien à refuser. Sinon le message, mot pour mot. */
export function refusExamen(e: EtatExamenPourPublication): string | null {
  if (!e.interrupteurActif) return null;
  const x = e.examen;
  if (!x || x.etat !== "termine" || x.verdict !== "prete" || examenPerime(e)) {
    return MESSAGE_EXAMEN_NON_PRETE;
  }
  return null;
}

export const AVIS_AUCUN_EXAMEN = "La relecture automatique n'a pas encore examiné cette page.";
export const AVIS_EXAMEN_PERIME = "La page a changé depuis le dernier examen.";
export const AVIS_EXAMEN_SANS_AVIS = "La relecture automatique n'a pas rendu d'avis.";
export const AVIS_A_REPRENDRE = "La relecture automatique conseille de reprendre la page.";
export const MESSAGE_CONTROLE_IMPOSSIBLE = "Le contrôle des textes n'a pas pu se faire. Réessayez.";
export const messageDonneePrivee = (champ: string): string =>
  `Un numéro SIREN, un e-mail ou un téléphone apparaît dans le champ « ${champ} » : retirez-le, puis validez.`;

/** Phrases fixes des raisons de l'examen (étage 0 si la page est « bloquée »), sans doublon. */
function phrasesDeLExamen(x: ExamenPourPublication): string[] {
  const phrases = new Set<string>();
  const source = x.verdict === "bloquee" ? x.codesGardes : x.raisons;
  for (const r of Array.isArray(source) ? source : []) {
    const o = typeof r === "string" ? { code: r } : (r as { code?: unknown } | null);
    const phrase = typeof o?.code === "string" ? phraseDeRaison(o.code) : null;
    if (phrase) phrases.add(phrase);
  }
  return [...phrases];
}

/** Les conseils de l'examen, sans bloquer. `[]` : examen éteint, ou page « prête » et examen frais. */
export function avisExamen(e: EtatExamenPourPublication): string[] {
  if (refusExamen(e) === null) return [];
  const x = e.examen;
  if (!x) return [AVIS_AUCUN_EXAMEN];
  if (x.etat !== "termine" || x.verdict === "non_rendu") return [AVIS_EXAMEN_SANS_AVIS];
  if (x.verdict === "prete") return [AVIS_EXAMEN_PERIME];
  const phrases = phrasesDeLExamen(x);
  return phrases.length > 0 ? phrases : [AVIS_A_REPRENDRE];
}

/** Les conseils laissés de côté, en CODES seulement (trace de la mise en ligne). */
export function codesConseils(e: EtatExamenPourPublication): string[] {
  if (refusExamen(e) === null) return [];
  const x = e.examen;
  if (!x) return ["aucun_examen"];
  if (x.etat !== "termine" || x.verdict === "non_rendu") return ["examen_sans_avis"];
  if (x.verdict === "prete") return ["examen_perime"];
  const source = x.verdict === "bloquee" ? x.codesGardes : x.raisons;
  const codes = (Array.isArray(source) ? source : [])
    .map((r) => (typeof r === "string" ? r : (r as { code?: unknown } | null)?.code))
    .filter((c): c is string => typeof c === "string" && phraseDeRaison(c) !== null);
  return codes.length > 0 ? [...new Set(codes)] : ["a_reprendre"];
}

type BaseDossier = Parameters<typeof construireDossierPage>[1];

/** Les textes qui portent un SIREN, un e-mail ou un téléphone ; `null` : le contrôle n'a pas pu se faire. */
async function textesPrives(
  memberId: string,
  db: BaseDossier,
): Promise<Array<{ champ: string; texte: string }> | null> {
  try {
    const dossier = await construireDossierPage(memberId, db);
    if (!dossier) return null;
    const { textesPersonne, textesPage, textesAffiches = [] } = dossier.etatGardes;
    // Les champs affichés d'abord : ils donnent le nom le plus précis à corriger.
    const tous = [
      ...textesAffiches,
      ...textesPersonne.map((texte) => ({ champ: "Réponses au questionnaire", texte })),
      ...textesPage.map((texte) => ({ champ: "Texte de la page", texte })),
    ];
    return tous.filter(
      ({ texte }) => contientNumeroEntreprise(texte) || contientEmailOuTelephone([texte]),
    );
  } catch {
    return null;
  }
}

/**
 * Protection de la personne, rejouée même examen éteint : SIREN, e-mail ou téléphone dans les textes.
 * `null` : rien à refuser. Un contrôle qui ne peut pas se faire refuse aussi.
 * `db` : la transaction en cours, pour juger la fiche telle qu'elle serait enregistrée.
 */
export async function refusProtection(
  memberId: string,
  db: BaseDossier = prisma,
): Promise<string | null> {
  const prives = await textesPrives(memberId, db);
  if (!prives) return MESSAGE_CONTROLE_IMPOSSIBLE;
  return prives[0] ? messageDonneePrivee(prives[0].champ) : null;
}

/**
 * Pour un enregistrement : prend l'état AVANT l'écriture et rend le contrôle à jouer APRÈS, dans la même
 * transaction. Il ne refuse que ce que l'écriture a fait apparaître : un texte déjà en place, inchangé, passe.
 */
export async function preparerRefusNouveau(
  memberId: string,
  db: BaseDossier,
): Promise<() => Promise<string | null>> {
  const cle = (p: { champ: string; texte: string }) => JSON.stringify([p.champ, p.texte]);
  const dejaLa = new Set((await textesPrives(memberId, db))?.map(cle));
  return async () => {
    const apres = await textesPrives(memberId, db);
    if (!apres) return MESSAGE_CONTROLE_IMPOSSIBLE;
    const nouveau = apres.find((p) => !dejaLa.has(cle(p)));
    return nouveau ? messageDonneePrivee(nouveau.champ) : null;
  };
}

/** Lit l'interrupteur, le dernier examen et l'empreinte actuelle. Une erreur de lecture se lit comme « pas prête ». */
export async function lireEtatExamen(
  memberId: string,
  db: Pick<typeof prisma, "teamPageExamen"> = prisma,
): Promise<EtatExamenPourPublication> {
  const interrupteurActif = await interrupteurEquipeActif(CLES_EQUIPE.examenPages);
  if (!interrupteurActif) return { interrupteurActif, examen: null, empreinteActuelle: null };
  try {
    const examen = await db.teamPageExamen.findFirst({
      where: { memberId },
      orderBy: { creeLe: "desc" },
      select: {
        id: true,
        etat: true,
        verdict: true,
        empreinteDossier: true,
        codesGardes: true,
        raisons: true,
      },
    });
    const empreinteActuelle = examen
      ? ((await construireDossierPage(memberId))?.empreinte ?? null)
      : null;
    return { interrupteurActif, examen, empreinteActuelle };
  } catch {
    return { interrupteurActif, examen: null, empreinteActuelle: null };
  }
}

export type ResultatForcage =
  { ok: true; examenId: string } | { ok: false; erreur: string; code: string };

/**
 * Toutes les conditions du forçage, dans l'ordre, avant toute écriture. `bloquee` n'est jamais forçable ;
 * l'étage 0 est rejoué sur l'état réel de la fiche.
 */
export async function verifierForcage(e: {
  memberId: string;
  userId: string;
  examenId: string;
  motif: string;
}): Promise<ResultatForcage> {
  const reserve = { ok: false as const, erreur: MESSAGE_FORCAGE_RESERVE, code: "reserve" };
  if (!(await lireAutorisesForcage()).includes(e.userId)) return reserve;

  const motif = e.motif.trim();
  if (motif.length < MOTIF_FORCAGE_MIN || motif.length > MOTIF_FORCAGE_MAX) {
    return { ok: false, erreur: "Le motif est nécessaire (20 à 500 caractères).", code: "motif" };
  }

  const etat = await lireEtatExamen(e.memberId);
  const x = etat.examen;
  if (!etat.interrupteurActif || !x || x.id !== e.examenId || x.etat !== "termine") {
    return { ok: false, erreur: "La page a changé : relancez l'examen.", code: "changee" };
  }
  if (x.verdict === "bloquee") {
    return { ok: false, erreur: "Mise en ligne impossible.", code: "bloquee" };
  }
  const forcable = x.verdict === "a_refaire" || x.verdict === "non_rendu" || examenPerime(etat);
  if (!forcable) {
    return {
      ok: false,
      erreur: "La page est prête : mettez-la en ligne normalement.",
      code: "prete",
    };
  }

  // Étage 0 rejoué maintenant : un retrait, un refus, un consentement retiré ou un numéro apparu bloquent.
  const dossier = await construireDossierPage(e.memberId);
  const membre = dossier
    ? null
    : await prisma.teamMember.findUnique({ where: { id: e.memberId }, select: { id: true } });
  if (!dossier) {
    return {
      ok: false,
      erreur: membre ? "La page n'est pas assez complète." : "Fiche introuvable.",
      code: "incomplete",
    };
  }
  const gardes = gardesLegales(dossier.etatGardes);
  if (!gardes.ok) {
    const code = gardes.codes[0]!;
    return {
      ok: false,
      erreur: `Mise en ligne impossible : ${phraseDeRaison(code) ?? code}`,
      code: `garde-${code}`,
    };
  }
  return { ok: true, examenId: x.id };
}
