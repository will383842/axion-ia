// @vitest-environment node
// INT-1 : interrupteurs `equipe.*` — éteint par défaut, un oui net seulement.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<{
    key: string;
    value: unknown;
    updatedAt: Date;
    updatedByAdminId: string | null;
  }>,
  erreur: false,
  findMany: vi.fn(),
  upsert: vi.fn(),
  logCreate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: {
      findMany: (a: unknown) => {
        h.findMany(a);
        if (h.erreur) throw new Error("base HS");
        return Promise.resolve(h.lignes);
      },
      findUnique: ({ where }: { where: { key: string } }) =>
        Promise.resolve(h.lignes.find((l) => l.key === where.key) ?? null),
      upsert: (a: unknown) => {
        h.upsert(a);
        return Promise.resolve({});
      },
    },
    activityLog: { create: (a: unknown) => h.logCreate(a) },
  },
}));

import {
  ALLUMAGE_PAGES_COLLABORATEURS,
  CLE_AUTORISES_FORCAGE,
  CLES_EQUIPE,
  type CleEquipe,
  examenVisionActif,
  LIBELLES_INTERRUPTEURS,
  PREREQUIS_ALLUMAGE,
  lireAutorisesForcage,
  REGLAGES_EQUIPE,
  ecrireInterrupteurEquipe,
  interrupteurEquipeActif,
  lireInterrupteursEquipe,
  viderCacheInterrupteursEquipe,
} from "../interrupteurs";

const K = CLES_EQUIPE.maPageV2;
const ligne = (value: unknown) => ({
  key: K,
  value,
  updatedAt: new Date(),
  updatedByAdminId: null,
});

beforeEach(() => {
  h.lignes = [];
  h.erreur = false;
  h.findMany.mockClear();
  h.upsert.mockClear();
  h.logCreate.mockReset();
  h.logCreate.mockResolvedValue({});
  viderCacheInterrupteursEquipe();
  delete process.env.DATABASE_URL;
});

describe("lecture", () => {
  it("(1) clé absente ⇒ éteint", async () => {
    expect(await interrupteurEquipeActif(K)).toBe(false);
  });
  it("(2) actif en chaîne ⇒ éteint", async () => {
    h.lignes = [ligne({ actif: "true", depuis: "2026-12-07T10:00:00.000Z" })];
    expect(await interrupteurEquipeActif(K)).toBe(false);
  });
  it("(3) actif sans depuis valide ⇒ éteint", async () => {
    h.lignes = [ligne({ actif: true })];
    expect(await interrupteurEquipeActif(K)).toBe(false);
    viderCacheInterrupteursEquipe();
    h.lignes = [ligne({ actif: true, depuis: "pas une date" })];
    expect(await interrupteurEquipeActif(K)).toBe(false);
  });
  it("oui net ⇒ allumé", async () => {
    h.lignes = [ligne({ actif: true, depuis: "2026-12-07T10:00:00.000Z" })];
    expect(await interrupteurEquipeActif(K)).toBe(true);
  });
  it("(4) erreur de base ⇒ éteint, et pas de cache", async () => {
    h.erreur = true;
    expect(await interrupteurEquipeActif(K)).toBe(false);
    h.erreur = false;
    h.lignes = [ligne({ actif: true, depuis: "2026-12-07T10:00:00.000Z" })];
    expect(await interrupteurEquipeActif(K)).toBe(true);
  });
  it("(5) DATABASE_URL stub ⇒ éteint sans requête", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await interrupteurEquipeActif(K)).toBe(false);
    expect(h.findMany).not.toHaveBeenCalled();
  });
  it("(8) cache 30 s : deux lectures = une requête ; vidé par l'écriture", async () => {
    h.lignes = [ligne({ actif: true, depuis: "2026-12-07T10:00:00.000Z" })];
    await interrupteurEquipeActif(K);
    await interrupteurEquipeActif(K);
    expect(h.findMany).toHaveBeenCalledTimes(1);
    await ecrireInterrupteurEquipe(K, false, null);
    await interrupteurEquipeActif(K);
    expect(h.findMany).toHaveBeenCalledTimes(2);
  });
  it("une seule requête pour plusieurs clés", async () => {
    await lireInterrupteursEquipe([CLES_EQUIPE.maPageV2, CLES_EQUIPE.rappels]);
    expect(h.findMany).toHaveBeenCalledTimes(1);
  });
});

