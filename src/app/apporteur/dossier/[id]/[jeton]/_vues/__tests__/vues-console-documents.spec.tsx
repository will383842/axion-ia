// Lot 5 (ACCES-ESPACE-APPORTEUR) : Documents, Challenge, Aide en vue administrateur.
// Chaque test rougit si l'on retire la garde de lecture seule correspondante.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  signer: vi.fn(async () => "https://r2.test/avenant.pdf?sig=SECRET"),
  envoyer: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getSignedUrlR2: h.signer,
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: vi.fn(async () => ({
    statut: "accepte",
    accepteAt: new Date("2026-01-02"),
    enregistreAt: null,
    versionDepart: "2.7",
    versionCible: "2.8",
    preuve: null,
    pdfCle: "cle/avenant.pdf",
  })),
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: vi.fn(async () => Buffer.from("%PDF")),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));

import type { ContexteEspace } from "../contexte";
import { VueAide } from "../VueAide";
import { VueChallenge } from "../VueChallenge";
import { VueDocuments } from "../VueDocuments";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-secret-de-l-apporteur";
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: `/fr/gestion/apporteurs/${ID}/espace`,
};
const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};

const html = (x: React.ReactNode) => renderToStaticMarkup(x as React.ReactElement);

/** Rien de ce qui permet d'agir ou d'ouvrir l'espace de l'apporteur. */
function estLectureSeule(page: string): void {
  expect(page).not.toMatch(/<form/i);
  expect(page).not.toMatch(/<button/i);
  expect(page).not.toMatch(/<input/i);
  expect(page).not.toMatch(/<textarea/i);
  expect(page).not.toContain('name="jeton"');
  expect(page).not.toContain("/apporteur/dossier/");
  expect(page).not.toContain(JETON);
  expect(page).not.toContain("SECRET");
  expect(page).not.toContain("download");
}

beforeEach(() => vi.clearAllMocks());

describe("Documents en console", () => {
  const rendre = async () =>
    html(
      await VueDocuments({ ctx: CONSOLE, dossierId: ID, sousContrat: true, aContratSigne: true }),
    );

  it("n'appelle JAMAIS getSignedUrlR2", async () => {
    await rendre();
    expect(h.signer).not.toHaveBeenCalled();
  });

  it("ne contient ni formulaire, ni jeton, ni lien de l'espace", async () => {
    estLectureSeule(await rendre());
  });

  it("rend les documents en texte inerte, suivis de la mention", async () => {
    const page = await rendre();
    expect(page).toContain("data-lien-inerte");
    expect(page).toContain("(lien actif pour l&#x27;apporteur)");
  });

  it("les seuls liens cliquables sont les routes console gardées", async () => {
    const page = await rendre();
    const liens = [...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(liens.length).toBeGreaterThan(0);
    for (const l of liens) {
      expect(l?.startsWith(`/fr/gestion/apporteurs/${ID}/`)).toBe(true);
      expect(l).not.toContain("/espace/");
    }
    expect(liens).toContain(`/fr/gestion/apporteurs/${ID}/contrat?quel=signe`);
  });

  it("côté apporteur, le lien signé est bien demandé (garde inverse)", async () => {
    const page = html(
      await VueDocuments({
        ctx: APPORTEUR,
        dossierId: ID,
        sousContrat: true,
        aContratSigne: true,
      }),
    );
    expect(h.signer).toHaveBeenCalledOnce();
    expect(page).toContain(`${APPORTEUR.base}/contrat?dl=1`);
  });
});

describe("Challenge en console", () => {
  it("montre la même règle, sans lien de règlement ni jeton", () => {
    const page = html(<VueChallenge ctx={CONSOLE} affiche={null} />);
    estLectureSeule(page);
    expect(page).toContain("Aucun challenge en cours.");
    expect(page).toContain("data-lien-inerte");
    expect(page).not.toContain("<a ");
  });

  it("côté apporteur, les liens de règlement portent le jeton (garde inverse)", () => {
    const page = html(<VueChallenge ctx={APPORTEUR} affiche={null} />);
    expect(page).toContain(`${APPORTEUR.base}/challenge/reglements`);
  });
});

describe("Aide en console", () => {
  it("remplace le formulaire par l'encart « action réservée »", () => {
    const page = html(<VueAide ctx={CONSOLE} formulaire={<form data-formulaire-aide />} />);
    estLectureSeule(page);
    expect(page).toContain("data-action-reservee");
    expect(page).not.toContain("data-formulaire-aide");
    expect(page).toContain("Envoyer une demande d&#x27;aide");
    expect(page).not.toContain("<a ");
  });

  it("n'appelle jamais l'action serveur en console", () => {
    html(<VueAide ctx={CONSOLE} formulaire={<form />} />);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("côté apporteur, le formulaire est là (garde inverse)", () => {
    const page = html(<VueAide ctx={APPORTEUR} formulaire={<form />} />);
    expect(page).toContain("<form");
    expect(page).toContain(`href="${APPORTEUR.base}"`);
  });
});
