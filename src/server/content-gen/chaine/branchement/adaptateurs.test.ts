import { afterEach, describe, expect, it, vi } from "vitest";
import { REALISATIONS } from "../../../realisations-concretes/donnees.generated";
import { PLAN_365 } from "../../plan-365/donnees";
import type { SujetPlan365 } from "../../plan-365/types";
import type { ContenuARelire } from "../orchestrateur";
import { CompteurCout, type AppelModele } from "../roles/commun";
import { strategeBrief } from "../roles/strateg-brief";
import {
  MARQUEUR_FACT_CHECK_CLAUDE,
  besoinDepuisSujetPlan365,
  contextePlanDepuisSujet,
  liensInternesDuPlan,
  sortieDepuisContenu,
  sujetPlan365Sensible,
} from "./adaptateurs";

const sujet = (o: Partial<SujetPlan365> = {}): SujetPlan365 => ({
  n: 4,
  jourCible: "2026-12-04",
  id: "E04",
  question: "Peut-on enfin arrêter de saisir les notes de frais à la main ?",
  motCle: "automatiser les notes de frais",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: "comptabilite_finance",
  activiteSlug: "implementation",
  titreDate: false,
  angle: "Hypothèse éditoriale : le temps de relecture, pas la saisie, est le vrai coût.",
  longueurCible: 1500,
  liensInternes: ["/implementation/processus", "/glossaire/assistant-ia"],
  sourcesOfficielles: ["Baromètre France Num 2026 (DGE)"],
  ...o,
});

