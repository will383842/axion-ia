import { readFileSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "ADMIN" } }) }));
vi.mock("next/navigation", () => ({ useSelectedLayoutSegments: () => [] }));

import Layout from "../layout";

const CSS = readFileSync(path.join(process.cwd(), "src/app/admin.css"), "utf8");
const DEBUT = CSS.indexOf("PEAU APPORTEURS");

describe("layout des apporteurs", () => {
  it("pose les deux peaux, la sous-navigation, puis les pages", async () => {
    const html = renderToStaticMarkup(
      await Layout({
        children: <p>contenu-page</p>,
        params: Promise.resolve({ adminPrefix: "secret" }),
      }),
    );
    expect(html).toContain('class="admin-ton-dossier admin-ton-apporteurs"');
    expect(html.indexOf("<nav")).toBeGreaterThan(-1);
    expect(html.indexOf("<nav")).toBeLessThan(html.indexOf("contenu-page"));
    expect(html).toContain('href="/fr/secret/apporteurs/registre"');
  });

  it("un loading.tsx existe à côté du layout", () => {
    const loading = readFileSync(
      path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/loading.tsx"),
      "utf8",
    );
    expect(loading).toContain('variant="table"');
  });
});

describe("CSS .admin-ton-apporteurs", () => {
  const bloc = CSS.slice(CSS.indexOf("*/", DEBUT)).replace(/\/\*[\s\S]*?\*\//g, "");

  it("est en fin de fichier et ne contient aucun bleu", () => {
    expect(DEBUT).toBeGreaterThan(0);
    expect(CSS.indexOf("\n.admin-ton-dossier", DEBUT)).toBe(-1);
    expect(bloc).toContain(".admin-ton-apporteurs");
    expect(bloc).not.toMatch(/#1a4dd9/i); // hex-ok: on vérifie justement son absence
  });

  it("remet l'anneau de focus en terracotta et neutralise le ton info", () => {
    expect(bloc).toMatch(/--color-admin-ring:\s*var\(--color-admin-accent\)/);
    expect(bloc).toMatch(/--color-admin-info:\s*var\(--color-admin-solid-neutral\)/);
    expect(bloc).toMatch(/--color-admin-info-soft:/);
    // La portée : les jetons sont posés SOUS `.admin-ton-apporteurs`, jamais en racine.
    expect(bloc).toMatch(/\.admin-ton-apporteurs\s*\{[^}]*--color-admin-ring/);
    for (const j of ["bg", "border", "accent", "title"]) {
      expect(bloc).toMatch(
        new RegExp(`--color-admin-bloc-bleu-${j}:\\s*var\\(--color-admin-bloc-terracotta-${j}\\)`),
      );
    }
  });

  it("ne touche pas à la peau des clients", () => {
    expect(bloc).not.toContain(".admin-ton-dossier");
  });
});
