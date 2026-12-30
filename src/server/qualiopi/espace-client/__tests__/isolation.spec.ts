import { describe, expect, it, vi } from "vitest";

// Stagiaires informés avant toutes les sessions du jeu : la borne a ses propres tests.
vi.mock("../information-stagiaires", () => ({
  INFORMATION_STAGIAIRES_DEPUIS: new Date("2026-01-01"),
}));

import * as perimetreModule from "../perimetre-espace-client";
import {
  certificatEstVisible,
  construirePerimetre,
  contratsCoachingVisiblesPar,
  devisEstVisible,
  devisVisiblesPar,
  documentsDeSessionVisiblesPar,
  documentsNominatifsVisiblesPar,
  documentsProjetVisiblesPar,
  facturesVisiblesPar,
  inscriptionEstVisible,
  inscriptionsVisiblesPar,
  missionsVisiblesPar,
  projetsVisiblesPar,
  sessionsSansAutreEntreprise,
  sessionsVisiblesPar,
  type FicheLue,
  type FusionLue,
  type PerimetreClient,
} from "../perimetre-espace-client";
import { correspond, lire } from "./fausse-base.spec-util";
import {
  A,
  APRES,
  B,
  C,
  CONTRATS_COACHING,
  D,
  DEVIS,
  DOCUMENTS,
  DOCUMENTS_PROJET,
  INFORMES,
  E,
  FACTURES,
  FUSION_C,
  FUSION_D,
  FUSION_F,
  fusion,
  inscription,
  INSCRIPTIONS,
  INTER,
  INTRA_A,
  MISSIONS,
  PASSAGE,
  PROJETS,
  PROJETS_A_DOCUMENTS,
  REPASSEE,
  SESSIONS,
} from "./jeu-d-essai.spec-util";

const perimetre = (
  fiche: FicheLue,
  fusions: FusionLue[] = [],
  jadisInter: string[] = [REPASSEE.id],
): PerimetreClient => {
  const p = construirePerimetre(fiche, fusions, null, jadisInter);
  if (p === null) throw new Error("périmètre attendu");
  return p;
};

const P_A = perimetre(A);
const P_B = perimetre(B);
const P_E = perimetre(E);
const P_A_FUSIONS = perimetre(A, [FUSION_C, FUSION_D]);

/** Toutes les lectures du module. La garde plus bas refuse une lecture absente de cette table. */
const LECTURES: Record<string, (p: PerimetreClient) => string[]> = {
  inscriptionsVisiblesPar: (p) => lire(INSCRIPTIONS, inscriptionsVisiblesPar(p)),
  sessionsVisiblesPar: (p) => lire(SESSIONS, sessionsVisiblesPar(p)),
  missionsVisiblesPar: (p) => lire(MISSIONS, missionsVisiblesPar(p)),
  contratsCoachingVisiblesPar: (p) => lire(CONTRATS_COACHING, contratsCoachingVisiblesPar(p)),
  projetsVisiblesPar: (p) => lire(PROJETS, projetsVisiblesPar(p)),
  devisVisiblesPar: (p) => lire(DEVIS, devisVisiblesPar(p)),
  facturesVisiblesPar: (p) => lire(FACTURES, facturesVisiblesPar(p)),
  documentsDeSessionVisiblesPar: (p) =>
    lire(
      DOCUMENTS,
      documentsDeSessionVisiblesPar(
        p,
        ["convention", "convention_tripartite", "programme"],
        INFORMES,
      ),
    ),
  // Reçoit TOUTES les inscriptions, y compris celles des autres : elle doit les écarter seule.
  documentsNominatifsVisiblesPar: (p) =>
    lire(
      DOCUMENTS,
      documentsNominatifsVisiblesPar(p, ["certificat_realisation"], INSCRIPTIONS, INFORMES),
    ),
  // Même chose : reçoit les projets de tout le monde.
  documentsProjetVisiblesPar: (p) =>
    lire(DOCUMENTS_PROJET, documentsProjetVisiblesPar(p, PROJETS_A_DOCUMENTS)),
};

const certificats = (...ids: string[]) => ids.map((i) => `certificat-${i}`);

