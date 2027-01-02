/**
 * Challenges d'apporteurs — PUBLICATION PROGRAMMÉE (lot 5-D3).
 *
 * Toute publication, même programmée, demande un accord pour CE challenge, CE règlement et CETTE
 * date : la programmation l'enregistre (empreinte de la règle, niveaux compris, et ligne
 * d'historique). L'étape du passage quotidien ne publie que le jour dit, seulement si la règle est
 * encore exactement celle de l'accord, et repasse par les contrôles de la publication. Éteinte, elle
 * ne lit rien. Elle n'envoie rien : l'annonce n'est DÉCIDÉE avec la publication que si l'accord enregistré
 * le dit (`annoncer`, faux par défaut). Module sans `server-only` (worker).
 */
import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { alerteInterne } from "./alerte-interne";
import { publierChallenge } from "./challenge-donnees";
import { refusDeLaReservation, refusDuTexteEtDeLaPeriode } from "./challenge-refus-texte";
import { rafraichirPagePubliqueChallenges } from "./challenge-public-rafraichir";
import { afficheDepuisBase } from "./challenge-affiche-cartes";
import { MESSAGES_ERREUR } from "./challenge-messages";
import { lirePaliers, niveauDe, niveauPubliable } from "./challenge-paliers";
import { regleProprePourChacun } from "./challenge-niveaux";
import { refusDePublier } from "./challenge-regles-propres";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import {
  accordDuReglement,
  empreinteChallenge,
  jourParisDe,
  jourValide,
  lireConditionDePrix,
  type CritereChallenge,
  type ProduitChallenge,
} from "./challenge-regles";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { publicationProgrammeeActive } from "./interrupteur-challenges-publication-programmee";
import { nomErreurNeutre } from "./nom-erreur-neutre";

export const MOTIF_ACCORD_MAX = 300;
const ACCORD = "programmation";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

interface LigneProgrammable {
  id: string;
  titre: string;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  produit: string;
  critere: string;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  affiche: unknown;
  version: number | null;
  niveau: string | null;
  typeLigne: string | null;
  produitsEligibles: unknown;
  prixNetMinimumCents: number | null;
  carenceJours: number | null;
  dureeIndividuelleJours: number | null;
  departAuPlusTotLe: Date | null;
  entrantsDepuis: Date | null;
  entrantsJusquAu: Date | null;
  fenetreMois: number | null;
  plafondBeneficiaires: number | null;
  reserveApresId: string | null;
}

/**
 * Empreinte de ce que l'accord couvre : la règle publiée, tout ce qui change un droit ou un montant
 * (niveau, prix minimum, attente, durée, entrants…) et chaque niveau en entier.
 */
export async function empreinteProgrammee(c: LigneProgrammable): Promise<string> {
  const base = empreinteChallenge({
    titre: c.titre,
    debutLe: enJour(c.debutLe),
    finLe: enJour(c.finLe),
    paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
    produit: c.produit as ProduitChallenge,
    critere: c.critere as CritereChallenge,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    reglement: c.reglement,
    affiche: afficheDepuisBase(c.affiche),
    reserveApresId: c.reserveApresId,
  });
  const paliers = await prisma.challengePalier.findMany({
    where: { challengeId: c.id, versionReglement: c.version ?? 1 },
    orderBy: { rang: "asc" },
    select: {
      rang: true,
      seuilJournees: true,
      montantHtCents: true,
      libelle: true,
      typeRecompense: true,
      libelleRecompense: true,
    },
  });
  const jourOuNul = (d: Date | null) => (d ? enJour(d) : null);
  const conditions = [
    c.version ?? 1,
    c.niveau,
    c.typeLigne,
    c.produitsEligibles ?? null,
    c.prixNetMinimumCents,
    c.carenceJours,
    c.dureeIndividuelleJours,
    jourOuNul(c.departAuPlusTotLe),
    jourOuNul(c.entrantsDepuis),
    jourOuNul(c.entrantsJusquAu),
    c.fenetreMois,
    c.plafondBeneficiaires,
  ];
  return createHash("sha256")
    .update(
      JSON.stringify([
        base,
        conditions,
        paliers.map((p) => [
          p.rang,
          p.seuilJournees,
          p.montantHtCents,
          p.libelle,
          p.typeRecompense,
          p.libelleRecompense,
        ]),
      ]),
      "utf8",
    )
    .digest("hex");
}

export type ResultatProgrammation = { ok: true } | { ok: false; message: string };

