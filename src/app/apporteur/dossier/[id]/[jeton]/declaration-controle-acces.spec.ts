/**
 * @vitest-environment node
 *
 * Déclaration d'entreprise : le lien est vérifié, puis l'accès est contrôlé, AVANT toute écriture.
 * VRAIE action, VRAIE garde (`refusActeEnEmprunt`), VRAI cookie signé. Doublés : `next/headers`,
 * `auth()`, Prisma et la couche qui écrit la déclaration. Données FICTIVES.
 *
 * Mutation qui rougit : retirer l'appel `refusActeEnEmprunt` de `declarerEntrepriseAction`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const JETON_PERSONNEL = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

const h = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  session: null as unknown,
  dossier: null as Record<string, unknown> | null,
  lireFiche: vi.fn(),
  traces: [] as Array<Record<string, unknown>>,
  declarerEntreprise: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: <T>(f: T) => f,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.cookie ? { name: n, value: h.cookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({ lireEtablissementParSiret: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.lireFiche(...a) },
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => {
        h.traces.push(a.data);
        return a.data;
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  declarerEntreprise: (...a: unknown[]) => h.declarerEntreprise(...a),
  MESSAGE_NEUTRE: "neutre",
}));

import { PREFIXE_NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import { JETON_EMPRUNT, signerEmprunt } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { MESSAGE_ACTE_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/message-signature";

import { declarerEntrepriseAction } from "./actions-declaration";

const FICHE = { prenom: "Camille", nom: "Durand", noteInterne: null as string | null };

function formulaire(jeton: string): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    id: ID,
    jeton,
    prevenue: "on",
    siret: "73282932000074",
    personnePrenom: "Claire",
    personneNomFamille: "Durand",
  }))
    fd.set(k, v);
  return fd;
}

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
  delete process.env["DATABASE_URL"];
  vi.clearAllMocks();
  h.traces = [];
  h.session = { user: { id: ADMIN, role: "admin" } };
  h.dossier = { id: ID, statut: "signe", restreint: false };
  h.lireFiche.mockResolvedValue(FICHE);
  h.declarerEntreprise.mockResolvedValue({ ok: true });
  h.cookie = signerEmprunt({
    adminId: ADMIN,
    apporteurId: ID,
    mode: "action",
    expireA: Math.floor(Date.now() / 1000) + 1800,
  })!;
});

describe("declarerEntrepriseAction : contrôle d'accès avant toute écriture", () => {
  it("acte réservé à l'apporteur : refus, rien n'est déclaré, le refus est au journal", async () => {
    expect(await declarerEntrepriseAction(formulaire(JETON_EMPRUNT))).toEqual({
      ok: false,
      message: MESSAGE_ACTE_EMPRUNT,
    });
    expect(h.declarerEntreprise).not.toHaveBeenCalled();
    expect(h.traces).toEqual([
      expect.objectContaining({
        adminUserId: ADMIN,
        action: "apporteur_reseau.emprunt_acte_refuse",
        targetId: ID,
        changes: { mode: "action", acte: "declaration_entreprise" },
      }),
    ]);
  });

  it("contrôle en panne : réponse neutre, rien n'est déclaré", async () => {
    h.lireFiche.mockRejectedValue(new Error("base indisponible"));
    expect(await declarerEntrepriseAction(formulaire(JETON_EMPRUNT))).toEqual({
      ok: false,
      message: "neutre",
    });
    expect(h.declarerEntreprise).not.toHaveBeenCalled();
  });

  it.each([JETON_EMPRUNT, JETON_PERSONNEL])(
    "lien qui n'ouvre rien (%s) : réponse neutre, avant le contrôle",
    async (jeton) => {
      h.dossier = null;
      expect(await declarerEntrepriseAction(formulaire(jeton))).toEqual({
        ok: false,
        message: "neutre",
      });
      expect(h.lireFiche).not.toHaveBeenCalled();
      expect(h.declarerEntreprise).not.toHaveBeenCalled();
      expect(h.traces).toEqual([]);
    },
  );

  it("parcours légitime : depuis son lien personnel, l'apporteur déclare", async () => {
    expect(await declarerEntrepriseAction(formulaire(JETON_PERSONNEL))).toEqual({ ok: true });
    expect(h.declarerEntreprise).toHaveBeenCalledTimes(1);
    expect(h.declarerEntreprise).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ siret: "73282932000074", personnePrenom: "Claire" }),
    );
    expect(h.traces).toEqual([]);
  });

  it("dossier d'essai posé par l'équipe : la déclaration reste possible", async () => {
    h.lireFiche.mockResolvedValue({ ...FICHE, noteInterne: `${PREFIXE_NOTE_ESSAI}12/12/2026` });
    expect(await declarerEntrepriseAction(formulaire(JETON_EMPRUNT))).toEqual({ ok: true });
    expect(h.declarerEntreprise).toHaveBeenCalledTimes(1);
  });
});
