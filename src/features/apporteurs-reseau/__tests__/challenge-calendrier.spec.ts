// Lot 5-D3 : importer, exporter, dupliquer et programmer un calendrier. Montants INVENTÉS.
import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { baseVide } from "./challenge-calendrier-faux";

const etat = vi.hoisted(() => ({ base: null as unknown as ReturnType<typeof baseVide> }));
const publier = vi.hoisted(() => vi.fn());
const alerte = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return etat.base.prisma;
  },
}));
vi.mock("../challenge-donnees", () => ({ publierChallenge: publier }));
vi.mock("../alerte-interne", () => ({ alerteInterne: alerte }));
const rafraichir = vi.hoisted(() => vi.fn());
vi.mock("../challenge-public-rafraichir", () => ({ rafraichirPagePubliqueChallenges: rafraichir }));

import {
  dupliquerAnnee,
  dupliquerChallenge,
  decalerDeMois,
  exporterCalendrier,
} from "../challenge-duplication";
import {
  creerBrouillonImporte,
  importerCalendrier,
  simulerImportCalendrier,
} from "../challenge-import";
import {
  annulerProgrammation,
  empreinteProgrammee,
  etapePublicationProgrammee,
  programmerPublication,
} from "../challenge-publication-programmee";
import { genererReglement } from "../challenge-reglement-genere";

const PRIX = 77700;
const PALIERS = [
  { seuil: 3, montantHtCents: 11100 },
  { seuil: 7, montantHtCents: 22200 },
];
const reglementDe = (debutLe: string, finLe: string, paiement: string) =>
  genererReglement({
    debutLe,
    finLe,
    paiementJusquAu: paiement,
    marches: PALIERS.map((p) => ({
      ...p,
      typeRecompense: "argent" as const,
      libelleRecompense: null,
    })),
    prixNetMinimumCents: PRIX,
    carenceJours: 30,
  }) + "\n\nFin du texte.";

function fiche(
  id: string,
  debutLe: string,
  finLe: string,
  plus: Record<string, unknown> = {},
  champs: Record<string, unknown> = {},
) {
  return {
    id,
    importable_tel_quel: true,
    champs_import: {
      niveau: "mensuel",
      titre: `Essai de mars ${debutLe.slice(0, 4)}`,
      debutLe,
      finLe,
      paiementJusquAu: "2027-05-15",
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: 3,
      primeHtCents: 11100,
      prixNetMinimumCents: PRIX,
      carenceJours: 30,
      ...champs,
    } as Record<string, unknown>,
    paliers: PALIERS.map((p, i) => ({
      rang: i + 1,
      seuil: p.seuil,
      type: "argent",
      cumul_ht_cents: p.montantHtCents,
      libelle: `${p.seuil} Journées`,
    })),
    reglement: reglementDe(debutLe, finLe, "2027-05-15"),
    ...plus,
  };
}

const fichier = (...fiches: unknown[]) => JSON.stringify({ challenges: fiches });
const MARS = () => fiche("A", "2027-03-01", "2027-03-31");
const etats = (r: { ok: boolean; lignes?: { id: string; etat: string }[] }) =>
  Object.fromEntries((r.lignes ?? []).map((l) => [l.id, l.etat]));

