/**
 * [DEM-1e] Lecture des demandes d'UNE personne pour son espace. Ne lit que ce qu'elle a reçu par
 * e-mail (`transmiseAt` posé) : les demandes dont elle n'a pas été informée n'apparaissent jamais.
 * Aucun calcul de durée sur la personne : les dates sont rendues telles quelles à `etatRappel`.
 */
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { demandeTerminee } from "@/lib/equipe/demande-terminee";
import type { MotifReprise } from "@/lib/equipe/etat-rappel";
import {
  coordonneesMasquees,
  ISSUE_OFFRE_ACCEPTEE_LECTURE,
  REGIME_APPEL_LECTURE,
  REGIME_OFFRE_LECTURE,
} from "@/lib/equipe/masque-coordonnees";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { avenantAppelFini } from "@/server/equipe/demandes/avenant-appel-fini";
import { libelleLimite } from "@/server/equipe/demandes/garde-libelles";
import { soumissionsDeTest } from "@/server/equipe/demandes/garde-test";
import { JOB_ID_DEMANDE_VIA_PAGE } from "@/server/equipe/demandes/reprise";

import {
  besoinDepuisDetails,
  construireAppel,
  faitsDepuisEntreprise,
} from "./appel/construire-appel";
import { NATURES_JOURNAL, type FaitsAppel } from "./appel/contrat-appel";
import { journalParDemande, type JournalDemande } from "./appel/journal-appel";

import type { AccueilDemandes, DemandeEspace } from "./types";

const MAX = 50;

/**
 * Verdict n° 2 (B3), avenant [X].18 (b) : nom, e-mail, téléphone et message du client d'une demande sous régime ne sortent
 * QU'APRÈS la preuve de la prise (garde : acceptation ; appel : appel pris). Le masque est posé ICI, à la lecture, donc il
 * tient interrupteur éteint comme en cas d'erreur de `lireGarde`. Un régime INCONNU est toujours masqué. La règle est la
 * fonction unique `coordonneesMasquees` (`src/lib/equipe/masque-coordonnees.ts`), aussi appelée par l'export.
 */
export { coordonneesMasquees, REGIME_OFFRE_LECTURE, ISSUE_OFFRE_ACCEPTEE_LECTURE };

