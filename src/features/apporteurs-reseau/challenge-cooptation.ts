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
import { contratCouvreLesPrimes } from "./contrat-primes";
import {
  leverGelPrime,
  recompterPrime,
  type PreuveJournee,
  type RecomptePrime,
} from "./challenge-constat";
import { controlerJournees, lienAvecUnClient, premierRefus } from "./challenge-controle-comptage";
import { niveauDe, contratCourait } from "./challenge-paliers";
import {
  challengeConstatable,
  estPrimeRetablie,
  fenetreDeCreation,
  finEffective,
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
import { voiesDesPrimes } from "./primes-contrat-en-vigueur";
import { ajouterMois, versionContratSignee } from "./regles";
import { signalerErreurReseau } from "./signaler";

/** Règles du plan, quand le challenge n'écrit pas les siennes. */
export const FENETRE_MOIS_DEFAUT = 6;
export const PLAFOND_PRESENTES_DEFAUT = 20;
export const CARENCE_JOURS_DEFAUT = 30;
/** Passé ce délai après le départ, l'indicateur est regardé à la validation. Il alerte, il ne suspend rien. */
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
  produit: string;
  produitsEligibles: unknown;
  publieAt?: Date | null;
  prixNetMinimumCents?: number | null;
  carenceJours?: number | null;
  fenetreMois?: number | null;
  plafondBeneficiaires?: number | null;
  suspenduLe: Date | null;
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
 * L'indicateur du jalon. `null` (réglage éteint ou lecture en panne) : la validation reste possible et le
 * dit, jamais un vert supposé. La mesure lit strictement et lève : une panne ne doit pas bloquer une prime.
 */
export async function lireIndicateurDuJalon(): Promise<IndicateurJalon | null> {
  try {
    // À la demande : la mesure charge le budget des challenges, inutile à qui ne lit que les règles.
    const { lireIndicateurPresentations } = await import("./presentations-mesure");
    return await lireIndicateurPresentations();
  } catch (err) {
    signalerErreurReseau("présentations : indicateur du jalon", err);
    return null;
  }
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
  signatureApporteur: true,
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
  signatureApporteur: unknown;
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

/** Pour une simple alerte : une coordonnée illisible se signale, elle n'arrête pas le recompte de la prime. */
function memeActeurSiLisible(a: Fiche, b: Fiche): boolean {
  try {
    return memeActeur(a, b);
  } catch (err) {
    signalerErreurReseau("présentation : coordonnées non comparées", err);
    return false;
  }
}

/**
 * Un AUTRE dossier contresigné avant celui-ci, avec le même SIREN, IBAN, téléphone ou e-mail : la personne
 * avait déjà un contrat, elle ne se présente pas deux fois. Une coordonnée illisible ailleurs ne compte pas.
 */
async function dejaSousContrat(presente: Fiche): Promise<boolean> {
  if (!presente.signeParSocieteAt) return false;
  const elle = identite(presente);
  const lu = (v: string | null): string | null => {
    const c = v ? decryptPii(v) : null;
    return c === PII_DECRYPT_PLACEHOLDER ? null : c;
  };
  const autres = await prisma.apporteurReseau.findMany({
    where: { id: { not: presente.id }, signeParSocieteAt: { lte: presente.signeParSocieteAt } },
    select: SELECT_FICHE,
  });
  return autres.some((a) => {
    // Contresignés au même instant : l'identifiant départage, un seul des deux compte.
    if (
      a.signeParSocieteAt!.getTime() === presente.signeParSocieteAt!.getTime() &&
      a.id > presente.id
    )
      return false;
    const autre = {
      siren: a.siren,
      email: lu(a.email),
      telephone: lu(a.telephone),
      iban: lu(a.iban),
    };
    return coordonneesCommunes(elle, autre).length > 0;
  });
}

const MOTIF_COUPURE_EFFACEMENT = "effacement RGPD";

/**
 * La présentation a été coupée par une demande d'effacement, ou qui a présenté est effacé. La prime de la
 * personne PRÉSENTÉE n'est alors ni validée ni refusée d'office : une personne la vérifie.
 */
const coupeeParEffacement = (
  lien: { coupeLe: Date | null; coupeMotif: string | null } | null,
  presentateur: Fiche | null,
): boolean =>
  lien?.coupeLe
    ? lien.coupeMotif === MOTIF_COUPURE_EFFACEMENT
    : Boolean(lien && presentateur?.effaceLe);

async function alerterAVerifier(
  challengeId: string,
  presenteId: string,
  maintenant: Date,
): Promise<void> {
  await alerteInterne({
    jobId: `challenge-presentation-a-verifier-${challengeId}-${presenteId}`,
    code: "challenge_presentation_a_verifier",
    titre: "Présentation : prime à vérifier après un effacement",
    message:
      "Une demande d'effacement a coupé une présentation. La prime de la personne présentée n'est ni validée ni refusée d'office : à vérifier.",
    cibleType: "challenge",
    cibleId: challengeId,
    maintenant,
  });
}

/**
 * Lien coupé par un effacement. Aucune prime : rien n'est écrit. Prime refusée par le SEUL recompte : elle
 * redevient « à valider » (jamais payée ici). Dans les deux cas, le seuil atteint ne reste pas silencieux.
 */
async function signalerSansPresentateur(
  c: ChallengeDePresentation,
  presenteId: string,
  maintenant: Date,
): Promise<void> {
  const presente = await lireFiche(presenteId);
  if (!presente || presente.effaceLe) return;
  const sienne = await prisma.challengePrime.findFirst({
    where: { presenteId, apporteurId: presenteId },
  });
  const refuseeParLeCompte = {
    statut: "refusee",
    motif: MOTIF_REFUS_RECOMPTE,
    decideePar: null,
  } as const;
  if (
    sienne &&
    (sienne.challengeId !== c.id ||
      sienne.statut !== refuseeParLeCompte.statut ||
      sienne.motif !== refuseeParLeCompte.motif ||
      sienne.decideePar !== null)
  )
    return;
  const r = await recompterPresentation(c, presente, null);
  if (!seuilAtteint(r.nbJournees, c.seuil) || !contratsEnCours(r, presente)) return;
  if (sienne)
    await prisma.challengePrime.updateMany({
      where: { id: sienne.id, ...refuseeParLeCompte },
      data: {
        statut: "a_valider",
        motif: null,
        decideeAt: null,
        nbJournees: r.nbJournees,
        preuves: r.preuves as unknown as object[],
        atteintLe: new Date(`${r.atteintLe!}T00:00:00Z`),
        payableLe: await payableLe(
          fondatrices(r.preuves, c.seuil),
          c.carenceJours ?? CARENCE_JOURS_DEFAUT,
        ),
      },
    });
  await alerterAVerifier(c.id, presenteId, maintenant);
}

/** Le lien a été enregistré avant la contresignature du contrat de la personne présentée. */
const lienAvantSignature = (presenteLe: Date, presente: Fiche): boolean =>
  presente.signeParSocieteAt !== null && presenteLe <= presente.signeParSocieteAt;

/** Qui a présenté : le lien, sinon (lien vidé par un effacement) la prime de l'autre côté. */
export async function presentateurDe(presenteId: string): Promise<Fiche | null> {
  const lien = await prisma.presentationContact.findUnique({
    where: { presenteId },
    select: { presentateurId: true },
  });
  const id =
    lien?.presentateurId ??
    (
      await prisma.challengePrime.findFirst({
        where: { presenteId, apporteurId: { not: presenteId } },
        select: { apporteurId: true },
      })
    )?.apporteurId;
  return id ? lireFiche(id) : null;
}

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

/** Le compte d'une présentation, et le jour de commande de la Journée qui atteint le seuil. */
export type RecomptePresentation = RecomptePrime & { commandeDuSeuilLe: string | null };

/**
 * Les Journées de la personne PRÉSENTÉE qui comptent : payées à temps, commandées pendant son contrat et
 * moins de `fenetreMois` après sa contresignature, jamais chez l'entreprise de qui l'a présentée. Les dates
 * du challenge portent sur la SIGNATURE du contrat, pas sur la facture. Dans l'ordre des paiements. Une
 * source manquante LÈVE.
 */
export async function recompterPresentation(
  c: ChallengeDePresentation,
  presente: Fiche,
  presentateur: Fiche | null,
  retablie = false,
): Promise<RecomptePresentation> {
  const vide = { nbJournees: 0, atteintLe: null, preuves: [], commandeDuSeuilLe: null };
  if (!presente.signeParSocieteAt) return vide;
  const signeLe = jourParisDe(presente.signeParSocieteAt);
  const derniereSignature = finEffective({
    debutLe: jour(c.debutLe),
    finLe: jour(c.finLe),
    statut: c.statut,
    archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
  });
  if (signeLe < departReel(c) || signeLe > derniereSignature) return vide;
  // Facturée au plus tard le dernier jour de paiement : une facture payée à temps l'est forcément.
  const brut = await recompterPrime(
    { ...c, finLe: c.paiementJusquAu ?? c.finLe, statut: "publie", archiveAt: null },
    presente.id,
    retablie,
  );
  const sousContrat = await recompteSousContrat(brut, presente, c.seuil);
  if (sousContrat.preuves.length === 0) return vide;
  // Compté en jours de Paris : signé le 1er août à 0 h 30, la fenêtre part du 1er août.
  const limite = jour(
    ajouterMois(new Date(`${signeLe}T00:00:00Z`), c.fenetreMois ?? FENETRE_MOIS_DEFAUT),
  );
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: sousContrat.preuves.map((p) => p.factureId) } },
    select: { id: true, emiseAt: true, devis: { select: { acceptedAt: true } } },
  });
  const commandes = new Map(factures.map((f) => [f.id, f.devis?.acceptedAt ?? f.emiseAt]));
  const commandeLe = (p: PreuveJournee): string => {
    const le = commandes.get(p.factureId);
    if (!le) throw new Error("présentation : date de commande introuvable");
    return jourParis(le);
  };
  const permis = await sansClientDuPresentateur(sousContrat.preuves, presentateur?.siren ?? null);
  const ordre = (p: PreuveJournee) =>
    `${p.payeeIntegralementLe ?? "9999"}|${p.jourFacture}|${p.factureId}`;
  const compte = recompteReduit(
    [...sousContrat.preuves].sort((a, b) => ordre(a).localeCompare(ordre(b))),
    (p) => commandeLe(p) <= limite && permis.has(p.factureId),
    c.seuil,
  );
  const derniere = compte.atteintLe ? fondatrices(compte.preuves, c.seuil).at(-1) : undefined;
  return { ...compte, commandeDuSeuilLe: derniere ? commandeLe(derniere) : null };
}

