import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { JournalMisesEnLigne } from "../_v2/JournalMisesEnLigne";

const releve = {
  le: "2026-12-23T10:00:00.000Z",
  sha: "abcdef1234567890",
  shaPrecedent: "0123456789abcdef",
  ecarts: [{ gabarit: "/fr/blog/*", mesure: "non200" as const, avant: 0, apres: 12, total: 50 }],
  favicon: { ecarts: ["favicon.ico : 404"], changee: false },
};

describe("journal des mises en ligne (onglet Santé)", () => {
  it("vide : « pas encore de contrôle »", () => {
    expect(renderToStaticMarkup(<JournalMisesEnLigne journal={[]} />)).toContain(
      "Pas encore de contrôle",
    );
  });

  it("illisible : jamais confondu avec vide", () => {
    const html = renderToStaticMarkup(<JournalMisesEnLigne journal={null} />);
    expect(html).not.toContain("Pas encore de contrôle");
    expect(html).toContain("illisible");
  });

  it("montre la version, les familles en écart et le favicon", () => {
    const html = renderToStaticMarkup(<JournalMisesEnLigne journal={[releve]} />);
    expect(html).toContain("abcdef1");
    expect(html).toContain("/fr/blog/*");
    expect(html).toContain("0 → 12");
    expect(html).toContain("favicon.ico : 404");
  });

  it("sans écart : le dit", () => {
    const html = renderToStaticMarkup(
      <JournalMisesEnLigne
        journal={[{ ...releve, ecarts: [], favicon: { ecarts: [], changee: false } }]}
      />,
    );
    expect(html).toContain("Aucun écart");
  });

  it("poids ou en-têtes en alerte (R3) : jamais « En règle » ; une simple information le reste", () => {
    const calme = { ...releve, ecarts: [], favicon: { ecarts: [], changee: false } };
    const constat = { gabarit: "/fr/blog/*", plafond: 2_000_000 };
    const html = renderToStaticMarkup(
      <JournalMisesEnLigne
        journal={[
          {
            ...calme,
            constats: [
              { ...constat, mesure: "html", niveau: "depasse", valeur: 2_100_000 },
              { ...constat, mesure: "vary", niveau: "alerte", valeur: 3, plafond: 0 },
            ],
          },
        ]}
      />,
    );
    expect(html).not.toContain("En règle");
    expect(html).not.toContain("Aucun écart");
    expect(html).toContain("2100 Ko");
    expect(html).toContain("3 page(s)");
    expect(
      renderToStaticMarkup(
        <JournalMisesEnLigne
          journal={[
            {
              ...calme,
              constats: [{ ...constat, mesure: "html", niveau: "info", valeur: 1_300_000 }],
            },
          ]}
        />,
      ),
    ).toContain("En règle");
  });

  it("composant serveur, sans JavaScript, et branché sur l'onglet Santé", () => {
    const dossier = join(__dirname, "..");
    expect(readFileSync(join(dossier, "_v2/JournalMisesEnLigne.tsx"), "utf8")).not.toMatch(
      /["']use client["']|\bon[A-Z]\w*=/,
    );
    expect(readFileSync(join(dossier, "page.tsx"), "utf8")).toContain("lireJournalControles");
    expect(readFileSync(join(dossier, "_v2/PilotageV2.tsx"), "utf8")).toContain(
      "<JournalMisesEnLigne",
    );
  });
});
