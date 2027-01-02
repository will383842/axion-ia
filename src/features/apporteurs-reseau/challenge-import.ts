/**
 * Challenges d'apporteurs — IMPORT d'un calendrier (lot 5-D3).
 *
 * Le fichier est choisi en console ; il n'est ni dans le dépôt ni dans le code. L'import ne crée que
 * des BROUILLONS : aucune publication, aucune annonce, aucune programmation. Il est rejouable : un
 * challenge de même niveau et de mêmes dates est « déjà présent ». Le règlement est repris tel quel,
 * au caractère près. Aucun montant n'est écrit ici.
 */
import { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { reglementDitCumul } from "./challenge-encart";
import {
  NIVEAUX_CHALLENGE,
  niveauDe,
  paliersLisibles,
  type NiveauChallenge,
} from "./challenge-paliers";
import type { Marche } from "./challenge-reglement-genere";
import { MESSAGES_ERREUR } from "./challenge-messages";
import { demarragePublie, type Reservation } from "./challenge-periode-personne";
import { colonnesPropres, erreursDuReglement, refusDuReserve } from "./challenge-regles-propres";
import { lireReglagesChallenges } from "./challenge-reglages";
import {
  clauseNonLue,
  jourParisDe,
  jourValide,
  periodesSeChevauchent,
  prixCiteSansEtreLu,
} from "./challenge-regles";
import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";

export const TAILLE_MAX_CALENDRIER = 2_000_000;
const FICHES_MAX = 100;
const REGLEMENT_MAX = 20_000;
/** Un motif vient parfois du fichier : il est borné avant l'écran. */
const MOTIF_MAX = 300;
/** Caractères que la base refuse, ou qui cachent ou retournent le texte à l'écran. */
const CARACTERES_CACHES =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]|\p{Surrogate}/u;

/** Champs connus de `champs_import` : tout autre champ fait refuser la fiche. */
const CHAMPS_CONNUS = new Set([
  "niveau",
  "titre",
  "debutLe",
  "finLe",
  "paiementJusquAu",
  "produit",
  "critere",
  "seuil",
  "primeHtCents",
  "prixNetMinimumCents",
  "carenceJours",
  "dureeIndividuelleJours",
  "departAuPlusTotLe",
  "entrantsJusquAu",
  "fenetreMois",
  "plafondBeneficiaires",
  "reserve",
]);
const CHAMPS_PALIER = new Set(["rang", "seuil", "type", "cumul_ht_cents", "libelle"]);

export interface PalierImporte extends Marche {
  libelle: string;
}

export interface ChallengeImporte {
  niveau: NiveauChallenge;
  titre: string;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  reglement: string;
  prixNetMinimumCents: number | null;
  carenceJours: number | null;
  dureeIndividuelleJours: number | null;
  departAuPlusTotLe: string | null;
  entrantsJusquAu: string | null;
  fenetreMois: number | null;
  plafondBeneficiaires: number | null;
  paliers: PalierImporte[];
  /** Réservé à ceux qui ont fini « Premiers pas » : rattaché au démarrage ouvert à sa date. */
  reserve?: Reservation | null;
}

export type EtatFiche = "a_creer" | "cree" | "deja_present" | "refuse";

export interface LigneImport {
  id: string;
  etat: EtatFiche;
  titre: string;
  motif: string | null;
}

export type ResultatImport = { ok: true; lignes: LigneImport[] } | { ok: false; erreur: string };

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Critères du calendrier que la base n'a pas : la Carte compte bien les factures de sa période. */
function critereConverti(critere: unknown, niveau: string): boolean {
  if (critere === "facturees_dans_la_periode" || critere === "cumul_annee_civile") return true;
  return critere === "presente_deuxieme_journee_comptee" && niveau === "cooptation";
}

/** Ce qui situe un challenge : son niveau et ses dates. */
export interface Situation {
  niveau: NiveauChallenge;
  debutLe: string;
  finLe: string;
  reglement?: string;
}

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/**
 * Les challenges qui comptent : brouillons, publiés, et archivés après leur début. Un brouillon mis à
 * l'écart, ou un challenge arrêté avant son premier jour, n'empêche rien.
 */
