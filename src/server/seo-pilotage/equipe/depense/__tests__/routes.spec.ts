import { describe, expect, it } from "vitest";
import { traiterDepense } from "../../routes";
import { traiterVerrou } from "../../routes";
import { MARGE_TOUR_USD } from "../../plafonds";
import { fauxPrisma } from "./faux-prisma";

const JETON = "jeton-de-test";
const req = (
  corps: unknown,
  jeton: string | null = JETON,
  url = "http://x/api/admin/seo-equipe/depense",
) =>
  new Request(url, {
    method: "POST",
    headers: {
      ...(jeton ? { authorization: `Bearer ${jeton}` } : {}),
      "content-type": "application/json",
    },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  });
const reserver = (extra: Record<string, unknown> = {}) => ({
  action: "reserver",
  semaine: "2026-S50",
  mode: "secours",
  compte: "A",
  demande_usd: 30,
  cle_idem: "123-1-A",
  run_id: "123",
  ...extra,
});
const grille = { connu: (m: string) => m.startsWith("claude-"), calcul: () => 1 };
const deps = (f = fauxPrisma()) => ({
  f,
  d: {
    prisma: f.prisma as never,
    jeton: JETON,
    grille,
    maintenant: new Date("2026-12-09T10:00:00Z"),
    // Plafonds de TEST injectés (les vrais sont des variables d'environnement, hors dépôt).
    plafonds: { passage: 30, jour: 30, semaine: 35, mois: 80 },
  },
});

describe("POST /depense — accès", () => {
  it("jeton absent ou faux ⇒ 404 sans corps", async () => {
    const { d } = deps();
    expect((await traiterDepense(req(reserver(), null), d)).status).toBe(404);
    expect((await traiterDepense(req(reserver(), "faux"), d)).status).toBe(404);
  });
  it("variable de jeton absente ⇒ 404 même avec un jeton", async () => {
    const { d } = deps();
    expect((await traiterDepense(req(reserver()), { ...d, jeton: undefined })).status).toBe(404);
  });
  it("corps invalide ⇒ 400", async () => {
    const { d } = deps();
    for (const c of [
      "pas du json",
      [],
      { action: "x" },
      reserver({ compte: "Z" }),
      reserver({ mode: "x" }),
      reserver({ semaine: "2026-50" }),
      reserver({ cle_idem: "" }),
      reserver({ demande_usd: "30" }),
    ]) {
      expect((await traiterDepense(req(c), d)).status).toBe(400);
    }
  });
  it("table absente ⇒ 503 table_absente (le runner échoue FERMÉ)", async () => {
    const { d } = deps(fauxPrisma({ tableAbsente: true }));
    const r = await traiterDepense(req(reserver()), d);
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ erreur: "table_absente" });
  });
});

