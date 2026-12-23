/**
 * SOURCE UNIQUE des chiffres « Prospects » lus en base (lot C7c du plan J, 2026-12-08).
 *
 * Quatre lectures, toutes en SOMMES (jamais une ligne par personne) :
 *  - l'instantané des pages d'arrivée sur 28 jours (calculé par la tâche « sources-site », C7b) ;
 *  - les rendez-vous reliés à leur page d'arrivée (`RendezVousArrivee`, C7a) ;
 *  - les demandes reçues par formulaire, comptées par type ;
 *  - P-mesure-9 : par page d'arrivée, les personnes reçues, ayant un devis, ayant signé la Journée IA.
 *
 * Le test `source-unique-des-chiffres.spec.ts` échoue si une autre agrégation de
 * `rendezVousArrivee` réapparaît ailleurs. Les erreurs sont laissées à l'appelant : une panne
 * n'est jamais « 0 ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { statutFige } from "../../visio/figer-avant-purge";
import { CLE_INSTANTANE_SOURCES_SITE } from "../sources-site/tache";
import { pagesArriveeDeLInstantane } from "../sources-site/plausible";
import type { ResultatPagesArrivee } from "../sources-site/types";

export type LecteurProspects = Pick<
  PrismaClient,
  "rendezVousArrivee" | "submission" | "contentGenConfig"
>;

export interface InstantanePagesArrivee {
  readonly pages: ResultatPagesArrivee;
  /** Date de calcul de l'instantané (ISO) ; `null` si absente. */
  readonly calculeLe: string | null;
}

/** Pages d'arrivée de l'instantané du jour. Aucune ligne → « indisponible » (jamais 0). */
export async function lireInstantanePagesArrivee(
  db: LecteurProspects,
): Promise<InstantanePagesArrivee> {
  const ligne = await db.contentGenConfig.findUnique({
    where: { key: CLE_INSTANTANE_SOURCES_SITE },
    select: { value: true },
  });
  if (!ligne) {
    return { pages: { statut: "indisponible", raison: "instantane_absent" }, calculeLe: null };
  }
  const v = ligne.value as { calculeLe?: unknown } | null;
  return {
    pages: pagesArriveeDeLInstantane(ligne.value),
    calculeLe: v && typeof v.calculeLe === "string" ? v.calculeLe : null,
  };
}

export interface RendezVousParArrivee {
  readonly total: number;
  readonly parCanal: ReadonlyArray<{ readonly canal: string; readonly nombre: number }>;
  readonly parPage: ReadonlyArray<{ readonly page: string; readonly nombre: number }>;
}

/** Rendez-vous reliés à une page d'arrivée depuis `depuis`. */
export async function lireRendezVousParArrivee(
  db: LecteurProspects,
  depuis: Date,
): Promise<RendezVousParArrivee> {
  const where = { createdAt: { gte: depuis } };
  const [canaux, pages] = await Promise.all([
    db.rendezVousArrivee.groupBy({ by: ["canalArrivee"], where, _count: { _all: true } }),
    db.rendezVousArrivee.groupBy({
      by: ["pageArrivee"],
      where,
      _count: { _all: true },
    }),
  ]);
  const parCanal = canaux.map((c) => ({
    canal: c.canalArrivee ?? "non_attribue",
    nombre: c._count._all,
  }));
  return {
    total: parCanal.reduce((s, c) => s + c.nombre, 0),
    parCanal,
    // Toutes les pages, triées ici : le filtre des pages privées et la coupe au top se font
    // ensuite (un `take` en base tronquerait avant le filtre ; `pageArrivee = null` n'est pas
    // compté par un tri sur `_count.pageArrivee`).
    parPage: pages
      .map((p) => ({ page: p.pageArrivee ?? "non_attribue", nombre: p._count._all }))
      .sort((a, b) => b.nombre - a.nombre),
  };
}

/** Canaux d'arrivée qui comptent comme « venus de la recherche » (Google et Bing ; l'IA a son propre objectif). */
export const CANAUX_RECHERCHE: ReadonlyArray<string> = ["google", "bing"];

/**
 * Rendez-vous venus de la recherche entre deux instants (début inclus, fin exclue), en UN nombre :
 * jamais une ligne par personne (lot G14).
 */
