// Les règles de la prise en charge Société (art. 3.5) : 60 jours, rendez-vous pris pendant les
// 60 jours, protection de six mois, prolongation unique, échéance quotidienne.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../occupation", () => ({
  perimetreOccupe: vi.fn(async () => false),
  perimetreOccupeParPresentation: vi.fn(async () => false),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { perimetreOccupeParPresentation } from "../occupation";
import { finDeProtectionRendezVous, finReservation } from "../regle-attribution";
import {
  lirePrisesEnChargeEnCours,
  noterRendezVousPriseEnCharge,
  passerPrisesEnCharge,
  prendreEnCharge,
} from "../prise-en-charge-societe";
import { finDuNiemeJourParis } from "../regles";
import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

const MAINT = D("2026-11-01T10:00:00Z");
const bilan = () => ({ erreurs: 0 }) as { erreurs: number } & Record<string, number>;

describe("prise-en-charge-societe — 60 jours", () => {
  it("prendreEnCharge réserve l'entreprise 60 jours à compter de l'enregistrement", async () => {
    const { etat, db } = creerFauxPrisesEnCharge();
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", "motif", MAINT, db);
    expect(r).toEqual({ ok: true, id: "PEC1" });
    const l = etat.prises[0]!;
    expect(l.enregistreeAt).toEqual(MAINT);
    expect((l.reserveeJusquAt as Date).toISOString()).toBe(finReservation(MAINT).toISOString());
    expect(l.siret).toBe("12345678200017");
    expect(l.parId).toBe("ADMIN");
    expect(l.motif).toBe("motif");
  });

  it("la date de fin est bien la fin du 60e jour, heure de Paris", () => {
    // Le jour de l'enregistrement est le jour 1 : le 1er novembre, 60 jours → 30 décembre inclus.
    expect(finReservation(D("2026-11-01T10:00:00Z")).toISOString()).toBe(
      "2026-12-30T22:59:59.999Z",
    );
  });
});

describe("prise-en-charge-societe — validation par le rendez-vous", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");

  it("un rendez-vous pris pendant les 60 jours et tenu valide : protection de six mois depuis la tenue", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt) })],
    });
    const prisAt = D("2026-11-20T10:00:00Z");
    const tenuAt = D("2026-12-15T10:00:00Z");
    const r = await noterRendezVousPriseEnCharge(
      "a",
      tenuAt,
      prisAt,
      D("2026-12-20T10:00:00Z"),
      db,
    );
    expect(r).toEqual({ ok: true });
    const l = etat.prises[0]!;
    expect(l.rendezVousAt).toEqual(tenuAt);
    expect((l.protegeeJusquAt as Date).toISOString()).toBe(
      finDeProtectionRendezVous(tenuAt).toISOString(),
    );
  });

  it("un rendez-vous pris APRÈS les 60 jours ne valide pas", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt) })],
    });
    const prisAt = D("2027-01-05T10:00:00Z");
    const tenuAt = D("2027-01-10T10:00:00Z");
    const r = await noterRendezVousPriseEnCharge("a", tenuAt, prisAt, tenuAt, db);
    expect(r).toEqual({ ok: false, motif: "pris_apres_reservation" });
  });

  it("un rendez-vous pris AVANT l'enregistrement ne valide pas", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt) })],
    });
    const r = await noterRendezVousPriseEnCharge(
      "a",
      D("2026-11-15T10:00:00Z"),
      D("2026-10-20T10:00:00Z"),
      D("2026-11-16T10:00:00Z"),
      db,
    );
    expect(r).toEqual({ ok: false, motif: "pris_avant_saisie" });
  });

  it("une prise en charge déjà échue ou déjà protégée ne se valide pas", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "echue",
          enregistreeAt,
          reserveeJusquAt: finReservation(enregistreeAt),
          echueAt: D("2026-12-31T10:00:00Z"),
        }),
        prise({
          id: "protegee",
          enregistreeAt,
          reserveeJusquAt: finReservation(enregistreeAt),
          protegeeJusquAt: D("2027-03-01T10:00:00Z"),
        }),
      ],
    });
    await expect(
      noterRendezVousPriseEnCharge(
        "echue",
        D("2026-12-20T10:00:00Z"),
        D("2026-11-20T10:00:00Z"),
        D("2026-12-21T10:00:00Z"),
        db,
      ),
    ).resolves.toEqual({ ok: false, motif: "echue" });
    await expect(
      noterRendezVousPriseEnCharge(
        "protegee",
        D("2026-12-20T10:00:00Z"),
        D("2026-11-20T10:00:00Z"),
        D("2026-12-21T10:00:00Z"),
        db,
      ),
    ).resolves.toEqual({ ok: false, motif: "deja_protegee" });
  });
});