describe("besoinDepuisSujetPlan365", () => {
  it("construit un besoin du plan, SANS note de terrain, sans donnée propre ni question inventée", () => {
    const b = besoinDepuisSujetPlan365(sujet(), "job-1");
    expect(b.contenuId).toBe("job-1");
    expect(b.strateg.besoin).toEqual({
      question: "Peut-on enfin arrêter de saisir les notes de frais à la main ?",
      origine: "plan-editorial",
      reference: "plan365:v1:E04",
    });
    expect(b.strateg.noteTerrain).toBeNull();
    expect(b.strateg.questionsConnues).toEqual([]);
    expect(b.strateg.donneePropreDisponible).toBe(false);
  });

  it("l'angle du plan n'est JAMAIS recopié dans la note de terrain : il reste une donnée du contexte", () => {
    const b = besoinDepuisSujetPlan365(sujet(), "job-1");
    expect(b.strateg.noteTerrain).toBeNull();
    expect(b.strateg.contextePlan).toEqual({
      angle: "Hypothèse éditoriale : le temps de relecture, pas la saisie, est le vrai coût.",
      longueurCible: 1500,
      gabaritImpose: "guide",
      liensInternes: ["/fr/implementation/processus", "/fr/glossaire/assistant-ia"],
      sourcesOfficielles: ["Baromètre France Num 2026 (DGE)"],
      motCle: sujet().motCle,
    });
  });

  it("metaTitre du CSV présent : metaTitreImpose passe au contexte, tel quel", () => {
    const c = contextePlanDepuisSujet(
      sujet({ metaTitre: "Automatiser vos notes de frais sans saisie" }),
    );
    expect(c.metaTitreImpose).toBe("Automatiser vos notes de frais sans saisie");
  });

  it("type du titre : le modèle du plan devient le gabarit imposé (comparatif), un modèle inconnu n'impose rien", () => {
    expect(contextePlanDepuisSujet(sujet({ modele: "comparatif" })).gabaritImpose).toBe(
      "comparatif",
    );
    expect("gabaritImpose" in contextePlanDepuisSujet(sujet({ modele: "inconnu" }))).toBe(false);
  });

  it("metaTitre du CSV absent : metaTitreImpose est omis (clé absente)", () => {
    const c = contextePlanDepuisSujet(sujet());
    expect("metaTitreImpose" in c).toBe(false);
  });

  it("les quatre champs facultatifs absents donnent un contexte vide, jamais une erreur", () => {
    const brut: Record<string, unknown> = { ...sujet() };
    for (const k of ["angle", "longueurCible", "liensInternes", "sourcesOfficielles"])
      delete brut[k];
    const nu = brut as unknown as SujetPlan365;
    expect(besoinDepuisSujetPlan365(nu, "j").strateg.contextePlan).toEqual({
      angle: null,
      longueurCible: null,
      gabaritImpose: "guide",
      liensInternes: [],
      sourcesOfficielles: [],
      motCle: sujet().motCle,
    });
  });

  it("un motCle fait seulement d'espaces n'est pas imposé : l'ancien comportement (clé absente)", () => {
    const c = besoinDepuisSujetPlan365(sujet({ motCle: "   " }), "j").strateg.contextePlan;
    expect(c).not.toHaveProperty("motCle");
  });

  it("les liens du plan sont préfixés /fr, dédoublonnés, et jamais /appel ni réservation", () => {
    const s = sujet({
      liensInternes: [
        "/journee-ia",
        "/fr/journee-ia",
        "/appel",
        "/appel/reserver",
        "//evil.example/x",
        "https://exemple.fr/x",
        "/contact",
      ],
    });
    expect(liensInternesDuPlan(s)).toEqual(["/fr/journee-ia", "/fr/contact"]);
  });

  it("sujet sensible : titre daté, ou droit, aides, conformité, IA réglementée", () => {
    expect(sujetPlan365Sensible(sujet())).toBe(false);
    expect(sujetPlan365Sensible(sujet({ titreDate: true }))).toBe(true);
    expect(sujetPlan365Sensible(sujet({ question: "Que dit l'AI Act sur mon chatbot ?" }))).toBe(
      true,
    );
    expect(
      sujetPlan365Sensible(
        sujet({ sourcesOfficielles: ["Code du travail (durées) — Légifrance"] }),
      ),
    ).toBe(true);
    expect(sujetPlan365Sensible(sujet({ motCle: "consulter le CSE sur l'IA" }))).toBe(true);
    // « loi » ne se déclenche pas dans un mot plus long.
    expect(sujetPlan365Sensible(sujet({ motCle: "un tableau de bord qui s'emploie vite" }))).toBe(
      false,
    );
  });

  it("couvre les 365 sujets du plan sans erreur, notes toujours nulles, aucun lien /appel", () => {
    for (const s of PLAN_365) {
      const b = besoinDepuisSujetPlan365(s, "j");
      expect(b.strateg.noteTerrain, s.id).toBeNull();
      expect(b.strateg.besoin.reference).toBe(`plan365:v1:${s.id}`);
      for (const l of b.strateg.contextePlan?.liensInternes ?? []) {
        expect(l, s.id).toMatch(/^\/fr(\/|$)/);
        expect(l, s.id).not.toMatch(/appel/);
      }
    }
  });

  // Test 13 (adapté à la décision du propriétaire : plus de note de terrain).
  it("sans note, le stratège N'EST PLUS pas_de_matiere d'office : il appelle le modèle, avec le plan en DONNÉES", async () => {
    const b = besoinDepuisSujetPlan365(sujet(), "job-1");
    const vus: Array<{ system: string; user: string }> = [];
    const appel: AppelModele = async (req) => {
      vus.push({ system: req.system, user: req.user });
      return {
        texte: JSON.stringify({ verdict: "pas_d_angle", raison: "rien d'étayé" }),
        coutUsd: 0.1,
        sources: [],
      };
    };
    const r = await strategeBrief(
      {
        ...b.strateg,
        urlSite: "https://axion-ia.com",
        urlCouvrante: () => null,
        pageProprietaire: () => null,
      },
      appel,
      new CompteurCout(),
    );
    // Sans aucune source publique, une relance demande un brief sans source ; refusé encore : abandon.
    expect(vus).toHaveLength(2);
    expect(r.verdict).toBe("pas_d_angle");
    const { user, system } = vus[0]!;
    expect(user).toContain('source="plan-angle-propose"');
    expect(user).toContain('source="plan-sources-officielles"');
    expect(user).toContain("Note de terrain : aucune.");
    expect(user).not.toContain('source="note-de-terrain"');
    expect(system).toContain("N'invente JAMAIS une expérience vécue, un client");
  });

  it("aucune source publique lue : jamais pas_de_matiere pour ce seul manque", async () => {
    const b = besoinDepuisSujetPlan365(sujet(), "job-1");
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ verdict: "brief", intention: "informational" }),
      coutUsd: 0.1,
      sources: [],
    });
    const r = await strategeBrief(
      {
        ...b.strateg,
        urlSite: "https://axion-ia.com",
        urlCouvrante: () => null,
        pageProprietaire: () => null,
      },
      appel,
      new CompteurCout(),
    );
    // Le brief reste jugé sur le reste (ici incomplet).
    expect(r.verdict).not.toBe("pas_de_matiere");
  });
});

