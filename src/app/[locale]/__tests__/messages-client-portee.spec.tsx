// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import fr from "@/messages/fr.json";
import { NAMESPACES_CLIENT, messagesClient } from "@/i18n/messages-client";

vi.mock("@/lib/prisma", () => ({
  prisma: { chatTenant: { findUnique: async () => ({ actif: true, reglages: {} }) } },
}));

const lire = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(p);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [p] : [];
  });
}

describe("messages envoyés au navigateur sur chaque page", () => {
  it("ne portent ni `podcast` ni `chatbot`", () => {
    expect(NAMESPACES_CLIENT).not.toContain("podcast");
    expect(NAMESPACES_CLIENT).not.toContain("chatbot");
    const m = messagesClient(fr as Record<string, unknown>);
    expect(Object.keys(m)).not.toContain("podcast");
    expect(Object.keys(m)).not.toContain("chatbot");
    expect(lire("src/app/[locale]/layout.tsx")).toContain('from "@/i18n/messages-client"');
  });

  it("chaque composant qui lit ces espaces de noms est connu et fourni", () => {
    const lecteurs = fichiers(path.join(process.cwd(), "src"))
      .filter((f) => /useTranslations\(["'](podcast|chatbot)/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(process.cwd(), f))
      .sort();
    // Un nouveau lecteur doit d'abord recevoir ses messages d'un fournisseur local.
    expect(lecteurs).toEqual([
      "src/components/chatbot/ChatWidget.tsx",
      "src/components/chatbot/LeadForm.tsx",
      "src/components/forms/PodcastRequestForm.tsx",
    ]);
  });

  it("la page podcast reçoit `podcast.form` en plus des messages communs", async () => {
    const source = lire("src/app/[locale]/podcast/layout.tsx");
    expect(source).toContain("NextIntlClientProvider");
    expect(source).toContain("messagesClient(messages)");
    expect(source).toContain("form: podcast.form");
  });

  it("la configuration du widget porte `chatbot` seulement quand il est allumé", async () => {
    const { GET } = await import("@/app/api/chatbot/widget-config/route");
    const appel = async () =>
      (await (
        await GET(new Request("https://x.test/api/chatbot/widget-config?locale=fr") as never)
      ).json()) as { enabled: boolean; messages?: unknown };

    vi.stubEnv("CHATBOT_ENABLED", "false");
    expect((await appel()).messages).toBeUndefined();

    vi.stubEnv("CHATBOT_ENABLED", "true");
    expect((await appel()).messages).toEqual({ chatbot: fr.chatbot });
    vi.unstubAllEnvs();

    const montage = lire("src/components/chatbot/ChatWidgetMount.tsx");
    expect(montage).toContain("NextIntlClientProvider locale={locale} messages={config.messages}");
  });
});
