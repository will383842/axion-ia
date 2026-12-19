/**
 * @vitest-environment node
 *
 * PARCOURS COMPLET de l'offre de priorité, de la réception à l'échéance, sur UNE seule base en mémoire partagée par
 * `poserGarde`, le clic « Je prends cette demande » (`enregistrerClicGarde`) et le passage planifié (`passerGardes`).
 * Les heures sont celles de la source unique (`heureLimiteGarde`), horloge de Paris, été comme hiver : aucun test ne
 * lit l'horloge de la machine. Aucune donnée réelle : fiches fictives, adresses `.invalid`.
 *
 * `regimeDemande` rend toujours « non » tant que le lot L8 n'existe pas : le parcours injecte donc `suitLeRegime`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  allume: true,
  abonnes: [] as string[],
  /** Verrou d'un « SIREN » : les transactions de clic passent l'une après l'autre (comme le verrou consultatif). */
  file: Promise.resolve() as Promise<unknown>,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => etat.allume,
}));
vi.mock("../rappel-garde", () => ({ apporteursAvecRappel: async () => etat.abonnes }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h".repeat(64) }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
}));
vi.mock("../emails-garde", () => ({ envoyerEmailApporteurGarde: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/serialisation", () => ({
  OPTIONS_SERIALIZABLE: {},
  avecRelanceSerialisation: (f: () => Promise<unknown>) => f(),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  lireAvenantEnregistre: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-rendez-vous", () => ({
  validationParRendezVousActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/etablissement-presentation", () => ({
  enregistrerEtablissement: async () => undefined,
}));
// Seule `regleDe` est simulée : `finReservation` (durée de réservation, 60 jours) est la VRAIE fonction du code.
vi.mock("@/features/apporteurs-reseau/regle-attribution", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/regle-attribution")>()),
  regleDe: () => "rendez_vous",
}));

type Ligne = {
  id: string;
  memberId: string;
  apporteurId: string | null;
  submissionId: string;
  siren: string | null;
  siret: string | null;
  regime: string | null;
  gardeJusquAt: Date | null;
  promesseClientAt: Date | null;
  rappelGardeEnvoyeAt: Date | null;
  rappelPersonneAt: Date | null;
  rappelPersonneIssue: string | null;
  rappelAxionAt: Date | null;
  repriseAt: Date | null;
  repriseMotif: string | null;
  reprisePar: string | null;
  presentationId: string | null;
  creeAt: Date;
};
type Presentation = { id: string; apporteurId: string; siren: string; statut: string };

const base = vi.hoisted(() => ({
  lignes: [] as unknown[],
  presentations: [] as unknown[],
  reservations: [] as Array<Record<string, unknown>>,
  evenements: [] as Array<Record<string, unknown>>,
  soumissions: new Map<string, Record<string, unknown>>(),
}));
const lignes = () => base.lignes as Ligne[];
const presentations = () => base.presentations as Presentation[];

/** Filtre `where` minimal de Prisma : égalité, null, `not`, `in`, `gt`, `lte`, `OR`. */
function colle(o: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === "OR") return (v as Array<Record<string, unknown>>).some((w) => colle(o, w));
    const x = o[k];
    if (v === null) return x === null || x === undefined;
    if (v instanceof Date) return x instanceof Date && x.getTime() === v.getTime();
    if (typeof v === "object") {
      const c = v as { gt?: Date; lte?: Date; not?: unknown; in?: unknown[] };
      if (c.in) return c.in.includes(x);
      if ("not" in c) return c.not === null ? x !== null && x !== undefined : x !== c.not;
      if (c.gt) return x instanceof Date && x.getTime() > c.gt.getTime();
      if (c.lte) return x instanceof Date && x.getTime() <= c.lte.getTime();
      return true;
    }
    return x === v;
  });
}

vi.mock("../garde-occupation", () => ({
  /** Une AUTRE personne a-t-elle une présentation réservée ou suivie sur ce SIREN ? */
  occupeeParUnAutre: async (_db: unknown, e: { siren: string; apporteurId: string }) =>
    presentations().some(
      (p) =>
        p.siren === e.siren &&
        p.apporteurId !== e.apporteurId &&
        (p.statut === "reservee" || p.statut === "confirmee"),
    ),
}));

