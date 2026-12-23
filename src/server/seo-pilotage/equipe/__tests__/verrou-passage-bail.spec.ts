/**
 * P-autonomie-6 — verrou par passage avec bail de 3 h (stockage `content_gen_config`, pas de
 * migration). Bail expiré ⇒ reprise ; bail valide ⇒ refus ; ancienne forme `{semaine}` acceptée.
 */
import { describe, expect, it } from "vitest";

import { traiterVerrou } from "../routes";
import {
  BAIL_MS,
  bailExpire,
  cleBailType,
  cleVerrouPassage,
  poserVerrou,
  poserVerrouPassage,
} from "../verrou";

function fauxConfig() {
  const lignes = new Map<string, { key: string; value: unknown; updatedAt: Date }>();
  let horloge = 0;
  return {
    lignes,
    create: async ({ data }: { data: { key: string; value: unknown } }) => {
      if (lignes.has(data.key)) throw Object.assign(new Error("unique"), { code: "P2002" });
      const l = { key: data.key, value: data.value, updatedAt: new Date(++horloge) };
      lignes.set(data.key, l);
      return l;
    },
    findUnique: async ({ where }: { where: { key: string } }) => lignes.get(where.key) ?? null,
    updateMany: async ({
      where,
      data,
    }: {
      where: { key: string; updatedAt?: Date };
      data: { value: unknown };
    }) => {
      const l = lignes.get(where.key);
      if (!l || (where.updatedAt && l.updatedAt.getTime() !== where.updatedAt.getTime()))
        return { count: 0 };
      l.value = data.value;
      l.updatedAt = new Date(++horloge);
      return { count: 1 };
    },
  };
}

const T0 = new Date("2026-12-16T08:00:00Z");
const plus = (ms: number) => new Date(T0.getTime() + ms);
const H = 3_600_000;
const passage = (
  etat: "pris" | "fini" | "echoue",
  extra: Partial<{ passage: string; detenteur: string; mode: "routine" | "secours" }> = {},
) => ({
  passage: "2026-12-16",
  type: "hebdo" as const,
  mode: "secours" as const,
  etat,
  detenteur: "100",
  ...extra,
});