const ATTENDU_A: Record<string, string[]> = {
  inscriptionsVisiblesPar: [
    "inter-a",
    "inter-a-financement-inconnu",
    "inter-a-cpf",
    "intra-a",
    "intra-a-efface",
    "repassee-a",
  ],
  sessionsVisiblesPar: ["inter", "intra-a", "intra-a-particuliers", "repassee"],
  missionsVisiblesPar: ["a"],
  contratsCoachingVisiblesPar: ["a"],
  projetsVisiblesPar: ["a", "projet-venu-de-c", "projet-venu-de-d", "projet-venu-de-f"],
  devisVisiblesPar: ["a"],
  facturesVisiblesPar: [
    "libre-a",
    "historique-intra-a",
    "place-inter-a",
    "place-de-a-passee-a-b",
    "avoir-libre-a",
    "avoir-historique-intra-a",
    "avoir-place-inter-a",
    "avoir-place-de-a-passee-a-b",
  ],
  documentsDeSessionVisiblesPar: ["convention-intra-a", "programme-intra-a", "programme-inter-a"],
  documentsNominatifsVisiblesPar: certificats("intra-a", "repassee-a"),
  documentsProjetVisiblesPar: ["a", "projet-venu-de-c", "projet-venu-de-d", "projet-venu-de-f"],
};

const ATTENDU_B: Record<string, string[]> = {
  inscriptionsVisiblesPar: ["inter-b", "intra-b"],
  sessionsVisiblesPar: ["inter", "intra-b"],
  missionsVisiblesPar: ["b"],
  contratsCoachingVisiblesPar: ["b"],
  projetsVisiblesPar: ["b"],
  devisVisiblesPar: ["b"],
  facturesVisiblesPar: [
    "libre-b",
    "historique-intra-b",
    "place-inter-b",
    "place-a-adressee-a-b",
    "avoir-libre-b",
    "avoir-historique-intra-b",
    "avoir-place-inter-b",
    "avoir-place-a-adressee-a-b",
  ],
  documentsDeSessionVisiblesPar: ["convention-intra-b"],
  documentsNominatifsVisiblesPar: certificats("intra-b"),
  documentsProjetVisiblesPar: ["b"],
};

describe("deux entreprises dans une même session inter", () => {
  it("toute lecture exportée par le module est dans la table testée", () => {
    const exportees = Object.keys(perimetreModule).filter((n) => n.endsWith("VisiblesPar"));
    expect(exportees.sort()).toEqual(Object.keys(LECTURES).sort());
  });

  it.each(Object.keys(LECTURES))("%s : A et B ne voient que ce qui est à elles", (nom) => {
    expect(LECTURES[nom]!(P_A)).toEqual(ATTENDU_A[nom]);
    expect(LECTURES[nom]!(P_B)).toEqual(ATTENDU_B[nom]);
  });

  it("aucune ligne n'est commune à A et à B, sauf la session inter elle-même", () => {
    for (const [nom, lecture] of Object.entries(LECTURES)) {
      const deB = new Set(lecture(P_B));
      const communes = lecture(P_A).filter((id) => deB.has(id));
      expect(communes, nom).toEqual(nom === "sessionsVisiblesPar" ? ["inter"] : []);
    }
  });

  it("la clause naïve par client de session, elle, fuit : le jeu d'essai mord", () => {
    const naive = { session: { clientId: { in: ["A"] } } };
    expect(lire(INSCRIPTIONS, naive)).toContain("inter-b");
  });

  it("une inscription inter sans employeur n'est visible de personne", () => {
    for (const p of [P_A, P_B, P_E, P_A_FUSIONS]) {
      expect(LECTURES.inscriptionsVisiblesPar!(p)).not.toContain("inter-sans-client");
      expect(LECTURES.facturesVisiblesPar!(p)).not.toContain("place-inter-sans-client");
    }
  });

  it("une pièce de B demandée par son identifiant par A ne rend rien, comme un identifiant absent", () => {
    const where = (id: string) => ({ AND: [{ id }, facturesVisiblesPar(P_A)] });
    expect(lire(FACTURES, where("place-inter-a"))).toEqual(["place-inter-a"]);
    expect(lire(FACTURES, where("place-inter-b"))).toEqual([]);
    expect(lire(FACTURES, where("inconnue"))).toEqual([]);
  });

  it("un avoir est visible si et seulement si sa facture d'origine l'est", () => {
    for (const p of [P_A, P_B, P_E, P_A_FUSIONS]) {
      const vues = new Set(lire(FACTURES, facturesVisiblesPar(p)));
      for (const f of FACTURES.filter((x) => x.avoirDeId !== null)) {
        expect(vues.has(f.id), f.id).toBe(vues.has(f.avoirDeId!));
      }
    }
  });
});