const contenu = (o: Partial<ContenuARelire> = {}): ContenuARelire => ({
  contenuId: "job-1",
  titre: "Automatiser les notes de frais : le guide du dirigeant",
  metaDescription:
    "Les notes de frais se saisissent encore à la main dans beaucoup de PME : ce que l'automatisation change, et ce qu'elle ne change pas.",
  article: {
    directAnswer: "Oui, en grande partie.",
    bodyHtml:
      '<h2>Que peut-on automatiser ?</h2><p data-aeo="answer">Texte. <a href="/fr/contact">Contact</a> ' +
      '<a href="/fr/appel">Réserver</a> <a href="https://calendly.com/x/y">Calendly</a> ' +
      '<a href="https://www.insee.fr/a">Insee</a></p><script>alert(1)</script>',
    faq: [{ question: "Combien de temps ?", answer: "Quelques semaines." }],
    h1DansSortieBrute: false,
  },
  faits: [
    {
      enonce: "Un fait.",
      valeur: null,
      extrait: "extrait",
      url: "https://www.insee.fr/a",
      editeur: "Insee",
      datePublication: "2026-01-10",
      confiance: "haute",
      texteReference: false,
    },
    {
      enonce: "Un autre fait.",
      valeur: null,
      extrait: "extrait",
      url: "https://www.insee.fr/a",
      editeur: "Insee <b>",
      datePublication: "2026-01-10",
      confiance: "haute",
      texteReference: false,
    },
  ],
  note: 86,
  versionPorte: "porte-v1",
  reecrituresFaites: 1,
  coutUsd: 1.234,
  relectureObligatoire: false,
  ...o,
});

describe("sortieDepuisContenu : apports (B07) et mot-clé (B05)", () => {
  const B =
    "<!--apport:B--><p>Selon l'<a href=\"https://www.insee.fr/x\">Insee</a> (2025), 18 % des PME utilisent l'IA.</p><!--/apport-->";
  const C =
    "<!--apport:C--><p>L'AI Act concerne l'employeur qui fait utiliser un outil d'IA à ses équipes.</p><!--/apport-->";

  it("garde les apports dans la sortie, jamais dans le HTML, et pose le mot-clé principal", () => {
    const c = contenu();
    const r = sortieDepuisContenu(
      { ...c, article: { ...c.article, bodyHtml: `${c.article.bodyHtml}${B}${C}` } },
      sujet(),
    ) as unknown as {
      bodyHtml: string;
      apportsMarques: Array<{ type: string }>;
      primaryKeyword: string;
    };
    expect(r.bodyHtml).not.toMatch(/apport:|<!--/);
    expect(r.apportsMarques.map((a) => a.type)).toEqual(["B", "C"]);
    expect(r.primaryKeyword).toBe(sujet().motCle);
  });
});

