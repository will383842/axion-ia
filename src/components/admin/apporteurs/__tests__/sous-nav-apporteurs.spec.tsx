import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ segments: [] as string[] }));
vi.mock("next/navigation", () => ({ useSelectedLayoutSegments: () => h.segments }));

import { SECTIONS_APPORTEURS, SousNavApporteurs, sectionActive } from "../SousNavApporteurs";

const BASE = "/fr/secret/apporteurs";
const rendu = (): string => renderToStaticMarkup(<SousNavApporteurs base={BASE} />);
const RACINE = path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs");

/** Les liens `aria-current` du rendu, sous forme « libellé ». */
function actifs(html: string): string[] {
  return [...html.matchAll(/<a[^>]*aria-current="page"[^>]*>(.*?)<\/a>/g)].map((m) =>
    (m[1] ?? "").replace(/<[^>]+>/g, "").trim(),
  );
}

describe("SousNavApporteurs", () => {
  beforeEach(() => {
    h.segments = [];
  });

  it("porte les 9 sections, dans l'ordre fixe", () => {
    const html = rendu();
    const libelles = SECTIONS_APPORTEURS.map((s) => s.libelle);
    expect(libelles).toEqual([
      "Apporteurs",
      "Entreprises présentées",
      "Commissions",
      "Relevés",
      "Challenges",
      "Comptes bancaires",
      "Modèles d'e-mails",
      "Registre",
      "Photos récentes",
    ]);
    let curseur = -1;
    for (const l of libelles) {
      const i = html.indexOf(l.replace("'", "&#x27;"));
      expect(i, l).toBeGreaterThan(curseur);
      curseur = i;
    }
  });

  it("chaque lien mène à une page qui existe (page.tsx sur le disque)", () => {
    const html = rendu();
    const liens = SECTIONS_APPORTEURS.flatMap((s) => [
      s.chemin,
      ...(s.sousLiens ?? []).map((l) => l.chemin),
    ]);
    expect(new Set(liens).size).toBeGreaterThanOrEqual(11);
    for (const chemin of liens) {
      expect(existsSync(path.join(RACINE, chemin, "page.tsx")), chemin).toBe(true);
    }
    // Et les sections sont bien dans le rendu.
    for (const s of SECTIONS_APPORTEURS) expect(html).toContain(`href="${BASE}${s.chemin}"`);
  });

  it("l'onglet actif porte aria-current=page (liste, fiche, section)", () => {
    h.segments = [];
    expect(actifs(rendu())).toEqual(["Apporteurs"]);
    h.segments = ["0b1c2d3e-aaaa"]; // fiche [id]
    expect(actifs(rendu())).toEqual(["Apporteurs"]);
    h.segments = ["releves", "2026-11"];
    expect(actifs(rendu())).toEqual(["Relevés"]);
    h.segments = ["reprise-empreintes-iban"];
    expect(actifs(rendu())).toEqual(["Comptes bancaires"]);
  });

  it("les 7 pages orphelines sont à un clic : sous-liens des entreprises et des commissions", () => {
    h.segments = ["entreprises"];
    let html = rendu();
    expect(html).toContain(`href="${BASE}/entreprises/file-attente"`);
    expect(html).toContain(`href="${BASE}/entreprises/annulations"`);
    expect(actifs(html)).toEqual(["Entreprises présentées", "Présentations"]);

    h.segments = ["entreprises", "annulations"];
    expect(actifs(rendu())).toEqual(["Entreprises présentées", "Annulations"]);

    h.segments = ["commissions", "journal"];
    html = rendu();
    expect(html).toContain(`href="${BASE}/commissions/journal"`);
    expect(actifs(html)).toEqual(["Commissions", "Journal des autofactures"]);

    h.segments = ["releves"];
    expect(rendu()).not.toContain("/entreprises/file-attente");
  });

  it("sectionActive : segment inconnu = liste", () => {
    expect(sectionActive(undefined).libelle).toBe("Apporteurs");
    expect(sectionActive("registre").libelle).toBe("Registre");
    expect(sectionActive("modeles-emails").libelle).toBe("Modèles d'e-mails");
  });

  it("le menu latéral n'est pas modifié par ce lot : le groupe Apporteurs garde ses entrées", () => {
    const nav = readFileSync(path.join(process.cwd(), "src/lib/admin-nav.ts"), "utf8");
    for (const entree of ["", "/entreprises", "/commissions", "/releves", "/challenges"]) {
      expect(nav, entree).toContain("href: `${base}/apporteurs" + entree + "`");
    }
    // Le menu latéral ne reprend pas la sous-navigation : ses autres sections n'y sont pas ajoutées.
    for (const absente of ["/registre", "/modeles-emails", "/changements-de-compte"]) {
      expect(nav, absente).not.toContain("href: `${base}/apporteurs" + absente + "`");
    }
  });
});

describe("chargement par section", () => {
  it("chaque section a son loading.tsx (la barre reste, le contenu attend)", () => {
    for (const s of SECTIONS_APPORTEURS.filter((x) => x.segment !== "")) {
      expect(existsSync(path.join(RACINE, s.segment, "loading.tsx")), s.segment).toBe(true);
    }
  });

  it("aucun libellé de sous-lien ne double celui de sa section", () => {
    for (const s of SECTIONS_APPORTEURS)
      for (const l of s.sousLiens ?? []) expect(l.libelle, s.libelle).not.toBe(s.libelle);
  });
});