vi.mock("@/lib/prisma", () => {
  const demande = {
    findFirst: async (a: { where: Record<string, unknown> }) =>
      lignes().find((l) => colle(l as never, a.where)) ?? null,
    findMany: async (a: { where: Record<string, unknown> }) =>
      lignes().filter((l) => colle(l as never, a.where)),
    updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const cible = lignes().filter((l) => colle(l as never, a.where));
      for (const l of cible) Object.assign(l, a.data);
      return { count: cible.length };
    },
  };
  const tx = {
    $executeRaw: async () => 0,
    teamMemberDemande: demande,
    presentationEntreprise: {
      findMany: async (a: { where: Record<string, unknown> }) =>
        presentations().filter((p) => colle(p as never, a.where)),
      create: async (a: { data: Record<string, unknown> }) => {
        const p = { id: `p${presentations().length + 1}`, ...a.data } as Presentation;
        presentations().push(p);
        return { id: p.id };
      },
    },
    presentationReservation: {
      create: async (a: { data: Record<string, unknown> }) => {
        base.reservations.push(a.data);
        return {};
      },
    },
    submission: {
      findUnique: async (a: { where: { id: string } }) => base.soumissions.get(a.where.id) ?? null,
    },
    apporteurReseau: { findUnique: async () => ({ signatureApporteur: null }) },
  };
  return {
    prisma: {
      ...tx,
      teamMemberEvent: {
        create: async (a: { data: Record<string, unknown> }) => {
          base.evenements.push(a.data);
          return {};
        },
      },
      // Transaction sérialisée (comme le verrou par SIREN) ; annule les écritures si elle échoue.
      $transaction: (f: (t: typeof tx) => Promise<unknown>) => {
        const tour = etat.file.then(async () => {
          const avant = {
            lignes: lignes().map((l) => ({ ...l })),
            nbP: presentations().length,
            nbR: base.reservations.length,
          };
          try {
            return await f(tx);
          } catch (e) {
            avant.lignes.forEach((c, i) => Object.assign(lignes()[i]!, c));
            presentations().length = avant.nbP;
            base.reservations.length = avant.nbR;
            throw e;
          }
        });
        etat.file = tour.catch(() => undefined);
        return tour;
      },
    },
  };
});

import { finReservation } from "@/features/apporteurs-reseau/regle-attribution";
import { promesseClient } from "@/lib/equipe/garde-demande";
import { enregistrerClicGarde, MESSAGE_APRES_HEURE, MESSAGE_NON_RESERVABLE } from "../garde-clic";
import { MOTIF_DOUBLON_CLOS, MOTIF_OFFRE_CADUQUE } from "../garde-repository";
import {
  passerGardes,
  poserGarde,
  regimeDemande,
  type DependancesGardes,
  type LigneAGarder,
} from "../garde";

const SIREN = "123456789";
const OUI = async () => true;

/** Une ligne de demande vierge (créée à la réception, avant la pose de l'offre). */
function nouvelle(id: string, apporteurId: string, p: Partial<Ligne> = {}): Ligne {
  const l: Ligne = {
    id,
    memberId: "m1",
    apporteurId,
    submissionId: `s-${id}`,
    siren: SIREN,
    siret: null,
    regime: null,
    gardeJusquAt: null,
    promesseClientAt: null,
    rappelGardeEnvoyeAt: null,
    rappelPersonneAt: null,
    rappelPersonneIssue: null,
    rappelAxionAt: null,
    repriseAt: null,
    repriseMotif: null,
    reprisePar: null,
    presentationId: null,
    creeAt: new Date("2026-01-01T00:00:00.000Z"),
    ...p,
  };
  base.lignes.push(l);
  base.soumissions.set(l.submissionId, {
    companyName: "Atelier Démo",
    contactName: "Marie Durand",
    contactEmail: "marie@client.invalid",
    contactPhone: null,
  });
  return l;
}

/** Même base pour `poserGarde` et `passerGardes` (champs lus par `garde.ts`). */
function db() {
  const demande = {
    findFirst: async (a: { where: Record<string, unknown> }) =>
      lignes().find((l) => colle(l as never, a.where)) ?? null,
    findMany: async (a: { where: Record<string, unknown> }) =>
      lignes().filter((l) => colle(l as never, a.where)),
    updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const cible = lignes().filter((l) => colle(l as never, a.where));
      for (const l of cible) Object.assign(l, a.data);
      return { count: cible.length };
    },
  };
  return {
    teamMemberDemande: demande,
    teamMemberEvent: {
      create: async (a: { data: Record<string, unknown> }) => {
        base.evenements.push(a.data);
        return {};
      },
    },
    presentationEntreprise: {},
    submission: {
      findMany: async (a: { where: { id?: { in: string[] } } }) =>
        (a.where.id?.in ?? []).map((id) => ({ id, ...(base.soumissions.get(id) ?? {}) })),
      findUnique: async (a: { where: { id: string } }) => base.soumissions.get(a.where.id) ?? null,
    },
    teamMember: { findUnique: async () => ({ firstName: "Camille" }) },
    apporteurReseau: {
      findUnique: async () => ({ prenom: "Dominique", email: "dominique@exemple.invalid" }),
    },
    siteSetting: { findUnique: async () => null },
  } as unknown as Parameters<typeof passerGardes>[1];
}

