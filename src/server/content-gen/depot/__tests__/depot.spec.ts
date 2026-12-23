import { describe, expect, it, vi } from "vitest";
import { deposerArticle, formaterRapport } from "../depot";
import { lireArguments } from "../deposer";
import { evaluerB07 } from "../../porte-qualite/criteres/apport";
import { contenuDepuisSortie } from "../../porte-qualite/observation";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import { contexteValide } from "../../porte-qualite/__tests__/fixtures";
import { SUJET, markdownValide, portsFactices } from "./outils";

const PLAN = [SUJET];

describe("deposerArticle", () => {
  it("essai à blanc par défaut : contrôle tout, n'écrit rien", async () => {
    const { ports, creer } = portsFactices();
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: false,
    });
    expect(r.issue).toBe("essai");
    expect(r.cle).toBe("plan365:v1:E01");
    expect(r.resume?.mots).toBeGreaterThan(850);
    expect(creer).not.toHaveBeenCalled();
    expect(formaterRapport(r)).toContain("ESSAI À BLANC");
  });

  it("--ecrire : crée le job avec la sortie complète, la clé du plan et le verdict de la porte", async () => {
    const { ports, creer } = portsFactices();
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("ecrit");
    expect(r.barrieres).toEqual([]);
    expect(creer).toHaveBeenCalledOnce();
    const d = (creer.mock.calls[0] as unknown[])[0] as {
      cle: string;
      sortie: Record<string, unknown>;
      verdictPorte: { mode: string } | null;
      scores: { doctrinePassee: boolean };
    };
    expect(d.cle).toBe("plan365:v1:E01");
    expect(d.sortie).toMatchObject({
      title: SUJET.question,
      slug: "former-equipe-ia",
      totalCostUsd: 0,
      depotManuel: { origine: "redige-hors-application" },
    });
    expect(String(d.sortie.bodyHtml)).toContain('id="sources-axion"');
    expect(d.sortie.kbEntryIds).toBeUndefined();
    expect(d.verdictPorte?.mode).toBe("ombre");
    expect(d.scores.doctrinePassee).toBe(true);
  });

  it("jamais deux fois : refuse si la clé existe, même annulée", async () => {
    const { ports, creer } = portsFactices({
      jobExistant: async () => ({ id: "j1", status: "cancelled" }),
    });
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("refuse");
    expect(r.motifs.join()).toContain("jamais deux fois");
    expect(creer).not.toHaveBeenCalled();
  });

  it("refuse si la clé est prise entre le contrôle et l'écriture", async () => {
    const { ports } = portsFactices({ creer: async () => "deja_present" });
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("refuse");
  });

  it("refuse un sujet inconnu et un format invalide", async () => {
    const { ports, creer } = portsFactices();
    expect(
      (await deposerArticle(ports, PLAN, { id: "Z99", markdown: "x", ecrire: true })).issue,
    ).toBe("refuse");
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: "pas d'en-tête",
      ecrire: true,
    });
    expect(r.issue).toBe("refuse");
    expect(creer).not.toHaveBeenCalled();
  });

  it("refuse un interdit de publication (Qualiopi dans le corps)", async () => {
    const { ports, creer } = portsFactices();
    const md = markdownValide({
      corps: "## Certification\n\nNotre organisme est certifié Qualiopi.\n",
    });
    const r = await deposerArticle(ports, PLAN, { id: "E01", markdown: md, ecrire: true });
    expect(r.issue).toBe("refuse");
    expect(r.motifs.join()).toContain("interdit de publication");
    expect(creer).not.toHaveBeenCalled();
  });

  it("refuse un slug déjà publié et un doublon de titre", async () => {
    const a = portsFactices({
      articlesPublies: async () => [
        { titre: "Autre sujet sans rapport", slug: "former-equipe-ia" },
      ],
    });
    const planAutreMotCle = [{ ...SUJET, motCle: "pilotage de projet" }];
    const rs = await deposerArticle(a.ports, planAutreMotCle, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(rs.motifs.join()).toContain("slug");
    const b = portsFactices({
      doublonJobs: async () => ({ passed: false, reason: "proche du job j9" }),
    });
    const r = await deposerArticle(b.ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("refuse");
    expect(r.motifs.join()).toContain("j9");
    expect(a.creer).not.toHaveBeenCalled();
    expect(b.creer).not.toHaveBeenCalled();
  });

  it("refuse un sujet qui double un article publié (pré-contrôle du plan)", async () => {
    const { ports } = portsFactices({
      articlesPublies: async () => [{ titre: SUJET.question, slug: "ancien" }],
    });
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("refuse");
    expect(r.motifs.join()).toContain("doublon_publie");
  });

  it("dépose AVEC barrières quand le texte est court ou la structure trop proche", async () => {
    const court = markdownValide().replace(
      /## Les bases[\s\S]*?## FAQ/,
      "## Une section\n\nTexte bref.\n\n## FAQ",
    );
    const { ports, creer } = portsFactices({
      structure: async () => ({
        tropProche: true,
        simhash: "ab",
        verdict: "duplicate_template",
        articleProcheId: "a1",
      }),
    });
    const r = await deposerArticle(ports, PLAN, { id: "E01", markdown: court, ecrire: true });
    expect(r.issue).toBe("ecrit");
    expect(r.barrieres.join()).toMatch(/850 mots|trop court/);
    expect(r.barrieres.join()).toContain("Structure trop proche");
    const d = (creer.mock.calls[0] as unknown[])[0] as {
      sortie: { barrieresRelecture: unknown[]; indexationTier: string };
      scores: { doctrinePassee: boolean };
    };
    expect(d.sortie.barrieresRelecture.length).toBeGreaterThan(0);
    expect(d.scores.doctrinePassee).toBe(false);
  });

  it("signale le titre du fichier remplacé par celui du plan", async () => {
    const { ports } = portsFactices();
    const md = markdownValide().replace(
      "titre: Comment former une équipe à l'IA ?",
      "titre: Autre titre",
    );
    const r = await deposerArticle(ports, PLAN, { id: "E01", markdown: md, ecrire: false });
    expect(r.avertissements.join()).toContain("remplacé par celui du plan");
  });
});