describe("fusions de fiches", () => {
  it("A voit les pièces de C (même SIREN), jamais celles de D (fusion sans SIREN)", () => {
    expect(P_A_FUSIONS.fiches.map((f) => f.clientId)).toEqual(["A", "C"]);
    const devis = LECTURES.devisVisiblesPar!(P_A_FUSIONS);
    expect(devis).toContain("c");
    expect(devis).not.toContain("d");
    expect(LECTURES.documentsNominatifsVisiblesPar!(P_A_FUSIONS)).toContain("certificat-intra-c");
    for (const lecture of Object.values(LECTURES)) {
      expect(lecture(P_A_FUSIONS).filter((id) => /(^|-)d$/.test(id))).toEqual([]);
    }
  });

  it("le SIREN reporté par la fusion ne fait pas passer D pour une fusion à SIREN égal", () => {
    expect(D.siren).toBe(A.siren);
    expect(FUSION_D.sirenAbsorbeAvant).toBeNull();
    expect(P_A_FUSIONS.projetsExclus).toEqual(["projet-venu-de-d"]);
    expect(LECTURES.projetsVisiblesPar!(P_A_FUSIONS)).toContain("projet-venu-de-c");
    expect(LECTURES.projetsVisiblesPar!(P_A_FUSIONS)).not.toContain("projet-venu-de-d");
  });

  it("F, admise mais ancienne fiche de particulier : ses projets déplacés restent cachés", () => {
    const p = perimetre(A, [FUSION_F]);
    expect(p.fiches).toEqual([
      { clientId: "A", emisDepuis: null },
      { clientId: "F", emisDepuis: PASSAGE },
    ]);
    // Le projet porte déjà le client A, sans borne : seul son identifiant peut l'écarter.
    expect(PROJETS.find((x) => x.id === "projet-venu-de-f")?.clientId).toBe("A");
    expect(LECTURES.projetsVisiblesPar!(p)).toEqual(["a", "projet-venu-de-c", "projet-venu-de-d"]);
    expect(LECTURES.documentsProjetVisiblesPar!(p)).toEqual([
      "a",
      "projet-venu-de-c",
      "projet-venu-de-d",
    ]);
  });

  it("une fusion défaite ne donne plus rien", () => {
    const p = perimetre(A, [fusion(C, { defaiteLe: APRES })]);
    expect(p.fiches.map((f) => f.clientId)).toEqual(["A"]);
  });

  it.each<[string, FusionLue]>([
    ["un particulier", fusion({ ...C, type: "particulier" })],
    ["un autre SIREN", fusion({ ...C, siren: "autre" })],
    ["un SIREN différent avant la fusion", fusion(C, { sirenAbsorbeAvant: "autre" })],
  ])("refuse %s", (_cas, f) => {
    expect(perimetre(A, [f]).fiches.map((x) => x.clientId)).toEqual(["A"]);
  });

  it("deux fiches sans SIREN ne s'unissent pas", () => {
    const p = perimetre({ ...A, siren: null }, [fusion({ ...C, siren: null })]);
    expect(p.fiches).toHaveLength(1);
  });

  it("suit la chaîne : refusée au premier maillon, elle l'est aussi ensuite", () => {
    const suite = fusion(C, { absorbantId: "D", projetsDeplaces: ["projet-de-la-chaine"] });
    const p = perimetre(A, [FUSION_D, suite]);
    expect(p.fiches.map((f) => f.clientId)).toEqual(["A"]);
    expect(p.projetsExclus).toEqual(["projet-venu-de-d", "projet-de-la-chaine"]);
  });

  it("pas d'espace pour un particulier, une fiche sans identifiant ou une fiche absorbée", () => {
    expect(construirePerimetre({ ...A, type: "particulier" }, [], null, [])).toBeNull();
    expect(construirePerimetre({ ...A, id: "" }, [], null, [])).toBeNull();
    expect(construirePerimetre(C, [FUSION_C], null, [])).toBeNull();
  });

  it("la seule fusion fournie est celle qui absorbe la fiche : aucun périmètre", () => {
    expect(construirePerimetre(C, [], null, [])).not.toBeNull();
    expect(construirePerimetre(C, [], FUSION_C, [])).toBeNull();
  });
});

