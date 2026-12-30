// Valider plusieurs primes en un geste : les droits, ce que l'écran propose et le rapport. La validation
// elle-même (`validerPrime`) est simulée ici ; contre Postgres : primes-en-lot-postgres. Données FICTIVES.
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const P = (n: number) => `9c1d0f3a-2b4e-4c8a-8f55-${String(n).padStart(12, "0")}`;

const h = vi.hoisted(() => ({
  role: "super_admin",
  paliers: true,
  primes: [] as Array<Record<string, unknown>>,
  valider: vi.fn(),
  trace: vi.fn(async (_args: unknown) => ({})),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: h.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-console", () => ({
  validerPrime: h.valider,
  validerPrimeAction: vi.fn(),
  refuserPrimeAction: vi.fn(),
  confirmerReprisePrimeAction: vi.fn(),
  garderPrimeAction: vi.fn(),
  relancerConstatAction: vi.fn(),
  reprendrePrimePourFraudeAction: vi.fn(),
  corrigerMontantPrimeAction: vi.fn(),
  deciderJourneeAction: vi.fn(),
  ramenerAuNiveauAction: vi.fn(),
  retablirPrimeAction: vi.fn(),
  retirerCorrectionAction: vi.fn(),
  creerPrimeManuelleAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  accordsManquants: async () => new Set<string>(),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallenge: async () => ({ id: CH, titre: "Challenge fictif", finLe: "2026-12-31" }),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-paliers", () => ({
  challengesPaliersActifs: () => h.paliers,
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async () =>
    new Map([
      ["A1", "autofacture"],
      ["A2", "autofacture"],
      ["A4", "ferme"],
    ]),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeMandatFacture: { findMany: async () => [] },
    challengePrime: {
      findMany: async ({ where }: { where: { id?: { in: string[] } } }) =>
        h.primes.filter((p) => !where.id || where.id.in.includes(p["id"] as string)),
    },
    apporteurReseau: {
      findMany: async () =>
        [1, 2, 3, 4].map((n) => ({
          id: `A${n}`,
          prenom: "Personne",
          nom: `N${n}`,
          signatureApporteur: { version: "2.6" },
        })),
    },
    activityLog: { create: h.trace },
    challengePrimeVersement: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
  },
}));

import PrimesPage from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page";
import { CaseDuLot } from "@/components/admin/apporteurs/challenges/CaseDuLot";
import { validerPrimesEnLot, validerPrimesEnLotAction } from "../actions-primes-lot";

const prime = (n: number, motif: string | null = null) => ({
  id: P(n),
  challengeId: CH,
  apporteurId: `A${n}`,
  statut: "a_valider",
  motif,
  nbJournees: 10,
  atteintLe: new Date("2026-12-15T00:00:00Z"),
});

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await PrimesPage({
      params: Promise.resolve({ adminPrefix: "x", id: CH }),
      searchParams: Promise.resolve(sp),
    }),
  );
const cochables = (html: string) =>
  [...html.matchAll(/<input type="checkbox"[^>]*name="prime" value="([^":]+):10:\d*"/g)].map(
    (m) => m[1],
  );

beforeEach(() => {
  h.trace.mockClear();
  h.role = "super_admin";
  h.paliers = true;
  // 2 : lien avec un client à expliquer ; 3 : contrat sans les primes ; 4 : challenge fermé à la personne.
  h.primes = [prime(1), prime(2, "[contrôle] lien_client : à vérifier"), prime(3), prime(4)];
  h.valider.mockReset().mockResolvedValue({ ok: true });
  h.redirect.mockReset();
});