const non = (message: string): ResultatProgrammation => ({ ok: false, message });

export interface DemandeProgrammation {
  id: string;
  /** Jour de Paris de la publication. */
  jour: string;
  /** Version de la ligne relue à l'écran. */
  version: string;
  /** Empreinte du règlement montré à l'écran : c'est lui qui reçoit l'accord. */
  empreinte: string;
  /** Qui a donné le oui, quand : sans nom d'apporteur. */
  accord: string;
  auteur: string;
  aujourdhui: string;
  confirmeDejaCommence: boolean;
  confirmeAffiche: boolean;
  /** « et l'annoncer le 20 » : absent = non. */
  annoncer?: boolean;
}

export async function programmerPublication(
  d: DemandeProgrammation,
): Promise<ResultatProgrammation> {
  if (!publicationProgrammeeActive()) return non(MESSAGES_ERREUR.eteint);
  const accord = d.accord.trim();
  if (!accord || accord.length > MOTIF_ACCORD_MAX)
    return non("Indiquez la référence de l'accord pour ce challenge, ce règlement et cette date.");
  if (!jourValide(d.jour) || d.jour <= d.aujourdhui)
    return non("La date de publication doit être après aujourd'hui.");
  const c = await prisma.challengeApporteur.findUnique({ where: { id: d.id } });
  if (!c || c.statut !== "brouillon") return non(MESSAGES_ERREUR.pas_publiable);
  if (c.majAt.toISOString() !== d.version) return non(MESSAGES_ERREUR.modifie);
  // Ce que la publication refusera le jour dit se dit MAINTENANT : un accord ne se demande pas pour rien.
  if (!niveauPubliable(niveauDe(c))) return non(MESSAGES_ERREUR.niveau_pas_pret);
  const prix = lireConditionDePrix(c.reglement);
  if (prix.etat === "minimum" && prixMinimumJourneeCents() !== prix.cents)
    return non(MESSAGES_ERREUR.prix_minimum_non_regle);
  const accordDemande = accordDuReglement(c.reglement);
  if (accordDemande === "douteux") return non(MESSAGES_ERREUR.accord_non_lu);
  if (accordDemande === "demande" && !(challengesPaliersActifs() && challengesEspaceActifs()))
    return non(MESSAGES_ERREUR.accord_eteint);
  if (c.paiementJusquAu === null) return non(MESSAGES_ERREUR.sans_date_limite);
  const propre = refusDePublier(c, (await lirePaliers([c])).get(c.id) ?? [], d.jour);
  if (propre) return non(MESSAGES_ERREUR[propre]);
  const reservation = await refusDeLaReservation(prisma, c);
  if (reservation) return non(MESSAGES_ERREUR[reservation]);
  if (d.jour > enJour(c.finLe)) return non(MESSAGES_ERREUR.termine);
  if (d.jour > enJour(c.debutLe) && !d.confirmeDejaCommence)
    return non(MESSAGES_ERREUR.deja_commence);
  const cartes = afficheDepuisBase(c.affiche)?.cartes.length ? true : false;
  if (cartes && !d.confirmeAffiche) return non(MESSAGES_ERREUR.cases);
  if ((await empreinteProgrammee(c)) !== d.empreinte) return non(MESSAGES_ERREUR.modifie);
  // Formation, montants, clauses et chevauchement : les mêmes refus que le jour dit.
  const paliers = (await lirePaliers([c])).get(c.id) ?? [
    { marche: 1, seuil: c.seuil, montantHtCents: c.primeHtCents },
  ];
  const texte = await refusDuTexteEtDeLaPeriode(prisma, c, paliers);
  if (texte) return non(MESSAGES_ERREUR[texte]);

  return prisma.$transaction(
    async (tx) => {
      const r = await tx.challengeApporteur.updateMany({
        where: { id: d.id, statut: "brouillon", majAt: c.majAt },
        data: {
          publicationProgrammeeLe: new Date(`${d.jour}T08:00:00.000Z`),
          programmeePar: d.auteur,
          programmeeAt: new Date(),
          programmeeEmpreinte: d.empreinte,
          programmeeDejaCommence: d.confirmeDejaCommence,
        },
      });
      if (r.count !== 1) return non(MESSAGES_ERREUR.modifie);
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: d.id,
          apres: {
            geste: ACCORD,
            jour: d.jour,
            empreinte: d.empreinte,
            cartes,
            dejaCommence: d.confirmeDejaCommence,
            annoncer: d.annoncer === true,
          },
          auteur: d.auteur,
          motif: accord,
        },
      });
      return { ok: true } as const;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function annulerProgrammation(
  id: string,
  auteur: string,
): Promise<ResultatProgrammation> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.challengeApporteur.updateMany({
      where: { id, statut: "brouillon", publicationProgrammeeLe: { not: null } },
      data: {
        publicationProgrammeeLe: null,
        programmeePar: null,
        programmeeAt: null,
        programmeeEmpreinte: null,
        programmeeDejaCommence: null,
      },
    });
    if (r.count !== 1) return non("Aucune programmation à annuler.");
    await tx.challengeHistorique.create({
      data: {
        objetType: "challenge",
        objetId: id,
        apres: { geste: "programmation_annulee" },
        auteur,
        motif: "annulation",
      },
    });
    return { ok: true } as const;
  });
}

