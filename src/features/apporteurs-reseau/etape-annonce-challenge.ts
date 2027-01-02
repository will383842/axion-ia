/**
 * Challenges d'apporteurs — l'ÉTAPE du worker qui envoie l'annonce d'un challenge (fiche A3).
 *
 * Appelée par le passage quotidien (worker), hors de Next : aucun import qui tire le module réservé au serveur. ÉTEINTE tant que
 * `APPORTEUR_CHALLENGES_ANNONCE_ENABLED` ne vaut pas exactement « true » (seule la veille de l'équipe tourne alors). Le site DÉCIDE (colonne
 * `annonce_decision`), le worker ENVOIE : seul un challenge publié dont la décision est `a_envoyer` est
 * lu. Une décision vide (tout challenge d'avant la fonction) n'envoie jamais rien.
 *
 * Une seule fois par personne, trois barrières : la ligne `challenges_annonces`, la clé du journal
 * d'e-mails, la vague fermée (`envoyee`). Aucune relance : aucune branche ne renvoie à une personne déjà
 * traitée. Ce fichier est l'UNIQUE émetteur du gabarit.
 *
 * Challenge réservé à ceux qui ont fini « Premiers pas » : seul qui y a une période reçoit l'annonce, même si
 * elle s'ouvre plus tard, et la règle citée porte SES dates.
 *
 * Plusieurs challenges dus en même temps : une personne reçoit AU PLUS UNE annonce par jour (de Paris). Le
 * challenge dû le plus tôt passe d'abord ; les autres attendent un passage suivant, sans rien perdre.
 */
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";

import { alerteInterne } from "./alerte-interne";
import { estDossierEssaiParIdentite } from "./dossier-essai";
import {
  annonceDansSaFenetre,
  fenetreIndividuelle,
  jourAnnonce,
  jourEnLettres,
  jourParisDe,
  reglesFenetreDe,
  type ProduitChallenge,
  type ReglesFenetre,
} from "./challenge-regles";
import { chargerReferences } from "./challenge-periode-personne";
import { phrasesDeLEncart, reglementDitNonCumul } from "./challenge-encart";
import { formulesInterdites } from "./challenge-textes-interdits";
import { dejaEnvoye } from "./commissions";
import { accordAffiche } from "./accord-affiche";
import { lireNiveauxMontres } from "./challenge-niveaux";
import { envoyer } from "./envois";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { urlDossier } from "./jeton";
import { idsRetires } from "./retrait";
import { signalerErreurReseau } from "./signaler";

/** Destinataires traités par passage (le plafond du site est de 40 e-mails par heure, voir l'étalement). */
export const PLAFOND_ANNONCES_PAR_PASSAGE = 30;
/** Écart entre deux envois : 30 par heure, 10 restent pour le reste du site. */
export const ECART_ENTRE_ENVOIS_MS = 120_000;

const GABARIT = "apporteur-challenge-annonce";

const codePrisma = (err: unknown): unknown =>
  err && typeof err === "object" ? (err as { code?: unknown }).code : undefined;
/** Table (P2021) ou colonne (P2022) absente : la migration n'est pas encore passée. */
const migrationAbsente = (err: unknown): boolean =>
  codePrisma(err) === "P2021" || codePrisma(err) === "P2022";

const jourDe = (d: Date | string): string =>
  typeof d === "string" ? d : d.toISOString().slice(0, 10);

export interface ChallengeAAnnoncer {
  id: string;
  titre: string;
  debutLe: Date | string;
  finLe: Date | string;
  paiementJusquAu?: Date | string | null;
  produit: string;
  seuil: number;
  primeHtCents: number;
  /** Absent : la clause de non-cumul n'est pas dite. */
  reglement?: string;
  annonceDecideeAt: Date | null;
  version?: number | null;
  niveau?: string | null;
  /** Réservé : le démarrage de référence. Absent : il est relu en base par le compteur. */
  reserveApresId?: string | null;
  accrocheEmail?: string | null;
}

interface Destinataire {
  id: string;
  prenom: string;
  email: string;
  versionLien: number;
  /** Premier jour de SA période (le premier jour du challenge, sauf s'il est réservé). */
  debutLe: string;
}

