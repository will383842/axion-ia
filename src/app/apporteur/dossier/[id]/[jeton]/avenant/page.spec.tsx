// La page d'acceptation de l'avenant 2.8 : même garde de jeton que l'espace, réservée aux
// apporteurs signés avec un avenant « propose » ; elle montre l'avenant personnalisé, le
// tableau des changements, le texte 2.8 complet et les 2 cases de l'article 7.
import { renderToStaticMarkup } from "react-dom/server";
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  avenant: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (vers: string) => {
    throw new Error(`NEXT_REDIRECT ${vers}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useParams: () => ({}),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findFirst: vi.fn(async () => h.avenant),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", async () => {
  const { createHash } = await import("node:crypto");
  return {
    empreinte: (t: string) => createHash("sha256").update(t, "utf8").digest("hex"),
    texteDuContrat: () => "CONTRAT-2.8-COMPLET",
  };
});
vi.mock("./AcceptationAvenant", () => ({
  AcceptationAvenant: ({ empreinteLue }: { empreinteLue: string }) => (
    <div data-testid="acceptation" data-empreinte={empreinteLue} />
  ),
}));

import Page, { metadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const TEXTE_AVENANT = "| Article | Avant | Après |\n| --- | --- | --- |\n| 7.2 | … | … |";
const SHA = createHash("sha256").update(TEXTE_AVENANT, "utf8").digest("hex");
const PROPOSE_AT = new Date("2026-11-28T12:00:00.000Z");

const params = () => ({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) });

const dossierSigne = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "signe",
  prenom: "Camille",
  nom: "Test",
  siren: "123456789",
  siret: null,
  statutJuridique: "micro_entrepreneur",
  adresse: "1 rue fictive, 38000 Grenoble",
  denomination: null,
  ...extra,
});

const avenantPropose = (extra: Record<string, unknown> = {}) => ({
  id: "avenant-1",
  apporteurId: ID,
  statut: "propose",
  numero: 1,
  versionDepart: "2.6",
  versionCible: "2.8",
  texteAvenant: TEXTE_AVENANT,
  texteAvenantSha256: SHA,
  proposeAt: PROPOSE_AT,
  enregistreAt: null,
  ...extra,
});

const texte = (x: string) => x.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(() => {
  h.dossier = dossierSigne();
  h.avenant = avenantPropose();
});

describe("la page d'acceptation de l'avenant", () => {
  it("noindex, nofollow", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });

  it("dossier retiré (restreint) : retour à l'accueil du dossier, rien à accepter", async () => {
    h.dossier = dossierSigne({ restreint: true });
    avenantPropose();
    await expect(Page(params())).rejects.toThrow(/^NEXT_REDIRECT/);
  });

  it.each([
    ["lien invalide", () => void (h.dossier = null), () => avenantPropose()],
    [
      "dossier non signé",
      () => void (h.dossier = dossierSigne({ statut: "dossier_en_cours" })),
      () => avenantPropose(),
    ],
  ])("%s : page neutre (404)", async (_cas, preparerDossier, preparerAvenant) => {
    preparerDossier();
    preparerAvenant();
    await expect(Page(params())).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it.each([
    ["aucun avenant", () => null],
    ["avenant retiré", () => avenantPropose({ statut: "retire" })],
  ])("%s : « Aucune mise à jour ne vous attend. », sans formulaire", async (_cas, avenant) => {
    h.avenant = avenant();
    const html = renderToStaticMarkup(await Page(params()));
    expect(texte(html)).toContain("Aucune mise à jour ne vous attend.");
    expect(html).not.toContain('data-testid="acceptation"');
    expect(html).not.toContain("CONTRAT-2.8-COMPLET");
  });

  it("le titre du texte de l'avenant s'affiche en titre, sans le signe #", async () => {
    h.avenant = avenantPropose({
      texteAvenant: `# Avenant n° 1 — titre de test\n\n${TEXTE_AVENANT}`,
    });
    const html = renderToStaticMarkup(await Page(params()));
    expect(html).toMatch(/<h3[^>]*>Avenant n° 1 — titre de test<\/h3>/);
    expect(texte(html)).not.toContain("# Avenant");
  });

  it("IMP-34 : « Ce qui change » en 3 lignes, en tête, avant les changements détaillés", async () => {
    const t = texte(renderToStaticMarkup(await Page(params())));
    expect(t).toContain("Ce qui change");
    expect(t.indexOf("Ce qui change")).toBeLessThan(t.indexOf("Les changements"));
    const html = renderToStaticMarkup(await Page(params()));
    const bloc = /id="avenant-resume".*?<\/section>/s.exec(html)![0];
    expect(bloc.match(/<li>/g)).toHaveLength(3);
  });

  it("IMP-34 : version 2.11 sans texte complet affichable : rien à accepter, ni cases ni bouton", async () => {
    h.avenant = avenantPropose({ versionCible: "2.11" });
    const html = renderToStaticMarkup(await Page(params()));
    const t = texte(html);
    expect(t).toContain("Bientôt disponible");
    expect(t).not.toContain("CONTRAT-2.8-COMPLET");
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain("data-barre-avenant");
  });

  it("IMP-34 : après acceptation, la version est celle de l'avenant (phrase interpolée)", async () => {
    h.avenant = avenantPropose({ statut: "accepte", versionCible: "2.11" });
    const t = texte(renderToStaticMarkup(await Page(params())));
    expect(t).toContain("La version 2.11 de votre contrat");
    expect(t).not.toContain("${");
  });

  it("IMP-34 : version inconnue (9.9) : rien d'inventé, rien à accepter", async () => {
    h.avenant = avenantPropose({ versionCible: "9.9" });
    const html = renderToStaticMarkup(await Page(params()));
    expect(html).not.toContain("avenant-resume");
    expect(html).not.toContain('type="checkbox"');
    expect(texte(html)).toContain("Bientôt disponible");
  });

  it("avenant proposé : version signée, date, empreinte, changements, texte 2.8, cases", async () => {
    const html = renderToStaticMarkup(await Page(params()));
    const t = texte(html);
    expect(t).toContain("Une mise à jour de votre contrat vous est proposée");
    expect(t).toContain("2.6"); // version signée
    expect(t).toContain("28 novembre 2026"); // date de proposition (Europe/Paris)
    expect(t).toContain(SHA); // empreinte SHA-256 du texte
    expect(t).toContain("Les changements");
    expect(t).toContain("Le contrat version 2.8");
    expect(t).toContain("CONTRAT-2.8-COMPLET");
    // L'empreinte affichée est transmise au formulaire d'acceptation.
    expect(html).toContain(`data-empreinte="${SHA}"`);
  });

  it("déjà décliné : l'état « vous gardez votre version », sans formulaire", async () => {
    h.avenant = avenantPropose({ statut: "decline" });
    const html = renderToStaticMarkup(await Page(params()));
    const t = texte(html);
    expect(t).toContain("Vous gardez votre version actuelle");
    expect(t).toContain("aucune conséquence");
    // Article 8.4 : un refus n'est pas une impasse, on peut revenir sur son choix.
    expect(t).toContain("nous vous proposerons à nouveau la mise à jour");
    expect(html).not.toContain('data-testid="acceptation"');
  });

  it("déjà accepté mais pas enregistré : « acceptation bien reçue », sans formulaire", async () => {
    h.avenant = avenantPropose({ statut: "accepte", enregistreAt: null });
    const html = renderToStaticMarkup(await Page(params()));
    const t = texte(html);
    // L'acceptation est reçue, pas encore enregistrée : la date d'effet n'est pas acquise.
    expect(t).toContain("Votre acceptation est bien reçue");
    expect(t).not.toContain("Votre acceptation est enregistrée");
    expect(t).toContain("vous indiquera par e-mail");
    expect(t).not.toContain("Elle prend effet le");
    expect(html).not.toContain('data-testid="acceptation"');
  });

  it("accepté : la date et l'heure (Paris) de l'acceptation sont dites ; absentes, rien n'est inventé", async () => {
    h.avenant = avenantPropose({
      statut: "accepte",
      enregistreAt: null,
      accepteAt: new Date("2026-12-21T10:15:00.000Z"),
    });
    const t = texte(renderToStaticMarkup(await Page(params())));
    expect(t).toMatch(/Vous l\S{1,6}avez accepté le 21 décembre 2026 à 11 h 15 \(heure de Paris\)/);
    h.avenant = avenantPropose({ statut: "accepte", enregistreAt: null, accepteAt: null });
    expect(texte(renderToStaticMarkup(await Page(params())))).not.toContain("accepté le");
  });

  it("enregistré : « acceptation enregistrée » et date d'effet, sans formulaire", async () => {
    h.avenant = avenantPropose({
      statut: "enregistre",
      enregistreAt: new Date("2026-12-01T12:00:00.000Z"),
    });
    const html = renderToStaticMarkup(await Page(params()));
    const t = texte(html);
    expect(t).toContain("Votre acceptation est enregistrée");
    // Date d'effet fixée : seule celle-ci est annoncée, sans renvoi contradictoire à un e-mail.
    expect(t).toContain("Elle prend effet le 1er décembre 2026");
    expect(t).not.toContain("vous indiquera par e-mail");
    expect(html).not.toContain('data-testid="acceptation"');
  });
});
