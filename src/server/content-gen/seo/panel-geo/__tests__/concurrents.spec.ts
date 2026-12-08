import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  analyserMentions,
  analyserSaisie,
  CONCURRENTS_MAX,
  construireReponseGardee,
  CONFIG_VIDE,
  lireConfigConcurrents,
  saisieDepuisConfig,
  TEXTE_MAX,
} from "../concurrents";
import { deciderEnregistrementConcurrents } from "../depot-concurrents";
import { tachePanelGeo } from "../panel";
import { LISTE_PROPOSEE } from "../panel-questions";
import {
  cleMois,
  enregistrerConcurrents,
  garderReponse,
  moisAvant,
  PREFIXE_REPONSES,
  reponsesDuMois,
} from "../stockage-concurrents";

// Noms INVENTÉS : aucun vrai concurrent dans le dépôt public.
const SAISIE =
  "Société Exemple | exemple-un.test | Exemple Un\nAutre Marque | https://www.marque-deux.test/accueil";

describe("analyserSaisie : une ligne par concurrent, tout validé avant écriture", () => {
  it("lit nom, domaines normalisés et alias", () => {
    const r = analyserSaisie(SAISIE);
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    expect(r.concurrents[0]).toEqual({
      id: "societe-exemple",
      nom: "Société Exemple",
      domaines: ["exemple-un.test"],
      alias: ["Exemple Un"],
    });
    expect(r.concurrents[1]!.domaines).toEqual(["marque-deux.test"]);
  });
  it("refuse : liste vide, trop longue, nom court ou doublon, domaine invalide ou domaine d'Axion-IA, trop d'alias", () => {
    expect(analyserSaisie("  \n ")).toEqual({ ok: false, raison: "liste_vide" });
    const trop = Array.from(
      { length: CONCURRENTS_MAX + 1 },
      (_, i) => `Marque ${i} | m${i}.test`,
    ).join("\n");
    expect(analyserSaisie(trop)).toEqual({ ok: false, raison: "trop_de_concurrents" });
    expect(analyserSaisie("X | a.test")).toEqual({ ok: false, raison: "nom_invalide" });
    expect(analyserSaisie("Marque A | a.test\nmarque a | b.test")).toEqual({
      ok: false,
      raison: "nom_invalide",
    });
    expect(analyserSaisie("Marque A | pas un domaine")).toEqual({
      ok: false,
      raison: "domaine_invalide",
    });
    expect(analyserSaisie("Marque A | axion-ia.com")).toEqual({
      ok: false,
      raison: "domaine_invalide",
    });
    expect(analyserSaisie("Marque A | sous.axion-ia.com")).toEqual({
      ok: false,
      raison: "domaine_invalide",
    });
    expect(analyserSaisie("Marque A | a.test | b,c,d,e,f,g")).toEqual({
      ok: false,
      raison: "alias_invalide",
    });
  });
});

describe("lireConfigConcurrents : éteint par défaut, illisible = éteint", () => {
  it("aucune liste par défaut ; actif exigé ET au moins un concurrent", () => {
    expect(lireConfigConcurrents(undefined)).toBe(CONFIG_VIDE);
    expect(lireConfigConcurrents(null)).toBe(CONFIG_VIDE);
    expect(lireConfigConcurrents({ actif: false, concurrents: [{ id: "a", nom: "A" }] })).toBe(
      CONFIG_VIDE,
    );
    expect(lireConfigConcurrents({ actif: true, concurrents: [] })).toBe(CONFIG_VIDE);
    expect(lireConfigConcurrents({ actif: true })).toBe(CONFIG_VIDE);
    // La liste de QUESTIONS du panel, lue par erreur sous cette clé, ne l'allume pas.
    expect(lireConfigConcurrents({ version: "v1", validee: true, questions: [] })).toBe(
      CONFIG_VIDE,
    );
    expect(
      lireConfigConcurrents({
        actif: true,
        concurrents: [{ id: "a", nom: "A", domaines: ["a.test"] }],
      }).actif,
    ).toBe(true);
  });
  it("le formulaire se pré-remplit même liste éteinte", () => {
    expect(
      saisieDepuisConfig({
        actif: false,
        concurrents: [{ id: "a", nom: "A Marque", domaines: ["a.test"], alias: ["AM"] }],
      }),
    ).toEqual({ actif: false, texte: "A Marque | a.test | AM" });
    expect(saisieDepuisConfig(null)).toEqual({ actif: false, texte: "" });
  });
});

