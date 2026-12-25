/**
 * @vitest-environment node
 * RGPD art. 15 : ce que le régime « appel » écrit sur le CLIENT (ses demandes et le journal des déclarations).
 * Jamais l'identité de l'apporteur, `saisi_par`, ni `controle_*`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ demandes: vi.fn(), journal: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: h.demandes },
    teamMemberDemandeAppel: { findMany: h.journal },
  },
}));

import { chiffrerParole } from "@/lib/chiffrer-parole";
import { exporterAppelsPour } from "../export-client";

const CLE = process.env["PII_ENCRYPTION_KEY"];
beforeEach(() => {
  vi.clearAllMocks();
  process.env["PII_ENCRYPTION_KEY"] = "cd".repeat(32);
});
afterEach(() => {
  if (CLE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE;
});

const DEMANDE = {
  id: "d1",
  submissionId: "s1",
  appelEtat: "essai",
  appelJusquAt: new Date("2026-12-20T10:00:00Z"),
  appelProlongations: 1,
  appelPrisAt: null,
};

const LIGNE = {
  demandeId: "d1",
  nature: "essai",
  faitAt: new Date("2026-12-18T09:00:00Z"),
  moyen: "telephone",
  suite: null,
  motifSansSuite: null,
  personneJointe: null,
  note: null,
  saisiPar: null,
};

describe("export client : régime « appel »", () => {
  it("lit ses demandes au régime appel par fiche, et les lignes du journal, déchiffrées", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([
      {
        demandeId: "d1",
        nature: "essai",
        faitAt: new Date("2026-12-18T09:00:00Z"),
        moyen: "telephone",
        suite: "rappel",
        motifSansSuite: null,
        personneJointe: chiffrerParole("Mme Durand"),
        note: chiffrerParole("à rappeler"),
        saisiPar: null,
      },
    ]);
    const r = await exporterAppelsPour(["s1"]);
    expect(h.demandes.mock.calls[0]![0].where).toEqual({
      submissionId: { in: ["s1"] },
      regime: "appel_v4",
    });
    expect(h.journal.mock.calls[0]![0].where).toEqual({ demandeId: { in: ["d1"] } });
    expect(r).toEqual([
      {
        submissionId: "s1",
        etat: "essai",
        jusquLe: DEMANDE.appelJusquAt,
        prolongations: 1,
        prisLe: null,
        elementsRetenus: 1,
        declarations: [
          {
            nature: "essai",
            faitLe: new Date("2026-12-18T09:00:00Z"),
            moyen: "telephone",
            suite: "rappel",
            motifSansSuite: null,
            personneJointeIndiquee: true,
            note: "à rappeler",
            elementRetenu: true,
          },
        ],
      },
    ]);
  });

  it("ne demande AUCUN champ sur l'apporteur, ni saisi_par, ni controle_*", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([]);
    await exporterAppelsPour(["s1"]);
    const select = JSON.stringify([
      h.demandes.mock.calls[0]![0].select,
      h.journal.mock.calls[0]![0].select,
    ]);
    for (const interdit of ["apporteur", "controle", "auteur", "certification"]) {
      expect(select).not.toContain(interdit);
    }
  });

  it("C3 : le texte de la personne jointe ne sort jamais (un tiers possible), seulement l'indication, et la ligne est signalée", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([
      { ...LIGNE, personneJointe: chiffrerParole("Mme Durand"), note: null },
      { ...LIGNE, personneJointe: null, note: null },
    ]);
    const [r] = await exporterAppelsPour(["s1"]);
    expect(JSON.stringify(r)).not.toContain("Durand");
    expect(r!.declarations.map((d) => d.personneJointeIndiquee)).toEqual([true, false]);
    expect(r!.declarations.map((d) => d.elementRetenu)).toEqual([true, false]);
    expect(r!.elementsRetenus).toBe(1);
  });

  it("C2 : la note d'une ligne saisie par l'équipe ne sort pas, la ligne est signalée ; celle de l'apporteur sort", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([
      { ...LIGNE, note: chiffrerParole("note interne"), saisiPar: "admin-1" },
      { ...LIGNE, note: chiffrerParole("note apporteur"), saisiPar: null },
    ]);
    const [r] = await exporterAppelsPour(["s1"]);
    const sortie = JSON.stringify(r);
    expect(sortie).not.toContain("note interne");
    expect(sortie).not.toContain("admin-1");
    expect(r!.declarations.map((d) => d.note)).toEqual([null, "note apporteur"]);
    expect(r!.declarations.map((d) => d.elementRetenu)).toEqual([true, false]);
    expect(r!.elementsRetenus).toBe(1);
  });

  it("aucun élément retenu : le compte est à zéro", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([{ ...LIGNE, note: null, personneJointe: null }]);
    const [r] = await exporterAppelsPour(["s1"]);
    expect(r!.elementsRetenus).toBe(0);
  });

  it("aucune fiche, aucune demande : aucune lecture du journal", async () => {
    expect(await exporterAppelsPour([])).toEqual([]);
    expect(h.demandes).not.toHaveBeenCalled();
    h.demandes.mockResolvedValue([]);
    expect(await exporterAppelsPour(["s1"])).toEqual([]);
    expect(h.journal).not.toHaveBeenCalled();
  });

  it("tables ou colonnes pas encore migrées (P2021, P2022) : liste vide ; autre panne : l'export échoue", async () => {
    for (const code of ["P2021", "P2022"]) {
      h.demandes.mockRejectedValueOnce(Object.assign(new Error("absente"), { code }));
      expect(await exporterAppelsPour(["s1"])).toEqual([]);
    }
    h.demandes.mockRejectedValueOnce(new Error("connexion perdue"));
    await expect(exporterAppelsPour(["s1"])).rejects.toThrow("connexion perdue");
  });

  it("la valeur réellement écrite (appel_v4) : la demande et son journal sont dans l'export", async () => {
    // Base simulée : le filtre `regime` est appliqué sur la valeur écrite, comme le ferait la base.
    const lignes = [{ ...DEMANDE, regime: "appel_v4" }];
    h.demandes.mockImplementation(async (args: { where: { regime: string } }) =>
      lignes.filter((l) => l.regime === args.where.regime),
    );
    h.journal.mockResolvedValue([LIGNE]);
    const r = await exporterAppelsPour(["s1"]);
    expect(r).toHaveLength(1);
    expect(r[0]!.submissionId).toBe("s1");
    expect(r[0]!.declarations).toHaveLength(1);
  });
});
