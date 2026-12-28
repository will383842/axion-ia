// Gagnants et récompenses (lot 5-G2, CH-15) : la lecture, partagée par la page et l'export.
// Les NOMS sont lus ici : n'appeler qu'après le contrôle du rôle. Ni le lecteur ni le rédacteur
// n'atteignent la page ou l'export. Liste triée par nom, jamais par montant ni par Journées.
//
// Une ligne par lot choisi ; une prime sans lot donne une ligne « argent ». Une prime refusée
// n'est pas une récompense : elle n'est pas listée.

import { dejaEngageCents } from "@/features/apporteurs-reseau/prime-challenge";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export const LIBELLE_STATUT: Readonly<Record<string, string>> = {
  a_valider: "À valider",
  validee: "Validée",
  a_reprendre: "À reprendre",
  reprise: "Reprise",
  lot_a_commander: "Lot à commander",
  commande: "Lot commandé",
  remis: "Lot remis",
  refuse: "Lot refusé",
};

export const LIBELLE_TYPE: Readonly<Record<string, string>> = {
  argent: "Argent",
  bon_achat: "Bon d'achat",
  coffret: "Coffret",
  voyage: "Voyage",
  objet: "Objet",
  autre: "Autre",
};

/** Au-delà, un lot choisi et pas commandé est signalé. */
export const JOURS_SANS_COMMANDE = 7;
/** Au-delà, un lot commandé et pas remis est signalé. */
export const JOURS_SANS_REMISE = 30;