const RESERVE = "Il est réservé aux apporteurs qui ont fini Premiers pas.";
const ouvertureDite = (jour: string): string =>
  `Il s'ouvre pour vous le ${jourEnLettres(jour, true).replace(/^1er /, "1ᵉʳ ")}.`;

/** La période de chacun sur un réservé ; `null` : référence absente ou illisible, personne n'est servi. */
async function periodesDuReserve(c: ChallengeAAnnoncer, apresId: string) {
  const [lu] = await chargerReferences([{ reserveApresId: apresId }]);
  const reference: ReglesFenetre | null = lu!.reserveApres;
  if (!reference) return null;
  const regles = reglesFenetreDe({
    debutLe: new Date(`${jourDe(c.debutLe)}T00:00:00.000Z`),
    finLe: new Date(`${jourDe(c.finLe)}T00:00:00.000Z`),
    paiementJusquAu: c.paiementJusquAu
      ? new Date(`${jourDe(c.paiementJusquAu)}T00:00:00.000Z`)
      : null,
    reserveApresId: apresId,
    reserveApres: reference,
  });
  return (signeLe: string) => fenetreIndividuelle(regles, signeLe);
}

/** `null` : niveaux illisibles ou règle propre à chacun, l'annonce est retenue. */
async function regleDe(
  c: ChallengeAAnnoncer,
  /** Le premier jour de la personne. */
  debutLe: string = jourDe(c.debutLe),
): Promise<{ principale: string; rassurance: string } | null> {
  const niveaux = await lireNiveauxMontres(c);
  if (niveaux === "a_taire") return null;
  return phrasesDeLEncart({
    ...(niveaux ? { niveaux } : {}),
    produit: c.produit as ProduitChallenge,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    debutLe,
    finLe: jourDe(c.finLe),
    paiementJusquAu: c.paiementJusquAu ? jourDe(c.paiementJusquAu) : null,
    nonCumulAuReglement: reglementDitNonCumul(c.reglement),
  });
}

/**
 * Les personnes à qui l'annonce est due (plan § 3.2), triées par identifiant, SANS celles qui ont déjà une
 * ligne pour ce challenge. Contrat en cours, signé avant le jour d'annonce, non retiré, fiche non effacée,
 * entreprise non fermée ni introuvable, pas le dossier d'essai, pas opposé à l'animation du réseau.
 */