/** Ce que l'écran montre d'une programmation : référence de l'accord, son auteur, les niveaux. */
export async function detailProgrammation(c: {
  id: string;
  version: number | null;
  programmeePar: string | null;
}) {
  const [historique, auteur, niveaux] = await Promise.all([
    prisma.challengeHistorique.findMany({
      where: { objetType: "challenge", objetId: c.id },
      orderBy: { creeAt: "desc" },
      take: 50,
      select: { apres: true, motif: true },
    }),
    c.programmeePar
      ? prisma.adminUser.findUnique({ where: { id: c.programmeePar }, select: { name: true } })
      : null,
    prisma.challengePalier.findMany({
      where: { challengeId: c.id, versionReglement: c.version ?? 1 },
      orderBy: { rang: "asc" },
      select: { rang: true, seuilJournees: true, montantHtCents: true },
    }),
  ]);
  const accord = historique.find(
    (h) => (h.apres as Record<string, unknown> | null)?.["geste"] === ACCORD,
  );
  const annoncer = (accord?.apres as Record<string, unknown> | null)?.["annoncer"] === true;
  return { accord: accord?.motif ?? null, auteur: auteur?.name ?? null, niveaux, annoncer };
}

/**
 * « et l'annoncer le 20 », sur une publication déjà programmée : un nouvel accord, identique, qui ne change
 * que ce choix. L'historique est en ajout seul ; un accord d'avant ce champ vaut « non ».
 */
export async function choisirAnnonceProgrammee(
  id: string,
  annoncer: boolean,
  auteur: string,
): Promise<ResultatProgrammation> {
  const c = await prisma.challengeApporteur.findUnique({ where: { id } });
  if (!c || c.statut !== "brouillon" || !c.publicationProgrammeeLe || !c.programmeeEmpreinte)
    return non("Aucune publication programmée.");
  if (annoncer && regleProprePourChacun(c)) return non(MESSAGES_ERREUR.annonce_regle_propre);
  const jour = jourParisDe(c.publicationProgrammeeLe);
  const accord = await lireAccord(id, jour, c.programmeeEmpreinte);
  if (!accord) return non("Aucun accord enregistré pour cette date.");
  await prisma.challengeHistorique.create({
    data: {
      objetType: "challenge",
      objetId: id,
      apres: {
        geste: ACCORD,
        jour,
        empreinte: c.programmeeEmpreinte,
        cartes: accord.cartes,
        dejaCommence: accord.dejaCommence,
        annoncer,
      },
      auteur,
      motif: accord.motif,
    },
  });
  return { ok: true };
}

/** Vrai si l'historique porte un accord pour ce jour et cette règle, non annulé depuis. */
async function lireAccord(
  id: string,
  jour: string,
  empreinte: string,
): Promise<{
  cartes: boolean;
  dejaCommence: boolean;
  annoncer: boolean;
  motif: string;
} | null> {
  const dernier = await prisma.challengeHistorique.findMany({
    where: { objetType: "challenge", objetId: id },
    orderBy: { creeAt: "desc" },
    take: 50,
    select: { apres: true, auteur: true, motif: true },
  });
  for (const h of dernier) {
    const a = h.apres as Record<string, unknown> | null;
    if (a?.["geste"] === "programmation_annulee") return null;
    if (a?.["geste"] !== ACCORD) continue;
    return a["jour"] === jour && a["empreinte"] === empreinte && h.auteur
      ? {
          cartes: a["cartes"] === true,
          dejaCommence: a["dejaCommence"] === true,
          annoncer: a["annoncer"] === true,
          motif: h.motif ?? "",
        }
      : null;
  }
  return null;
}