function dep() {
  return {
    envoyer: vi.fn(async () => "envoye"),
    alerter: vi.fn(async () => "envoye"),
    priseEnCharge: vi.fn(async () => ({ ok: true })),
  } as unknown as DependancesGardes & {
    envoyer: ReturnType<typeof vi.fn>;
    alerter: ReturnType<typeof vi.fn>;
    priseEnCharge: ReturnType<typeof vi.fn>;
  };
}

const aGarder = (l: Ligne): LigneAGarder => ({
  id: l.id,
  memberId: l.memberId,
  apporteurId: l.apporteurId,
  siren: l.siren,
});

/** Réception de la demande `l` à l'instant `recue` : pose de l'offre sous régime allumé. */
async function recevoir(l: Ligne, recue: Date) {
  return poserGarde(aGarder(l), recue, null, db(), OUI);
}

const paris = (iso: string) => new Date(iso);

beforeEach(() => {
  etat.allume = true;
  etat.abonnes = [];
  etat.file = Promise.resolve();
  base.lignes = [];
  base.presentations = [];
  base.reservations = [];
  base.evenements = [];
  base.soumissions = new Map();
});

describe("tant que L8 n'existe pas : le régime n'est jamais suivi", () => {
  it("regimeDemande rend « non » : poserGarde ne pose rien par défaut, même interrupteur allumé", async () => {
    expect(await regimeDemande("a1", new Date("2026-12-14T09:00:00.000Z"))).toBe(false);
    const l = nouvelle("d1", "a1");
    const r = await poserGarde(aGarder(l), new Date("2026-12-14T09:00:00.000Z"), null, db());
    expect(r).toEqual({ statut: "hors_regime" });
    expect(l.regime).toBeNull();
    expect(l.gardeJusquAt).toBeNull();
  });
});

describe("heure limite de l'offre : posée par poserGarde (les cas purs de heureLimiteGarde sont dans src/lib/equipe/__tests__/garde-demande.spec.ts)", () => {
  it("hiver : reçue lundi 10 h → offre jusqu'à 18 h le jour même, promesse client + 1 h", async () => {
    const recue = paris("2026-12-14T09:00:00.000Z"); // 10 h Paris
    const l = nouvelle("d1", "a1");
    const r = await recevoir(l, recue);
    expect(r).toMatchObject({ statut: "garde" });
    expect(l.gardeJusquAt).toEqual(paris("2026-12-14T17:00:00.000Z")); // 18 h Paris
    expect(l.regime).toBe("garde_v3");
    expect(l.promesseClientAt).toEqual(promesseClient(l.gardeJusquAt as Date)); // + 1 h
    expect(l.promesseClientAt).toEqual(paris("2026-12-14T18:00:00.000Z"));
  });

  it("été : reçue lundi 10 h → 18 h le jour même (16 h UTC)", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-06-15T08:00:00.000Z"));
    expect(l.gardeJusquAt).toEqual(paris("2026-06-15T16:00:00.000Z"));
  });
});

