/**
 * AUD-L5b-2 : vérification web des faits élargie (guides, FAQ, définitions, comparatifs, cas),
 * livrée ÉTEINTE. Tous les appels au modèle sont simulés : aucun essai payant.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_LOTS,
  PLAFOND_CONTENU_USD,
  TYPES_VERIFICATION_WEB,
  verificationWebActive,
  verifierSortie,
  cumulRedaction,
  reporterNote,
} from "../verification-web-elargie";
import { getGenerator } from "../../generators";
import { guidePilierGenerator } from "../../generators/guide-pilier";
import type { GeneratorOutput } from "../../generators/types";
import { reparerFormeSansRisque } from "../../quality/reparer-forme";
import { verifierAffirmationsAvecClaude, type ReponseMessages } from "../../clients/claude-search";
import { ContentType } from "../../../../../prisma/generated/client";

const ALLUME = { CONTENU_VERIFICATION_WEB_ELARGIE: "true", CONTENT_GEN_BLOG_CLAUDE: "true" };
const URL_A = "https://www.insee.fr/fr/statistiques/1";
const CTX = { jobId: "job1", contentType: "guide_pilier" };

function sortie(nbFaits = 2): GeneratorOutput {
  const phrases = Array.from(
    { length: nbFaits },
    (_, i) => `Le secteur ${i + 1} compte ${i + 11} % d'entreprises équipées.`,
  );
  return {
    title: "Titre",
    directAnswer: "Réponse directe.",
    bodyHtml: `<p>${phrases.join(" ")}</p>`,
    faq: [{ question: "Combien ?", answer: "Environ 40 % des dirigeants." }],
    totalCostUsd: 0.2,
  } as unknown as GeneratorOutput;
}

/** Réponse Messages simulée : tout « vérifié », ou la première affirmation contredite. */
function reponse(refute = false): ReponseMessages {
  const verdicts = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    statut: refute && i === 0 ? "refutee" : "verifiee",
    sources: [URL_A],
    note: "note",
  }));
  return {
    content: [
      { type: "web_search_tool_result", content: [{ url: URL_A, title: "Insee" }] },
      { type: "text", text: JSON.stringify(verdicts) },
    ],
    stop_reason: "end_turn",
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      server_tool_use: { web_search_requests: 1 },
    },
  };
}