export async function lireSituations(
  client: Pick<Prisma.TransactionClient, "challengeApporteur"> = prisma,
): Promise<Situation[]> {
  const l = await client.challengeApporteur.findMany({
    select: {
      niveau: true,
      debutLe: true,
      finLe: true,
      statut: true,
      publieAt: true,
      archiveAt: true,
      reglement: true,
    },
  });
  return l
    .filter(
      (c) =>
        c.statut !== "archive" ||
        (c.publieAt !== null &&
          c.archiveAt !== null &&
          jourParisDe(c.archiveAt) >= enJour(c.debutLe)),
    )
    .map((c) => ({
      niveau: niveauDe(c),
      debutLe: enJour(c.debutLe),
      finLe: enJour(c.finLe),
      reglement: c.reglement,
    }));
}

/** « deja_present » : mêmes niveau et dates. « recoupe » : même niveau, dates qui se touchent. */
export function placer(
  s: Situation,
  existants: readonly Situation[],
): "libre" | "deja_present" | "recoupe" {
  const memes = existants.filter((e) => e.niveau === s.niveau);
  if (memes.some((e) => e.debutLe === s.debutLe && e.finLe === s.finLe)) return "deja_present";
  return memes.some((e) => periodesSeChevauchent(s, e)) ? "recoupe" : "libre";
}

const jourOuNul = (v: unknown, erreurs: string[], nom: string): string | null => {
  if (v === undefined || v === null) return null;
  if (typeof v === "string" && jourValide(v)) return v;
  erreurs.push(`${nom} : date invalide.`);
  return null;
};

const entierOuNul = (
  v: unknown,
  min: number,
  max: number,
  erreurs: string[],
  nom: string,
): number | null => {
  if (v === undefined || v === null) return null;
  if (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max) return v;
  erreurs.push(`${nom} : nombre entier de ${min} à ${max} attendu.`);
  return null;
};

function lirePaliersImportes(
  brut: unknown,
  marchesMax: number,
  erreurs: string[],
): PalierImporte[] {
  if (!Array.isArray(brut) || brut.length === 0 || brut.length > marchesMax) {
    erreurs.push(`Il faut de 1 à ${marchesMax} niveaux.`);
    return [];
  }
  const paliers: PalierImporte[] = [];
  for (const [i, p] of brut.entries()) {
    if (!estObjet(p) || Object.keys(p).some((k) => !CHAMPS_PALIER.has(k))) {
      erreurs.push(`Niveau ${i + 1} : champ inconnu.`);
      return [];
    }
    const libelle = p["libelle"];
    if (
      p["rang"] !== i + 1 ||
      typeof p["seuil"] !== "number" ||
      p["seuil"] > 999 ||
      typeof p["cumul_ht_cents"] !== "number" ||
      p["cumul_ht_cents"] > 100_000_000 ||
      typeof libelle !== "string" ||
      !libelle.trim() ||
      libelle.length > 120
    ) {
      erreurs.push(`Niveau ${i + 1} : numéro, seuil, montant ou libellé illisible.`);
      return [];
    }
    if (p["type"] !== "argent") {
      erreurs.push("Les récompenses en nature ne s'importent pas encore.");
      return [];
    }
    paliers.push({
      seuil: p["seuil"],
      montantHtCents: p["cumul_ht_cents"],
      typeRecompense: "argent",
      libelleRecompense: null,
      libelle,
    });
  }
  const lisibles = paliersLisibles(
    paliers.map((p, i) => ({ marche: i + 1, seuil: p.seuil, montantHtCents: p.montantHtCents })),
  );
  if (!lisibles) {
    erreurs.push("Le nombre de Journées et le montant doivent monter à chaque niveau.");
    return [];
  }
  return paliers;
}

/**
 * Le texte validé est repris tel quel : il doit dire la même chose que la fiche, dans les deux sens
 * (niveaux, période, date limite, prix, attente après le rapport, achat pour soi-même). C'est le
 * contrôle de la création en console, le même pour les deux portes.
 */
