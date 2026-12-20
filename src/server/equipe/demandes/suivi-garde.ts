/**
 * Console « Suivi des offres de priorité » (onglets « En cours » et « À venir »), décision du 17/12/2026.
 * Lecture seule. Derrière `equipe.garde_demandes` (éteint : aucune lecture, voir la page).
 *
 * Une offre en cours est proposée à l'apporteur jusqu'à son heure limite ; acceptée, elle devient une réservation ;
 * sinon elle est caduque et la demande est prise en charge par la Société (règle commune de l'article 3.5, pas une
 * pénalité). Une demande ACCEPTÉE reste du travail de la Société : « Prise par l'apporteur, traitée par la Société ».
 *
 * Une requête principale par onglet, puis des lectures GROUPÉES (jamais une par ligne) : pas de N+1.
 * Aucun nom de personne, aucun téléphone, aucun e-mail : le nom d'entreprise de la demande, le prénom public
 * de la page et l'identifiant du dossier apporteur seulement. Table ou colonne absente (P2021/P2022) : onglet vide.
 */
import { prisma } from "@/lib/prisma";
import { estSoumissionDeTest, soumissionsDeTest } from "./garde-test";
import {
  etatGardeDepuisLigne,
  MOTIF_DOUBLON_CLOS,
  REGIME_GARDE,
  type EtatGarde,
} from "@/server/equipe/demandes/garde-repository";

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "submission"
  | "teamMember"
  | "presentationReservation"
  | "presentationEntreprise"
>;

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;
const LIMITE = 500;

export const FILTRES_EN_COURS = ["prise_en_charge", "offre", "acceptee_jour"] as const;
export type FiltreEnCours = (typeof FILTRES_EN_COURS)[number];

export const FILTRES_A_VENIR = ["rappel_1h", "heure_limite", "reservation_expire"] as const;
export type FiltreAVenir = (typeof FILTRES_A_VENIR)[number];

export const LIBELLES_EN_COURS: Record<FiltreEnCours, string> = {
  prise_en_charge: "Prises en charge par la Société",
  offre: "Offres en cours",
  acceptee_jour: "Prise par l'apporteur, traitée par la Société",
};

export const LIBELLES_A_VENIR: Record<FiltreAVenir, string> = {
  rappel_1h: "Rappels 1 h avant",
  heure_limite: "Heures limites (24 h)",
  reservation_expire: "Réservations qui expirent (7 jours)",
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
  prise_en_charge: 0,
  offre: 0,
  acceptee_jour: 0,
});
const COMPTEURS_A_VENIR_VIDES = (): Record<FiltreAVenir, number> => ({
  rappel_1h: 0,
  heure_limite: 0,
  reservation_expire: 0,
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
  l: { rappelPersonneAt: Date | null; rappelAxionAt: Date | null; repriseMotif?: string | null },
  debutJour: Date,
): FiltreEnCours | null {
  switch (etat) {
    case "REPRISE":
      // Un doublon fermé n'est PAS une prise en charge : l'entreprise est déjà offerte ou réservée à l'apporteur.
      return l.repriseMotif === MOTIF_DOUBLON_CLOS ? null : "prise_en_charge";
    case "GARDEE":
      return "offre";
    case "RESERVEE":
      // La Société traite TOUTE demande acceptée (avenant [X].7) : elle reste dans la liste « à traiter » tant que la
      // Société ne l'a pas appelée, quel que soit le jour de l'acceptation ; ensuite, seulement le jour même.
      return l.rappelAxionAt === null ||
        (l.rappelPersonneAt && l.rappelPersonneAt.getTime() >= debutJour.getTime())
        ? "acceptee_jour"
        : null;
    default:
      return null;
  }
}

interface Identites {
  entreprises: Map<string, string>;
  /** Soumissions qui ressemblent à un essai (comptées nulle part, mais toujours listées). */
  tests: Set<string>;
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
          select: { id: true, companyName: true, contactName: true, contactEmail: true },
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
    tests: new Set(subs.filter(estSoumissionDeTest).map((x) => x.id)),
    entreprises: new Map(
      subs.map((s) => [s.id, s.companyName?.trim() || "Entreprise non indiquée"]),
    ),
    membres: new Map(
      membres.map((m) => [m.id, { prenom: m.firstName, apporteurId: m.apporteurReseauId }]),
    ),
  };
}