describe("parcours : clic « Je prends cette demande »", () => {
  const entree = (demandeId: string, apporteurId: string, maintenant: Date) => ({
    demandeId,
    apporteurId,
    issue: "acceptee" as const,
    maintenant,
  });

  it("clic avant l'heure limite : acceptée, réservation 60 jours depuis le CLIC, l'échéance ne reprend rien", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z")); // limite 18 h
    const clic = paris("2026-12-14T15:59:59.000Z"); // 16 h 59 min 59 s Paris
    expect(await enregistrerClicGarde(entree("d1", "a1", clic))).toEqual({ ok: true, deja: false });
    expect(l.rappelPersonneAt).toEqual(clic);
    expect(presentations()).toHaveLength(1);
    expect(base.reservations[0]).toMatchObject({
      reserveeJusquAt: finReservation(clic),
    });
    // Le passage planifié, après l'heure limite, ne reprend pas une offre acceptée.
    const d = dep();
    const r = await passerGardes(paris("2026-12-14T17:30:00.000Z"), db(), d);
    expect(r).toEqual({ rappels: 0, reprises: 0 });
    expect(l.repriseAt).toBeNull();
    expect(d.priseEnCharge).not.toHaveBeenCalled();
    expect(d.alerter).not.toHaveBeenCalled();
  });

  it("clic à l'heure limite pile ou après : refus propre, rien n'est écrit, même sans passage de reprise", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    for (const t of [
      "2026-12-14T17:00:00.000Z",
      "2026-12-14T17:00:01.000Z",
      "2026-12-15T09:00:00.000Z",
    ]) {
      const r = await enregistrerClicGarde(entree("d1", "a1", paris(t)));
      expect(r).toMatchObject({ ok: false, raison: "apres_heure", message: MESSAGE_APRES_HEURE });
    }
    expect(l.rappelPersonneAt).toBeNull();
    expect(presentations()).toHaveLength(0);
    expect(base.reservations).toHaveLength(0);
  });

  it("un second clic rend « déjà noté » : une seule présentation", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    await enregistrerClicGarde(entree("d1", "a1", paris("2026-12-14T10:00:00.000Z")));
    const r = await enregistrerClicGarde(entree("d1", "a1", paris("2026-12-14T10:00:05.000Z")));
    expect(r).toEqual({ ok: true, deja: true });
    expect(presentations()).toHaveLength(1);
  });

  it("l'offre d'un autre apporteur ne se prend pas avec un autre identifiant", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    const r = await enregistrerClicGarde(entree("d1", "a2", paris("2026-12-14T10:00:00.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "refus" });
    expect(presentations()).toHaveLength(0);
  });

  it("deux apporteurs cliquent en même temps sur la même entreprise : UN SEUL gagne, l'autre est refusé sans rien écrire", async () => {
    // Deux demandes pour le même SIREN, offres posées toutes deux (rien n'est encore réservé à la réception).
    const a = nouvelle("dA", "a1");
    const b = nouvelle("dB", "a2");
    const recue = paris("2026-12-14T09:00:00.000Z");
    expect((await recevoir(a, recue)).statut).toBe("garde");
    expect((await recevoir(b, recue)).statut).toBe("garde");

    const clic = paris("2026-12-14T10:00:00.000Z");
    const [ra, rb] = await Promise.all([
      enregistrerClicGarde(entree("dA", "a1", clic)),
      enregistrerClicGarde(entree("dB", "a2", clic)),
    ]);
    const gagnants = [ra, rb].filter((r) => r.ok);
    const perdants = [ra, rb].filter((r) => !r.ok);
    expect(gagnants).toHaveLength(1);
    expect(perdants).toHaveLength(1);
    expect(perdants[0]).toMatchObject({
      ok: false,
      raison: "non_reservable",
      message: MESSAGE_NON_RESERVABLE,
    });
    expect(presentations()).toHaveLength(1);
    expect(base.reservations).toHaveLength(1);
    // Le gagnant a son acceptation écrite ; le perdant n'a ni acceptation ni présentation (transaction annulée).
    const [gagnante, perdante] = ra.ok ? [a, b] : [b, a];
    expect(gagnante.rappelPersonneAt).toEqual(clic);
    expect(gagnante.presentationId).not.toBeNull();
    expect(perdante.rappelPersonneAt).toBeNull();
    expect(perdante.presentationId).toBeNull();
    // LIMITE : le verrou réel par SIREN (verrou consultatif Postgres) n'est pas exercé ici. `occupeeParUnAutre`
    // et la file `$transaction` sont simulés en mémoire : ce test prouve la logique d'issue, pas l'exclusion
    // mutuelle, qui relève d'un test d'intégration sur une vraie base.
  });

  it("deux apporteurs, l'un a déjà une réservation à la réception de l'autre : l'autre est pris en charge par la Société, sans offre", async () => {
    const a = nouvelle("dA", "a1");
    await recevoir(a, paris("2026-12-14T09:00:00.000Z"));
    await enregistrerClicGarde(entree("dA", "a1", paris("2026-12-14T09:30:00.000Z")));
    const b = nouvelle("dB", "a2");
    const r = await recevoir(b, paris("2026-12-14T10:00:00.000Z"));
    expect(r).toEqual({ statut: "prise_en_charge" });
    expect(b.promesseClientAt).toBeNull();
    expect(b.repriseMotif).toBe(MOTIF_OFFRE_CADUQUE);
    expect(b.repriseAt).toEqual(paris("2026-12-14T10:00:00.000Z"));
  });
});