describe("sortieDepuisContenu", () => {
  it("title = la question du plan même si le titre du brief diffère, avec un avertissement journalisé", () => {
    const s = sujet();
    const r = sortieDepuisContenu(contenu(), s);
    expect(r.title).toBe(s.question);
    expect(r.chaine.journal).toContain("titre_du_brief_remplace_par_la_question_du_plan");
    const egal = sortieDepuisContenu(contenu({ titre: s.question }), s);
    expect(egal.chaine.journal).not.toContain("titre_du_brief_remplace_par_la_question_du_plan");
  });

  it("slug = slugSeo(motCle) ; metaTitle : jamais coupé (null → vide, ou unité entière de 38 à 45)", () => {
    const r = sortieDepuisContenu(contenu(), sujet());
    expect(r.slug).toBe("automatiser-notes-frais");
    // La question de 61 caractères n'a ni unité entière ni séparateur : rien n'est coupé.
    expect(r.metaTitle).toBe("");
    const long = sortieDepuisContenu(
      contenu(),
      sujet({
        question:
          "Un titre imposé par le plan, beaucoup trop long pour tenir dans la balise title ?",
      }),
    );
    expect(long.metaTitle).toBe("");
    expect(long.title.length).toBeGreaterThan(49);
    const entiere = "Automatiser vos notes de frais sans erreur";
    const unite = sortieDepuisContenu(
      contenu(),
      sujet({ question: `${entiere} : le guide complet du dirigeant de PME` }),
    );
    expect(unite.metaTitle).toBe(entiere);
  });

  it("un metaTitre valide du brief est retenu", () => {
    const mt = "Automatiser vos notes de frais sans saisie";
    const r = sortieDepuisContenu(contenu({ metaTitre: mt }), sujet());
    expect(r.metaTitle).toBe(mt);
    expect(r.chaine.journal.some((l) => l.startsWith("meta_titre_ecarte"))).toBe(false);
  });

  it("un metaTitre de 47 caractères est écarté et journalisé, sans coupe", () => {
    const trop = "Automatiser vos notes de frais sans saisie manu";
    expect(trop).toHaveLength(47);
    const r = sortieDepuisContenu(contenu({ metaTitre: trop }), sujet());
    expect(r.metaTitle).toBe("");
    expect(r.chaine.journal.some((l) => l.startsWith("meta_titre_ecarte:brief"))).toBe(true);
  });

  it("le metaTitre du CSV prime sur celui du brief", () => {
    const csv = "Automatiser les notes de frais en 3 étapes";
    const r = sortieDepuisContenu(
      contenu({ metaTitre: "Automatiser vos notes de frais sans saisie" }),
      sujet({ metaTitre: csv }),
    );
    expect(r.metaTitle).toBe(csv);
  });

  it("HTML assaini, aucun lien /appel ni Calendly, texte des liens retirés conservé", () => {
    const r = sortieDepuisContenu(contenu(), sujet());
    expect(r.bodyHtml).not.toMatch(/<script/i);
    expect(r.bodyHtml).not.toMatch(/alert\(1\)/);
    expect(r.bodyHtml).not.toMatch(/href="[^"]*\/appel/);
    expect(r.bodyHtml).not.toMatch(/href="[^"]*calendly/i);
    expect(r.bodyHtml).toContain("Réserver");
    expect(r.bodyHtml).toContain('href="/fr/contact"');
    expect(r.bodyText).not.toMatch(/alert\(1\)/);
    expect(r.chaine.journal.some((l) => l.startsWith("liens_interdits_retires:"))).toBe(true);
  });

  it("C44 : un lien non testable accepté laisse un code au journal de la sortie", () => {
    const avis = {
      section: 0,
      probleme: "lien_non_testable",
      attendu: "À ouvrir à la main",
      demandeePar: "verificateur",
    } as const;
    const avec = sortieDepuisContenu(contenu({ correctionsARelire: [avis] }), sujet());
    expect(avec.chaine.journal).toContain("lien_non_testable:1");
    const sans = sortieDepuisContenu(contenu(), sujet());
    expect(sans.chaine.journal.some((l) => l.startsWith("lien_non_testable"))).toBe(false);
  });

  it("pose la section Sources d'après les faits, sans doublon d'URL, titres échappés", () => {
    const r = sortieDepuisContenu(contenu(), sujet());
    expect(r.bodyHtml).toContain('id="sources-axion"');
    expect(r.bodyHtml.match(/<li><a href="https:\/\/www\.insee\.fr\/a"/g)).toHaveLength(1);
    expect(r.bodyHtml).not.toContain("Insee <b>");
  });

  it("porte les scores, la FAQ, les tags et l'objet chaîne", () => {
    const r = sortieDepuisContenu(contenu(), sujet(), {
      parRole: { strateg: 0.3, redacteur: 0.5 },
      journal: ["brief", "faits"],
    });
    expect(r.metaDescription).toContain("notes de frais");
    expect(r.directAnswer).toBe("Oui, en grande partie.");
    expect(r.faq).toEqual([{ question: "Combien de temps ?", answer: "Quelques semaines." }]);
    expect(r.tags).toEqual(["automatiser les notes de frais"]);
    expect(r.seoScore).toBeGreaterThanOrEqual(0);
    expect(r.readabilityScore).toBeGreaterThanOrEqual(0);
    expect(r.qualityScore).toBeGreaterThanOrEqual(0);
    expect(r.wordCount).toBeGreaterThan(0);
    expect(r.totalCostUsd).toBe(1.234);
    expect(r.chaine).toMatchObject({
      version: 1,
      issue: "a_relire",
      coutUsd: 1.234,
      parRole: { strateg: 0.3, redacteur: 0.5 },
      reecritures: 1,
      note: 86,
      versionPorte: "porte-v1",
    });
    expect(r.chaine.journal.slice(0, 2)).toEqual(["brief", "faits"]);
  });

  // Test 5 : garde « faits + porte » de #3024.
  it("ne pose JAMAIS factCheckClaudePasse (réservé au fact-check Claude en aval)", () => {
    expect(MARQUEUR_FACT_CHECK_CLAUDE).toBe("factCheckClaudePasse");
    for (const c of [
      contenu(),
      contenu({ note: 100, reecrituresFaites: 0, relectureObligatoire: true }),
    ]) {
      const r = sortieDepuisContenu(c, sujet(), { journal: ["factCheckClaudePasse"] });
      expect(Object.keys(r)).not.toContain("factCheckClaudePasse");
      expect(Object.keys(r.chaine)).not.toContain("factCheckClaudePasse");
      const aplati = JSON.stringify(r, (_, v) => v);
      // Aucune clé de ce nom, à aucun niveau (le texte d'un journal fourni par l'appelant n'en est pas une).
      expect(aplati).not.toMatch(/"factCheckClaudePasse"\s*:/);
    }
  });
});