/** Onglet « En cours ». Une requête sur les demandes, deux d'identités (groupées). */
export async function lireSuiviEnCours(maintenant: Date, db: Db = prisma): Promise<SuiviEnCours> {
  const vide: SuiviEnCours = { lignes: [], compteurs: COMPTEURS_EN_COURS_VIDES() };
  const debutJour = debutDuJourParis(maintenant);
  try {
    const demandes = await db.teamMemberDemande.findMany({
      where: {
        regime: REGIME_GARDE,
        OR: [
          { repriseAt: { not: null } },
          { rappelPersonneAt: null, repriseAt: null, gardeJusquAt: { not: null } },
          { rappelPersonneAt: { gte: debutJour } },
          { rappelPersonneAt: { not: null }, rappelAxionAt: null },
        ],
      },
      select: {
        id: true,
        submissionId: true,
        memberId: true,
        apporteurId: true,
        creeAt: true,
        regime: true,
        majAt: true,
        gardeJusquAt: true,
        promesseClientAt: true,
        rappelPersonneAt: true,
        rappelPersonneIssue: true,
        repriseAt: true,
        repriseMotif: true,
        rappelAxionAt: true,
      },
      orderBy: { creeAt: "desc" },
      take: LIMITE,
    });
    if (demandes.length === 0) return vide;

    const id = await lireIdentites(
      db,
      [...new Set(demandes.map((d) => d.submissionId))],
      [...new Set(demandes.map((d) => d.memberId))],
    );

    const lignes: LigneEnCours[] = [];
    const compteurs = COMPTEURS_EN_COURS_VIDES();
    // Les demandes de TEST restent dans la liste (rien n'est caché) mais ne gonflent pas les compteurs.
    const tests = id.tests;
    for (const d of demandes) {
      const etat = etatGardeDepuisLigne(d);
      const categorie = classer(etat, d, debutJour);
      if (!categorie) continue;
      // Une demande déjà appelée par nous quitte « Prises en charge par la Société » : plus de geste.
      if (categorie === "prise_en_charge" && d.rappelAxionAt !== null) continue;
      const membre = id.membres.get(d.memberId);
      let avancement: number | null = null;
      let temps = "";
      let tri = d.creeAt.getTime();
      if (categorie === "prise_en_charge" && d.repriseAt) {
        temps = `depuis ${libelleDuree(maintenant.getTime() - d.repriseAt.getTime())}`;
        tri = -1e15 + d.repriseAt.getTime();
        avancement = 0;
      } else if (categorie === "offre" && d.gardeJusquAt) {
        const reste = d.gardeJusquAt.getTime() - maintenant.getTime();
        const total = d.gardeJusquAt.getTime() - d.creeAt.getTime();
        temps =
          reste > 0
            ? `dans ${libelleDuree(reste)}`
            : `heure passée de ${libelleDuree(-reste)}, prise en charge au prochain passage`;
        avancement =
          total > 0 ? Math.min(100, Math.max(0, Math.round((100 * (total - reste)) / total))) : 100;
        tri = d.gardeJusquAt.getTime();
      } else {
        const quand = d.rappelPersonneAt;
        temps = quand ? `acceptée à ${libelleHeure(quand)}` : "acceptée";
        tri = 1e15 - (quand?.getTime() ?? 0);
      }
      if (!tests.has(d.submissionId)) compteurs[categorie] += 1;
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

/** Onglet « À venir ». Deux lectures indépendantes, chacune bornée, puis des identités groupées. */
export async function lireSuiviAVenir(maintenant: Date, db: Db = prisma): Promise<SuiviAVenir> {
  const vide: SuiviAVenir = { lignes: [], compteurs: COMPTEURS_A_VENIR_VIDES() };
  const dans24h = new Date(maintenant.getTime() + JOUR);
  const dans7j = new Date(maintenant.getTime() + 7 * JOUR);
  try {
    const [offres, reservations] = await Promise.all([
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
    ]);
    if (offres.length + reservations.length === 0) return vide;

    const presentations = reservations.length
      ? await db.presentationEntreprise.findMany({
          where: { id: { in: reservations.map((r) => r.presentationId) } },
          select: { id: true, denomination: true, apporteurId: true },
        })
      : [];
    const parPresentation = new Map(presentations.map((p) => [p.id, p]));
    const id = await lireIdentites(
      db,
      [...new Set(offres.map((d) => d.submissionId))],
      [...new Set(offres.map((d) => d.memberId))],
    );

    // Prénom de page d'un apporteur connu seulement par son identifiant (réservations).
    const apporteursSeuls = [
      ...new Set(presentations.map((p) => p.apporteurId).filter((a): a is string => !!a)),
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
    for (const d of offres) {
      const limite = d.gardeJusquAt as Date;
      const membre = id.membres.get(d.memberId);
      const base = {
        apporteur: membre?.prenom ?? "Apporteur",
        apporteurId: d.apporteurId ?? membre?.apporteurId ?? null,
        entreprise: id.entreprises.get(d.submissionId) ?? "Entreprise non indiquée",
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
        detail: "sans acceptation : prise en charge par la Société",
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
    lignes.sort((a, b) => a.quand.getTime() - b.quand.getTime());
    const compteurs = COMPTEURS_A_VENIR_VIDES();
    for (const l of lignes) compteurs[l.type] += 1;
    return { lignes, compteurs };
  } catch (e) {
    if (codeAbsent(e)) return vide;
    throw e;
  }
}

/**
 * Nombre de demandes à traiter par la Société (offres caduques ET demandes acceptées) qui attendent encore notre appel
 * (pastille du menu). Un DOUBLON fermé (`garde_doublon_clos`) n'en fait pas partie : aucune prise en charge, rien à
 * appeler. Compte EXACT (`count`), moins les demandes de test (repérées après déchiffrement, donc hors SQL) : elles sont
 * cherchées parmi au plus `PLAFOND_TESTS` lignes ; au-delà, un test de plus compterait (la pastille déborde vers le haut,
 * jamais vers le bas).
 */
const PLAFOND_TESTS = 1000;
export async function compterGardesAFaire(
  db: Pick<typeof prisma, "teamMemberDemande" | "submission"> = prisma,
): Promise<{ aAppeler: number }> {
  try {
    const where = {
      regime: REGIME_GARDE,
      rappelAxionAt: null,
      // Offre caduque OU demande acceptée : la Société traite dans les deux cas (avenant [X].7).
      OR: [
        {
          repriseAt: { not: null },
          OR: [{ repriseMotif: null }, { repriseMotif: { not: MOTIF_DOUBLON_CLOS } }],
        },
        { rappelPersonneAt: { not: null } },
      ],
    };
    const total = await db.teamMemberDemande.count({ where });
    if (total === 0) return { aAppeler: 0 };
    const lignes = await db.teamMemberDemande.findMany({
      select: { submissionId: true },
      take: PLAFOND_TESTS,
      where,
    });
    // Les demandes de test ne comptent pas dans la pastille (rien n'est supprimé).
    const tests = await soumissionsDeTest(
      db,
      lignes.map((l) => l.submissionId),
    );
    const nTests = lignes.filter((l) => tests.has(l.submissionId)).length;
    return { aAppeler: Math.max(0, total - nTests) };
  } catch (e) {
    if (codeAbsent(e)) return { aAppeler: 0 };
    throw e;
  }
}