function chaine(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

type LigneAppelLue = {
  id: string;
  submissionId: string;
  siren: string | null;
  siretOrigine: string | null;
};

/**
 * Pages en pause parmi celles des demandes lues : UNE requête. Même règle que `lireInformation` : aucune ligne ou table
 * absente = active ; toute autre erreur = pause (jamais de coordonnées dans le doute).
 */
export async function lirePausesAppel(
  lignes: Array<{ memberId: string | null }>,
): Promise<Set<string> | "toutes"> {
  const ids = [...new Set(lignes.map((l) => l.memberId).filter((m): m is string => m !== null))];
  if (ids.length === 0) return new Set();
  try {
    const rows = await prisma.teamMemberReglage.findMany({
      where: { memberId: { in: ids }, information: "pause" },
      select: { memberId: true },
    });
    return new Set(rows.map((r) => r.memberId));
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    return code === "P2021" || code === "P2022" ? new Set() : "toutes";
  }
}

type LigneReservation = {
  id: string;
  presentationId: string | null;
  appelContactId: string | null;
};

/**
 * Fin réelle de la réservation après un contact noté : la ligne de réservation de la présentation liée à la demande, lue en
 * UN lot pour toutes les demandes (jamais une requête par carte). Seule la présentation de cet apporteur compte, et seulement
 * une réservation encore vivante. Rien de lisible, ou erreur de lecture : table vide, la carte garde son texte prudent.
 */
async function lireReservationsAppel(
  lignes: LigneReservation[],
  apporteurId: string,
  maintenant: Date,
): Promise<Map<string, Date>> {
  const fins = new Map<string, Date>();
  const candidates = lignes.filter((l) => l.appelContactId !== null && l.presentationId !== null);
  if (candidates.length === 0) return fins;
  try {
    const ids = [...new Set(candidates.map((l) => l.presentationId as string))];
    const [siennes, reservations] = await Promise.all([
      prisma.presentationEntreprise.findMany({
        where: { id: { in: ids }, apporteurId, statut: { in: ["reservee", "confirmee"] } },
        select: { id: true },
      }),
      prisma.presentationReservation.findMany({
        where: { presentationId: { in: ids }, echueAt: null },
        select: { presentationId: true, reserveeJusquAt: true },
      }),
    ]);
    const ok = new Set(siennes.map((p) => p.id));
    const parPresentation = new Map<string, Date>();
    for (const r of reservations) {
      if (ok.has(r.presentationId) && r.reserveeJusquAt.getTime() > maintenant.getTime())
        parPresentation.set(r.presentationId, r.reserveeJusquAt);
    }
    for (const l of candidates) {
      const fin = parPresentation.get(l.presentationId as string);
      if (fin) fins.set(l.id, fin);
    }
    return fins;
  } catch {
    return new Map();
  }
}

/** Faits d'avant la prise (secteur, taille, département), par le SIREN. Doute ou erreur : aucun fait, jamais d'exception. */
async function lireFaitsAppel(lignes: LigneAppelLue[]): Promise<Map<string, FaitsAppel>> {
  const faits = new Map<string, FaitsAppel>();
  const candidates = lignes.filter(
    (l) =>
      (l.siretOrigine === "suggestion" || l.siretOrigine === "equipe") &&
      l.siren !== null &&
      /^\d{9}$/.test(l.siren),
  );
  if (candidates.length === 0) return faits;
  try {
    const entreprises = await prisma.prospectionCompany.findMany({
      where: { siren: { in: [...new Set(candidates.map((l) => l.siren as string))] } },
      select: {
        siren: true,
        secteur: true,
        taille: true,
        departement: true,
        statutDiffusion: true,
        oppositionProspectionRNE: true,
        optOut: true,
      },
    });
    const parSiren = new Map(entreprises.map((e) => [e.siren, e]));
    for (const l of candidates) {
      const f = faitsDepuisEntreprise(l.siretOrigine, parSiren.get(l.siren as string) ?? null);
      if (f) faits.set(l.id, f);
    }
  } catch {
    faits.clear();
  }
  return faits;
}

/**
 * Sujet choisi par le client (`details.unifiedType`, valeur fermée), pour les demandes pas encore prises : UNE requête.
 * Seule cette valeur sort de `details` (`besoinDepuisDetails`) : jamais le message ni un autre champ. Le besoin vient du
 * client : il ne dépend ni de l'origine du SIRET ni des faits de l'entreprise. Erreur de lecture : aucun besoin.
 */
async function lireBesoinsAppel(
  lignes: Array<{ id: string; submissionId: string; appelPrisAt: Date | null }>,
): Promise<Map<string, string>> {
  const besoins = new Map<string, string>();
  const candidates = lignes.filter((l) => l.appelPrisAt === null);
  if (candidates.length === 0) return besoins;
  try {
    const rows = await prisma.submission.findMany({
      where: { id: { in: [...new Set(candidates.map((l) => l.submissionId))] } },
      select: { id: true, details: true },
    });
    const parSubmission = new Map(rows.map((r) => [r.id, besoinDepuisDetails(r.details)]));
    for (const l of candidates) {
      const b = parSubmission.get(l.submissionId) ?? null;
      if (b) besoins.set(l.id, b);
    }
  } catch {
    besoins.clear();
  }
  return besoins;
}

/** Soumissions qui ressemblent à un essai (aucun client réel). Erreur : aucune. */
async function lireTestsAppel(lignes: LigneAppelLue[]): Promise<Set<string>> {
  if (lignes.length === 0) return new Set();
  try {
    return await soumissionsDeTest(
      prisma,
      lignes.map((l) => l.submissionId),
    );
  } catch {
    return new Set();
  }
}

/**
 * Journal des déclarations d'appel : UNE requête pour toutes les demandes lues. Les lignes remplacées ou écartées par le
 * contrôle ne comptent pas (`journalParDemande`). Erreur de lecture : table vide, la page ne casse pas.
 */
async function lireJournalAppel(lignes: LigneAppelLue[]): Promise<Map<string, JournalDemande>> {
  if (lignes.length === 0) return new Map();
  try {
    const rows = await prisma.teamMemberDemandeAppel.findMany({
      where: { demandeId: { in: lignes.map((l) => l.id) }, nature: { in: [...NATURES_JOURNAL] } },
      // Plus récent d'abord : si le plafond est atteint, ce sont les plus anciennes lignes qui sautent, jamais les récentes.
      // `journalParDemande` ne dépend pas de l'ordre (il prend le minimum de `faitAt`) : l'affichage ne change pas.
      orderBy: { faitAt: "desc" },
      take: 1000,
      select: {
        id: true,
        demandeId: true,
        nature: true,
        faitAt: true,
        remplaceId: true,
        controle: true,
      },
    });
    return journalParDemande(rows);
  } catch {
    return new Map();
  }
}

/**
 * Fin de l'avenant d'appel ou du contrat, pour masquer « Je prends » (le serveur refuse de toute façon la prise, sous
 * verrou). Une lecture en échec laisse la carte comme elle est : la décision reste celle du serveur.
 */
export async function avenantAppelFiniLecture(
  apporteurId: string,
  maintenant: Date,
): Promise<boolean> {
  try {
    return await avenantAppelFini(apporteurId, maintenant, prisma);
  } catch {
    return false;
  }
}

export async function fenetreRappelAllumee(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel);
  } catch {
    return false;
  }
}