describe("valider plusieurs primes : l'écran", () => {
  it("ne propose que les primes validables sans rien avoir à écrire", async () => {
    const html = await rendre();
    expect(cochables(html)).toEqual([P(1)]);
    expect(html).toContain('form="lot-primes"');
    expect(html).toContain("Valider en lot la prime de Personne N1");
    expect(html).toContain("Valider les primes cochées");
    // Aucune case cochée d'avance : chaque attestation est un geste.
    expect(html).not.toContain('checked=""');
    expect(html).not.toMatch(/virement fait/i);
  });

  it("la somme affichée part avec chaque formulaire « Valider » et avec la case du lot", async () => {
    h.primes = [{ ...prime(1), montantHtCents: 45_600 }];
    const html = await rendre();
    expect(html).toContain('name="montant" value="45600"');
    expect(html).toContain(`value="${P(1)}:10:45600"`);
  });

  it.each([
    ["paliers éteints", () => (h.paliers = false)],
    ["rôle sans le droit de valider", () => (h.role = "admin")],
  ])("%s : ni case ni bouton", async (_cas, regler) => {
    regler();
    const html = await rendre();
    expect(cochables(html)).toEqual([]);
    expect(html).not.toContain("Valider les primes cochées");
  });

  it("bouton désactivé pendant l'envoi, limite annoncée, case juste après le nom", async () => {
    const html = await rendre();
    // `aria-busy` : le bouton suit l'envoi en cours (`AdminSubmitButton`), un second clic ne part pas.
    expect(html).toMatch(/<button[^>]*aria-busy="false"[^>]*>Valider les primes cochées/);
    expect(html).toContain("30 primes au plus en une fois");
    const titres = [...html.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) =>
      m[1]!.replace(/<[^>]+>/g, ""),
    );
    expect(titres.indexOf("En lot")).toBe(1);
  });

  it("rapport : quand demander la facture, seulement si une prime est validée", async () => {
    expect(await rendre({ lot: "1" })).toContain("demandez sa facture à la personne");
    const rien = await rendre({ lot: "0", refus: `${P(1)}:litige` });
    expect(rien.split('role="status"')[1]!.split("</ul>")[0]).not.toContain("demandez sa facture");
  });

  it("rapport : le compte, chaque refus avec le nom et le motif ; rien d'inventé par l'adresse", async () => {
    const html = await rendre({
      lot: "2",
      refus: `${P(1)}:sous_seuil,inconnu:litige,${P(3)}:<b>inventé`,
    });
    expect(html).toContain("Primes validées : 2. Primes refusées : 2.");
    expect(html).toContain("Personne N1 : Le recompte est repassé sous le seuil");
    expect(html).toContain("Personne N3 : Validation impossible. Réessayez.");
    expect(html).not.toContain("inventé");
  });
});

it("la touche Entrée sur une case n'envoie pas le lot ; Espace garde son effet", () => {
  render(<CaseDuLot id={P(1)} nom="Personne N1" nbJournees={10} />);
  const c = screen.getByRole("checkbox");
  // `false` : l'effet du navigateur est arrêté.
  expect(fireEvent.keyDown(c, { key: "Enter" })).toBe(false);
  expect(fireEvent.keyDown(c, { key: " " })).toBe(true);
});

describe("valider plusieurs primes : l'action", () => {
  it("chaque prime repasse la validation seule : origine attestée, aucun lien ni complément", async () => {
    h.valider
      .mockResolvedValueOnce({ ok: false, code: "litige" })
      .mockRejectedValueOnce(new Error("panne"))
      .mockResolvedValueOnce({ ok: true });
    expect(await validerPrimesEnLot(CH, [P(1), P(2), P(3), P(1), P(9)])).toEqual({
      ok: true,
      validees: [P(3)],
      refusees: [
        { id: P(1), code: "litige" },
        { id: P(2), code: "technique" },
        { id: P(9), code: "inconnu" },
      ],
    });
    expect(h.valider.mock.calls).toEqual([1, 2, 3].map((n) => [P(n), true, "", null]));
    // Une trace par prime cochée, refus compris.
    expect(h.trace.mock.calls).toEqual(
      [
        [P(1), "litige"],
        [P(2), "technique"],
        [P(3), "validee"],
        [P(9), "inconnu"],
      ].map(([targetId, resultat]) => [
        {
          data: expect.objectContaining({
            action: "challenge_prime.validation_en_lot",
            targetId,
            changes: expect.objectContaining({ challengeId: CH, resultat }),
          }),
        },
      ]),
    );
  });

  it.each([
    ["role", () => (h.role = "admin"), [P(1)]],
    ["eteint", () => (h.paliers = false), [P(1)]],
    ["lot_vide", () => undefined, []],
    ["lot_trop_grand", () => undefined, Array.from({ length: 31 }, (_, i) => P(i + 1))],
  ])("refus %s : aucune validation", async (code, regler, ids) => {
    regler();
    expect(await validerPrimesEnLot(CH, ids)).toEqual({ ok: false, code });
    expect(h.valider).not.toHaveBeenCalled();
  });

  it("le formulaire renvoie vers le rapport", async () => {
    h.valider.mockResolvedValue({ ok: false, code: "litige" });
    const fd = new FormData();
    fd.set("challengeId", CH);
    fd.append("prime", `${P(1)}:10`);
    await validerPrimesEnLotAction(fd);
    const adresse = new URL(h.redirect.mock.calls[0]![0] as string, "http://x");
    expect(adresse.searchParams.get("lot")).toBe("0");
    expect(adresse.searchParams.get("refus")).toBe(`${P(1)}:litige`);
  });

  it("page restée ouverte : un autre nombre de Journées, ou aucun, n'est pas validé", async () => {
    const fd = new FormData();
    fd.set("challengeId", CH);
    fd.append("prime", `${P(1)}:6`);
    fd.append("prime", P(2));
    await validerPrimesEnLotAction(fd);
    const adresse = new URL(h.redirect.mock.calls[0]![0] as string, "http://x");
    expect(adresse.searchParams.get("refus")).toBe(`${P(1)}:compte_change,${P(2)}:compte_change`);
    expect(h.valider).not.toHaveBeenCalled();
  });
});