describe("sortieDepuisContenu : « Sources » ne liste que les sources liées ou nommées", () => {
  const avec = (editeur: string, url: string, corps = "", faq = "Quelques semaines.") => {
    const c = contenu();
    return sortieDepuisContenu(
      {
        ...c,
        faits: [...c.faits, { ...c.faits[0]!, url, editeur }],
        article: {
          ...c.article,
          bodyHtml: `${c.article.bodyHtml}${corps}`,
          faq: [{ question: "Combien de temps ?", answer: faq }],
        },
      },
      sujet(),
    ).bodyHtml;
  };
  const LOI = "https://www.legifrance.gouv.fr/loi-lue";

  it("une page lue mais ni liée ni nommée n'est pas listée", () => {
    const html = avec("Légifrance", LOI);
    expect(html).toContain('<section id="sources-axion">');
    expect(html).toContain("https://www.insee.fr/a");
    expect(html).not.toContain(LOI);
  });

  it("nommée dans le corps : listée", () => {
    expect(avec("Légifrance", LOI, "<p>Le texte est publié sur Légifrance.</p>")).toContain(LOI);
  });

  it("nommée dans la FAQ : listée", () => {
    expect(avec("Légifrance", LOI, "", "Voyez le texte sur Légifrance.")).toContain(LOI);
  });

  it("liée dans la FAQ : listée", () => {
    expect(avec("Légifrance", LOI, "", `<a href="${LOI}">Le texte</a>`)).toContain(LOI);
  });

  it("une autre page d'un éditeur déjà lié n'est pas ajoutée par son nom", () => {
    expect(avec("Insee", "https://www.insee.fr/autre")).not.toContain("insee.fr/autre");
  });

  it("aucune source liée ni nommée : pas de section, rien d'inventé", () => {
    const c = contenu();
    const r = sortieDepuisContenu(
      { ...c, article: { ...c.article, bodyHtml: "<h2>Quoi ?</h2><p>Texte.</p>" } },
      sujet(),
    );
    expect(r.bodyHtml).not.toContain("sources-axion");
  });
});

describe("contextePlanDepuisSujet : situations du catalogue (CONTENU_SITUATIONS_V1)", () => {
  afterEach(() => vi.unstubAllEnvs());
  const fiche = REALISATIONS.find((r) => r.pourQui.trim() !== "" && r.ligneDevis.trim() !== "")!;
  const avecIds = () => sujet({ realisationIds: [fiche.id] });

  it("allumé avec des identifiants : le titre de la fiche, jamais « Pour qui » ni la ligne de devis", () => {
    vi.stubEnv("CONTENU_SITUATIONS_V1", "true");
    const c = contextePlanDepuisSujet(avecIds());
    expect(c.situations).toContain(fiche.titre.slice(0, 40));
    expect(c.situations).not.toContain(fiche.pourQui);
    expect(c.situations).not.toContain(fiche.ligneDevis);
    expect(c.situations!.length).toBeLessThanOrEqual(3000);
  });

  it("éteint : pas de champ", () => {
    vi.stubEnv("CONTENU_SITUATIONS_V1", "false");
    expect(contextePlanDepuisSujet(avecIds())).not.toHaveProperty("situations");
  });

  it("allumé sans identifiant : pas de champ", () => {
    vi.stubEnv("CONTENU_SITUATIONS_V1", "true");
    expect(contextePlanDepuisSujet(sujet())).not.toHaveProperty("situations");
  });
});

describe("sortieDepuisContenu : relecture obligatoire (C44)", () => {
  const s = sujet();
  it("transmet le marqueur quand un défaut de fond n'a pas été corrigé", () => {
    const r = sortieDepuisContenu(contenu({ relectureObligatoire: true }), s);
    expect(r.chaine.relectureObligatoire).toBe(true);
  });
  it("ne pose rien sinon", () => {
    const r = sortieDepuisContenu(contenu({ relectureObligatoire: false }), s);
    expect(r.chaine).not.toHaveProperty("relectureObligatoire");
  });
});

