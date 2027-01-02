/**
 * C44 : au plafond de réécritures, réparation MÉCANIQUE des défauts du vérificateur de faits, puis
 * édition sans nouvel appel au vérificateur. Le vérificateur, `analyserArticle` et la réparation sont
 * les VRAIS ; seuls le stratège, le collecteur, le rédacteur, l'expert et l'éditeur sont simulés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (original) => ({
  ...(await original<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (original) => ({
  ...(await original<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (original) => ({
  ...(await original<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", async (original) => ({
  ...(await original<object>()),
  critiquerArticle: vi.fn(),
}));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  type Besoin,
  type EvenementJournal,
  type LigneRefusChaine,
  type PortsChaine,
} from "./orchestrateur";
import { FAQ_MIN_APRES_RETRAIT, reparerDefautsDuVerificateur } from "./reparation-fond";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import type { Correction } from "./roles/commun";
import {
  analyserArticle,
  redigerArticle,
  reecrireSections,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { editerForme } from "./roles/editeur-forme";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import type { ResultatLien } from "./roles/verificateur-faits";

const URL_FAIT = "https://www.insee.fr/fr/statistiques/1";
const EXTRAIT = "En 2025, 37 % des entreprises utilisent un outil de rangement.";
const faits = [
  {
    enonce: "Des entreprises utilisent un outil.",
    url: URL_FAIT,
    editeur: "Insee",
    datePublication: "2026-03-01",
    extrait: EXTRAIT,
    valeur: "37 %",
  },
];
const structure = {
  h1: "Comment gagner du temps au bureau ?",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: [
    { type: "reponse", intitule: "Gagner du temps au bureau" },
    { type: "reponse", intitule: "Choisir une méthode de rangement" },
  ],
  gabaritCible: "guide",
  liensInternes: [],
  fourchetteMots: { min: 10, max: 3000 },
  faqPrevue: [],
  angleUnique: "a",
};
const brief = { motCle: "gagner du temps", intention: "information", questions: [] };
const e = {
  brief,
  structure,
  faits,
  maintenant: new Date("2026-12-26T00:00:00Z"),
} as unknown as EntreeRedaction;

const phrase =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. ";
const remplissage = phrase.repeat(6).trim();
const FAUX = "La loi oblige chaque entreprise à ranger ses dossiers papier.";
const corps = (s0 = "", s1 = "") =>
  `<h2>Gagner du temps au bureau</h2><p>${remplissage}</p><p>${remplissage} ${s0}</p>` +
  `<h2>Choisir une méthode de rangement</h2><p>${remplissage} ${s1}</p>`;
const article = (s0 = "", autre: Partial<ArticleRedige> = {}): ArticleRedige => ({
  directAnswer: phrase.repeat(2).trim(),
  bodyHtml: corps(s0),
  faq: [],
  h1DansSortieBrute: false,
  ...autre,
});
const nonConfirmee = (
  affirmation: string,
  section: Correction["section"] = 0,
  motif = "jugement_modele",
): Correction => ({
  section,
  probleme: `affirmation non confirmée : « ${affirmation} »`,
  attendu: "Retirer l'affirmation",
  verification: { affirmation, motif },
});
const lienMort = (url: string, section: Correction["section"] = 0): Correction => ({
  section,
  probleme: `lien mort ou détourné : ${url}`,
  attendu: "Retirer le lien",
  verification: { url, statut: 404, motif: "statut_http" },
});
const reparer = (a: ArticleRedige, c: Correction[], entree = e) =>
  reparerDefautsDuVerificateur(entree, a, c);
const renonce = (a: ArticleRedige, c: Correction[], raison: string) =>
  expect(reparer(a, c)).toEqual({
    ok: false,
    raison: expect.stringContaining(raison),
    gardes: expect.any(Array),
  });

describe("phrase visée par le vérificateur", () => {
  it.each([
    ["phrase égale", FAUX],
    ["partie de la phrase", "oblige chaque entreprise à ranger ses dossiers"],
    ["casse, accents et ponctuation différents", FAUX.toUpperCase().replace("À", "A")],
  ])("%s : la phrase entière part, le reste est intact", (_n, affirmation) => {
    const avant = article(`${FAUX} Le reste demeure.`);
    const r = reparer(avant, [nonConfirmee(affirmation)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.article.bodyHtml).toBe(avant.bodyHtml.replace(`${FAUX} `, ""));
    expect(r.article.directAnswer).toBe(avant.directAnswer);
    expect(r.retraits).toEqual([
      { section: 0, motif: "verificateur, jugement_modele", nature: "phrase", texte: FAUX },
    ]);
  });

  it("première phrase lue d'une traite avec l'intertitre sans ponctuation", () => {
    const a = article("", {
      bodyHtml: `${corps()}<h3>Ce que dit la loi</h3><p>${FAUX} Le reste demeure.</p>`,
    });
    const r = reparer(a, [nonConfirmee(`Ce que dit la loi ${FAUX}`, 1, "non_examinee")]);
    expect(r.ok && r.article.bodyHtml).toContain("<h3>Ce que dit la loi</h3><p>Le reste demeure.");
  });

  it("la phrase s'arrête au point, même suivi d'une balise fermante", () => {
    const r = reparer(article(`<strong>${FAUX}</strong> Le reste demeure.`), [nonConfirmee(FAUX)]);
    expect(r.ok && r.article.bodyHtml).toContain(" Le reste demeure.</p>");
    expect(r.ok && r.article.bodyHtml).not.toContain("La loi oblige");
  });

  it("la phrase suivante qui la reprend part aussi", () => {
    const r = reparer(article(`${FAUX} Cela pèse sur les équipes. Le reste demeure.`), [
      nonConfirmee(FAUX),
    ]);
    expect(r.ok && r.retraits.map((x) => x.motif)).toEqual([
      "verificateur, jugement_modele",
      "reprise_sans_phrase",
    ]);
  });

  it("section « global » : cherchée dans tout l'article, si elle est unique", () => {
    const r = reparer(article(FAUX), [nonConfirmee(FAUX, "global")]);
    expect(r.ok && r.article.bodyHtml).not.toContain("La loi oblige");
  });
  it.each([1, 9])("section citée fausse (%s) : la phrase unique est retrouvée", (section) => {
    const r = reparer(article(FAUX), [nonConfirmee(FAUX, section)]);
    expect(r).toMatchObject({ ok: true, retraits: [{ section: 0, texte: FAUX }] });
  });
});

describe("on renonce : l'article d'avant est rendu", () => {
  it.each<[string, ArticleRedige, Correction[], string]>([
    ["trop courte", article(FAUX), [nonConfirmee("La loi")], "trop courte"],
    ["introuvable", article(FAUX), [nonConfirmee("Une phrase jamais écrite ici.")], "introuvable"],
    ["ambiguë", article(`${FAUX} Une autre idée. ${FAUX}`), [nonConfirmee(FAUX)], "ambiguë"],
    [
      "la même affirmation ailleurs, non citée",
      article(FAUX, { bodyHtml: corps(FAUX, FAUX) }),
      [nonConfirmee(FAUX)],
      "encore présente ailleurs",
    ],
    [
      "tableau",
      article("", { bodyHtml: `${corps()}<table><tr><td>${FAUX}</td></tr></table>` }),
      [nonConfirmee(FAUX, 1)],
      "tableau",
    ],
    [
      "paragraphe d'un tableau",
      article("", { bodyHtml: `${corps()}<table><tr><td><p>${FAUX} Fin.</p></td></tr></table>` }),
      [nonConfirmee(FAUX, 1)],
      "tableau",
    ],
    [
      "intertitre",
      article("", {
        bodyHtml: `${corps()}<h3>La loi oblige à ranger les dossiers</h3><p>Oui.</p>`,
      }),
      [nonConfirmee("La loi oblige à ranger les dossiers", 1)],
      "intertitre",
    ],
    [
      "paragraphe vide",
      article("", { bodyHtml: `${corps()}<p>${FAUX}</p>` }),
      [nonConfirmee(FAUX, 1)],
      "paragraphe deviendrait vide",
    ],
    [
      "balise coupée",
      article(`<strong>${FAUX} Et la suite</strong> reste là.`),
      [nonConfirmee(FAUX)],
      "coupe une balise",
    ],
    [
      "réponse directe vide",
      article("", { directAnswer: FAUX }),
      [nonConfirmee(FAUX, "directAnswer")],
      "réponse directe",
    ],
    [
      "correction sans cible structurée",
      article(FAUX),
      [{ section: 0, probleme: "affirmation non confirmée : « x »", attendu: "Retirer" }],
      "sans cible",
    ],
  ])("%s", (_n, a, c, raison) => renonce(a, c, raison));

  it("une seule cible sur deux est retrouvée : elle est retirée, l'autre est gardée et signalée", () => {
    const r = reparer(article(`${FAUX} Le reste demeure.`), [
      nonConfirmee(FAUX),
      nonConfirmee("Une phrase jamais écrite ici."),
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.article.bodyHtml).not.toContain(FAUX);
    expect(r.gardes).toEqual([
      expect.objectContaining({
        phrase: "Une phrase jamais écrite ici.",
        motif: expect.stringContaining("introuvable"),
      }),
    ]);
  });

  it("bloc apport qui deviendrait vide", () => {
    const seul = article(`<!--apport:C-->${FAUX}<!--/apport--> Le reste demeure.`);
    // Le marqueur fermant collé au point suit la phrase : la suite, elle, reste.
    renonce(seul, [nonConfirmee(FAUX)], "bloc apport");
    const paragraphe = article("", {
      bodyHtml: `${corps()}<!--apport:A--><p>${FAUX}</p><!--/apport-->`,
    });
    renonce(paragraphe, [nonConfirmee(FAUX, 1)], "deviendrait vide");
  });

  it("bloc apport qui garde du texte : ses deux marqueurs restent en place", () => {
    const a = article(`<!--apport:C-->${FAUX} Une idée propre à la France.<!--/apport--> Fin.`);
    const r = reparer(a, [nonConfirmee(FAUX)]);
    expect(r.ok && r.article.bodyHtml).toContain(
      "<!--apport:C--> Une idée propre à la France.<!--/apport--> Fin.",
    );
  });

  it("FAQ : question entière retirée si le minimum reste tenu, sinon on renonce", () => {
    const faq = (n: number) => [
      ...Array.from({ length: n }, (_, i) => ({
        question: `Comment ranger le dossier ${"ABCDEFGH"[i]} ?`,
        answer: remplissage,
      })),
      { question: "Que dit la loi sur le rangement ?", answer: FAUX },
    ];
    const c = [nonConfirmee(FAUX, "faq")];
    const r = reparer(article("", { faq: faq(FAQ_MIN_APRES_RETRAIT) }), c);
    expect(r.ok && r.article.faq).toHaveLength(FAQ_MIN_APRES_RETRAIT);
    renonce(article("", { faq: faq(FAQ_MIN_APRES_RETRAIT - 1) }), c, "FAQ");
  });

  it("borne de 20 % des mots, CUMULÉE avec la réparation précédente", () => {
    const a = article(FAUX);
    const seule = reparer(a, [nonConfirmee(FAUX)]);
    expect(seule.ok).toBe(true);
    if (!seule.ok) return;
    const { motsReference, motsRetires } = seule.cumul;
    expect(motsRetires).toBe(10);
    const reste = Math.floor(motsReference * 0.2) - motsRetires;
    const avec = (deja: number) =>
      reparerDefautsDuVerificateur(e, a, [nonConfirmee(FAUX)], {
        motsReference,
        motsRetires: deja,
      });
    expect(avec(reste)).toMatchObject({ ok: true, cumul: { motsRetires: reste + 10 } });
    expect(avec(reste + 1)).toMatchObject({
      ok: false,
      raison: expect.stringContaining("plus de 20 %"),
    });
  });
});

describe("lien mort : toutes ses occurrences", () => {
  // Les deux adresses sont au dossier : permises par le contrat, mortes au test.
  const MORT = "https://www.exemple.org/page";
  const avecMort = { ...e, faits: [...e.faits, { ...faits[0]!, url: MORT }] } as EntreeRedaction;
  const a = (t: string) => `<a href="${MORT}">${t}</a>`;

  it("balise enlevée partout, texte gardé", () => {
    const phraseLien = `La ${a("méthode de rangement")} aide à commencer.`;
    const art = article("", {
      bodyHtml: corps(phraseLien, `Une ${a("autre méthode")} existe.`),
      directAnswer: `${phrase.repeat(2)}${phraseLien}`,
    });
    const r = reparer(art, [lienMort(MORT)], avecMort);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(JSON.stringify(r.article)).not.toContain(MORT);
    expect(r.article.bodyHtml).toContain("La méthode de rangement aide à commencer.");
    expect(r.article.bodyHtml).toContain("Une autre méthode existe.");
    expect(r.retraits.map((x) => [x.nature, x.motif])).toEqual(
      Array.from({ length: 3 }, () => ["lien", "lien_mort"]),
    );
  });

  it.each([
    ["chiffre", `La ${a("méthode")} tient en 3 étapes.`],
    ["attribution", `Selon cette ${a("étude")}, le tri aide.`],
    ["renvoi", `Voir ${a("la marche à suivre")} pour commencer.`],
    ["adresse en clair", `La méthode est sur ${a("https://www.exemple.org")} en détail.`],
  ])("phrase avec %s : le lien part, la phrase est gardée et signalée", (_n, p) => {
    const r = reparer(article(`${p} Le reste demeure.`), [lienMort(MORT)], avecMort);
    expect(r.ok && r.retraits.map((x) => x.nature)).toEqual(["lien"]);
    if (!r.ok) return;
    expect(r.article.bodyHtml).not.toContain(MORT);
    expect(r.article.bodyHtml).toContain(p.replace(/<[^>]+>/g, ""));
    expect(r.gardes).toEqual([expect.objectContaining({ probleme: "lien_mort" })]);
  });

  it("lien mort dans un tableau : la balise part, le texte reste", () => {
    const art = article("", {
      bodyHtml: `${corps(`La ${a("méthode")} aide.`)}<table><tr><td>${a("page")}</td></tr></table>`,
    });
    const r = reparer(art, [lienMort(MORT)], avecMort);
    expect(r.ok && r.article.bodyHtml).toContain("<td>page</td>");
    expect(r.ok && r.article.bodyHtml).not.toContain(MORT);
  });
});

// ── De bout en bout ─────────────────────────────────────────────────────────────────────────────

const SOURCEE = `En 2025, 37 % des entreprises utilisent un outil (<a href="${URL_FAIT}">Insee</a>).`;
const HORS_DOSSIER = "Cela représente 58 % des dossiers.";
const FAUX_2 = "La loi impose aussi un classement par couleur dans chaque bureau.";

interface Options {
  readonly affirmations?: unknown[];
  readonly lien?: ResultatLien;
}
function ports({ affirmations, lien }: Options = {}) {
  const journal: EvenementJournal[] = [];
  const refus: LigneRefusChaine[] = [];
  const deposes: unknown[] = [];
  const confirmee = {
    affirmation: "En 2025, 37 % des entreprises utilisent un outil (Insee).",
    section: 0,
    verdict: "confirme",
    sourceUrl: URL_FAIT,
    extrait: EXTRAIT,
  };
  const appel = vi.fn(async () => ({
    texte: JSON.stringify({
      affirmations: [
        confirmee,
        ...(affirmations ?? [{ affirmation: FAUX_2, section: 0, verdict: "a_retirer" }]),
      ],
    }),
    coutUsd: 0.03,
    sources: [],
  }));
  const p: PortsChaine = {
    appel,
    maintenant: () => new Date("2026-12-26T00:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: async (url) => lien ?? { statut: 200, urlFinale: url },
    appelerPorte: async () => ({
      etat: "ok",
      sortie: {
        versionPorte: "v1",
        verdict: "publiable",
        note: 90,
        criteres: CRITERES_BLOQUANTS.map(
          (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never,
        ),
      },
    }),
    enregistrerRefus: async (l) => void refus.push(l),
    journaliser: async (ev) => void journal.push(ev),
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return {
    p,
    journal,
    refus,
    appel,
    deposes,
    texte: () => journal.map((j) => j.detail).join("\n"),
  };
}

const besoin = { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin;
/** Premier jet fautif, puis une réécriture qui rend `apres` : la chaîne est au plafond. */
function preparer(apres: ArticleRedige) {
  const premier = article(HORS_DOSSIER);
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article: premier,
    problemes: analyserArticle(e, premier),
    bilanFaq: { prevues: 2, rendues: 0, reconnues: 0 },
  });
  vi.mocked(reecrireSections).mockResolvedValue({
    verdict: "redige",
    article: apres,
    problemes: analyserArticle(e, apres),
  });
}