describe("bail de 3 h", () => {
  it("bail valide ⇒ le second passage du même type est refusé", async () => {
    const c = fauxConfig();
    expect((await poserVerrouPassage(c as never, passage("pris"), T0)).ok).toBe(true);
    const b = await poserVerrouPassage(
      c as never,
      passage("pris", { detenteur: "200" }),
      plus(2 * H),
    );
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.message).toMatch(/déjà prise/);
  });

  it("bail expiré (3 h) ⇒ le passage suivant reprend la main", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    const b = await poserVerrouPassage(
      c as never,
      passage("pris", { detenteur: "200" }),
      plus(BAIL_MS),
    );
    expect(b.ok).toBe(true);
    expect(c.lignes.get(cleBailType("hebdo"))!.value).toMatchObject({ detenteur: "200" });
  });

  it("jamais deux passages du même type en même temps, même à cheval sur deux dates", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    const lendemain = await poserVerrouPassage(
      c as never,
      passage("pris", { passage: "2026-12-17", detenteur: "200" }),
      plus(H),
    );
    expect(lendemain.ok).toBe(false);
    // Un autre type reste libre.
    expect(
      (await poserVerrouPassage(c as never, { ...passage("pris"), type: "medecin" }, plus(H))).ok,
    ).toBe(true);
  });

  it("un passage repris ne peut plus conclure à la place du nouveau détenteur", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    await poserVerrouPassage(c as never, passage("pris", { detenteur: "200" }), plus(4 * H));
    const ancien = await poserVerrouPassage(c as never, passage("fini"), plus(5 * H));
    expect(ancien.ok).toBe(false);
    expect(c.lignes.get(cleVerrouPassage("hebdo", "2026-12-16"))!.value).toMatchObject({
      etat: "pris",
      detenteur: "200",
    });
    expect(
      (await poserVerrouPassage(c as never, passage("fini", { detenteur: "200" }), plus(5 * H))).ok,
    ).toBe(true);
  });

  it("forme {passage, type} : une conclusion SANS run_id ne libère jamais le verrou d'un autre", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    await poserVerrouPassage(c as never, passage("pris", { detenteur: "200" }), plus(4 * H));
    const { detenteur: _d, ...sansRunId } = passage("echoue");
    expect((await poserVerrouPassage(c as never, sansRunId, plus(5 * H))).ok).toBe(false);
    expect(c.lignes.get(cleVerrouPassage("hebdo", "2026-12-16"))!.value).toMatchObject({
      etat: "pris",
      detenteur: "200",
    });
    expect(c.lignes.get(cleBailType("hebdo"))!.value).toMatchObject({
      etat: "pris",
      detenteur: "200",
    });
    // Prise sans run_id : refusée, rien n'est écrit.
    const vide = fauxConfig();
    expect((await poserVerrouPassage(vide as never, { ...sansRunId, etat: "pris" }, T0)).ok).toBe(
      false,
    );
    expect(vide.lignes.size).toBe(0);
  });

  it("fini : la date reste fermée, le type est libéré pour une autre date", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    expect((await poserVerrouPassage(c as never, passage("fini"), plus(H))).ok).toBe(true);
    // Même date : refus, même bien après le bail (fini ne se reprend pas).
    expect(
      (await poserVerrouPassage(c as never, passage("pris", { detenteur: "300" }), plus(10 * H)))
        .ok,
    ).toBe(false);
    // Date suivante : libre tout de suite.
    expect(
      (
        await poserVerrouPassage(
          c as never,
          passage("pris", { passage: "2026-12-17", detenteur: "300" }),
          plus(2 * H),
        )
      ).ok,
    ).toBe(true);
  });

  it("date refusée ⇒ le bail pris au passage est rendu (le type ne reste pas bloqué)", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    // Le bail du type a été rendu (« fini ») alors que la date est encore tenue par le passage 100.
    c.lignes.get(cleBailType("hebdo"))!.value = {
      mode: "secours",
      etat: "fini",
      depuis: T0.toISOString(),
      detenteur: "100",
      passage: "2026-12-16",
    };
    const r = await poserVerrouPassage(
      c as never,
      passage("pris", { detenteur: "300" }),
      plus(2 * H),
    );
    expect(r.ok).toBe(false);
    expect(c.lignes.get(cleBailType("hebdo"))!.value).toMatchObject({ etat: "echoue" });
  });

  it("deux reprises simultanées d'un bail expiré : une seule gagne", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    const t = plus(BAIL_MS + 1);
    const [a, b] = await Promise.all([
      poserVerrouPassage(c as never, passage("pris", { detenteur: "200" }), t),
      poserVerrouPassage(c as never, passage("pris", { detenteur: "300" }), t),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const gagnant = a.ok ? "200" : "300";
    expect(c.lignes.get(cleBailType("hebdo"))!.value).toMatchObject({ detenteur: gagnant });
  });

  it("après reprise, le run_id est exigé et marqué dans la valeur", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    await poserVerrouPassage(c as never, passage("pris", { detenteur: "200" }), plus(4 * H));
    expect(c.lignes.get(cleVerrouPassage("hebdo", "2026-12-16"))!.value).toMatchObject({
      repris: true,
    });
  });

  it("date illisible ⇒ bail NON expiré (on ne reprend pas un verrou d'âge inconnu)", () => {
    expect(bailExpire({ mode: "secours", etat: "pris", depuis: "n'importe" }, plus(99 * H))).toBe(
      false,
    );
  });

  it("rouge si l'on retire le contrôle d'expiration : 2 h 59 refusé, 3 h accepté", async () => {
    const c = fauxConfig();
    await poserVerrouPassage(c as never, passage("pris"), T0);
    expect(
      (await poserVerrouPassage(c as never, passage("pris", { detenteur: "2" }), plus(BAIL_MS - 1)))
        .ok,
    ).toBe(false);
    expect(
      (await poserVerrouPassage(c as never, passage("pris", { detenteur: "2" }), plus(BAIL_MS))).ok,
    ).toBe(true);
  });
});

