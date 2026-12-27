// @vitest-environment node
/**
 * C44 : l'essai garde pour chaque titre le brief, les faits et les sources (`C44-DOSSIER-<id>.json`),
 * même à l'abandon, et `--rejeu` les relit. Tout est simulé, textes inventés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  creerLanceurAvecDependances,
  detailLigne,
  ecrireTextesConserves,
  executerEssai,
  nomDossier,
  nomTexteConserve,
  nomTrace,
  rejouerDossier,
  type DossierTitre,
} from "../../../scripts/contenu/essai-chaine-souple";

const ID = "C496";
const URL_FAIT = "https://exemple.gouv.fr/page";
const EXTRAIT = `Un extrait assez long. ${"x".repeat(9000)}`;
const brief = {
  verdict: "brief_pret" as const,
  brief: { motCle: "classement", intention: "information", questions: [] },
  structure: {
    h1: "Comment ranger ses dossiers ?",
    lecteur: { profil: "pme", metier: "services" },
    faitsACollecter: [],
    planHn: [{ type: "reponse", intitule: "Ranger ses dossiers" }],
    gabaritCible: "guide",
    liensInternes: [],
    fourchetteMots: { min: 1, max: 3000 },
    faqPrevue: [],
    angleUnique: "a",
  },
  relectureHumaineObligatoire: false,
};
const faits = [
  {
    enonce: "Un fait.",
    url: URL_FAIT,
    editeur: "Exemple",
    datePublication: "2026-03-01",
    extrait: EXTRAIT,
    valeur: null,
    confiance: "haute" as const,
    texteReference: false,
  },
];
const TEXTE =
  "RÉPONSE DIRECTE\nUne réponse.\n\nCORPS\n<h2>Ranger ses dossiers</h2><p>En 2025, 73 % des bureaux rangent leurs dossiers.</p>\n\nFAQ\nQ : Comment faire ?\nR : Vous rangez.\n";

let dossier: string;
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "dossier-"));
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const lire = (): DossierTitre =>
  JSON.parse(readFileSync(join(dossier, nomDossier(ID)), "utf8")) as DossierTitre;

type Suite = "abandon" | "coupure" | "collecte_ratee";

/** Un essai à un titre : brief, collecte, puis abandon (ou coupure brutale). */
async function essai(suite: Suite) {
  const lancer = creerLanceurAvecDependances({
    creerAppel: () => async () => ({
      texte: "{}",
      coutUsd: 0.01,
      sources: [{ url: URL_FAIT, titre: "Page", texte: "Texte lu. Bearer faux-jeton-de-test-123" }],
    }),
    portsLecture: {
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
      appelerPorte: async () => ({ etat: "erreur", message: "non utilisée" }),
    },
    conserverDossier: (id, json) => writeFileSync(join(dossier, nomDossier(id)), json),
    lancerContenu: async (besoin, ports) => {
      await ports.memoriserBrief?.(besoin.contenuId, brief as never);
      await ports.appel({
        modele: "claude-sonnet-5",
        system: "s",
        user: "u",
        maxTokens: 10,
        resteRoleUsd: 1,
        role: "collecteur",
      } as never);
      if (suite !== "collecte_ratee") await ports.memoriserFaits?.(besoin.contenuId, faits);
      if (suite === "coupure") throw new Error("coupure simulée");
      return {
        issue: "abandonne",
        code: "dossier_insuffisant",
        raison: "essai",
        etatAtteint: "faits",
        coutUsd: 0.02,
      };
    },
  });
  return executerEssai({ mode: "vrai", ids: [ID], lancer });
}

