// Lot 9 : reprise des empreintes IBAN. « Essai à blanc » (secondaire) et « Appliquer » (plein) sont
// reliés à repriseEmpreintesIbanAction ; seul « Appliquer » exige la confirmation.
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" as string, reprise: vi.fn() }));
class Redirection extends Error {
  constructor(public url: string) {
    super(url);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Redirection(u);
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/apporteurs-reseau/actions-reprise-empreintes-iban", () => ({
  repriseEmpreintesIbanAction: (i: unknown) => h.reprise(i),
}));

import Page from "../page";

function formulaires(n: ReactNode, out: ReactElement<Record<string, unknown>>[] = []) {
  if (Array.isArray(n)) n.forEach((c) => formulaires(c, out));
  else if (isValidElement(n)) {
    const el = n as ReactElement<{ children?: ReactNode }>;
    if (el.type === "form") out.push(el as ReactElement<Record<string, unknown>>);
    formulaires(el.props.children, out);
  }
  return out;
}
async function lance(f: ReactElement<Record<string, unknown>>, fd: FormData) {
  try {
    await (f.props.action as (x: FormData) => Promise<void>)(fd);
  } catch (e) {
    return (e as Redirection).url;
  }
  return "";
}
const comptes = {
  vus: 3,
  dejaAJour: 1,
  aCalculer: 2,
  calcules: 2,
  ignores: { sansIban: 0, illisible: 0, ecritureEchouee: 0 },
};

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
  h.reprise.mockResolvedValue({ ok: true, comptes });
});

describe("Reprise des empreintes IBAN", () => {
  it("retour vers les comptes bancaires, essai secondaire, appliquer plein", async () => {
    const el = await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("← Comptes bancaires");
    expect(html).toMatch(/admin-button-secondary[^>]*>Essai à blanc/);
    expect(html).toMatch(/class="admin-button[^"]*"[^>]*>Appliquer/);
  });

  it("l'essai appelle l'action avec appliquer=false, sans confirmation", async () => {
    const el = await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    });
    const [essai] = formulaires(el as ReactNode);
    const fd = new FormData();
    fd.set("mode", "essai");
    const url = await lance(essai!, fd);
    expect(h.reprise).toHaveBeenCalledWith({ appliquer: false });
    expect(url).toContain("mode=essai");
  });

  it("appliquer exige la case cochée, puis appelle l'action avec appliquer=true", async () => {
    const el = await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    });
    const [, appliquer] = formulaires(el as ReactNode);
    const fd = new FormData();
    fd.set("mode", "appliquer");
    expect(await lance(appliquer!, fd)).toContain("erreur=");
    expect(h.reprise).not.toHaveBeenCalled();
    fd.set("confirme", "on");
    expect(await lance(appliquer!, fd)).toContain("mode=appliquer");
    expect(h.reprise).toHaveBeenCalledWith({ appliquer: true });
  });

  it("rôle sans droit : aucun bouton", async () => {
    h.role = "responsable_qualite";
    const el = await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    });
    expect(formulaires(el as ReactNode)).toHaveLength(0);
  });
});