async function alerter(id: string, jour: string, pourquoi: string, maintenant: Date) {
  await alerteInterne({
    jobId: `challenge-publication-programmee-${id}-${jour}`,
    code: "challenge_publication_programmee_refusee",
    titre: "Challenge : la publication programmée n'a pas eu lieu",
    message: `${pourquoi} Rien n'est publié. Ouvrez le calendrier des challenges.`,
    cibleType: "challenge_apporteur",
    cibleId: id,
    chemin: "apporteurs/challenges/calendrier",
    maintenant,
  });
}

/** Le compte qui a programmé a-t-il ENCORE le droit de publier ? */
async function auteurEncoreHabilite(id: string): Promise<boolean> {
  const a = await prisma.adminUser.findFirst({
    where: { id, status: "active" },
    select: { role: true },
  });
  return peutEngager(a?.role, "publier_challenge");
}

const ESSAIS = 3;

/** Un conflit d'écriture (P2034) est rejoué : le passage n'a lieu qu'une fois ce jour-là. */
async function publierAvecReprise(
  ...a: Parameters<typeof publierChallenge>
): ReturnType<typeof publierChallenge> {
  for (let essai = 1; ; essai += 1) {
    try {
      return await publierChallenge(...a);
    } catch (err) {
      if ((err as { code?: string }).code !== "P2034" || essai >= ESSAIS) throw err;
    }
  }
}

/** Déjà publié, ou programmation annulée au même instant : il n'y a rien à signaler. */
async function plusRienADire(id: string): Promise<boolean> {
  try {
    const c = await prisma.challengeApporteur.findUnique({ where: { id } });
    return c?.statut === "publie" || c?.publicationProgrammeeLe === null;
  } catch {
    return false;
  }
}

/** L'étape du passage quotidien. Rend le nombre de challenges publiés. */
export async function etapePublicationProgrammee(maintenant: Date): Promise<number> {
  // Programme à niveaux éteint : la page d'annulation n'existe plus, donc rien ne se publie.
  if (!publicationProgrammeeActive() || !challengesPaliersActifs()) return 0;
  const aujourdhui = jourParisDe(maintenant);
  const prevus = await prisma.challengeApporteur.findMany({
    where: { statut: "brouillon", publicationProgrammeeLe: { not: null } },
    orderBy: { publicationProgrammeeLe: "asc" },
  });
  let publies = 0;
  for (const c of prevus) {
    const jour = jourParisDe(c.publicationProgrammeeLe!);
    if (aujourdhui < jour) continue;
    try {
      // L'accord nomme une date : passée, elle n'autorise plus rien.
      if (aujourdhui > jour) {
        await alerter(c.id, jour, "La date prévue est passée.", maintenant);
        continue;
      }
      const accord =
        c.programmeePar && c.programmeeEmpreinte
          ? await lireAccord(c.id, jour, c.programmeeEmpreinte)
          : null;
      if (!accord) {
        await alerter(c.id, jour, "Aucun accord enregistré pour cette date.", maintenant);
        continue;
      }
      if ((await empreinteProgrammee(c)) !== c.programmeeEmpreinte) {
        await alerter(c.id, jour, "Le challenge a changé depuis l'accord.", maintenant);
        continue;
      }
      if (c.suspenduLe) {
        await alerter(c.id, jour, "Le challenge est suspendu.", maintenant);
        continue;
      }
      if (!(await auteurEncoreHabilite(c.programmeePar!))) {
        await alerter(c.id, jour, "Le compte qui a programmé n'a plus ce droit.", maintenant);
        continue;
      }
      const r = await publierAvecReprise(c.id, c.programmeePar!, c.majAt.toISOString(), {
        aujourdhui,
        confirmeDejaCommence: accord.dejaCommence,
        confirmeAffiche: accord.cartes,
        annoncer: accord.annoncer,
      });
      if (!r.ok) {
        if (await plusRienADire(c.id)) continue;
        await alerter(c.id, jour, r.message, maintenant);
        continue;
      }
      publies += 1;
      await prisma.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: c.id,
          apres: { statut: "publie", programmee: jour },
          auteur: c.programmeePar,
          motif: "publication programmée",
        },
      });
    } catch (err) {
      console.error("[challenge] publication programmée en échec :", nomErreurNeutre(err));
      if (await plusRienADire(c.id)) continue;
      await alerter(c.id, jour, "La publication a échoué.", maintenant);
    }
  }
  if (publies > 0) await rafraichirPagePubliqueChallenges();
  return publies;
}
