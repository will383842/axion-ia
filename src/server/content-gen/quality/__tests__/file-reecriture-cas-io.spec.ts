/**
 * Tests : branchement réel de la file de réécriture (tout est simulé : aucune base, aucun Redis,
 * aucun appel Claude).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const tx = { articleTranslation: { findFirst: vi.fn() } };
  return {
    tx,
    prisma: {
      $transaction: vi.fn(async (fn: (t: unknown) => Promise<unknown>) => fn(tx)),
      contentGenJob: { findMany: vi.fn() },
      article: { findMany: vi.fn() },
      refusReecriture: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async () => ({})),
      },
    },
    redis: {
      get: vi.fn(),
      set: vi.fn(),
      incr: vi.fn(),
      expire: vi.fn(),
      incrbyfloat: vi.fn(),
    },
    porte: vi.fn(),
    conformite: vi.fn(),
    dossier: vi.fn(),
    verifier: vi.fn(),
    ecrire: vi.fn(),
    claude: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/lib/redis", () => ({ redis: m.redis }));
vi.mock("../../porte-qualite-mise-a-jour-io", () => ({ controlerMiseAJourPorte: m.porte }));
vi.mock("../../equipe/conformite", () => ({ controlerConformite: m.conformite }));
vi.mock("../../equipe/mise-a-jour-reel", () => ({
  phrasesAVerifier: () => ["Une phrase chiffrée de 12 % à vérifier."],
}));
vi.mock("../../fact-check/fidelite-llm-sources", () => ({
  jugerAvecClaude: vi.fn(),
  rechercherFichesPertinentes: vi.fn(),
}));
vi.mock("../../fact-check/faits-offre", () => ({ faitsReferenceOffre: vi.fn() }));
vi.mock("../../fact-check/verificateur-deux-phases", () => ({
  constituerDossierPreuves: m.dossier,
  verifierTexteFinal: m.verifier,
}));
vi.mock("../../providers/blog-claude", () => ({ genererTexteBlogClaude: m.claude }));
const porteurs = vi.hoisted(() => {
  let n = 0;
  return { creer: vi.fn(async () => ({ jobId: `job-${++n}`, contentType: "blog" })) };
});
vi.mock("../../providers/job-porteur", () => ({ creerJobPorteur: porteurs.creer }));
vi.mock("../../../seo-pilotage/actions/journal", () => ({ ecrireCorpsJournalise: m.ecrire }));

import { REGLE_CHIFFRES_SOURCES } from "../../kb/chiffres-verifies";
import {
  dependancesFileCas,
  ecrireTexteSurPorteSure,
  preparerHtmlReecrit,
  SYSTEME_REECRITURE_CAS,
  systemeReecritureCas,
} from "../file-reecriture-cas-io";
import type { CasPublie } from "../file-reecriture-cas";

const MAINTENANT = new Date("2026-11-29T10:00:00Z");
const CAS: CasPublie = {
  id: "a1",
  slug: "cas-a1",
  titre: "Démarche concrète",
  html: "<p>ancien</p>",
  essais: 0,
};
const NOUVEAU = "<h2>Démarche</h2><p>nouveau texte</p>";

beforeEach(() => {
  vi.clearAllMocks();
  m.porte.mockResolvedValue({ action: "autoriser", verdict: {}, avertissements: [] });
  m.conformite.mockResolvedValue({ actif: true, decision: "publier", constats: [], coutUsd: 0.01 });
  m.dossier.mockResolvedValue({ preuves: [], recherches: 0, coutUsd: 0.02 });
  m.verifier.mockResolvedValue({ aRetirer: [], coutUsd: 0.03 });
  m.tx.articleTranslation.findFirst.mockResolvedValue({ body: CAS.html });
  m.ecrire.mockResolvedValue({ id: "j" });
});

describe("preparerHtmlReecrit", () => {
  it("retire les clôtures de code et le h1", () => {
    const sortie = preparerHtmlReecrit("```html\n<h1>Titre</h1><h2>Etape</h2><p>Texte</p>\n```");
    expect(sortie).not.toMatch(/```|<h1/i);
    expect(sortie).toContain("<h2>Etape</h2>");
  });

  it("retire le HTML dangereux (script)", () => {
    const sortie = preparerHtmlReecrit('<p>ok</p><script>alert(1)</script><p onclick="x()">b</p>');
    expect(sortie).not.toMatch(/script|onclick/i);
  });
});

describe("prompt système", () => {
  it("reprend la règle des chiffres, les mots interdits, le financement et la règle de ville", () => {
    expect(SYSTEME_REECRITURE_CAS).toContain(REGLE_CHIFFRES_SOURCES);
    expect(SYSTEME_REECRITURE_CAS).toMatch(/garanti/);
    expect(SYSTEME_REECRITURE_CAS).toMatch(/FINANCEMENT/);
    expect(SYSTEME_REECRITURE_CAS).toMatch(/partout en France/);
    expect(SYSTEME_REECRITURE_CAS).not.toMatch(/Grenoble/);
    expect(SYSTEME_REECRITURE_CAS).toMatch(/lien <a href>/);
    expect(systemeReecritureCas(CAS).startsWith(SYSTEME_REECRITURE_CAS)).toBe(true);
  });
});

describe("dependancesFileCas", () => {
  it("reserverQuota : INCR atomique, rend la valeur réservée", async () => {
    m.redis.incr.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    const d = dependancesFileCas(MAINTENANT);
    expect(await d.reserverQuota()).toBe(1);
    expect(await d.reserverQuota()).toBe(2);
    expect(m.redis.incr).toHaveBeenCalledWith("cas-reecriture:nb:2026-11-29");
  });

  it("noter : compte le coût et l'essai, sans toucher au compteur du jour", async () => {
    await dependancesFileCas(MAINTENANT).noter({ articleId: "a1", coutUsd: 0.4 });
    expect(m.redis.incr).toHaveBeenCalledTimes(1);
    expect(m.redis.incr).toHaveBeenCalledWith("cas-reecriture:essais:a1");
    expect(m.redis.incrbyfloat).toHaveBeenCalledWith("cas-reecriture:cout:2026-11-29", 0.4);
  });

  it("reecrire rend un HTML nettoyé (sans clôture de code ni h1)", async () => {
    m.claude.mockResolvedValue({ output: "```html\n<h1>T</h1><p>corps</p>\n```", costUsd: 0.2 });
    const r = await dependancesFileCas(MAINTENANT).reecrire({ cas: CAS, problemes: ["x"] });
    expect(r.html).toBe("<p>corps</p>");
    expect(r.coutUsd).toBe(0.2);
  });

  it("le motif d'un refus est gardé (borné) pour l'essai suivant", async () => {
    await dependancesFileCas(MAINTENANT).consignerRefus?.({
      cas: CAS,
      html: "<p>n</p>",
      raison: "Contrôle des démarches concrètes : étapes absentes ".repeat(100),
    });
    const appel = m.redis.set.mock.calls.find((c) => String(c[0]).includes(":motif:"));
    expect(appel?.[0]).toBe("cas-reecriture:motif:a1");
    expect(String(appel?.[1]).length).toBeLessThanOrEqual(600);
    expect(appel?.[2]).toBe("EX");
  });

  it("reecrire : le motif de l'essai précédent est dans la consigne de rédaction", async () => {
    m.claude.mockResolvedValue({ output: "<p>corps</p>", costUsd: 0.2 });
    await dependancesFileCas(MAINTENANT).reecrire({
      cas: { ...CAS, essais: 1, motifPrecedent: "étapes absentes" },
      problemes: [],
    });
    const s = (m.claude.mock.calls.at(-1)![0] as { systemPrompt: string }).systemPrompt;
    expect(s).toContain("étapes absentes");
    expect(s).toMatch(/refusé/i);
  });

  it("reecrire : sans motif, aucune section de motif", async () => {
    m.claude.mockResolvedValue({ output: "<p>corps</p>", costUsd: 0.2 });
    await dependancesFileCas(MAINTENANT).reecrire({ cas: CAS, problemes: [] });
    const s = (m.claude.mock.calls.at(-1)![0] as { systemPrompt: string }).systemPrompt;
    expect(s).not.toMatch(/essai précédent/i);
  });

  it("un porteur de coût DISTINCT par article, réutilisé pour le même article", async () => {
    m.claude.mockResolvedValue({ output: "<p>corps</p>", costUsd: 0.2 });
    porteurs.creer.mockClear();
    m.claude.mockClear();
    const d = dependancesFileCas(MAINTENANT);
    await d.reecrire({ cas: CAS, problemes: [] });
    await d.reecrire({ cas: { ...CAS, id: "a2" }, problemes: [] });
    await d.reecrire({ cas: CAS, problemes: [] });
    // Un porteur partagé ferait refuser les articles suivants (« plafond_job »).
    expect(porteurs.creer).toHaveBeenCalledTimes(2);
    const jobs = m.claude.mock.calls.map((c) => (c[0] as { jobId: string }).jobId);
    expect(jobs[0]).not.toBe(jobs[1]);
    expect(jobs[2]).toBe(jobs[0]);
  });

  describe("enregistrer", () => {
    const enregistrer = () =>
      dependancesFileCas(MAINTENANT).enregistrer({ cas: CAS, html: NOUVEAU });

    it("écrit quand porte, conformité, vérification des faits et corps courant sont bons", async () => {
      expect(await enregistrer()).toBe(true);
      expect(m.ecrire).toHaveBeenCalledOnce();
      // coût de la vérification ajouté au coût du jour
      expect(m.redis.incrbyfloat).toHaveBeenCalledWith(
        "cas-reecriture:cout:2026-11-29",
        expect.closeTo(0.06, 5),
      );
    });

    it("fournit à la porte les données réelles de l'article (date de publication, réponse directe, point clé)", async () => {
      const cas = {
        ...CAS,
        datePublication: new Date("2026-10-03T08:00:00Z"),
        directAnswer: "Réponse directe réelle.",
        keyTakeaway: "Point clé réel.",
      };
      await dependancesFileCas(MAINTENANT).enregistrer({ cas, html: NOUVEAU });
      expect(m.porte).toHaveBeenCalledWith(
        expect.objectContaining({
          titre: CAS.titre,
          datePublished: "2026-10-03",
          directAnswer: "Réponse directe réelle.",
          keyTakeaway: "Point clé réel.",
        }),
        "mise_a_jour",
      );
    });

    it("données absentes : la porte les reçoit absentes (null), jamais inventées", async () => {
      await enregistrer();
      expect(m.porte).toHaveBeenCalledWith(
        expect.objectContaining({ datePublished: null, directAnswer: null, keyTakeaway: null }),
        "mise_a_jour",
      );
    });

    it("dossier fourni : pas de nouveau dossier ; les méta partent au journal", async () => {
      const dossier = { preuves: [], refusees: 0, recherches: 1, coutUsd: 0.5, sources: [] };
      const ok = await ecrireTexteSurPorteSure({
        cas: CAS,
        html: NOUVEAU,
        contentType: "blog_article",
        maintenant: MAINTENANT,
        obtenirPorteur: async () => ({ jobId: "j1", contentType: "blog" }) as never,
        prefixeCle: "essai",
        dossier,
        metaTitre: "Titre",
        metaDescription: "Description",
      });
      expect(ok).toBe(true);
      expect(m.dossier).not.toHaveBeenCalled();
      expect(m.verifier).toHaveBeenCalledWith(expect.objectContaining({ dossier }));
      expect(m.ecrire).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ metaTitle: "Titre", metaDescription: "Description" }),
      );
      // le dossier déjà payé n'est pas recompté : conformité + vérification seulement
      expect(m.redis.incrbyfloat).toHaveBeenCalledWith(
        "essai:cout:2026-11-29",
        expect.closeTo(0.04, 5),
      );
    });

    it("clés de coût en plus : incrémentées sans expiration, même si l'écriture est refusée", async () => {
      m.verifier.mockResolvedValue({ aRetirer: ["Une phrase"], coutUsd: 0.03 });
      const ok = await ecrireTexteSurPorteSure({
        cas: CAS,
        html: NOUVEAU,
        contentType: "blog_article",
        maintenant: MAINTENANT,
        obtenirPorteur: async () => ({ jobId: "j1", contentType: "blog" }) as never,
        prefixeCle: "essai",
        clesCoutEnPlus: ["essai:campagne:cout"],
      });
      expect(ok).toBe(false);
      expect(m.redis.incrbyfloat).toHaveBeenCalledWith(
        "essai:campagne:cout",
        expect.closeTo(0.06, 5),
      );
      expect(m.redis.expire).not.toHaveBeenCalledWith("essai:campagne:cout", expect.anything());
    });

    it("sans dossier ni méta : dossier constitué, aucune méta transmise", async () => {
      expect(await enregistrer()).toBe(true);
      expect(m.dossier).toHaveBeenCalledOnce();
      const entree = m.ecrire.mock.calls[0]![1] as Record<string, unknown>;
      expect(entree).not.toHaveProperty("metaTitle");
      expect(entree).not.toHaveProperty("metaDescription");
    });

    it("refuse si la porte rend « inerte »", async () => {
      m.porte.mockResolvedValue({ action: "inerte" });
      expect(await enregistrer()).toBe(false);
      expect(m.ecrire).not.toHaveBeenCalled();
    });

    it("refuse si la porte rend « retenir »", async () => {
      m.porte.mockResolvedValue({ action: "retenir", raison: "x" });
      expect(await enregistrer()).toBe(false);
      expect(m.ecrire).not.toHaveBeenCalled();
    });

    it("refuse si la conformité ne dit pas « publier » (mots interdits, ville, prix…)", async () => {
      m.conformite.mockResolvedValue({
        actif: true,
        decision: "relecture-humaine",
        constats: [],
        coutUsd: 0,
      });
      expect(await enregistrer()).toBe(false);
      expect(m.verifier).not.toHaveBeenCalled();
      expect(m.ecrire).not.toHaveBeenCalled();
    });

    it("refuse si la conformité est éteinte (« inchange »)", async () => {
      m.conformite.mockResolvedValue({
        actif: false,
        decision: "inchange",
        constats: [],
        coutUsd: 0,
      });
      expect(await enregistrer()).toBe(false);
      expect(m.ecrire).not.toHaveBeenCalled();
    });

    it("refuse si une phrase chiffrée est à retirer (faits non confirmés)", async () => {
      m.verifier.mockResolvedValue({ aRetirer: ["Une phrase"], coutUsd: 0.03 });
      expect(await enregistrer()).toBe(false);
      expect(m.ecrire).not.toHaveBeenCalled();
    });

    it("refuse si la vérification des faits plante : texte non vérifié", async () => {
      m.verifier.mockRejectedValue(new Error("panne"));
      expect(await enregistrer()).toBe(false);
      expect(m.ecrire).not.toHaveBeenCalled();
    });

    it("refuse si le corps a changé depuis la lecture (relu dans la transaction)", async () => {
      m.tx.articleTranslation.findFirst.mockResolvedValue({ body: "<p>modifié entre-temps</p>" });
      expect(await enregistrer()).toBe(false);
      expect(m.ecrire).not.toHaveBeenCalled();
    });
  });
});
