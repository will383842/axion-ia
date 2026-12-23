/**
 * I0b-S1 — un gabarit qui ne part pas ne s'affiche jamais « actif », et les deux
 * pages qui comptent les gabarits tirent leur nombre de la même source.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  lireEtatsTextes: vi.fn(),
  session: { user: { id: "u-1", role: "admin" } },
}));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/server/email/textes-valides-lecture", () => ({
  lireEtatsTextes: () => d.lireEtatsTextes(),
}));
vi.mock("@/server/email/compteurs-gabarits", () => ({
  COMPTEURS_VIDES: { envoyes: 0, echecs: 0, rebonds: 0 },
  FENETRE_COMPTEURS_JOURS: 30,
  lireCompteursGabarits: () => Promise.resolve(null),
}));

import { EMAIL_TEMPLATE_NAMES } from "@/lib/email/templates";
import { NOMS_GABARITS_DORMANTS } from "@/lib/email/gabarits-dormants";
import { GABARITS_FINANCEMENT_TIERS_EN_SOMMEIL } from "@/server/qualiopi/financements/sommeil";
import { TEXTES_FORMATEURS_A_VALIDER } from "@/server/email/textes-formateurs-a-valider";
import type { EmailJobName } from "@/server/queue/types";
import { CATALOGUE, etatGabarit, NOMS_GABARITS } from "@/server/email/apercu/catalogue";
import PageGabarit from "../[nom]/page";
import PageListe from "../page";

// Un gabarit formateur à valider, dont le texte de base est dans la liste.
const FORMATEUR = TEXTES_FORMATEURS_A_VALIDER.find(
  (t) => t.variante === undefined && CATALOGUE[t.gabarit as EmailJobName].source !== null,
)!.gabarit as EmailJobName;

beforeEach(() => {
  vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "false");
  d.lireEtatsTextes.mockResolvedValue({ valides: new Set(), aRevalider: new Set() });
});
afterEach(() => vi.unstubAllEnvs());

async function rendreGabarit(nom: string): Promise<string> {
  const el = (await PageGabarit({
    params: Promise.resolve({ adminPrefix: "p", nom }),
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  return renderToStaticMarkup(el);
}

/** Le bandeau d'en-tête seul : la carte « Validation du texte » a ses propres badges. */
const badges = (html: string): string => html.slice(0, html.indexOf("Quand il part"));

describe("etatGabarit", () => {
  it("un gabarit sans appelant est en sommeil", () => {
    expect(etatGabarit("payment-link", null)).toBe("en-sommeil");
  });

  it("chaque sommeil décidé est en sommeil, même si la fiche avait une source", () => {
    for (const nom of NOMS_GABARITS_DORMANTS) {
      expect(etatGabarit(nom as EmailJobName, null)).toBe("en-sommeil");
    }
    const fiche = CATALOGUE["payment-link"] as { source: string | null };
    const source = fiche.source;
    try {
      fiche.source = "server/x.ts";
      expect(etatGabarit("payment-link", null)).toBe("en-sommeil");
    } finally {
      fiche.source = source;
    }
  });

  it("les e-mails de financement coupés sont en sommeil, et actifs une fois rallumés", () => {
    for (const nom of GABARITS_FINANCEMENT_TIERS_EN_SOMMEIL) {
      expect(etatGabarit(nom, null)).toBe("en-sommeil");
    }
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "true");
    expect(etatGabarit(GABARITS_FINANCEMENT_TIERS_EN_SOMMEIL[0], null)).toBe("actif");
  });

  it("un texte formateur non validé attend sa validation", () => {
    expect(etatGabarit(FORMATEUR, false)).toBe("en-attente-de-validation");
    expect(etatGabarit(FORMATEUR, true)).toBe("actif");
    expect(etatGabarit(FORMATEUR, null)).toBe("actif");
  });
});

describe("les pages de la console", () => {
  it("la page d'un gabarit en sommeil ne dit pas « Actif »", async () => {
    const h = badges(await rendreGabarit("force-majeure-notice"));
    expect(h).toContain("En sommeil");
    expect(h).not.toMatch(/>\s*actif\s*</i);
  });

  it("la page d'un texte formateur non validé ne dit pas « Actif »", async () => {
    const h = badges(await rendreGabarit(FORMATEUR));
    expect(h).toContain("En attente de validation");
    expect(h).not.toMatch(/>\s*actif\s*</i);
  });

  it("la liste compte les actifs, les sommeils et les attentes avec le même calcul", async () => {
    const el = (await PageListe({
      params: Promise.resolve({ adminPrefix: "p" }),
    })) as ReactElement;
    const h = renderToStaticMarkup(el);
    const valide = new Map(
      TEXTES_FORMATEURS_A_VALIDER.filter((t) => t.variante === undefined).map((t) => [
        t.gabarit as string,
        false,
      ]),
    );
    const etats = NOMS_GABARITS.map((n) => etatGabarit(n, valide.get(n) ?? null));
    const nb = (e: string): number => etats.filter((x) => x === e).length;
    expect(h).toContain(`${NOMS_GABARITS.length} gabarits`);
    expect(h).toContain(`${nb("actif")} actifs`);
    expect(h).toContain(`${nb("en-sommeil")} en sommeil`);
    expect(h).toContain(`${nb("en-attente-de-validation")} en attente de validation`);
    expect(h).not.toContain("dormants");
  });
});

describe("une seule source pour le nombre de gabarits", () => {
  it("le catalogue et le registre de rendu nomment les mêmes gabarits", () => {
    expect([...NOMS_GABARITS].sort()).toEqual([...EMAIL_TEMPLATE_NAMES].sort());
  });

  it("« E-mails envoyés » compte sur le catalogue", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/emails-envoyes/page.tsx"),
      "utf8",
    );
    expect(page).not.toContain("EMAIL_TEMPLATE_NAMES");
    expect(page).toContain("NOMS_GABARITS.length");
  });
});
