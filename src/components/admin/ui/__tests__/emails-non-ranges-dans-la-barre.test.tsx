/** « E-mails non rangés » dans le menu : la pastille s'affiche, et l'entrée suit le droit d'ouvrir l'écran. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/fr/p/contacts/messages",
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}));

import { peutVoirEmailsNonRanges } from "@/features/emails-non-ranges/acces";
import { buildAdminNav } from "@/lib/admin-nav";
import { AdminSidebarNav } from "../AdminSidebarNav";

const HREF = "/fr/p/contacts/emails-non-ranges";
const entree = (c: HTMLElement) => c.querySelector<HTMLAnchorElement>(`a[href="${HREF}"]`);

describe("barre latérale", () => {
  it("affiche le nombre à traiter à côté de l'entrée, et rien à zéro", () => {
    const vue = render(
      <AdminSidebarNav items={buildAdminNav("p")} accountHref="/fr/p" emailsNonRangesCount={7} />,
    );
    expect(entree(vue.container)?.textContent).toContain("7");
    expect(screen.getByLabelText(/7 e-mails non rangés à traiter/)).toBeTruthy();
    vue.unmount();
    const vide = render(<AdminSidebarNav items={buildAdminNav("p")} accountHref="/fr/p" />);
    expect(entree(vide.container)).not.toBeNull();
    expect(entree(vide.container)?.textContent).not.toMatch(/\d/);
  });
});

describe("droits", () => {
  it.each([
    ["super_admin", true],
    ["admin", true],
    ["responsable_qualite", true],
    ["secretaire", true],
    ["editor", false],
    ["reader", false],
  ] as const)("%s : entrée visible = %s", (role, visible) => {
    const items = buildAdminNav("p", { emailsNonRanges: peutVoirEmailsNonRanges(role) });
    expect(items.some((i) => i.href === HREF)).toBe(visible);
    expect(items.length).toBe(buildAdminNav("p").length - (visible ? 0 : 1));
  });
  it("le layout passe ce droit à la barre ET à la palette ⌘K", () => {
    const layout = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx"),
      "utf8",
    );
    expect(layout).toContain("const emailsNonRanges = peutVoirEmailsNonRanges(roleSession);");
    expect(layout.match(/emailsNonRanges=\{emailsNonRanges\}/g)).toHaveLength(1);
    expect(layout).toMatch(/buildNav\([^;]*emailsNonRanges,\s*\);/);
  });
});