/**
 * Offres de priorité ouvertes pour cette personne (même définition que le rappel du passage planifié : régime posé,
 * promesse client posée, ni acceptée ni caduque, heure limite à venir). Indépendant de l'interrupteur de la fenêtre,
 * volontairement : une offre déjà posée reste prenable jusqu'à son heure limite, même interrupteurs éteints, donc la
 * lecture a lieu à CHAQUE affichage de l'accueil (une requête de plus, résultat vide si aucune offre n'est posée).
 * Doute ou erreur : aucune offre, jamais d'exception.
 */
async function lireOffresEnCours(
  apporteurId: string,
  maintenant: Date,
): Promise<{ offresEnCours: number; offreLimite: string | null }> {
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: {
        apporteurId,
        regime: REGIME_OFFRE_LECTURE,
        promesseClientAt: { not: null },
        rappelPersonneAt: null,
        repriseAt: null,
        gardeJusquAt: { gt: maintenant },
      },
      orderBy: { gardeJusquAt: "asc" },
      take: MAX,
      select: { gardeJusquAt: true },
    });
    const premiere = lignes[0]?.gardeJusquAt ?? null;
    return {
      offresEnCours: lignes.length,
      offreLimite: premiere ? libelleLimite(premiere, maintenant) : null,
    };
  } catch {
    return { offresEnCours: 0, offreLimite: null };
  }
}

/** Jamais d'exception pour l'accueil : en cas de doute, ni lien ni encart. */
export async function lireAccueilDemandes(
  apporteurId: string,
  maintenant: Date,
): Promise<AccueilDemandes> {
  const offres = await lireOffresEnCours(apporteurId, maintenant);
  const rien: AccueilDemandes = { lien: false, fenetreOuverte: false, ...offres };
  try {
    if (!(await fenetreRappelAllumee())) return rien;
    const n = await prisma.teamMemberDemande.count({
      where: {
        apporteurId,
        informe: "avec_coordonnees",
        transmiseAt: { not: null },
        fenetreRappelFinAt: { gt: maintenant },
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
      },
    });
    return { lien: true, fenetreOuverte: n > 0, ...offres };
  } catch {
    return rien;
  }
}

