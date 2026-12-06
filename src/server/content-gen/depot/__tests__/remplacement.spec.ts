import { describe, expect, it, vi } from "vitest";
import { lireArgumentsRemplacement } from "../remplacer";
import {
  remplacerTexteDepose,
  fusionnerRemplacement,
  type PortsRemplacement,
} from "../remplacement";
import { CREATEUR_DEPOT } from "../depot";
import type { JobDepose } from "../verification";
import { SUJET, markdownValide, portsFactices } from "./outils";

const PLAN = [SUJET];

interface SortieLue extends Record<string, unknown> {
  apportsMarques: Array<{ type: string }>;
  textesRemplaces: Array<{ bodyHtml: string; directAnswer: string }>;
  depotManuel: { depotLe: string };
}
const APPORTS =
  "\n## Apports\n\n" +
  "<!--apport:B-->En 2024, 37 % des PME ont utilisé l'IA ([INSEE](https://www.insee.fr/fr/x), 2024).<!--/apport-->\n\n";
const NOUVEAU = markdownValide({ corps: APPORTS });

const ANCIENNE = {
  title: SUJET.question,
  primaryKeyword: SUJET.question,
  slug: "former-equipe-ia",
  directAnswer: "Ancienne réponse.",
  bodyHtml: "<h2>Ancien</h2><p>Ancien texte.</p>",
  bodyText: "Ancien texte.",
  faq: [{ question: "q", answer: "a" }],
  tags: [],
  apportsMarques: [],
  factCheckClaudePasse: true,
  sourcesFactCheck: [{ url: "https://insee.fr", title: "INSEE" }],
  coutFactCheckUsd: 0.12,
  verificationDepot: { finLe: "2026-12-05T08:00:00Z", issue: "verifie" },
  barrieresRelecture: [
    { code: "fact-check-claude", libelle: "réserve" },
    { code: "mots", libelle: "court" },
  ],
  heroImageFilePath: "https://x/y.jpg",
  heroImageSource: "unsplash",
  depotManuel: { origine: "redige-hors-application", depotLe: "2026-12-01T10:00:00Z" },
  chaine: { issue: "ok", voie: "depot" },
};

const JOB: JobDepose = {
  id: "job1",
  status: "needs_review",
  createdBy: CREATEUR_DEPOT,
  contentType: "blog_from_title",
  articleExiste: false,
  sortie: ANCIENNE,
};

function ports(over: Partial<PortsRemplacement> = {}, job: JobDepose | null = JOB, fiche = true) {
  const { ports: base } = portsFactices();
  const { creer: _c, jobExistant: _j, ...controles } = base;
  void _c;
  void _j;
  const appliquer = vi.fn(async () => "ecrit" as const);
  const declarer = vi.fn(async () => "intention déclarée");
  const p: PortsRemplacement = {
    ...controles,
    chargerJob: async () => job,
    ficheEnAttente: async () => fiche,
    appliquer,
    declarer,
    ...over,
  };
  return { p, appliquer, declarer };
}

const entree = (over: Partial<{ id: string; markdown: string; ecrire: boolean }> = {}) => ({
  id: "E01",
  markdown: NOUVEAU,
  ecrire: true,
  ...over,
});