describe("parcours : échéance sans clic", () => {
  it("l'offre échue revient à la Société : reprise datée de l'heure limite, prise en charge art. 3.5, alerte interne, aucun e-mail", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z")); // limite 18 h Paris = 17 h UTC
    const d = dep();
    // Avant l'heure : rien.
    expect(await passerGardes(paris("2026-12-14T16:59:59.000Z"), db(), d)).toEqual({
      rappels: 0,
      reprises: 0,
    });
    expect(l.repriseAt).toBeNull();
    // À l'heure limite pile, le passage reprend.
    const r = await passerGardes(paris("2026-12-14T17:00:00.000Z"), db(), d);
    expect(r).toEqual({ rappels: 0, reprises: 1 });
    expect(l.repriseAt).toEqual(paris("2026-12-14T17:00:00.000Z")); // datée de l'heure limite, pas du passage
    expect(l.repriseMotif).toBe(MOTIF_OFFRE_CADUQUE);
    expect(l.reprisePar).toBe("systeme");
    expect(d.priseEnCharge).toHaveBeenCalledWith(SIREN, null, paris("2026-12-14T17:00:00.000Z"));
    expect(d.alerter).toHaveBeenCalledTimes(1);
    expect(d.envoyer).not.toHaveBeenCalled();
    // Idempotent : un second passage ne double rien.
    await passerGardes(paris("2026-12-14T17:05:00.000Z"), db(), d);
    expect(d.priseEnCharge).toHaveBeenCalledTimes(1);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("après l'échéance, le clic est refusé même si le passage n'a pas encore tourné ; et après la reprise aussi", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    const tard = paris("2026-12-14T17:00:30.000Z");
    const e = { demandeId: "d1", apporteurId: "a1", issue: "acceptee" as const, maintenant: tard };
    expect(await enregistrerClicGarde(e)).toMatchObject({ ok: false, raison: "apres_heure" });
    await passerGardes(tard, db(), dep());
    expect(await enregistrerClicGarde(e)).toMatchObject({ ok: false, raison: "apres_heure" });
    expect(presentations()).toHaveLength(0);
  });

  it("reçue vendredi 17 h : l'offre tient tout le week-end et n'échoit que lundi 11 h", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-18T16:00:00.000Z"));
    const d = dep();
    expect((await passerGardes(paris("2026-12-20T12:00:00.000Z"), db(), d)).reprises).toBe(0);
    expect((await passerGardes(paris("2026-12-21T09:59:59.000Z"), db(), d)).reprises).toBe(0);
    expect((await passerGardes(paris("2026-12-21T10:00:00.000Z"), db(), d)).reprises).toBe(1);
    expect(l.repriseAt).toEqual(paris("2026-12-21T10:00:00.000Z"));
  });
});