/** Les deux contrats couraient le jour où le client a signé la commande de la Journée du seuil. */
const contratsEnCours = (r: RecomptePresentation, ...fiches: Fiche[]): boolean =>
  r.commandeDuSeuilLe !== null && fiches.every((f) => contratCourait(f, r.commandeDuSeuilLe!));

/**
 * Prime déjà créée : le seuil est atteint ET les contrats couraient le jour de commande de la Journée du
 * seuil, qui change après un remboursement. Lien effacé : seul le contrat de la personne présentée se lit.
 */
const presentationDue = (
  r: RecomptePresentation,
  seuil: number,
  presente: Fiche,
  presentateur: Fiche | null,
): boolean =>
  seuilAtteint(r.nbJournees, seuil) &&
  contratsEnCours(r, presente, ...(presentateur ? [presentateur] : []));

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

/** Relue au clic : une prime de présentation déjà créée est-elle encore due ? Une source manquante LÈVE. */
export async function presentationEncoreDue(
  c: ChallengeDePresentation,
  presenteId: string,
  retablie: boolean,
): Promise<boolean> {
  const presente = await lireFiche(presenteId);
  if (!presente) throw new Error("prime : personne présentée introuvable");
  const presentateur = await presentateurDe(presenteId);
  const r = await recompterPresentation(c, presente, presentateur, retablie);
  return presentationDue(r, c.seuil, presente, presentateur);
}