describe("chaîne complète", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
      vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
    }
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "brief_pret",
      brief,
      structure,
      relectureHumaineObligatoire: false,
    } as never);
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits,
      ecartes: [],
      raison: null,
    } as never);
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "ok",
      notes: {},
      corrections: [],
      codeRefus: null,
    } as never);
    vi.mocked(editerForme).mockImplementation(
      async (x) =>
        ({
          verdict: "inchange",
          article: x.article,
          motifRejet: null,
          renvoiR4: [],
          problemesResiduels: [],
          avertissements: [],
        }) as never,
    );
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rédacteur réparé une fois, vérificateur réparé au plafond, article en relecture", async () => {
    preparer(
      article(`${HORS_DOSSIER} Une idée simple aide. ${SOURCEE} ${FAUX_2} Le reste demeure.`),
    );
    const { p, journal, refus, appel, deposes, texte } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    if (r.issue !== "a_relire") return;
    const html = r.contenu.article.bodyHtml;
    expect(html).not.toMatch(/58 %|classement par couleur/);
    expect(html).toContain(SOURCEE);
    expect(html).toContain("Le reste demeure.");
    // Un seul appel au vérificateur, une seule réécriture comptée, l'édition a bien eu lieu.
    expect(appel).toHaveBeenCalledTimes(1);
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(editerForme).toHaveBeenCalledTimes(1);
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(r.contenu.reecrituresFaites).toBe(1);
    expect(r.contenu.relectureObligatoire).toBe(true);
    expect(deposes).toHaveLength(1);
    expect(refus.map((x) => x.code)).not.toContain("plafond_atteint");
    // Chaque retrait est noté, avec le rôle qui l'a demandé.
    const avis = r.contenu.correctionsARelire!.filter((c) => c.probleme === "phrase_retiree");
    expect(avis.map((c) => c.demandeePar)).toEqual(["redacteur", "verificateur"]);
    // Train 18 : sur une règle de droit, le motif dit qu'aucune source officielle ne la confirme.
    expect(texte()).toContain(`phrase retirée (verificateur, regle_non_confirmee) : « ${FAUX_2}`);
    expect(texte()).toContain("FAQ vide : 2 question(s) prévue(s) au brief, 0 rendue(s)");
    expect(journal.flatMap((j) => j.defauts ?? [])).toEqual([
      { section: 0, motif: "regle_non_confirmee", phrase: FAUX_2, verdict: "a_retirer" },
    ]);
  });

  it("borne cumulée dépassée par la seconde réparation : phrase gardée, à relire", async () => {
    const gros = Array.from({ length: 13 }, () => HORS_DOSSIER).join(" ");
    // Pas une règle de droit : elle serait remplacée par un conseil (train 18), pas gardée.
    const faux = `Tous les bureaux adoptent aussi un classement par couleur, ${"avec une armoire neuve et un registre signé, ".repeat(7)}sans exception.`;
    const apres = article(`${gros} Une idée simple aide. ${SOURCEE} ${faux} Fin.`);
    preparer(apres);
    const { p, texte } = ports({
      affirmations: [{ affirmation: faux, section: 0, verdict: "a_retirer" }],
    });
    // Seule, la seconde passerait : c'est la somme qui dépasse.
    const sansGros = article(`Une idée simple aide. ${SOURCEE} ${faux} Fin.`);
    expect(reparer(sansGros, [nonConfirmee(faux)]).ok).toBe(true);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(texte()).toContain("réparation sans appel, section 0");
    expect(texte()).toContain("réparation sans appel impossible : plus de 20 %");
  });

  it("affirmation introuvable : texte à relire, critère et preuve gardés", async () => {
    preparer(article(`${SOURCEE} Fin.`));
    const { p, refus, texte } = ports({
      affirmations: [
        { affirmation: "Une phrase jamais écrite ici.", section: 0, verdict: "a_retirer" },
      ],
    });
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(refus.at(-1)).toMatchObject({ role: "verificateur", critere: "fait_non_source" });
    expect(texte()).toContain("réparation sans appel impossible : affirmation introuvable");
    expect(editerForme).not.toHaveBeenCalled();
  });

  it("source du dossier qui refuse les robots (403) : article gardé, avis visible", async () => {
    preparer(article(`${SOURCEE} Fin.`));
    const { p, texte } = ports({ affirmations: [], lien: { statut: 403, urlFinale: URL_FAIT } });
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    if (r.issue !== "a_relire") return;
    expect(r.contenu.article.bodyHtml).toContain(URL_FAIT);
    expect(r.contenu.correctionsARelire).toContainEqual(
      expect.objectContaining({
        probleme: "lien_non_testable",
        demandeePar: "verificateur",
        attendu: expect.stringContaining("HTTP 403"),
      }),
    );
    expect(texte()).toContain("Le site refuse les robots (HTTP 403)");
  });

  it("réécriture coupée refusée : dite au journal", async () => {
    preparer(article(`${SOURCEE} Fin.`));
    const suite = article(`${SOURCEE} Fin.`);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: suite,
      problemes: [],
      reecrituresRefusees: [{ section: 0, raison: "attribut non fermé" }],
    });
    const { p, texte } = ports({ affirmations: [] });
    expect((await lancerContenu(besoin, p)).issue).toBe("a_relire");
    expect(texte()).toContain(
      "réécriture coupée refusée, ancienne version gardée : section 0 (attribut non fermé)",
    );
  });
});