describe("tableaux et apports dans le dépôt", () => {
  const APPORTS =
    "\n## Apports\n\n" +
    "<!--apport:B-->En 2024, 37 % des PME ont utilisé l'IA ([INSEE](https://www.insee.fr/fr/x), 2024).<!--/apport-->\n\n" +
    "<!--apport:C-->Pour une PME française, le RGPD et la CNIL imposent un registre des traitements.<!--/apport-->\n\n" +
    "<!--apport:A-->Exemple type : une PME de 20 salariés qui forme deux référents.<!--/apport-->\n\n" +
    "| Outil | Prix |\n| --- | --- |\n| A | 10 € |\n";

  it("rend le tableau, retire les marqueurs du corps stocké, et les montre à la porte (B07)", async () => {
    const { ports, creer } = portsFactices();
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide({ corps: APPORTS }),
      ecrire: true,
    });
    expect(r.issue).toBe("ecrit");
    const d = (creer.mock.calls[0] as unknown[])[0] as {
      sortie: { bodyHtml: string; bodyText: string };
      verdictPorte: {
        criteres: { criteres: Array<{ id: string; raison?: string | null; preuves?: string[] }> };
      };
    };
    expect(d.sortie.bodyHtml).toContain("<table>");
    expect(d.sortie.bodyHtml).not.toMatch(/<!--|apport:/i);
    expect(d.sortie.bodyText).not.toMatch(/<!--|apport:/i);
    const b07 = JSON.stringify(d.verdictPorte.criteres.criteres.find((c) => c.id === "B07"));
    expect(b07).not.toContain("Aucun apport original marqué");
  });

  it("la sortie du job garde les apports : le point final (qui ne relit que le job) valide B07", async () => {
    const { ports, creer } = portsFactices();
    await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide({ corps: APPORTS }),
      ecrire: true,
    });
    const d = (creer.mock.calls[0] as unknown[])[0] as { sortie: Record<string, unknown> };
    expect(d.sortie.bodyHtml).not.toMatch(/apport:|<!--/);
    const contenu = contenuDepuisSortie("blog_from_title", d.sortie)!;
    const b07 = evaluerB07(contenu, contexteValide(), REGLAGES_PAR_DEFAUT);
    expect(b07.statut).toBe("ok");
    // Le même corps, sans les apports conservés, reste refusé : le critère n'est pas affaibli.
    const nu = contenuDepuisSortie("blog_from_title", { ...d.sortie, apportsMarques: [] })!;
    expect(evaluerB07(nu, contexteValide(), REGLAGES_PAR_DEFAUT).statut).toBe("echec");
  });

  it("sans marqueur, B07 reste en défaut : la porte n'est pas modifiée", async () => {
    const { ports, creer } = portsFactices();
    await deposerArticle(ports, PLAN, { id: "E01", markdown: markdownValide(), ecrire: true });
    const d = (creer.mock.calls[0] as unknown[])[0] as {
      verdictPorte: { criteres: { criteres: Array<{ id: string }> } };
    };
    expect(JSON.stringify(d.verdictPorte.criteres.criteres.find((c) => c.id === "B07"))).toContain(
      "Aucun apport original marqué",
    );
  });
});