describe("analyserMentions : mot entier dans le texte, domaine exact dans les liens", () => {
  const config = lireConfigConcurrents({
    actif: true,
    concurrents: [
      {
        id: "societe-exemple",
        nom: "Société Exemple",
        domaines: ["exemple-un.test"],
        alias: ["Exemple Un"],
      },
      { id: "autre", nom: "Autre Marque", domaines: [], alias: [] },
    ],
  });
  it("nom sans accent ni casse, alias, lien avec ou sans nom", () => {
    const m = analyserMentions(
      "Pour se former, SOCIETE EXEMPLE et Axion IA proposent des cursus. Voir aussi exemple un.",
      ["https://www.exemple-un.test/formation", "https://axion-ia.com/fr/tarifs"],
      config,
    );
    expect(m.axion).toEqual({ texte: true, lien: true });
    expect(m.concurrents[0]).toEqual({ id: "societe-exemple", texte: true, lien: true });
    expect(m.concurrents[1]).toEqual({ id: "autre", texte: false, lien: false });
  });
  it("nommé sans lien ; lien sans être nommé", () => {
    const sans = analyserMentions("Autre Marque est citée.", [], config);
    expect(sans.concurrents[1]).toEqual({ id: "autre", texte: true, lien: false });
    const lien = analyserMentions("Aucun nom ici.", ["https://exemple-un.test/x"], config);
    expect(lien.concurrents[0]).toEqual({ id: "societe-exemple", texte: false, lien: true });
  });
  it("pas de faux positif : mot contenu dans un autre, domaine qui le contient seulement", () => {
    const m = analyserMentions(
      "Un autre marquement et des axiomes.",
      ["https://faux-exemple-un.test/", "https://axion-ia.com.evil.test/"],
      config,
    );
    expect(m.axion).toEqual({ texte: false, lien: false });
    expect(m.concurrents.every((c) => !c.texte && !c.lien)).toBe(true);
  });
});

describe("construireReponseGardee", () => {
  it("borne le texte et la question", () => {
    const r = construireReponseGardee({
      date: "2026-12-01",
      questionId: "Q1",
      moteur: "openai",
      question: "q".repeat(500),
      texte: "t".repeat(TEXTE_MAX + 50),
      urls: [],
      config: CONFIG_VIDE,
    });
    expect(r.texte).toHaveLength(TEXTE_MAX);
    expect(r.question).toHaveLength(300);
  });
});

function fausseBase() {
  const valeurs = new Map<string, unknown>();
  const updateMany = vi.fn(async () => ({ count: 0 }));
  const upsert = vi.fn(
    async (a: { where: { key: string }; update: { value: unknown } }) =>
      void valeurs.set(a.where.key, a.update.value),
  );
  const prisma = {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        valeurs.has(a.where.key) ? { value: valeurs.get(a.where.key) } : null,
      upsert,
      updateMany,
    },
  } as never;
  return { valeurs, upsert, updateMany, prisma };
}

