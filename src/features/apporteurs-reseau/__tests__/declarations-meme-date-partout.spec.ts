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
import { texteEtat } from "../../../app/apporteur/dossier/[id]/[jeton]/textes-declaration";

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
    const { decl, espace } = await lesDeuxEcrans(jour(90));
    expect(decl.etat).toBe("validee");
    expect(decl.jusquAu).toEqual(SIX_MOIS);
    expect(espace.etat).toBe("validee");
    expect(espace.jusquAu).toEqual(SIX_MOIS);
    expect(espace.jusquAu).toEqual(decl.jusquAu);
  });

  it("confirmée, ligne validée, passée à `terminee` : « Terminée le » la FIN DE PROTECTION, pas le 60e jour", async () => {
    poser("terminee", { valideeAt: jour(20) });
    const { decl, espace } = await lesDeuxEcrans(jour(200));
    expect(decl.etat).toBe("terminee");
    expect(decl.jusquAu).toEqual(SIX_MOIS);
    expect(decl.jusquAu).not.toEqual(TERME);
    expect(espace.etat).toBe("terminee");
    expect(espace.jusquAu).toEqual(SIX_MOIS);
  });

  it("`terminee` sans validation : « Terminée le » le terme, dans les deux écrans", async () => {
    poser("terminee", {});
    const { decl, espace } = await lesDeuxEcrans(jour(61));
    expect(espace.etat).toBe("terminee");
    expect(espace.jusquAu).toEqual(TERME);
    expect(espace.jusquAu).toEqual(decl.jusquAu);
  });

  it("le texte de l'état est le même mot pour mot dans les deux écrans (texteEtat)", async () => {
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    poser("terminee", { valideeAt: jour(20) });
    const { decl, espace } = await lesDeuxEcrans(jour(200));
    expect(texteEtat(decl.etat, decl.jusquAu, fmt)).toBe(
      texteEtat(espace.etat, espace.jusquAu, fmt),
    );
    expect(texteEtat(decl.etat, decl.jusquAu, fmt)).toBe("Terminée le 2027-04-03");
    expect(texteEtat("validee", SIX_MOIS, fmt)).toBe("Validée, à vous jusqu'au 2027-04-03");
    expect(texteEtat("validee", SIX_MOIS, fmt, jour(20))).toBe(
      "Validée le 2026-10-23, à vous jusqu'au 2027-04-03",
    );
  });
});

describe("texteEtat sans date, et `terminee` validée sans fin de protection", () => {
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  it("une date null ou undefined : le libellé seul, jamais de date inventée", () => {
    expect(texteEtat("terminee", null, fmt)).toBe("Terminée");
    expect(texteEtat("terminee", undefined as unknown as null, fmt)).toBe("Terminée");
    expect(texteEtat("reservee", null, fmt)).toBe("Réservée");
    expect(texteEtat("reservee", undefined as unknown as null, fmt)).toBe("Réservée");
  });

  it("`terminee`, ligne validée, protegeeJusquAt null : jusquAu null, libellé seul (règle 3.4 bis)", async () => {
    poser("terminee", { valideeAt: jour(20) });
    (presentations[0] as { protegeeJusquAt: Date | null }).protegeeJusquAt = null;
    const { decl, espace } = await lesDeuxEcrans(jour(200));
    expect(decl.etat).toBe("terminee");
    expect(decl.jusquAu).toBeNull();
    expect(espace.jusquAu).toBeNull();
    expect(texteEtat(decl.etat, decl.jusquAu, (d) => d.toISOString())).toBe("Terminée");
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

  it("sortie ATTENDUE écrite en dur (pas calculée par le code testé) : « comme avant »", async () => {
    // recueAt 2026-10-03, contact envoyé, protection jusqu'au 2027-04-03 : seul le statut décide.
    const attendu: Record<string, Array<[string, string | null]>> = {
      // jour 1, 30, 61, 120 : dans la protection ; 2027-05-01 : au-delà.
      reservee: [
        ["reservee", "2027-04-03"],
        ["reservee", "2027-04-03"],
        ["reservee", "2027-04-03"],
        ["reservee", "2027-04-03"],
        ["expiree", "2027-04-03"],
      ],
      confirmee: [
        ["confirmee", "2027-04-03"],
        ["confirmee", "2027-04-03"],
        ["confirmee", "2027-04-03"],
        ["confirmee", "2027-04-03"],
        ["expiree", "2027-04-03"],
      ],
      // Sans réservation, « Expirée » seul : jamais la fin de protection (date future).
      terminee: Array(5).fill(["expiree", null]),
      deja_connue: Array(5).fill(["non_disponible", null]),
      hors_champ: Array(5).fill(["non_disponible", null]),
    };
    for (const s of cas)
      for (const [i, t] of instants.entries()) {
        poser(s, null);
        vi.setSystemTime(t);
        const d = (await lireDeclarationsDe("a"))[0]!;
        expect([d.etat, d.jusquAu ? d.jusquAu.toISOString().slice(0, 10) : null]).toEqual(
          attendu[s]![i],
        );
      }
  });
});

describe("2.6, `terminee` sans réservation : aucune date future sur les 3 écrans", () => {
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  it("Vos déclarations, accueil et Mes commissions n'annoncent aucune date future", async () => {
    poser("terminee", null);
    const maintenant = jour(61);
    const { decl, espace } = await lesDeuxEcrans(maintenant);
    // Vos déclarations
    expect(decl.etat).toBe("expiree");
    expect(decl.jusquAu).toBeNull();
    expect(texteEtat(decl.etat, decl.jusquAu, fmt)).toBe("Expirée");
    // Accueil de l'espace apporteur : même fonction, même texte.
    const accueil = etatPourApporteur(presentations[0] as never, maintenant);
    expect(accueil).toEqual({ etat: "expiree", jusquAu: null });
    expect(texteEtat(accueil!.etat, accueil!.jusquAu, fmt)).not.toContain("2027");
    // Mes commissions
    const dateFuture = (d: Date | null | undefined) =>
      d != null && d.getTime() > maintenant.getTime();
    expect(dateFuture(espace.jusquAu)).toBe(false);
    expect(dateFuture(espace.reserveeJusquAu)).toBe(false);
    expect(texteEtat(espace.etat, espace.jusquAu ?? null, fmt)).not.toContain("2027");
  });
});