describe("réservation", () => {
  it("plafonds absents (variable d'environnement manquante) ⇒ 409 plafonds_absents, aucune ligne", async () => {
    const { d, f } = deps();
    const r = await traiterDepense(req(reserver()), { ...d, plafonds: null });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ ok: false, refus: "plafonds_absents" });
    expect(f.lignes).toHaveLength(0);
  });
  it("accorde 30 $ au premier compte, crée UNE ligne au montant maximal", async () => {
    const { d, f } = deps();
    const r = await traiterDepense(req(reserver()), d);
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ ok: true, accorde_usd: 30, rejoue: false });
    // L7 : budget du CLI = accordé − marge d'un tour, calculé côté serveur.
    expect(j.budget_cli_usd).toBe(30 - MARGE_TOUR_USD);
    expect(f.lignes).toHaveLength(1);
    expect(f.lignes[0]).toMatchObject({ etat: "reservee", reserveUsd: 30, compte: "A" });
  });
  it("rejouée (même cle_idem) ⇒ même id, même accordé, UNE ligne", async () => {
    const { d, f } = deps();
    const a = await (await traiterDepense(req(reserver()), d)).json();
    const b = await (await traiterDepense(req(reserver()), d)).json();
    expect(b.id).toBe(a.id);
    expect(b.accorde_usd).toBe(a.accorde_usd);
    expect(b.rejoue).toBe(true);
    expect(f.lignes).toHaveLength(1);
  });
  it("clé rejouée sur une ligne déjà SOLDÉE ⇒ 409 cle_deja_utilisee (pas de dépense hors réservation)", async () => {
    const { d, f } = deps();
    await traiterDepense(req(reserver()), d);
    f.lignes[0]!.etat = "soldee";
    f.lignes[0]!.coutUsd = 12;
    const r = await traiterDepense(req(reserver()), d);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ ok: false, refus: "cle_deja_utilisee" });
    expect(f.lignes).toHaveLength(1);
  });
  it("clé rejouée avec une AUTRE demande (compte, run) ⇒ 409 cle_deja_utilisee", async () => {
    const { d, f } = deps();
    await traiterDepense(req(reserver()), d);
    for (const autre of [{ compte: "B" }, { run_id: "999" }, { mode: "essai" }]) {
      const r = await traiterDepense(req(reserver(autre)), d);
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ refus: "cle_deja_utilisee" });
    }
    expect(f.lignes).toHaveLength(1);
  });
  it("le compte B du même passage ne dépasse jamais 30 $ au total (plafond du passage)", async () => {
    const { d, f } = deps();
    await traiterDepense(req(reserver({ demande_usd: 28 })), d);
    f.lignes[0]!.etat = "soldee";
    f.lignes[0]!.coutUsd = 28;
    const r = await traiterDepense(req(reserver({ compte: "B", cle_idem: "123-1-B" })), d);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ ok: false, refus: "plafond_passage" });
    expect(f.lignes).toHaveLength(1);
  });
  it("une réservation non soldée compte au maximum : la suivante est ramenée au reste", async () => {
    const { d } = deps();
    await traiterDepense(req(reserver({ demande_usd: 20, run_id: "1" })), d);
    const r = await traiterDepense(
      req(reserver({ demande_usd: 30, cle_idem: "2-1-A", run_id: "2", mode: "essai" })),
      d,
    );
    // jour : 30 − 20 = 10 ⇒ accordé 10
    expect((await r.json()).accorde_usd).toBe(10);
  });
  it("refus ⇒ aucune ligne créée", async () => {
    const { d, f } = deps();
    await traiterDepense(req(reserver({ demande_usd: 30 })), d);
    f.lignes[0]!.coutUsd = 30;
    const r = await traiterDepense(
      req(reserver({ cle_idem: "9-1-A", mode: "essai", run_id: "9" })),
      d,
    );
    expect(r.status).toBe(409);
    expect(f.lignes).toHaveLength(1);
  });
  it("compte forfait : réservation à 0 $, hors plafonds, jamais refusée", async () => {
    const { d, f } = deps();
    await traiterDepense(req(reserver({ demande_usd: 30 })), d); // jour plein
    const r = await traiterDepense(
      req(
        reserver({ compte: "forfait", mode: "routine", demande_usd: 0, cle_idem: "7-1-forfait" }),
      ),
      d,
    );
    expect(r.status).toBe(200);
    const jf = await r.json();
    expect(jf.accorde_usd).toBe(0);
    expect(jf.budget_cli_usd).toBeNull();
    expect(f.lignes.at(-1)).toMatchObject({ compte: "forfait", reserveUsd: 0 });
  });
});

