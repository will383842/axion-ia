// La page des réglages : éteinte = introuvable ; seul le super administrateur écrit.
import { renderToStaticMarkup } from "react-dom/server";
import { isValidElement, type ReactNode } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin",
  ecrire: vi.fn(async () => ({ change: true })),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role, peutEcrire: true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { challengeReglage: { findMany: async () => [] } },
}));
vi.mock("@/features/apporteurs-reseau/challenge-reglages", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/challenge-reglages")>()),
  ecrireReglageChallenge: h.ecrire,
}));

import { CLES_REGLAGES, REGLAGES_LUS } from "@/features/apporteurs-reseau/challenge-reglages";
import ReglagesChallengesPage from "../page";

const rendre = () =>
  ReglagesChallengesPage({
    params: Promise.resolve({ adminPrefix: "x" }),
    searchParams: Promise.resolve({}),
  });

/** La première action de formulaire de l'arbre rendu. */
function actionDe(n: ReactNode): ((fd: FormData) => Promise<void>) | null {
  if (Array.isArray(n)) {
    for (const e of n) {
      const a = actionDe(e);
      if (a) return a;
    }
    return null;
  }
  if (!isValidElement<{ action?: unknown; children?: ReactNode }>(n)) return null;
  if (n.type === "form") return n.props.action as (fd: FormData) => Promise<void>;
  return actionDe(n.props.children);
}

const saisie = () => {
  const fd = new FormData();
  fd.set("cle", "carence_jours");
  fd.set("valeur", "45");
  fd.set("motif", "essai");
  return fd;
};

beforeEach(() => {
  h.role = "super_admin";
  h.ecrire.mockClear();
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("page des réglages", () => {
  it("les trois anciens réglages allumés, le neuf éteint : introuvable", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
  });

  it("super administrateur : un formulaire ; l'écriture passe", async () => {
    const page = await rendre();
    const action = actionDe(page);
    expect(action).not.toBeNull();
    await expect(action!(saisie())).rejects.toThrow("retour=enregistre");
    expect(h.ecrire).toHaveBeenCalledWith({
      cle: "carence_jours",
      valeur: 45,
      auteur: "a1",
      motif: "essai",
    });
  });

  it("administrateur : lecture seule, et l'action refuse aussi côté serveur", async () => {
    const action = actionDe(await rendre())!;
    h.role = "admin";
    expect(renderToStaticMarkup(await rendre())).not.toContain("<form");
    await expect(action(saisie())).rejects.toThrow("erreur=role");
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("chaque réglage que rien ne lit encore le dit", async () => {
    const html = renderToStaticMarkup(await rendre());
    expect(html.split("pas encore utilisé par l").length - 1).toBe(
      CLES_REGLAGES.length - REGLAGES_LUS.length,
    );
  });
});
