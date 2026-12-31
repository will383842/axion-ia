// [11-A1] « Mes outils », un seul moteur : éteint = écran d'aujourd'hui ; allumé (nouvel espace) = images du
// moteur du kit ; les images et l'archive sont fermées sans l'interrupteur, sans lien valide ou sans contrat.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({ statut: "signe", restreint: false, connu: true }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (_id: string, jeton: string) =>
    h.connu && jeton === "jeton-valide"
      ? {
          id: ID,
          prenom: "Marie",
          nom: "Dupont",
          statut: h.statut,
          restreint: h.restreint,
        }
      : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => ({ eligible: true, etat: "aucune", slug: null })),
  lireAccordPage: vi.fn(async () => "m"),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.1") }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));

import { MODE_EMPLOI } from "@/features/apporteurs-reseau/outils-communication";

import { GET as image } from "./[visuel]/png/route";
import Page from "./page";
import { GET as archive } from "./zip/route";

const rendre = async (requete: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
      searchParams: Promise.resolve(requete),
    }),
  );
const demander = (chemin = "general", jeton = "jeton-valide", q = "") =>
  image(new Request(`https://exemple.invalid/x${q}`), {
    params: Promise.resolve({ id: ID, jeton, visuel: chemin }),
  });
const allumer = () => {
  vi.stubEnv("APPORTEUR_OUTILS_COMMUNICATION_ENABLED", "true");
  vi.stubEnv("APPORTEUR_KIT_RESEAUX_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", ID);
};

beforeEach(() => {
  Object.assign(h, { statut: "signe", restreint: false, connu: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("écran", () => {
  it("interrupteur éteint : l'écran d'aujourd'hui, ancien et nouvel espace", async () => {
    expect(await rendre()).not.toContain("data-outils-unifies");
    allumer();
    vi.stubEnv("APPORTEUR_OUTILS_COMMUNICATION_ENABLED", "");
    expect(await rendre()).not.toContain("data-outils-unifies");
  });

  it("allumé mais ancien espace : rien ne change", async () => {
    allumer();
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    expect(await rendre()).not.toContain("data-outils-unifies");
  });

  it("signature : le mode d'emploi reste, dans un repli ; éteint, l'écran d'aujourd'hui", async () => {
    const texte = MODE_EMPLOI.signature.replace(/'/g, "&#x27;");
    allumer();
    const html = await rendre();
    const repli = [...html.matchAll(/<details[\s\S]*?<\/details>/g)].map((m) => m[0]);
    expect(repli.some((r) => r.includes("Où la coller ?") && r.includes(texte))).toBe(true);
    vi.stubEnv("APPORTEUR_OUTILS_COMMUNICATION_ENABLED", "");
    expect(await rendre()).not.toContain("data-outils-unifies");
  });

  it("allumé, nouvel espace : images du moteur, couleurs et mention au choix, bannières dans le kit", async () => {
    allumer();
    const html = await rendre({ couleurs: "vert", accord: "f" });
    expect(html).toContain("data-outils-unifies");
    expect(html).toContain("/outils/journee-ia/png?apercu=1&amp;couleurs=vert");
    expect(html).toContain("/outils/zip?accord=f&amp;couleurs=vert&amp;dl=1");
    expect(html).toContain("/supports/kit-reseaux?couleurs=vert");
    expect(html).toContain("Collaboratrice Axion-IA.com");
    expect(html).toContain("Marie Dupont");
    expect(html).not.toContain("<canvas");
  });
});

describe("images et archive", () => {
  it("fermées sans interrupteur, sur un identifiant inconnu, sans lien valide ou sans contrat", async () => {
    expect((await demander()).status).toBe(404);
    allumer();
    expect((await demander("inconnu")).status).toBe(404);
    expect((await demander("general", "jeton-d-un-autre")).status).toBe(404);
    h.restreint = true;
    expect((await demander()).status).toBe(404);
    h.restreint = false;
    h.statut = "a_signer";
    expect((await demander()).status).toBe(404);
  });

  it("ouvertes au signataire : PNG privé, téléchargement nommé, archive", async () => {
    allumer();
    const vu = await demander("general", "jeton-valide", "?dl=1&couleurs=prune");
    expect(vu.status).toBe(200);
    expect(vu.headers.get("content-type")).toBe("image/png");
    expect(vu.headers.get("cache-control")).toBe("private, no-store");
    expect(vu.headers.get("content-disposition")).toContain("axion-ia-general.png");
    const zip = await archive(new Request("https://exemple.invalid/x?dl=1"), {
      params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
    });
    expect(zip.status).toBe(200);
    expect(zip.headers.get("content-type")).toBe("application/zip");
    expect((await zip.arrayBuffer()).byteLength).toBeGreaterThan(50_000);
  }, 60_000);
});