describe("dossier conservé par l'essai", () => {
  it("abandon après la collecte : brief, faits entiers et sources écrits", async () => {
    const bilan = await essai("abandon");
    rmSync(join(dossier, nomDossier(ID)));
    expect(ecrireTextesConserves(bilan, dossier)).toContain(nomDossier(ID));
    expect(detailLigne(bilan.lignes[0]!)).toContain(`dossier : fichier ${nomDossier(ID)}`);
    const d = lire();
    expect(d.brief?.structure.h1).toBe(brief.structure.h1);
    expect(d.faits?.[0]?.extrait).toBe(EXTRAIT);
    expect(d.sources.map((s) => s.url)).toEqual([URL_FAIT]);
  });

  it("essai coupé après la collecte : le fichier est déjà sur le disque", async () => {
    await expect(essai("coupure")).rejects.toThrow("coupure simulée");
    expect(lire().faits).toHaveLength(1);
  });

  it("collecte ratée : pas de clé `faits`, jamais un dossier vide", async () => {
    await essai("collecte_ratee");
    expect(lire()).not.toHaveProperty("faits");
    expect(lire().sources).toHaveLength(1);
  });

  it("aucun secret dans le fichier", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-inventee-pour-le-test");
    await essai("abandon");
    const brut = readFileSync(join(dossier, nomDossier(ID)), "utf8");
    expect(brut).not.toContain("faux-jeton-de-test-123");
    expect(brut).not.toContain("cle-inventee-pour-le-test");
    expect(brut).toContain("Bearer [masqué]");
  });
});

describe("rejeu avec le dossier conservé", { timeout: 60_000 }, () => {
  const SANS_DOSSIER = "dossier de faits absent";
  const SANS_BRIEF = "brief absent : plan";
  const texte = () => writeFileSync(join(dossier, nomTexteConserve(ID)), TEXTE);

  it("ancien essai sans ce fichier : NON REJOUÉ, chiffres non confrontés", async () => {
    texte();
    const r = await rejouerDossier(dossier);
    expect(r.texte).toMatch(new RegExp(`NON REJOUÉ +${SANS_DOSSIER}`));
    expect(r.texte).toMatch(new RegExp(`NON REJOUÉ +${SANS_BRIEF}`));
    expect(r.texte).not.toContain("chiffre_");
  });

  it("avec le fichier : brief et dossier relus, les chiffres sont confrontés aux sources", async () => {
    await essai("abandon");
    texte();
    const r = await rejouerDossier(dossier);
    expect(r.texte).not.toContain(SANS_DOSSIER);
    expect(r.texte).not.toContain(SANS_BRIEF);
    expect(r.texte).toMatch(/BLOQUANT +rédaction, section \S+ : chiffre_/);
  });

  it("avec une trace sans faits ni brief : le fichier conservé les fournit", async () => {
    await essai("abandon");
    writeFileSync(
      join(dossier, nomTrace(ID)),
      JSON.stringify({
        id: ID,
        titre: "Titre",
        date: "2026-12-26T00:00:00Z",
        echanges: [],
        verdictsVerificateur: [],
        articleAvantReparation: null,
        articleFinal: {
          directAnswer: "Une réponse.",
          bodyHtml: "<h2>Ranger ses dossiers</h2><p>Vous rangez.</p>",
          faq: [],
          h1DansSortieBrute: false,
        },
      }),
    );
    const r = await rejouerDossier(dossier);
    expect(r.texte).not.toContain(SANS_DOSSIER);
    expect(r.texte).not.toContain(SANS_BRIEF);
  });

  it("fichier sans faits : le brief est relu, le dossier reste NON REJOUÉ", async () => {
    await essai("collecte_ratee");
    texte();
    const r = await rejouerDossier(dossier);
    expect(r.texte).toContain(SANS_DOSSIER);
    expect(r.texte).not.toContain(SANS_BRIEF);
  });

  it("fichier illisible : dit, et le titre reste rejoué sans dossier", async () => {
    texte();
    writeFileSync(join(dossier, nomDossier(ID)), "{");
    const r = await rejouerDossier(dossier);
    expect(r.texte).toContain(`${nomDossier(ID)} illisible`);
    expect(r.texte).toContain(SANS_DOSSIER);
  });

  it("dossier seul, sans aucun texte : NON REJOUÉ", async () => {
    await essai("abandon");
    expect(existsSync(join(dossier, nomDossier(ID)))).toBe(true);
    const r = await rejouerDossier(dossier);
    expect(r.code).toBe(2);
    expect(r.texte).toContain("aucun texte lisible, NON REJOUÉ");
  });
});
