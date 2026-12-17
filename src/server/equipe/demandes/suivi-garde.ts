/**
 * Lot L7 : lecture de la console « Suivi des gardes » (onglets « En cours » et « À venir »).
 * Lecture seule. Derrière `equipe.garde_demandes` (éteint : aucune lecture, voir la page).
 *
 * Une requête principale par onglet, puis des lectures GROUPÉES (jamais une par ligne) : pas de N+1.
 * Aucun nom de personne, aucun téléphone, aucun e-mail : le nom d'entreprise de la demande, le prénom public
 * de la page et l'identifiant du dossier apporteur seulement. Table ou colonne absente (P2021/P2022) : onglet vide.
 */
import { prisma } from "@/lib/prisma";
import {
  etatGardeDepuisLigne,
  REGIME_GARDE,
  type EtatGarde,
} from "@/server/equipe/demandes/garde-repository";

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "submission"
  | "teamMember"
  | "apporteurBlocageDeclaration"
  | "apporteurIndisponibilite"
  | "presentationReservation"
  | "presentationEntreprise"
>;

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;
const LIMITE = 500;

export const FILTRES_EN_COURS = [
  "a_appeler",
  "a_verifier",
  "essayons",
  "gardee",
  "reservee_jour",
] as const;
export type FiltreEnCours = (typeof FILTRES_EN_COURS)[number];

export const FILTRES_A_VENIR = [
  "rappel_1h",
  "heure_limite",
  "second_essai",
  "reservation_expire",
  "blocage_fin",
  "absence",
] as const;
export type FiltreAVenir = (typeof FILTRES_A_VENIR)[number];

export const LIBELLES_EN_COURS: Record<FiltreEnCours, string> = {
  a_appeler: "À appeler par nous",
  a_verifier: "À vérifier",
  essayons: "Nous essayons aussi",
  gardee: "Gardées",
  reservee_jour: "Réservées aujourd'hui",
};

export const LIBELLES_A_VENIR: Record<FiltreAVenir, string> = {
  rappel_1h: "Rappels 1 h avant",
  heure_limite: "Heures limites (24 h)",
  second_essai: "2es essais",
  reservation_expire: "Réservations qui expirent (7 jours, toutes règles)",
  blocage_fin: "Blocages qui se terminent (7 jours)",
  absence: "Absences",
};

export interface LigneEnCours {
  id: string;
  categorie: FiltreEnCours;
  etat: EtatGarde;
  entreprise: string;
  apporteur: string;
  apporteurId: string | null;
  /** Part du temps écoulé avant l'heure limite, 0 à 100 (jauge). `null` : pas de jauge. */
  avancement: number | null;
  /** Texte de la jauge, lisible sans elle. */
  temps: string;
  /** Heure annoncée au client. */
  promesse: Date | null;
  /** Rangement : le plus urgent d'abord. */
  tri: number;
  /** Un blocage non levé existe pour cette demande (donc « Lever le blocage » a un sens). */
  bloquee: boolean;
}

export interface SuiviEnCours {
  lignes: LigneEnCours[];
  compteurs: Record<FiltreEnCours, number>;
}

export interface LigneAVenir {
  cle: string;
  quand: Date;
  type: FiltreAVenir;
  apporteur: string;
  apporteurId: string | null;
  entreprise: string;
  detail: string;
}

export interface SuiviAVenir {
  lignes: LigneAVenir[];
  compteurs: Record<FiltreAVenir, number>;
}

const COMPTEURS_EN_COURS_VIDES = (): Record<FiltreEnCours, number> => ({
  a_appeler: 0,
  a_verifier: 0,
  essayons: 0,
  gardee: 0,
  reservee_jour: 0,
});
const COMPTEURS_A_VENIR_VIDES = (): Record<FiltreAVenir, number> => ({
  rappel_1h: 0,
  heure_limite: 0,
  second_essai: 0,
  reservation_expire: 0,
  blocage_fin: 0,
  absence: 0,
});

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** « AAAA-MM-JJ » du jour civil de Paris. */
export function jourParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