describe("durcissement A9", () => {
  it("compte forfait hors mode routine ⇒ 400, aucune ligne", async () => {
    for (const mode of ["secours", "essai"]) {
      const { d, f } = deps();
      const r = await traiterDepense(
        req(reserver({ compte: "forfait", mode, demande_usd: 0, cle_idem: `f-${mode}` })),
        d,
      );
      expect(r.status).toBe(400);
      expect(f.lignes).toHaveLength(0);
    }
  });
  it("run_id obligatoire hors forfait ⇒ 400", async () => {
    const { d, f } = deps();
    const c = reserver();
    delete (c as Record<string, unknown>)["run_id"];
    expect((await traiterDepense(req(c), d)).status).toBe(400);
    expect(f.lignes).toHaveLength(0);
  });
  it("solde sans total_cost_usd, modelUsage minuscule ⇒ la réservation (27,50 $), pas 1 $", async () => {
    const x = deps();
    const id = (await (await traiterDepense(req(reserver({ demande_usd: 27.5 })), x.d)).json())
      .id as string;
    const r = await traiterDepense(
      req({
        action: "solder",
        id,
        modelUsage: { "claude-opus-5-5": { inputTokens: 10 } },
      }),
      x.d,
    );
    expect((await r.json()).cout_compte_usd).toBe(27.5);
  });
  it("total_cost_usd énorme ⇒ plafonné à 999999.9999, alerte, jamais d'exception", async () => {
    const x = deps();
    const id = (await (await traiterDepense(req(reserver({ demande_usd: 27.5 })), x.d)).json())
      .id as string;
    const r = await traiterDepense(req({ action: "solder", id, total_cost_usd: 5e9 }), x.d);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ cout_compte_usd: 999999.9999, alerte: "cout_plafonne" });
  });
});

describe("solde", () => {
  const preparer = async () => {
    const x = deps();
    const id = (await (await traiterDepense(req(reserver({ demande_usd: 27.5 })), x.d)).json())
      .id as string;
    return { ...x, id };
  };
  const solder = (id: string, extra: Record<string, unknown> = {}) => ({
    action: "solder",
    id,
    total_cost_usd: 10,
    ...extra,
  });
  it("solde au coût réel, calcule le recalcul, jamais de dépassement sous la réservation", async () => {
    const { d, f, id } = await preparer();
    const r = await traiterDepense(req(solder(id)), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      ok: true,
      cout_compte_usd: 10,
      depassement: false,
      rejoue: false,
    });
    expect(f.lignes[0]).toMatchObject({ etat: "soldee", coutUsd: 10, depassement: false });
  });
  it("modelUsage : recalcul retenu s'il est plus grand que le déclaré", async () => {
    const { d, id } = await preparer();
    const r = await traiterDepense(
      req(
        solder(id, {
          total_cost_usd: 0.5,
          modelUsage: { "claude-opus-5-5": { inputTokens: 100, outputTokens: 10 } },
        }),
      ),
      d,
    );
    expect((await r.json()).cout_compte_usd).toBe(1); // grille de test : 1 $
  });
  it("dépassement : réel > réservé ⇒ la ligne garde le réel, depassement = true", async () => {
    const { d, f, id } = await preparer();
    const r = await traiterDepense(req(solder(id, { total_cost_usd: 28.6 })), d);
    expect(await r.json()).toMatchObject({ depassement: true, cout_compte_usd: 28.6 });
    expect(f.lignes[0]).toMatchObject({ depassement: true, coutUsd: 28.6 });
  });
  it("solde rejoué (même montant) ⇒ inchangé, rejoue = true", async () => {
    const { d, f, id } = await preparer();
    await traiterDepense(req(solder(id)), d);
    const r = await traiterDepense(req(solder(id)), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ rejoue: true, cout_compte_usd: 10 });
    expect(f.lignes[0]!.coutUsd).toBe(10);
  });
  it("solde avec un montant DIFFÉRENT sur une ligne soldée ⇒ 409, rien n'est réécrit", async () => {
    const { d, f, id } = await preparer();
    await traiterDepense(req(solder(id)), d);
    const r = await traiterDepense(req(solder(id, { total_cost_usd: 3 })), d);
    expect(r.status).toBe(409);
    expect(f.lignes[0]!.coutUsd).toBe(10);
  });
  it("réservation inconnue ⇒ 409 reservation_inconnue ; sortie illisible ⇒ compté au maximum", async () => {
    const { d, f, id } = await preparer();
    expect((await traiterDepense(req(solder("nexiste-pas")), d)).status).toBe(409);
    const r = await traiterDepense(req({ action: "solder", id }), d);
    expect(await r.json()).toMatchObject({ cout_compte_usd: 27.5 });
    expect(f.lignes[0]).toMatchObject({ alerte: "sortie_illisible" });
  });
  it("la réponse ne contient aucune donnée de recherche ni clé", async () => {
    const { d, id } = await preparer();
    const t = JSON.stringify(await (await traiterDepense(req(solder(id)), d)).json());
    expect(t).not.toMatch(/sk-ant|requete|query/i);
  });
});

