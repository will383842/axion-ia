// Lot 5-D3 : importer, exporter, dupliquer et programmer un calendrier. Montants INVENTÉS.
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

import {
  dupliquerAnnee,
  dupliquerChallenge,
  decalerDeMois,
  exporterCalendrier,
} from "../challenge-duplication";
import { importerCalendrier, simulerImportCalendrier } from "../challenge-import";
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
    plafondAnnuelCents: null,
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
    },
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
    f.reglement =
      "Niveaux.\n- À partir de 3 Journées : 111 € HT en tout.\n- À partir de 7 Journées : 222 € HT en tout.";
    expect(etats(await simulerImportCalendrier(fichier(f)))).toEqual({ A: "a_creer" });
    f.reglement = "Niveaux.\n- À partir de 3 Journées : 111 € HT en tout.";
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
          {},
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

  it("un fichier illisible est refusé en entier", async () => {
    expect((await importerCalendrier("pas du json", "admin")).ok).toBe(false);
    expect((await importerCalendrier("{}", "admin")).ok).toBe(false);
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
    expect(l?.[0]).toMatchObject({ etat: "cree", titre: "Essai de avril 2027" });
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

  it("un dernier jour de mois reste un dernier jour de mois", () => {
    expect(decalerDeMois("2027-02-28", 12)).toBe("2028-02-29");
    expect(decalerDeMois("2027-01-31", 1)).toBe("2027-02-28");
  });
});

describe("publication programmée (R06)", () => {
  const allumer = () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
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