export async function destinatairesDe(
  c: ChallengeAAnnoncer & { annonceDecideeAt: Date },
  illisibles: string[] = [],
): Promise<Destinataire[]> {
  const jour = jourAnnonce({
    debutLe: jourDe(c.debutLe),
    finLe: jourDe(c.finLe),
    annonceDecideeAt: c.annonceDecideeAt,
  });
  const lus = (await prisma.apporteurReseau.findMany({
    where: { statut: "signe", signeParSocieteAt: { not: null }, resilieAt: null, effaceLe: null },
    orderBy: { id: "asc" },
    select: {
      id: true,
      statut: true,
      prenom: true,
      nom: true,
      email: true,
      noteInterne: true,
      siren: true,
      signeParSocieteAt: true,
      resilieAt: true,
      effaceLe: true,
      versionLien: true,
    },
  })) as Array<{
    id: string;
    statut: string;
    prenom: string;
    nom: string;
    email: string;
    noteInterne: string | null;
    siren: string | null;
    signeParSocieteAt: Date | null;
    resilieAt: Date | null;
    effaceLe: Date | null;
    versionLien: number;
  }>;
  const retires = await idsRetires();
  const periodeDe = c.reserveApresId ? await periodesDuReserve(c, c.reserveApresId) : undefined;
  let exclus = new Set<string>();
  try {
    const registre = await prisma.apporteurControleRegistre.findMany({
      where: { apporteurId: { in: lus.map((a) => a.id) }, etat: { not: "active" } },
      select: { apporteurId: true, etat: true },
    });
    exclus = new Set(registre.filter((r) => r.etat !== "active").map((r) => r.apporteurId));
  } catch (err) {
    // Jamais contrôlée : la table peut manquer ; aucune ligne = l'entreprise reçoit l'annonce.
    if (!migrationAbsente(err)) throw err;
  }
  // Opposition « réseau » reçue du CRM. Table pas encore migrée : personne n'est opposé.
  let opposes = new Set<string>();
  try {
    const lignes = await prisma.apporteurReseauOpposition.findMany({
      where: { apporteurId: { in: lus.map((a) => a.id) } },
      select: { apporteurId: true },
    });
    opposes = new Set(lignes.map((l) => l.apporteurId));
  } catch (err) {
    if (!migrationAbsente(err)) throw err;
  }
  const traites = new Set(
    (
      await prisma.challengeAnnonce.findMany({
        where: { challengeId: c.id },
        select: { apporteurId: true },
      })
    ).map((l) => l.apporteurId),
  );
  // Déchiffre une seule fois : renvoie les valeurs en clair, ou null si la fiche est illisible.
  const lire = (a: {
    id: string;
    prenom: string;
    nom: string;
    email: string;
  }): { prenom: string | null; nom: string | null; email: string | null } | null => {
    try {
      return { prenom: decryptPii(a.prenom), nom: decryptPii(a.nom), email: decryptPii(a.email) };
    } catch {
      illisibles.push(a.id);
      return null;
    }
  };
  const retenus: Destinataire[] = [];
  for (const a of lus) {
    if (
      traites.has(a.id) ||
      a.statut !== "signe" ||
      a.signeParSocieteAt === null ||
      jourParisDe(a.signeParSocieteAt) >= jour ||
      a.resilieAt !== null ||
      a.effaceLe !== null ||
      retires.has(a.id) ||
      exclus.has(a.id) ||
      opposes.has(a.id)
    )
      continue;
    // Réservé : seulement qui a une période, même si elle s'ouvre plus tard.
    const periode =
      periodeDe === undefined ? null : (periodeDe?.(jourParisDe(a.signeParSocieteAt)) ?? null);
    if (periodeDe !== undefined && !periode) continue;
    const debutLe = periode?.debutLe ?? jourDe(c.debutLe);
    const clair = lire(a);
    if (!clair) continue;
    if (
      estDossierEssaiParIdentite({
        siren: a.siren,
        nomClair: clair.nom,
        emailClair: clair.email,
        noteInterne: a.noteInterne,
      })
    )
      continue;
    retenus.push({
      id: a.id,
      prenom: clair.prenom ?? "",
      email: clair.email ?? "",
      versionLien: a.versionLien,
      debutLe,
    });
  }
  return retenus;
}

/** Combien de personnes recevraient l'annonce de ce challenge maintenant (pour la fiche de la console, A5). */
export async function compterDestinataires(
  c: ChallengeAAnnoncer,
  maintenant: Date,
): Promise<number> {
  const reserveApresId =
    c.reserveApresId !== undefined
      ? c.reserveApresId
      : ((
          await prisma.challengeApporteur.findUnique({
            where: { id: c.id },
            select: { reserveApresId: true },
          })
        )?.reserveApresId ?? null);
  return (
    await destinatairesDe({
      ...c,
      reserveApresId,
      annonceDecideeAt: c.annonceDecideeAt ?? maintenant,
    })
  ).length;
}

const ISSUE: Record<string, string> = {
  envoye: "envoye",
  "en-validation": "en_validation",
  retenu: "retenu",
  "fiche-retiree": "fiche_retiree",
};

/** Personnes à qui une annonce a déjà été adressée aujourd'hui (jour de Paris), tous challenges confondus. */
async function servisAujourdhui(maintenant: Date): Promise<Set<string>> {
  const aujourdhui = jourParisDe(maintenant);
  const recentes = await prisma.challengeAnnonce.findMany({
    where: { creeAt: { gte: new Date(maintenant.getTime() - 48 * 3_600_000) } },
    select: { apporteurId: true, creeAt: true },
  });
  return new Set(
    recentes.filter((l) => jourParisDe(l.creeAt) === aujourdhui).map((l) => l.apporteurId),
  );
}