describe("stockage : sans migration, un mois par ligne, 3 mois conservés", () => {
  const rep = (date: string, moteur = "openai") =>
    construireReponseGardee({
      date,
      questionId: "Q1",
      moteur,
      question: "q",
      texte: "Réponse avec Axion-IA.",
      urls: [],
      config: CONFIG_VIDE,
    });
  it("remplace la réponse du même jour, même question, même moteur (idempotent)", async () => {
    const b = fausseBase();
    await garderReponse(b.prisma, rep("2026-12-01"));
    await garderReponse(b.prisma, rep("2026-12-01"));
    await garderReponse(b.prisma, rep("2026-12-01", "gemini"));
    expect(reponsesDuMois(b.valeurs.get(cleMois("2026-12-01")))).toHaveLength(2);
  });
  it("vide (sans supprimer) les mois de plus de 3 mois (borne exacte)", async () => {
    const b = fausseBase();
    await garderReponse(b.prisma, rep("2026-12-08"));
    expect(moisAvant("2026-12-08", 3)).toBe("2026-09");
    expect(moisAvant("2026-01-15", 2)).toBe("2025-11");
    expect(b.updateMany).toHaveBeenCalledWith({
      where: { key: { startsWith: PREFIXE_REPONSES, lt: `${PREFIXE_REPONSES}2026-09` } },
      data: { value: { reponses: [] } },
    });
  });
  it("enregistrerConcurrents : rien n'est écrit si la saisie est refusée", async () => {
    const b = fausseBase();
    expect(await enregistrerConcurrents(b.prisma, "X", true)).toMatchObject({ issue: "refuse" });
    expect(b.upsert).not.toHaveBeenCalled();
    expect(await enregistrerConcurrents(b.prisma, SAISIE, true)).toMatchObject({
      issue: "enregistre",
      nb: 2,
    });
  });
  it("décision : réservé aux administrateurs ; panne ≠ refus", async () => {
    const b = fausseBase();
    for (const role of ["editor", "reader", ""]) {
      expect(
        await deciderEnregistrementConcurrents({
          role,
          liste: SAISIE,
          actif: true,
          prisma: b.prisma,
        }),
      ).toBe("geo_interdit");
    }
    expect(b.upsert).not.toHaveBeenCalled();
    expect(
      await deciderEnregistrementConcurrents({
        role: "admin",
        liste: 42,
        actif: true,
        prisma: b.prisma,
      }),
    ).toBe("geo_refuse");
    expect(
      await deciderEnregistrementConcurrents({
        role: "admin",
        liste: SAISIE,
        actif: false,
        prisma: b.prisma,
      }),
    ).toBe("geo_desactive");
    expect(
      await deciderEnregistrementConcurrents({
        role: "super_admin",
        liste: SAISIE,
        actif: true,
        prisma: b.prisma,
      }),
    ).toBe("geo_enregistre");
    const casse = {
      contentGenConfig: {
        upsert: async () => {
          throw new Error("db");
        },
      },
    } as never;
    expect(
      await deciderEnregistrementConcurrents({
        role: "admin",
        liste: SAISIE,
        actif: true,
        prisma: casse,
      }),
    ).toBe("geo_indisponible");
  });
});

// ── La tâche du panel : garde le texte SEULEMENT si la liste est validée ─────────────────────────
const LUNDI = () => new Date("2026-11-30T08:17:00Z");
const VALIDEE = { version: "v1", validee: true, questions: LISTE_PROPOSEE.questions };
const REPONSE = {
  content: [
    {
      type: "text",
      text: "Société Exemple et Axion-IA proposent des formations.",
      citations: [{ url: "https://exemple-un.test/a" }],
    },
  ],
  usage: { input_tokens: 1000, output_tokens: 200, server_tool_use: { web_search_requests: 1 } },
};

