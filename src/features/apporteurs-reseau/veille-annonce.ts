/**
 * Challenges d'apporteurs — VEILLE de l'annonce : ce qui est prêt, ce qui manque, ce qui est parti.
 * LECTURE PURE : rien n'est écrit ni envoyé ici. Ce qui ne se lit pas est dit « inconnu », jamais « prêt ».
 * Module sans `server-only` : atteint par le WORKER.
 */
import { prisma } from "@/lib/prisma";

import { lireNiveauxMontres, regleProprePourChacun } from "./challenge-niveaux";
import { chargerReferences } from "./challenge-periode-personne";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import {
  accordDuReglement,
  jourAnnonce,
  jourEnLettres,
  jourParisDe,
  lireConditionDePrix,
  ouvertureAnnonce,
} from "./challenge-regles";
import { destinatairesDe } from "./etape-annonce-challenge";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "./interrupteur-challenges-primes";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

function plus(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const leMois = (jour: string, numero: number): string => `${jour.slice(0, 7)}-${numero}`;
const leMoindre = (a: string, b: string): string => (a < b ? a : b);

/** Le préavis : le 10 du mois de l'annonce ; annonce due avant le 13, trois jours avant elle. */
export const jourDuPreavis = (jourDu: string): string =>
  leMoindre(leMois(jourDu, 10), plus(jourDu, -3));
/** La veille : le 18 du mois de l'annonce ; annonce due avant le 20, deux jours avant elle. */
export const jourDeLaVeille = (jourDu: string): string =>
  leMoindre(leMois(jourDu, 18), plus(jourDu, -2));

type Ligne = Awaited<ReturnType<typeof prisma.challengeApporteur.findMany>>[number];

export interface AnnonceAttendue {
  c: Ligne;
  /** Jour (de Paris) où l'annonce est due. */
  jourDu: string;
  decidee: boolean;
}

/**
 * Les challenges pas commencés dont l'annonce reste à faire, publiés ou non. Jamais un suspendu, jamais
 * « Premiers pas » ni une autre règle propre à chacun.
 */
export async function lireAnnoncesAttendues(aujourdhui: string): Promise<AnnonceAttendue[]> {
  const lus = await prisma.challengeApporteur.findMany({
    where: {
      statut: { in: ["brouillon", "publie"] },
      suspenduLe: null,
      debutLe: { gt: new Date(`${aujourdhui}T00:00:00.000Z`) },
    },
    orderBy: [{ debutLe: "asc" }, { id: "asc" }],
  });
  return lus.flatMap((c) => {
    // Redit ce que la requête demande : rien ne se signale sur une ligne douteuse.
    if (c.statut !== "brouillon" && c.statut !== "publie") return [];
    if (c.suspenduLe || enJour(c.debutLe) <= aujourdhui || regleProprePourChacun(c)) return [];
    if (c.annonceDecision && c.annonceDecision !== "a_envoyer") return [];
    const debutLe = enJour(c.debutLe);
    const finLe = enJour(c.finLe);
    const decidee = c.annonceDecision === "a_envoyer";
    const jourDu =
      decidee && c.annonceDecideeAt
        ? jourAnnonce({ debutLe, finLe, annonceDecideeAt: c.annonceDecideeAt })
        : ouvertureAnnonce({ debutLe, finLe });
    return [{ c, jourDu, decidee }];
  });
}

export interface Controle {
  libelle: string;
  valeur: string;
  bon: boolean;
}

const INCONNU = "inconnu (à vérifier)";
const A_CORRIGER = " (à corriger)";

async function controle(
  libelle: string,
  lire: () => Promise<{ valeur: string; bon: boolean }> | { valeur: string; bon: boolean },
): Promise<Controle> {
  try {
    const { valeur, bon } = await lire();
    return { libelle, valeur: bon ? valeur : `${valeur}${A_CORRIGER}`, bon };
  } catch {
    return { libelle, valeur: INCONNU, bon: false };
  }
}
const oui = (bon: boolean, si = "oui", sinon = "NON") => ({ valeur: bon ? si : sinon, bon });

const personnes = (n: number): string => `${n} ${n > 1 ? "personnes" : "personne"}`;

/** Le même lecteur que l'envoi. Référence illisible d'un réservé : on lève, jamais « 0 personne ». */
async function compter(c: Ligne, maintenant: Date, illisibles: string[]): Promise<number> {
  if (c.reserveApresId) {
    const [lu] = await chargerReferences([{ reserveApresId: c.reserveApresId }]);
    if (!lu?.reserveApres) throw new Error("référence illisible");
  }
  const liste = await destinatairesDe(
    { ...c, annonceDecideeAt: c.annonceDecideeAt ?? maintenant },
    illisibles,
  );
  return liste.length;
}

/** Une ligne par contrôle, toujours dans le même ordre. */
export async function controlerAnnonce(
  { c, decidee }: AnnonceAttendue,
  maintenant: Date,
): Promise<Controle[]> {
  const programmee = c.publicationProgrammeeLe
    ? `, publication programmée le ${jourEnLettres(jourParisDe(c.publicationProgrammeeLe), true)}`
    : "";
  return [
    await controle("Publié", () => oui(c.statut === "publie", "oui", `NON${programmee}`)),
    await controle("Annonce décidée", () => oui(decidee)),
    await controle("Réglage de l'annonce dans le worker", () =>
      oui(challengesAnnonceActifs(), "allumé", "ÉTEINT"),
    ),
    await controle("Réglage des primes", () => oui(challengesPrimesActifs(), "allumé", "ÉTEINT")),
    await controle("Réglage des niveaux", () => oui(challengesPaliersActifs(), "allumé", "ÉTEINT")),
    await controle("Règlement", () =>
      oui(
        Boolean(c.reglement.trim()) && accordDuReglement(c.reglement) !== "douteux",
        "lisible",
        "NON lisible",
      ),
    ),
    await controle("Prix minimum", () => {
      const lu = lireConditionDePrix(c.reglement);
      if (lu.etat === "aucune") return oui(true, "aucun");
      // La même règle que le constat des primes.
      const regle =
        (challengesPaliersActifs() ? c.prixNetMinimumCents : null) ?? prixMinimumJourneeCents();
      return oui(lu.etat === "minimum" && regle === lu.cents, "lisible", "NON lisible");
    }),
    await controle("Niveaux", async () =>
      oui((await lireNiveauxMontres(c)) !== "a_taire", "lisibles", "NON lisibles"),
    ),
    await controle("Destinataires", async () => {
      const illisibles: string[] = [];
      const n = await compter(c, maintenant, illisibles);
      const exclues = illisibles.length ? `, ${illisibles.length} fiche(s) illisible(s)` : "";
      return { valeur: `${personnes(n)}${exclues}`, bon: n > 0 && illisibles.length === 0 };
    }),
  ];
}

/** Jours après la fin de l'envoi pendant lesquels un bilan manqué se rattrape. */
export const JOURS_DE_RATTRAPAGE_BILAN = 14;

export interface Bilan {
  id: string;
  titre: string;
  /** `null` : illisible. */
  partis: number | null;
  refuses: number | null;
  /** Traités dont le journal ne garde aucune trace. */
  sansTrace: number;
  reste: number | null;
}

/** Les envois terminés depuis la veille au moins. Les comptes viennent du journal des e-mails. */
export async function lireBilans(maintenant: Date): Promise<Bilan[]> {
  const aujourdhui = jourParisDe(maintenant);
  const lus = await prisma.challengeApporteur.findMany({
    where: {
      annonceDecision: "envoyee",
      suspenduLe: null,
      annonceTermineeAt: {
        gte: new Date(maintenant.getTime() - (JOURS_DE_RATTRAPAGE_BILAN + 2) * 86_400_000),
      },
    },
    orderBy: { id: "asc" },
  });
  const bilans: Bilan[] = [];
  for (const c of lus) {
    if (c.annonceDecision !== "envoyee" || c.suspenduLe || !c.annonceTermineeAt) continue;
    if (regleProprePourChacun(c)) continue;
    const fin = jourParisDe(c.annonceTermineeAt);
    if (aujourdhui <= fin || aujourdhui > plus(fin, JOURS_DE_RATTRAPAGE_BILAN)) continue;

    let partis: number | null = null;
    let refuses: number | null = null;
    let enAttente = 0;
    let sansTrace = 0;
    try {
      const lignes = await prisma.challengeAnnonce.findMany({
        where: { challengeId: c.id },
        select: { apporteurId: true, issue: true },
      });
      const cle = (apporteurId: string) => `apporteur-challenge-annonce-${c.id}-${apporteurId}`;
      const journal = await prisma.emailLog.findMany({
        where: { jobId: { in: lignes.map((l) => cle(l.apporteurId)) } },
        select: { jobId: true, status: true },
      });
      let p = 0;
      let r = 0;
      for (const l of lignes) {
        const statuts = new Set(
          journal.filter((j) => j.jobId === cle(l.apporteurId)).map((j) => String(j.status)),
        );
        if (statuts.has("bounced")) r += 1;
        else if (statuts.has("sent")) p += 1;
        else if (statuts.has("pending")) enAttente += 1;
        else if (statuts.size > 0) r += 1;
        else if (l.issue === "retenu" || l.issue === "fiche_retiree") r += 1;
        else if (l.issue === "en_validation") enAttente += 1;
        else sansTrace += 1;
      }
      partis = p;
      refuses = r;
    } catch {
      // Journal illisible : « inconnu ».
    }

    let reste: number | null = null;
    try {
      const jamaisTraites = await compter(c, maintenant, []);
      reste = partis === null ? null : jamaisTraites + enAttente;
    } catch {
      // Destinataires illisibles : « inconnu ».
    }
    bilans.push({ id: c.id, titre: c.titre, partis, refuses, sansTrace, reste });
  }
  return bilans;
}

/** En dessous de ce nombre de jours sans suite publiée, on le dit. */
export const JOURS_AVANT_FIN_DE_SERIE = 45;

/** Le dernier challenge publié, s'il finit bientôt ; `null` sinon. « Premiers pas » ne compte pas. */
export async function lireFinDeSerie(
  aujourdhui: string,
): Promise<{ id: string; titre: string; finLe: string } | null> {
  const c = await prisma.challengeApporteur.findFirst({
    where: {
      statut: "publie",
      suspenduLe: null,
      OR: [
        { niveau: null },
        { niveau: { notIn: ["demarrage", "cooptation", "entrants_decembre"] } },
      ],
    },
    orderBy: [{ finLe: "desc" }, { id: "asc" }],
    select: { id: true, titre: true, finLe: true, niveau: true },
  });
  if (!c || regleProprePourChacun(c)) return null;
  const finLe = enJour(c.finLe);
  if (finLe < aujourdhui || finLe >= plus(aujourdhui, JOURS_AVANT_FIN_DE_SERIE)) return null;
  return { id: c.id, titre: c.titre, finLe };
}

/** La phrase de la console, d'après la marque « passage réussi ». `null` : illisible ou jamais vue. */
export function etatDuPassage(
  dernier: Date | null,
  maintenant: Date,
): { texte: string; orange: boolean } {
  const debut = "Dernier passage du matin : ";
  if (!dernier) return { texte: `${debut}inconnu`, orange: false };
  const ecart = Math.round(
    (Date.parse(jourParisDe(maintenant)) - Date.parse(jourParisDe(dernier))) / 86_400_000,
  );
  if (ecart <= 0) return { texte: `${debut}aujourd'hui`, orange: false };
  return { texte: `${debut}il y a ${ecart} ${ecart > 1 ? "jours" : "jour"}`, orange: ecart > 1 };
}