beforeEach(() => {
  etat.base = baseVide();
  publier.mockReset().mockResolvedValue({ ok: true });
  alerte.mockReset();
  rafraichir.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("import (R03)", () => {
  it("à blanc : dit ce qui serait créé sans rien écrire", async () => {
    expect(etats(await simulerImportCalendrier(fichier(MARS())))).toEqual({ A: "a_creer" });
    expect(etat.base.tables.challenges).toHaveLength(0);
  });

  it("crée un brouillon : première marche, niveau, version, règlement au caractère près", async () => {
    const f = MARS();
    expect(etats(await importerCalendrier(fichier(f), "admin"))).toEqual({ A: "cree" });
    const [c] = etat.base.tables.challenges;
    expect(c).toMatchObject({
      statut: "brouillon",
      niveau: "mensuel",
      version: 1,
      seuil: 3,
      primeHtCents: 11100,
      publieAt: null,
      publicationProgrammeeLe: null,
    });
    expect(c!["reglement"]).toBe(f.reglement);
    expect(etat.base.tables.paliers).toHaveLength(2);
    expect(publier).not.toHaveBeenCalled();
  });

  it("accepte un règlement validé qui écrit « Journées » sans « IA » ; refuse un niveau absent", async () => {
    const f = MARS();
    f.reglement = f.reglement.replace(
      /À partir de (\d) Journées :/g,
      "À partir de $1 Journées IA :",
    );
    expect(etats(await simulerImportCalendrier(fichier(f)))).toEqual({ A: "a_creer" });
    f.reglement = f.reglement.replace(/- À partir de 7[^\n]*\n/, "");
    expect(etats(await simulerImportCalendrier(fichier(f)))).toEqual({ A: "refuse" });
  });

  it("rejoué : « déjà présent », rien de plus", async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    expect(etats(await importerCalendrier(fichier(MARS()), "admin"))).toEqual({
      A: "deja_present",
    });
    expect(etat.base.tables.challenges).toHaveLength(1);
  });

  it("refuse une fiche non importable, un champ inconnu, un seuil qui n'est pas la première marche", async () => {
    const r = await importerCalendrier(
      fichier(
        fiche("N", "2027-03-01", "2027-03-31", { importable_tel_quel: false }),
        fiche("I", "2027-04-01", "2027-04-30", {}, { surprise: 1 }),
        fiche("S", "2027-06-01", "2027-06-30", {}, { seuil: 7, primeHtCents: 22200 }),
        fiche("P", "2027-07-01", "2027-07-31", {}, { prixNetMinimumCents: 1 }),
      ),
      "admin",
    );
    expect(etats(r)).toEqual({ N: "refuse", I: "refuse", S: "refuse", P: "refuse" });
    expect(etat.base.tables.challenges).toHaveLength(0);
  });

  it("recoupement : refusé dans un même niveau seulement, fiches du même fichier comprises", async () => {
    const r = await importerCalendrier(
      fichier(
        MARS(),
        fiche("M", "2027-03-15", "2027-04-15"),
        fiche("T", "2027-03-18", "2027-03-19", {}, { niveau: "temps_fort" }),
      ),
      "admin",
    );
    expect(etats(r)).toEqual({ A: "cree", M: "refuse", T: "cree" });
  });

  it("convertit le critère de la Carte ; celui de la présentation hors cooptation est refusé", async () => {
    const r = await importerCalendrier(
      fichier(
        fiche(
          "C",
          "2027-01-01",
          "2027-03-31",
          { reglement: reglementDe("2027-01-01", "2027-03-31", "2027-05-15") },
          {
            niveau: "annuel",
            critere: "cumul_annee_civile",
          },
        ),
        fiche(
          "X",
          "2027-03-01",
          "2027-03-31",
          {},
          {
            critere: "presente_deuxieme_journee_comptee",
          },
        ),
      ),
      "admin",
    );
    expect(etats(r)).toEqual({ C: "cree", X: "refuse" });
    expect(etat.base.tables.challenges[0]!["critere"]).toBe("facturees_dans_la_periode");
  });

  it.each<[string, (f: ReturnType<typeof fiche>) => void]>([
    [
      "un texte d'un autre mois",
      (f) => (f.reglement = reglementDe("2027-04-01", "2027-04-30", "2027-05-15")),
    ],
    ["une autre date limite", (f) => (f.champs_import["paiementJusquAu"] = "2027-05-14")],
    ["aucune date limite", (f) => delete f.champs_import["paiementJusquAu"]],
    [
      "le prix absent du texte",
      (f) => (f.reglement = f.reglement.replace("prix net facturé", "tarif")),
    ],
    ["le prix absent de la fiche", (f) => delete f.champs_import["prixNetMinimumCents"]],
    [
      "un paiement avant le dernier jour",
      (f) => {
        f.champs_import["paiementJusquAu"] = "2027-03-20";
        f.reglement = reglementDe("2027-03-01", "2027-03-31", "2027-03-20");
      },
    ],
    [
      "un second prix, que le calcul ne lit pas",
      (f) => (f.reglement += "\nLa remise ne va pas au-dessous de 12 €."),
    ],
    ["une présentation, pas encore comptée", (f) => (f.champs_import["niveau"] = "cooptation")],
    ["une autre attente", (f) => (f.champs_import["carenceJours"] = 10)],
    ["aucune attente", (f) => delete f.champs_import["carenceJours"]],
    [
      "l'achat pour soi-même oublié",
      (f) => (f.reglement = f.reglement.replace("commandée par vous", "à vous")),
    ],
    ["un niveau promis, pas dans la fiche", (f) => f.paliers.pop()],
    ["une formule de pression", (f) => (f.reglement += "\nDépêchez-vous, dernière chance !")],
    ["des niveaux qui ne montent pas", (f) => (f.paliers[1]!.seuil = 3)],
    ["une récompense en nature", (f) => (f.paliers[1]!.type = "voyage")],
    [
      "une durée de chacun hors démarrage",
      (f) => (f.champs_import["dureeIndividuelleJours"] = 120),
    ],
    [
      "un mois de trois mois",
      (f) => {
        f.champs_import["finLe"] = "2027-05-15";
        f.reglement = reglementDe("2027-03-01", "2027-05-15", "2027-05-15");
      },
    ],
  ])("refuse %s", async (_nom, casser) => {
    const f = MARS();
    casser(f);
    expect(etats(await importerCalendrier(fichier(f), "admin"))).toEqual({ A: "refuse" });
    expect(etat.base.tables.challenges).toHaveLength(0);
  });

  it("démarrage : le texte porte la durée, le départ et la dernière signature de la fiche", async () => {
    const f = fiche(
      "D",
      "2027-03-01",
      "2028-04-29",
      {},
      {
        niveau: "demarrage",
        dureeIndividuelleJours: 90,
        departAuPlusTotLe: "2027-03-01",
        entrantsJusquAu: "2027-12-31",
        paiementJusquAu: "2028-06-13",
      },
    );
    f.reglement = genererReglement({
      debutLe: "2027-03-01",
      finLe: "2028-04-29",
      paiementJusquAu: "2028-06-13",
      marches: PALIERS.map((p) => ({
        ...p,
        typeRecompense: "argent" as const,
        libelleRecompense: null,
      })),
      prixNetMinimumCents: PRIX,
      carenceJours: 30,
      deChacun: {
        dureeJours: 90,
        departLe: "2027-03-01",
        derniereSignatureLe: "2027-12-31",
      },
    });
    expect(etats(await simulerImportCalendrier(fichier(f)))).toEqual({ D: "a_creer" });
    f.champs_import["dureeIndividuelleJours"] = 120;
    expect(etats(await simulerImportCalendrier(fichier(f)))).toEqual({ D: "refuse" });
  });

  it("déjà présent avec un autre texte : le rapport le dit", async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    const f = MARS();
    f.reglement += " Autre.";
    const r = await importerCalendrier(fichier(f), "admin");
    expect(r.ok && r.lignes[0]).toMatchObject({
      etat: "deja_present",
      motif: expect.stringContaining("comparez"),
    });
  });

  it("apparu entre la lecture et l'écriture : la transaction ne crée pas de doublon", async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    const c = etat.base.tables.challenges[0]!;
    const v = { ...c, debutLe: "2027-03-01", finLe: "2027-03-31", paliers: [] };
    expect(await creerBrouillonImporte(v as never, "admin", "essai")).toBeNull();
    expect(etat.base.tables.challenges).toHaveLength(1);
  });

  it("deux clics : un conflit de la base est rejoué, pas rendu comme un refus", async () => {
    const vraie = etat.base.prisma.$transaction;
    let n = 0;
    const isolation: unknown[] = [];
    etat.base.prisma.$transaction = (async (g: never, o: unknown) => {
      isolation.push(o);
      if (++n === 1) throw Object.assign(new Error("conflit"), { code: "P2034" });
      return vraie(g);
    }) as never;
    expect(etats(await importerCalendrier(fichier(MARS()), "admin"))).toEqual({ A: "cree" });
    expect(isolation).toEqual(Array(2).fill({ isolationLevel: "Serializable" }));
  });

  it("un fichier illisible est refusé en entier", async () => {
    expect((await importerCalendrier("pas du json", "admin")).ok).toBe(false);
    expect((await importerCalendrier("{}", "admin")).ok).toBe(false);
  });

  it("🔴 un règlement géant ne bloque pas le serveur", async () => {
    const f = MARS();
    f.reglement += "prix net ".repeat(100_000);
    const g = fiche("B", "2027-04-01", "2027-04-30");
    // Sous la longueur permise : c'est la LECTURE du prix qui doit rester rapide, pas le refus de longueur.
    g.reglement += "prix net ".repeat(Math.floor((19_900 - g.reglement.length) / 9));
    expect(g.reglement.length).toBeGreaterThan(19_000);
    const debut = performance.now();
    await simulerImportCalendrier(fichier(f, g));
    expect(performance.now() - debut).toBeLessThan(1_000);
  });

  it.each(["\u0000", "\u202e", "\u200b", "\ud800"])("caractère caché refusé (%j)", async (car) => {
    const f = MARS();
    f.champs_import["titre"] = `Essai${car}`;
    expect(etats(await simulerImportCalendrier(fichier(f)))).toEqual({ A: "refuse" });
  });

  it("le motif venu du fichier est borné", async () => {
    const r = await simulerImportCalendrier(
      fichier({ importable_tel_quel: false, non_importable_motif: "x".repeat(5_000) }),
    );
    expect(r.ok && r.lignes[0]!.motif!.length).toBe(300);
  });
});