function prismaTache(configConcurrents: unknown) {
  const base = fausseBase();
  const create = vi.fn(async () => ({}));
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn(async (a: { where: { key: string } }) => {
        if (a.where.key === "geo_panel") return { value: { actif: true } };
        if (a.where.key === "geo_panel_questions") return { value: VALIDEE };
        if (a.where.key === "geo_panel_concurrents")
          return configConcurrents === undefined ? null : { value: configConcurrents };
        return base.valeurs.has(a.where.key) ? { value: base.valeurs.get(a.where.key) } : null;
      }),
      upsert: base.upsert,
      updateMany: base.updateMany,
    },
    geoPanelReponse: { findMany: vi.fn(async () => []), create },
  } as never;
  return { prisma, create, base };
}
const deps = () => ({
  appeler: vi.fn(async () => REPONSE as never),
  reserver: vi.fn(async () => ({ model: "m", reservation: { id: "r1" } }) as never),
  solder: vi.fn(async () => undefined as never),
  creerPorteur: vi.fn(async () => ({ jobId: "j1", contentType: "blog_article" })),
  maintenant: LUNDI,
  blogClaudeActif: () => true,
  moteurs: [],
});

describe("tâche panel-geo + G8", () => {
  it("SANS liste validée : aucun texte gardé, aucune ligne de réponses écrite", async () => {
    const t = prismaTache(undefined);
    await tachePanelGeo({ prisma: t.prisma, ...deps() });
    expect(t.base.upsert).not.toHaveBeenCalled();
    const corps = JSON.stringify((t.create.mock.calls as unknown[][]).map((c) => c[0]));
    expect(corps).not.toContain("proposent des formations");
  });
  it("liste désactivée (actif: false) : rien non plus", async () => {
    const t = prismaTache({
      actif: false,
      concurrents: [{ id: "a", nom: "A Marque", domaines: [], alias: [] }],
    });
    await tachePanelGeo({ prisma: t.prisma, ...deps() });
    expect(t.base.upsert).not.toHaveBeenCalled();
  });
  it("AVEC liste validée : garde le texte et les mentions ; la base de mesure, elle, ne reçoit toujours jamais le texte", async () => {
    const t = prismaTache({
      actif: true,
      concurrents: [
        { id: "societe-exemple", nom: "Société Exemple", domaines: ["exemple-un.test"], alias: [] },
      ],
    });
    const r = await tachePanelGeo({ prisma: t.prisma, ...deps() });
    expect(r).toMatchObject({ issue: "fait", posees: 3 });
    const gardees = reponsesDuMois(t.base.valeurs.get(cleMois("2026-11-30")));
    expect(gardees).toHaveLength(3);
    expect(gardees[0]!.mentions.axion).toEqual({ texte: true, lien: false });
    expect(gardees[0]!.mentions.concurrents[0]).toEqual({
      id: "societe-exemple",
      texte: true,
      lien: true,
    });
    // La table de mesure `geo_panel_reponses` ne reçoit pas de champ texte.
    const lignes = (t.create.mock.calls as unknown[][]).map(
      (c) => (c[0] as { data: Record<string, unknown> }).data,
    );
    expect(
      lignes.every(
        (d) => !("texte" in d) && !JSON.stringify(d).includes("proposent des formations"),
      ),
    ).toBe(true);
  });
  it("une panne de stockage des réponses n'arrête pas la mesure", async () => {
    const t = prismaTache({
      actif: true,
      concurrents: [{ id: "a", nom: "A Marque", domaines: [], alias: [] }],
    });
    (t.base.upsert as unknown as { mockRejectedValue: (e: Error) => void }).mockRejectedValue(
      new Error("db"),
    );
    const r = await tachePanelGeo({ prisma: t.prisma, ...deps() });
    expect(r).toMatchObject({ issue: "fait", posees: 3, arret: null });
  });
});

describe("aucun nom de concurrent dans le dépôt public", () => {
  it("les sources G8 ne contiennent aucune liste en dur", () => {
    const racine = path.resolve(__dirname, "..");
    const src = readFileSync(path.join(racine, "concurrents.ts"), "utf8");
    // Seul NOMS_AXION est écrit en dur ; aucune autre constante de noms ni de domaines.
    expect(src.match(/\.(?:com|fr|io|ai|net|org)\b/g)?.every((x) => x === ".com") ?? true).toBe(
      true,
    );
    expect(CONFIG_VIDE.concurrents).toHaveLength(0);
  });
});