describe("C44 : affirmation commentée entre parenthèses", () => {
  const PHRASE =
    "Le délai convenu ne peut pas dépasser 60 jours à compter de l'émission de la facture, selon la même source Insee (2026).";
  const COMMENTEE =
    "Le délai convenu ne peut pas dépasser 60 jours (omet l'alternative de 45 jours fin de mois admise).";

  it("retrouve la phrase sans la parenthèse finale", () => {
    const avant = article(`${PHRASE} Le reste demeure.`);
    const r = reparer(avant, [nonConfirmee(COMMENTEE)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.article.bodyHtml).toBe(avant.bodyHtml.replace(`${PHRASE} `, ""));
  });

  it("une parenthèse vraiment dans le texte est trouvée du premier coup", () => {
    const vraie = "Le dossier papier se range (selon son âge).";
    const jumelle = "Le dossier papier se range vite.";
    const r = reparer(article(`${vraie} ${jumelle}`), [nonConfirmee(vraie)]);
    expect(r.ok && r.retraits.map((x) => x.texte)).toEqual([vraie]);
  });

  it("renonce si deux phrases sont possibles", () => {
    renonce(
      article(`${PHRASE} Le délai convenu ne peut pas dépasser 60 jours pour ce cas.`),
      [nonConfirmee(COMMENTEE)],
      "ambiguë",
    );
  });

  it("renonce si le reste est trop court, introuvable, ou la parenthèse non finale", () => {
    renonce(article(FAUX), [nonConfirmee("La loi (commentaire ajouté).")], "introuvable");
    renonce(article(FAUX), [nonConfirmee(`${FAUX.slice(0, -1)} (un) (deux).`)], "introuvable");
    renonce(
      article(FAUX),
      [nonConfirmee("La loi oblige (commentaire) chaque entreprise à ranger ses dossiers papier.")],
      "introuvable",
    );
  });
});

describe("A6 : reprises de deux éléments", () => {
  const DEUX = "La bavure est un surplus de matière. La retassure est un creux en surface.";
  const SUITE =
    "Les deux peuvent avoir des causes proches, d'où l'intérêt de bien nommer le défaut sur la fiche.";

  it("« Les deux peuvent… » part avec la définition retirée", () => {
    const r = reparer(article(`${DEUX} ${SUITE} Le reste demeure.`), [
      nonConfirmee("La bavure est un surplus de matière."),
      nonConfirmee("La retassure est un creux en surface."),
    ]);
    expect(r.ok && r.article.bodyHtml).not.toContain("Les deux peuvent");
    expect(r.ok && r.article.bodyHtml).toContain("Le reste demeure.");
  });

  it("« Les deux ateliers… » reste", () => {
    const r = reparer(article(`${FAUX} Les deux ateliers partagent la fiche.`), [
      nonConfirmee(FAUX),
    ]);
    expect(r.ok && r.article.bodyHtml).toContain("Les deux ateliers partagent la fiche.");
  });

  it.each(["Tous deux comptent.", "L'un et l'autre comptent.", "Ces dernières comptent."])(
    "« %s » part aussi",
    (suite) => {
      const r = reparer(article(`${FAUX} ${suite} Le reste demeure.`), [nonConfirmee(FAUX)]);
      expect(r.ok && r.article.bodyHtml).not.toContain(suite);
    },
  );
});