describe("remplacerTexteDepose", () => {
  it("essai à blanc par défaut : contrôle tout, n'écrit rien", async () => {
    const { p, appliquer, declarer } = ports();
    const r = await remplacerTexteDepose(p, PLAN, entree({ ecrire: false }));
    expect(r.issue).toBe("essai");
    expect(r.preuveInvalidee).toBe(true);
    expect(appliquer).not.toHaveBeenCalled();
    expect(declarer).toHaveBeenCalledWith("job1", SUJET.question, false);
  });

  it("--ecrire : remplace le texte, garde l'ancien, invalide la preuve, ne change pas le statut", async () => {
    const { p, appliquer, declarer } = ports();
    const r = await remplacerTexteDepose(p, PLAN, entree());
    expect(r.issue).toBe("remplace");
    expect(appliquer).toHaveBeenCalledOnce();
    const [jobId, d] = appliquer.mock.calls[0] as unknown as [
      string,
      { fusionner: (f: Record<string, unknown>) => SortieLue; note: string },
    ];
    expect(jobId).toBe("job1");
    const s = d.fusionner(ANCIENNE);
    expect(s).toBeDefined();
    expect(String(s.bodyHtml)).toContain("Apports");
    expect(String(s.bodyHtml)).not.toContain("<!--apport");
    // preuve et résultat de la vérification des faits invalidés
    for (const k of [
      "factCheckClaudePasse",
      "sourcesFactCheck",
      "coutFactCheckUsd",
      "verificationDepot",
    ])
      expect(s[k]).toBeUndefined();
    expect(JSON.stringify(s.barrieresRelecture ?? [])).not.toContain("fact-check-claude");
    // apports B07 réécrits, intention B05 déclarée
    expect(s.apportsMarques.map((a) => a.type)).toEqual(["B"]);
    expect(declarer).toHaveBeenCalledWith("job1", SUJET.question, true);
    // historique : l'ancien texte est conservé
    expect(s.textesRemplaces).toHaveLength(1);
    expect(s.textesRemplaces[0]?.bodyHtml).toBe(ANCIENNE.bodyHtml);
    expect(s.textesRemplaces[0]?.directAnswer).toBe("Ancienne réponse.");
    // couverture, provenance et chaîne conservées
    expect(s.heroImageFilePath).toBe("https://x/y.jpg");
    expect(s.depotManuel.depotLe).toBe("2026-12-01T10:00:00Z");
    expect(s.chaine).toEqual(ANCIENNE.chaine);
    expect(r.motifs).toEqual([]);
    expect(r.avertissements.join()).toContain("--verifier");
  });

  it("idempotente : le même texte relancé n'écrit rien", async () => {
    const premiere = ports();
    await remplacerTexteDepose(premiere.p, PLAN, entree());
    const [, d] = premiere.appliquer.mock.calls[0] as unknown as [
      string,
      { fusionner: (f: Record<string, unknown>) => Record<string, unknown> },
    ];
    const { p, appliquer } = ports({}, { ...JOB, sortie: d.fusionner(ANCIENNE) });
    const r = await remplacerTexteDepose(p, PLAN, entree());
    expect(r.issue).toBe("deja_a_jour");
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("idempotente sur la vraie base : JSONB réordonne les clés des objets", async () => {
    const premiere = ports();
    await remplacerTexteDepose(premiere.p, PLAN, entree());
    const [, d] = premiere.appliquer.mock.calls[0] as unknown as [
      string,
      { fusionner: (f: Record<string, unknown>) => Record<string, unknown> },
    ];
    const relu = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(relu)
        : v && typeof v === "object"
          ? Object.fromEntries(
              Object.entries(v as Record<string, unknown>)
                .sort(([a], [b]) => (a < b ? 1 : -1))
                .map(([k, x]) => [k, relu(x)]),
            )
          : v;
    const { p, appliquer } = ports(
      {},
      { ...JOB, sortie: relu(d.fusionner(ANCIENNE)) as Record<string, unknown> },
    );
    const r = await remplacerTexteDepose(p, PLAN, entree());
    expect(r.issue).toBe("deja_a_jour");
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("refuse (rien d'écrit) : sujet inconnu, job inconnu, pas un dépôt manuel", async () => {
    for (const [pp, e] of [
      [ports().p, entree({ id: "E99" })],
      [ports({}, null).p, entree()],
      [ports({}, { ...JOB, createdBy: "system" }).p, entree()],
    ] as const) {
      const r = await remplacerTexteDepose(pp, PLAN, e);
      expect(r.issue).toBe("refuse");
    }
  });

  it("refuse : publié, plus en attente (statut ou fiche), vérification en cours", async () => {
    const cas: Array<ReturnType<typeof ports>> = [
      ports({}, { ...JOB, articleExiste: true }),
      ports({}, { ...JOB, status: "published" }),
      ports({}, { ...JOB, status: "running_qa" }),
      ports({}, JOB, false),
      ports(
        {},
        {
          ...JOB,
          sortie: { ...ANCIENNE, verificationDepot: { debutLe: "2026-12-05T09:50:00Z" } },
        },
      ),
    ];
    for (const c of cas) {
      const r = await remplacerTexteDepose(c.p, PLAN, entree());
      expect(r.issue).toBe("refuse");
      expect(c.appliquer).not.toHaveBeenCalled();
      expect(c.declarer).not.toHaveBeenCalled();
    }
  });

  it("une vérification commencée il y a plus de 30 minutes sans fin ne bloque plus", async () => {
    const { p } = ports(
      {},
      {
        ...JOB,
        sortie: { ...ANCIENNE, verificationDepot: { debutLe: "2026-12-05T09:00:00Z" } },
      },
    );
    expect((await remplacerTexteDepose(p, PLAN, entree({ ecrire: false }))).issue).toBe("essai");
  });

  it("mêmes contrôles gratuits que le dépôt : interdit, format, slug publié, doublon", async () => {
    const interdit = markdownValide({
      corps: "\n## Cadre\n\nNotre label Qualiopi garantit tout.\n",
    });
    for (const [over, md] of [
      [{}, interdit],
      [{}, "pas un markdown"],
      [{ articlesPublies: async () => [{ titre: "Autre", slug: "former-equipe-ia" }] }, NOUVEAU],
      [{ doublonJobs: async () => ({ passed: false, reason: "trop proche" }) }, NOUVEAU],
    ] as const) {
      const { p, appliquer } = ports(over);
      const r = await remplacerTexteDepose(p, PLAN, entree({ markdown: md }));
      expect(r.issue).toBe("refuse");
      expect(appliquer).not.toHaveBeenCalled();
    }
  });

  it("le contrôle de doublon écarte le job lui-même", async () => {
    const doublonJobs = vi.fn(async () => ({ passed: true }));
    await remplacerTexteDepose(ports({ doublonJobs }).p, PLAN, entree({ ecrire: false }));
    expect(doublonJobs).toHaveBeenCalledWith(SUJET.question, SUJET.question, "job1");
  });

  it("refuse si l'état a changé entre le contrôle et l'écriture", async () => {
    const { p } = ports({ appliquer: async () => "etat_change" });
    const r = await remplacerTexteDepose(p, PLAN, entree());
    expect(r.issue).toBe("refuse");
  });

  it("markdown vide : refus", async () => {
    const r = await remplacerTexteDepose(ports().p, PLAN, entree({ markdown: "  " }));
    expect(r.issue).toBe("refuse");
  });
});

describe("fusionnerRemplacement", () => {
  it("accumule l'historique des textes remplacés", () => {
    const une = fusionnerRemplacement(ANCIENNE, { bodyHtml: "<p>2</p>", directAnswer: "2" }, "t1");
    const deux = fusionnerRemplacement(
      une.sortie,
      { bodyHtml: "<p>3</p>", directAnswer: "3" },
      "t2",
    );
    const h = deux.sortie.textesRemplaces as Array<{ bodyHtml: string; remplaceLe: string }>;
    expect(h.map((x) => x.bodyHtml)).toEqual([ANCIENNE.bodyHtml, "<p>2</p>"]);
    expect(h.map((x) => x.remplaceLe)).toEqual(["t1", "t2"]);
  });
});

describe("lireArgumentsRemplacement", () => {
  it("--id obligatoire, --ecrire optionnel, argument inconnu refusé", () => {
    expect(lireArgumentsRemplacement(["--id", "E02"])).toEqual({ id: "E02", ecrire: false });
    expect(lireArgumentsRemplacement(["--id=E02", "--ecrire"])).toEqual({
      id: "E02",
      ecrire: true,
    });
    expect(typeof lireArgumentsRemplacement([])).toBe("string");
    expect(typeof lireArgumentsRemplacement(["--id", "E02", "--x"])).toBe("string");
  });
});