describe("fiche passée de particulier à entreprise", () => {
  it("n'expose que ce qui date d'après le passage", () => {
    for (const [nom, lecture] of Object.entries(LECTURES)) {
      const vus = lecture(P_E);
      expect(vus.length, nom).toBeGreaterThan(0);
      expect(
        vus.filter((id) => !id.includes("e-apres")),
        nom,
      ).toEqual([]);
    }
  });
});

describe("les prédicats disent la même chose que les clauses SQL", () => {
  const perimetres = [P_A, P_B, P_E, P_A_FUSIONS, perimetre(A, [], [INTRA_A.id])];
  const financements = [null, "direct", "opco", "cpf", "france_travail", "mixte"] as const;
  const clients = [null, "A", "B", "C", "E"];

  it("inscriptions : toutes les combinaisons", () => {
    let visibles = 0;
    let cas = 0;
    for (const base of [INTER, INTRA_A])
      for (const clientSession of clients)
        for (const clientId of clients)
          for (const finSession of financements)
            for (const financementType of financements)
              for (const destinataire of [null, "stagiaire", "entreprise"] as const)
                for (const createdAt of [INTRA_A.createdAt, APRES]) {
                  const s = { ...base, clientId: clientSession, financementType: finSession };
                  const i = inscription("x", s, clientId, {
                    financementType,
                    createdAt,
                    facturesFormation: destinataire ? [{ destinataire }] : [],
                  });
                  for (const p of perimetres) {
                    const parSql = correspond(i, inscriptionsVisiblesPar(p));
                    if (parSql !== inscriptionEstVisible(p, i)) {
                      throw new Error(`Divergence : ${JSON.stringify(i)}`);
                    }
                    if (certificatEstVisible(p, i) && !parSql) {
                      throw new Error(`Certificat hors périmètre : ${JSON.stringify(i)}`);
                    }
                    cas += 1;
                    if (parSql) visibles += 1;
                  }
                }
    expect(cas).toBe(54_000);
    expect(visibles).toBeGreaterThan(0);
  });

  it("devis", () => {
    for (const p of perimetres) {
      expect(DEVIS.filter((d) => devisEstVisible(p, d)).map((d) => d.id)).toEqual(
        lire(DEVIS, devisVisiblesPar(p)),
      );
    }
  });
});

describe("session repassée d'inter à intra", () => {
  const SANS = "repassee-sans-employeur";

  it("l'inscription sans employeur disparaît, celle de A reste", () => {
    const vues = LECTURES.inscriptionsVisiblesPar!(P_A);
    expect(vues).not.toContain(SANS);
    expect(vues).toContain("repassee-a");
    expect(LECTURES.documentsNominatifsVisiblesPar!(P_A)).not.toContain(`certificat-${SANS}`);
  });

  it("contre-témoin : une session toujours restée intra garde ses inscriptions sans employeur", () => {
    const p = perimetre(A, [], []);
    expect(LECTURES.inscriptionsVisiblesPar!(p)).toEqual(expect.arrayContaining([SANS, "intra-a"]));
    expect(LECTURES.documentsNominatifsVisiblesPar!(p)).toContain(`certificat-${SANS}`);
    expect(LECTURES.facturesVisiblesPar!(p)).toContain("historique-repassee");
  });
});