describe("prise-en-charge-societe — prolongation unique", () => {
  it("une protection arrivée à terme se prolonge une seule fois, de trois mois", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "a",
          protegeeJusquAt: D("2026-12-30T22:59:59.999Z"),
          prolongeeAt: null,
        }),
      ],
    });
    const b = bilan();
    const lireFaits = vi.fn(async () => ({
      devisEnCours: true,
      dernierEchangeAt: null,
      financementEnCours: false,
    }));
    await passerPrisesEnCharge(D("2026-12-31T10:00:00Z"), b, db, lireFaits);
    expect(b.prisesEnChargeProlongees).toBe(1);
    const l = etat.prises[0]!;
    expect(l.prolongeeAt).toEqual(D("2026-12-31T10:00:00Z"));
    expect((l.protegeeJusquAt as Date).toISOString()).toBe("2027-03-30T22:59:59.999Z");

    // Au terme suivant, elle est déjà prolongée : aucune nouvelle prolongation, faits non relus.
    await passerPrisesEnCharge(D("2027-03-31T10:00:00Z"), b, db, lireFaits);
    expect(b.prisesEnChargeProlongees).toBe(1);
    expect(lireFaits).toHaveBeenCalledTimes(1);
  });

  it("🔴 pas de prolongation si un apporteur retient désormais le périmètre : la protection se termine", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        prise({ id: "a", protegeeJusquAt: D("2026-12-30T22:59:59.999Z"), prolongeeAt: null }),
      ],
    });
    vi.mocked(perimetreOccupeParPresentation).mockResolvedValueOnce(true);
    const b = bilan();
    const lireFaits = vi.fn(async () => ({
      devisEnCours: true,
      dernierEchangeAt: null,
      financementEnCours: false,
    }));
    await passerPrisesEnCharge(D("2026-12-31T10:00:00Z"), b, db, lireFaits);
    expect(b.prisesEnChargeProlongees ?? 0).toBe(0);
    expect(b.prisesEnChargeTerminees).toBe(1);
    expect(etat.prises[0]!.prolongeeAt).toBeNull();
    expect(etat.prises[0]!.termineeAt).toEqual(D("2026-12-31T10:00:00Z"));
  });

  it("art. 3.5 : seules les déclarations REÇUES AVANT la prise en charge peuvent empêcher sa prolongation", async () => {
    const enregistreeAt = D("2026-11-01T10:00:00Z");
    const { db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "a",
          enregistreeAt,
          protegeeJusquAt: D("2026-12-30T22:59:59.999Z"),
          prolongeeAt: null,
        }),
      ],
    });
    vi.mocked(perimetreOccupeParPresentation).mockClear();
    await passerPrisesEnCharge(D("2026-12-31T10:00:00Z"), bilan(), db, async () => ({
      devisEnCours: true,
      dernierEchangeAt: null,
      financementEnCours: false,
    }));
    expect(vi.mocked(perimetreOccupeParPresentation).mock.calls[0]![3]).toEqual({
      recuesAvant: enregistreeAt,
    });
  });

  it("une protection non prolongée est marquée terminée, jamais réévaluée", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "a",
          protegeeJusquAt: D("2026-12-30T22:59:59.999Z"),
          prolongeeAt: null,
        }),
      ],
    });
    const b = bilan();
    const lireFaits = vi.fn(async () => ({
      devisEnCours: false,
      dernierEchangeAt: null,
      financementEnCours: false,
    }));
    await passerPrisesEnCharge(D("2026-12-31T10:00:00Z"), b, db, lireFaits);
    expect(b.prisesEnChargeTerminees).toBe(1);
    expect(etat.prises[0]!.termineeAt).toEqual(D("2026-12-31T10:00:00Z"));

    // Un fait qui survient APRÈS le terme ne doit plus la prolonger : la ligne est terminée.
    lireFaits.mockResolvedValue({
      devisEnCours: true,
      dernierEchangeAt: null,
      financementEnCours: false,
    });
    await passerPrisesEnCharge(D("2027-01-01T10:00:00Z"), b, db, lireFaits);
    expect(b.prisesEnChargeTerminees).toBe(1);
    expect(lireFaits).toHaveBeenCalledTimes(1);
  });
});