export function controlerContenu(v: ChallengeImporte): string[] {
  if (v.paiementJusquAu === null) return ["La date limite de paiement du client est obligatoire."];
  if (v.niveau === "mensuel" && v.debutLe.slice(0, 7) !== v.finLe.slice(0, 7))
    return ["Un challenge mensuel commence et finit dans le même mois."];
  if (
    v.niveau === "entrants_decembre" ||
    (v.niveau === "cooptation" && !challengesCooptationActifs())
  )
    return ["Ce type de challenge ne se crée pas encore ici."];
  const deChacun = v.niveau === "demarrage";
  const refusReserve = refusDuReserve(
    { niveau: v.niveau, reglement: v.reglement, reserveApresId: v.reserve?.apresId ?? null },
    v.reserve?.reference,
  );
  const erreurs = erreursDuReglement(v.titre, v.reglement, {
    niveau: v.niveau,
    marches: v.paliers,
    debutLe: v.debutLe,
    finLe: v.finLe,
    paiementJusquAu: v.paiementJusquAu,
    prixNetMinimumCents: v.prixNetMinimumCents,
    carenceJours: v.carenceJours,
    propres: v,
  });
  if (refusReserve) erreurs.push(MESSAGES_ERREUR[refusReserve]);
  if (
    prixCiteSansEtreLu(
      v.reglement,
      v.paliers.map((p) => p.montantHtCents),
    )
  )
    erreurs.push("Le règlement parle d'un prix que le calcul ne sait pas lire.");
  if (clauseNonLue(v.reglement))
    erreurs.push("Le règlement porte une clause que le contrôle ne sait pas lire.");
  const propres = [v.dureeIndividuelleJours, v.departAuPlusTotLe, v.entrantsJusquAu];
  if (!deChacun && propres.some((x) => x !== null))
    erreurs.push("Durée, départ et fin des entrants : seulement pour un challenge de démarrage.");
  return erreurs;
}

type Lecture =
  | {
      ok: true;
      situation: Situation;
      /** La ligne demande à être réservée. */
      reserve: boolean;
      reste: (reserve: Reservation | null) => ReturnType<typeof lireComplet>;
    }
  | { ok: false; motif: string };

/** La situation d'abord (pour « déjà présent »), puis le contrôle complet. */
function lireFiche(f: Record<string, unknown>, marchesMax: number): Lecture {
  if (f["importable_tel_quel"] !== true)
    return {
      ok: false,
      motif:
        typeof f["non_importable_motif"] === "string"
          ? f["non_importable_motif"]
          : "Fiche marquée non importable.",
    };
  const c = f["champs_import"];
  if (!estObjet(c)) return { ok: false, motif: "Champs d'import absents." };
  const inconnus = Object.keys(c).filter((k) => !CHAMPS_CONNUS.has(k));
  if (inconnus.length) return { ok: false, motif: `Champ inconnu : ${inconnus.join(", ")}.` };
  const niveau = c["niveau"];
  if (!(NIVEAUX_CHALLENGE as readonly unknown[]).includes(niveau))
    return { ok: false, motif: "Niveau inconnu." };
  const debutLe = c["debutLe"];
  const finLe = c["finLe"];
  if (
    typeof debutLe !== "string" ||
    typeof finLe !== "string" ||
    !jourValide(debutLe) ||
    !jourValide(finLe) ||
    finLe < debutLe
  )
    return { ok: false, motif: "Période illisible." };
  const situation = { niveau: niveau as NiveauChallenge, debutLe, finLe };
  const reserve = c["reserve"];
  if (reserve !== undefined && typeof reserve !== "boolean")
    return { ok: false, motif: "Réservation illisible : « reserve » vaut true ou false." };
  return {
    ok: true,
    situation,
    reserve: reserve === true,
    reste: (r) => lireComplet(f, c, situation, marchesMax, r),
  };
}