export async function lireDemandesPourEspace(
  apporteurId: string,
  maintenant: Date,
): Promise<DemandeEspace[]> {
  const lignes = await prisma.teamMemberDemande.findMany({
    where: { apporteurId, transmiseAt: { not: null } },
    orderBy: { creeAt: "desc" },
    take: MAX,
    select: {
      id: true,
      memberId: true,
      submissionId: true,
      creeAt: true,
      informe: true,
      transmiseAt: true,
      fenetreRappelFinAt: true,
      rappelPersonneAt: true,
      repriseAt: true,
      repriseMotif: true,
      rappelAxionAt: true,
      rappelAxionIssue: true,
      relance1At: true,
      relance2At: true,
      relancesMotif: true,
      calendlyEventId: true,
      issue: true,
      rappelSouhaite: true,
      regime: true,
      rappelPersonneIssue: true,
      appelPrisAt: true,
      appelJusquAt: true,
      appelContactId: true,
      appelEtat: true,
      appelProlongations: true,
      siretOrigine: true,
      siren: true,
      presentationId: true,
      gardeJusquAt: true,
      promesseClientAt: true,
    },
  });
  if (lignes.length === 0) return [];
  const appels = lignes.filter((l) => l.regime === REGIME_APPEL_LECTURE);
  const faitsAppel = await lireFaitsAppel(appels);
  const besoinsAppel = await lireBesoinsAppel(appels);
  const essaisAppel = await lireTestsAppel(appels);
  const journalAppel = await lireJournalAppel(appels);
  const pausesAppel = await lirePausesAppel(appels);
  const reservationsAppel = await lireReservationsAppel(appels, apporteurId, maintenant);
  const offreEteinte =
    appels.length > 0 && (await avenantAppelFiniLecture(apporteurId, maintenant));

  const avec = lignes.filter((l) => l.informe === "avec_coordonnees");
  const submissions = avec.length
    ? await prisma.submission.findMany({
        where: { id: { in: avec.map((l) => l.submissionId) } },
        select: {
          id: true,
          companyName: true,
          contactName: true,
          contactPhone: true,
          contactEmail: true,
          details: true,
        },
      })
    : [];
  const parSubmission = new Map(submissions.map((s) => [s.id, s]));

  // E-mail #7 rebondi pendant une fenêtre encore ouverte : le tour d'Axion-IA.com a déjà commencé.
  // Même lecture que la file et la pastille pour une offre `appel_v4` ouverte (`gardeJusquAt` à venir).
  const ouvertes = avec.filter(
    (l) =>
      l.repriseAt === null &&
      ((l.fenetreRappelFinAt !== null && l.fenetreRappelFinAt.getTime() > maintenant.getTime()) ||
        (l.regime === "appel_v4" &&
          l.gardeJusquAt !== null &&
          l.gardeJusquAt.getTime() > maintenant.getTime())),
  );
  let nonRemis = new Set<string>();
  if (ouvertes.length > 0) {
    try {
      const logs = await prisma.emailLog.findMany({
        where: {
          jobId: { in: ouvertes.map((l) => `${JOB_ID_DEMANDE_VIA_PAGE}${l.id}`) },
          OR: [{ bouncedAt: { not: null } }, { status: { in: ["bounced", "failed"] } }],
        },
        select: { jobId: true },
      });
      nonRemis = new Set(logs.flatMap((x) => (x.jobId ? [x.jobId] : [])));
    } catch {
      nonRemis = new Set();
    }
  }

  // « J'ai essayé, pas de réponse » : le dernier événement par demande (journal), rendu tel quel à la carte.
  const essais = new Map<string, Date>();
  const ouvertesSansAppel = avec.filter(
    (l) => l.rappelPersonneAt === null && l.rappelAxionAt === null,
  );
  if (ouvertesSansAppel.length > 0) {
    try {
      const evenements = await prisma.teamMemberEvent.findMany({
        where: {
          action: "demande.essai_personne",
          memberId: { in: [...new Set(ouvertesSansAppel.map((l) => l.memberId))] },
          // Seulement les demandes lues ici : les essais d'autres demandes ne mangent pas le take.
          OR: ouvertesSansAppel.map((l) => ({
            details: { path: ["demandeId"], equals: l.id },
          })),
        },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: { details: true, createdAt: true },
      });
      for (const e of evenements) {
        const id = (e.details as { demandeId?: unknown } | null)?.demandeId;
        if (typeof id === "string" && !essais.has(id)) essais.set(id, e.createdAt);
      }
    } catch {
      // Pas de note d'essai : la carte reste juste, sans la ligne.
    }
  }

  return lignes.map((l): DemandeEspace => {
    const avecCoordonnees = l.informe === "avec_coordonnees";
    const s = avecCoordonnees ? parSubmission.get(l.submissionId) : undefined;
    const d = (s?.details ?? {}) as Record<string, unknown>;
    // Demande terminée : même calcul que la carte (`etatRappel`). Le masque est posé ICI, côté serveur : la page ne reçoit rien.
    const terminee = demandeTerminee(l, maintenant);
    const preuve = {
      appelPrisAt: l.appelPrisAt,
      appelJusquAt: l.appelJusquAt,
      appelContactId: l.appelContactId,
    };
    const masque = coordonneesMasquees(
      l.regime,
      l.rappelPersonneIssue,
      { ...preuve, repriseAt: l.repriseAt, terminee },
      maintenant,
    );
    // Le nom de l'entreprise reste après une reprise ou la fin de la demande : seul le régime de l'offre le retient.
    // Autre règle : `acces-collaborateur.ts` (export) masque le nom dès la reprise. Écart voulu (décision de Will) : à garder en tête des deux côtés.
    const nomMasque = coordonneesMasquees(l.regime, l.rappelPersonneIssue, preuve, maintenant);
    const reprise = l.repriseAt !== null || terminee;
    const brut = {
      entreprise: nomMasque || !s ? null : chaine(s.companyName),
      contactNom: masque || !s ? null : chaine(decryptPii(s.contactName)),
      telephone: masque || !s?.contactPhone ? null : chaine(decryptPii(s.contactPhone)),
      email: masque || !s ? null : chaine(decryptPii(s.contactEmail)),
      ville: masque ? null : chaine(d.ville),
      message: masque ? null : chaine(d.message),
    };
    const appel = construireAppel(
      {
        regime: l.regime,
        appelEtat: l.appelEtat,
        appelPrisAt: l.appelPrisAt,
        appelJusquAt: l.appelJusquAt,
        appelProlongations: l.appelProlongations,
        appelContactId: l.appelContactId,
        repriseAt: l.repriseAt,
        terminee,
        test: essaisAppel.has(l.submissionId),
        coordonnees: {
          entreprise: brut.entreprise,
          contact: brut.contactNom,
          telephone: brut.telephone,
          email: brut.email,
          ville: brut.ville,
          message: brut.message,
        },
        faits: faitsAppel.get(l.id) ?? null,
        besoin: besoinsAppel.get(l.id) ?? null,
        creeAt: l.creeAt,
        gardeJusquAt: l.gardeJusquAt,
        promesseClientAt: l.promesseClientAt,
        journal: journalAppel.get(l.id) ?? null,
        reserveeJusqua: reservationsAppel.get(l.id) ?? null,
        rappelSouhaite: avecCoordonnees && l.rappelSouhaite === true,
        pause: pausesAppel === "toutes" ? true : l.memberId !== null && pausesAppel.has(l.memberId),
        offreEteinte,
      },
      maintenant,
    );
    // Les champs à plat suivent EXACTEMENT la carte : quand elle ne montre pas les coordonnées, eux non plus.
    if (appel && !appel.coordonnees) {
      if (!reprise) brut.entreprise = null;
      brut.contactNom = brut.telephone = brut.email = null;
      brut.ville = brut.message = null;
    }
    return {
      id: l.id,
      creeAt: l.creeAt,
      avecCoordonnees,
      ligne: {
        informe: l.informe,
        creeAt: l.creeAt,
        transmiseAt: l.transmiseAt,
        fenetreRappelFinAt: l.fenetreRappelFinAt,
        rappelPersonneAt: l.rappelPersonneAt,
        repriseAt: l.repriseAt,
        repriseMotif: (l.repriseMotif as MotifReprise | null) ?? null,
        rappelAxionAt: l.rappelAxionAt,
        rappelAxionIssue:
          l.rappelAxionIssue === "joint" || l.rappelAxionIssue === "pas_joint"
            ? l.rappelAxionIssue
            : null,
        relance1At: l.relance1At,
        relance2At: l.relance2At,
        relancesMotif: l.relancesMotif,
        calendlyEventId: l.calendlyEventId,
        issue: l.issue,
        regime: l.regime,
        appelPrisAt: l.appelPrisAt,
        appelJusquAt: l.appelJusquAt,
        appelEtat: l.appelEtat,
        gardeJusquAt: l.gardeJusquAt,
      },
      emailNonRemis: nonRemis.has(`${JOB_ID_DEMANDE_VIA_PAGE}${l.id}`),
      entreprise: brut.entreprise,
      contactNom: brut.contactNom,
      telephone: brut.telephone,
      email: brut.email,
      ville: brut.ville,
      message: brut.message,
      rappelSouhaite: avecCoordonnees ? l.rappelSouhaite : false,
      essaiAt: essais.get(l.id) ?? null,
      regimeOffre: l.regime === REGIME_OFFRE_LECTURE,
      ...(appel ? { appel } : {}),
    };
  });
}
