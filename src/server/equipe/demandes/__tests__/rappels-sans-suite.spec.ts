/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

import {
  derniereEcheanceRappel,
  JOURS_OUVRES_RAPPEL,
  LIMITE_RAPPELS,
  libelleRappelAnnonce,
  lireRappelsSansSuite,
  rappelDepasse,
} from "../rappels-sans-suite";

const T = (iso: string) => new Date(iso);

describe("rappels annoncés : jours ouvrés des demandes", () => {
  it("cinq jours ouvrés, semaine ordinaire : annoncé un jeudi, dernier jour le jeudi suivant", () => {
    expect(JOURS_OUVRES_RAPPEL).toBe(5);
    expect(derniereEcheanceRappel(T("2026-11-19T10:00:00Z"))).toBe("2026-11-26");
  });

  it("le jour accordé n'est pas dépassé ; le lendemain l'est", () => {
    const annonce = T("2026-11-19T10:00:00Z");
    expect(rappelDepasse(annonce, T("2026-11-26T21:00:00Z"))).toBe(false);
    expect(rappelDepasse(annonce, T("2026-11-27T08:00:00Z"))).toBe(true);
  });

  it("jour férié (Ascension) : il ne compte pas", () => {
    // Lundi 3 mai 2027 ; jeudi 6 mai est férié : mardi, mercredi, vendredi, lundi, mardi.
    expect(derniereEcheanceRappel(T("2027-05-03T10:00:00Z"))).toBe("2027-05-11");
  });

  it("Noël : le 25 décembre et le week-end ne comptent pas", () => {
    // Vendredi 18 décembre 2026 : 21, 22, 23, 24, puis le 25 est férié, week-end, lundi 28.
    expect(derniereEcheanceRappel(T("2026-12-18T10:00:00Z"))).toBe("2026-12-28");
  });

  it("lundi de Pentecôte : travaillé pour les demandes (il compte)", () => {
    // Vendredi 14 mai 2027 : le lundi 17 mai (Pentecôte) compte comme premier jour ouvré.
    expect(derniereEcheanceRappel(T("2027-05-14T10:00:00Z"))).toBe("2027-05-21");
  });

  it("le jour de Paris décide, pas celui de l'horloge UTC", () => {
    // 23 h 30 UTC un jeudi = déjà vendredi à Paris : le décompte part du vendredi.
    expect(derniereEcheanceRappel(T("2026-11-19T23:30:00Z"))).toBe("2026-11-27");
  });

  it("rappel annoncé un dimanche : le décompte part du jour ouvré suivant", () => {
    expect(derniereEcheanceRappel(T("2026-11-22T10:00:00Z"))).toBe("2026-11-27");
  });
});

