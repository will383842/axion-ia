/**
 * AUD-L6 (P0-21) : la console dit la vérité. Réglage absent = case décochée, et enregistrer sans
 * toucher la case n'allume pas la publication automatique du blog.
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { updatePolicies, actions } = vi.hoisted(() => ({
  updatePolicies: vi.fn(async (_v: unknown) => ({ ok: true })),
  actions: [] as Array<(f: FormData) => Promise<unknown>>,
}));
vi.mock("@/server/actions/content-gen/policies", () => ({
  updatePolicies,
  updateVolumeBudget: vi.fn(),
}));
vi.mock("@/components/admin/content-gen/FormulaireAction", () => ({
  FormulaireAction: (p: { action: (f: FormData) => Promise<unknown>; children: ReactElement }) => {
    actions.push(p.action);
    return <form>{p.children}</form>;
  },
}));
vi.mock("@/components/admin/ui", () => {
  const Bloc = (p: { children?: ReactElement }) => <div>{p.children}</div>;
  return { AdminPageShell: Bloc, AdminPageHeader: Bloc, AdminCard: Bloc };
});

import { PoliciesV2 } from "../PoliciesV2";

const ligne = { saisie: null, appliquee: null, brideur: "x" };
const volume = {
  generation: ligne,
  publication: ligne,
  budgetUsd: ligne,
  valeurDefaut: { generation: 1, budgetUsd: 1 },
};
const base = {
  rssAutoPublishMinScore: 75,
  plagiarismJaccardInternal: 0.3,
  plagiarismJaccardRss: 0.1,
  tier3RetentionDays: 90,
  factoryAutoPublishAllBlogTypes: false,
  factoryAutoPromoteTier1MinScore: 0,
  rssMaxPerDay: 5,
  rssMaxPerWeek: 2,
  rssMaxAgeDays: 3,
  newsAutoPublish: false,
};

/** Rend l'écran, puis enregistre le formulaire tel qu'affiché (comme le navigateur). */
async function enregistrerSansToucher(cfg: typeof base & { publicationAutoBlog?: boolean }) {
  actions.length = 0;
  updatePolicies.mockClear();
  const html = renderToStaticMarkup(
    <PoliciesV2 cfg={cfg} volume={volume as never} adminPrefix="admin" />,
  );
  const cochee = /<input[^>]*name="publicationAutoBlog"[^>]*checked/.test(html);
  const f = new FormData();
  if (cochee) f.set("publicationAutoBlog", "on");
  for (const [k, v] of Object.entries(base)) if (typeof v === "number") f.set(k, String(v));
  await actions.at(-1)!(f);
  return { cochee, ecrit: updatePolicies.mock.calls[0]?.[0] };
}

describe("case « publication automatique du blog »", () => {
  it("réglage absent : décochée, et l'enregistrement n'écrit pas true", async () => {
    const r = await enregistrerSansToucher(base);
    expect(r.cochee).toBe(false);
    expect(r.ecrit).toMatchObject({ publicationAutoBlog: false });
  });
  it("réglage à true : cochée et conservée", async () => {
    const r = await enregistrerSansToucher({ ...base, publicationAutoBlog: true });
    expect(r.cochee).toBe(true);
    expect(r.ecrit).toMatchObject({ publicationAutoBlog: true });
  });
});

describe("articles par jour sous relecture", () => {
  async function saisir(valeur: string | null, avant?: number) {
    actions.length = 0;
    updatePolicies.mockClear();
    const cfg = { ...base, ...(avant ? { articlesMaxJourSousRelecture: avant } : {}) };
    const html = renderToStaticMarkup(
      <PoliciesV2 cfg={cfg} volume={volume as never} adminPrefix="admin" />,
    );
    expect(html).toContain('name="articlesMaxJourSousRelecture"');
    const f = new FormData();
    for (const [k, v] of Object.entries(base)) if (typeof v === "number") f.set(k, String(v));
    if (valeur !== null) f.set("articlesMaxJourSousRelecture", valeur);
    const retour = await actions[actions.length - 1]!(f);
    return { retour, envoye: updatePolicies.mock.calls[0]?.[0] as Record<string, unknown> };
  }

  it("saisi : enregistré ; vide : la clé disparaît (retour à 3)", async () => {
    expect((await saisir("10")).envoye["articlesMaxJourSousRelecture"]).toBe(10);
    expect((await saisir("", 10)).envoye).not.toHaveProperty("articlesMaxJourSousRelecture");
  });

  it("hors bornes : refusé, rien n'est enregistré", async () => {
    const r = await saisir("61");
    expect(r.retour).toMatchObject({ ok: false });
    expect(updatePolicies).not.toHaveBeenCalled();
  });
});
