// La page d'acceptation, avenant n° 2 (2.11) : d'abord le résumé (y compris ce qui est moins favorable), puis le
// texte de l'avenant REMPLI, le contrat 2.11 complet, puis les quatre cases ; aucun mot technique pour le code du
// texte. Contrat 2.11 éteint : rien ne s'accepte (« bientôt disponible »), même avec une ligne 2.11.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  dossier: null as Record<string, unknown> | null,
  avenant: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useParams: () => ({}),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurAvenant: { findFirst: vi.fn(async () => h.avenant) } },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => h.allume,
}));
vi.mock("./AcceptationAvenant", () => ({
  AcceptationAvenant: ({ cases, version }: { cases?: { cle: string }[]; version: string }) => (
    <div
      data-testid="acceptation"
      data-version={version}
      data-cases={(cases ?? []).map((c) => c.cle).join(",")}
    />
  ),
}));

import Page from "./page";
import { RESUME_CE_QUI_CHANGE } from "@/features/apporteurs-reseau/avenant/resume-changements";
import {
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "@/features/apporteurs-reseau/avenant/texte-avenant-2-11";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = () => ({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) });

beforeEach(() => {
  h.allume = true;
  h.dossier = {
    id: ID,
    statut: "signe",
    prenom: "Camille",
    nom: "Essai",
    siren: "552100554",
    siret: null,
    statutJuridique: "micro_entrepreneur",
    adresse: "1 rue fictive, 38000 Grenoble",
    denomination: null,
    signeParSocieteAt: new Date("2026-06-01T10:00:00Z"),
    contratSigneSha256: "c".repeat(64),
  };
  h.avenant = {
    id: "avenant-2",
    apporteurId: ID,
    statut: "propose",
    numero: 2,
    versionDepart: "2.8",
    versionCible: "2.11",
    texteAvenant: TEXTE_AVENANT_2_11,
    texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
    texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
    proposeAt: new Date("2027-02-01T10:00:00Z"),
    enregistreAt: null,
  };
});

const rendre = async () => renderToStaticMarkup(await Page(params()));
const ordre = (html: string, ...morceaux: string[]) => morceaux.map((m) => html.indexOf(m));

describe("page de l'avenant n° 2", () => {
  it("résumé, avenant rempli, contrat 2.11 complet, puis les quatre cases, dans cet ordre", async () => {
    const html = await rendre();
    const resume = RESUME_CE_QUI_CHANGE["2.11"]?.[1] ?? "";
    const positions = ordre(
      html,
      "Ce qui change",
      "Avenant n° 2 — passage au contrat",
      "Le contrat version 2.11 (texte complet)",
      'data-testid="acceptation"',
    );
    for (const p of positions) expect(p).toBeGreaterThan(-1);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html).toContain("moins favorable");
    expect(html).toContain(resume.slice(0, 60).replace(/'/g, "&#x27;"));
    expect(html).toContain(
      'data-cases="resume_lu,avenant_accepte,article_14_accepte,article_22_ter_confirme"',
    );
    expect(html).toContain('data-version="2.11"');
  });

  it("les tableaux du contrat sont atteignables au clavier (région nommée)", async () => {
    const html = await rendre();
    expect(html).toContain('aria-label="Tableau du contrat, défilement horizontal"');
    expect(html).toContain('tabindex="0" role="region"');
  });

  it("l'avenant se lit rempli au nom de l'apporteur ; aucun « SHA-256 » à l'écran", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/\{\{[A-Z_0-9]+\}\}/);
    expect(html).toContain("Camille ESSAI");
    expect(html).not.toContain("SHA-256");
    expect(html).toContain("Code qui identifie ce texte");
  });

  it("page ouverte un jour : la date d'acceptation n'est pas celle du jour, elle est annoncée « date de votre acceptation »", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-02-03T10:00:00Z"));
      const html = await rendre();
      expect(html).toContain("acceptation électronique du date de votre acceptation");
      expect(html).not.toContain("3 février 2027");
      // Le lendemain, le même écran dit la même chose : rien à corriger, aucune date ne dérive.
      vi.setSystemTime(new Date("2027-02-04T10:00:00Z"));
      expect(await rendre()).toBe(html);
    } finally {
      vi.useRealTimers();
    }
  });

  it("contrat 2.11 éteint : rien ne s'accepte", async () => {
    h.allume = false;
    const html = await rendre();
    expect(html).toContain("Cette mise à jour n&#x27;est pas encore prête à être lue");
    expect(html).not.toContain('data-testid="acceptation"');
  });
});
