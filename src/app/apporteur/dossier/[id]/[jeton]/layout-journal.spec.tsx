// @vitest-environment node
// Historique des connexions, lot 9 : ce que le layout de l'espace écrit, et ce qu'il n'écrit jamais.
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lire: vi.fn(),
  motif: vi.fn(),
  noter: vi.fn(),
  taches: [] as Array<() => Promise<void>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (f: () => Promise<void>) => h.taches.push(f) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lire(...a),
}));
vi.mock("@/features/apporteurs-reseau/journal-connexions", () => ({
  motifEchecLien: (...a: unknown[]) => h.motif(...a),
  noterConnexion: (...a: unknown[]) => h.noter(...a),
  entreeDepuisEntetes: () => ({ ip: "203.0.113.9", ua: "UA", pays: "FR", ville: null }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import Layout from "./layout";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

async function rendre(id = ID): Promise<string> {
  const el = await Layout({
    children: <p>ENFANT</p>,
    params: Promise.resolve({ id, jeton: JETON }),
  });
  const html = renderToStaticMarkup(el);
  for (const t of h.taches) await t();
  return html;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.taches.length = 0;
  h.noter.mockResolvedValue(undefined);
  h.motif.mockResolvedValue(null);
  h.lire.mockResolvedValue(null);
});

describe("layout de l'espace : ce qui est noté", () => {
  it("lien valide : une ouverture, avec la version du lien", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "signe", versionLien: 4 });
    await rendre();
    expect(h.noter).toHaveBeenCalledTimes(1);
    expect(h.noter).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: ID, evenement: "ouverture", versionLien: 4 }),
    );
  });

  it("mode restreint : une ouverture", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "resilie", versionLien: 2, restreint: true });
    await rendre();
    expect(h.noter).toHaveBeenCalledWith(expect.objectContaining({ evenement: "ouverture" }));
  });

  it("dossier refusé (page neutre) : echec_espace_ferme", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "refuse", versionLien: 1 });
    await rendre();
    expect(h.noter).toHaveBeenCalledWith(
      expect.objectContaining({ evenement: "echec_espace_ferme" }),
    );
  });

  it("ancien lien : echec_ancien_lien avec la version retrouvée", async () => {
    h.motif.mockResolvedValue({ evenement: "echec_ancien_lien", versionLien: 2 });
    await rendre();
    expect(h.noter).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: ID, evenement: "echec_ancien_lien", versionLien: 2 }),
    );
  });

  it("identifiant inconnu : aucun appel", async () => {
    h.motif.mockResolvedValue(null);
    await rendre();
    expect(h.noter).not.toHaveBeenCalled();
  });

  it("identifiant d'exemple : rien n'est lu, rien n'est noté", async () => {
    await rendre(ID_DOSSIER_EXEMPLE);
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.noter).not.toHaveBeenCalled();
  });

  it("l'écriture part dans after() : rien n'est écrit avant la fin du rendu", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "signe", versionLien: 4 });
    const el = await Layout({
      children: <p>x</p>,
      params: Promise.resolve({ id: ID, jeton: JETON }),
    });
    renderToStaticMarkup(el);
    expect(h.noter).not.toHaveBeenCalled();
    expect(h.taches).toHaveLength(1);
  });
});

describe("layout de l'espace : jamais bloquant", () => {
  it("noterConnexion qui rejette : l'enfant s'affiche quand même", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "signe", versionLien: 4 });
    h.noter.mockRejectedValue(new Error("journal en panne"));
    expect(await rendre()).toBe("<p>ENFANT</p>");
  });

  it("la lecture qui lève : l'enfant s'affiche quand même", async () => {
    h.lire.mockRejectedValue(new Error("base"));
    expect(await rendre()).toBe("<p>ENFANT</p>");
  });

  it("aucun HTML ajouté : seulement les enfants", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "signe", versionLien: 4 });
    expect(await rendre()).toBe("<p>ENFANT</p>");
  });
});

describe("administrateur : aucune écriture dans l'historique", () => {
  // La vue console (« Voir son espace ») est une route sans jeton, hors de ce layout. Elle ne doit
  // JAMAIS importer le journal : sinon une consultation par l'équipe passerait pour une connexion.
  const RACINES = [
    join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs"),
    join(process.cwd(), "src/components/admin/apporteurs/espace"),
  ];
  const fichiers = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === "__tests__" ? [] : fichiers(p);
      return /\.(tsx?|)$/.test(n) && !/\.spec\./.test(n) ? [p] : [];
    });

  it("aucun fichier de la console n'appelle ni n'importe l'écriture du journal", () => {
    const fautifs = RACINES.flatMap(fichiers).filter((f) =>
      /noterConnexion|journal-connexions(?!-lecture)/.test(readFileSync(f, "utf8")),
    );
    expect(fautifs).toEqual([]);
  });
});
