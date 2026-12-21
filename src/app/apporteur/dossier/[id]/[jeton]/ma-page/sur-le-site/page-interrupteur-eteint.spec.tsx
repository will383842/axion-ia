/**
 * @vitest-environment node
 *
 * Interrupteur « accord depuis l'espace » éteint : l'adresse directe renvoie vers l'accueil de l'espace
 * (jamais un écran vide). Allumé : l'écran sert comme avant.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  actif: false,
  dossier: null as unknown,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: (c: string) => {
    throw Object.assign(new Error(`REDIRECT:${c}`), { digest: "NEXT_REDIRECT" });
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", () => ({
  surLeSiteProposable: vi.fn(async () => true),
  slugPageProvisoireEnLigne: vi.fn(async () => null),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accordProvisoireSignature: "equipe.accord_provisoire_signature" },
  interrupteurEquipeActif: vi.fn(async () => h.actif),
}));
vi.mock("../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children?: unknown }) => <main>{children as never}</main>,
}));
vi.mock("./actions", () => ({ accorderSurLeSiteAction: vi.fn() }));

import SurLeSite from "./page";

const params = Promise.resolve({ id: ID, jeton: "jeton" });

beforeEach(() => {
  h.actif = false;
  h.dossier = { id: ID, prenom: "Marie", statut: "signe", restreint: undefined };
});

describe("ma-page/sur-le-site : interrupteur éteint", () => {
  it("renvoie vers l'accueil de l'espace", async () => {
    await expect(SurLeSite({ params })).rejects.toMatchObject({
      message: `REDIRECT:/apporteur/dossier/${ID}/jeton`,
    });
  });

  it("allumé : l'écran se rend, sans renvoi", async () => {
    h.actif = true;
    const html = renderToStaticMarkup(await SurLeSite({ params }));
    expect(html).toContain("Retour à mon espace");
  });
});
