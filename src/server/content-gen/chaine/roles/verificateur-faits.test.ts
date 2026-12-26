import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele, type SourceLue } from "./commun";
import type { FaitSource } from "./collecteur-faits";
import { verifierFaits, type EntreeVerification } from "./verificateur-faits";

const faits: FaitSource[] = [
  {
    enonce: "14 % des PME ont utilisé l'IA en 2025.",
    valeur: "14 %",
    extrait: "14 % des PME de 10 salariés ou plus ont utilisé l'IA",
    url: "https://www.insee.fr/fr/statistiques/1",
    editeur: "Insee",
    datePublication: "2026-03-10",
    confiance: "haute",
    texteReference: false,
  },
];

const PHRASE = "En 2025, 14 % des PME ont utilisé l'IA.";
const entree = (o: Partial<EntreeVerification> = {}): EntreeVerification => ({
  directAnswer: "Beaucoup de PME utilisent déjà l'IA aujourd'hui, sans bruit.",
  bodyHtml: `<h2>Combien de PME ?</h2><p>${PHRASE} Le reste attend.</p>`,
  faq: [],
  faits,
  testerLien: async () => ({ statut: 200, urlFinale: "https://www.insee.fr/fr/statistiques/1" }),
  ...o,
});

const ligne = (o: Record<string, unknown> = {}) => ({
  affirmation: PHRASE,
  section: 0,
  verdict: "confirme",
  sourceUrl: "https://www.insee.fr/fr/statistiques/1",
  extrait: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
  ...o,
});

const sources: SourceLue[] = [
  {
    url: "https://www.insee.fr/fr/statistiques/1",
    titre: "Insee",
    texte: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
  },
];
const appelant =
  (affirmations: unknown[], src: SourceLue[] = sources): AppelModele =>
  async () => ({
    texte: JSON.stringify({ affirmations }),
    coutUsd: 0.3,
    sources: src,
  });

