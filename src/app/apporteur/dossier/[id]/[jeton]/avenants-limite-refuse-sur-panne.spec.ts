/**
 * @vitest-environment node
 *
 * Les trois actions d'acceptation d'avenant refusent (message générique) quand le limiteur est en panne.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  deciderAvenant: vi.fn(),
  deciderAvenantPage: vi.fn(),
  deciderAvenantAppel: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => h.checkRateLimit(...a),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/avenant/acceptation", () => ({
  deciderAvenant: h.deciderAvenant,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/acceptation", () => ({
  deciderAvenantPage: h.deciderAvenantPage,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/acceptation-appel", () => ({
  LIBELLE_REFUS_AVENANT_APPEL: {},
  deciderAvenantAppel: h.deciderAvenantAppel,
}));

const fd = () => {
  const f = new FormData();
  f.set("id", "123e4567-e89b-42d3-a456-426614174000");
  f.set("jeton", "a".repeat(43));
  return f;
};

const DECISIONS = [h.deciderAvenant, h.deciderAvenantPage, h.deciderAvenantAppel];

beforeEach(() => {
  h.checkRateLimit.mockReset().mockResolvedValue({ allowed: false, panne: true });
  for (const d of DECISIONS) d.mockReset().mockResolvedValue({ ok: true, statut: "accepte" });
});

/** Ce que voit la personne : le message rendu, ou l'adresse de la redirection. */
async function issueDe(chemin: string, action: string): Promise<string> {
  const mod = (await import(chemin)) as Record<string, (f: FormData) => Promise<unknown>>;
  try {
    return JSON.stringify(await mod[action]!(fd()));
  } catch (e) {
    return (e as Error).message;
  }
}

const PANNE =
  "Nous n'avons pas pu enregistrer votre demande pour le moment. Réessayez dans quelques minutes.";

describe.each([
  ["./avenant/actions", "accepterAvenantAction", PANNE, "Trop de demandes"],
  ["./avenant/actions", "declinerAvenantAction", PANNE, "Trop de demandes"],
  ["./avenant-page/actions", "accepterAvenantPageAction", "?refus=panne", "?refus=debit"],
  ["./avenant-page/actions", "declinerAvenantPageAction", "?refus=panne", "?refus=debit"],
  ["./avenant-appel/actions", "accepterAvenantAppelAction", "?refus=panne", "?refus=debit"],
  ["./avenant-appel/actions", "refuserAvenantAppelAction", "?refus=panne", "?refus=debit"],
])("%s, %s", (chemin, action, enPanne, enDepassement) => {
  it("limiteur en panne : refus, message de panne, aucune décision enregistrée", async () => {
    const issue = await issueDe(chemin, action);
    expect(h.checkRateLimit).toHaveBeenCalledTimes(1);
    expect(h.checkRateLimit.mock.calls[0]![1].surPanne).toBe("refuser");
    expect(issue).toContain(enPanne);
    expect(issue).not.toContain(enDepassement);
    for (const d of DECISIONS) expect(d).not.toHaveBeenCalled();
  });
  it("vrai dépassement : le message de limite, aucune décision enregistrée", async () => {
    h.checkRateLimit.mockResolvedValue({ allowed: false, panne: false });
    expect(await issueDe(chemin, action)).toContain(enDepassement);
    for (const d of DECISIONS) expect(d).not.toHaveBeenCalled();
  });
  it("témoin : limite non atteinte, la décision est bien appelée une fois", async () => {
    h.checkRateLimit.mockResolvedValue({ allowed: true, panne: false });
    await issueDe(chemin, action);
    expect(DECISIONS.reduce((n, d) => n + d.mock.calls.length, 0)).toBe(1);
  });
});

it("avenant n° 4 : l'action transmet l'empreinte de la fiche affichée, ou rien si la page n'en montre pas", async () => {
  h.checkRateLimit.mockResolvedValue({ allowed: true, panne: false });
  const { accepterAvenantAction } = await import("./avenant/actions");
  const avec = fd();
  avec.set("ficheLue", "a".repeat(64));
  await accepterAvenantAction(avec);
  expect(h.deciderAvenant.mock.calls[0]![0]).toMatchObject({ ficheLue: "a".repeat(64) });
  await accepterAvenantAction(fd());
  expect(h.deciderAvenant.mock.calls[1]![0]).not.toHaveProperty("ficheLue");
});