describe("B05 : déclaration de l'intention au dépôt", () => {
  it("--ecrire : déclare l'intention (mot-clé principal de la sortie) ; l'essai à blanc n'écrit rien", async () => {
    const declarer = vi.fn(async () => "intention déclarée");
    const a = portsFactices({ declarerIntention: declarer });
    await deposerArticle(a.ports, PLAN, { id: "E01", markdown: markdownValide(), ecrire: false });
    expect(declarer).not.toHaveBeenCalled();
    const b = portsFactices({ declarerIntention: declarer });
    const r = await deposerArticle(b.ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(declarer).toHaveBeenCalledWith("plan365:v1:E01", SUJET.question);
    expect(r.avertissements.join(" ")).toContain("intention déclarée");
  });

  it("une déclaration qui lève n'annule pas le dépôt", async () => {
    const { ports } = portsFactices({
      declarerIntention: async () => {
        throw new Error("base");
      },
    });
    const r = await deposerArticle(ports, PLAN, {
      id: "E01",
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("ecrit");
  });
});

describe("lireArguments", () => {
  it("essai à blanc par défaut, --ecrire explicite", () => {
    expect(lireArguments(["--id", "E01"])).toEqual({ id: "E01", ecrire: false, verifier: false });
    expect(lireArguments(["--id=C035", "--ecrire"])).toEqual({
      id: "C035",
      ecrire: true,
      verifier: false,
    });
    expect(lireArguments(["--id", "E01", "--verifier"])).toEqual({
      id: "E01",
      ecrire: false,
      verifier: true,
    });
  });
  it("refuse l'absence d'id et un argument inconnu", () => {
    expect(typeof lireArguments([])).toBe("string");
    expect(typeof lireArguments(["--id", "E01", "--force"])).toBe("string");
  });
});

describe("deposerArticle : sources du fichier (C28)", () => {
  it("garde dans « Sources » les sources déclarées même sans lien dans le corps", async () => {
    const { ports, creer } = portsFactices();
    await deposerArticle(ports, PLAN, { id: "E01", markdown: markdownValide(), ecrire: true });
    const d = (creer.mock.calls[0] as unknown[])[0] as { sortie: { bodyHtml: string } };
    const html = d.sortie.bodyHtml;
    expect(html).toContain('id="sources-axion"');
    expect(html).toContain("insee.fr");
    expect(html).toContain("dares.travail-emploi.gouv.fr");
  });
});
