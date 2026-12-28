/**
 * Quelles cibles d'alerte relèvent d'un essai ?
 *
 * Une session d'essai se joue de bout en bout : elle remplit les conditions des
 * règles d'alerte comme une vraie, et ses alertes noyaient les vraies. Ce module
 * rend, pour un lot de cibles, celles qui sont d'essai. Le jugement vient de
 * `perimetre.ts`, seule définition de « réel ».
 *
 * 🔴 DANS LE DOUTE, LA CIBLE EST RÉELLE ET L'ALERTE RESTE : type inconnu, cible
 * absente ou introuvable, lecture en panne. Une alerte d'essai en trop gêne ;
 * une alerte réelle perdue est un risque de conformité.
 *
 * ⚠️ Les lectures ne filtrent JAMAIS sur le drapeau : elles lisent les lignes et
 * jugent en mémoire. Un `where` sur le drapeau ferait de toute ligne rendue un
 * essai, sans que rien ne le vérifie.
 */

import { prisma } from "@/lib/prisma";
import { estUuid } from "@/lib/alertes/cible-id";
import { estNumeroEssai } from "./numerotation";
import {
  estFactureReelle,
  estInscriptionReelle,
  estSessionReelle,
  SELECTION_DRAPEAU_FACTURE,
} from "./perimetre";

export interface CibleAlerte {
  readonly cibleType?: string | null;
  readonly cibleId?: string | null;
}

const DRAPEAU_SESSION = { select: { estTestInterne: true } } as const;
const DRAPEAU_INSCRIPTION = { estTestInterne: true, session: DRAPEAU_SESSION } as const;

async function inscriptionsDEssai(ids: string[]): Promise<string[]> {
  const lignes = await prisma.enrollment.findMany({
    where: { id: { in: ids } },
    select: { id: true, ...DRAPEAU_INSCRIPTION },
  });
  return lignes.filter((e) => !estInscriptionReelle(e)).map((e) => e.id);
}

/** Par type de cible : les identifiants d'essai parmi ceux demandés. */
const LECTEURS = {
  async TrainingSession(ids: string[]) {
    const lignes = await prisma.trainingSession.findMany({
      where: { id: { in: ids } },
      select: { id: true, estTestInterne: true },
    });
    return lignes.filter((s) => !estSessionReelle(s)).map((s) => s.id);
  },
  Enrollment: inscriptionsDEssai,
  async DocumentGenere(ids: string[]) {
    const lignes = await prisma.documentGenere.findMany({
      where: { id: { in: ids } },
      select: { id: true, numero: true, session: DRAPEAU_SESSION },
    });
    return lignes
      .filter((d) => !estSessionReelle(d.session) || estNumeroEssai(d.numero))
      .map((d) => d.id);
  },
  async FactureFormation(ids: string[]) {
    const lignes = await prisma.factureFormation.findMany({
      where: { id: { in: ids } },
      select: { id: true, ...SELECTION_DRAPEAU_FACTURE },
    });
    return lignes.filter((f) => !estFactureReelle(f)).map((f) => f.id);
  },
  async DossierFinancement(ids: string[]) {
    const lignes = await prisma.dossierFinancement.findMany({
      where: { id: { in: ids } },
      select: { id: true, trainingSession: DRAPEAU_SESSION },
    });
    return lignes.filter((d) => !estSessionReelle(d.trainingSession)).map((d) => d.id);
  },
  // `Reclamation.enrollmentId` n'a pas de relation Prisma : deux lectures.
  async Reclamation(ids: string[]) {
    const lignes = await prisma.reclamation.findMany({
      where: { id: { in: ids } },
      select: { id: true, enrollmentId: true },
    });
    const inscriptions = [
      ...new Set(lignes.map((r) => r.enrollmentId).filter((v): v is string => v != null)),
    ];
    if (inscriptions.length === 0) return [];
    const essais = new Set(await inscriptionsDEssai(inscriptions));
    return lignes
      .filter((r) => r.enrollmentId != null && essais.has(r.enrollmentId))
      .map((r) => r.id);
  },
  // Une session d'essai ne porte jamais de devis (`creation.ts`) : seule la fiche
  // cliente inscrite au banc d'essai fait foi, jamais son nom. Un devis qui porte
  // une session réelle reste réel.
  async Devis(ids: string[]) {
    const lignes = await prisma.devis.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        client: { select: { testInterne: { select: { clientId: true } } } },
        sessions: DRAPEAU_SESSION,
      },
    });
    return lignes
      .filter((d) => d.client?.testInterne != null && !d.sessions.some(estSessionReelle))
      .map((d) => d.id);
  },
} satisfies Record<string, (ids: string[]) => Promise<string[]>>;

type TypeJuge = keyof typeof LECTEURS;

function estTypeJuge(type: string): type is TypeJuge {
  return Object.hasOwn(LECTEURS, type);
}

/** Clé d'une cible dans l'ensemble rendu par `ciblesDEssai`. */
export function cleCible(cibleType: string, cibleId: string): string {
  return `${cibleType}::${cibleId}`;
}

/** L'alerte vise-t-elle une cible de cet ensemble ? Sans cible : non. */
export function viseUnEssai(a: CibleAlerte, essais: ReadonlySet<string>): boolean {
  return a.cibleType != null && a.cibleId != null && essais.has(cleCible(a.cibleType, a.cibleId));
}

/**
 * Les cibles d'essai du lot, sous forme de clés `cleCible`. Une lecture par type
 * présent (deux pour les réclamations). Ne lève jamais : une lecture en panne est
 * journalisée et garde toutes les alertes de son type.
 */
export async function ciblesDEssai(cibles: Iterable<CibleAlerte>): Promise<Set<string>> {
  const parType = new Map<TypeJuge, Set<string>>();
  for (const { cibleType, cibleId } of cibles) {
    if (cibleType == null || cibleId == null) continue;
    // Un identifiant non UUID ferait échouer la lecture de tout son type.
    if (!estTypeJuge(cibleType) || !estUuid(cibleId)) continue;
    const ids = parType.get(cibleType) ?? new Set<string>();
    ids.add(cibleId);
    parType.set(cibleType, ids);
  }

  const essais = new Set<string>();
  await Promise.all(
    [...parType].map(async ([type, ids]) => {
      try {
        for (const id of await LECTEURS[type]([...ids])) essais.add(cleCible(type, id));
      } catch (err) {
        console.error(
          `[cibles-essai] drapeau d'essai illisible pour ${type}, alertes conservées :`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }),
  );
  return essais;
}