export async function compterProspectsRecherche(
  db: Pick<PrismaClient, "rendezVousArrivee">,
  debut: Date,
  finExclue: Date,
): Promise<number> {
  const r = await db.rendezVousArrivee.count({
    where: {
      createdAt: { gte: debut, lt: finExclue },
      canalArrivee: { in: [...CANAUX_RECHERCHE] },
    },
  });
  return r;
}

/** Date du plus ancien rendez-vous relié (début du relevé) ; `null` si aucun : alors rien n'est lisible. */
export async function premierRendezVousLe(
  db: Pick<PrismaClient, "rendezVousArrivee">,
): Promise<Date | null> {
  const l = await db.rendezVousArrivee.findFirst({
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });
  return l ? l.createdAt : null;
}

export interface DemandesParType {
  readonly total: number;
  readonly parType: ReadonlyArray<{ readonly type: string; readonly nombre: number }>;
}

/** Demandes reçues par formulaire depuis `depuis` (hors corbeille), comptées par type. */
export async function lireDemandesParType(
  db: LecteurProspects,
  depuis: Date,
): Promise<DemandesParType> {
  const lignes = await db.submission.groupBy({
    by: ["type"],
    where: { submittedAt: { gte: depuis }, deletedAt: null },
    _count: { _all: true },
  });
  const parType = lignes.map((l) => ({ type: String(l.type), nombre: l._count._all }));
  return { total: parType.reduce((s, l) => s + l.nombre, 0), parType };
}

// ── P-mesure-9 : valeur commerciale par page d'arrivée ─────────────────────────────────────────

export type LecteurEntonnoir = Pick<
  PrismaClient,
  "rendezVousArrivee" | "calendlyEvent" | "rencontre" | "clientTestInterne" | "devis"
>;

/** Comptes BRUTS d'une page (avant masquage) ; `null` = la donnée n'existe pas, jamais 0. */
export interface EntonnoirPage {
  readonly page: string;
  /** Personnes (ou dossiers) arrivées par cette page. Sert au seuil, n'est pas affiché. */
  readonly personnes: number;
  readonly tenus: number | null;
  readonly devis: number | null;
  readonly signees: number | null;
}

/** Rendez-vous qui ne sont pas des demandes de clients. */
const TYPES_HORS_PROSPECTS: ReadonlySet<string> = new Set(["apporteur", "formateur"]);
const STATUTS_SIGNES: ReadonlySet<string> = new Set(["accepte", "transforme_convention"]);

interface Dossier {
  page: string;
  depuis: Date;
  client: string | null;
  issueConnue: boolean;
  tenu: boolean;
  exclu: boolean;
}

/**
 * Par page d'arrivée : personnes dont un rendez-vous a eu lieu, puis parmi elles celles qui ont
 * reçu un devis, puis parmi ces dernières celles qui ont signé une Journée IA (entonnoir emboîté).
 * Une personne compte UNE fois, sur sa première page d'arrivée de la période. Le rattachement au
 * client est celui du dossier client VALIDÉ (`Rencontre`) ; les devis sont ceux de la console.
 * L'adresse ne sert qu'à dédoublonner en mémoire : rien de personnel ne sort.
 */
