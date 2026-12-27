/**
 * Challenges d'apporteurs — les primes de PRÉSENTATION (lot 5-F3).
 *
 * Quand une personne présentée atteint le seuil de Journées payées (la 2e), deux primes naissent : une
 * pour qui l'a présentée, une pour elle (`presente_id` égal à `apporteur_id`). Ce module les constate,
 * les recompte et dit si l'une peut être validée. Il ne valide rien : la validation reste le geste de
 * la console. Sans `server-only`. Éteint tant que `APPORTEUR_CHALLENGES_COOPTATION_ENABLED` ne vaut pas
 * « true ».
 */
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { jourParis } from "./autofacture-donnees";
import { leverGelPrime, recompterPrime, type PreuveJournee } from "./challenge-constat";
import { controlerRapports, lienAvecUnClient, premierRefus } from "./challenge-controle-comptage";
import { niveauDe, contratCourait } from "./challenge-paliers";
import {
  challengeConstatable,
  estPrimeRetablie,
  fenetreDeCreation,
  jourParisDe,
  MOTIF_REFUS_RECOMPTE,
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
  seuilAtteint,
} from "./challenge-regles";
import { sousVerrouPrime } from "./challenge-verrou";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";
import { challengesPrimesActifs } from "./interrupteur-challenges-primes";
import { coordonneesCommunes, type IdentiteParrainage } from "./parrainage";
import { commissionsDeLaPrime, STATUTS_COMMISSION_ETEINTE } from "./prime-challenge";
import { recompteReduit, recompteSousContrat } from "./prime-contrat-commande";
import { ajouterMois } from "./regles";
import { signalerErreurReseau } from "./signaler";

/** Règles du plan, quand le challenge n'écrit pas les siennes. */
export const FENETRE_MOIS_DEFAUT = 6;
export const PLAFOND_PRESENTES_DEFAUT = 20;
export const CARENCE_JOURS_DEFAUT = 30;
/** Au-delà de ce délai après le départ, un indicateur « rouge » suspend la validation. */
export const JALON_MOIS = 2;

