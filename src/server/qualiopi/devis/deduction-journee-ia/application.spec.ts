/** Branchement de la déduction : enregistrement, révision, signature (tx simulée, règle réelle). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import type { OffreDevisV1 } from "../offre-devis";
import type { JourneeCandidate } from "./regle";

const h = vi.hoisted(() => ({ journees: [] as unknown[] }));
vi.mock("./sources", () => ({ journeesDuClient: vi.fn(async () => h.journees) }));

import {
  DeductionRefusee,
  enregistrerDeductionDuDevis,
  marquerDeductionAcquise,
  reporterDeductionALaRevision,
  retirerLigneDeduction,
  SEUIL_DEDUCTION_CENTS,
  verifierDeductionALaSignature,
  type ParamsEnregistrement,
} from "./application";

const PRIX = Math.round((JOURNEE_IA_TIER.priceFlat ?? 0) * 100);
const JOURNEE_ID = "11111111-1111-4111-8111-111111111111";
const journee = (extra: Partial<JourneeCandidate> = {}): JourneeCandidate => ({
  journeeDevisId: JOURNEE_ID,
  numero: "AXI-DEV-2026-041",
  dateJournee: "2026-11-14",
  origineDate: "mission",
  realisee: true,
  prixHtCents: PRIX,
  remboursee: false,
  dejaDeduite: null,
  ...extra,
});
const LIBELLE = "Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7";
const mep = (prix = SEUIL_DEDUCTION_CENTS + 100_000) => ({
  designation: "Automatisation",
  quantite: 1,
  prixUnitaireHtCents: prix,
});

function fauxTx(
  opts: {
    anciennes?: Array<Record<string, unknown>>;
    findFirst?: Record<string, unknown> | null;
    updateManyCount?: number;
    updateManyErreur?: unknown;
  } = {},
) {
  const creees: Array<Record<string, unknown>> = [];
  const majs: Array<{ where: unknown; data: Record<string, unknown> }> = [];
  const devisMaj: Array<Record<string, unknown>> = [];
  const tx = {
    deductionJourneeIa: {
      findMany: vi.fn(async () => opts.anciennes ?? []),
      findFirst: vi.fn(async () => opts.findFirst ?? null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        creees.push(data);
        return { id: "nouvelle" };
      }),
      updateMany: vi.fn(async (a: { where: unknown; data: Record<string, unknown> }) => {
        if (opts.updateManyErreur) throw opts.updateManyErreur;
        majs.push(a);
        return { count: opts.updateManyCount ?? 1 };
      }),
      update: vi.fn(async (a: { where: unknown; data: Record<string, unknown> }) => {
        majs.push(a);
        return {};
      }),
    },
    devis: {
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        devisMaj.push(data);
        return {};
      }),
    },
  };
  return { tx: tx as never, creees, majs, devisMaj };
}

const params = (extra: Partial<ParamsEnregistrement> = {}): ParamsEnregistrement => ({
  devisId: "d1",
  clientId: "c1",
  activite: "implementation",
  journeeIa: false,
  lignes: [mep()],
  offre: null,
  replacesDevisId: null,
  demande: { journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX, motif: null },
  aujourdhuiParis: "2026-12-09",
  interrupteurActif: true,
  creePar: "u1",
  ...extra,
});

beforeEach(() => {
  h.journees = [journee()];
});

describe("enregistrerDeductionDuDevis", () => {
  it("montant proposé : ligne `proposee`, date limite J + délai, sans motif", async () => {
    const f = fauxTx();
    const r = await enregistrerDeductionDuDevis(f.tx, params());
    expect(r).toMatchObject({ geste: "proposee", montantRetenuCents: PRIX });
    expect(f.creees[0]).toMatchObject({
      devisId: "d1",
      journeeDevisId: JOURNEE_ID,
      montantProposeCents: PRIX,
      montantRetenuCents: PRIX,
      statut: "proposee",
      motif: null,
      origineDate: "mission",
    });
    expect((f.creees[0]?.["dateLimite"] as Date).toISOString().slice(0, 10)).toBe("2027-01-13");
  });
  it("montant `null` : celui de la règle (devis à formules)", async () => {
    const f = fauxTx();
    const r = await enregistrerDeductionDuDevis(
      f.tx,
      params({ demande: { journeeDevisId: JOURNEE_ID, montantRetenuCents: null, motif: null } }),
    );
    expect(r?.montantRetenuCents).toBe(PRIX);
  });
  it("interrupteur éteint : refusé", async () => {
    const f = fauxTx();
    await expect(
      enregistrerDeductionDuDevis(f.tx, params({ interrupteurActif: false })),
    ).rejects.toMatchObject({
      code: "interrupteur_eteint",
    });
  });
  it("interrupteur éteint mais ligne déjà là : le geste de modification reste permis", async () => {
    const f = fauxTx({ anciennes: [{ id: "a", journeeDevisId: JOURNEE_ID, motif: null }] });
    await expect(
      enregistrerDeductionDuDevis(f.tx, params({ interrupteurActif: false })),
    ).resolves.toBeTruthy();
  });
  it("montant modifié sans motif : refusé ; avec motif : `modifiee`", async () => {
    const f = fauxTx();
    const demande = { journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX - 10_000, motif: null };
    await expect(enregistrerDeductionDuDevis(f.tx, params({ demande }))).rejects.toMatchObject({
      code: "motif_requis",
    });
    const g = fauxTx();
    const r = await enregistrerDeductionDuDevis(
      g.tx,
      params({ demande: { ...demande, motif: "Geste commercial validé" } }),
    );
    expect(r?.geste).toBe("modifiee");
    expect(g.creees[0]).toMatchObject({
      montantProposeCents: PRIX,
      montantRetenuCents: PRIX - 10_000,
    });
  });
  it("jamais au-dessus du prix de mise en place", async () => {
    const f = fauxTx();
    const demande = {
      journeeDevisId: JOURNEE_ID,
      montantRetenuCents: SEUIL_DEDUCTION_CENTS * 10,
      motif: "Motif suffisant",
    };
    await expect(enregistrerDeductionDuDevis(f.tx, params({ demande }))).rejects.toBeInstanceOf(
      DeductionRefusee,
    );
  });
  it("le geste rendu à l'audit porte le montant proposé, le motif et le forçage", async () => {
    const f = fauxTx();
    const r = await enregistrerDeductionDuDevis(
      f.tx,
      params({
        demande: {
          journeeDevisId: JOURNEE_ID,
          montantRetenuCents: 100_000,
          motif: "Geste commercial",
        },
      }),
    );
    expect(r).toMatchObject({
      geste: "modifiee",
      montantRetenuCents: 100_000,
      montantProposeCents: PRIX,
      motif: "Geste commercial",
      forcee: false,
    });
  });
  it("sous le seuil : refusé sans motif, forcé avec motif (le délai de 60 jours est conservé)", async () => {
    const lignes = [mep(SEUIL_DEDUCTION_CENTS - 1)];
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ lignes })),
    ).rejects.toMatchObject({ code: "motif_requis" });
    const f = fauxTx();
    const demande = {
      journeeDevisId: JOURNEE_ID,
      montantRetenuCents: PRIX,
      motif: "Projet recommandé dans le rapport",
    };
    const r = await enregistrerDeductionDuDevis(f.tx, params({ lignes, demande }));
    expect(r?.geste).toBe("modifiee");
    // Forcer le SEUIL ne lève pas le délai de l'art. 47.7 : J + 60 reste la date limite.
    expect(f.creees[0]?.dateLimite).toEqual(new Date("2027-01-13T00:00:00.000Z"));
  });
  it("forcer le seuil à J+10 : signer à J+300 est refusé (le délai survit au forçage)", async () => {
    const f = fauxTx();
    await enregistrerDeductionDuDevis(
      f.tx,
      params({
        lignes: [mep(SEUIL_DEDUCTION_CENTS - 1)],
        demande: {
          journeeDevisId: JOURNEE_ID,
          montantRetenuCents: PRIX,
          motif: "Projet recommandé",
        },
      }),
    );
    const dateLimite = f.creees[0]?.dateLimite as Date;
    const g = fauxTx({
      findFirst: {
        id: "l1",
        journeeDevisId: JOURNEE_ID,
        montantRetenuCents: PRIX,
        conditionnelle: false,
        dateLimite,
      },
    });
    await expect(
      verifierDeductionALaSignature(g.tx, {
        devisId: "d1",
        clientId: "c1",
        lignes: [mep(), { ...mep(), type: "deduction_journee_ia", journeeDevisId: JOURNEE_ID }],
        offre: null,
        aujourdhuiParis: "2027-09-05",
      }),
    ).rejects.toMatchObject({ code: "delai_depasse" });
  });
  it("forcer le DÉLAI lève la date limite (décision tracée par le motif)", async () => {
    h.journees = [journee({ dateJournee: "2026-09-01" })];
    const f = fauxTx();
    await enregistrerDeductionDuDevis(
      f.tx,
      params({
        demande: {
          journeeDevisId: JOURNEE_ID,
          montantRetenuCents: PRIX,
          motif: "Prolongation Williams",
        },
      }),
    );
    expect(f.creees[0]).toMatchObject({ dateLimite: null, statut: "modifiee" });
  });
  it("date inconnue : jamais remplacée par la date du jour, la date saisie est exigée", async () => {
    h.journees = [journee({ dateJournee: null, origineDate: null })];
    const demande = {
      journeeDevisId: JOURNEE_ID,
      montantRetenuCents: PRIX,
      motif: "Journée tenue le 14/11",
    };
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ demande })),
    ).rejects.toMatchObject({ code: "date_requise" });
    const f = fauxTx();
    await enregistrerDeductionDuDevis(
      f.tx,
      params({ demande: { ...demande, dateJourneeSaisie: "2026-11-14" } }),
    );
    expect(f.creees[0]).toMatchObject({ origineDate: "saisie" });
    expect(f.creees[0]?.dateJournee).toEqual(new Date("2026-11-14T00:00:00.000Z"));
  });
  it("date saisie dans le futur : refusée (journée non tenue)", async () => {
    h.journees = [journee({ dateJournee: null, origineDate: null })];
    await expect(
      enregistrerDeductionDuDevis(
        fauxTx().tx,
        params({
          demande: {
            journeeDevisId: JOURNEE_ID,
            montantRetenuCents: PRIX,
            motif: "Journée à venir",
            dateJourneeSaisie: "2027-01-05",
          },
        }),
      ),
    ).rejects.toMatchObject({ code: "journee_non_realisee" });
  });
  it("abonnement mal libellé : la déduction ne dépasse pas la mise en place", async () => {
    const lignes = [
      mep(SEUIL_DEDUCTION_CENTS),
      { designation: "Accès à l'outil, 12 mois", quantite: 1, prixUnitaireHtCents: 360_000 },
    ];
    const f = fauxTx();
    await expect(
      enregistrerDeductionDuDevis(
        f.tx,
        params({
          lignes,
          demande: {
            journeeDevisId: JOURNEE_ID,
            montantRetenuCents: SEUIL_DEDUCTION_CENTS + 1,
            motif: null,
          },
        }),
      ),
    ).rejects.toMatchObject({ code: "ligne_incoherente" });
  });
  it("interrupteur éteint et ligne retirée du brouillon : la trace est close sans motif demandé", async () => {
    const f = fauxTx({ anciennes: [{ id: "a1", journeeDevisId: JOURNEE_ID, motif: null }] });
    await expect(
      enregistrerDeductionDuDevis(f.tx, params({ demande: null, interrupteurActif: false })),
    ).resolves.toBeNull();
    expect(f.majs[0]?.data).toMatchObject({ statut: "retiree", montantRetenuCents: 0 });
  });
  it("délai dépassé : refusé sans motif ; forcé avec motif", async () => {
    h.journees = [journee({ dateJournee: "2026-09-01" })];
    await expect(enregistrerDeductionDuDevis(fauxTx().tx, params())).rejects.toMatchObject({
      code: "motif_requis",
    });
    const demande = {
      journeeDevisId: JOURNEE_ID,
      montantRetenuCents: PRIX,
      motif: "Prolongation accordée par Williams",
    };
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ demande })),
    ).resolves.toBeTruthy();
  });
  it.each([
    ["remboursée", { remboursee: true }, "journee_remboursee"],
    ["déjà déduite", { dejaDeduite: { devisId: "autre", numero: "AXI-DEV-X" } }, "deja_deduite"],
    ["non tenue", { realisee: false }, "journee_non_realisee"],
  ] as const)("journée %s : jamais forçable", async (_n, extra, code) => {
    h.journees = [journee(extra)];
    const demande = {
      journeeDevisId: JOURNEE_ID,
      montantRetenuCents: PRIX,
      motif: "Motif suffisant ici",
    };
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ demande })),
    ).rejects.toMatchObject({ code });
  });
  it("formation et devis Journée IA : jamais", async () => {
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ activite: "formation" })),
    ).rejects.toMatchObject({ code: "formation" });
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ journeeIa: true })),
    ).rejects.toMatchObject({ code: "devis_journee_ia" });
  });
  it("journée inconnue du client : refusée", async () => {
    h.journees = [];
    await expect(enregistrerDeductionDuDevis(fauxTx().tx, params())).rejects.toMatchObject({
      code: "aucune_journee",
    });
  });
  it("l'ancienne ligne passe `remplacee` et est archivée (jamais supprimée)", async () => {
    const f = fauxTx({ anciennes: [{ id: "a", journeeDevisId: JOURNEE_ID, motif: null }] });
    await enregistrerDeductionDuDevis(f.tx, params());
    expect(f.majs[0]?.data).toMatchObject({ statut: "remplacee" });
    expect(f.majs[0]?.data["archiveLe"]).toBeInstanceOf(Date);
  });
  it("retrait : motif obligatoire, ligne `retiree` à 0, rien de supprimé", async () => {
    const f = fauxTx({ anciennes: [{ id: "a", journeeDevisId: JOURNEE_ID, motif: null }] });
    await expect(
      enregistrerDeductionDuDevis(f.tx, params({ demande: null })),
    ).rejects.toMatchObject({ code: "motif_requis" });
    const g = fauxTx({ anciennes: [{ id: "a", journeeDevisId: JOURNEE_ID, motif: null }] });
    await enregistrerDeductionDuDevis(
      g.tx,
      params({ demande: null, motifRetrait: "Le client renonce à la déduction" }),
    );
    expect(g.majs[0]?.data).toMatchObject({ statut: "retiree", montantRetenuCents: 0 });
  });
  it("aucune demande et aucune ligne : rien à faire", async () => {
    expect(await enregistrerDeductionDuDevis(fauxTx().tx, params({ demande: null }))).toBeNull();
  });
  it("lignes incohérentes (deux déductions) : refusées", async () => {
    const d = {
      designation: "D",
      quantite: 1,
      prixUnitaireHtCents: -1000,
      type: "deduction_journee_ia" as const,
      journeeDevisId: JOURNEE_ID,
    };
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ lignes: [mep(), d, d] })),
    ).rejects.toMatchObject({ code: "ligne_incoherente" });
  });
});

describe("reporterDeductionALaRevision", () => {
  const base = {
    devisId: "d2",
    ancienDevisId: "d1",
    clientId: "c1",
    activite: "implementation" as const,
    journeeIa: false,
    offre: null,
    aujourdhuiParis: "2026-12-09",
    creePar: "u1",
  };
  const ancienne = { id: "a", journeeDevisId: JOURNEE_ID, motif: null, montantRetenuCents: PRIX };
  it("sans déduction sur la version remplacée : rien", async () => {
    const f = fauxTx();
    expect(await reporterDeductionALaRevision(f.tx, { ...base, lignes: [mep()] })).toEqual({
      reprise: false,
    });
  });
  it("ligne imprimée sans trace en table : retirée de la révision, total recalculé", async () => {
    const f = fauxTx();
    const d = {
      designation: "D",
      quantite: 1,
      prixUnitaireHtCents: -PRIX,
      type: "deduction_journee_ia" as const,
      journeeDevisId: JOURNEE_ID,
    };
    expect(await reporterDeductionALaRevision(f.tx, { ...base, lignes: [mep(), d] })).toEqual({
      reprise: false,
    });
    expect(f.devisMaj[0]).toMatchObject({
      lignes: [mep()],
      montantTotalHtCents: mep().prixUnitaireHtCents,
    });
  });
  it("reprend la déduction : l'ancienne `remplacee`, la nouvelle créée sur la révision, un seul usage", async () => {
    const f = fauxTx({ findFirst: ancienne });
    const d = {
      designation: LIBELLE,
      quantite: 1,
      prixUnitaireHtCents: -PRIX,
      type: "deduction_journee_ia" as const,
      journeeDevisId: JOURNEE_ID,
    };
    expect(await reporterDeductionALaRevision(f.tx, { ...base, lignes: [mep(), d] })).toMatchObject(
      {
        reprise: true,
        ancienne: { journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX },
      },
    );
    expect(f.majs[0]?.data).toMatchObject({ statut: "remplacee" });
    expect(f.creees).toHaveLength(1);
    expect(f.creees[0]).toMatchObject({ devisId: "d2", statut: "proposee" });
  });
  it("la règle ne l'accepte plus (délai) : la ligne est retirée de la révision et le total recalculé", async () => {
    h.journees = [journee({ dateJournee: "2026-09-01" })];
    const f = fauxTx({ findFirst: ancienne });
    const d = {
      designation: LIBELLE,
      quantite: 1,
      prixUnitaireHtCents: -PRIX,
      type: "deduction_journee_ia" as const,
      journeeDevisId: JOURNEE_ID,
    };
    const lignes = [mep(600_000), d];
    expect(await reporterDeductionALaRevision(f.tx, { ...base, lignes })).toMatchObject({
      reprise: false,
      ancienne: { journeeDevisId: JOURNEE_ID },
    });
    expect(f.creees).toHaveLength(0);
    expect(f.devisMaj[0]).toMatchObject({ montantTotalHtCents: 600_000 });
    expect(f.devisMaj[0]?.["lignes"]).toEqual([mep(600_000)]);
  });
  it("retirerLigneDeduction : une copie repart de zéro", () => {
    const d = {
      designation: "D",
      quantite: 1,
      prixUnitaireHtCents: -1,
      type: "deduction_journee_ia" as const,
    };
    expect(retirerLigneDeduction([mep(), d])).toEqual([mep()]);
  });
});

describe("signature", () => {
  const ligneRow = {
    id: "r1",
    journeeDevisId: JOURNEE_ID,
    montantRetenuCents: PRIX,
    conditionnelle: false,
    dateLimite: new Date("2027-01-13T00:00:00Z"),
  };
  const imprimee = {
    designation: "D",
    quantite: 1,
    prixUnitaireHtCents: -PRIX,
    type: "deduction_journee_ia" as const,
    journeeDevisId: JOURNEE_ID,
  };
  const sig = (extra = {}) => ({
    devisId: "d1",
    clientId: "c1",
    lignes: [mep(), imprimee],
    offre: null,
    aujourdhuiParis: "2026-12-20",
    ...extra,
  });

  it("aucune déduction : null", async () => {
    expect(await verifierDeductionALaSignature(fauxTx().tx, sig({ lignes: [mep()] }))).toBeNull();
  });
  it("ligne imprimée sans ligne en table : refusée, jamais signée sans trace", async () => {
    await expect(verifierDeductionALaSignature(fauxTx().tx, sig())).rejects.toMatchObject({
      code: "ligne_incoherente",
    });
  });
  it("jour limite inclus : acquise ; le lendemain : refusée (jour de Paris)", async () => {
    const f = fauxTx({ findFirst: ligneRow });
    expect(
      await verifierDeductionALaSignature(f.tx, sig({ aujourdhuiParis: "2027-01-13" })),
    ).toMatchObject({ appliquee: true, montantCents: PRIX });
    await expect(
      verifierDeductionALaSignature(f.tx, sig({ aujourdhuiParis: "2027-01-14" })),
    ).rejects.toMatchObject({ code: "delai_depasse" });
  });
  it("journée remboursée ou déjà déduite entre-temps : refusée", async () => {
    const f = fauxTx({ findFirst: ligneRow });
    h.journees = [journee({ remboursee: true })];
    await expect(verifierDeductionALaSignature(f.tx, sig())).rejects.toMatchObject({
      code: "journee_remboursee",
    });
    h.journees = [journee({ dejaDeduite: { devisId: "autre", numero: "AXI-DEV-Y" } })];
    await expect(verifierDeductionALaSignature(f.tx, sig())).rejects.toMatchObject({
      code: "deja_deduite",
    });
  });
  it("devis classique sans ligne imprimée (reste d'interrupteur éteint) : rien n'est acquis", async () => {
    const f = fauxTx({ findFirst: ligneRow });
    expect(await verifierDeductionALaSignature(f.tx, sig({ lignes: [mep()] }))).toBeNull();
  });
  const offre = {
    formulesProposees: ["achat", "abonnement"],
    automatisations: [{ code: "A1", prixHtCents: 200_000 }],
    achat: { lignes: [{ quantite: 1, prixHtCents: 400_000 }] },
    abonnement: { miseEnServiceLignes: [{ quantite: 1, prixHtCents: 150_000 }] },
  } as unknown as OffreDevisV1;
  it("devis à formules : seuil apprécié sur le choix retenu", async () => {
    const f = fauxTx({ findFirst: { ...ligneRow, conditionnelle: true } });
    const achat = await verifierDeductionALaSignature(
      f.tx,
      sig({ lignes: [], offre, choix: { formule: "achat", automatisationsRetenues: ["A1"] } }),
    );
    expect(achat).toMatchObject({ appliquee: true, montantCents: PRIX });
    const abo = await verifierDeductionALaSignature(
      f.tx,
      sig({ lignes: [], offre, choix: { formule: "abonnement", automatisationsRetenues: [] } }),
    );
    expect(abo).toMatchObject({ appliquee: false });
  });
  it("marquerDeductionAcquise : `acquise` ; sous le seuil `retiree` à 0", async () => {
    const f = fauxTx();
    await marquerDeductionAcquise(
      f.tx,
      { id: "r1", journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX, conditionnelle: false },
      true,
      PRIX,
    );
    expect(f.majs[0]?.data).toMatchObject({ statut: "acquise", montantRetenuCents: PRIX });
    const g = fauxTx();
    await marquerDeductionAcquise(
      g.tx,
      { id: "r1", journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX, conditionnelle: true },
      false,
    );
    expect(g.majs[0]?.data).toMatchObject({ statut: "retiree", montantRetenuCents: 0 });
  });
  it("concurrence : la seconde signature échoue sur l'index unique (P2002) → déduction déjà utilisée", async () => {
    const f = fauxTx({ updateManyErreur: Object.assign(new Error("unique"), { code: "P2002" }) });
    await expect(
      marquerDeductionAcquise(
        f.tx,
        { id: "r1", journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX, conditionnelle: false },
        true,
      ),
    ).rejects.toMatchObject({ code: "deja_deduite" });
  });
  it("une ligne modifiée entre-temps (count 0) : refusée, pas acquise en silence", async () => {
    const f = fauxTx({ updateManyCount: 0 });
    await expect(
      marquerDeductionAcquise(
        f.tx,
        { id: "r1", journeeDevisId: JOURNEE_ID, montantRetenuCents: PRIX, conditionnelle: false },
        true,
      ),
    ).rejects.toMatchObject({ code: "ligne_incoherente" });
  });
});

describe("libellé de la ligne de déduction", () => {
  it("un libellé qui ne désigne pas la journée lue en base est refusé", async () => {
    const d = {
      designation: "Déduction Journée IA du 01/01/2026 (AXI-DEV-2026-999) — CGV art. 47.7",
      quantite: 1,
      prixUnitaireHtCents: -PRIX,
      type: "deduction_journee_ia" as const,
      journeeDevisId: JOURNEE_ID,
    };
    await expect(
      enregistrerDeductionDuDevis(fauxTx().tx, params({ lignes: [mep(), d] })),
    ).rejects.toMatchObject({ code: "ligne_incoherente" });
  });
});