describe("prise-en-charge-societe — échéance quotidienne", () => {
  it("une prise en charge non validée au terme devient échue (puis 30 jours de repos)", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "a",
          reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
          protegeeJusquAt: null,
          echueAt: null,
        }),
      ],
    });
    const b = bilan();
    await passerPrisesEnCharge(D("2026-12-31T10:00:00Z"), b, db);
    expect(b.prisesEnChargeEchues).toBe(1);
    expect(etat.prises[0]!.echueAt).toEqual(D("2026-12-31T10:00:00Z"));
  });

  it("au terme exact, la prise en charge n'est pas encore échue (borne stricte)", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "a",
          reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
          protegeeJusquAt: null,
          echueAt: null,
        }),
      ],
    });
    const b = bilan();
    // Le 60e jour est inclusif : à l'instant même du terme, rien n'est encore échu.
    await passerPrisesEnCharge(D("2026-12-30T22:59:59.999Z"), b, db);
    expect(b.prisesEnChargeEchues).toBeUndefined();
    expect(etat.prises[0]!.echueAt).toBeNull();
  });
});

describe("prise-en-charge-societe — rendez-vous pris, pas encore tenu", () => {
  it("une ligne dont le rendez-vous a été PRIS pendant les 60 jours n'est pas déclarée échue", async () => {
    const enregistreeAt = D("2026-11-01T10:00:00Z");
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "attend",
          enregistreeAt,
          reserveeJusquAt: finReservation(enregistreeAt),
          rendezVousPrisAt: D("2026-12-20T10:00:00Z"),
        }),
        prise({
          id: "sans",
          enregistreeAt,
          reserveeJusquAt: finReservation(enregistreeAt),
        }),
        prise({
          id: "pris-hors-fenetre",
          enregistreeAt,
          reserveeJusquAt: finReservation(enregistreeAt),
          rendezVousPrisAt: D("2026-12-31T10:00:00Z"),
        }),
      ],
    });
    const b = bilan();
    await passerPrisesEnCharge(D("2027-01-05T10:00:00Z"), b, db);
    expect(b.prisesEnChargeEchues).toBe(2);
    expect(etat.prises.find((l) => l.id === "attend")!.echueAt).toBeNull();
    expect(etat.prises.find((l) => l.id === "sans")!.echueAt).not.toBeNull();
    expect(etat.prises.find((l) => l.id === "pris-hors-fenetre")!.echueAt).not.toBeNull();
  });
});

describe("prise-en-charge-societe — verrou par SIREN", () => {
  it("prendreEnCharge s'exécute dans une transaction qui prend le verrou advisory du SIREN AVANT d'écrire", async () => {
    const { etat, db } = creerFauxPrisesEnCharge();
    await prendreEnCharge("123456782", null, "ADMIN", null, MAINT, db);
    expect(etat.ordre[0]).toBe("transaction");
    expect(etat.ordre[1]).toMatch(
      /pg_advisory_xact_lock\(hashtext\(\?\)\):apporteurs-siren:123456782$/,
    );
    expect(etat.ordre[2]).toBe("create");
  });
});

describe("prise-en-charge-societe — lecture console", () => {
  it("les prises en charge échues encore dans leurs 30 jours de repos restent listées, avec la fin du repos", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [
        prise({ id: "vivante" }),
        prise({ id: "repos", echueAt: D("2026-12-31T10:00:00Z") }),
        prise({ id: "repos-fini", echueAt: D("2026-10-01T10:00:00Z") }),
      ],
    });
    const ls = await lirePrisesEnChargeEnCours(D("2027-01-10T10:00:00Z"), db);
    expect(ls.map((l) => l.id).sort()).toEqual(["repos", "vivante"]);
    const repos = ls.find((l) => l.id === "repos")!;
    expect(repos.reposJusquAt?.toISOString()).toBe(
      finDuNiemeJourParis(D("2026-12-31T10:00:00Z"), 30).toISOString(),
    );
    expect(ls.find((l) => l.id === "vivante")!.reposJusquAt).toBeNull();
  });
});