function deps(refute = false) {
  return {
    appeler: vi.fn(async () => reponse(refute)),
    reserver: vi.fn(async () => ({
      model: "claude-sonnet-5-5",
      reservation: { id: "R1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
      coutReserveUsd: 0,
    })),
    solder: vi.fn(async () => undefined),
    journaliser: vi.fn(async () => undefined),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const espionnerWarn = () => vi.spyOn(console, "warn").mockImplementation(() => undefined);
const abandons = (warn: ReturnType<typeof espionnerWarn>): Array<Record<string, unknown>> =>
  warn.mock.calls
    .map((c) => String(c[0]))
    .filter((t) => t.includes("verification_web.abandon"))
    .map((t) => JSON.parse(t) as Record<string, unknown>);

describe("réglage et types", () => {
  it("constantes et noms de types réels", () => {
    expect(PLAFOND_CONTENU_USD).toBe(3);
    expect(MAX_LOTS).toBe(2);
    expect(TYPES_VERIFICATION_WEB.size).toBe(10);
    const reels = new Set<string>(Object.values(ContentType));
    for (const t of TYPES_VERIFICATION_WEB) expect(reels.has(t)).toBe(true);
  });

  it("actif seulement avec les DEUX réglages à « true » exactement", () => {
    expect(verificationWebActive("guide_pilier", ALLUME)).toBe(true);
    expect(verificationWebActive("guide_pilier", {})).toBe(false);
    expect(verificationWebActive("guide_pilier", { CONTENT_GEN_BLOG_CLAUDE: "true" })).toBe(false);
    expect(
      verificationWebActive("guide_pilier", { CONTENU_VERIFICATION_WEB_ELARGIE: "true" }),
    ).toBe(false);
    expect(
      verificationWebActive("guide_pilier", { ...ALLUME, CONTENU_VERIFICATION_WEB_ELARGIE: "1" }),
    ).toBe(false);
  });

  it.each(["TRUE", "True", "1", "yes", ""])("réglage « %s » : ÉTEINT (AUD-L5b-5)", (valeur) => {
    const env = { ...ALLUME, CONTENU_VERIFICATION_WEB_ELARGIE: valeur };
    expect(verificationWebActive("guide_pilier", env)).toBe(false);
  });

  it("type hors liste : faux", () => {
    expect(verificationWebActive("blog_article", ALLUME)).toBe(false);
    expect(verificationWebActive("calculator_roi", ALLUME)).toBe(false);
  });

  it("jamais de double paiement quand le fact-check Claude est déjà actif pour le type", () => {
    const env = {
      ...ALLUME,
      CONTENT_GEN_FACTCHECK_CLAUDE: "true",
      CONTENT_GEN_CLAUDE_TYPES: "guide_pilier",
    };
    expect(verificationWebActive("guide_pilier", env)).toBe(false);
    expect(verificationWebActive("comparison", env)).toBe(true);
  });
});

describe("getGenerator", () => {
  it.each([
    ["éteint", ""],
    ["allumé", "true"],
  ])("%s : toujours l'objet du registre", (_nom, valeur) => {
    vi.stubEnv("CONTENU_VERIFICATION_WEB_ELARGIE", valeur);
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
    expect(getGenerator("guide_pilier")).toBe(guidePilierGenerator);
  });
});

describe("temps restant du job (AUD-L5b-4)", () => {
  it("insuffisant (moins de 12 min) : aucune réservation, aucune note, console.warn", async () => {
    const d = deps();
    const warn = espionnerWarn();
    const out = await verifierSortie(sortie(), CTX, { ...d, tempsRestantMs: () => 719_999 });
    expect(d.reserver).not.toHaveBeenCalled();
    expect(d.appeler).not.toHaveBeenCalled();
    expect(out).not.toHaveProperty("verificationWeb");
    expect(out.totalCostUsd).toBe(0.2);
    expect(abandons(warn)).toEqual([
      { event: "verification_web.abandon", jobId: "job1", raison: "délai insuffisant" },
    ]);
  });

  it("12 minutes pile : le lot est lancé", async () => {
    const d = deps();
    await verifierSortie(sortie(), CTX, { ...d, tempsRestantMs: () => 720_000 });
    expect(d.appeler).toHaveBeenCalledTimes(1);
  });

  it("insuffisant avant le lot 2 : partielle, une seule réservation", async () => {
    const d = deps();
    const tempsRestantMs = vi.fn().mockReturnValueOnce(720_000).mockReturnValue(100_000);
    const out = await verifierSortie(sortie(20), CTX, { ...d, tempsRestantMs });
    expect(d.reserver).toHaveBeenCalledTimes(1);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.raison).toContain("délai insuffisant");
    expect(out.verificationWeb?.verdicts).toHaveLength(12);
  });
});

describe("annulation entre les lots (AUD-L5b-5)", () => {
  it("annulé après le premier lot : un seul appel, le lot 1 est gardé", async () => {
    const d = deps();
    const estAnnule = vi.fn(async () => d.appeler.mock.calls.length >= 1);
    const out = await verifierSortie(sortie(20), CTX, { ...d, estAnnule });
    expect(d.appeler).toHaveBeenCalledTimes(1);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.raison).toBe("job annulé");
    expect(out.verificationWeb?.verdicts).toHaveLength(12);
  });

  it("non annulé, ou contrôle en panne : les deux lots partent", async () => {
    for (const estAnnule of [async () => false, async () => Promise.reject(new Error("base"))]) {
      const d = deps();
      await verifierSortie(sortie(20), CTX, { ...d, estAnnule });
      expect(d.appeler).toHaveBeenCalledTimes(2);
    }
  });
});

describe("coût affiché quand un lot échoue après réservation (AUD-L5b-5)", () => {
  const accord = {
    model: "claude-sonnet-5-5",
    reservation: { id: "R1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
    coutReserveUsd: 0.75,
  };

  it.each([
    ["expiration", new Error("The operation was aborted due to timeout")],
    ["erreur", new Error("HTTP 529")],
  ])("%s au lot 1 : le montant réservé est compté", async (_nom, erreur) => {
    const d = deps();
    d.reserver.mockResolvedValue(accord);
    d.appeler.mockRejectedValue(erreur);
    espionnerWarn();
    const out = await verifierSortie(sortie(), CTX, d);
    expect(out.totalCostUsd).toBeCloseTo(0.95, 10);
    expect(out.verificationWebAbandonnee).toBeDefined();
  });

  it("échec au lot 2 : coût réel du lot 1 plus réservation du lot 2", async () => {
    const d = deps();
    d.reserver.mockResolvedValue(accord);
    d.appeler.mockResolvedValueOnce(reponse()).mockRejectedValueOnce(new Error("réseau"));
    espionnerWarn();
    const seul = await verifierSortie(sortie(), CTX, deps());
    const out = await verifierSortie(sortie(20), CTX, d);
    expect(out.totalCostUsd).toBeCloseTo(seul.totalCostUsd + 0.75, 10);
  });

  it("usage absent : la réservation entière, pas seulement les frais fixes", async () => {
    const d = deps();
    d.reserver.mockResolvedValue({ ...accord, coutReserveUsd: 2.5 });
    d.appeler.mockResolvedValue({ content: [], stop_reason: "end_turn" });
    espionnerWarn();
    const out = await verifierSortie(sortie(), CTX, d);
    expect(out.totalCostUsd).toBeCloseTo(2.7, 10);
  });
});

describe("verifierSortie", () => {
  it("vérifie le corps et la FAQ, note les verdicts et les sources, ajoute le coût réel", async () => {
    const d = deps();
    const out = await verifierSortie(sortie(), CTX, d);
    expect(d.appeler).toHaveBeenCalledTimes(1);
    expect(out.verificationWeb?.statut).toBe("complete");
    expect(out.verificationWeb?.verdicts).toHaveLength(3);
    expect(out.verificationWeb?.sources).toEqual([{ url: URL_A, title: "Insee" }]);
    expect(out.totalCostUsd).toBeGreaterThan(0.2 + 0.01);
    expect(d.journaliser).toHaveBeenCalledTimes(1);
  });

  it("un fait contredit est noté, jamais bloquant", async () => {
    const out = await verifierSortie(sortie(), CTX, deps(true));
    expect(out.verificationWeb?.statut).toBe("complete");
    expect(out.verificationWeb?.verdicts[0]?.statut).toBe("refutee");
    expect(out.bodyHtml).toBe(sortie().bodyHtml);
  });

  it("aucune affirmation : aucun appel", async () => {
    const d = deps();
    const out = await verifierSortie({ ...sortie(0), faq: [] }, CTX, d);
    expect(d.reserver).not.toHaveBeenCalled();
    expect(d.appeler).not.toHaveBeenCalled();
    expect(out.verificationWeb?.statut).toBe("complete");
    expect(out.totalCostUsd).toBe(0.2);
  });

  it("au plus 2 lots de 12, en série ; le reste rend « partielle »", async () => {
    const d = deps();
    let enCours = 0;
    let maxEnCours = 0;
    d.appeler.mockImplementation(async () => {
      maxEnCours = Math.max(maxEnCours, ++enCours);
      await new Promise((r) => setTimeout(r, 1));
      enCours--;
      return reponse();
    });
    const out = await verifierSortie(sortie(28), CTX, d);
    expect(d.appeler).toHaveBeenCalledTimes(2);
    expect(maxEnCours).toBe(1);
    expect(out.verificationWeb?.verdicts).toHaveLength(24);
    expect(out.verificationWeb?.statut).toBe("partielle");
  });

  it("panne au premier lot : sortie rendue sans note, console.warn avec la raison", async () => {
    const d = deps();
    d.appeler.mockRejectedValue(new Error("réseau"));
    const warn = espionnerWarn();
    const out = await verifierSortie(sortie(), CTX, d);
    expect(out).not.toHaveProperty("verificationWeb");
    expect(out.bodyHtml).toBe(sortie().bodyHtml);
    expect(abandons(warn)[0]?.["raison"]).toContain("réseau");
  });

  it("plafond d'argent au premier lot : note « impossible » gardée, comme avant", async () => {
    const d = deps();
    d.reserver.mockRejectedValue(
      Object.assign(new Error("Plafond du job atteint"), { code: "plafond_job" }),
    );
    const warn = espionnerWarn();
    const out = await verifierSortie(sortie(), CTX, d);
    expect(d.appeler).not.toHaveBeenCalled();
    expect(out.verificationWeb?.statut).toBe("impossible");
    expect(out.verificationWeb?.raison).toContain("Plafond du job atteint");
    expect(abandons(warn)).toEqual([]);
  });

  it("plafond atteint avant le lot 2 : résultats partiels gardés", async () => {
    const d = deps();
    d.reserver.mockImplementationOnce(d.reserver.getMockImplementation()!);
    d.reserver.mockRejectedValueOnce(new Error("Plafond du job atteint"));
    const out = await verifierSortie(sortie(20), CTX, d);
    expect(d.appeler).toHaveBeenCalledTimes(1);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.verdicts).toHaveLength(12);
    expect(out.totalCostUsd).toBeGreaterThan(0.2);
  });

  it("réponse coupée (payée) : le coût réel est compté", async () => {
    const d = deps();
    d.appeler.mockResolvedValue({ ...reponse(), stop_reason: "max_tokens" });
    const out = await verifierSortie(sortie(), CTX, d);
    expect(out).not.toHaveProperty("verificationWeb");
    expect(out.verificationWebAbandonnee).toContain("max_tokens");
    expect(out.totalCostUsd).toBeGreaterThan(0.2);
  });

  it("ne lève jamais, même si le journal ou la sortie sont défaillants", async () => {
    const d = deps();
    d.journaliser.mockRejectedValue(new Error("journal"));
    await expect(verifierSortie(sortie(), CTX, d)).resolves.toBeDefined();
    const cassee = { totalCostUsd: 0 } as unknown as GeneratorOutput;
    const out = await verifierSortie(cassee, CTX, deps());
    expect(out).not.toHaveProperty("verificationWeb");
  });
});

describe("survie jusqu'à la sortie enregistrée par le worker", () => {
  it("la réparation de forme (seule reconstruction avant écriture) garde le champ", async () => {
    const out = await verifierSortie(sortie(), CTX, deps());
    const forme = reparerFormeSansRisque(out as unknown as Record<string, unknown>, {
      contentType: "guide_pilier",
    });
    expect(forme.sortie["verificationWeb"]).toEqual(out.verificationWeb);
  });
});

/** Réponse Messages dont le texte est fourni tel quel. */
function reponseTexte(texte: string): ReponseMessages {
  return { ...reponse(), content: [reponse().content[0]!, { type: "text", text: texte }] };
}

const verdict = (id: number, statut = "verifiee") => ({
  id,
  statut,
  sources: [URL_A],
  note: "note",
});

describe("réponses du modèle sans verdict (AUD-L5b-4)", () => {
  it("JSON illisible : impossible, raison donnée, coût compté", async () => {
    const d = deps();
    d.appeler.mockResolvedValue(reponseTexte("[{ illisible"));
    const out = await verifierSortie(sortie(), CTX, d);
    expect(out.verificationWeb?.statut).toBe("impossible");
    expect(out.verificationWeb?.raison).toContain("sans verdict");
    expect(out.verificationWeb?.verdicts).toHaveLength(0);
    expect(out.totalCostUsd).toBeGreaterThan(0.2);
  });

  it("lot 2 sans aucun verdict : partielle, le lot 1 est gardé, les deux coûts comptés", async () => {
    const d = deps();
    d.appeler.mockResolvedValueOnce(reponse()).mockResolvedValueOnce(reponseTexte("aucun"));
    const out = await verifierSortie(sortie(20), CTX, d);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.verdicts).toHaveLength(12);
    expect(d.solder).toHaveBeenCalledTimes(2);
  });

  it("id manquant ou statut inconnu : partielle avec une raison", async () => {
    const d = deps();
    d.appeler.mockResolvedValue(
      reponseTexte(JSON.stringify([verdict(1), verdict(2, "peut-etre")])),
    );
    const out = await verifierSortie(sortie(), CTX, d);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.raison).toContain("2 affirmation(s) sans verdict");
    expect(out.verificationWeb?.verdicts).toHaveLength(3);
  });

  it("client : `sansVerdict` absent quand la réponse est complète", async () => {
    const d = deps();
    const complet = await verifierAffirmationsAvecClaude({ ...CTX, affirmations: ["a", "b"] }, d);
    expect(complet).not.toHaveProperty("sansVerdict");
    d.appeler.mockResolvedValue(reponseTexte(JSON.stringify([verdict(1, "non-verifiee")])));
    const trou = await verifierAffirmationsAvecClaude({ ...CTX, affirmations: ["a", "b"] }, d);
    expect(trou.sansVerdict).toBe(1);
  });
});