export interface ChallengeDePresentation {
  id: string;
  niveau?: string | null;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  statut: string;
  archiveAt: Date | null;
  publieAt?: Date | null;
  prixNetMinimumCents?: number | null;
  carenceJours?: number | null;
  fenetreMois?: number | null;
  plafondBeneficiaires?: number | null;
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);
const plusJours = (j: string, n: number): string => {
  const d = new Date(`${j}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return jour(d);
};

/** Le départ RÉEL : le premier jour du challenge, ou le jour de sa publication s'il est plus tard. */
export function departReel(c: { debutLe: Date; publieAt?: Date | null }): string {
  const debut = jour(c.debutLe);
  const publie = c.publieAt ? jourParisDe(c.publieAt) : debut;
  return publie > debut ? publie : debut;
}

export function jalonPasse(
  c: { debutLe: Date; publieAt?: Date | null },
  aujourdhui: string,
): boolean {
  return aujourdhui >= jour(ajouterMois(new Date(`${departReel(c)}T00:00:00Z`), JALON_MOIS));
}

export interface IndicateurJalon {
  etat: "vert" | "rouge" | "a_trancher" | "pas_assez_de_recul";
  motif: string;
}

/**
 * RACCORD 5-F6 : à remplacer par `lireIndicateurPresentations` dès que ce lot est dans la base. D'ici là
 * `null` (indicateur illisible), et la validation après le jalon est refusée : jamais un vert supposé.
 */
export async function lireIndicateurDuJalon(): Promise<IndicateurJalon | null> {
  return null;
}

const SELECT_FICHE = {
  id: true,
  siren: true,
  email: true,
  telephone: true,
  iban: true,
  signeParSocieteAt: true,
  resilieAt: true,
  effaceLe: true,
} as const;

type Fiche = {
  id: string;
  siren: string | null;
  email: string | null;
  telephone: string | null;
  iban: string | null;
  signeParSocieteAt: Date | null;
  resilieAt: Date | null;
  effaceLe: Date | null;
};

const lireFiche = (id: string): Promise<Fiche | null> =>
  prisma.apporteurReseau.findUnique({ where: { id }, select: SELECT_FICHE });

/** Coordonnées en clair ; une valeur illisible LÈVE (on ne conclut jamais « différent » sans avoir lu). */
function identite(f: Fiche): IdentiteParrainage {
  const clair = (v: string | null): string | null => {
    if (!v) return v;
    const lu = decryptPii(v);
    if (lu === PII_DECRYPT_PLACEHOLDER)
      throw new Error("présentation : coordonnées d'un dossier illisibles");
    return lu;
  };
  return {
    siren: f.siren,
    email: clair(f.email),
    telephone: clair(f.telephone),
    iban: clair(f.iban),
  };
}

const memeActeur = (a: Fiche, b: Fiche): boolean =>
  a.id === b.id || coordonneesCommunes(identite(a), identite(b)).length > 0;

const chiffres = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").slice(0, 9);

/** Les preuves dont l'entreprise cliente N'EST PAS celle de la personne qui a présenté. */
async function sansClientDuPresentateur(
  preuves: readonly PreuveJournee[],
  siren: string | null,
): Promise<ReadonlySet<string>> {
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: preuves.map((p) => p.factureId) } },
    select: { id: true, devis: { select: { client: { select: { siren: true, siret: true } } } } },
  });
  const lues = new Map(factures.map((f) => [f.id, f.devis?.client]));
  const interdit = chiffres(siren);
  return new Set(
    preuves
      .filter((p) => {
        const client = lues.get(p.factureId);
        if (client === undefined) throw new Error("présentation : commande introuvable");
        return interdit === "" || chiffres(client?.siren || client?.siret) !== interdit;
      })
      .map((p) => p.factureId),
  );
}

/**
 * Les Journées de la personne PRÉSENTÉE qui comptent : celles du challenge (payées), commandées pendant
 * son contrat, moins de `fenetreMois` après sa contresignature, et jamais chez l'entreprise de qui l'a
 * présentée. Une source manquante LÈVE.
 */
export async function recompterPresentation(
  c: ChallengeDePresentation,
  presente: Fiche,
  presentateur: Fiche | null,
  retablie = false,
) {
  const brut = await recompterPrime(c, presente.id, retablie);
  const sousContrat = await recompteSousContrat(brut, presente, c.seuil);
  if (sousContrat.preuves.length === 0 || !presente.signeParSocieteAt) return sousContrat;
  const limite = jourParis(
    ajouterMois(presente.signeParSocieteAt, c.fenetreMois ?? FENETRE_MOIS_DEFAUT),
  );
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: sousContrat.preuves.map((p) => p.factureId) } },
    select: { id: true, emiseAt: true, devis: { select: { acceptedAt: true } } },
  });
  const commandeLe = new Map(factures.map((f) => [f.id, f.devis?.acceptedAt ?? f.emiseAt]));
  const permis = await sansClientDuPresentateur(sousContrat.preuves, presentateur?.siren ?? null);
  return recompteReduit(
    sousContrat.preuves,
    (p) => {
      const le = commandeLe.get(p.factureId);
      if (!le) throw new Error("présentation : date de commande introuvable");
      return jourParis(le) < limite && permis.has(p.factureId);
    },
    c.seuil,
  );
}

/** Le jour où la carence est finie, pour l'affichage : encaissement et rapport le plus tardif, plus N. */
async function payableLe(preuves: readonly PreuveJournee[], carence: number): Promise<Date | null> {
  const devis = await prisma.factureFormation.findMany({
    where: { id: { in: preuves.map((p) => p.factureId) } },
    select: { devisId: true },
  });
  const rapports = await prisma.garantieJourneeIa.findMany({
    where: { devisId: { in: devis.flatMap((d) => (d.devisId ? [d.devisId] : [])) } },
    select: { rapportRemisLe: true },
  });
  const dates = rapports.flatMap((r) => (r.rapportRemisLe ? [jour(r.rapportRemisLe)] : []));
  const payes = preuves.flatMap((p) => (p.payeeIntegralementLe ? [p.payeeIntegralementLe] : []));
  if (dates.length === 0 || payes.length !== preuves.length) return null;
  const dernier = [...dates, ...payes].sort().at(-1)!;
  return new Date(`${plusJours(dernier, carence)}T00:00:00Z`);
}

const VIVANTES = ["a_valider", "validee", "a_reprendre"];

/** Présentés déjà primés par cette personne sur l'année civile du jour donné, hors celui-ci. */
async function presentesPrimes(
  db: Pick<typeof prisma, "challengePrime">,
  presentateurId: string,
  annee: string,
  sauf: string,
): Promise<number> {
  const primes = await db.challengePrime.findMany({
    where: {
      apporteurId: presentateurId,
      presenteId: { notIn: [presentateurId, sauf] },
      statut: { in: VIVANTES },
      atteintLe: { gte: new Date(`${annee}-01-01`), lte: new Date(`${annee}-12-31`) },
    },
    select: { presenteId: true },
  });
  return new Set(primes.map((p) => p.presenteId)).size;
}

export type CodePresentation =
  | "eteint"
  | "presentation_coupee"
  | "sous_seuil"
  | "contrat"
  | "plafond_presentes"
  | "regle_du_tiers"
  | "jalon_rouge"
  | "indicateur_absent"
  | "rapport_non_date"
  | "attente_rapport"
  | "demande_en_cours"
  | "litige"
  | "lien_client";

export type ControlePresentation =
  | {
      ok: true;
      nbJournees: number;
      atteintLe: string;
      preuves: PreuveJournee[];
      /** Adresse ou domaine en commun avec un client : à vérifier par une personne. */
      lienClient: boolean;
    }
  | { ok: false; code: CodePresentation };

/** Prime + part de parrainage : au plus un tiers des commissions des Journées qui fondent la prime. */
async function depasseLeTiers(
  preuves: readonly PreuveJournee[],
  presentateurId: string,
  presenteId: string,
  primeHtCents: number,
): Promise<boolean> {
  const ids = preuves.map((p) => p.factureCleId ?? p.factureId);
  const lignes = await prisma.commissionApporteur.findMany({
    where: {
      factureId: { in: ids },
      apporteurId: { in: [presentateurId, presenteId] },
      statut: { notIn: ["annulee", "retenue", "reprise"] },
    },
    select: { apporteurId: true, parrainage: true, montantCents: true },
  });
  const somme = (l: typeof lignes) => l.reduce((n, x) => n + (x.montantCents ?? 0), 0);
  const commissions = somme(lignes.filter((l) => l.apporteurId === presenteId && !l.parrainage));
  const part = somme(lignes.filter((l) => l.apporteurId === presentateurId && l.parrainage));
  return (primeHtCents + part) * 3 > commissions;
}

/** Les premières Journées prêtes qui atteignent le seuil (celles qui fondent la prime). */
function fondatrices(preuves: readonly PreuveJournee[], seuil: number): PreuveJournee[] {
  const gardees: PreuveJournee[] = [];
  let n = 0;
  for (const p of preuves) {
    gardees.push(p);
    n += p.journees;
    if (n >= seuil) break;
  }
  return gardees;
}

/**
 * Tout ce qui doit être vrai pour valider UNE prime de présentation, relu au clic. Ne fait que refuser :
 * rien n'est annulé. Contrat du bénéficiaire, registre, mandat et vigilance restent à l'appelant.
 */
export async function controlerPresentation(
  prime: { apporteurId: string; presenteId: string; motif: string | null },
  c: ChallengeDePresentation,
  maintenant: Date,
  indicateur: () => Promise<IndicateurJalon | null>,
): Promise<ControlePresentation> {
  const non = (code: CodePresentation): ControlePresentation => ({ ok: false, code });
  if (!challengesCooptationActifs() || niveauDe(c) !== "cooptation") return non("eteint");
  const lien = await prisma.presentationContact.findUnique({
    where: { presenteId: prime.presenteId },
    select: { presentateurId: true, coupeLe: true },
  });
  if (!lien?.presentateurId || lien.coupeLe) return non("presentation_coupee");
  const cotePresentateur = prime.apporteurId !== prime.presenteId;
  if (cotePresentateur && prime.apporteurId !== lien.presentateurId)
    return non("presentation_coupee");
  const [presente, presentateur] = await Promise.all([
    lireFiche(prime.presenteId),
    lireFiche(lien.presentateurId),
  ]);
  if (!presente || !presentateur || presente.effaceLe || presentateur.effaceLe)
    return non("presentation_coupee");
  if (memeActeur(presente, presentateur)) return non("presentation_coupee");
  const essais = await idsDossiersEssai([presente.id, presentateur.id]);
  if (essais.size > 0) return non("presentation_coupee");

  const recompte = await recompterPresentation(
    c,
    presente,
    presentateur,
    estPrimeRetablie(prime.motif),
  );
  if (!seuilAtteint(recompte.nbJournees, c.seuil) || !recompte.atteintLe) return non("sous_seuil");
  if (!contratCourait(cotePresentateur ? presentateur : presente, recompte.atteintLe))
    return non("contrat");
  const deja = await presentesPrimes(
    prisma,
    presentateur.id,
    recompte.atteintLe.slice(0, 4),
    presente.id,
  );
  if (deja >= (c.plafondBeneficiaires ?? PLAFOND_PRESENTES_DEFAUT)) return non("plafond_presentes");

  // Carence : le plus tardif de l'encaissement et du rapport, plus N jours, soit les DEUX conditions
  // « payée depuis N jours » et « rapport remis depuis N jours » (celle du contrôle de comptage).
  const carence = c.carenceJours ?? CARENCE_JOURS_DEFAUT;
  const aujourdhui = jourParisDe(maintenant);
  const rapports = await controlerRapports({
    reglement: `Nous attendons ${carence} jours après la remise du rapport.`,
    preuves: recompte.preuves,
    aujourdhui,
  });
  const contestees = new Set(
    (
      await prisma.commissionApporteur.findMany({
        where: {
          apporteurId: presente.id,
          parrainage: false,
          factureId: { in: recompte.preuves.map((p) => p.factureCleId ?? p.factureId) },
          litigeDepuis: { not: null },
        },
        select: { factureId: true },
      })
    ).map((l) => l.factureId),
  );
  const codes = recompte.preuves.map((p, i): CodePresentation | null => {
    if (contestees.has(p.factureCleId ?? p.factureId)) return "litige";
    if (rapports[i]) return rapports[i]!;
    const payee = p.payeeIntegralementLe;
    return payee === null || aujourdhui < plusJours(payee, carence) ? "attente_rapport" : null;
  });
  const pretes = recompte.preuves.filter((_, i) => codes[i] === null);
  if (pretes.reduce((n, p) => n + p.journees, 0) < c.seuil)
    return non(premierRefus(codes) ?? "sous_seuil");
  const fondent = fondatrices(pretes, c.seuil);
  if (
    cotePresentateur &&
    (await depasseLeTiers(fondent, presentateur.id, presente.id, c.primeHtCents))
  )
    return non("regle_du_tiers");

  if (jalonPasse(c, aujourdhui)) {
    const lu = await indicateur();
    if (!lu) return non("indicateur_absent");
    if (lu.etat === "rouge") return non("jalon_rouge");
  }

  const lienClient =
    (await lienAvecUnClient({
      reglement: c.reglement,
      apporteurId: presentateur.id,
      preuves: pretes,
    })) ||
    (await lienAvecUnClient({ reglement: c.reglement, apporteurId: presente.id, preuves: pretes }));
  return {
    ok: true,
    nbJournees: recompte.nbJournees,
    atteintLe: recompte.atteintLe,
    preuves: recompte.preuves,
    lienClient,
  };
}

export interface ConstatPresentations {
  creees: number;
  interrompu: boolean;
}

/** Une personne présentée : crée (ou rafraîchit) les deux primes, sous le verrou de qui l'a présentée. */
async function primerUnPresente(
  c: ChallengeDePresentation,
  presentateurId: string,
  presenteId: string,
  maintenant: Date,
): Promise<number> {
  const [presente, presentateur] = await Promise.all([
    lireFiche(presenteId),
    lireFiche(presentateurId),
  ]);
  if (!presente || !presentateur || presente.effaceLe || presentateur.effaceLe) return 0;
  if (memeActeur(presente, presentateur)) return 0;
  if ((await idsDossiersEssai([presenteId, presentateurId])).size > 0) return 0;
  const r = await recompterPresentation(c, presente, presentateur);
  if (!seuilAtteint(r.nbJournees, c.seuil) || !r.atteintLe) return 0;
  const atteintLe = r.atteintLe;
  const fiches = [presentateur, presente].filter((f) => contratCourait(f, atteintLe));
  if (fiches.length === 0) return 0;
  const donnees = {
    nbJournees: r.nbJournees,
    atteintLe: new Date(`${atteintLe}T00:00:00Z`),
    preuves: r.preuves as unknown as object[],
    montantHtCents: c.primeHtCents,
    payableLe: await payableLe(
      fondatrices(r.preuves, c.seuil),
      c.carenceJours ?? CARENCE_JOURS_DEFAUT,
    ),
  };
  const fait = await prisma.$transaction(async (tx) => {
    // Deux passages en même temps, ou deux présentés d'une même personne : un à la fois.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cooptation:${presentateurId}`}))`;
    // Une seule prime de chaque côté par personne présentée, tous challenges confondus.
    const existantes = await tx.challengePrime.findMany({ where: { presenteId } });
    if (existantes.length === 0) {
      const deja = await presentesPrimes(tx, presentateurId, atteintLe.slice(0, 4), presenteId);
      if (deja >= (c.plafondBeneficiaires ?? PLAFOND_PRESENTES_DEFAUT))
        return { creees: 0, plafond: true };
    }
    let creees = 0;
    for (const f of fiches) {
      const siennes = existantes.filter((p) => p.apporteurId === f.id);
      const ici = siennes.find((p) => p.challengeId === c.id);
      if (siennes.length === 0) {
        await tx.challengePrime.create({
          data: {
            challengeId: c.id,
            apporteurId: f.id,
            presenteId,
            statut: "a_valider",
            ...donnees,
          },
        });
        creees += 1;
      } else if (
        ici?.statut === "refusee" &&
        ici.motif === MOTIF_REFUS_RECOMPTE &&
        !ici.decideePar
      ) {
        await tx.challengePrime.updateMany({
          where: {
            id: ici.id,
            statut: "refusee",
            motif: MOTIF_REFUS_RECOMPTE,
            decideePar: null,
          },
          data: { statut: "a_valider", motif: null, decideeAt: null, ...donnees },
        });
      }
    }
    return { creees, plafond: false };
  });
  if (fait.plafond)
    await alerteInterne({
      jobId: `challenge-plafond-presentes-${c.id}-${presentateurId}`,
      code: "challenge_plafond_presentes",
      titre: "Présentation : plafond annuel atteint",
      message:
        "Une personne présentée atteint le seuil, mais le plafond annuel de qui l'a présentée est atteint : aucune prime n'est créée.",
      cibleType: "challenge",
      cibleId: c.id,
      maintenant,
    });
  return fait.creees;
}

/** Recompte une prime existante : remboursement → refusée (à valider) ou à reprendre (validée). */
async function recompterExistante(
  c: ChallengeDePresentation,
  primeId: string,
  maintenant: Date,
): Promise<void> {
  const prime = await prisma.challengePrime.findUnique({ where: { id: primeId } });
  if (!prime?.presenteId || !VIVANTES.includes(prime.statut)) return;
  const lien = await prisma.presentationContact.findUnique({
    where: { presenteId: prime.presenteId },
    select: { presentateurId: true },
  });
  const presente = await lireFiche(prime.presenteId);
  if (!presente) return;
  const presentateur = lien?.presentateurId ? await lireFiche(lien.presentateurId) : null;
  const r = await recompterPresentation(c, presente, presentateur, estPrimeRetablie(prime.motif));
  const auDessus = seuilAtteint(r.nbJournees, c.seuil);
  const garde = (prime.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE);
  if (prime.statut === "a_valider") {
    await prisma.challengePrime.updateMany({
      where: { id: primeId, statut: "a_valider" },
      data: auDessus
        ? { nbJournees: r.nbJournees, preuves: r.preuves as unknown as object[] }
        : { statut: "refusee", motif: MOTIF_REFUS_RECOMPTE, decideeAt: maintenant },
    });
    return;
  }
  if (
    (prime.statut === "validee" && (auDessus || garde)) ||
    (!auDessus && prime.statut !== "validee")
  )
    return;
  const reprise = await sousVerrouPrime(primeId, async (tx) => {
    const relue = await tx.challengePrime.findUnique({ where: { id: primeId } });
    if (!relue || relue.statut !== prime.statut) return false;
    if (auDessus) {
      // Le compte est remonté : de nouveau due, seul le gel automatique est levé.
      await leverGelPrime(relue, maintenant);
      await tx.challengePrime.updateMany({
        where: { id: primeId, statut: "a_reprendre" },
        data: { statut: "validee" },
      });
      return false;
    }
    const vives = (await commissionsDeLaPrime(tx, relue)).filter(
      (l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
    );
    // Tout est viré : la prime est acquise.
    if (vives.length > 0 && vives.every((l) => l.commission.statut === "versee")) return false;
    await tx.commissionApporteur.updateMany({
      where: {
        id: { in: vives.map((l) => l.commission.id) },
        statut: { not: "versee" },
        litigeDepuis: null,
      },
      data: {
        litigeDepuis: maintenant,
        litigeMotif: `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} le recompte de la prime est repassé sous le seuil : la commission attend la décision du dirigeant.`,
      },
    });
    const maj = await tx.challengePrime.updateMany({
      where: { id: primeId, statut: "validee" },
      data: { statut: "a_reprendre" },
    });
    return maj.count === 1;
  });
  if (reprise)
    await alerteInterne({
      jobId: `challenge-prime-a-reprendre-${primeId}-${maintenant.getTime()}`,
      code: "challenge_prime_a_reprendre",
      titre: "Prime de challenge à reprendre",
      message:
        "Une prime de présentation validée est repassée sous le seuil (remboursement). Confirmer la reprise dans la console.",
      cibleType: "challenge_prime",
      cibleId: primeId,
      niveau: "critique",
      maintenant,
    });
}

/**
 * Le constat des primes de présentation : dès que le seuil est atteint, sans attendre la fin du
 * challenge. Réglage éteint : aucune lecture. Une erreur sur une personne n'arrête pas les autres.
 */
export async function constaterPresentations(
  maintenant: Date,
  options: { challengeId?: string } = {},
): Promise<ConstatPresentations> {
  const bilan = { creees: 0, interrompu: false };
  if (!challengesCooptationActifs() || !challengesPrimesActifs()) return bilan;
  const panne = (err: unknown) => {
    bilan.interrompu = true;
    signalerErreurReseau("constat des présentations", err);
  };
  try {
    const aujourdhui = jourParisDe(maintenant);
    const challenges = (
      await prisma.challengeApporteur.findMany({
        where: {
          niveau: "cooptation",
          statut: { in: ["publie", "archive"] },
          ...(options.challengeId ? { id: options.challengeId } : {}),
        },
      })
    ).filter((c) =>
      challengeConstatable({
        debutLe: jour(c.debutLe),
        finLe: jour(c.finLe),
        statut: c.statut,
        archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
      }),
    );
    for (const c of challenges) {
      const fin = {
        finLe: jour(c.finLe),
        paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
      };
      const creation =
        c.paiementJusquAu !== null &&
        aujourdhui >= jour(c.debutLe) &&
        (aujourdhui <= fin.finLe || fenetreDeCreation(fin, aujourdhui));
      const existantes = await prisma.challengePrime.findMany({
        where: { challengeId: c.id, statut: { in: VIVANTES } },
        select: { id: true },
      });
      for (const p of existantes) await recompterExistante(c, p.id, maintenant).catch(panne);
      if (!creation) continue;
      const liens = await prisma.presentationContact.findMany({
        where: { coupeLe: null, presentateurId: { not: null }, presenteId: { not: null } },
        select: { presentateurId: true, presenteId: true },
        orderBy: { presenteLe: "asc" },
      });
      for (const l of liens) {
        try {
          bilan.creees += await primerUnPresente(c, l.presentateurId!, l.presenteId!, maintenant);
        } catch (err) {
          panne(err);
        }
      }
    }
  } catch (err) {
    panne(err);
  }
  return bilan;
}
