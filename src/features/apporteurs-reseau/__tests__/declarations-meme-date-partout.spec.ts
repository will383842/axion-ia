// PR A1 « La même date partout » (bug D2) : « Vos déclarations » et « Mes commissions » lisent la
// MÊME réservation (`reservationPourAffichage`), donc annoncent la MÊME date.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const presentations: unknown[] = [];
const reservations = new Map<string, unknown>();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { presentationEntreprise: { findMany: async () => presentations } },
}));
vi.mock("../reservation-presentation", () => ({
  lireReservations: async () => reservations,
  lireIdsEnGrace: async () => [],
}));
vi.mock("../file-attente", () => ({
  lireIdsEnAttente: async () => new Set(),
  consommerSiRedeclaration: vi.fn(),
}));
vi.mock("../prestation-presentation", () => ({
  etatPrestation: () => null,
  horsGrilleEnCours: () => false,
  lireCommissionsDesPresentations: async () => new Map(),
}));
vi.mock("../alerte-telegram", () => ({ alerterEntreprisePresentee: vi.fn() }));
vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn() }));
vi.mock("../presentations", () => ({
  creerPresentation: vi.fn(),
  nomComplet: () => "",
  presentationOccupe: () => false,
}));
vi.mock("../envois", () => ({ envoyer: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { etatPourApporteur } from "../declaration-regles";
import { lireDeclarationsDe } from "../declaration-entreprise";
import { assemblerEspaceCommissions } from "../espace-commissions-assemblage";
import { finReservation } from "../regle-attribution";

const ID = "p1";
const RECUE = new Date("2026-10-03T08:00:00Z");
const TERME = finReservation(RECUE);
const jour = (n: number) => new Date(RECUE.getTime() + n * 86_400_000);
const SIX_MOIS = new Date("2027-04-03T08:00:00Z");

function poser(
  statut: string,
  resa: Record<string, unknown> | null,
  contactEnvoyeAt: Date | null = jour(1),
) {
  presentations.length = 0;
  reservations.clear();
  presentations.push({
    id: ID,
    denomination: "MENUISERIE DURAND",
    recueAt: RECUE,
    statut,
    contactEnvoyeAt,
    protegeeJusquAt: SIX_MOIS,
  });
  if (resa) reservations.set(ID, { presentationId: ID, reserveeJusquAt: TERME, ...resa });
}

async function lesDeuxEcrans(maintenant: Date) {
  vi.setSystemTime(maintenant);
  const decl = (await lireDeclarationsDe("a"))[0]!;
  const resas = [...reservations.values()] as Array<{
    presentationId: string;
    reserveeJusquAt: Date;
    valideeAt: Date | null;
    rendezVousPrisAt: Date | null;
  }>;
  const p = presentations[0] as Parameters<
    typeof assemblerEspaceCommissions
  >[0]["presentations"][number];
  const espace = assemblerEspaceCommissions({
    apporteurId: "a",
    regimeTva: "assujetti",
    maintenant,
    presentations: [p],
    reservations: resas.map((r) => ({
      presentationId: r.presentationId,
      reserveeJusquAt: r.reserveeJusquAt,
      valideeAt: r.valideeAt ?? null,
      rendezVousPrisAt: r.rendezVousPrisAt ?? null,
    })),
    commissions: [],
    tronque: false,
  }).entreprises[0]!;
  return { decl, espace };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("une même présentation 2.8 : la même date dans les deux écrans", () => {
  // 60e jour = dernier instant de la réservation (le terme lui-même, inclus).
  const instants: Array<[string, Date]> = [
    ["1er", jour(1)],
    ["30e", jour(30)],
    ["60e", TERME],
  ];
  for (const [n, t] of instants) {
    it(`au ${n} jour : « Réservée » jusqu'à finReservation(recueAt)`, async () => {
      poser("reservee", {});
      const { decl, espace } = await lesDeuxEcrans(t);
      expect(decl.etat).toBe("reservee");
      expect(decl.jusquAu).toEqual(finReservation(RECUE));
      expect(espace.reserveeJusquAu).toEqual(finReservation(RECUE));
      expect(decl.jusquAu).toEqual(espace.reserveeJusquAu);
    });
  }

  it("`terminee` au 61e jour : état « terminee », date = terme, jamais une date future", async () => {
    poser("terminee", {});
    const { decl } = await lesDeuxEcrans(jour(61));
    expect(decl.etat).toBe("terminee");
    expect(decl.jusquAu).toEqual(TERME);
    expect(decl.jusquAu!.getTime()).toBeLessThan(jour(61).getTime());
  });

  it("rendez-vous pris au 58e jour, on est au 63e : « Réservée » sans date dans les deux écrans", async () => {
    poser("reservee", { rendezVousPrisAt: jour(58) });
    const { decl, espace } = await lesDeuxEcrans(jour(63));
    expect(decl.etat).toBe("reservee");
    expect(decl.jusquAu).toBeNull();
    expect(espace.etat).toBe("reservee");
    expect(espace.reserveeJusquAu).toBeNull();
  });

  it("les 30 jours de repos (echueAt) ne font pas « Réservée » chez l'apporteur lui-même", async () => {
    poser("reservee", { echueAt: TERME });
    const { decl } = await lesDeuxEcrans(jour(70));
    expect(decl.etat).toBe("expiree");
  });

  it("confirmée avec une ligne validée : « validee », à vous jusqu'à la protection", async () => {
    poser("confirmee", { valideeAt: jour(20) });
    const { decl } = await lesDeuxEcrans(jour(90));
    expect(decl.etat).toBe("validee");
    expect(decl.jusquAu).toEqual(SIX_MOIS);
  });
});

describe("apporteur 2.6 (sans ligne de réservation) : rien ne change", () => {
  const cas = ["reservee", "confirmee", "terminee", "deja_connue", "hors_champ"];
  const instants = [jour(1), jour(30), jour(61), jour(120), new Date("2027-05-01T00:00:00Z")];
  it("sortie de lireDeclarationsDe identique à l'état d'avant (instantané)", async () => {
    const sorties: unknown[] = [];
    for (const s of cas)
      for (const t of instants) {
        poser(s, null);
        vi.setSystemTime(t);
        const d = (await lireDeclarationsDe("a"))[0];
        const ancien = etatPourApporteur(presentations[0] as never, t);
        expect(d ? { etat: d.etat, jusquAu: d.jusquAu } : null).toEqual(ancien);
        sorties.push([s, t.toISOString(), d?.etat ?? null, d?.jusquAu?.toISOString() ?? null]);
      }
    expect(sorties).toMatchSnapshot();
  });
});
