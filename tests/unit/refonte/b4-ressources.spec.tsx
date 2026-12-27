/**
 * Espace ressources, vérification d'attestation, questionnaire client (refonte 2027, lot B4) : clés éteintes, un seul
 * h1, garde des valeurs interdites, aucun JavaScript client ajouté, branchement APRÈS `pageNouvelle` (ancien code gardé).
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { trouverInterdits } from "./outils/garde-valeurs";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => true),
  avecApercu: (_id: string, m: unknown) => m,
}));
vi.mock("@/components/espace-ressources/RessourcesLogoutButton", () => ({
  RessourcesLogoutButton: () => <button data-test="quitter" />,
}));
vi.mock("@/components/espace-ressources/RessourcesLoginForm", () => ({
  RessourcesLoginForm: ({
    entete,
    avant,
  }: {
    entete?: React.ReactNode;
    avant?: React.ReactNode;
  }) => (
    <>
      {entete}
      <form data-test="connexion">{avant}</form>
    </>
  ),
}));
vi.mock("@/app/questionnaire/rappels/[id]/[jeton]/actions", () => ({
  arreterRappelsAction: vi.fn(),
}));

import { Connexion2027 } from "@/app/[locale]/espace-ressources/connexion/_v2027/Connexion";
import { MesDocuments2027 } from "@/app/[locale]/espace-ressources/_v2027/MesDocuments";
import { MesRessources2027 } from "@/app/[locale]/mes-ressources/_v2027/MesRessources";
import { Verification2027 } from "@/app/[locale]/verifier-attestation/[token]/_v2027/Verification";
import { Coquille2027, EcranDeFin2027 } from "@/app/questionnaire/[id]/[jeton]/_v2027/Coquille2027";
import { Rappels2027 } from "@/app/questionnaire/rappels/[id]/[jeton]/_v2027/Rappels2027";
import { REFONTE } from "@/lib/refonte/pages";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");

const INTERDITS_LOT: ReadonlyArray<[string, RegExp]> = [
  ["Qualiopi", /qualiopi/i],
  ["certifié", /certifi/i],
  ["Axion-IA seul", /Axion-IA(?!\.com)/],
  ["offert / garanti", /offert|garanti/i],
  ["Grenoble", /grenoble/i],
  ["jours ouvrés", /jours? ouvr/i],
];

const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

const DOC = {
  documentId: "d1",
  versionId: "v1",
  interventionSlug: "p-a",
  interventionLabel: "Prestation exemple A",
  famille: "formation",
  titre: "Programme",
  version: 3,
  sourceFormat: "docx",
  hasSource: true,
  hasPdf: true,
  changeNote: null,
  publishedAt: null,
};

const verif = (statut: "annule" | "remplace" | "valide") => ({
  statut,
  typeLabel: "Attestation de fin de formation",
  numero: "ATT-EXEMPLE-0001",
  emisLe: "12 mars 2027",
  copie: statut === "valide",
  annuleLe: statut === "annule" ? "20 mars 2027" : null,
  annuleMotif: statut === "annule" ? "Motif d’exemple" : null,
  remplaceePar: statut === "valide" ? null : "ATT-EXEMPLE-0002",
  formation: { titre: "Formation exemple", date: "1 mars 2027" },
  stagiaire: "Prénom N.",
});

describe("un seul en-tête et un seul pied (recette en ligne du 27/12/2026)", () => {
  const css = lire("public/refonte/pages/espaces-connectes.css");
  // Une règle par page : jsdom ne sait pas lire un `:is()` imbriqué dans `:has()` et fait échouer les tests d'écran.
  const regles = ["espace-ressources", "verifier-attestation"].map(
    (page) =>
      css
        .split("\n")
        .find((l) => l.startsWith(`body:has(.p27[data-page="${page}"]) :is(`))
        ?.match(/ :is\(([^{]*)\)\{display:none !important\}$/)?.[1] ?? "",
  );

  it("l'en-tête, le menu du téléphone et le pied du site sont masqués sur l'espace ressources et la vérification", () => {
    for (const regle of regles) {
      expect(regle.split(",")).toEqual([
        '[data-chrome="entete-public"]',
        '[data-chrome="pied-public"]',
        ".nv-drawer",
        ".nv-scrim",
      ]);
    }
    expect(lire("src/components/nav/v2027/HeaderV2027.tsx")).toContain(
      'data-chrome="entete-public"',
    );
    expect(lire("src/components/nav/v2027/FooterV2027.tsx")).toContain('data-chrome="pied-public"');
  });

  it("chaque page porte le repère, un seul logo, et ce logo ramène à l'accueil", () => {
    const vues = pages().filter(([nom]) =>
      /^(documents|connexion|ressources|valide|annule|remplace)/.test(nom),
    );
    expect(vues.length).toBeGreaterThanOrEqual(8);
    for (const [nom, complet] of vues) {
      // Sans les feuilles écrites dans la page : la règle ci-dessus contient elle-même le repère.
      const html = complet.replace(/<style[\s\S]*?<\/style>/g, "");
      expect(html, nom).toMatch(/data-page="(espace-ressources|verifier-attestation)"/);
      expect(html.match(/class="logo-img"/g), nom).toHaveLength(1);
      const lien = /<a[^>]*class="logo"[^>]*>/.exec(html)?.[0] ?? "";
      expect(lien, nom).toContain('href="/fr"');
      expect(lien, nom).toContain('aria-label="Axion-IA.com, accueil"');
      // Le pied du site est masqué : le retrait du consentement passe dans celui de l'espace.
      expect(html.match(/href="\/fr\/preferences-cookies"/g), nom).toHaveLength(1);
      if (/^(valide|annule|remplace)/.test(nom)) {
        expect(html, nom).toContain('href="/fr/mentions-legales"');
      }
    }
  });

  it("« Mes ressources » : « Quitter » ferme la session, et les deux entrées sont au téléphone", () => {
    const html = renderToStaticMarkup(
      <MesRessources2027 personne="a@b.fr" ressources={[]} quitter={async () => {}} />,
    ).replace(/<style[\s\S]*?<\/style>/g, "");
    expect(html).toMatch(
      /<form[^>]*><button type="submit" class="quit" aria-label="Quitter l’espace"/,
    );
    expect(html).toContain('href="/fr/espace-ressources"');
    expect(css).toMatch(
      /@media \(max-width:767px\)\{[^@]*\.nav-d\.n2:has\(\.ni \+ \.ni\)\{display:flex/,
    );
    expect(lire("src/app/[locale]/mes-ressources/page.tsx")).toContain("quitter={signOutAction}");
  });

  it("le questionnaire à jeton garde un logo sans lien vers le site", () => {
    const [, html] = pages().find(([nom]) => nom === "merci") ?? ["", ""];
    expect(html).toContain('class="logo-img"');
    expect(html).not.toContain('class="logo"');
  });
});

function pages(): Array<[string, string]> {
  return [
    ["documents", renderToStaticMarkup(<MesDocuments2027 documents={[DOC]} personne="a@b.fr" />)],
    ["documents vide", renderToStaticMarkup(<MesDocuments2027 documents={[]} personne="a@b.fr" />)],
    ["connexion", renderToStaticMarkup(<Connexion2027 lienInvalide />)],
    [
      "ressources",
      renderToStaticMarkup(
        <MesRessources2027
          personne="a@b.fr"
          ressources={[
            {
              entryId: "e1",
              titre: "Guide d’exemple",
              extrait: "Une ligne.",
              type: "guide",
              audience: "client",
              href: "/fr/x",
              typeLibelle: "Guide",
            },
          ]}
        />,
      ),
    ],
    [
      "ressources vide",
      renderToStaticMarkup(<MesRessources2027 personne={null} ressources={[]} />),
    ],
    ["valide", renderToStaticMarkup(<Verification2027 d={verif("valide")} />)],
    ["annule", renderToStaticMarkup(<Verification2027 d={verif("annule")} />)],
    ["remplace", renderToStaticMarkup(<Verification2027 d={verif("remplace")} />)],
    [
      "merci",
      renderToStaticMarkup(
        <Coquille2027>
          <EcranDeFin2027 variante="merci" />
        </Coquille2027>,
      ),
    ],
    [
      "deja",
      renderToStaticMarkup(
        <Coquille2027>
          <EcranDeFin2027 variante="deja" />
        </Coquille2027>,
      ),
    ],
    [
      "invalide",
      renderToStaticMarkup(
        <Coquille2027>
          <EcranDeFin2027 variante="invalide" />
        </Coquille2027>,
      ),
    ],
    [
      "rappels",
      renderToStaticMarkup(
        <Rappels2027 id="ID" jeton="j" essai={false} erreur="trop" fait={false} />,
      ),
    ],
    [
      "rappels fait",
      renderToStaticMarkup(<Rappels2027 id="ID" jeton="j" essai fait erreur={null} />),
    ],
  ];
}

describe("interrupteurs", () => {
  it("les trois clés sont posées et allumées (allumage des pages à jeton)", () => {
    for (const k of ["espace-ressources", "verifier-attestation", "questionnaire-client"] as const)
      expect(REFONTE.pages[k]).toBe("nouvelle");
  });

  it("chaque route branche le nouveau corps APRÈS pageNouvelle (ancien code gardé)", () => {
    for (const [f, cle] of [
      ["src/app/[locale]/espace-ressources/page.tsx", "espace-ressources"],
      ["src/app/[locale]/espace-ressources/layout.tsx", "espace-ressources"],
      ["src/app/[locale]/espace-ressources/connexion/page.tsx", "espace-ressources"],
      ["src/app/[locale]/mes-ressources/page.tsx", "espace-ressources"],
      ["src/app/[locale]/verifier-attestation/[token]/page.tsx", "verifier-attestation"],
      ["src/app/questionnaire/[id]/[jeton]/page.tsx", "questionnaire-client"],
      ["src/app/questionnaire/[id]/[jeton]/not-found.tsx", "questionnaire-client"],
      ["src/app/questionnaire/rappels/[id]/[jeton]/page.tsx", "questionnaire-client"],
    ] as const) {
      const src = lire(f);
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
    }
  });
});

describe("rendu", () => {
  it("un seul h1 par écran, aucune valeur interdite, texte lisible", () => {
    for (const [nom, html] of pages()) {
      expect(html.match(/<h1[\s>]/g) ?? [], nom).toHaveLength(1);
      expect(html, nom).toContain('data-refonte="2027"');
      const t = texteDe(html);
      expect(trouverInterdits(t), nom).toEqual([]);
      for (const [motif, re] of INTERDITS_LOT) expect(re.test(t), `${nom} : ${motif}`).toBe(false);
    }
  });

  it("la vérification garde trois états exclusifs", () => {
    const v = texteDe(renderToStaticMarkup(<Verification2027 d={verif("valide")} />));
    expect(v).toContain("Document authentique");
    expect(v).not.toContain("ne fait plus foi");
    const a = texteDe(renderToStaticMarkup(<Verification2027 d={verif("annule")} />));
    expect(a).toContain("ne fait plus foi");
    expect(a).toContain("Motif d’exemple");
    expect(a).not.toContain("Document authentique");
    const r = texteDe(renderToStaticMarkup(<Verification2027 d={verif("remplace")} />));
    expect(r).toContain("ATT-EXEMPLE-0002");
    expect(r).not.toContain("Document authentique");
  });

  it("les liens de téléchargement et les formulaires existants sont conservés", () => {
    const d = renderToStaticMarkup(<MesDocuments2027 documents={[DOC]} personne="a@b.fr" />);
    expect(d).toContain("/telecharger/v1");
    expect(d).toContain('data-test="quitter"');
    expect(renderToStaticMarkup(<Connexion2027 lienInvalide={false} />)).toContain(
      'data-test="connexion"',
    );
    const r = renderToStaticMarkup(
      <Rappels2027 id="ID" jeton="j" essai={false} erreur={null} fait={false} />,
    );
    expect(r).toContain('name="jeton"');
    expect(r).toContain('name="questionnaireId"');
  });
});

describe("technique", () => {
  it("aucun « use client » dans les dossiers _v2027, aucune couleur en dur dans les feuilles", () => {
    const dossiers = [
      "src/app/[locale]/espace-ressources/_v2027",
      "src/app/[locale]/espace-ressources/connexion/_v2027",
      "src/app/[locale]/mes-ressources/_v2027",
      "src/app/[locale]/verifier-attestation/[token]/_v2027",
      "src/app/questionnaire/[id]/[jeton]/_v2027",
      "src/app/questionnaire/rappels/[id]/[jeton]/_v2027",
      "src/components/espace-ressources/v2027",
    ];
    for (const d of dossiers)
      for (const f of readdirSync(resolve(RACINE, d)))
        expect(lire(`${d}/${f}`), `${d}/${f}`).not.toMatch(/["']use client["']/);
    for (const css of ["ressources-attestation"])
      expect(lire(`public/refonte/pages/${css}.css`)).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it("aucune feuille ne cache le logo : c'est le seul en-tête de ces pages", () => {
    for (const css of ["ressources-attestation", "espaces-connectes"])
      expect(lire(`public/refonte/pages/${css}.css`), css).not.toMatch(
        /\.logo(?:-img)?\b[^{}]*\{[^}]*(?:display:\s*none|visibility:\s*hidden)/,
      );
  });

  it("les pages restent noindex", () => {
    expect(lire("src/app/[locale]/espace-ressources/layout.tsx")).toContain("index: false");
    expect(lire("src/app/[locale]/verifier-attestation/[token]/page.tsx")).toContain(
      "index: false",
    );
    expect(lire("src/app/questionnaire/layout.tsx")).toContain("index: false");
  });
});