const VIVANTES = ["a_valider", "validee", "a_reprendre"];

/**
 * Les AUTRES personnes présentées qui prennent une place dans ce challenge : prime déjà décidée, ou à
 * valider, lien toujours en vigueur, et créée avant celle-ci. Sans `avant` : toutes.
 */
async function placesPrises(
  db: Pick<typeof prisma, "challengePrime" | "presentationContact">,
  challengeId: string,
  presentateurId: string,
  sauf: string,
  avant?: Date,
): Promise<number> {
  const autres = await db.challengePrime.findMany({
    where: {
      challengeId,
      apporteurId: presentateurId,
      presenteId: { notIn: [presentateurId, sauf] },
      OR: [
        { statut: { in: ["validee", "a_reprendre"] } },
        { statut: "a_valider", ...(avant ? { creeAt: { lt: avant } } : {}) },
      ],
    },
    select: { statut: true, presenteId: true },
  });
  const enAttente = autres.flatMap((p) => (p.statut === "a_valider" ? [p.presenteId!] : []));
  const vivants = await db.presentationContact.count({
    where: { presenteId: { in: enAttente }, coupeLe: null },
  });
  return autres.length - enAttente.length + vivants;
}

export type CodePresentation =
  | "eteint"
  | "presentation_coupee"
  | "presentation_a_verifier"
  | "sous_seuil"
  | "contrat"
  | "plafond_presentes"
  | "contrat_primes"
  | "avenant_hors_delai"
  | "avenant_sans_date"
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
      /** Après le jalon, indicateur pas au vert : à afficher. La validation reste possible. */
      jalon: IndicateurJalon | { etat: "illisible"; motif: string } | null;
    }
  | { ok: false; code: CodePresentation };