describe("ancienne forme {semaine}", () => {
  it("verrou de la routine : jamais repris par expiration (routine encore vivante à 3 h 01)", async () => {
    const c = fauxConfig();
    const s = { semaine: "2026-S51", etat: "pris" as const, detenteur: "9" };
    expect((await poserVerrou(c as never, { ...s, mode: "routine" }, T0)).ok).toBe(true);
    expect(
      (await poserVerrou(c as never, { ...s, mode: "secours" }, plus(BAIL_MS + 60_000))).ok,
    ).toBe(false);
    expect((await poserVerrou(c as never, { ...s, mode: "secours" }, plus(48 * H))).ok).toBe(false);
  });

  it("verrou de secours : bail de 3 h ; reprise marquée, l'ancien détenteur ne conclut plus", async () => {
    const c = fauxConfig();
    const s = { semaine: "2026-S51", mode: "secours" as const, etat: "pris" as const };
    expect((await poserVerrou(c as never, { ...s, detenteur: "1" }, T0)).ok).toBe(true);
    expect((await poserVerrou(c as never, { ...s, detenteur: "2" }, plus(H))).ok).toBe(false);
    expect((await poserVerrou(c as never, { ...s, detenteur: "2" }, plus(3 * H))).ok).toBe(true);
    // Ancien détenteur, avec ou sans run_id : refusé.
    const fin = { semaine: "2026-S51", mode: "secours" as const, etat: "fini" as const };
    expect((await poserVerrou(c as never, { ...fin, detenteur: "1" }, plus(4 * H))).ok).toBe(false);
    expect((await poserVerrou(c as never, fin, plus(4 * H))).ok).toBe(false);
    expect((await poserVerrou(c as never, { ...fin, detenteur: "2" }, plus(4 * H))).ok).toBe(true);
  });

  it("verrou de secours posé AVANT P-autonomie-6 (sans `bail`) : expire à depuis + 3 h", async () => {
    const c = fauxConfig();
    c.lignes.set("seo_equipe_passage:2026-S51", {
      key: "seo_equipe_passage:2026-S51",
      value: { mode: "secours", etat: "pris", depuis: T0.toISOString() },
      updatedAt: new Date(1),
    });
    const s = {
      semaine: "2026-S51",
      mode: "secours" as const,
      etat: "pris" as const,
      detenteur: "5",
    };
    expect((await poserVerrou(c as never, s, plus(2 * H))).ok).toBe(false);
    expect((await poserVerrou(c as never, s, plus(3 * H))).ok).toBe(true);
  });

  it("conclusion sans run_id toujours acceptée (routine, ancien workflow)", async () => {
    const c = fauxConfig();
    await poserVerrou(
      c as never,
      { semaine: "2026-S51", mode: "routine", etat: "pris", detenteur: "7" },
      T0,
    );
    expect(
      (await poserVerrou(c as never, { semaine: "2026-S51", mode: "routine", etat: "fini" }, T0))
        .ok,
    ).toBe(true);
  });
});

describe("reprise après échec ou par la routine : conclusion sans run_id", () => {
  const prise = (extra: object = {}) => ({
    semaine: "2026-S51",
    mode: "secours" as const,
    etat: "pris" as const,
    ...extra,
  });
  const fin = { semaine: "2026-S51", mode: "secours" as const, etat: "fini" as const };

  it("échoue, reprise avec run_id, puis fini sans run_id accepté", async () => {
    const c = fauxConfig();
    await poserVerrou(c as never, prise({ detenteur: "1" }), T0);
    await poserVerrou(c as never, { ...fin, etat: "echoue", detenteur: "1" }, plus(H));
    expect((await poserVerrou(c as never, prise({ detenteur: "2" }), plus(2 * H))).ok).toBe(true);
    expect((await poserVerrou(c as never, fin, plus(2 * H))).ok).toBe(true);
  });

  it("reprise par la routine sans run_id : conclusion sans run_id acceptée", async () => {
    const c = fauxConfig();
    const routine = { semaine: "2026-S51", mode: "routine" as const };
    await poserVerrou(c as never, { ...routine, etat: "pris" }, T0);
    await poserVerrou(c as never, { ...routine, etat: "echoue" }, plus(H));
    expect((await poserVerrou(c as never, { ...routine, etat: "pris" }, plus(2 * H))).ok).toBe(
      true,
    );
    expect((await poserVerrou(c as never, { ...routine, etat: "fini" }, plus(2 * H))).ok).toBe(
      true,
    );
  });

  it("secours expiré : prise avec run_id 42, puis fini et echoue avec run_id 42 acceptés, sans run_id refusé", async () => {
    for (const etat of ["fini", "echoue"] as const) {
      const c = fauxConfig();
      await poserVerrou(c as never, prise({ detenteur: "1" }), T0);
      expect((await poserVerrou(c as never, prise({ detenteur: "42" }), plus(BAIL_MS))).ok).toBe(
        true,
      );
      // Ancien détenteur ou envoi sans run_id : refusé, le verrou reste pris.
      expect((await poserVerrou(c as never, { ...fin, etat }, plus(4 * H))).ok).toBe(false);
      expect(
        (await poserVerrou(c as never, { ...fin, etat, detenteur: "1" }, plus(4 * H))).ok,
      ).toBe(false);
      expect(
        (await poserVerrou(c as never, { ...fin, etat, detenteur: "42" }, plus(4 * H))).ok,
      ).toBe(true);
      expect((c.lignes.get("seo_equipe_passage:2026-S51")!.value as { etat: string }).etat).toBe(
        etat,
      );
    }
  });

  it("parcours du workflow : prise avec run_id, conclusion sans run_id", async () => {
    const c = fauxConfig();
    expect((await poserVerrou(c as never, prise({ detenteur: "42" }), T0)).ok).toBe(true);
    expect((await poserVerrou(c as never, fin, plus(H))).ok).toBe(true);
    const ligne = c.lignes.get("seo_equipe_passage:2026-S51");
    expect((ligne?.value as { etat: string }).etat).toBe("fini");
  });

  it("forme passage : exception à la prise de la date ⇒ bail rendu", async () => {
    const c = fauxConfig();
    const create = c.create;
    c.create = async (a: { data: { key: string; value: unknown } }) => {
      if (a.data.key === cleVerrouPassage("hebdo", "2026-12-16")) throw new Error("base HS");
      return create(a);
    };
    await expect(poserVerrouPassage(c as never, passage("pris"), T0)).rejects.toThrow("base HS");
    const bail = c.lignes.get(cleBailType("hebdo"));
    expect((bail?.value as { etat: string }).etat).toBe("echoue");
  });
});