/** Début (UTC) du jour de Paris qui contient `d`. Approche sûre : on retire l'écart du fuseau à minuit. */
export function debutDuJourParis(d: Date): Date {
  const jour = jourParis(d);
  const minuitUtc = new Date(`${jour}T00:00:00.000Z`);
  const heureParisAMinuitUtc = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(minuitUtc),
  );
  return new Date(minuitUtc.getTime() - heureParisAMinuitUtc * HEURE);
}

/** « 2 h 15 », « 40 min ». */
export function libelleDuree(ms: number): string {
  const m = Math.max(0, Math.round(ms / MINUTE));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, "0")}`;
}

function classer(
  etat: EtatGarde,
  l: { rappelAxionAt: Date | null; rappelPersonneAt: Date | null; derogationAt: Date | null },
  debutJour: Date,
): FiltreEnCours | null {
  switch (etat) {
    case "REPRISE":
      return "a_appeler";
    case "A_VERIFIER":
      return "a_verifier";
    case "NOUS_ESSAYONS_AUSSI":
      return "essayons";
    case "GARDEE":
      return "gardee";
    case "RESERVEE":
    case "RESERVEE_MESSAGE": {
      const quand = l.derogationAt ?? l.rappelPersonneAt;
      return quand && quand.getTime() >= debutJour.getTime() ? "reservee_jour" : null;
    }
    default:
      return null;
  }
}

interface Identites {
  entreprises: Map<string, string>;
  membres: Map<string, { prenom: string; apporteurId: string | null }>;
}

async function lireIdentites(
  db: Db,
  submissionIds: string[],
  memberIds: string[],
): Promise<Identites> {
  const [subs, membres] = await Promise.all([
    submissionIds.length
      ? db.submission.findMany({
          where: { id: { in: submissionIds } },
          select: { id: true, companyName: true },
        })
      : Promise.resolve([]),
    memberIds.length
      ? db.teamMember.findMany({
          where: { id: { in: memberIds } },
          select: { id: true, firstName: true, apporteurReseauId: true },
        })
      : Promise.resolve([]),
  ]);
  return {
    entreprises: new Map(
      subs.map((s) => [s.id, s.companyName?.trim() || "Entreprise non indiquée"]),
    ),
    membres: new Map(
      membres.map((m) => [m.id, { prenom: m.firstName, apporteurId: m.apporteurReseauId }]),
    ),
  };
}

/** Onglet « En cours ». Une requête sur les demandes, une sur les blocages, deux d'identités (groupées). */
export async function lireSuiviEnCours(maintenant: Date, db: Db = prisma): Promise<SuiviEnCours> {
  const vide: SuiviEnCours = { lignes: [], compteurs: COMPTEURS_EN_COURS_VIDES() };
  const debutJour = debutDuJourParis(maintenant);
  try {
    const demandes = await db.teamMemberDemande.findMany({
      where: {
        regime: REGIME_GARDE,
        OR: [
          { repriseAt: { not: null }, derogationAt: null },
          { verification: "a_verifier" },
          { rappelPersonneAt: null, repriseAt: null, gardeJusquAt: { not: null } },
          { secondEssaiIssue: "pas_joint" },
          { rappelPersonneAt: { gte: debutJour } },
          { derogationAt: { gte: debutJour } },
        ],
      },
      select: {
        id: true,
        submissionId: true,
        memberId: true,
        apporteurId: true,
        creeAt: true,
        majAt: true,
        regime: true,
        gardeJusquAt: true,
        promesseClientAt: true,
        rappelPersonneAt: true,
        rappelPersonneIssue: true,
        secondEssaiAvantAt: true,
        secondEssaiAt: true,
        secondEssaiIssue: true,
        repriseAt: true,
        repriseMotif: true,
        verification: true,
        derogationAt: true,
        rappelAxionAt: true,
      },
      orderBy: { creeAt: "desc" },
      take: LIMITE,
    });
    if (demandes.length === 0) return vide;

    const [id, blocages] = await Promise.all([
      lireIdentites(
        db,
        [...new Set(demandes.map((d) => d.submissionId))],
        [...new Set(demandes.map((d) => d.memberId))],
      ),
      db.apporteurBlocageDeclaration.findMany({
        where: { demandeId: { in: demandes.map((d) => d.id) }, leveAt: null },
        select: { demandeId: true },
      }),
    ]);
    const bloquees = new Set(blocages.map((b) => b.demandeId));

    const lignes: LigneEnCours[] = [];
    const compteurs = COMPTEURS_EN_COURS_VIDES();
    for (const d of demandes) {
      const etat = etatGardeDepuisLigne(d);
      const categorie = classer(etat, d, debutJour);
      if (!categorie) continue;
      // Une demande déjà appelée par nous quitte « À appeler par nous » et « Nous essayons aussi » : plus de geste.
      if ((categorie === "a_appeler" || categorie === "essayons") && d.rappelAxionAt !== null) {
        continue;
      }
      const membre = id.membres.get(d.memberId);
      let avancement: number | null = null;
      let temps = "";
      let tri = d.creeAt.getTime();
      if (categorie === "a_appeler" && d.repriseAt) {
        temps = `passé de ${libelleDuree(maintenant.getTime() - d.repriseAt.getTime())}`;
        tri = -1e15 + d.repriseAt.getTime();
        avancement = 0;
      } else if (categorie === "gardee" && d.gardeJusquAt) {
        const reste = d.gardeJusquAt.getTime() - maintenant.getTime();
        const total = d.gardeJusquAt.getTime() - d.creeAt.getTime();
        temps =
          reste > 0
            ? `dans ${libelleDuree(reste)}`
            : `heure passée de ${libelleDuree(-reste)}, reprise au prochain passage`;
        avancement =
          total > 0 ? Math.min(100, Math.max(0, Math.round((100 * (total - reste)) / total))) : 100;
        tri = d.gardeJusquAt.getTime();
      } else if (categorie === "a_verifier") {
        temps = "client : rien reçu";
        avancement = 100;
        tri = -5e14 + d.majAt.getTime();
      } else if (categorie === "essayons") {
        temps = d.secondEssaiAvantAt
          ? `2e essai avant ${libelleHeure(d.secondEssaiAvantAt)}`
          : "2e essai passé";
        avancement = 100;
        tri = -4e14 + d.majAt.getTime();
      } else {
        const quand = d.derogationAt ?? d.rappelPersonneAt;
        temps = quand ? `réservée à ${libelleHeure(quand)}` : "réservée";
        tri = 1e15 - (quand?.getTime() ?? 0);
      }
      compteurs[categorie] += 1;
      lignes.push({
        id: d.id,
        categorie,
        etat,
        entreprise: id.entreprises.get(d.submissionId) ?? "Entreprise non indiquée",
        apporteur: membre?.prenom ?? "Apporteur",
        apporteurId: d.apporteurId ?? membre?.apporteurId ?? null,
        avancement,
        temps,
        promesse: d.promesseClientAt,
        tri,
        bloquee: bloquees.has(d.id),
      });
    }
    lignes.sort((a, b) => a.tri - b.tri);
    return { lignes, compteurs };
  } catch (e) {
    if (codeAbsent(e)) return vide;
    throw e;
  }
}

/** « 17 h 30 » (heure de Paris). */
function libelleHeure(d: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p["hour"]} h ${p["minute"]}`;
}