export interface Filtres {
  statut: string;
  type: string;
  challenge: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valeurs de l'adresse : hors des listes fermées, le filtre est ignoré. */
export function lireFiltres(sp: Readonly<Record<string, string | undefined>>): Filtres {
  const dans = (v: string | undefined, table: Readonly<Record<string, string>>) =>
    v !== undefined && Object.hasOwn(table, v) ? v : "";
  return {
    statut: dans(sp["statut"], LIBELLE_STATUT),
    type: dans(sp["type"], LIBELLE_TYPE),
    challenge: UUID.test(sp["challenge"] ?? "") ? (sp["challenge"] as string) : "",
  };
}

export interface LigneRecompense {
  id: string;
  lotId: string | null;
  nom: string;
  challengeId: string;
  challenge: string;
  niveau: number | null;
  nbJournees: number;
  atteintLe: string;
  type: string;
  libelle: string;
  montantHtCents: number;
  statut: string;
  /** L'état de la prime elle-même : un lot ne doit pas cacher une reprise. */
  statutPrime: string;
  choisiLe: string | null;
  commandeLe: string | null;
  remisLe: string | null;
  fournisseur: string | null;
  factureNumero: string | null;
  coutReelCents: number | null;
  /** En clair, seulement si demandée, et tant que le lot n'est ni remis ni refusé. */
  adresse: string | null;
  alertes: string[];
}

const joursDepuis = (d: Date, maintenant: Date): number =>
  Math.round(
    (Date.parse(jourParisDe(maintenant)) - Date.parse(jourParisDe(d))) / (24 * 60 * 60 * 1000),
  );

const iso = (d: Date | null | undefined): string | null => (d ? jourParisDe(d) : null);

export async function lireRecompenses(
  filtres: Filtres,
  options: { adresses: boolean; maintenant?: Date },
): Promise<{ lignes: LigneRecompense[]; challenges: { id: string; titre: string }[] }> {
  const maintenant = options.maintenant ?? new Date();
  const primes = await prisma.challengePrime.findMany({ where: { statut: { not: "refusee" } } });
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.challengeId))] } },
    select: { id: true, titre: true, primeHtCents: true },
  });
  const challengeDe = new Map(challenges.map((c) => [c.id, c]));
  const retenues = primes.filter((p) => !filtres.challenge || p.challengeId === filtres.challenge);
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...new Set(retenues.map((p) => p.apporteurId))] } },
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
  const lots = await prisma.challengeRemiseLot.findMany({
    where: { primeId: { in: retenues.map((p) => p.id) } },
    orderBy: { creeAt: "asc" },
  });

  const lignes: LigneRecompense[] = [];
  for (const p of retenues) {
    const challenge = challengeDe.get(p.challengeId);
    const engage = await dejaEngageCents(prisma, p);
    const montant =
      engage || p.montantCorrigeHtCents || p.montantHtCents || challenge?.primeHtCents || 0;
    const commun = {
      nom: nomDe.get(p.apporteurId) || "Apporteur",
      challengeId: p.challengeId,
      challenge: challenge?.titre ?? "Challenge",
      niveau: p.palierRang ?? null,
      nbJournees: p.nbJournees,
      atteintLe: p.atteintLe.toISOString().slice(0, 10),
    };
    const siens = lots.filter((l) => l.primeId === p.id);
    // Aucun lot vivant : la prime se règle en argent, y compris après un lot refusé.
    if (siens.every((l) => l.statut === "refuse")) {
      lignes.push({
        ...commun,
        id: p.id,
        lotId: null,
        type: "argent",
        libelle: "Prime en argent",
        montantHtCents: montant,
        statut: p.statut,
        statutPrime: p.statut,
        choisiLe: null,
        commandeLe: null,
        remisLe: null,
        fournisseur: null,
        factureNumero: null,
        coutReelCents: null,
        adresse: null,
        alertes: [],
      });
    }
    for (const l of siens) {
      const alertes: string[] = [];
      if (l.statut !== "refuse" && p.statut !== "validee")
        alertes.push(`Prime : ${(LIBELLE_STATUT[p.statut] ?? p.statut).toLowerCase()}`);
      if (
        l.statut === "lot_a_commander" &&
        joursDepuis(l.choisiLe, maintenant) > JOURS_SANS_COMMANDE
      )
        alertes.push(`À commander depuis plus de ${JOURS_SANS_COMMANDE} jours`);
      if (
        l.statut === "commande" &&
        l.commandeLe &&
        joursDepuis(l.commandeLe, maintenant) > JOURS_SANS_REMISE
      )
        alertes.push(`Commandé depuis plus de ${JOURS_SANS_REMISE} jours, pas remis`);
      if (l.coutReelTtcCents !== null && l.coutReelTtcCents > l.valeurHtCents)
        alertes.push("Coût réel au-dessus de la valeur prévue");
      if (l.statut === "commande" && l.adresseVideeLe)
        alertes.push("Adresse de livraison effacée : la demander avant la remise");
      const ouvert = l.statut === "lot_a_commander" || l.statut === "commande";
      lignes.push({
        ...commun,
        id: l.id,
        lotId: l.id,
        type: l.typeRecompense,
        libelle: l.libelle,
        // Un lot refusé n'a rien réglé : le montant est sur la ligne qui règle la prime.
        montantHtCents: l.statut === "refuse" ? 0 : l.valeurHtCents,
        statut: l.statut,
        statutPrime: p.statut,
        choisiLe: iso(l.choisiLe),
        commandeLe: l.commandeLe?.toISOString().slice(0, 10) ?? null,
        remisLe: l.remisLe?.toISOString().slice(0, 10) ?? null,
        fournisseur: l.fournisseur,
        factureNumero: l.factureFournisseurNumero,
        coutReelCents: l.coutReelTtcCents,
        adresse:
          options.adresses && ouvert && l.adresseLivraison ? decryptPii(l.adresseLivraison) : null,
        alertes,
      });
    }
  }

  return {
    lignes: lignes
      .filter(
        (l) =>
          !filtres.statut ||
          l.statut === filtres.statut ||
          (l.statutPrime !== "validee" && l.statutPrime === filtres.statut),
      )
      .filter((l) => !filtres.type || l.type === filtres.type)
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.id.localeCompare(b.id)),
    challenges: challenges
      .map((c) => ({ id: c.id, titre: c.titre }))
      .sort((a, b) => a.titre.localeCompare(b.titre, "fr")),
  };
}