/**
 * Jours (de Paris), depuis le jour d'annonce, où un AUTRE challenge a servi quelqu'un : autant de jours où
 * celui-ci a pu attendre son tour. Ils s'ajoutent à la grâce : attendre n'est pas expirer.
 */
async function joursDAttente(challengeId: string, jour: string): Promise<number> {
  const lignes = await prisma.challengeAnnonce.findMany({
    where: { creeAt: { gte: new Date(`${jour}T00:00:00Z`) } },
    select: { challengeId: true, creeAt: true },
  });
  return new Set(
    lignes.filter((l) => l.challengeId !== challengeId).map((l) => jourParisDe(l.creeAt)),
  ).size;
}

async function ecrireLigne(
  challengeId: string,
  apporteurId: string,
  issue: string,
  creeAt: Date,
): Promise<void> {
  try {
    await prisma.challengeAnnonce.create({ data: { challengeId, apporteurId, issue, creeAt } });
  } catch (err) {
    // Clé déjà posée (passage concurrent) : la personne est traitée, rien d'autre à faire.
    if (codePrisma(err) !== "P2002") throw err;
  }
}

export async function etapeAnnonceChallenge(maintenant: Date): Promise<void> {
  // Éteinte : rien n'est envoyé, mais la veille part : c'est l'oubli qu'elle doit signaler.
  if (!challengesAnnonceActifs()) return veiller(maintenant);
  try {
    await envoyerLesAnnonces(maintenant);
  } finally {
    await veiller(maintenant);
  }
}

/** La veille de l'équipe, après l'envoi : son échec n'empêche ni ne défait rien. */
async function veiller(maintenant: Date): Promise<void> {
  try {
    const { etapeVeilleAnnonce } = await import("./challenge-alerte-annonce");
    await etapeVeilleAnnonce(maintenant);
  } catch (err) {
    signalerErreurReseau("veille de l'annonce", err);
  }
}

