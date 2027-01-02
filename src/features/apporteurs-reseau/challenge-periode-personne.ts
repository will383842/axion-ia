/**
 * Challenges réservés à ceux qui ont fini « Premiers pas » : charger la référence, et dire la période d'une
 * personne. Aucun calcul ici : tout passe par `fenetreIndividuelle`. Atteint par le WORKER.
 */
import { prisma } from "@/lib/prisma";

import {
  fenetreIndividuelle,
  jourParisDe,
  reglesFenetreDe,
  type Fenetre,
  type ReglesFenetre,
} from "./challenge-regles";

type AvecColonne = { reserveApresId: string | null; reserveApres?: ReglesFenetre | null };

/**
 * Attache `reserveApres` à chaque challenge, en UNE requête (aucune si aucun n'est réservé). Référence
 * absente, jamais publiée ou qui n'est pas un démarrage : `null`, le challenge est fermé. Une référence
 * suspendue ou archivée garde ses dates théoriques. Déjà attachée : elle n'est pas relue.
 */
export async function chargerReferences<T extends AvecColonne>(
  challenges: readonly T[],
  db: Pick<typeof prisma, "challengeApporteur"> = prisma,
): Promise<Array<T & { reserveApres: ReglesFenetre | null }>> {
  const ids = [
    ...new Set(
      challenges.flatMap((c) =>
        c.reserveApres === undefined && c.reserveApresId ? [c.reserveApresId] : [],
      ),
    ),
  ];
  const lues = new Map(
    (ids.length ? await db.challengeApporteur.findMany({ where: { id: { in: ids } } }) : [])
      .filter((r) => r.niveau === "demarrage" && r.publieAt !== null && !r.reserveApresId)
      .map((r) => [r.id, reglesFenetreDe({ ...r, reserveApresId: null, reserveApres: null })]),
  );
  return challenges.map((c) => ({
    ...c,
    reserveApres:
      c.reserveApres !== undefined ? c.reserveApres : (lues.get(c.reserveApresId ?? "") ?? null),
  }));
}

/** La période d'UNE personne sur ce challenge, ou `null` s'il ne lui est pas ouvert. */
export async function periodeDeLaPersonne(
  challengeId: string,
  apporteurId: string,
): Promise<Fenetre | null> {
  const c = await prisma.challengeApporteur.findUnique({ where: { id: challengeId } });
  if (!c) return null;
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signeParSocieteAt: true },
  });
  if (!a) return null;
  const [avecReference] = await chargerReferences([c]);
  return fenetreIndividuelle(
    reglesFenetreDe(avecReference!),
    a.signeParSocieteAt ? jourParisDe(a.signeParSocieteAt) : null,
  );
}

/** Ce qu'un challenge réservé reçoit de « Premiers pas » : l'identifiant, et ce que son règlement écrit. */
export interface Reservation {
  apresId: string;
  dureeJours: number;
  departLe: string;
  reference: ReglesFenetre;
}

/**
 * Le démarrage publié auquel rattacher un challenge, ou `null` s'il n'y en a pas EXACTEMENT un de complet.
 * Avec `jour` (copie, import) : seulement ceux qui sont ouverts ce jour-là.
 */
export async function demarragePublie(jour?: string): Promise<Reservation | null> {
  const lus = await prisma.challengeApporteur.findMany({
    where: { niveau: "demarrage", statut: "publie" },
  });
  const ouverts = lus.flatMap((r) => {
    const reference = reglesFenetreDe({ ...r, reserveApresId: null, reserveApres: null });
    const { dureeIndividuelleJours: dureeJours, departAuPlusTotLe: departLe } = reference;
    if (!dureeJours || !departLe || !reference.entrantsJusquAu || r.publieAt === null) return [];
    if (jour !== undefined && (jour < reference.debutLe || jour > reference.finLe)) return [];
    return [{ apresId: r.id, dureeJours, departLe, reference }];
  });
  return ouverts.length === 1 ? ouverts[0]! : null;
}

/** La réservation d'un challenge déjà réservé, lue sur SA référence ; `null` : référence absente. */
export async function reservationDe(apresId: string): Promise<Reservation | null> {
  const [lu] = await chargerReferences([{ reserveApresId: apresId }]);
  const reference = lu!.reserveApres;
  const dureeJours = reference?.dureeIndividuelleJours;
  const departLe = reference?.departAuPlusTotLe;
  return reference && dureeJours && departLe ? { apresId, dureeJours, departLe, reference } : null;
}

/**
 * Les jours de « Premiers pas » d'une personne vus d'un challenge réservé : `departLe` (son départ) et
 * `entreeLe` (le lendemain de son dernier jour, où elle entre), même après la fin de CE challenge. Le même
 * calcul que ses périodes, sans les bornes du challenge réservé. `null` : pas réservé, ou aucun droit connu.
 */
export function premiersJoursDeLaPersonne(
  c: ReglesFenetre,
  signeLe: string | null,
): { departLe: string; entreeLe: string } | null {
  if (!c.reserveApresId || !c.reserveApres) return null;
  const sansBornes = { ...c, debutLe: "0000-01-01", finLe: "9999-12-31" };
  const entreeLe = fenetreIndividuelle(sansBornes, signeLe)?.debutLe;
  const departLe = fenetreIndividuelle(c.reserveApres, signeLe)?.debutLe;
  return entreeLe && departLe ? { departLe, entreeLe } : null;
}
