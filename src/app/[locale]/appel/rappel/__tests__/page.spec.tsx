/** `/appel/rappel` : « C'est noté » exige la preuve posée par l'action, jamais un simple lien. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n) } : undefined),
  }),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("../../_v2027/Rappel", () => ({ CorpsRappel2027: () => null }));
vi.mock("../actions", () => ({ demanderUnRappel: async () => undefined }));

import { CHAMPS_RAPPEL, COOKIE_RAPPEL, COOKIE_RAPPEL_ENVOYE } from "@/lib/appel/rappel";

import PageRappel, { generateMetadata } from "../page";

const props = (q: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: "fr" }),
  searchParams: Promise.resolve(q),
});
const titre = async (q?: Record<string, string>) =>
  ((await generateMetadata(props(q))).title as { absolute: string }).absolute;

beforeEach(() => {
  jar.clear();
  vi.stubEnv("APPEL_RAPPEL_ACTIF", "true");
});

describe("/appel/rappel", () => {
  it("éteint : renvoi vers les créneaux", async () => {
    vi.stubEnv("APPEL_RAPPEL_ACTIF", "");
    await expect(PageRappel(props())).rejects.toThrow("REDIRECT /fr/appel");
  });

  it("lien ?envoye=1 sans preuve : aucune confirmation, renvoi vers les créneaux", async () => {
    await expect(PageRappel(props({ envoye: "1" }))).rejects.toThrow("REDIRECT /fr/appel");
    expect(await titre({ envoye: "1" })).not.toMatch(/enregistrée/);
  });

  it("avec la preuve : confirmation", async () => {
    jar.set(COOKIE_RAPPEL_ENVOYE, "1");
    const page = await PageRappel(props({ envoye: "1" }));
    expect(page.props.envoye).toBe(true);
    expect(await titre({ envoye: "1" })).toMatch(/enregistrée/);
  });

  it("le titre distingue saisie et erreur ; la page reste hors de Google", async () => {
    const saisie = await titre();
    jar.set(
      COOKIE_RAPPEL,
      JSON.stringify({ erreurs: { [CHAMPS_RAPPEL.nom]: "Indiquez votre nom." }, valeurs: {} }),
    );
    expect(await titre()).not.toBe(saisie);
    expect((await generateMetadata(props())).robots).toMatchObject({ index: false });
  });
});