describe("questionsConnues (GEO-D)", () => {
  const mc = sujet().motCle;
  const mot = mc.split(/\s+/).find((m) => m.length > 4) ?? mc;
  const requetes = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ requete: `comment utiliser ${mot} cas ${i} ?` }));

  it("sans source : liste vide", () => {
    expect(besoinDepuisSujetPlan365(sujet(), "j").strateg.questionsConnues).toEqual([]);
  });

  it("requêtes fournies : remplies, plafonnées à 20, origine et référence", () => {
    const b = besoinDepuisSujetPlan365(sujet(), "j", { requetesSearchConsole: requetes(35) });
    expect(b.strateg.questionsConnues).toHaveLength(20);
    expect(b.strateg.questionsConnues[0]).toEqual({
      question: `comment utiliser ${mot} cas 0 ?`,
      origine: "search-console",
      reference: `comment utiliser ${mot} cas 0 ?`,
    });
  });

  it("écarte : hors question, sans mot commun, donnée personnelle, doublon", () => {
    const b = besoinDepuisSujetPlan365(sujet(), "j", {
      requetesSearchConsole: [
        { requete: `${mot} prix logiciel` },
        { requete: "comment cuire des pâtes ?" },
        { requete: `comment utiliser ${mot} avec jean@exemple.fr ?` },
        { requete: `comment utiliser ${mot} ?` },
        { requete: `Comment utiliser ${mot}` },
      ],
      besoinsReserve: [
        { id: "b1", question: `Quel coût pour ${mot} ?` },
        { id: "b2", question: `Appelez le 06 12 34 56 78 pour ${mot}` },
      ],
    });
    expect(b.strateg.questionsConnues.map((q) => [q.origine, q.question])).toEqual([
      ["search-console", `comment utiliser ${mot} ?`],
      ["autre-source", `Quel coût pour ${mot} ?`],
    ]);
  });
});

describe("sortieDepuisContenu : avis « à nuancer » (C44)", () => {
  it("écrit sur la fiche du job (chaine.corrections), et seulement ces avis", () => {
    const r = sortieDepuisContenu(
      contenu({
        correctionsARelire: [
          {
            section: 0,
            probleme: "affirmation_a_nuancer : affirmation à nuancer « Une phrase. »",
            attendu: "",
            demandeePar: "verificateur",
          },
          { section: "global", probleme: "meta_longueur", attendu: "", demandeePar: "editeur" },
        ],
      }),
      sujet(),
    );
    expect((r["chaine"] as { corrections?: unknown }).corrections).toEqual([
      {
        section: 0,
        probleme: "affirmation_a_nuancer : affirmation à nuancer « Une phrase. »",
        demandeePar: "verificateur",
      },
    ]);
  });
});

describe("sortieDepuisContenu : une source qui a prouvé une phrase gardée est listée (train 17, relecture)", () => {
  const LOI = "https://www.legifrance.gouv.fr/loi-lue";
  const INUTILE = "https://www.cnil.fr/page-lue";
  const avec = (sourcesProuvees: string[], corps?: string) => {
    const c = contenu();
    const f = c.faits[0]!;
    return sortieDepuisContenu(
      {
        ...c,
        sourcesProuvees,
        faits: [
          ...c.faits,
          { ...f, url: LOI, editeur: "Légifrance" },
          { ...f, url: INUTILE, editeur: "Cnil" },
        ],
        ...(corps ? { article: { ...c.article, bodyHtml: corps } } : {}),
      },
      sujet(),
    ).bodyHtml;
  };

  it("la page qui prouve est listée, la page inutile ne l'est pas", () => {
    const html = avec([LOI]);
    expect(html).toContain(`href="${LOI}"`);
    expect(html).toContain("https://www.insee.fr/a");
    expect(html).not.toContain(INUTILE);
  });

  it("barre finale et ancre ne font pas une autre adresse", () => {
    expect(avec([`${LOI}/#article-2`])).toContain(LOI);
    const html = avec([], `<h2>Quoi ?</h2><p><a href="${LOI}/#a2">Le texte</a></p>`);
    expect(html.match(/legifrance\.gouv\.fr/g)).toHaveLength(2);
    expect(html).toContain('<section id="sources-axion">');
    expect(html).not.toContain(`href="${LOI}"`);
  });
});
