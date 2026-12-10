// [F2b] Onglet Outils : « Ma page web » n'apparaît que pour une page EN LIGNE, avec un texte
// prêt à publier (adresse + mention contractuelle) et le lien vers « Ma page web ». Serveur seulement.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  vue: {} as Record<string, unknown>,
  accord: "m" as "m" | "f",
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: ID,
    prenom: "Marie",
    nom: "Dupont",
    statut: "signe",
    restreint: false,
  })),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => h.vue),
  lireAccordPage: vi.fn(async () => h.accord),
}));

import { SITE_URL } from "@/lib/site-url";

import Page from "./page";

const params = { params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) };
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const enLigne = { eligible: true, etat: "en_ligne", slug: "marie-lyon" };

beforeEach(() => {
  h.vue = { ...enLigne };
  h.accord = "m";
});

describe("section « Ma page web »", () => {
  it("page en ligne : titre, phrase, texte prêt à publier, lien vers Ma page web", async () => {
    const html = renderToStaticMarkup(await Page(params));
    const t = texte(html);
    expect(t).toContain("Ma page web");
    expect(t).toContain("Un texte prêt à publier, si vous le souhaitez.");
    expect(t).toContain("Vous pouvez le modifier librement.");
    expect(html).toContain("<textarea");
    expect(html).toContain("readOnly");
    expect(html).toContain(
      `Ma page de présentation est en ligne sur le site d&#x27;Axion-IA.com : ${SITE_URL}/fr/equipe/marie-lyon`,
    );
    expect(t).toContain("Apporteur d'affaires indépendant — réseau Axion-IA.com");
    expect(html).toContain(`href="/apporteur/dossier/${ID}/jeton-valide/ma-page"`);
    expect(t).toContain("Mon QR code et ma page web");
  });

  it("accord féminin : la mention est au féminin", async () => {
    h.accord = "f";
    const html = renderToStaticMarkup(await Page(params));
    expect(html).toContain(
      `/fr/equipe/marie-lyon\nApporteuse d&#x27;affaires indépendante — réseau Axion-IA.com</textarea>`,
    );
  });

  it.each([
    ["aucune page", { eligible: true, etat: "aucune", slug: null }],
    ["en relecture", { eligible: true, etat: "en_relecture", slug: null }],
    ["retirée", { eligible: true, etat: "retiree", slug: null }],
    ["en ligne sans adresse", { eligible: true, etat: "en_ligne", slug: null }],
    ["non éligible", { eligible: false, etat: "aucune", slug: null }],
  ])("%s : aucune section, le reste de la page est intact", async (_c, vue) => {
    h.vue = vue;
    const t = texte(renderToStaticMarkup(await Page(params)));
    expect(t).not.toContain("Un texte prêt à publier");
    expect(t).not.toContain("Mon QR code et ma page web");
    expect(t).toContain("Mes outils de communication");
  });

  it("lecture de la page en échec : la page des outils s'affiche quand même", async () => {
    const mod = await import("@/features/apporteurs-reseau/page-equipe-lecture");
    vi.mocked(mod.lireVuePageEquipe).mockRejectedValueOnce(new Error("base indisponible"));
    const t = texte(renderToStaticMarkup(await Page(params)));
    expect(t).toContain("Mes outils de communication");
    expect(t).not.toContain("Un texte prêt à publier");
  });
});