describe("route /verrou", () => {
  const req = (corps: unknown) =>
    new Request("https://x.test/api/admin/seo-equipe/verrou", {
      method: "POST",
      headers: { authorization: "Bearer s", "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
  const deps = (c = fauxConfig(), maintenant = T0) => ({
    prisma: {
      contentGenConfig: c,
      // Lus par le disjoncteur (P-autonomie-10) : rien à signaler.
      seoModification: { findMany: async () => [] },
      $queryRaw: async () => [],
    } as never,
    jeton: "s",
    maintenant,
  });

  it("forme {passage, type} : 200 puis 409 « déjà prise » au second", async () => {
    const c = fauxConfig();
    const corps = { passage: "2026-12-16", type: "hebdo", mode: "secours", etat: "pris" };
    expect((await traiterVerrou(req({ ...corps, run_id: "1" }), deps(c))).status).toBe(200);
    const r = await traiterVerrou(req({ ...corps, run_id: "2" }), deps(c, plus(H)));
    expect(r.status).toBe(409);
    expect((await r.json()).message).toMatch(/déjà prise/);
  });

  it.each([
    { passage: "2026-12-16", type: "inconnu", mode: "secours", etat: "pris" },
    { passage: "16/12/2026", type: "hebdo", mode: "secours", etat: "pris" },
    { passage: "2026-12-16", mode: "secours", etat: "pris" },
    { type: "hebdo", mode: "secours", etat: "pris" },
    { passage: "2026-12-16", type: "hebdo", semaine: "2026-S51", mode: "secours", etat: "pris" },
    { passage: "2026-12-16", type: "hebdo", mode: "secours", etat: "pris", run_id: 12 },
    { passage: "2026-12-16", type: "hebdo", mode: "secours", etat: "pris", run_id: "x".repeat(41) },
    // run_id obligatoire pour la forme {passage, type} (prise comme conclusion).
    { passage: "2026-12-16", type: "hebdo", mode: "secours", etat: "pris" },
    { passage: "2026-12-16", type: "hebdo", mode: "secours", etat: "fini" },
  ])("corps invalide ⇒ 400 (%j)", async (corps) => {
    const c = fauxConfig();
    expect((await traiterVerrou(req(corps), deps(c))).status).toBe(400);
    expect(c.lignes.size).toBe(0);
  });

  it("forme {semaine} : inchangée", async () => {
    const c = fauxConfig();
    const corps = { semaine: "2026-S51", mode: "secours", etat: "pris" };
    expect((await traiterVerrou(req(corps), deps(c))).status).toBe(200);
    expect((await traiterVerrou(req(corps), deps(c))).status).toBe(409);
  });
});