describe("écriture", () => {
  const t0 = new Date("2026-12-07T10:00:00.000Z");
  const t1 = new Date("2026-12-08T10:00:00.000Z");
  const valeur = () =>
    (h.upsert.mock.calls.at(-1)![0] as { update: { value: unknown } }).update.value;

  it("(6) allumage pose depuis ; rallumer un allumé ne le change pas", async () => {
    await ecrireInterrupteurEquipe(K, true, null, t0);
    expect(valeur()).toEqual({ actif: true, depuis: t0.toISOString() });
    h.lignes = [ligne({ actif: true, depuis: t0.toISOString() })];
    await ecrireInterrupteurEquipe(K, true, null, t1);
    expect(valeur()).toEqual({ actif: true, depuis: t0.toISOString() });
  });
  it("(7) éteindre garde depuis et met actif à false", async () => {
    h.lignes = [ligne({ actif: true, depuis: t0.toISOString() })];
    await ecrireInterrupteurEquipe(K, false, null, t1);
    expect(valeur()).toEqual({ actif: false, depuis: t0.toISOString() });
  });
  it("(9) une ligne activityLog sans targetId", async () => {
    await ecrireInterrupteurEquipe(K, true, "11111111-1111-4111-8111-111111111111", t0);
    expect(h.logCreate).toHaveBeenCalledTimes(1);
    const d = (h.logCreate.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
    expect(d.action).toBe("equipe.interrupteur.allume");
    expect(d.targetType).toBe("site_setting");
    expect("targetId" in d).toBe(false);
    expect(d.changes).toEqual({ cle: K });
  });
  it("tracer: false ⇒ aucune ligne activityLog (l'appelant journalise lui-même)", async () => {
    await ecrireInterrupteurEquipe(K, true, null, t0, { tracer: false });
    expect(h.logCreate).not.toHaveBeenCalled();
    expect(valeur()).toEqual({ actif: true, depuis: t0.toISOString() });
  });
  it("journal en échec ⇒ ignoré", async () => {
    h.logCreate.mockRejectedValue(new Error("journal HS"));
    await expect(ecrireInterrupteurEquipe(K, true, null, t0)).resolves.toBeUndefined();
  });
});

it("fiche locale : trois clés, éteintes par défaut, coupe-circuit sans prérequis, libellés", () => {
  expect(CLES_EQUIPE.fichesDepartement).toBe("equipe.fiches_departement");
  expect(CLES_EQUIPE.fichesDepartementAffichage).toBe("equipe.fiches_departement_affichage");
  expect(CLES_EQUIPE.pagesGeneriquesRetirees).toBe("equipe.pages_generiques_retirees");
  // Coupe-circuit : l'indexation ne dépend d'aucun autre interrupteur.
  expect(PREREQUIS_ALLUMAGE[CLES_EQUIPE.pagesGeneriquesRetirees]).toBeUndefined();
  expect(LIBELLES_INTERRUPTEURS[CLES_EQUIPE.pagesGeneriquesRetirees].nom).toMatch(/coupe-circuit/);
  for (const k of [
    CLES_EQUIPE.fichesDepartement,
    CLES_EQUIPE.fichesDepartementAffichage,
    CLES_EQUIPE.pagesGeneriquesRetirees,
  ]) {
    expect(LIBELLES_INTERRUPTEURS[k].nom.length).toBeGreaterThan(5);
    expect(ALLUMAGE_PAGES_COLLABORATEURS).not.toContain(k);
  }
});

it("(10) 52 clés, toutes préfixées equipe.", () => {
  const v = Object.values(CLES_EQUIPE);
  expect(v.length).toBe(52);
  expect(v).toContain("equipe.e_mails_demande_appel");
  expect(v).toContain("equipe.e_mail_reponse_client");
  expect(v).toContain("equipe.console_appels");
  expect(v).toContain("equipe.appel_reception");
  expect(v).toContain("equipe.avenant_appel");
  expect(v).toContain("equipe.apporteur_affiche_journee_ia");
  expect(v).toContain("equipe.kit_google_fiche_officielle");
  expect(v).toContain("equipe.page_fondateur_v2");
  expect(v).toContain("equipe.hubs_par_type");
  expect(v).toContain("equipe.page_rejoindre");
  expect(v).toContain("equipe.fenetre_rappel");
  expect(v).toContain("equipe.examen_pages");
  expect(v.every((c) => c.startsWith("equipe."))).toBe(true);
  expect(v).not.toContain("equipe.email_page_en_ligne");
});

describe("mention « nouvel arrivant » : derrière son interrupteur, ÉTEINT par défaut", () => {
  it("la clé existe, avec un libellé, hors de l'allumage des pages, et est éteinte sans ligne", async () => {
    expect(CLES_EQUIPE.nouvelArrivant).toBe("equipe.nouvel_arrivant");
    expect(ALLUMAGE_PAGES_COLLABORATEURS as readonly string[]).not.toContain(
      "equipe.nouvel_arrivant",
    );
    expect(LIBELLES_INTERRUPTEURS[CLES_EQUIPE.nouvelArrivant].nom).toMatch(/Vient de rejoindre/);
    h.lignes = [];
    const r = await lireInterrupteursEquipe([CLES_EQUIPE.nouvelArrivant]);
    expect(r[CLES_EQUIPE.nouvelArrivant].actif).toBe(false);
  });
});

describe("socle page provisoire, affectation et suivi : cinq interrupteurs ÉTEINTS par défaut", () => {
  const NOUVEAUX = [
    "equipe.accord_provisoire_signature",
    "equipe.page_provisoire",
    "equipe.provisoire_sur_carte",
    "equipe.affectation_auto_page",
    "equipe.suivi_demande_page",
  ] as const;
  it("les cinq clés existent, avec un libellé, et ne font pas partie de l'allumage des pages", () => {
    const v = Object.values(CLES_EQUIPE) as string[];
    for (const k of NOUVEAUX) {
      expect(v).toContain(k);
      expect(ALLUMAGE_PAGES_COLLABORATEURS as readonly string[]).not.toContain(k);
    }
    expect(LIBELLES_INTERRUPTEURS[CLES_EQUIPE.pageProvisoire].nom).toMatch(/provisoire/i);
  });
  it("aucune ligne en base ⇒ les cinq sont éteintes", async () => {
    h.lignes = [];
    const r = await lireInterrupteursEquipe([...NOUVEAUX]);
    for (const k of NOUVEAUX) expect(r[k].actif).toBe(false);
  });
});

describe("demandes de clients, offre de priorité : un interrupteur ÉTEINT par défaut", () => {
  const NOUVEAUX = ["equipe.garde_demandes"] as const;
  it("la clé existe, avec un libellé, et ne font pas partie de l'allumage des pages", () => {
    const v = Object.values(CLES_EQUIPE) as string[];
    for (const k of NOUVEAUX) {
      expect(v).toContain(k);
      expect(ALLUMAGE_PAGES_COLLABORATEURS as readonly string[]).not.toContain(k);
      expect(LIBELLES_INTERRUPTEURS[k].nom.length).toBeGreaterThan(0);
    }
  });
  it("aucune ligne en base, ligne mal formée ou base en panne ⇒ les trois sont éteintes", async () => {
    h.lignes = [];
    h.erreur = false;
    viderCacheInterrupteursEquipe();
    const r = await lireInterrupteursEquipe([...NOUVEAUX]);
    for (const k of NOUVEAUX) expect(r[k].actif).toBe(false);
    h.lignes = NOUVEAUX.map((key) => ({
      key,
      value: { actif: true },
      updatedAt: new Date(),
      updatedByAdminId: null,
    }));
    viderCacheInterrupteursEquipe();
    const r2 = await lireInterrupteursEquipe([...NOUVEAUX]);
    for (const k of NOUVEAUX) expect(r2[k].actif).toBe(false);
    h.erreur = true;
    viderCacheInterrupteursEquipe();
    const r3 = await lireInterrupteursEquipe([...NOUVEAUX]);
    for (const k of NOUVEAUX) expect(r3[k].actif).toBe(false);
    h.erreur = false;
    h.lignes = [];
    viderCacheInterrupteursEquipe();
  });
});

describe("RED-4c : examen des pages, vision, forçage", () => {
  const ligne = (key: string, value: unknown) => ({
    key,
    value,
    updatedAt: new Date(),
    updatedByAdminId: null,
  });
  const allume = { actif: true, depuis: "2026-12-01T10:00:00.000Z" };

  beforeEach(() => {
    h.lignes = [];
    h.erreur = false;
    viderCacheInterrupteursEquipe();
  });

  it("clé absente ⇒ examen éteint", async () => {
    expect(await interrupteurEquipeActif(CLES_EQUIPE.examenPages)).toBe(false);
  });
  it("l'examen a un libellé", () => {
    expect(LIBELLES_INTERRUPTEURS[CLES_EQUIPE.examenPages].nom).toBe(
      "Examen des pages avant mise en ligne",
    );
  });
  it("vision : éteinte même si seul le sous-réglage est allumé", async () => {
    h.lignes = [ligne(REGLAGES_EQUIPE.examenPagesVision, allume)];
    expect(await examenVisionActif()).toBe(false);
  });
  it("vision : allumée seulement avec l'examen allumé", async () => {
    h.lignes = [
      ligne(CLES_EQUIPE.examenPages, allume),
      ligne(REGLAGES_EQUIPE.examenPagesVision, allume),
    ];
    expect(await examenVisionActif()).toBe(true);
  });
  it("autorisés : absent, vide ou illisible ⇒ personne", async () => {
    expect(await lireAutorisesForcage()).toEqual([]);
    h.lignes = [ligne(CLE_AUTORISES_FORCAGE, { adminIds: [] })];
    expect(await lireAutorisesForcage()).toEqual([]);
    for (const v of ["x", null, [1], { adminIds: "a" }, { adminIds: ["a", 2] }]) {
      h.lignes = [ligne(CLE_AUTORISES_FORCAGE, v)];
      expect(await lireAutorisesForcage()).toEqual([]);
    }
  });
  it("autorisés : liste lue", async () => {
    h.lignes = [ligne(CLE_AUTORISES_FORCAGE, { adminIds: ["u-1"] })];
    expect(await lireAutorisesForcage()).toEqual(["u-1"]);
  });
});

describe("allumage des pages : registre", () => {
  it("inclut signalement aux moteurs, logo sur les photos et llms.txt, et rien d'inconnu", () => {
    for (const c of [
      CLES_EQUIPE.signalementMoteurs,
      CLES_EQUIPE.logoPhoto,
      CLES_EQUIPE.llmsCollaborateurs,
    ]) {
      expect(ALLUMAGE_PAGES_COLLABORATEURS).toContain(c);
    }
    const connues = Object.values(CLES_EQUIPE) as string[];
    for (const c of ALLUMAGE_PAGES_COLLABORATEURS) expect(connues).toContain(c);
    expect(new Set(ALLUMAGE_PAGES_COLLABORATEURS).size).toBe(ALLUMAGE_PAGES_COLLABORATEURS.length);
  });
  it("éteints par défaut : clé absente = éteint", async () => {
    h.lignes = [];
    for (const c of ALLUMAGE_PAGES_COLLABORATEURS)
      expect(await interrupteurEquipeActif(c)).toBe(false);
  });
});

describe("F1·F2·F3 : trois nouvelles clés, éteintes par défaut", () => {
  const nouvelles = [
    CLES_EQUIPE.pageFondateurV2,
    CLES_EQUIPE.hubsParType,
    CLES_EQUIPE.pageRejoindre,
  ] as const;

  it("noms exacts", () => {
    expect(nouvelles).toEqual([
      "equipe.page_fondateur_v2",
      "equipe.hubs_par_type",
      "equipe.page_rejoindre",
    ]);
  });

  it("clé absente, base HS : éteint", async () => {
    h.lignes = [];
    for (const c of nouvelles) expect(await interrupteurEquipeActif(c)).toBe(false);
    viderCacheInterrupteursEquipe();
    h.erreur = true;
    for (const c of nouvelles) expect(await interrupteurEquipeActif(c)).toBe(false);
  });

  it("chacune a un libellé complet (nom, allumé, éteint)", () => {
    for (const c of nouvelles) {
      const l = LIBELLES_INTERRUPTEURS[c];
      expect(l.nom.length).toBeGreaterThan(5);
      expect(l.allume.length).toBeGreaterThan(10);
      expect(l.eteint.length).toBeGreaterThan(10);
      expect(`${l.nom}${l.allume}${l.eteint}`).not.toMatch(/réseau|gratuit|Grenoble/i);
    }
  });
});

describe("Lot 4 : six interrupteurs « Ma page web », éteints par défaut", () => {
  const nouvelles = [
    CLES_EQUIPE.preparationAuto,
    CLES_EQUIPE.analyseLocale,
    CLES_EQUIPE.antiDoublonActif,
    CLES_EQUIPE.accordV3,
    CLES_EQUIPE.redactionChoix,
    CLES_EQUIPE.modificationPage,
  ] as const;

  it("noms exacts", () => {
    expect(nouvelles).toEqual([
      "equipe.preparation_auto",
      "equipe.analyse_locale",
      "equipe.anti_doublon_actif",
      "equipe.accord_v3",
      "equipe.redaction_choix",
      "equipe.modification_page",
    ]);
  });

  it("clé absente, base HS : éteint", async () => {
    h.lignes = [];
    for (const c of nouvelles) expect(await interrupteurEquipeActif(c)).toBe(false);
    viderCacheInterrupteursEquipe();
    h.erreur = true;
    for (const c of nouvelles) expect(await interrupteurEquipeActif(c)).toBe(false);
  });

  it("libellés complets, absents de l'allumage groupé", () => {
    for (const c of nouvelles) {
      const l = LIBELLES_INTERRUPTEURS[c];
      expect(l.nom.length).toBeGreaterThan(5);
      expect(l.allume.length).toBeGreaterThan(10);
      expect(l.eteint.length).toBeGreaterThan(10);
      expect(ALLUMAGE_PAGES_COLLABORATEURS).not.toContain(c);
    }
  });
});

// Un interrupteur que rien ne lit ne doit pas promettre un effet : le libellé le dit tant qu'il n'a pas de lecteur.
describe("libellé d'une clé sans lecteur", () => {
  const PAS_BRANCHE = /pas encore branché/i;
  const racine = join(process.cwd(), "src");
  const fichiers = (dossier: string): string[] =>
    readdirSync(dossier, { withFileTypes: true }).flatMap((d) => {
      const chemin = join(dossier, d.name);
      if (d.isDirectory()) return d.name === "__tests__" ? [] : fichiers(chemin);
      return /\.(ts|tsx)$/.test(d.name) && !/\.(spec|test)\./.test(d.name) ? [chemin] : [];
    });
  // Le lecteur d'une clé : tout fichier hors définition, registre et libellés qui la nomme.
  const lecteurs = (cle: CleEquipe): string[] => {
    const nom = Object.entries(CLES_EQUIPE).find(([, v]) => v === cle)![0];
    return fichiers(racine).filter((f) => {
      if (/equipe\/interrupteurs\.ts$|console\/interrupteurs-registre\.ts$/.test(f)) return false;
      const t = readFileSync(f, "utf8");
      return t.includes(`CLES_EQUIPE.${nom}`) || t.includes(`"${cle}"`);
    });
  };

  it("equipe.console_appels est lu (page et pastille) : son libellé est le libellé normal", () => {
    const cle = CLES_EQUIPE.consoleAppels;
    expect(lecteurs(cle).length).toBeGreaterThan(0);
    const l = LIBELLES_INTERRUPTEURS[cle];
    expect(l.nom).not.toMatch(PAS_BRANCHE);
    expect(l.allume).not.toMatch(PAS_BRANCHE);
    expect(l.allume).toMatch(/file des clients à appeler/);
    expect(l.nom).toContain("À relancer");
  });
  it("le libellé « pas encore branché » ne reste jamais sur une clé qui a un lecteur", () => {
    for (const cle of Object.values(CLES_EQUIPE)) {
      const l = LIBELLES_INTERRUPTEURS[cle];
      if (PAS_BRANCHE.test(`${l.nom} ${l.allume}`)) expect(lecteurs(cle), cle).toEqual([]);
    }
  });
});