/** Phrases réellement envoyées au modèle, tous lots confondus. */
async function envoyees(output: GeneratorOutput): Promise<string[]> {
  const d = deps();
  await verifierSortie(output, CTX, d);
  return d.appeler.mock.calls.flatMap((c) => {
    const corps = (c as unknown[])[0] as { messages: Array<{ content: string }> };
    return [...corps.messages[0]!.content.matchAll(/^Affirmation \d+ : « (.*) »$/gm)].map(
      (m) => m[1]!,
    );
  });
}

const vide = (extra: Partial<GeneratorOutput> = {}): GeneratorOutput => ({
  ...sortie(0),
  faq: [],
  ...extra,
});

const long = (fin: string) => `${"Les entreprises du secteur avancent, ".repeat(9)}${fin}`;

describe("liste des affirmations à vérifier (AUD-L5b-4)", () => {
  it("tableau : chaque ligne devient « en-tête : valeur », même après 280 caractères", async () => {
    const lignes = Array.from(
      { length: 12 },
      (_, i) => `<tr><td>Activité de service numéro ${i}</td><td>à préciser</td></tr>`,
    ).join("");
    const bodyHtml = `<table><thead><tr><th>Secteur</th><th>Part équipée</th></tr></thead><tbody>${lignes}<tr><td>Commerce</td><td>42 %</td></tr></tbody></table>`;
    expect(await envoyees(vide({ bodyHtml }))).toEqual([
      "Secteur : Commerce ; Part équipée : 42 %",
    ]);
  });

  it("phrase longue : le dernier chiffre est envoyé", async () => {
    const liste = await envoyees(vide({ bodyHtml: `<p>${long("dont 73 % équipées.")}</p>` }));
    expect(liste.join(" ")).toContain("73 %");
    for (const phrase of liste) expect(phrase.length).toBeLessThanOrEqual(280);
  });

  it("phrase longue sans ponctuation : « 1 200 EUR » n'est pas coupé", async () => {
    for (let n = 255; n <= 285; n++) {
      const debut = "mot ".repeat(80).slice(0, n - 1);
      const liste = await envoyees(
        vide({ bodyHtml: `<p>${debut} 1 200 EUR par poste ${"et ".repeat(20)}fin.</p>` }),
      );
      expect(liste.some((p) => p.includes("1 200 EUR"))).toBe(true);
    }
  });

  it.each([
    ["titre", { title: "Titre : 11 % d'entreprises" }],
    ["metaTitle", { metaTitle: "Méta : 12 % d'entreprises" }],
    ["metaDescription", { metaDescription: "Description : 13 % d'entreprises." }],
    ["directAnswer", { directAnswer: "Réponse : 14 % d'entreprises." }],
    ["keyTakeaway", { keyTakeaway: "Point clé : 15 % d'entreprises." }],
    ["expertQuote", { expertQuote: { name: "N", title: "T", text: "Avis : 16 % d'entreprises." } }],
  ])("champ lu : %s", async (_nom, extra) => {
    expect(await envoyees(vide(extra))).toHaveLength(1);
  });

  it("la section des sources de la plateforme n'est pas envoyée", async () => {
    const bodyHtml =
      '<p>Texte.</p><section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://a.fr" target="_blank" rel="noopener noreferrer">Insee (consulté le 01/02/2026)</a></li></ul></section>';
    expect(await envoyees(vide({ bodyHtml }))).toEqual([]);
  });

  const champsDeTete = {
    title: "Titre : 91 % d'entreprises",
    metaDescription: "Description : 92 % d'entreprises.",
    directAnswer: "Réponse : 93 % d'entreprises.",
  };

  it("plus de 24 affirmations dans le corps : que des affirmations du corps (AUD-L5b-5)", async () => {
    const liste = await envoyees({ ...sortie(30), ...champsDeTete });
    expect(liste).toHaveLength(24);
    for (const phrase of liste) expect(phrase).toMatch(/^Le secteur \d+ compte/);
  });

  it("article court : titre, meta et réponse directe après le corps (AUD-L5b-5)", async () => {
    const liste = await envoyees({ ...sortie(2), faq: [], ...champsDeTete });
    expect(liste).toEqual([
      "Le secteur 1 compte 11 % d'entreprises équipées.",
      "Le secteur 2 compte 12 % d'entreprises équipées.",
      champsDeTete.title,
      champsDeTete.metaDescription,
      champsDeTete.directAnswer,
    ]);
  });

  it("25 affirmations : partielle", async () => {
    const out = await verifierSortie(sortie(24), CTX, deps());
    expect(out.verificationWeb?.verdicts).toHaveLength(24);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.raison).toContain("1 affirmation(s) au-delà");
  });
});