describe("lecture des rappels sans suite", () => {
  const ligne = (id: string, jours: number) => ({
    demande_id: id,
    company_name: `Entreprise ${id}`,
    contact_name: null,
    contact_email: null,
    suite_at: new Date(T("2026-11-02T10:00:00Z").getTime() + jours * 86_400_000),
  });
  const fausseDb = (rows: unknown[]) => {
    const requete = vi.fn(async (_q: { sql: string; values: unknown[] }) => rows);
    return { db: { $queryRaw: requete as never }, requete };
  };

  it("garde les rappels dont le délai est dépassé, plus ancien d'abord, sans total ni apporteur", async () => {
    const { db } = fausseDb([ligne("a", 0), ligne("b", 1), ligne("c", 40)]);
    // Le 3 décembre : « c » (12 décembre) n'est pas échu, « a » et « b » le sont.
    const r = await lireRappelsSansSuite(T("2026-12-03T10:00:00Z"), { db });
    expect(r.lignes.map((l) => l.demandeId)).toEqual(["a", "b"]);
    expect(r.plus).toBe(false);
    expect(Object.keys(r).sort()).toEqual(["ecarteesCommeTest", "lignes", "plus"]);
    expect(Object.keys(r.lignes[0]!).sort()).toEqual([
      "demandeId",
      "entreprise",
      "rappelAnnonceLe",
      "testProbable",
    ]);
  });

  it("la limite coupe et le dit ; la valeur par défaut est bornée", async () => {
    const lignes = Array.from({ length: LIMITE_RAPPELS + 5 }, (_, i) => ligne(`d${i}`, 0));
    const { db } = fausseDb(lignes);
    const r = await lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db });
    expect(r.lignes).toHaveLength(LIMITE_RAPPELS);
    expect(r.plus).toBe(true);
    expect(LIMITE_RAPPELS).toBeLessThanOrEqual(50);
  });

  it("entreprise sans nom : libellé neutre ; le libellé de rappel est une date en mots", async () => {
    const { db } = fausseDb([{ ...ligne("a", 0), company_name: "  " }]);
    const r = await lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db });
    expect(r.lignes[0]!.entreprise).toBe("Entreprise non indiquée");
    expect(libelleRappelAnnonce(r.lignes[0]!)).toBe("Rappel annoncé pour le 2 novembre");
  });

  it("la requête est en lecture seule et pose les exclusions : reprise, ligne postérieure, régime, effacement", async () => {
    const { db, requete } = fausseDb([]);
    await lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db });
    const sql = String(requete.mock.calls[0]![0].sql);
    expect(sql).toMatch(/^\s*WITH/);
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
    expect(sql).toContain("DISTINCT ON (a.demande_id)");
    expect(sql).toContain("a.declare_at DESC");
    expect(sql).toContain("d.reprise_at IS NULL");
    expect(sql).toContain("d.regime = 'appel_v4'");
    expect(sql).toContain("d.appel_contact_id IS NOT NULL");
    expect(sql).toContain("e.suite = 'rappel'");
    expect(sql).toContain("'effacement'");
    expect(sql).toContain("d.issue = 'en_cours'");
    expect(sql).toContain("d.campagne_exclue_at IS NULL");
    expect(sql).toMatch(/x\.suite = 'opposition'/);
    // La CTE est restreinte aux candidates AVANT le DISTINCT ON.
    expect(sql).toMatch(/WHERE a\.demande_id IN \(\s*SELECT id FROM team_member_demandes/);
    expect(sql.indexOf("reprise_at IS NULL")).toBeLessThan(sql.indexOf("DISTINCT ON") + 400);
    expect(sql).toContain("ORDER BY e.suite_at ASC");
    expect(sql).toMatch(/LIMIT/);
    expect(sql).not.toMatch(/apporteur/i);
  });

  describe("demandes d'essai (nom et e-mail lus, jamais rendus)", () => {
    const essai = (id: string) => ({
      ...ligne(id, 0),
      contact_name: "Test Essai",
      contact_email: null,
    });

    it("écartées par défaut, leur nombre est rendu", async () => {
      const { db } = fausseDb([ligne("a", 0), essai("t1"), essai("t2")]);
      const r = await lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db });
      expect(r.lignes.map((l) => l.demandeId)).toEqual(["a"]);
      expect(r.ecarteesCommeTest).toBe(2);
      expect(r.lignes[0]!.testProbable).toBe(false);
    });

    it("avec tests: true, listées et étiquetées", async () => {
      const { db } = fausseDb([ligne("a", 0), essai("t1")]);
      const r = await lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db, tests: true });
      expect(r.lignes.map((l) => [l.demandeId, l.testProbable])).toEqual([
        ["a", false],
        ["t1", true],
      ]);
      expect(r.ecarteesCommeTest).toBe(0);
      expect(JSON.stringify(r)).not.toMatch(/Essai|contact_|contactName|contactEmail/);
    });

    it("la requête lit nom et e-mail", async () => {
      const { db, requete } = fausseDb([]);
      await lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db });
      const sql = String(requete.mock.calls[0]![0].sql);
      expect(sql).toContain("s.contact_name");
      expect(sql).toContain("s.contact_email");
    });
  });

  it("une panne de lecture remonte (la page le dit, jamais une liste partielle)", async () => {
    const db = {
      $queryRaw: (async () => {
        throw new Error("panne");
      }) as never,
    };
    await expect(lireRappelsSansSuite(T("2027-03-01T10:00:00Z"), { db })).rejects.toThrow("panne");
  });
});
