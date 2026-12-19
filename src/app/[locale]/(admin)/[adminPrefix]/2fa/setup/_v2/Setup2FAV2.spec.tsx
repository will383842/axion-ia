import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../Setup2FAForm", () => ({ Setup2FAForm: () => <form data-testid="formulaire" /> }));
vi.mock("@/components/admin/ui", () => ({
  AdminPageShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  AdminPageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  AdminCard: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
}));

import { Setup2FAV2 } from "./Setup2FAV2";

describe("Setup2FAV2", () => {
  it("affiche le QR avec un texte alternatif utile, et la clé", () => {
    const html = renderToStaticMarkup(
      <Setup2FAV2 start={{ ok: true, secret: "ABCD", qrSvg: "<svg></svg>" }} />,
    );
    expect(html).toContain("<img");
    expect(html).toContain("QR code d&#x27;activation à scanner");
    expect(html).toContain("ABCD");
  });

  it("sans QR, aucune image n'est rendue", () => {
    const html = renderToStaticMarkup(<Setup2FAV2 start={{ ok: true, secret: "ABCD" }} />);
    expect(html).not.toContain("<img");
    expect(html).toContain("ABCD");
  });

  it("l'erreur est annoncée et le formulaire absent", () => {
    const html = renderToStaticMarkup(
      <Setup2FAV2 start={{ ok: false, error: "2FA déjà activée." }} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("2FA déjà activée.");
    expect(html).not.toContain("formulaire");
  });
});