describe("une convention nomme tous les inscrits", () => {
  const conventions = (p: PerimetreClient) =>
    LECTURES.documentsDeSessionVisiblesPar!(p).filter((id) => id.startsWith("convention"));

  it("session intra devenue suspecte : la convention disparaît, le certificat du salarié reste", () => {
    expect(conventions(P_A)).toEqual(["convention-intra-a"]);
    const p = perimetre(A, [], [INTRA_A.id, REPASSEE.id]);
    expect(conventions(p)).toEqual([]);
    expect(LECTURES.documentsNominatifsVisiblesPar!(p)).toContain("certificat-repassee-a");
  });

  it("même sans trace de bascule, un inscrit d'une autre entreprise suffit à la cacher", () => {
    expect(INSCRIPTIONS.some((i) => i.sessionId === REPASSEE.id && i.clientId === "B")).toBe(true);
    expect(conventions(perimetre(A, [], []))).toEqual(["convention-intra-a"]);
  });

  it("les sessions sans autre entreprise : ni inter, ni passée par l'inter, ni mêlée, ni à un autre", () => {
    const propres = (p: PerimetreClient) => lire(SESSIONS, sessionsSansAutreEntreprise(p));
    expect(propres(P_A)).toEqual(["intra-a"]);
    expect(propres(P_B)).toEqual(["intra-b"]);
    expect(propres(P_A_FUSIONS)).toEqual(["intra-a", "intra-c"]);
    expect(propres(perimetre(A, [], []))).toEqual(["intra-a"]);
  });
});

describe("facture d'une place : le SIREN à qui elle est adressée, jamais l'inscription", () => {
  const facture = (id: string) => ["", "avoir-"].map((x) => `${x}${id}`);

  it("facture et avoir de A, inscription passée à B : A les garde, B ne voit rien", () => {
    const place = FACTURES.find((f) => f.id === "place-de-a-passee-a-b")!;
    expect(place.enrollment?.clientId).toBe("B");
    expect(LECTURES.facturesVisiblesPar!(P_A)).toEqual(expect.arrayContaining(facture(place.id)));
    for (const id of facture(place.id))
      expect(LECTURES.facturesVisiblesPar!(P_B)).not.toContain(id);
  });

  it.each([
    "place-sans-siret",
    "orpheline-adressee-a-b",
    "historique-repassee",
    "essai-a",
    "essai-historique-a",
    "essai-place-a",
  ])("%s : personne", (id) => {
    for (const p of [P_A, P_B, P_E, P_A_FUSIONS]) {
      for (const f of facture(id)) expect(LECTURES.facturesVisiblesPar!(p)).not.toContain(f);
    }
  });

  it.each([null, "", "1", "11111111", "1111111110"])(
    "fiche au SIREN « %s » : aucune place",
    (siren) => {
      const vues = LECTURES.facturesVisiblesPar!(perimetre({ ...A, siren }));
      expect(vues).toContain("libre-a");
      expect(vues.filter((id) => id.includes("place"))).toEqual([]);
    },
  );

  it("la borne la plus tardive du périmètre vaut : une fiche absorbée bornée borne les places", () => {
    expect(LECTURES.facturesVisiblesPar!(perimetre(A, [FUSION_F]))).not.toContain("place-inter-a");
  });
});

describe("certificats de réalisation : session intra de l'entreprise seulement", () => {
  it.each([null, "cpf", "opco", "direct", "mixte", "france_travail"] as const)(
    "inter, financement %s : jamais",
    (financementType) => {
      const i = inscription("x", INTER, "A", { financementType });
      expect(inscriptionEstVisible(P_A, i)).toBe(true);
      expect(certificatEstVisible(P_A, i)).toBe(false);
    },
  );

  it("intra, financement non renseigné : visible", () => {
    expect(certificatEstVisible(P_A, inscription("x", INTRA_A))).toBe(true);
  });

  it("des inscriptions déjà filtrées ou non donnent la même clause", () => {
    for (const p of [P_A, P_B, P_E, P_A_FUSIONS]) {
      const filtrees = INSCRIPTIONS.filter((i) => correspond(i, inscriptionsVisiblesPar(p)));
      expect(filtrees.length).toBeLessThan(INSCRIPTIONS.length);
      expect(
        documentsNominatifsVisiblesPar(p, ["certificat_realisation"], INSCRIPTIONS, INFORMES),
      ).toEqual(documentsNominatifsVisiblesPar(p, ["certificat_realisation"], filtrees, INFORMES));
    }
  });

  it("stagiaire effacé : ses pièces disparaissent", () => {
    expect(LECTURES.documentsNominatifsVisiblesPar!(P_A)).not.toContain(
      "certificat-intra-a-efface",
    );
  });

  it("aucune inscription visible : aucune pièce", () => {
    expect(
      lire(
        DOCUMENTS,
        documentsNominatifsVisiblesPar(P_A, ["certificat_realisation"], [], INFORMES),
      ),
    ).toEqual([]);
  });
});