describe("export et duplication (R35 ter)", () => {
  it("l'export rejoué à blanc donne « déjà présent » partout", async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    const r = await simulerImportCalendrier(await exporterCalendrier());
    expect(r.ok && r.lignes.map((l) => l.etat)).toEqual(["deja_present"]);
  });

  it("l'export, importé dans une base vide, redonne le même règlement", async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    const texte = await exporterCalendrier();
    const avant = etat.base.tables.challenges[0]!["reglement"];
    etat.base = baseVide();
    await importerCalendrier(texte, "admin");
    expect(etat.base.tables.challenges[0]!["reglement"]).toBe(avant);
  });

  it("dupliquer mars donne un brouillon d'avril, au règlement regénéré", async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    const id = etat.base.tables.challenges[0]!["id"] as string;
    const l = await dupliquerChallenge(id, 1, "admin");
    expect(l?.[0]).toMatchObject({ etat: "cree", titre: "Essai d’avril 2027" });
    const copie = etat.base.tables.challenges[1]!;
    expect((copie["debutLe"] as Date).toISOString().slice(0, 10)).toBe("2027-04-01");
    expect((copie["finLe"] as Date).toISOString().slice(0, 10)).toBe("2027-04-30");
    expect(copie["statut"]).toBe("brouillon");
    expect(copie["reglement"]).not.toContain("mars");
    expect((await dupliquerChallenge(id, 1, "admin"))?.[0]?.etat).toBe("deja_present");
    expect(await dupliquerChallenge(id, 0, "admin")).toBeNull();
  });

  it("dupliquer l'année la décale de douze mois ; un brouillon mis à l'écart est ignoré", async () => {
    await importerCalendrier(fichier(MARS(), fiche("B", "2027-04-01", "2027-04-30")), "admin");
    Object.assign(etat.base.tables.challenges[1]!, { statut: "archive" });
    const l = await dupliquerAnnee(2027, "admin");
    expect(l?.map((x) => x.etat)).toEqual(["cree"]);
    expect((etat.base.tables.challenges[2]!["debutLe"] as Date).getUTCFullYear()).toBe(2028);
  });

  it("« mai » n'est pas remplacé dans « Semaine » ; un démarrage ne se duplique pas", async () => {
    const mai = fiche(
      "T",
      "2027-05-24",
      "2027-05-30",
      {},
      {
        niveau: "temps_fort",
        titre: "Semaine de mai",
        paiementJusquAu: "2027-07-14",
      },
    );
    mai.reglement = reglementDe("2027-05-24", "2027-05-30", "2027-07-14");
    await importerCalendrier(fichier(mai), "admin");
    const c = etat.base.tables.challenges[0]!;
    expect((await dupliquerChallenge(c["id"] as string, 1, "admin"))?.[0]?.titre).toBe(
      "Semaine de juin",
    );
    Object.assign(c, { niveau: "demarrage" });
    expect((await dupliquerChallenge(c["id"] as string, 12, "admin"))?.[0]?.etat).toBe("refuse");
  });

  it("un dernier jour de mois reste un dernier jour de mois", () => {
    expect(decalerDeMois("2027-02-28", 12)).toBe("2028-02-29");
    expect(decalerDeMois("2027-01-31", 1)).toBe("2027-02-28");
  });
});