describe("parcours : interrupteur equipe.garde_demandes ÉTEINT", () => {
  it("le clic reste ouvert pour une offre déjà posée (interrupteur coupé après la pose)", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    etat.allume = false;
    const r = await enregistrerClicGarde({
      demandeId: "d1",
      apporteurId: "a1",
      issue: "acceptee",
      maintenant: paris("2026-12-14T12:00:00.000Z"),
    });
    expect(r).toEqual({ ok: true, deja: false });
    expect(presentations()).toHaveLength(1);
  });

  it("aucune NOUVELLE offre : la demande née sous régime est reprise tout de suite par la Société, sans heure limite", async () => {
    etat.allume = false;
    const l = nouvelle("d1", "a1");
    const r = await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    expect(r).toEqual({ statut: "prise_en_charge" });
    expect(l.gardeJusquAt).toBeNull();
    expect(l.promesseClientAt).toBeNull();
    expect(l.repriseMotif).toBe(MOTIF_OFFRE_CADUQUE);
  });

  it("l'échéance d'une offre déjà posée se ferme : e-mail apporteur COUPÉ (rappel compris), alerte interne CONSERVÉE", async () => {
    const l = nouvelle("d1", "a1");
    etat.abonnes = ["a1"]; // l'apporteur a demandé le rappel
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    etat.allume = false;
    const d = dep();
    // 17 h 30 UTC... avant : dans l'heure du rappel (limite 17 h UTC, rappel dès 16 h UTC) → aucun rappel, éteint.
    expect(await passerGardes(paris("2026-12-14T16:30:00.000Z"), db(), d)).toEqual({
      rappels: 0,
      reprises: 0,
    });
    expect(l.rappelGardeEnvoyeAt).toBeNull();
    const r = await passerGardes(paris("2026-12-14T17:30:00.000Z"), db(), d);
    expect(r.reprises).toBe(1);
    expect(l.repriseMotif).toBe(MOTIF_OFFRE_CADUQUE);
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("allumé, le même cas envoie bien le rappel à l'apporteur abonné (témoin : la coupure vient de l'interrupteur)", async () => {
    const l = nouvelle("d1", "a1");
    etat.abonnes = ["a1"];
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    const d = dep();
    const r = await passerGardes(paris("2026-12-14T16:30:00.000Z"), db(), d);
    expect(r.rappels).toBe(1);
    expect(d.envoyer).toHaveBeenCalledTimes(1);
  });
});

describe("parcours : apporteur de TEST (fiche de test détectée)", () => {
  it("l'offre échue d'une fiche de test est reprise (rien n'est supprimé) mais SANS alerte interne", async () => {
    const l = nouvelle("d1", "a1");
    base.soumissions.set(l.submissionId, {
      companyName: "Atelier Démo",
      contactName: "Prénom Fictif",
      contactEmail: "prenom.fictif@axion-ia.com",
      contactPhone: null,
    });
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    const d = dep();
    const r = await passerGardes(paris("2026-12-14T17:30:00.000Z"), db(), d);
    expect(r.reprises).toBe(1);
    expect(l.repriseAt).not.toBeNull();
    expect(d.alerter).not.toHaveBeenCalled();
  });

  it("une vraie fiche, dans le même cas, alerte (témoin)", async () => {
    const l = nouvelle("d1", "a1");
    await recevoir(l, paris("2026-12-14T09:00:00.000Z"));
    const d = dep();
    await passerGardes(paris("2026-12-14T17:30:00.000Z"), db(), d);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });
});

describe("parcours : doublon fermé sans prise en charge ni texte de l'article 3.5", () => {
  it("une seconde demande du même apporteur pour la même entreprise est rattachée sans offre, puis fermée avec l'offre d'origine", async () => {
    const premiere = nouvelle("d1", "a1");
    await recevoir(premiere, paris("2026-12-14T09:00:00.000Z")); // limite 18 h
    const doublon = nouvelle("d2", "a1");
    const r = await recevoir(doublon, paris("2026-12-14T11:00:00.000Z"));
    expect(r).toEqual({ statut: "doublon" });
    expect(doublon.promesseClientAt).toBeNull(); // aucune promesse client : aucun bouton
    expect(doublon.gardeJusquAt).toEqual(premiere.gardeJusquAt); // même échéance que l'origine
    // Aucun bouton : un clic sur le doublon est refusé.
    expect(
      await enregistrerClicGarde({
        demandeId: "d2",
        apporteurId: "a1",
        issue: "acceptee",
        maintenant: paris("2026-12-14T12:00:00.000Z"),
      }),
    ).toMatchObject({ ok: false, raison: "refus" });

    // À l'échéance : l'origine est reprise ; le doublon est FERMÉ, sans prise en charge ni alerte.
    const d = dep();
    const res = await passerGardes(paris("2026-12-14T17:30:00.000Z"), db(), d);
    expect(res.reprises).toBe(1); // l'origine seulement
    expect(doublon.repriseAt).toEqual(paris("2026-12-14T17:00:00.000Z"));
    expect(doublon.repriseMotif).toBe(MOTIF_DOUBLON_CLOS);
    expect(doublon.repriseMotif).not.toBe(MOTIF_OFFRE_CADUQUE);
    expect(d.priseEnCharge).toHaveBeenCalledTimes(1); // celle de l'origine, pas du doublon
    expect(d.alerter).toHaveBeenCalledTimes(1);
    const actions = base.evenements.filter(
      (e) => (e.details as { demandeId?: string }).demandeId === "d2",
    );
    expect(actions.map((e) => e.action)).toEqual(["demande.doublon_clos"]);
    // Aucun texte de l'article 3.5 (prise en charge) ne figure dans ce que le doublon écrit.
    expect(JSON.stringify(actions)).not.toMatch(/3\.5|prise_en_charge|caduque|garde_echue/);
  });
});