function lireComplet(
  f: Record<string, unknown>,
  c: Record<string, unknown>,
  situation: Situation,
  marchesMax: number,
  reserve: Reservation | null,
): { ok: true; valeur: ChallengeImporte } | { ok: false; motif: string } {
  const erreurs: string[] = [];
  const titre = c["titre"];
  if (typeof titre !== "string" || !titre.trim() || titre.length > 120)
    erreurs.push("Titre absent ou de plus de 120 caractères.");
  if (c["produit"] !== "journee-ia") erreurs.push("Produit inconnu.");
  if (!critereConverti(c["critere"], situation.niveau)) erreurs.push("Critère inconnu.");
  const paiement = jourOuNul(c["paiementJusquAu"], erreurs, "Date limite de paiement");
  if (paiement !== null && paiement < situation.finLe)
    erreurs.push("La date limite de paiement précède le dernier jour.");

  const paliers = lirePaliersImportes(f["paliers"], marchesMax, erreurs);
  const premier = paliers[0];
  // La première marche seule va dans `seuil` et `primeHtCents` : le fichier doit dire la même chose.
  if (premier && (c["seuil"] !== premier.seuil || c["primeHtCents"] !== premier.montantHtCents))
    erreurs.push("Le seuil ou la prime ne sont pas ceux du premier niveau.");

  const prix = entierOuNul(c["prixNetMinimumCents"], 1, 100_000_000, erreurs, "Prix minimum");
  const carence = entierOuNul(c["carenceJours"], 0, 180, erreurs, "Jours d'attente");
  const duree = entierOuNul(c["dureeIndividuelleJours"], 1, 366, erreurs, "Durée individuelle");
  const depart = jourOuNul(c["departAuPlusTotLe"], erreurs, "Départ au plus tôt");
  const entrants = jourOuNul(c["entrantsJusquAu"], erreurs, "Fin des entrants");
  const fenetre = entierOuNul(c["fenetreMois"], 1, 60, erreurs, "Fenêtre en mois");
  const plafond = entierOuNul(c["plafondBeneficiaires"], 1, 1000, erreurs, "Plafond");

  const reglement = f["reglement"];
  if (typeof reglement !== "string" || !reglement.trim()) erreurs.push("Règlement absent.");
  // Contrôlé AVANT toute lecture du texte : un texte géant bloquerait le serveur.
  else if (reglement.length > REGLEMENT_MAX)
    erreurs.push("Le règlement est trop long (20 000 caractères).");
  else if (
    [titre, reglement, ...paliers.map((p) => p.libelle)].some((t) =>
      CARACTERES_CACHES.test(String(t)),
    )
  )
    erreurs.push("Le titre, un niveau ou le règlement contient un caractère caché ou illisible.");

  if (erreurs.length) return { ok: false, motif: erreurs.join(" ") };
  const valeur: ChallengeImporte = {
    ...situation,
    titre: titre as string,
    paiementJusquAu: paiement,
    reglement: reglement as string,
    prixNetMinimumCents: prix,
    carenceJours: carence,
    dureeIndividuelleJours: duree,
    departAuPlusTotLe: depart,
    entrantsJusquAu: entrants,
    fenetreMois: fenetre,
    plafondBeneficiaires: plafond,
    paliers,
    ...(reserve ? { reserve } : {}),
  };
  const ecarts = controlerContenu(valeur);
  return ecarts.length ? { ok: false, motif: ecarts.join(" ") } : { ok: true, valeur };
}

interface Plan {
  ligne: LigneImport;
  valeur?: ChallengeImporte;
}

async function preparer(texte: string): Promise<{ plans: Plan[] } | { erreur: string }> {
  if (texte.length > TAILLE_MAX_CALENDRIER) return { erreur: "Fichier trop gros." };
  let json: unknown;
  try {
    json = JSON.parse(texte);
  } catch {
    return { erreur: "Le fichier n'est pas un JSON lisible." };
  }
  const fiches = estObjet(json) ? json["challenges"] : null;
  if (!Array.isArray(fiches) || fiches.length === 0 || fiches.length > FICHES_MAX)
    return { erreur: `Il faut une liste « challenges » de 1 à ${FICHES_MAX} fiches.` };
  const reglages = await lireReglagesChallenges();
  const max = reglages.marches_max.valeur;
  const marchesMax = typeof max === "number" ? max : 1;
  const existants = await lireSituations();

  const plans: Plan[] = [];
  const preparerFiche = async (f: unknown, i: number): Promise<Plan> => {
    const id = estObjet(f) && typeof f["id"] === "string" ? f["id"].slice(0, 60) : `n° ${i + 1}`;
    const c = estObjet(f) && estObjet(f["champs_import"]) ? f["champs_import"] : null;
    const titre = c && typeof c["titre"] === "string" ? c["titre"].slice(0, 120) : "";
    const refus = (motif: string): Plan => ({
      ligne: { id, titre, etat: "refuse", motif: motif.slice(0, MOTIF_MAX) },
    });
    if (!estObjet(f)) return refus("Fiche illisible.");
    const lu = lireFiche(f, marchesMax);
    if (!lu.ok) return refus(lu.motif);
    const place = placer(lu.situation, existants);
    if (place === "deja_present") {
      const s = lu.situation;
      const memeTexte = existants.some(
        (e) =>
          e.niveau === s.niveau &&
          e.debutLe === s.debutLe &&
          e.finLe === s.finLe &&
          (e.reglement === undefined || e.reglement === f["reglement"]),
      );
      const motif = memeTexte ? null : "son règlement n'est pas celui du fichier : comparez-les";
      return { ligne: { id, titre, etat: "deja_present", motif } };
    }
    if (place === "recoupe")
      return refus("Un challenge de même niveau couvre déjà une partie de cette période.");
    const reservation = lu.reserve ? await demarragePublie(lu.situation.debutLe) : null;
    if (lu.reserve && !reservation)
      return refus(
        "Aucun challenge « Premiers pas » publié n'est ouvert à la date de ce challenge.",
      );
    const complet = lu.reste(reservation);
    if (!complet.ok) return refus(complet.motif);
    // Deux fiches du même fichier ne doivent pas se recouper non plus.
    existants.push(lu.situation);
    return { ligne: { id, titre, etat: "a_creer", motif: null }, valeur: complet.valeur };
  };
  // Une à une : chaque fiche se compare à celles déjà retenues.
  for (const [i, f] of fiches.entries()) plans.push(await preparerFiche(f, i));
  return { plans };
}