describe("publication programmée (R06)", () => {
  const allumer = () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", String(PRIX));
  };
  const brouillon = async () => {
    await importerCalendrier(fichier(MARS()), "admin");
    return etat.base.tables.challenges[0]!;
  };
  const demande = async (c: Record<string, unknown>, jour = "2027-02-20") => ({
    id: c["id"] as string,
    jour,
    version: (c["majAt"] as Date).toISOString(),
    empreinte: await empreinteProgrammee(c as never),
    accord: "oui écrit du 01/02",
    auteur: "super",
    aujourdhui: "2027-02-01",
    confirmeDejaCommence: false,
    confirmeAffiche: false,
  });
  const LE_JOUR = new Date("2027-02-20T05:00:00Z");

  it("éteinte : le passage ne lit rien et ne publie rien", async () => {
    const c = await brouillon();
    Object.assign(c, { publicationProgrammeeLe: LE_JOUR });
    const avant = etat.base.lectures();
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(etat.base.lectures()).toBe(avant);
    expect(publier).not.toHaveBeenCalled();
    expect((await programmerPublication(await demande(c))).ok).toBe(false);
  });

  it("publie le jour de l'accord, sans annonce, et pas la veille", async () => {
    allumer();
    const c = await brouillon();
    expect(await programmerPublication(await demande(c))).toEqual({ ok: true });
    expect(await etapePublicationProgrammee(new Date("2027-02-19T12:00:00Z"))).toBe(0);
    expect(publier).not.toHaveBeenCalled();
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(1);
    expect(publier).toHaveBeenCalledWith(c["id"], "super", expect.any(String), {
      aujourdhui: "2027-02-20",
      confirmeDejaCommence: false,
      confirmeAffiche: false,
      annoncer: false,
    });
  });

  it("sans accord enregistré, rien n'est publié et l'équipe est alertée", async () => {
    allumer();
    const c = await brouillon();
    Object.assign(c, {
      publicationProgrammeeLe: LE_JOUR,
      programmeePar: "super",
      programmeeEmpreinte: await empreinteProgrammee(c as never),
    });
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(publier).not.toHaveBeenCalled();
    expect(alerte).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["le règlement", (c: Record<string, unknown>) => Object.assign(c, { reglement: "autre" })],
    [
      "un montant de niveau",
      () => Object.assign(etat.base.tables.paliers[1]!, { montantHtCents: 33300 }),
    ],
    ...Object.entries({
      niveau: "temps_fort",
      prixNetMinimumCents: 1,
      carenceJours: 0,
      dureeIndividuelleJours: 10,
      departAuPlusTotLe: new Date("2027-03-20"),
      entrantsDepuis: new Date("2027-03-02"),
      entrantsJusquAu: new Date("2027-03-02"),
      fenetreMois: 6,
      typeLigne: "presentes",
      plafondBeneficiaires: 1,
      produitsEligibles: ["autre"],
    }).map(
      ([k, v]) =>
        [k, (c: Record<string, unknown>) => Object.assign(c, { [k]: v })] as [
          string,
          (c: Record<string, unknown>) => unknown,
        ],
    ),
    [
      "la récompense d'un niveau",
      () => Object.assign(etat.base.tables.paliers[1]!, { typeRecompense: "voyage" }),
    ],
    [
      "le nom d'une récompense",
      () => Object.assign(etat.base.tables.paliers[1]!, { libelleRecompense: "autre" }),
    ],
  ])("si %s change après l'accord, rien n'est publié", async (_nom, casser) => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    casser(c);
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(publier).not.toHaveBeenCalled();
    expect(alerte).toHaveBeenCalledTimes(1);
  });

  it("le jour passé ne vaut plus accord ; une programmation annulée non plus", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    expect(await etapePublicationProgrammee(new Date("2027-02-21T12:00:00Z"))).toBe(0);
    expect(alerte).toHaveBeenCalledTimes(1);
    expect(await annulerProgrammation(c["id"] as string, "super")).toEqual({ ok: true });
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(publier).not.toHaveBeenCalled();
  });

  it("programmation refusée : sans accord, date passée, après le premier jour sans case", async () => {
    allumer();
    const c = await brouillon();
    const d = await demande(c);
    expect((await programmerPublication({ ...d, accord: " " })).ok).toBe(false);
    expect((await programmerPublication({ ...d, jour: "2027-02-01" })).ok).toBe(false);
    expect((await programmerPublication({ ...d, jour: "2027-03-05" })).ok).toBe(false);
    expect((await programmerPublication({ ...d, empreinte: "x" })).ok).toBe(false);
  });

  it("« déjà commencé » vient de l'accord enregistré, pas de la colonne seule", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    Object.assign(c, { programmeeDejaCommence: true });
    await etapePublicationProgrammee(LE_JOUR);
    expect(publier.mock.calls[0]![3]).toMatchObject({ confirmeDejaCommence: false });
  });

  it("programme à niveaux éteint : rien n'est publié (la page d'annulation n'existe plus)", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(publier).not.toHaveBeenCalled();
  });

  it.each([
    ["suspendu", (c: Record<string, unknown>) => Object.assign(c, { suspenduLe: new Date() })],
    ["compte désactivé", () => Object.assign(etat.base.tables.admins[0]!, { status: "suspended" })],
    ["compte sans le droit", () => Object.assign(etat.base.tables.admins[0]!, { role: "admin" })],
  ])("%s : rien n'est publié, l'équipe est alertée", async (_nom, casser) => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    casser(c);
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(publier).not.toHaveBeenCalled();
    expect(alerte).toHaveBeenCalledTimes(1);
  });

  it("minuit à Paris fait foi ; un réglage mal écrit n'allume rien", async () => {
    allumer();
    await programmerPublication(await demande(await brouillon()));
    expect(await etapePublicationProgrammee(new Date("2027-02-19T22:59:59Z"))).toBe(0);
    for (const v of ["TRUE", "1", " true", "oui", ""]) {
      vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", v);
      expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    }
    allumer();
    expect(await etapePublicationProgrammee(new Date("2027-02-19T23:00:00Z"))).toBe(1);
  });

  it("un conflit d'écriture est rejoué ; la page publique est rafraîchie", async () => {
    allumer();
    await programmerPublication(await demande(await brouillon()));
    publier.mockRejectedValueOnce(Object.assign(new Error("conflit"), { code: "P2034" }));
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(1);
    expect(alerte).not.toHaveBeenCalled();
    expect(rafraichir).toHaveBeenCalledTimes(1);
  });

  it("publié par un autre passage : pas d'alerte « rien n'est publié »", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    publier.mockImplementation(async () => {
      Object.assign(c, { statut: "publie" });
      return { ok: false, code: "pas_publiable", message: "Non." };
    });
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(alerte).not.toHaveBeenCalled();
  });

  it("publié par un autre passage, puis panne : pas d'alerte non plus", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    publier.mockImplementation(async () => {
      Object.assign(c, { statut: "publie" });
      throw new Error("panne");
    });
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(alerte).not.toHaveBeenCalled();
  });

  it("annulé au même instant : rien n'est publié, aucune alerte", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    publier.mockImplementation(async () => {
      Object.assign(c, { publicationProgrammeeLe: null });
      return { ok: false, code: "modifie", message: "Non." };
    });
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(alerte).not.toHaveBeenCalled();
  });

  it("annuel, niveaux allumés : se programme", async () => {
    allumer();
    const c = await brouillon();
    Object.assign(c, { niveau: "annuel" });
    expect(await programmerPublication(await demande(c))).toMatchObject({ ok: true });
  });

  it.each([
    ["demarrage", "ne dit pas la même chose"],
    ["cooptation", "ne peut pas encore"],
  ])(
    "🔴 %s, règles de ce type absentes ou réglage éteint : ne se programme pas",
    async (niveau, motif) => {
      allumer();
      const c = await brouillon();
      Object.assign(c, { niveau });
      const r = await programmerPublication(await demande(c));
      expect(r).toMatchObject({
        ok: false,
        message: expect.stringContaining(motif),
      });
      expect(c["publicationProgrammeeLe"]).toBeNull();
    },
  );

  it("prix minimum absent du serveur : ne se programme pas", async () => {
    allumer();
    const c = await brouillon();
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
    expect((await programmerPublication(await demande(c))).ok).toBe(false);
  });

  it.each([
    [
      "illisible",
      "Vous devez accepter le règlement du challenge.",
      "true",
      "d'une façon que l'outil",
    ],
    [
      "demandé, espace éteint",
      "Vous acceptez ce règlement dans votre espace avant le versement d'une prime.",
      "false",
      "l'espace ne permet pas encore",
    ],
  ])("accord %s : ne se programme pas", async (_, phrase, espace, raison) => {
    allumer();
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", espace);
    const c = await brouillon();
    c["reglement"] = phrase;
    expect(await programmerPublication(await demande(c))).toEqual({
      ok: false,
      message: expect.stringContaining(raison),
    });
  });

  it("le passage quotidien la lance, avant l'annonce", () => {
    const code = readFileSync("src/features/apporteurs-reseau/passage-quotidien.ts", "utf8");
    const ici = code.indexOf('["publication-programmee", async () => void (await etapePublication');
    expect(ici).toBeGreaterThan(0);
    expect(ici).toBeLessThan(code.indexOf('["annonce-challenge",'));
  });

  it("un refus de la publication est signalé, sans arrêter le passage", async () => {
    allumer();
    const c = await brouillon();
    await programmerPublication(await demande(c));
    publier.mockResolvedValue({ ok: false, code: "chevauche", message: "Recoupement." });
    expect(await etapePublicationProgrammee(LE_JOUR)).toBe(0);
    expect(alerte).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("Recoupement.") }),
    );
  });
});
