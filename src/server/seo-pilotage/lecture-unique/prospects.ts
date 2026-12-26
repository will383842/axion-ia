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
import { estEchangeHorsClients } from "../adaptateur/axion-server-calendly-appel-apporteur";
import { estAdresseDeTest } from "../adaptateur/axion-server-visio-adresses-de-test";
import { statutFige } from "../adaptateur/axion-server-visio-figer-avant-purge";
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

/** Rendez-vous reliés à une page d'arrivée depuis `depuis` (et avant `finExclue` si donnée). */
export async function lireRendezVousParArrivee(
  db: LecteurProspects,
  depuis: Date,
  finExclue?: Date,
): Promise<RendezVousParArrivee> {
  const where = { createdAt: { gte: depuis, ...(finExclue ? { lt: finExclue } : {}) } };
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
  | "rendezVousArrivee"
  | "calendlyEvent"
  | "calendlyReport"
  | "rencontre"
  | "clientTestInterne"
  | "devis"
  | "contentGenConfig"
>;

/** Comptes BRUTS d'une page (avant masquage) ; `null` = la donnée n'existe pas, jamais 0. */
export interface EntonnoirPage {
  readonly page: string;
  /** Personnes (ou dossiers) arrivées par cette page. Sert au seuil et au masquage, n'est pas affiché. */
  readonly personnes: number;
  readonly tenus: number | null;
  readonly devis: number | null;
  readonly signees: number | null;
}

/** Au-delà, on ne compte pas sur une lecture tronquée : la valeur est « indisponible ». */
export const MAX_LIGNES_ENTONNOIR = 5000;
const MAX_REPORTS_EN_CHAINE = 10;
const STATUTS_SIGNES: ReadonlySet<string> = new Set(["accepte", "transforme_convention"]);

/** `/fr/a` et `/fr/a/` sont la même page. */
export function pageSansBarreFinale(page: string): string {
  return page.replace(/(?<=.)\/+$/, "");
}

function complet<T>(lignes: T[]): T[] {
  if (lignes.length > MAX_LIGNES_ENTONNOIR)
    throw new Error("entonnoir : plafond de lignes atteint");
  return lignes;
}

interface Dossier {
  page: string;
  depuis: Date;
  client: string | null;
  tenu: boolean;
  /** Au moins un rendez-vous de la personne a été retrouvé en base. */
  vu: boolean;
  /** Un de ses rendez-vous est illisible : sans rendez-vous tenu, on ne sait pas. */
  incomplet: boolean;
  exclu: boolean;
}

/** La charge Calendly relue par l'API (`_refreshedAt`, jamais posé par la route publique). */
function invite(rawPayload: unknown): Record<string, unknown> | null {
  const raw = rawPayload as { _refreshedAt?: unknown; invitee?: unknown } | null | undefined;
  if (!raw || typeof raw._refreshedAt !== "string") return null;
  return raw.invitee && typeof raw.invitee === "object"
    ? (raw.invitee as Record<string, unknown>)
    : null;
}

interface Reports {
  /** Ancien rendez-vous → celui sur lequel il a été reporté. */
  readonly suite: ReadonlyMap<string, string>;
  /** Rendez-vous dont la suite existe mais ne peut pas être suivie. */
  readonly rompus: ReadonlySet<string>;
}

/**
 * Reports des rendez-vous donnés, suivis en chaîne : ceux faits sur le site (`calendlyReport`) et
 * ceux faits par le lien Calendly (le nouvel invité porte `old_invitee`, l'ancien `rescheduled`).
 */
async function lireReports(db: LecteurEntonnoir, uris: string[]): Promise<Reports> {
  const suite = new Map<string, string>();
  const rompus = new Set<string>();
  let front = uris;
  for (let i = 0; front.length > 0; i += 1) {
    if (i >= MAX_REPORTS_EN_CHAINE) {
      for (const u of front) rompus.add(u);
      break;
    }
    const liens = await db.calendlyReport.findMany({
      where: { ancienEventUri: { in: front } },
      select: { ancienEventUri: true, nouvelEventUri: true },
    });
    const suivant: string[] = [];
    const suivre = (ancien: string, nouveau: string): void => {
      if (suite.has(ancien)) return;
      suite.set(ancien, nouveau);
      suivant.push(nouveau);
    };
    for (const l of liens) suivre(l.ancienEventUri, l.nouvelEventUri);

    const sansLien = front.filter((u) => !suite.has(u));
    const anciens = sansLien.length
      ? complet(
          await db.calendlyEvent.findMany({
            where: { eventUri: { in: sansLien } },
            select: { eventUri: true, inviteeUri: true, rawPayload: true },
            take: MAX_LIGNES_ENTONNOIR + 1,
          }),
        ).filter((e) => invite(e.rawPayload)?.["rescheduled"] === true)
      : [];
    const invites = anciens.flatMap((e) => (e.inviteeUri ? [e.inviteeUri] : []));
    const nouveaux = invites.length
      ? complet(
          await db.calendlyEvent.findMany({
            where: {
              OR: invites.map((u) => ({
                rawPayload: { path: ["invitee", "old_invitee"], equals: u },
              })),
            },
            select: { eventUri: true, rawPayload: true },
            take: MAX_LIGNES_ENTONNOIR + 1,
          }),
        )
      : [];
    for (const ancien of anciens) {
      const nouveau = nouveaux.find(
        (n) => invite(n.rawPayload)?.["old_invitee"] === ancien.inviteeUri,
      )?.eventUri;
      if (ancien.eventUri && nouveau) suivre(ancien.eventUri, nouveau);
    }
    for (const e of anciens) if (e.eventUri && !suite.has(e.eventUri)) rompus.add(e.eventUri);
    front = suivant;
  }
  return { suite, rompus };
}

function chaineDe(uri: string, suite: ReadonlyMap<string, string>): string[] {
  const chaine = [uri];
  let courant = suite.get(uri);
  while (courant !== undefined && !chaine.includes(courant)) {
    chaine.push(courant);
    courant = suite.get(courant);
  }
  return chaine;
}

function parCle<T>(lignes: ReadonlyArray<T>, cle: (l: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const l of lignes) {
    const k = cle(l);
    if (k === null) continue;
    m.set(k, [...(m.get(k) ?? []), l]);
  }
  return m;
}

/**
 * Par page d'arrivée : personnes dont un rendez-vous a eu lieu, puis parmi elles celles qui ont
 * reçu un devis, puis parmi ces dernières celles qui ont signé une Journée IA (entonnoir emboîté).
 * Une personne compte UNE fois, sur sa première page d'arrivée de la période. Le rattachement au
 * client est celui du dossier client VALIDÉ (`Rencontre`) ; les devis sont ceux de la console.
 * Rien n'est compté à partir de `coupure` (comptes arrêtés en début de semaine). Dans le doute, on
 * cache : une donnée partielle rend `null`, jamais un 0 ni un compte incomplet.
 * L'adresse ne sert qu'à dédoublonner en mémoire : rien de personnel ne sort.
 */
export async function lireEntonnoirParPage(
  db: LecteurEntonnoir,
  depuis: Date,
  coupure: Date,
  env: Readonly<Record<string, string | undefined>>,
): Promise<EntonnoirPage[]> {
  const arrivees = complet(
    await db.rendezVousArrivee.findMany({
      where: { createdAt: { gte: depuis, lt: coupure }, pageArrivee: { not: null } },
      select: { eventUri: true, pageArrivee: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: MAX_LIGNES_ENTONNOIR + 1,
    }),
  );
  if (arrivees.length === 0) return [];
  const { suite, rompus } = await lireReports(
    db,
    arrivees.map((a) => a.eventUri),
  );
  const chaines = arrivees.map((a) => chaineDe(a.eventUri, suite));
  const uris = [...new Set(chaines.flat())];
  const [prisApresReport, evenements, rencontres] = await Promise.all([
    db.calendlyReport.findMany({
      where: { nouvelEventUri: { in: arrivees.map((a) => a.eventUri) } },
      select: { nouvelEventUri: true },
    }),
    db.calendlyEvent.findMany({
      where: { eventUri: { in: uris } },
      select: {
        eventUri: true,
        inviteeEmail: true,
        status: true,
        startTime: true,
        typeRendezVous: true,
        eventTypeName: true,
        linkedJobApplicationId: true,
        rawPayload: true,
        suivi: { select: { issue: true } },
      },
      take: MAX_LIGNES_ENTONNOIR + 1,
    }),
    db.rencontre.findMany({
      where: { calendlyEventUri: { in: uris } },
      select: {
        calendlyEventUri: true,
        clientId: true,
        rattachementStatut: true,
        statut: true,
        estTestInterne: true,
        debutPrevu: true,
        suivi: { select: { issue: true } },
      },
      take: MAX_LIGNES_ENTONNOIR + 1,
    }),
  ]);
  const evenementsDe = parCle(complet(evenements), (e) => e.eventUri);
  const rencontresDe = parCle(complet(rencontres), (r) => r.calendlyEventUri);
  const adressesDe = (chaine: string[]): string[] =>
    [
      ...new Set(
        chaine.flatMap((u) =>
          (evenementsDe.get(u) ?? []).flatMap((e) =>
            e.inviteeEmail ? [e.inviteeEmail.toLowerCase()] : [],
          ),
        ),
      ),
    ].sort();
  const clientDe = (chaine: string[]): string | null =>
    chaine
      .flatMap((u) => rencontresDe.get(u) ?? [])
      .find((r) => r.rattachementStatut === "valide" && r.clientId)?.clientId ?? null;
  // Une adresse rattachée à un client sur un rendez-vous vaut pour ses autres rendez-vous.
  const clientDeAdresse = new Map<string, string>();
  for (const chaine of chaines) {
    const client = clientDe(chaine);
    if (client) for (const a of adressesDe(chaine)) clientDeAdresse.set(a, client);
  }

  // Une nouvelle prise après un report n'est pas une arrivée : la page est celle de la première
  // prise (suivie par la chaîne), et s'il n'y en a pas, aucune.
  const reprises = new Set(prisApresReport.map((r) => r.nouvelEventUri));
  const estUneReprise = (uri: string): boolean =>
    reprises.has(uri) ||
    (evenementsDe.get(uri) ?? []).some(
      (e) => typeof invite(e.rawPayload)?.["old_invitee"] === "string",
    );

  const dossiers = new Map<string, Dossier>();
  const cleDeAdresse = new Map<string, string>();
  arrivees.forEach((a, i) => {
    if (estUneReprise(a.eventUri)) return;
    const page = pageSansBarreFinale(a.pageArrivee as string);
    const chaine = chaines[i] as string[];
    const evs = chaine.flatMap((u) => evenementsDe.get(u) ?? []);
    if (evs.some((e) => e.linkedJobApplicationId || estEchangeHorsClients(e))) return;
    // Le sort du rendez-vous se lit sur le DERNIER de la chaîne de reports.
    const fin = chaine[chaine.length - 1] as string;
    const finEvs = evenementsDe.get(fin) ?? [];
    const finRencontres = rencontresDe.get(fin) ?? [];
    const rompue = chaine.some((u) => rompus.has(u));
    const introuvable = finEvs.length === 0 && finRencontres.length === 0;
    // Même ordre qu'à la purge : le point du dossier, puis sa recopie, puis Calendly.
    const sorts = (
      finEvs.length > 0
        ? finEvs.map((e) => {
            const r = finRencontres[0];
            const issue = r?.suivi?.issue ?? e.suivi?.issue ?? null;
            return { statut: r?.statut ?? statutFige(issue, e.status), debut: e.startTime };
          })
        : finRencontres.map((r) => ({
            statut: r.statut ?? (r.suivi ? statutFige(r.suivi.issue, "scheduled") : null),
            debut: r.debutPrevu,
          }))
    ).map((s) => ({
      tenu: s.statut === "tenu" && (s.debut === null || s.debut < coupure),
      // Sans date, on ne sait pas s'il est passé : on le tient pour passé.
      sansIssue: s.statut === null && (s.debut === null || s.debut < coupure),
    }));
    const tenu = !rompue && sorts.some((s) => s.tenu);
    const incomplet = rompue || introuvable || sorts.some((s) => s.sansIssue);

    const adresses = adressesDe(chaine);
    const client =
      clientDe(chaine) ??
      adresses.map((x) => clientDeAdresse.get(x)).find((c) => c !== undefined) ??
      null;
    const cle = client
      ? `c:${client}`
      : (adresses.map((x) => cleDeAdresse.get(x)).find((c) => c !== undefined) ??
        (adresses[0] ? `a:${adresses[0]}` : `u:${a.eventUri}`));
    for (const x of adresses) cleDeAdresse.set(x, cle);
    let d = dossiers.get(cle);
    if (!d) {
      d = {
        page,
        depuis: a.createdAt,
        client,
        tenu: false,
        vu: false,
        incomplet: false,
        exclu: false,
      };
      dossiers.set(cle, d);
    }
    d.tenu ||= tenu;
    d.vu ||= evs.length > 0 || !introuvable;
    d.incomplet ||= incomplet;
    d.exclu ||=
      chaine.some((u) => (rencontresDe.get(u) ?? []).some((r) => r.estTestInterne)) ||
      adresses.some((x) => estAdresseDeTest(x, env));
  });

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
          take: MAX_LIGNES_ENTONNOIR + 1,
        }),
      ])
    : [[], []];
  const clientsTest = new Set(tests.map((t) => t.clientId));
  const devisDe = parCle(complet(devis), (v) => v.clientId);

  /** Pages dont un compte serait faux : tout y est « indisponible ». */
  const incompletes = new Set<string>();
  const pages = new Map<
    string,
    { personnes: number; tenus: number; lies: number; devis: number; s: number }
  >();
  for (const d of dossiers.values()) {
    if (d.exclu || (d.client && clientsTest.has(d.client))) continue;
    // Portée par la PREMIÈRE page de la personne, après les exclusions.
    if (!d.tenu && d.incomplet) incompletes.add(d.page);
    if (!d.vu) continue;
    const p = pages.get(d.page) ?? { personnes: 0, tenus: 0, lies: 0, devis: 0, s: 0 };
    pages.set(d.page, p);
    p.personnes += 1;
    if (!d.tenu) continue;
    p.tenus += 1;
    if (!d.client) continue;
    p.lies += 1;
    // Seuls les devis partis APRÈS l'arrivée reviennent à la page (sans date d'envoi :
    // l'acceptation). Un devis envoyé avant puis accepté après n'est pas à elle.
    const apres = (devisDe.get(d.client) ?? []).filter((v) => {
      const le = v.sentAt ?? v.acceptedAt;
      return le !== null && le >= d.depuis && le < coupure;
    });
    if (apres.length === 0) continue;
    p.devis += 1;
    const signee = apres.some(
      (v) =>
        v.journeeIa &&
        STATUTS_SIGNES.has(v.statut) &&
        v.acceptedAt !== null &&
        v.acceptedAt >= d.depuis &&
        v.acceptedAt < coupure,
    );
    if (signee) p.s += 1;
  }

  return [...pages].map(([page, p]) => {
    const tenus = incompletes.has(page) ? null : p.tenus;
    // Des personnes reçues sans fiche client : devis et signatures seraient sous-comptés.
    const lisible = tenus !== null && p.lies === p.tenus;
    return {
      page,
      personnes: p.personnes,
      tenus,
      devis: lisible ? p.devis : null,
      signees: lisible ? p.s : null,
    };
  });
}
