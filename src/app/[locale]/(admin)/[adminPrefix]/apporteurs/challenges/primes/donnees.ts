// « Primes à valider », tous challenges : la lecture. Les NOMS sont lus ici : n'appeler qu'après le
// contrôle du rôle. Aucun calcul : les montants sont ceux de la page des primes de chaque challenge.
// Liste triée par NOM, jamais par montant ni par Journées.

import { precisionDeCooptation } from "@/features/apporteurs-reseau/precision-cooptation";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export interface PrimeListee {
  /** Unique dans la liste (une prime peut y figurer par son complément). */
  cle: string;
  id: string;
  challengeId: string;
  challenge: string;
  nom: string;
  /** Prime de présentation : qui a été présenté, ou que la personne l'a été. */
  precision: string | null;
  cas: "a_valider" | "complement" | "a_reprendre";
  montantCents: number | null;
  nbJournees: number;
  atteintLe: string;
}

export async function lirePrimesATraiter(): Promise<PrimeListee[]> {
  const paliers = challengesPaliersActifs();
  const attente = paliers
    ? await prisma.challengePrimeVersement.findMany({
        where: { statut: "a_valider" },
        orderBy: { palierRang: "asc" },
        select: { primeId: true, montantHtCents: true },
      })
    : [];
  // Le plus haut l'emporte : c'est lui que la validation prend.
  const complements = new Map(attente.map((v) => [v.primeId, v.montantHtCents]));
  const primes = await prisma.challengePrime.findMany({
    where: {
      OR: [
        { statut: { in: ["a_valider", "a_reprendre"] } },
        { id: { in: [...complements.keys()] }, statut: "validee" },
      ],
    },
  });
  if (primes.length === 0) return [];
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.challengeId))] } },
    select: { id: true, titre: true, primeHtCents: true },
  });
  const challengeDe = new Map(challenges.map((c) => [c.id, c]));
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: {
      id: {
        in: [...new Set(primes.flatMap((p) => [p.apporteurId, p.presenteId ?? p.apporteurId]))],
      },
    },
    select: { id: true, prenom: true, nom: true },
  });
  // Un nom illisible ne prive que sa ligne de nom, jamais la page de toutes les autres.
  const nomDe = new Map(
    apporteurs.map((a) => {
      try {
        return [a.id, [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim()];
      } catch {
        return [a.id, ""];
      }
    }),
  );
  return primes
    .map((p): PrimeListee => {
      const challenge = challengeDe.get(p.challengeId);
      const cas = p.statut === "validee" ? "complement" : (p.statut as "a_valider" | "a_reprendre");
      return {
        cle: `${p.id}-${cas}`,
        id: p.id,
        challengeId: p.challengeId,
        challenge: challenge?.titre ?? "",
        nom: nomDe.get(p.apporteurId) || "Apporteur",
        precision: precisionDeCooptation(p, nomDe),
        cas,
        montantCents:
          cas === "complement"
            ? (complements.get(p.id) ?? null)
            : (p.montantCorrigeHtCents ?? p.montantHtCents ?? challenge?.primeHtCents ?? null),
        nbJournees: p.nbJournees,
        atteintLe: p.atteintLe.toISOString().slice(0, 10).split("-").reverse().join("/"),
      };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.cle.localeCompare(b.cle));
}