async function envoyerLesAnnonces(maintenant: Date): Promise<void> {
  let challenges: Array<ChallengeAAnnoncer & { statut: string; reglement: string }>;
  try {
    challenges = (await prisma.challengeApporteur.findMany({
      where: { statut: "publie", annonceDecision: "a_envoyer", suspenduLe: null },
      orderBy: { id: "asc" },
    })) as unknown as typeof challenges;
  } catch (err) {
    if (migrationAbsente(err)) return;
    throw err;
  }
  if (challenges.length === 0) return;
  const aujourdhui = jourParisDe(maintenant);
  // Le dû le plus ancien d'abord (puis le premier à commencer) : aucun challenge n'attend indéfiniment.
  const rang = (c: (typeof challenges)[number]): string => {
    const debutLe = jourDe(c.debutLe);
    const du = c.annonceDecideeAt
      ? jourAnnonce({ debutLe, finLe: jourDe(c.finLe), annonceDecideeAt: c.annonceDecideeAt })
      : "";
    return `${du} ${debutLe}`;
  };
  challenges.sort((a, b) => rang(a).localeCompare(rang(b)));
  // Compté sur tout le passage : l'étalement des envois ne repart pas de zéro à chaque challenge.
  let envoyes = 0;
  for (const c of challenges) {
    const decideeAt = c.annonceDecideeAt;
    if (!decideeAt) continue;
    const debutLe = jourDe(c.debutLe);
    const jour = jourAnnonce({ debutLe, finLe: jourDe(c.finLe), annonceDecideeAt: decideeAt });
    if (aujourdhui < jour) continue;
    // Une vague ENTAMÉE (au moins une ligne) perd la grâce des trois jours : elle continue, 30 par passage
    // quotidien, jusqu'à ce que tout le monde soit servi. Mais la borne de fin du challenge reste absolue.
    const dejaEntamee =
      (
        await prisma.challengeAnnonce.findMany({
          where: { challengeId: c.id },
          select: { apporteurId: true },
          take: 1,
        })
      ).length > 0;
    const finLe = jourDe(c.finLe);
    if (dejaEntamee && aujourdhui > finLe) {
      // Challenge terminé en cours de vague : rien n'est plus envoyé, la vague est fermée.
      const restants = (await destinatairesDe({ ...c, annonceDecideeAt: decideeAt })).length;
      const r = await prisma.challengeApporteur.updateMany({
        where: { id: c.id, annonceDecision: "a_envoyer" },
        data: { annonceDecision: "envoyee", annonceTermineeAt: maintenant },
      });
      if (r.count > 0 && restants > 0)
        await alerteInterne({
          jobId: `challenge-annonce-terminee-${c.id}-${aujourdhui}`,
          code: "challenge_annonce_terminee_non_servie",
          titre: "Annonce d'un challenge : challenge terminé en cours d'envoi",
          message: `${restants} personnes non informées, challenge terminé.`,
          cibleType: "ChallengeApporteur",
          cibleId: c.id,
          maintenant,
        });
      continue;
    }
    if (
      !dejaEntamee &&
      !annonceDansSaFenetre({ debutLe, finLe, annonceDecideeAt: decideeAt }, aujourdhui) &&
      !annonceDansSaFenetre(
        { debutLe, finLe, annonceDecideeAt: decideeAt },
        aujourdhui,
        await joursDAttente(c.id, jour),
      )
    ) {
      const r = await prisma.challengeApporteur.updateMany({
        where: { id: c.id, annonceDecision: "a_envoyer" },
        data: { annonceDecision: "expiree" },
      });
      if (r.count > 0)
        await alerteInterne({
          jobId: `challenge-annonce-expiree-${c.id}`,
          code: "challenge_annonce_expiree",
          titre: "Annonce d'un challenge expirée",
          message:
            "L'annonce n'est pas partie dans sa fenêtre (le jour d'annonce et les trois jours suivants). Rien n'a été envoyé. Un envoi tardif en masse redevient un geste humain.",
          cibleType: "ChallengeApporteur",
          cibleId: c.id,
          maintenant,
        });
      continue;
    }
    if (c.reserveApresId && !(await periodesDuReserve(c, c.reserveApresId))) {
      // Référence illisible : la vague ne se ferme pas sur zéro destinataire.
      await alerteInterne({
        jobId: `challenge-annonce-reference-${c.id}-${aujourdhui}`,
        code: "challenge_annonce_reference",
        titre: "Annonce d'un challenge retenue : « Premiers pas » introuvable",
        message:
          "Ce challenge est réservé, et « Premiers pas » ne se lit pas. Aucun e-mail n'est parti pour ce challenge.",
        cibleType: "ChallengeApporteur",
        cibleId: c.id,
        maintenant,
      });
      continue;
    }
    const accroche = c.accrocheEmail?.trim() ?? "";
    const regle = await regleDe(c);
    if (!regle) {
      await alerteInterne({
        jobId: `challenge-annonce-niveaux-${c.id}-${aujourdhui}`,
        code: "challenge_annonce_niveaux",
        titre: "Annonce d'un challenge retenue : niveaux",
        message:
          "Les niveaux de ce challenge sont absents ou incohérents, ou sa période est propre à chacun. Aucun e-mail n'est parti pour ce challenge.",
        cibleType: "ChallengeApporteur",
        cibleId: c.id,
        maintenant,
      });
      continue;
    }
    if (
      [c.titre, regle.principale, regle.rassurance, accroche].some(
        (t) => formulesInterdites(t).length > 0,
      )
    ) {
      await alerteInterne({
        jobId: `challenge-annonce-texte-refuse-${c.id}`,
        code: "challenge_annonce_texte_refuse",
        titre: "Annonce d'un challenge retenue : texte refusé",
        message:
          "Le titre, la règle ou l'accroche contient une formule de pression ou interdite. Aucun e-mail n'est parti pour ce challenge.",
        cibleType: "ChallengeApporteur",
        cibleId: c.id,
        maintenant,
      });
      continue;
    }

    const illisibles: string[] = [];
    const aTraiter = await destinatairesDe({ ...c, annonceDecideeAt: decideeAt }, illisibles);
    if (illisibles.length > 0)
      await alerteInterne({
        jobId: `challenge-annonce-illisibles-${c.id}-${aujourdhui}`,
        code: "challenge_annonce_fiche_illisible",
        titre: "Annonce d'un challenge : fiche illisible exclue",
        message: `${illisibles.length} fiche(s) au chiffrement illisible ont été exclues de l'annonce. À vérifier dans la console ; aucune donnée n'est journalisée.`,
        cibleType: "ChallengeApporteur",
        cibleId: c.id,
        maintenant,
      });
    // Relu pour chaque challenge, APRÈS ses lignes : un passage concurrent a pu servir quelqu'un entre-temps.
    const servis = await servisAujourdhui(maintenant);
    const disponibles = aTraiter.filter((a) => !servis.has(a.id));
    const lot = disponibles.slice(0, PLAFOND_ANNONCES_PAR_PASSAGE);
    if (disponibles.length > lot.length)
      await alerteInterne({
        jobId: `challenge-annonce-plafond-${c.id}-${aujourdhui}`,
        code: "challenge_annonce_plafond",
        titre: "Annonce d'un challenge : suite au prochain passage",
        message: `Plus de ${PLAFOND_ANNONCES_PAR_PASSAGE} personnes à informer : le reste part au passage suivant, une seule fois par personne.`,
        cibleType: "ChallengeApporteur",
        cibleId: c.id,
        maintenant,
      });

    const compteurs: Record<string, number> = {};
    let indisponibles = 0;
    // Une règle par premier jour : la même pour tous ceux qui commencent ce jour-là.
    const regles = new Map([[jourDe(c.debutLe), regle]]);
    for (const a of lot) {
      // Suspendu pendant la vague : plus rien ne part.
      const encore = await prisma.challengeApporteur.findUnique({
        where: { id: c.id },
        select: { suspenduLe: true },
      });
      if (encore?.suspenduLe) break;
      const jobId = `apporteur-challenge-annonce-${c.id}-${a.id}`;
      let issue: string;
      if (await dejaEnvoye(jobId)) {
        issue = "deja_au_journal";
      } else {
        const lien = urlDossier(a.id, a.versionLien);
        const sienne = regles.get(a.debutLe) ?? (await regleDe(c, a.debutLe));
        // Les niveaux ont été lus juste avant : un échec ici est traité comme une indisponibilité.
        if (!sienne) {
          indisponibles += 1;
          continue;
        }
        regles.set(a.debutLe, sienne);
        const resultat = await envoyer({
          gabarit: GABARIT,
          destinataire: a.email,
          entityType: "ApporteurReseau",
          entityId: a.id,
          jobId,
          delaiMs: envoyes * ECART_ENTRE_ENVOIS_MS,
          payload: {
            prenom: a.prenom,
            titre: c.titre,
            regle: sienne.principale,
            rassurance: sienne.rassurance,
            ...(accroche ? { accroche } : {}),
            ...(a.debutLe !== jourDe(c.debutLe) ? { periode: ouvertureDite(a.debutLe) } : {}),
            ...(c.reserveApresId ? { reserve: RESERVE } : {}),
            ...(accordAffiche(c.reglement).acceptationRequise ? { accordDemande: true } : {}),
            gabaritRepli: "apporteur-lien-espace",
            ...(lien ? { lien } : {}),
            origine: "console",
          },
        });
        if (resultat === "indisponible") {
          indisponibles += 1;
          continue;
        }
        issue = ISSUE[resultat] ?? "envoye";
        envoyes += 1;
      }
      await ecrireLigne(c.id, a.id, issue, maintenant);
      compteurs[issue] = (compteurs[issue] ?? 0) + 1;
    }

    if (aTraiter.length === lot.length && indisponibles === 0)
      await prisma.challengeApporteur.updateMany({
        where: { id: c.id, annonceDecision: "a_envoyer" },
        data: { annonceDecision: "envoyee", annonceTermineeAt: maintenant },
      });
    // Identifiant du challenge et compteurs seulement : jamais d'adresse ni de prénom.
    console.warn(
      `[reseau-apporteurs] annonce du challenge ${c.id} : ${JSON.stringify(compteurs)}, indisponibles ${indisponibles}`,
    );
  }
}