/** À blanc : dit ce qui serait créé, sans rien écrire. */
export async function simulerImportCalendrier(texte: string): Promise<ResultatImport> {
  const p = await preparer(texte);
  if ("erreur" in p) return { ok: false, erreur: p.erreur };
  return { ok: true, lignes: p.plans.map((x) => x.ligne) };
}

const jour = (j: string | null): Date | null => (j ? new Date(`${j}T00:00:00.000Z`) : null);

/**
 * Crée UN brouillon et ses niveaux dans la même transaction (le niveau et la version sont écrits avec
 * eux). Rend null s'il est apparu entre-temps.
 */
export async function creerBrouillonImporte(
  v: ChallengeImporte,
  auteur: string,
  motif: string,
): Promise<string | null> {
  // Deux clics en même temps : la base refuse l'un des deux (P2034). On relit, au plus cinq fois.
  for (let essai = 1; ; essai += 1) {
    try {
      return await ecrireBrouillon(v, auteur, motif);
    } catch (err) {
      if ((err as { code?: string }).code !== "P2034" || essai >= 5) throw err;
      await new Promise((r) => setTimeout(r, 20 * essai + Math.random() * 40));
    }
  }
}

async function ecrireBrouillon(
  v: ChallengeImporte,
  auteur: string,
  motif: string,
): Promise<string | null> {
  return prisma.$transaction(
    async (tx) => {
      if (placer(v, await lireSituations(tx)) !== "libre") return null;
      const premier = v.paliers[0]!;
      const c = await tx.challengeApporteur.create({
        data: {
          titre: v.titre,
          debutLe: jour(v.debutLe)!,
          finLe: jour(v.finLe)!,
          paiementJusquAu: jour(v.paiementJusquAu),
          produit: "journee-ia",
          critere: "facturees_dans_la_periode",
          seuil: premier.seuil,
          primeHtCents: premier.montantHtCents,
          reglement: v.reglement,
          cumulMention: reglementDitCumul(v.reglement),
          statut: "brouillon",
          creePar: auteur,
          niveau: v.niveau,
          ...(v.reserve ? { reserveApresId: v.reserve.apresId } : {}),
          version: 1,
          ...colonnesPropres(v.niveau, v),
          produitsEligibles: ["journee-ia"],
          prixNetMinimumCents: v.prixNetMinimumCents,
          carenceJours: v.carenceJours,
        },
        select: { id: true },
      });
      await tx.challengePalier.createMany({
        data: v.paliers.map((p, i) => ({
          challengeId: c.id,
          versionReglement: 1,
          rang: i + 1,
          seuilJournees: p.seuil,
          montantHtCents: p.montantHtCents,
          libelle: p.libelle,
          typeRecompense: p.typeRecompense,
          libelleRecompense: p.libelleRecompense,
        })),
      });
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: c.id,
          apres: { statut: "brouillon", niveaux: v.paliers.length },
          auteur,
          motif,
        },
      });
      return c.id;
    },
    { isolationLevel: "Serializable" },
  );
}

/** Import réel : des BROUILLONS, un par transaction ; une fiche en échec n'arrête pas les autres. */
export async function importerCalendrier(texte: string, auteur: string): Promise<ResultatImport> {
  const p = await preparer(texte);
  if ("erreur" in p) return { ok: false, erreur: p.erreur };
  const lignes: LigneImport[] = [];
  for (const { ligne, valeur } of p.plans) {
    if (!valeur) {
      lignes.push(ligne);
      continue;
    }
    try {
      const id = await creerBrouillonImporte(valeur, auteur, "import du calendrier");
      lignes.push({ ...ligne, etat: id ? "cree" : "deja_present" });
    } catch {
      lignes.push({ ...ligne, etat: "refuse", motif: "Écriture impossible : relancez l'import." });
    }
  }
  return { ok: true, lignes };
}