export async function lireEntonnoirParPage(
  db: LecteurEntonnoir,
  depuis: Date,
): Promise<EntonnoirPage[]> {
  const arrivees = await db.rendezVousArrivee.findMany({
    where: { createdAt: { gte: depuis }, pageArrivee: { not: null } },
    select: { eventUri: true, pageArrivee: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  if (arrivees.length === 0) return [];
  const uris = arrivees.map((a) => a.eventUri);
  const [evenements, rencontres] = await Promise.all([
    db.calendlyEvent.findMany({
      where: { eventUri: { in: uris } },
      select: {
        eventUri: true,
        inviteeEmail: true,
        status: true,
        typeRendezVous: true,
        suivi: { select: { issue: true } },
      },
    }),
    db.rencontre.findMany({
      where: { calendlyEventUri: { in: uris } },
      select: {
        calendlyEventUri: true,
        clientId: true,
        rattachementStatut: true,
        statut: true,
        estTestInterne: true,
        suivi: { select: { issue: true } },
      },
    }),
  ]);
  const evenementDe = new Map(evenements.map((e) => [e.eventUri, e]));
  const rencontreDe = new Map(rencontres.map((r) => [r.calendlyEventUri, r]));
  const clientDe = (uri: string): string | null => {
    const r = rencontreDe.get(uri);
    return r && r.rattachementStatut === "valide" ? r.clientId : null;
  };
  // Une adresse rattachée à un client sur un rendez-vous vaut pour ses autres rendez-vous.
  const clientDeAdresse = new Map<string, string>();
  for (const a of arrivees) {
    const adresse = evenementDe.get(a.eventUri)?.inviteeEmail?.toLowerCase();
    const client = clientDe(a.eventUri);
    if (adresse && client) clientDeAdresse.set(adresse, client);
  }

  const dossiers = new Map<string, Dossier>();
  for (const a of arrivees) {
    const e = evenementDe.get(a.eventUri);
    if (e?.typeRendezVous && TYPES_HORS_PROSPECTS.has(e.typeRendezVous)) continue;
    const r = rencontreDe.get(a.eventUri);
    const adresse = e?.inviteeEmail?.toLowerCase() ?? null;
    const client =
      clientDe(a.eventUri) ?? (adresse ? (clientDeAdresse.get(adresse) ?? null) : null);
    const cle = client ? `c:${client}` : adresse ? `a:${adresse}` : `u:${a.eventUri}`;
    let d = dossiers.get(cle);
    if (!d) {
      d = {
        page: a.pageArrivee as string,
        depuis: a.createdAt,
        client,
        issueConnue: false,
        tenu: false,
        exclu: false,
      };
      dossiers.set(cle, d);
    }
    // Même ordre qu'à la purge : le point du dossier, puis sa recopie, puis Calendly.
    const issue = r?.suivi?.issue ?? e?.suivi?.issue ?? null;
    const statut = r?.statut ?? (e ? statutFige(issue, e.status) : null);
    d.issueConnue ||= statut !== null;
    d.tenu ||= statut === "tenu";
    d.exclu ||= r?.estTestInterne === true;
  }

  const clients = [...new Set([...dossiers.values()].flatMap((d) => (d.client ? [d.client] : [])))];
  const [tests, devis] = clients.length
    ? await Promise.all([
        db.clientTestInterne.findMany({
          where: { clientId: { in: clients } },
          select: { clientId: true },
        }),
        db.devis.findMany({
          where: { clientId: { in: clients }, statut: { not: "brouillon" } },
          select: {
            clientId: true,
            statut: true,
            sentAt: true,
            acceptedAt: true,
            journeeIa: true,
          },
        }),
      ])
    : [[], []];
  const clientsTest = new Set(tests.map((t) => t.clientId));

  const pages = new Map<
    string,
    { personnes: number; connues: number; tenus: number; lies: number; devis: number; s: number }
  >();
  for (const d of dossiers.values()) {
    if (d.exclu || (d.client && clientsTest.has(d.client))) continue;
    const p = pages.get(d.page) ?? { personnes: 0, connues: 0, tenus: 0, lies: 0, devis: 0, s: 0 };
    pages.set(d.page, p);
    p.personnes += 1;
    if (d.issueConnue) p.connues += 1;
    if (!d.tenu) continue;
    p.tenus += 1;
    if (!d.client) continue;
    p.lies += 1;
    // Seuls les devis partis (ou signés) APRÈS l'arrivée reviennent à la page.
    const apres = devis.filter(
      (v) =>
        v.clientId === d.client &&
        ((v.sentAt !== null && v.sentAt >= d.depuis) ||
          (v.acceptedAt !== null && v.acceptedAt >= d.depuis)),
    );
    if (apres.length === 0) continue;
    p.devis += 1;
    const signee = apres.some(
      (v) =>
        v.journeeIa &&
        STATUTS_SIGNES.has(v.statut) &&
        v.acceptedAt !== null &&
        v.acceptedAt >= d.depuis,
    );
    if (signee) p.s += 1;
  }

  return [...pages].map(([page, p]) => {
    const tenus = p.connues === 0 ? null : p.tenus;
    // Aucune personne reçue n'a de fiche client : on ne sait pas, ce n'est pas zéro.
    const lisible = tenus !== null && (tenus === 0 || p.lies > 0);
    return {
      page,
      personnes: p.personnes,
      tenus,
      devis: lisible ? p.devis : null,
      signees: lisible ? p.s : null,
    };
  });
}