/** « aujourd'hui 17 h 00 », « demain 11 h 00 », sinon « 24/12 à 17 h 00 ». */
export function libelleQuand(d: Date, maintenant: Date): string {
  const jour = jourParis(d);
  if (jour === jourParis(maintenant)) return `aujourd'hui ${libelleHeure(d)}`;
  if (jour === jourParis(new Date(maintenant.getTime() + JOUR))) return `demain ${libelleHeure(d)}`;
  const [, mm, jj] = jour.split("-");
  return `${jj}/${mm} à ${libelleHeure(d)}`;
}

/** Onglet « À venir ». Cinq lectures indépendantes, chacune bornée, puis des identités groupées. */
export async function lireSuiviAVenir(maintenant: Date, db: Db = prisma): Promise<SuiviAVenir> {
  const vide: SuiviAVenir = { lignes: [], compteurs: COMPTEURS_A_VENIR_VIDES() };
  const dans24h = new Date(maintenant.getTime() + JOUR);
  const dans7j = new Date(maintenant.getTime() + 7 * JOUR);
  const dans30j = new Date(maintenant.getTime() + 30 * JOUR);
  const aujourdhui = new Date(`${jourParis(maintenant)}T00:00:00.000Z`);
  try {
    const [gardes, secondsEssais, blocages, reservations, absences] = await Promise.all([
      db.teamMemberDemande.findMany({
        where: {
          regime: REGIME_GARDE,
          rappelPersonneAt: null,
          repriseAt: null,
          gardeJusquAt: { gt: maintenant, lte: dans24h },
        },
        select: {
          id: true,
          submissionId: true,
          memberId: true,
          apporteurId: true,
          gardeJusquAt: true,
          rappelGardeEnvoyeAt: true,
        },
        orderBy: { gardeJusquAt: "asc" },
        take: LIMITE,
      }),
      db.teamMemberDemande.findMany({
        where: {
          regime: REGIME_GARDE,
          secondEssaiIssue: null,
          secondEssaiAvantAt: { gt: maintenant },
          rappelPersonneIssue: "message_laisse",
        },
        select: {
          id: true,
          submissionId: true,
          memberId: true,
          apporteurId: true,
          secondEssaiAvantAt: true,
          clientCreneau: true,
        },
        orderBy: { secondEssaiAvantAt: "asc" },
        take: LIMITE,
      }),
      db.apporteurBlocageDeclaration.findMany({
        where: { leveAt: null, finAt: { gt: maintenant, lte: dans7j } },
        select: { demandeId: true, apporteurId: true, finAt: true },
        orderBy: { finAt: "asc" },
        take: LIMITE,
      }),
      db.presentationReservation.findMany({
        where: {
          reserveeJusquAt: { gt: maintenant, lte: dans7j },
          echueAt: null,
          rendezVousPrisAt: null,
          valideeAt: null,
        },
        select: { presentationId: true, reserveeJusquAt: true },
        orderBy: { reserveeJusquAt: "asc" },
        take: LIMITE,
      }),
      db.apporteurIndisponibilite.findMany({
        where: { annuleeAt: null, finJour: { gte: aujourdhui }, debutJour: { lte: dans30j } },
        select: { id: true, apporteurId: true, debutJour: true, finJour: true },
        orderBy: { debutJour: "asc" },
        take: LIMITE,
      }),
    ]);
    if (
      gardes.length +
        secondsEssais.length +
        blocages.length +
        reservations.length +
        absences.length ===
      0
    ) {
      return vide;
    }

    const demandeIds = [...new Set(blocages.map((b) => b.demandeId))];
    const [demandesDesBlocages, presentations] = await Promise.all([
      demandeIds.length
        ? db.teamMemberDemande.findMany({
            where: { id: { in: demandeIds } },
            select: { id: true, submissionId: true },
          })
        : Promise.resolve([]),
      reservations.length
        ? db.presentationEntreprise.findMany({
            where: { id: { in: reservations.map((r) => r.presentationId) } },
            select: { id: true, denomination: true, apporteurId: true },
          })
        : Promise.resolve([]),
    ]);
    const sousBlocage = new Map(demandesDesBlocages.map((d) => [d.id, d.submissionId]));
    const parPresentation = new Map(presentations.map((p) => [p.id, p]));

    const submissionIds = [
      ...new Set([
        ...gardes.map((d) => d.submissionId),
        ...secondsEssais.map((d) => d.submissionId),
        ...sousBlocage.values(),
      ]),
    ];
    const memberIds = [
      ...new Set([...gardes.map((d) => d.memberId), ...secondsEssais.map((d) => d.memberId)]),
    ];
    const id = await lireIdentites(db, submissionIds, memberIds);

    // Prénom de page d'un apporteur connu seulement par son identifiant (blocages, absences, réservations).
    const apporteursSeuls = [
      ...new Set([
        ...blocages.map((b) => b.apporteurId),
        ...absences.map((a) => a.apporteurId),
        ...presentations.map((p) => p.apporteurId),
      ]),
    ];
    const pages = apporteursSeuls.length
      ? await db.teamMember.findMany({
          where: { apporteurReseauId: { in: apporteursSeuls } },
          select: { apporteurReseauId: true, firstName: true },
        })
      : [];
    const prenomDe = new Map(pages.map((p) => [p.apporteurReseauId, p.firstName]));
    const nomApporteur = (apporteurId: string | null) =>
      (apporteurId ? prenomDe.get(apporteurId) : undefined) ?? "Apporteur";

    const lignes: LigneAVenir[] = [];
    for (const d of gardes) {
      const limite = d.gardeJusquAt as Date;
      const membre = id.membres.get(d.memberId);
      const entreprise = id.entreprises.get(d.submissionId) ?? "Entreprise non indiquée";
      const base = {
        apporteur: membre?.prenom ?? "Apporteur",
        apporteurId: d.apporteurId ?? membre?.apporteurId ?? null,
        entreprise,
      };
      const rappel = new Date(limite.getTime() - HEURE);
      if (!d.rappelGardeEnvoyeAt && rappel.getTime() > maintenant.getTime()) {
        lignes.push({
          ...base,
          cle: `rappel-${d.id}`,
          quand: rappel,
          type: "rappel_1h",
          detail: "e-mail de rappel prévu",
        });
      }
      lignes.push({
        ...base,
        cle: `limite-${d.id}`,
        quand: limite,
        type: "heure_limite",
        detail: "sans clic : nous appelons",
      });
    }
    for (const d of secondsEssais) {
      const membre = id.membres.get(d.memberId);
      lignes.push({
        cle: `essai-${d.id}`,
        quand: d.secondEssaiAvantAt as Date,
        type: "second_essai",
        apporteur: membre?.prenom ?? "Apporteur",
        apporteurId: d.apporteurId ?? membre?.apporteurId ?? null,
        entreprise: id.entreprises.get(d.submissionId) ?? "Entreprise non indiquée",
        detail: d.clientCreneau ? "créneau choisi par le client" : "client pas encore répondu",
      });
    }
    for (const r of reservations) {
      const p = parPresentation.get(r.presentationId);
      lignes.push({
        cle: `reservation-${r.presentationId}`,
        quand: r.reserveeJusquAt,
        type: "reservation_expire",
        apporteur: nomApporteur(p?.apporteurId ?? null),
        apporteurId: p?.apporteurId ?? null,
        entreprise: p?.denomination ?? "Entreprise non indiquée",
        detail: "aucun rendez-vous à ce jour",
      });
    }
    for (const b of blocages) {
      const sub = sousBlocage.get(b.demandeId);
      lignes.push({
        cle: `blocage-${b.demandeId}`,
        quand: b.finAt,
        type: "blocage_fin",
        apporteur: nomApporteur(b.apporteurId),
        apporteurId: b.apporteurId,
        entreprise: (sub && id.entreprises.get(sub)) || "Entreprise non indiquée",
        detail: "déclarable de nouveau à cette date",
      });
    }
    for (const a of absences) {
      lignes.push({
        cle: `absence-${a.id}`,
        quand: a.debutJour,
        type: "absence",
        apporteur: nomApporteur(a.apporteurId),
        apporteurId: a.apporteurId,
        entreprise: "–",
        detail: `du ${a.debutJour.toISOString().slice(8, 10)}/${a.debutJour.toISOString().slice(5, 7)} au ${a.finJour.toISOString().slice(8, 10)}/${a.finJour.toISOString().slice(5, 7)} : demandes à nous`,
      });
    }
    lignes.sort((a, b) => a.quand.getTime() - b.quand.getTime());
    const compteurs = COMPTEURS_A_VENIR_VIDES();
    for (const l of lignes) compteurs[l.type] += 1;
    return { lignes, compteurs };
  } catch (e) {
    if (codeAbsent(e)) return vide;
    throw e;
  }
}

/** Nombre de lignes qui demandent un geste de notre part : « À appeler par nous » + « À vérifier ». */
export async function compterGardesAFaire(
  db: Pick<typeof prisma, "teamMemberDemande"> = prisma,
): Promise<{ aAppeler: number; aVerifier: number }> {
  try {
    const [aAppeler, aVerifier] = await Promise.all([
      db.teamMemberDemande.count({
        where: {
          regime: REGIME_GARDE,
          repriseAt: { not: null },
          derogationAt: null,
          rappelAxionAt: null,
          rappelPersonneAt: null,
          verification: null,
        },
      }),
      db.teamMemberDemande.count({ where: { regime: REGIME_GARDE, verification: "a_verifier" } }),
    ]);
    return { aAppeler, aVerifier };
  } catch (e) {
    if (codeAbsent(e)) return { aAppeler: 0, aVerifier: 0 };
    throw e;
  }
}
