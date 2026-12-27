// Les sept actions des entreprises présentées qui passent par `sessionEcriture` : administrateurs
// seulement, action par action. Un refus ne lit rien, n'écrit rien et ne rend aucune donnée.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ auth: vi.fn(), acces: vi.fn() }));

vi.mock("@/auth", () => ({ auth: h.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/admin/${p}` }));
/** Toute lecture ou écriture de données passe par ce témoin. */
const temoin = vi.hoisted(() => () => {
  h.acces();
  return Promise.resolve({ ok: false, message: "témoin", signalements: [] });
});
vi.mock("@/lib/prisma", () => ({
  prisma: { crmReseauDementi: { create: temoin, updateMany: temoin } },
}));
vi.mock("../presentations", () => ({
  REPONSES: [],
  apercuReponse: temoin,
  confirmerPresentation: temoin,
  creerPresentation: temoin,
  dementirPresentation: temoin,
  lireSignalements: temoin,
  noterPresentation: temoin,
  repondrePresentation: temoin,
}));
vi.mock("../annuaire", () => ({ lireEtablissementParSiret: temoin }));
vi.mock("../contact-auto", () => ({ rendreDisponible: temoin }));
vi.mock("../manquement", () => ({ constaterManquement: temoin }));
vi.mock("../validation-rendez-vous", () => ({}));
vi.mock("../interrupteur-rendez-vous", () => ({}));

import {
  apercuReponseAction,
  confirmerPresentationAction,
  creerPresentationAction,
  dementirPresentationAction,
  noterPresentationAction,
  repondreAction,
  verifierSirenAction,
} from "../actions-presentations";

const ID = "11111111-1111-4111-8111-111111111111";
const INITIAL = { etat: "initial" } as const;

function fd(): FormData {
  const f = new FormData();
  f.set("id", ID);
  f.set("confirmer", "oui");
  f.set("note", "note");
  return f;
}

const saisie = { id: ID, confirmer: false } as Parameters<typeof apercuReponseAction>[0] & {
  confirmer: boolean;
};

const ACTIONS: ReadonlyArray<[string, () => Promise<unknown>]> = [
  ["verifierSirenAction", () => verifierSirenAction("12345678900012")],
  ["creerPresentationAction", () => creerPresentationAction(INITIAL, fd())],
  ["apercuReponseAction", () => apercuReponseAction(saisie)],
  ["repondreAction", () => repondreAction(saisie)],
  ["confirmerPresentationAction", () => confirmerPresentationAction(INITIAL, fd())],
  ["dementirPresentationAction", () => dementirPresentationAction(INITIAL, fd())],
  ["noterPresentationAction", () => noterPresentationAction(INITIAL, fd())],
];

const REFUS = { etat: "erreur", message: "Votre rôle ne permet pas de gérer les apporteurs." };

beforeEach(() => {
  vi.clearAllMocks();
});

describe.each(ACTIONS)("%s", (_nom, action) => {
  it.each(["editor", "reader", "secretaire", "responsable_qualite", "inconnu", undefined])(
    "rôle %s : refus seul, aucune donnée touchée",
    async (role) => {
      h.auth.mockResolvedValue({ user: { id: "u1", role } });
      expect(await action()).toEqual(REFUS);
      expect(h.acces).not.toHaveBeenCalled();
    },
  );

  it.each(["admin", "super_admin"])("rôle %s : la garde laisse passer", async (role) => {
    h.auth.mockResolvedValue({ user: { id: "u1", role } });
    // La suite (saisie incomplète ici) peut échouer : seule la garde est éprouvée.
    const r = await action().catch(() => null);
    expect(r).not.toEqual(REFUS);
  });
});