/**
 * Contrat signé qui ne prévoit pas ces primes : l'avenant qui les prévoit doit avoir été accepté au plus
 * tard le dernier jour du challenge. Date d'acceptation absente : refus, rien n'est supposé.
 */
async function refusAvenant(f: Fiche, finLe: string): Promise<CodePresentation | null> {
  if (contratCouvreLesPrimes(versionContratSignee(f.signatureApporteur))) return null;
  const couvrants = (
    await prisma.apporteurAvenant.findMany({
      where: { apporteurId: f.id, statut: { in: ["accepte", "enregistre"] } },
      select: { versionCible: true, accepteAt: true },
    })
  ).filter((a) => contratCouvreLesPrimes(a.versionCible));
  if (couvrants.some((a) => a.accepteAt && jourParis(a.accepteAt) <= finLe)) return null;
  return couvrants.some((a) => a.accepteAt) ? "avenant_hors_delai" : "avenant_sans_date";
}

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
  prime: { apporteurId: string; presenteId: string; motif: string | null; creeAt: Date },
  c: ChallengeDePresentation,
  maintenant: Date,
  indicateur: () => Promise<IndicateurJalon | null>,
): Promise<ControlePresentation> {
  const non = (code: CodePresentation): ControlePresentation => ({ ok: false, code });
  if (!challengesCooptationActifs() || niveauDe(c) !== "cooptation") return non("eteint");
  const lien = await prisma.presentationContact.findUnique({
    where: { presenteId: prime.presenteId },
    select: { presentateurId: true, coupeLe: true, coupeMotif: true, presenteLe: true },
  });
  const cotePresentateur = prime.apporteurId !== prime.presenteId;
  if (!cotePresentateur && coupeeParEffacement(lien, await presentateurDe(prime.presenteId)))
    return non("presentation_a_verifier");
  if (!lien?.presentateurId || lien.coupeLe) return non("presentation_coupee");
  if (cotePresentateur && prime.apporteurId !== lien.presentateurId)
    return non("presentation_coupee");
  const [presente, presentateur] = await Promise.all([
    lireFiche(prime.presenteId),
    lireFiche(lien.presentateurId),
  ]);
  if (!presente || !presentateur || presente.effaceLe || presentateur.effaceLe)
    return non("presentation_coupee");
  if (memeActeur(presente, presentateur)) return non("presentation_coupee");
  if (!lienAvantSignature(lien.presenteLe, presente) || (await dejaSousContrat(presente)))
    return non("presentation_coupee");
  const essais = await idsDossiersEssai([presente.id, presentateur.id]);
  if (essais.size > 0) return non("presentation_coupee");

  const recompte = await recompterPresentation(
    c,
    presente,
    presentateur,
    estPrimeRetablie(prime.motif),
  );
  if (!seuilAtteint(recompte.nbJournees, c.seuil) || !recompte.atteintLe) return non("sous_seuil");
  if (!contratsEnCours(recompte, presente, presentateur)) return non("contrat");
  // Les DEUX contrats doivent prévoir ces primes, pas seulement celui du bénéficiaire.
  const voies = await voiesDesPrimes([presente, presentateur], c, maintenant);
  if (voies === null) throw new Error("présentation : contrats illisibles");
  if ([presente, presentateur].some((f) => voies.get(f.id) !== "autofacture"))
    return non("contrat_primes");
  for (const f of [presente, presentateur]) {
    const refusee = await refusAvenant(f, jour(c.finLe));
    if (refusee) return non(refusee);
  }
  // Le plafond ne retient que la prime de qui présente.
  if (
    cotePresentateur &&
    (await placesPrises(prisma, c.id, presentateur.id, presente.id, prime.creeAt)) >=
      (c.plafondBeneficiaires ?? PLAFOND_PRESENTES_DEFAUT)
  )
    return non("plafond_presentes");

  // Carence : le plus tardif de l'encaissement et du rapport, plus N jours, soit les DEUX conditions
  // « payée depuis N jours » et « rapport remis depuis N jours » (celle du contrôle de comptage).
  const carence = c.carenceJours ?? CARENCE_JOURS_DEFAUT;
  const aujourdhui = jourParisDe(maintenant);
  const rapports = await controlerJournees({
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
  // Journée par Journée : une troisième Journée de la même commande ne retient pas les deux premières.
  const codes = recompte.preuves.map((p, i) =>
    rapports[i]!.map((code): CodePresentation | null => {
      if (contestees.has(p.factureCleId ?? p.factureId)) return "litige";
      if (code) return code;
      const payee = p.payeeIntegralementLe;
      return payee === null || aujourdhui < plusJours(payee, carence) ? "attente_rapport" : null;
    }),
  );
  const pretes = recompte.preuves.filter((_, i) => codes[i]!.includes(null));
  if (codes.flat().filter((code) => code === null).length < c.seuil)
    return non(premierRefus(codes.flat()) ?? "sous_seuil");
  let jalon: Extract<ControlePresentation, { ok: true }>["jalon"] = null;
  if (jalonPasse(c, aujourdhui)) {
    const lu = await indicateur();
    if (!lu) jalon = { etat: "illisible", motif: "l'indicateur du jalon ne peut pas être lu" };
    else if (lu.etat !== "vert") jalon = lu;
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
    jalon,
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
  presenteLe: Date,
  maintenant: Date,
): Promise<number> {
  const [presente, presentateur] = await Promise.all([
    lireFiche(presenteId),
    lireFiche(presentateurId),
  ]);
  if (!presente || !presentateur || presente.effaceLe || presentateur.effaceLe) {
    if (presentateur?.effaceLe) await signalerSansPresentateur(c, presenteId, maintenant);
    return 0;
  }
  if (memeActeur(presente, presentateur) || !lienAvantSignature(presenteLe, presente)) return 0;
  if ((await idsDossiersEssai([presenteId, presentateurId])).size > 0) return 0;
  const r = await recompterPresentation(c, presente, presentateur);
  if (!seuilAtteint(r.nbJournees, c.seuil) || !r.atteintLe) return 0;
  const atteintLe = r.atteintLe;
  if (!contratsEnCours(r, presente, presentateur)) return 0;
  if (await dejaSousContrat(presente)) {
    await alerteInterne({
      jobId: `challenge-presentation-deja-connue-${c.id}-${presenteId}`,
      code: "challenge_presentation_deja_connue",
      titre: "Présentation : personne déjà sous contrat",
      message:
        "Une personne présentée atteint le seuil, mais un autre dossier signé avant le sien porte la même entreprise, le même compte bancaire, le même téléphone ou la même adresse e-mail. Aucune prime n'est créée : à vérifier.",
      cibleType: "challenge",
      cibleId: c.id,
      maintenant,
    });
    return 0;
  }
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
    let creees = 0;
    let plafond = false;
    for (const f of [presentateur, presente]) {
      const siennes = existantes.filter((p) => p.apporteurId === f.id);
      const ici = siennes.find((p) => p.challengeId === c.id);
      if (
        siennes.length === 0 &&
        f.id === presentateurId &&
        (await placesPrises(tx, c.id, presentateurId, presenteId)) >=
          (c.plafondBeneficiaires ?? PLAFOND_PRESENTES_DEFAUT)
      ) {
        plafond = true;
        continue;
      }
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
    return { creees, plafond };
  });
  if (fait.plafond)
    await alerteInterne({
      jobId: `challenge-plafond-presentes-${c.id}-${presentateurId}-${presenteId}`,
      code: "challenge_plafond_presentes",
      titre: "Présentation : plafond atteint",
      message:
        "Une personne présentée atteint le seuil, mais le plafond de qui l'a présentée est atteint : seule la personne présentée reçoit sa prime.",
      cibleType: "challenge",
      cibleId: c.id,
      maintenant,
    });
  // « Au plus un tiers » n'est pas au règlement : l'outil prévient, il ne refuse jamais pour ce motif.
  if (
    fait.creees > 0 &&
    (await depasseLeTiers(
      fondatrices(r.preuves, c.seuil),
      presentateurId,
      presenteId,
      c.primeHtCents,
    ))
  )
    await alerteInterne({
      jobId: `challenge-presentation-tiers-${c.id}-${presenteId}`,
      code: "challenge_presentation_tiers",
      titre: "Présentation : prime élevée au regard des commissions",
      message:
        "La prime et la part de parrainage dépassent un tiers des commissions de ces Journées. La prime reste due.",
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
  const presente = await lireFiche(prime.presenteId);
  if (!presente) return;
  const presentateur = await presentateurDe(prime.presenteId);
  const lien = await prisma.presentationContact.findUnique({
    where: { presenteId: prime.presenteId },
    select: { coupeLe: true, coupeMotif: true },
  });
  const aVerifier =
    prime.statut === "a_valider" &&
    prime.apporteurId === prime.presenteId &&
    coupeeParEffacement(lien, presentateur);
  // Qui a présenté est effacé : seul un vrai passage sous le seuil (remboursement) refuse la prime.
  const lu = aVerifier ? null : presentateur;
  const r = await recompterPresentation(c, presente, lu, estPrimeRetablie(prime.motif));
  const auDessus = presentationDue(r, c.seuil, presente, lu);
  const garde = (prime.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE);
  if (prime.statut === "a_valider") {
    await prisma.challengePrime.updateMany({
      where: { id: primeId, statut: "a_valider" },
      data: auDessus
        ? {
            nbJournees: r.nbJournees,
            preuves: r.preuves as unknown as object[],
            ...(r.atteintLe ? { atteintLe: new Date(`${r.atteintLe}T00:00:00Z`) } : {}),
            payableLe: await payableLe(
              fondatrices(r.preuves, c.seuil),
              c.carenceJours ?? CARENCE_JOURS_DEFAUT,
            ),
          }
        : { statut: "refusee", motif: MOTIF_REFUS_RECOMPTE, decideeAt: maintenant },
    });
    if (aVerifier && auDessus) await alerterAVerifier(c.id, prime.presenteId, maintenant);
    return;
  }
  // La même personne des deux côtés, vue APRÈS la validation : alerte seule, rien n'est gelé.
  if (prime.statut === "validee" && presentateur && memeActeurSiLisible(presente, presentateur))
    await alerteInterne({
      jobId: `challenge-presentation-meme-personne-${prime.presenteId}`,
      code: "challenge_presentation_meme_personne",
      titre: "Présentation : même personne des deux côtés",
      message:
        "Une prime de présentation déjà validée relie deux dossiers qui ont la même entreprise, le même compte bancaire, le même téléphone ou la même adresse e-mail. Rien n'est gelé : à vérifier.",
      cibleType: "challenge",
      cibleId: c.id,
      maintenant,
    });
  if (
    (prime.statut === "validee" && (auDessus || garde)) ||
    (!auDessus && prime.statut !== "validee")
  )
    return;
  // Sans savoir qui a présenté, l'exclusion de ses commandes n'est pas refaite : le gel tient.
  if (auDessus && !presentateur) return;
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
        where: {
          presenteId: { not: null },
          OR: [
            { coupeLe: null, presentateurId: { not: null } },
            { coupeMotif: MOTIF_COUPURE_EFFACEMENT },
          ],
        },
        select: { presentateurId: true, presenteId: true, presenteLe: true, coupeLe: true },
        orderBy: { presenteLe: "asc" },
      });
      for (const l of liens) {
        try {
          if (l.coupeLe) {
            await signalerSansPresentateur(c, l.presenteId!, maintenant);
            continue;
          }
          bilan.creees += await primerUnPresente(
            c,
            l.presentateurId!,
            l.presenteId!,
            l.presenteLe,
            maintenant,
          );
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
