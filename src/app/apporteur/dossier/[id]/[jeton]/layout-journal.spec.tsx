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
const e = vi.hoisted(() => ({
  emprunt: null as null | { adminId: string; apporteurId: string; mode: string; expireA: number },
  identite: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/emprunt/verification", () => ({
  empruntDeLaRequete: async () => e.emprunt,
  identiteEmprunt: (...a: unknown[]) => e.identite(...a),
}));
vi.mock("./_emprunt/BandeauEmprunt", () => ({
  BandeauEmprunt: (p: { prenom: string; nom: string; mode: string; essai: boolean }) => (
    <div data-bandeau={`${p.prenom} ${p.nom} ${p.mode} ${p.essai}`} />
  ),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import Layout from "./layout";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

async function rendre(id = ID, jeton = JETON): Promise<string> {
  const el = await Layout({
    children: <p>ENFANT</p>,
    params: Promise.resolve({ id, jeton }),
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
  e.emprunt = null;
  e.identite.mockResolvedValue({ prenom: "Camille", nom: "Durand", essai: false });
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
    expect((await rendre()).startsWith("<p>ENFANT</p>")).toBe(true);
  });

  it("la lecture qui lève : l'enfant s'affiche quand même", async () => {
    h.lire.mockRejectedValue(new Error("base"));
    expect(await rendre()).toBe("<p>ENFANT</p>");
  });
});

// Le journal ne dit pas QUELLE page a été vue : la ligne d'information est donc posée sur TOUTE page
// dont l'ouverture est notée (ADR 0051 § m). Une ouverture notée = l'information a été montrée.
describe("l'information sur le logiciel de suivi", () => {
  const LIGNE = "data-information-crm";
  const TITRE = "Votre contrat est aussi suivi dans notre logiciel (CRM) : ce qu’il reçoit";

  it("repliée par défaut : le titre seul est visible, texte et lien sont dans le dépliant", async () => {
    h.lire.mockResolvedValue({ id: ID, statut: "signe", versionLien: 4 });
    const html = await rendre();
    const depliant = /<details([^>]*)><summary([^>]*)>([^<]*)<\/summary>([\s\S]*)<\/details>/.exec(
      html,
    );
    expect(depliant).not.toBeNull();
    const [, attributs, resume, titre, dedans] = depliant!;
    expect(attributs).not.toMatch(/\sopen/);
    expect(titre!.replace(/&#x27;/g, "'")).toBe(TITRE);
    expect(resume).toContain("min-h-[48px]");
    expect(dedans).toContain("jamais l’adresse elle-même");
    expect(dedans).toContain('href="/fr/politique-confidentialite"');
  });

  it.each([
    ["dossier à remplir", { statut: "dossier_en_cours" }],
    ["à vérifier", { statut: "a_verifier" }],
    ["signé", { statut: "signe" }],
    ["accès limité", { statut: "resilie", restreint: true }],
  ])("%s : après la page, avec le lien sans fuite du lien personnel", async (_cas, x) => {
    h.lire.mockResolvedValue({ id: ID, versionLien: 4, ...x });
    const html = await rendre();
    expect(html.startsWith("<p>ENFANT</p><")).toBe(true);
    expect(html).toContain(LIGNE);
    expect(html).toContain("votre type d’activité (particulier ou société)");
    expect(html).toContain("jamais l’adresse elle-même");
    expect(html).toContain('href="/fr/politique-confidentialite"');
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(html).toContain('rel="noreferrer noopener"');
    expect(html).toContain("min-h-[48px]");
    expect(html).toContain("text-[18px]");
    expect(html).not.toContain(JETON);
    expect(html).not.toMatch(/<(input|button)|role="alert"/);
    expect(h.noter).toHaveBeenCalledWith(expect.objectContaining({ evenement: "ouverture" }));
  });

  it.each([
    ["espace fermé", { id: ID, statut: "refuse", versionLien: 1 }],
    ["lien non reconnu", null],
  ])("%s : aucune ligne, la page neutre ne dit rien", async (_cas, dossier) => {
    h.lire.mockResolvedValue(dossier);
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

describe("« voir en tant que » : le bandeau, jamais l'historique de l'apporteur", () => {
  it("session valide : bandeau au-dessus de la page, rien n'est noté", async () => {
    e.emprunt = { adminId: "a", apporteurId: ID, mode: "consultation", expireA: 1 };
    h.lire.mockResolvedValue({ id: ID, statut: "signe", versionLien: 4 });
    const html = await rendre(ID, "voir-en-tant-que");
    expect(html).toBe('<div data-bandeau="Camille Durand consultation false"></div><p>ENFANT</p>');
    expect(h.noter).not.toHaveBeenCalled();
    expect(h.motif).not.toHaveBeenCalled();
    expect(h.taches).toHaveLength(0);
  });
  it("sans session valide : la page seule (elle rend le 404 neutre), rien n'est noté", async () => {
    expect(await rendre(ID, "voir-en-tant-que")).toBe("<p>ENFANT</p>");
    expect(h.noter).not.toHaveBeenCalled();
    expect(h.taches).toHaveLength(0);
  });
});
