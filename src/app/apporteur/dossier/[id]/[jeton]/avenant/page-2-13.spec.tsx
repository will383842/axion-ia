// La page d'acceptation, avenant n° 4 (2.13) : résumé, avenant rempli, contrat 2.13 complet, cases de l'article 7
// selon la version de départ, puces rendues à part. Contrat 2.13 éteint : rien à accepter.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fiche: null as { cle: string; sha256: string } | null,
  allume: true,
  allume12: true,
  allume13: true,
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
  prisma: {
    apporteurAvenant: {
      findFirst: vi.fn(async () => h.avenant),
      findMany: vi.fn(async () => []),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => h.allume,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-12", () => ({
  contrat2_12Actif: () => h.allume12,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-13", () => ({
  contrat2_13Actif: () => h.allume13,
}));
vi.mock("@/features/apporteurs-reseau/avenant/fiche-acceptee", () => ({
  ficheEnService: async () => h.fiche,
}));
vi.mock("./AcceptationAvenant", () => ({
  AcceptationAvenant: ({
    cases,
    version,
    ficheLue,
  }: {
    cases?: { cle: string }[];
    version: string;
    ficheLue?: string;
  }) => (
    <div
      data-testid="acceptation"
      data-version={version}
      data-fiche={ficheLue}
      data-cases={(cases ?? []).map((c) => c.cle).join(",")}
    />
  ),
}));

import Page from "./page";
import {
  TEXTE_AVENANT_2_13,
  TEXTE_AVENANT_2_13_SHA256,
  TEXTE_CONTRAT_2_13_SHA256,
} from "@/features/apporteurs-reseau/avenant/texte-avenant-2-13";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = () => ({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) });
const rendre = async () => renderToStaticMarkup(await Page(params()));

const proposer = (versionDepart: string) => {
  h.avenant = {
    id: "avenant-4",
    apporteurId: ID,
    statut: "propose",
    numero: 1,
    versionDepart,
    versionCible: "2.13",
    texteAvenant: TEXTE_AVENANT_2_13,
    texteAvenantSha256: TEXTE_AVENANT_2_13_SHA256,
    texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
    proposeAt: new Date("2027-02-01T10:00:00Z"),
    enregistreAt: null,
  };
};

beforeEach(() => {
  h.allume13 = true;
  h.fiche = { cle: "k", sha256: "s" };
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
  proposer("2.9");
});

describe("page de l'avenant n° 4", () => {
  it("résumé, avenant rempli, contrat 2.13, quatre cases en 2.9, puces à part", async () => {
    const html = await rendre();
    expect(html).toContain("Avenant n° 4");
    expect(html).toContain("Le contrat version 2.13 (texte complet)");
    expect(html).toContain("Ce qui change");
    expect(html).not.toMatch(/\{\{[A-Z_0-9]+\}\}/);
    expect(html).toContain(
      'data-cases="resume_lu,avenant_accepte,article_14_accepte,article_22_ter_confirme"',
    );
    expect(html).toContain('<span aria-hidden="true">•</span>');
    // Les accents graves qui entouraient les empreintes ne s'affichent plus.
    expect(html).not.toContain("`");
  });

  it("la fiche jointe s'ouvre avant d'accepter ; absente : rien à accepter", async () => {
    const html = await rendre();
    expect(html).toContain(
      `/apporteur/dossier/${ID}/jeton-valide/fiche-commissions?quel=proposee"`,
    );
    // L'empreinte de la fiche montrée part avec la réponse.
    expect(html).toContain('data-fiche="s"');
    h.fiche = null;
    expect(await rendre()).not.toContain('data-testid="acceptation"');
  });

  it("dit la conséquence d'un refus (8.3), avant et après ; aucun dièse affiché", async () => {
    const html = await rendre();
    expect(html).toContain("les challenges publiés après votre refus ne s&#x27;appliquent pas");
    expect(html).not.toContain("cela n&#x27;a aucune conséquence");
    expect(html).not.toContain("># ");
    h.avenant!["statut"] = "decline";
    const refuse = await rendre();
    expect(refuse).toContain("les challenges publiés après votre refus");
    expect(refuse).not.toContain("aucune conséquence");
  });

  it("2.11 : deux cases", async () => {
    proposer("2.11");
    expect(await rendre()).toContain('data-cases="resume_lu,avenant_accepte"');
  });

  it("contrat 2.13 éteint : rien à accepter", async () => {
    h.allume13 = false;
    const html = await rendre();
    expect(html).toContain("Cette mise à jour n&#x27;est pas encore prête à être lue");
    expect(html).not.toContain('data-testid="acceptation"');
  });
});
