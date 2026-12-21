/**
 * Suite de la PR #4362 : la vue `?mission=` est habillée comme les autres pages, et les feuilles ne mettent en
 * bloc de 44 px que les liens isolés (jamais un lien au milieu d'une phrase).
 */
import { readFileSync } from "node:fs";
import { Fragment, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ nouvelle: false }));

vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => h.nouvelle }));
vi.mock("@/server/formateur/guard", () => ({
  requireFormateur: async () => ({ trainerId: "t-1" }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: async () => true,
}));
vi.mock("@/components/espace-formateur/VueMission", () => ({
  VueMission: () => <h1>Une mission</h1>,
}));
vi.mock("../_coquille", () => ({
  CoquilleFormateur: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
// Modules lus par le reste de la page (hors branche `?mission=`) : sans effet ici.
vi.mock("@/server/qualiopi/pedagogie/interrupteur", () => ({
  lirePedagogie: async () => "inactif",
}));
vi.mock("@/server/actions/qualiopi/lettre-mission-signature", () => ({}));
vi.mock("@/server/actions/qualiopi/contrat-travail-signature", () => ({}));
vi.mock("@/server/qualiopi/documents/signature/lettre-mission-queries", () => ({}));
vi.mock("@/server/qualiopi/documents/signature/contrat-travail-queries", () => ({}));
vi.mock("@/server/formateur/echeances-formateur", () => ({}));
vi.mock("@/server/qualiopi/trainers/mission-formateur", () => ({}));
vi.mock("@/server/qualiopi/formateurs-independants/proposition-chiffree", () => ({}));
vi.mock("@/server/qualiopi/formateurs-independants/choix-formateur", () => ({}));
vi.mock("@/components/espace-formateur/SignatureDocument", () => ({}));
vi.mock("@/components/espace-formateur/EcheancesFormateur", () => ({}));

import Page from "../page";

/** Résout les composants (y compris asynchrones) jusqu'au balisage final. */
async function resoudre(n: ReactNode): Promise<string> {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (Array.isArray(n)) return (await Promise.all(n.map(resoudre))).join("");
  if (!isValidElement(n)) return renderToStaticMarkup(<>{n}</>);
  const { type, props } = n as { type: unknown; props: { children?: ReactNode } };
  if (type === Fragment) return resoudre(props.children);
  if (typeof type === "function") {
    const f = type as (p: unknown) => ReactNode | Promise<ReactNode>;
    return resoudre(await f(props));
  }
  if (typeof type === "string") {
    const inner = await resoudre(props.children);
    return renderToStaticMarkup(<div dangerouslySetInnerHTML={{ __html: inner }} />)
      .replace(/^<div>/, `<${type}>`)
      .replace(/<\/div>$/, `</${type}>`);
  }
  return renderToStaticMarkup(n);
}

const ID = "123e4567-e89b-12d3-a456-426614174000";
const vue = async () => resoudre(await Page({ searchParams: Promise.resolve({ mission: ID }) }));

describe("accueil `?mission=`", () => {
  beforeEach(() => {
    h.nouvelle = false;
  });
  it("clé éteinte : aucune feuille, aucun .p27", async () => {
    const html = await vue();
    expect(html).not.toMatch(/espace-formateur-b|<style|<link|p27/);
    expect(html).toContain("<h1>Une mission</h1>");
  });
  it("clé allumée : la feuille du lot B est présente, un seul <h1>", async () => {
    h.nouvelle = true;
    const html = await vue();
    expect(html).toMatch(/<style|<link/);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });
});

describe("liens des feuilles", () => {
  const nu = (f: string) =>
    readFileSync(`public/refonte/pages/${f}.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const regles = (css: string) =>
    css.split("}").map((b) => b.split("{") as [string, string | undefined]);

  it("lot B : aucune règle `p > a`, la cible de 44 px est celle de `efb-lhaut`", () => {
    const css = nu("espace-formateur-b");
    expect(css).not.toMatch(/p\s*>\s*a\b/);
    expect(css).toMatch(/a\.efb-lhaut/);
  });
  it("lot A : `.efa a` nu reste en ligne ; la cible de 44 px est pour `a.efa-lien`", () => {
    for (const [sel, corps] of regles(nu("espace-formateur-a"))) {
      if (/\.efa a(?![.\w-])/.test(sel!) && !/efa-lien/.test(sel!))
        expect(corps ?? "", sel).not.toMatch(/display\s*:|min-height/);
    }
    expect(nu("espace-formateur-a")).toMatch(/a\.efa-lien[^{]*\{[^}]*min-height:\s*44px/);
  });
  it("lot B : plus de style global sur `button[type=submit]` ni sur `textarea` nu", () => {
    const css = nu("espace-formateur-b");
    expect(css).not.toMatch(/button\[type/);
    expect(css).not.toMatch(/textarea(?!\.efb-zone)/);
  });
  it("un lien de phrase n'a pas la classe des liens isolés", () => {
    const src = readFileSync("src/app/[locale]/espace-formateur/sessions/[id]/page.tsx", "utf8");
    const lien = /<Link[^>]*>\s*Voir ma mission/.exec(src)![0];
    expect(lien).not.toContain("efb-lhaut");
  });
});