describe("paiement unique (AUD-L5b-6)", () => {
  const dejaPayee = () =>
    Object.assign(new Error("Vérification web déjà payée pour ce contenu"), {
      code: "verification_deja_payee",
      chiffres: { cumulUsd: 0.6, plafondUsd: 3 },
    });

  it("déjà payée : aucun appel HTTP, article inchangé, note impossible", async () => {
    const d = deps();
    d.reserver.mockRejectedValue(dejaPayee());
    const warn = espionnerWarn();
    const out = await verifierSortie(sortie(), CTX, d);
    expect(d.appeler).not.toHaveBeenCalled();
    expect(out.bodyHtml).toBe(sortie().bodyHtml);
    expect(out.verificationWeb?.statut).toBe("impossible");
    expect(out.verificationWeb?.raison).toContain("déjà payée");
    expect(abandons(warn)).toEqual([]);
  });

  it("déjà payée : coût perdu ajouté si `compterDejaPaye`, jamais sinon", async () => {
    const d = deps();
    d.reserver.mockRejectedValue(dejaPayee());
    const avec = await verifierSortie(sortie(), CTX, { ...d, compterDejaPaye: true });
    expect(avec.totalCostUsd).toBeCloseTo(0.8, 10);
    const sans = await verifierSortie(sortie(), CTX, d);
    expect(sans.totalCostUsd).toBe(0.2);
  });

  it("journal : lots, recherches, et dépense déjà faite seulement si déjà payée", async () => {
    const d = deps();
    await verifierSortie(sortie(20), CTX, d);
    const meta = (d.journaliser.mock.calls[0] as unknown[])[2] as Record<string, unknown>;
    expect(meta).toMatchObject({ lots: 2, recherches: 2 });
    expect(meta).not.toHaveProperty("cout_deja_paye_usd");
    const e = deps();
    e.reserver.mockRejectedValue(dejaPayee());
    await verifierSortie(sortie(), CTX, e);
    expect((e.journaliser.mock.calls[0] as unknown[])[2]).toMatchObject({
      lots: 0,
      cout_deja_paye_usd: 0.6,
    });
  });

  it("rang du lot transmis : 0 puis 1", async () => {
    vi.resetModules();
    const assertPlafondsClaude = vi.fn(async () => ({
      model: "claude-sonnet-5-5",
      reservation: { id: "R1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
      coutReserveUsd: 0,
    }));
    vi.doMock("../../providers/blog-claude", async (orig) => ({
      ...(await orig<object>()),
      assertPlafondsClaude,
    }));
    const frais = await import("../verification-web-elargie");
    const { appeler, solder, journaliser } = deps();
    await frais.verifierSortie(sortie(20), CTX, { appeler, solder, journaliser });
    const options = assertPlafondsClaude.mock.calls.map((c) => (c as unknown[])[6]);
    expect(options).toEqual([
      { plafondJobUsd: 3, lot: 0 },
      { plafondJobUsd: 3, lot: 1 },
    ]);
    vi.doUnmock("../../providers/blog-claude");
  });

  const note = {
    statut: "complete" as const,
    verdicts: [{ affirmation: "a", statut: "verifiee" as const, note: "", sources: [] }],
    sources: [],
  };

  it("reporterNote : note gardée et marquée, texte et coût intacts", () => {
    const neuve = sortie();
    const out = reporterNote({ verificationWeb: note }, neuve);
    expect(out).toEqual({ ...neuve, verificationWeb: { ...note, texteReecrit: true } });
    expect(reporterNote({ verificationWebAbandonnee: "réseau" }, neuve)).toEqual({
      ...neuve,
      verificationWebAbandonnee: "réseau",
    });
  });

  it("reporterNote : rien à reporter = même référence", () => {
    const neuve = sortie();
    expect(reporterNote(null, neuve)).toBe(neuve);
    expect(reporterNote({}, neuve)).toBe(neuve);
    expect(reporterNote({ verificationWeb: "x" as never }, neuve)).toBe(neuve);
    const notee = { ...neuve, verificationWeb: note };
    expect(reporterNote({ verificationWebAbandonnee: "réseau" }, notee)).toBe(notee);
  });

  it("reporterNote : une note sans verdict n'est pas reportée", () => {
    const neuve = sortie();
    const impossible = { statut: "impossible" as const, verdicts: [], sources: [] };
    expect(reporterNote({ verificationWeb: impossible }, neuve)).toBe(neuve);
  });

  it("renvoi de l'équipe : la note sans verdict suit aussi le texte, avec sa raison", () => {
    const neuve = sortie();
    const impossible = {
      statut: "impossible" as const,
      raison: "Plafond du jour",
      verdicts: [],
      sources: [],
    };
    expect(reporterNote({ verificationWeb: impossible }, neuve, { sansVerdict: true })).toEqual({
      ...neuve,
      verificationWeb: { ...impossible, texteReecrit: true },
    });
  });

  it("texte plus long, lot 0 déjà payé, lot 1 vérifié : les anciens verdicts sont gardés à part", async () => {
    const d = deps();
    d.reserver.mockRejectedValueOnce(dejaPayee());
    const out = await verifierSortie(sortie(20), CTX, {
      ...d,
      ancienne: { verificationWeb: note },
    });
    expect(d.appeler).toHaveBeenCalledTimes(1);
    expect(out.verificationWeb?.statut).toBe("partielle");
    expect(out.verificationWeb?.verdictsAnterieurs).toEqual(note.verdicts);
    expect(out.verificationWeb?.raison).toContain("anciens verdicts gardés");
    expect(out.verificationWeb?.raison).not.toContain("résultat perdu");
    // Les verdicts neufs seuls comptent dans la note.
    expect(out.verificationWeb?.verdicts.map((v) => v.affirmation)).not.toContain("a");
  });

  it("sans ancienne note : ni verdicts antérieurs, ni promesse", async () => {
    const d = deps();
    d.reserver.mockRejectedValueOnce(dejaPayee());
    const out = await verifierSortie(sortie(20), CTX, d);
    expect(out.verificationWeb).not.toHaveProperty("verdictsAnterieurs");
    expect(out.verificationWeb?.raison).toContain("résultat perdu");
  });

  it("lot 0 déjà payé puis panne au lot 1 : les deux raisons sont dites", async () => {
    const d = deps();
    d.reserver.mockRejectedValueOnce(dejaPayee());
    d.appeler.mockRejectedValue(new Error("réseau coupé"));
    const warn = espionnerWarn();
    const out = await verifierSortie(sortie(20), CTX, d);
    expect(out.verificationWeb?.raison).toContain("déjà payée");
    expect(out.verificationWeb?.raison).toContain("réseau coupé");
    expect(abandons(warn)).toHaveLength(1);
  });

  it("cumulRedaction : éteint = cumul total", () => {
    expect(cumulRedaction("guide_pilier", "total", "hors", {})).toBe("total");
    expect(cumulRedaction("guide_pilier", "total", "hors", ALLUME)).toBe("hors");
  });
});
