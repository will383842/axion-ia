import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("@/app/admin.css", () => ({}));
vi.mock("@/features/console-contenus/contenus.css", () => ({}));

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { TITRE_CONSOLE, TITRE_INTROUVABLE } from "@/lib/titre-console";
import LayoutConsoleContenus, { generateMetadata } from "../layout";

const FICHIER = join(
  process.cwd(),
  "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/layout.tsx",
);

function props(locale: string, adminPrefix: string) {
  return { children: null, params: Promise.resolve({ locale, adminPrefix }) };
}

async function erreurDe(p: ReturnType<typeof props>): Promise<string> {
  try {
    await LayoutConsoleContenus(p);
  } catch (e) {
    return (e as Error).message;
  }
  return "aucune erreur";
}

describe("garde d'accès de la console contenus", () => {
  const vrai = prefixeAdminAttendu() as string;

  beforeEach(() => {
    auth.mockReset();
  });

  it("préfixe faux : 404, sans même lire la session", async () => {
    expect(await erreurDe(props("fr", `${vrai}-faux`))).toBe("NEXT_NOT_FOUND");
    expect(auth).not.toHaveBeenCalled();
  });

  it("langue autre que le français : renvoi vers la console française", async () => {
    expect(await erreurDe(props("en", vrai))).toBe(`NEXT_REDIRECT:/fr/${vrai}/contenus`);
  });

  it("sans session : renvoi vers la connexion de la console", async () => {
    auth.mockResolvedValue(null);
    expect(await erreurDe(props("fr", vrai))).toBe(`NEXT_REDIRECT:/fr/${vrai}/login`);
  });

  it("rôle inconnu : écran « accès refusé »", async () => {
    auth.mockResolvedValue({ user: { role: "inconnu" } });
    const el = (await LayoutConsoleContenus(props("fr", vrai))) as { type: unknown };
    expect(el.type).toBe(AccesRefuse);
    // Comme la console admin : le retour mène à la connexion, pas à une page qui refuse encore.
    expect((el as unknown as { props: { retourHref: string } }).props.retourHref).toBe(
      `/fr/${vrai}/login`,
    );
  });

  it("rôle reconnu : le cadre `.cc-app` entoure la page", async () => {
    auth.mockResolvedValue({ user: { role: "admin" } });
    const el = (await LayoutConsoleContenus(props("fr", vrai))) as {
      type: unknown;
      props: { className?: string };
    };
    expect(el.type).toBe("div");
    expect(el.props.className).toBe("cc-app");
  });

  it("le titre ne dépend que de la session, jamais du préfixe", async () => {
    auth.mockResolvedValue({ user: { role: "admin" } });
    const a = await generateMetadata();
    const b = await generateMetadata();
    expect(a).toEqual(b);
    expect((a.title as { default: string }).default).toBe(TITRE_CONSOLE);
    expect(a.robots).toEqual({ index: false, follow: false });

    auth.mockResolvedValue(null);
    const sans = await generateMetadata();
    expect((sans.title as { default: string }).default).toBe(TITRE_INTROUVABLE);

    auth.mockRejectedValue(new Error("panne"));
    const panne = await generateMetadata();
    expect((panne.title as { default: string }).default).toBe(TITRE_INTROUVABLE);
  });

  it("generateMetadata ne lit ni params ni préfixe (oracle)", () => {
    const src = readFileSync(FICHIER, "utf8");
    const debut = src.indexOf("export async function generateMetadata(");
    expect(debut).toBeGreaterThan(-1);
    const corps = src.slice(debut, src.indexOf("\n}\n", debut));
    expect(corps).not.toMatch(/adminPrefix|ADMIN_URL_PREFIX|prefixe|params/i);
  });

  it("force-dynamic, et un seul cadre sans second élément main", () => {
    const src = readFileSync(FICHIER, "utf8");
    expect(src).toMatch(/export const dynamic = "force-dynamic"/);
    expect(src).not.toMatch(new RegExp("<" + "main[\\s>]"));
  });
});