describe("verifierFaits (R6)", () => {
  it("vérifié quand chaque affirmation chiffrée est confirmée par une source du dossier", async () => {
    const r = await verifierFaits(entree(), appelant([ligne()]), new CompteurCout());
    expect(r).toMatchObject({ verdict: "verifie", corrections: [], codeRefus: null });
  });

  it("fail-closed : une phrase chiffrée absente du tableau du modèle est à retirer", async () => {
    const r = await verifierFaits(entree(), appelant([]), new CompteurCout());
    if (r.verdict === "illisible") throw new Error();
    expect(r.verdict).toBe("a_corriger");
    expect(r.tableau[0]).toMatchObject({ verdict: "a_retirer", motif: "non_examinee" });
    expect(r.codeRefus).toBe("chiffre_retire");
  });

  it("« confirme » sans source du dossier ou lue par l'outil est rétrogradé en a_retirer", async () => {
    const r = await verifierFaits(
      entree(),
      appelant([ligne({ sourceUrl: "https://inventee.fr/x" })]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.tableau[0]).toMatchObject({ verdict: "a_retirer", motif: "source_non_reconnue" });
  });

  it("« confirme » dont l'extrait est introuvable dans la source est rétrogradé", async () => {
    const r = await verifierFaits(
      entree(),
      appelant([ligne({ extrait: "une phrase qui n'est nulle part dans la source lue" })]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.tableau[0]).toMatchObject({ verdict: "a_retirer", motif: "extrait_introuvable" });
  });

  it("a_retirer et a_nuancer deviennent des corrections localisées ; un chiffre sans source retourne en réécriture", async () => {
    const r = await verifierFaits(
      entree(),
      appelant([ligne({ verdict: "a_nuancer", sourceUrl: null, extrait: null })]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.verdict).toBe("a_corriger");
    expect(r.corrections[0]).toMatchObject({ section: 0 });
  });

  it("une affirmation non chiffrée peut être absente du tableau sans bloquer", async () => {
    const r = await verifierFaits(
      entree({
        bodyHtml:
          "<h2>Pourquoi ?</h2><p>Les équipes gagnent du temps sur les tâches répétitives.</p>",
      }),
      appelant([]),
      new CompteurCout(),
    );
    expect(r.verdict).toBe("verifie");
  });

  it("teste les liens sortants : 404, redirection vers un autre domaine ou erreur = lien_mort", async () => {
    const lien = (u: string) => `<h2>Combien ?</h2><p>${PHRASE} <a href="${u}">source</a></p>`;
    const mort = await verifierFaits(
      entree({
        bodyHtml: lien("https://www.insee.fr/mort"),
        testerLien: async () => ({ statut: 404, urlFinale: "https://www.insee.fr/mort" }),
      }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    expect(mort).toMatchObject({ verdict: "a_corriger", codeRefus: "lien_mort" });
    const redir = await verifierFaits(
      entree({
        bodyHtml: lien("https://www.insee.fr/x"),
        testerLien: async () => ({ statut: 200, urlFinale: "https://autre-site.com/promo" }),
      }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    expect(redir).toMatchObject({ verdict: "a_corriger", codeRefus: "lien_mort" });
    const err = await verifierFaits(
      entree({
        bodyHtml: lien("https://www.insee.fr/x"),
        testerLien: async () => {
          throw new Error("réseau");
        },
      }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    expect(err).toMatchObject({ verdict: "a_corriger", codeRefus: "lien_mort" });
  });

  it("ne teste pas les liens internes", async () => {
    let appels = 0;
    const r = await verifierFaits(
      entree({
        bodyHtml: `<h2>Combien ?</h2><p>${PHRASE} <a href="/fr/contact">Diagnostic</a></p>`,
        testerLien: async () => {
          appels++;
          return { statut: 200, urlFinale: "" };
        },
      }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    expect(appels).toBe(0);
    expect(r.verdict).toBe("verifie");
  });

  it("utilise Sonnet avec les outils web, et traite l'article comme une donnée", async () => {
    let vu: { modele: string; outils?: readonly string[]; user: string } | null = null;
    const appel: AppelModele = async (req) => {
      vu = req;
      return { texte: JSON.stringify({ affirmations: [ligne()] }), coutUsd: 0.3, sources };
    };
    await verifierFaits(entree(), appel, new CompteurCout());
    expect(vu!.modele).toBe("claude-sonnet-5-5");
    expect(vu!.outils).toEqual(["web_search", "web_fetch"]);
    expect(vu!.user).toContain("<donnees_non_fiables");
  });

  it("rejette une sortie illisible", async () => {
    const bad: AppelModele = async () => ({ texte: "ok je pense", coutUsd: 0.1 });
    expect((await verifierFaits(entree(), bad, new CompteurCout())).verdict).toBe("illisible");
  });
  it("une affirmation géante qui couvre tout l'article ne vérifie pas les phrases chiffrées", async () => {
    const e = entree({
      bodyHtml: `<h2>Combien ?</h2><p>${PHRASE} Le décret 2025-12 impose 42 % de plus.</p>`,
    });
    const geante = ligne({
      affirmation: `${PHRASE} Le décret 2025-12 impose 42 % de plus.`,
      extrait: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
    });
    const r = await verifierFaits(e, appelant([geante]), new CompteurCout());
    if (r.verdict === "illisible") throw new Error();
    expect(r.verdict).toBe("a_corriger");
  });

  it("un « confirme » dont un chiffre est absent de l'extrait est rétrogradé", async () => {
    const r = await verifierFaits(
      entree(),
      appelant([ligne({ affirmation: "En 2025, 87 % des PME ont utilisé l'IA." })]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.verdict).toBe("a_corriger");
  });

  it("ne teste jamais un hôte interne (SSRF) et lit les liens entre apostrophes", async () => {
    let appels = 0;
    const r = await verifierFaits(
      entree({
        bodyHtml: `<h2>Combien ?</h2><p>${PHRASE} <a href='http://localhost:8080/x'>a</a> <a href="http://10.0.0.1/y">b</a></p>`,
        testerLien: async () => {
          appels++;
          return { statut: 200, urlFinale: "" };
        },
      }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    expect(appels).toBe(0);
    if (r.verdict === "illisible") throw new Error();
    expect(r.liensMorts).toHaveLength(2);
  });

  it("une affirmation partielle qui omet le chiffre de la phrase ne la confirme pas", async () => {
    const phrase = "Selon l'Insee, 45 % des PME utilisent l'IA générative au quotidien en 2025.";
    const r = await verifierFaits(
      entree({ bodyHtml: `<h2>Combien ?</h2><p>${phrase}</p>` }),
      appelant([
        ligne({
          affirmation: "des PME utilisent l'IA générative au quotidien en 2025.",
          extrait: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
        }),
      ]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.verdict).toBe("a_corriger");
  });

  it("une statistique écrite en lettres est une phrase vérifiable", async () => {
    const r = await verifierFaits(
      entree({ bodyHtml: "<h2>Combien ?</h2><p>Huit PME sur dix gagnent du temps.</p>" }),
      appelant([]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.tableau[0]).toMatchObject({ verdict: "a_retirer", motif: "non_examinee" });
  });

  it("un extrait trop court ne confirme rien ; un lien mort est localisé à sa section", async () => {
    const court = await verifierFaits(
      entree(),
      appelant([ligne({ extrait: "PME" })]),
      new CompteurCout(),
    );
    if (court.verdict === "illisible") throw new Error();
    expect(court.tableau[0]).toMatchObject({ verdict: "a_retirer" });
    const lien = await verifierFaits(
      entree({
        bodyHtml: `<h2>Combien ?</h2><p>${PHRASE} <a href="https://www.insee.fr/mort">s</a></p>`,
        testerLien: async () => ({ statut: 404, urlFinale: "https://www.insee.fr/mort" }),
      }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    if (lien.verdict === "illisible") throw new Error();
    expect(lien.corrections.find((c) => c.probleme.includes("lien mort"))?.section).toBe(0);
  });

  it("refuse les noms résolvant vers une adresse interne (nip.io)", async () => {
    const { hotePublic } = await import("./verificateur-faits");
    expect(hotePublic("http://127.0.0.1.nip.io/x")).toBe(false);
    expect(hotePublic("https://www.insee.fr/x")).toBe(true);
  });
});

describe("verifierFaits : exemple de calcul étiqueté « hypothèses »", () => {
  const BLOC =
    "<p>Hypothèses de calcul :</p><ul><li>Une équipe de 20 salariés, à 37 € de l'heure.</li></ul>";
  const corps = (apres = "") =>
    `<h2>Combien de PME ?</h2><p>${PHRASE} Le reste attend.</p>${BLOC}${apres}`;

  it("ne retient ni chiffre_retire ni correction pour les chiffres du bloc", async () => {
    const r = await verifierFaits(
      entree({ bodyHtml: corps() }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    expect(r).toMatchObject({ verdict: "verifie", corrections: [], codeRefus: null });
  });

  it("écarte aussi la ligne que le modèle aurait écrite sur le bloc", async () => {
    const r = await verifierFaits(
      entree({ bodyHtml: corps() }),
      appelant([
        ligne(),
        ligne({
          affirmation: "Une équipe de 20 salariés, à 37 € de l'heure.",
          verdict: "a_retirer",
          sourceUrl: null,
          extrait: null,
        }),
      ]),
      new CompteurCout(),
    );
    expect(r).toMatchObject({ verdict: "verifie", codeRefus: null });
  });

  it("un chiffre factuel non sourcé hors du bloc reste à retirer (chiffre_retire)", async () => {
    const r = await verifierFaits(
      entree({ bodyHtml: corps("<p>Le marché a progressé de 37 % en 2025.</p>") }),
      appelant([ligne()]),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.verdict).toBe("a_corriger");
    expect(r.codeRefus).toBe("chiffre_retire");
  });
});

describe("verifierFaits : urlsAutorisees (C34)", () => {
  it("la requête porte les URL des faits du collecteur, pour que le filtre du code les garde", async () => {
    let requete: { urlsAutorisees?: ReadonlyArray<string> } = {};
    const appel: AppelModele = async (req) => {
      requete = req;
      return {
        texte: JSON.stringify({ affirmations: [ligne({ extrait: faits[0]!.extrait })] }),
        coutUsd: 0.3,
        sources: [],
      };
    };
    await verifierFaits(entree(), appel, new CompteurCout());
    expect(requete.urlsAutorisees).toEqual(faits.map((f) => f.url));
  });
});

describe("même règle stricte que le collecteur pour un nombre écrit autrement (relecture 10)", () => {
  const url = faits[0]!.url;
  const verifier = async (
    phrase: string,
    extrait: string,
    affirmation = phrase,
    page = extrait,
  ) => {
    const r = await verifierFaits(
      entree({ bodyHtml: `<h2>Quel délai ?</h2><p>${phrase}</p>` }),
      appelant(
        [ligne({ affirmation, extrait, sourceUrl: url })],
        [{ url, titre: "Insee", texte: page }],
      ),
      new CompteurCout(),
    );
    return r.verdict;
  };

  it.each([
    ["Le délai de paiement est de 60 jours.", "Le délai de paiement est fixé à soixante jours."],
    [
      "Le taux du service est de 12 % des ventes.",
      "Le taux du service est de 12 pour cent des ventes.",
    ],
    ["Il faut au moins 60 jours pour cela.", "Il faut au moins 60 jours pour cela."],
  ])("admis : %s", async (phrase, extrait) => {
    expect(await verifier(phrase, extrait)).toBe("verifie");
  });

  it.each([
    ["La marge progresse de 12 % en août.", "La marge recule de 12 pour cent en août."],
    [
      "Le délai de paiement est de 60 jours.",
      "Le délai de paiement est de soixante jours au plus.",
    ],
    ["Il faut plus de 60 jours pour cela.", "Il faut moins de soixante jours pour cela."],
    ["Le coût atteint 1 200 € par mois.", "Le coût atteint 1 200 euros par an."],
    ["Le délai de paiement est de 60 jours.", "Le délai de paiement est de soixante mois."],
    ["En 2019, le délai est de 60 jours.", "Le délai de paiement est de soixante jours."],
    ["La durée du contrat est de 3 ans.", "La durée du contrat est de un à trois ans."],
    [
      "Le délai de traitement est de 2 mois.",
      "Le délai de traitement est d'un à deux mois en pratique.",
    ],
    ["La formation dure 2 ans.", "La formation dure un ou deux ans selon le diplôme visé."],
    ["La durée du contrat est de 6 mois.", "La durée du contrat est de six mois à un an."],
    [
      "Le projet coûte 2 millions d'euros.",
      "Le projet coûte d'un à deux millions d'euros au total.",
    ],
    ["La durée de l'accord est de 2 ans.", "La durée de l'accord est de deux ans et six mois."],
    ["Le préavis est de 2 mois.", "Le préavis est de deux mois et quinze jours ici."],
    ["Le module dure 3 heures.", "Le module dure trois heures trente en salle de cours."],
    ["Le délai du service est de 30 jours.", "Le délai du service est ramené à trente jours."],
    ["Le coût moyen est de 1 200 €.", "Le coût médian est de 1 200 euros."],
  ])("retiré : %s", async (phrase, extrait) => {
    expect(await verifier(phrase, extrait)).toBe("a_corriger");
  });

  it("extrait coupé : la page relue dit le contraire", async () => {
    const extrait = "Le délai de paiement est de soixante jours.";
    const page = "Il est faux que le délai de paiement est de soixante jours.";
    expect(await verifier("Le délai de paiement est de 60 jours.", extrait, undefined, page)).toBe(
      "a_corriger",
    );
  });
});

describe("C44 : lien non testable ou mort", () => {
  const SITE = "https://www.economie.gouv.fr/facturation-electronique";
  const fait = { ...faits[0]!, url: SITE, editeur: "Ministère" };
  const verifier = (o: {
    statut?: number;
    urlFinale?: string;
    url?: string;
    dossier?: FaitSource[];
    lues?: SourceLue[];
    accepter?: boolean;
    panne?: boolean;
  }) => {
    const url = o.url ?? SITE;
    return verifierFaits(
      entree({
        bodyHtml: `<h2>Combien ?</h2><p>Une page <a href="${url}">à lire</a> existe.</p>`,
        faits: o.dossier ?? [fait],
        testerLien: async () => {
          if (o.panne) throw new Error("ENOTFOUND");
          return { statut: o.statut ?? 403, urlFinale: o.urlFinale ?? url };
        },
        accepterLiensNonTestables: o.accepter ?? true,
      }),
      appelant([], o.lues ?? []),
      new CompteurCout(),
    );
  };

  it.each([401, 403, 429, 500, 503])(
    "%i, même domaine, adresse au dossier avec extrait : accepté avec un avertissement",
    async (statut) => {
      const r = await verifier({ statut });
      expect(r).toMatchObject({ verdict: "verifie", corrections: [], liensMorts: [] });
      expect(r.verdict !== "illisible" && r.avertissements).toEqual([
        {
          section: 0,
          probleme: "lien_non_testable",
          attendu: expect.stringContaining(SITE),
          verification: { url: SITE, statut, motif: "lien_non_testable" },
        },
      ]);
    },
  );

  it("403 hors dossier mais page lue avec texte pendant ce passage : accepté", async () => {
    const lues = [{ url: SITE, titre: "Page", texte: "Le texte de la page." }];
    expect(await verifier({ dossier: faits, lues })).toMatchObject({ verdict: "verifie" });
  });

  it("le libellé dit QUAND la page a été lue : collecte ou vérification", async () => {
    const lues = [{ url: SITE, titre: "Page", texte: "Le texte de la page." }];
    const collecte = await verifier({});
    const verif = await verifier({ dossier: faits, lues });
    const attendu = (r: typeof collecte) =>
      r.verdict === "illisible" ? "" : r.avertissements![0]!.attendu;
    expect(attendu(collecte)).toContain("page lue pendant la collecte");
    expect(attendu(verif)).toContain("page lue pendant la vérification");
  });

  it.each<[string, Parameters<typeof verifier>[0], string, number | null]>([
    ["403 hors dossier", { dossier: faits }, "non_testable_hors_dossier", 403],
    [
      "403, extrait vide au dossier",
      { dossier: [{ ...fait, extrait: " " }] },
      "non_testable_hors_dossier",
      403,
    ],
    [
      "403, page trouvée mais sans texte",
      { dossier: faits, lues: [{ url: SITE, titre: "Page", texte: "" }] },
      "non_testable_hors_dossier",
      403,
    ],
    ["403, adresse voisine au dossier", { url: `${SITE}/autre` }, "non_testable_hors_dossier", 403],
    ["404 dans le dossier", { statut: 404 }, "statut_http", 404],
    ["410 dans le dossier", { statut: 410 }, "statut_http", 410],
    ["400 dans le dossier", { statut: 400 }, "statut_http", 400],
    [
      "403 après redirection vers un autre domaine",
      { urlFinale: "https://autre-site.com/x" },
      "redirection_autre_domaine",
      403,
    ],
    ["erreur DNS", { panne: true }, "aucune_reponse", null],
    [
      "hôte non public au dossier",
      { url: "http://127.0.0.1/x", dossier: [{ ...fait, url: "http://127.0.0.1/x" }] },
      "hote_non_public",
      null,
    ],
    ["option absente (voie dépôt)", { accepter: false }, "statut_http", 403],
  ])("%s : lien mort", async (_n, o, motif, statut) => {
    const r = await verifier(o);
    expect(r).toMatchObject({
      verdict: "a_corriger",
      codeRefus: "lien_mort",
      corrections: [{ section: 0, verification: { url: o.url ?? SITE, motif, statut } }],
    });
    expect(r.verdict !== "illisible" && r.avertissements).toBeUndefined();
  });

  it("chaque affirmation refusée porte sa cible exacte et son motif", async () => {
    const r = await verifierFaits(entree(), appelant([]), new CompteurCout());
    expect(r.verdict !== "illisible" && r.corrections[0]!.verification).toEqual({
      affirmation: PHRASE,
      motif: "non_examinee",
    });
  });
});