describe("verrou — cumuls seulement avec depense_v: 1 (L6 ne rend PAS le secours démarrable)", () => {
  const verrou = (extra: Record<string, unknown> = {}) =>
    req(
      { semaine: "2026-S50", mode: "secours", etat: "pris", ...extra },
      JETON,
      "http://x/api/admin/seo-equipe/verrou",
    );
  const faux = () => {
    const f = fauxPrisma();
    const prisma = {
      ...f.prisma,
      contentGenConfig: {
        create: async () => ({}),
        findUnique: async () => null,
        updateMany: async () => ({ count: 1 }),
      },
    };
    return {
      prisma: prisma as never,
      jeton: JETON,
      plafonds: { passage: 30, jour: 30, semaine: 35, mois: 80 }, // valeurs de test
      maintenant: new Date("2026-12-09T10:00:00Z"),
      grille,
    };
  };
  it("SANS depense_v ⇒ aucun cumul : l'ancien workflow échoue toujours fermé", async () => {
    const j = await (await traiterVerrou(verrou(), faux())).json();
    expect(j).toEqual({ ok: true, etat: "pris" });
    expect(j).not.toHaveProperty("cumul_mois_usd");
  });
  it('depense_v: 2 ou "1" ⇒ pas de cumul non plus (seule la valeur 1 exacte)', async () => {
    for (const v of [2, "1", true, 0, null]) {
      const j = await (await traiterVerrou(verrou({ depense_v: v }), faux())).json();
      expect(j).not.toHaveProperty("cumul_mois_usd");
    }
  });
  it("AVEC depense_v: 1 ⇒ cumuls NUMÉRIQUES et restant", async () => {
    const j = await (await traiterVerrou(verrou({ depense_v: 1 }), faux())).json();
    expect(j).toMatchObject({
      ok: true,
      etat: "pris",
      cumul_mois_usd: 0,
      cumul_semaine_usd: 0,
      cumul_jour_usd: 0,
      restant_usd: 30,
    });
    expect(typeof j.cumul_mois_usd).toBe("number");
  });
  it("plafonds absents ⇒ cumuls rendus mais restant 0 (échec FERMÉ)", async () => {
    const j = await (
      await traiterVerrou(verrou({ depense_v: 1 }), { ...faux(), plafonds: null })
    ).json();
    expect(j).toMatchObject({ ok: true, cumul_mois_usd: 0, restant_usd: 0 });
  });
  it("depense_v: 1 et table absente ⇒ 503, le verrou n'est PAS posé", async () => {
    const f = fauxPrisma({ tableAbsente: true });
    let pose = 0;
    const prisma = {
      ...f.prisma,
      contentGenConfig: {
        create: async () => {
          pose++;
          return {};
        },
        findUnique: async () => null,
        updateMany: async () => ({ count: 1 }),
      },
    };
    const r = await traiterVerrou(verrou({ depense_v: 1 }), {
      prisma: prisma as never,
      jeton: JETON,
      grille,
    });
    expect(r.status).toBe(503);
    expect(pose).toBe(0);
  });
  it("libération (fini/echoue) avec depense_v: 1 : pas de lecture des cumuls", async () => {
    const j = await (await traiterVerrou(verrou({ etat: "fini", depense_v: 1 }), faux())).json();
    expect(j).not.toHaveProperty("cumul_mois_usd");
  });
});
