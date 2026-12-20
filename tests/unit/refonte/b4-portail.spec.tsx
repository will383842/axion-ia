/**
 * Portail stagiaire v2027 (B4) : interrupteur éteint, branchement APRÈS `pageNouvelle`, un seul h1 par écran,
 * garde des valeurs interdites, aucun JavaScript client ajouté (présentation serveur seulement).
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { trouverInterdits } from "./outils/garde-valeurs";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => true),
  avecApercu: (_id: string, m: unknown) => m,
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import {
  AccesInvalide2027,
  DemanderAcces2027,
  Enquete2027,
  EnqueteNonReconnue2027,
  FeuilleEmargement2027,
  LienEmargement2027,
  MessageSigner2027,
  PieceASigner2027,
  Presence2027,
} from "@/app/[locale]/portail/_v2027/Ecrans";
import {
  AFaire2027,
  Compte2027,
  Documents2027,
  Formations2027,
  Supports2027,
} from "@/app/[locale]/portail/_v2027/Espace";
import { ChassisStagiaire } from "@/app/[locale]/portail/_v2027/pieces";
import { REFONTE } from "@/lib/refonte/pages";
import type { EspaceStagiaire } from "@/server/qualiopi/portail/portail-service";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const P = "src/app/[locale]/portail";

const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

const INTERDITS_LOT: ReadonlyArray<[string, RegExp]> = [
  ["Qualiopi", /qualiopi/i],
  ["certifié", /certifi(?!cat)/i],
  ["Axion-IA seul", /Axion-IA(?!\.com)/],
  ["offert / garanti", /offert|garanti/i],
  ["Grenoble", /grenoble/i],
  ["jours ouvrés", /jours ouvr/i],
];

const espace = {
  trainee: { prenom: "Prénom", nom: "Nom" },
  formations: [
    {
      titre: "Formation IA : exemple",
      statut: "presente",
      dateDebut: new Date("2027-03-11"),
      dateFin: new Date("2027-03-12"),
    },
  ],
  attestations: [{ numero: "ATT-EXEMPLE-0001", type: "attestation", pdfUrl: "/x", qrToken: "t" }],
  questionnaires: [],
  pieces: [
    {
      numero: "P-1",
      type: "programme",
      sessionTitre: "Formation IA : exemple",
      remiseLe: new Date("2027-03-01"),
      pdfUrl: "/p",
    },
  ],
  situationHandicap: { declaree: false, details: null },
} as unknown as EspaceStagiaire;

const formulaire = (c: { conteneur: string; principal: string; secondaire: string }) => (
  <form className={c.conteneur}>
    <button type="submit">ok</button>
  </form>
);

function ecrans(): Array<[string, string]> {
  const stag = (c: React.ReactNode) =>
    renderToStaticMarkup(
      <ChassisStagiaire
        actif="accueil"
        nom="Prénom Nom"
        sortie={<button type="button">Se déconnecter</button>}
        navigation={[
          { cle: "accueil", href: "/a", libelle: "À faire", court: "À faire", icone: "home" },
          {
            cle: "documents",
            href: "/d",
            libelle: "Mes documents",
            court: "Documents",
            icone: "doc",
          },
        ]}
      >
        {c}
      </ChassisStagiaire>,
    );
  return [
    ["accès invalide", renderToStaticMarkup(<AccesInvalide2027 />)],
    [
      "demander l'accès",
      renderToStaticMarkup(
        <DemanderAcces2027>
          <form />
        </DemanderAcces2027>,
      ),
    ],
    [
      "émarger expiré",
      renderToStaticMarkup(<LienEmargement2027 motif="expire" detail="La période est terminée." />),
    ],
    [
      "émarger invalide",
      renderToStaticMarkup(<LienEmargement2027 motif="invalide" detail="Ce lien ne permet pas." />),
    ],
    [
      "feuille",
      renderToStaticMarkup(
        <FeuilleEmargement2027>
          <h1>Feuille</h1>
        </FeuilleEmargement2027>,
      ),
    ],
    [
      "présence",
      renderToStaticMarkup(
        <Presence2027
          etat={{
            type: "question",
            titreFormation: "Formation IA : exemple",
            dateDebut: "11 mars",
            tropDeTentatives: true,
            derniereReponse: "oui",
          }}
          formulaire={formulaire}
        />,
      ),
    ],
    [
      "présence refus",
      renderToStaticMarkup(
        <Presence2027
          etat={{ type: "refus", titre: "La formation a commencé", detail: "Contactez-nous." }}
        />,
      ),
    ],
    [
      "enquête",
      renderToStaticMarkup(
        <Enquete2027
          titreSession="Formation IA"
          client="Entreprise Exemple"
          dateFin="12/03/2027"
          dejaRepondu={false}
        >
          <form />
        </Enquete2027>,
      ),
    ],
    [
      "enquête déjà",
      renderToStaticMarkup(
        <Enquete2027 titreSession="Formation IA" client={null} dateFin="12/03/2027" dejaRepondu>
          <form />
        </Enquete2027>,
      ),
    ],
    ["enquête inconnue", renderToStaticMarkup(<EnqueteNonReconnue2027 />)],
    [
      "signer message",
      renderToStaticMarkup(
        <MessageSigner2027
          titre="Vous avez déjà signé cette pièce"
          detail="Votre signature est enregistrée."
        />,
      ),
    ],
    [
      "signer pièce",
      renderToStaticMarkup(
        <PieceASigner2027>
          <h1>Signer</h1>
        </PieceASigner2027>,
      ),
    ],
    [
      "à faire",
      stag(
        <AFaire2027
          prenom="Prénom"
          locale="fr"
          prochaine={espace.formations[0]}
          reclamation={null}
          actions={[
            {
              id: "q",
              titre: "Votre avis sur la formation",
              aide: "Un mot.",
              meta: "Formation IA",
              formulaire: <form />,
            },
          ]}
        />,
      ),
    ],
    [
      "à jour",
      stag(
        <AFaire2027
          prenom="Prénom"
          locale="fr"
          prochaine={undefined}
          reclamation={null}
          actions={[]}
        />,
      ),
    ],
    ["formations", stag(<Formations2027 espace={espace} />)],
    [
      "documents",
      stag(
        <Documents2027
          espace={espace}
          locale="fr"
          supportsOuverts
          lienPiece={(p) => p.pdfUrl ?? ""}
        />,
      ),
    ],
    [
      "supports",
      stag(
        <Supports2027
          locale="fr"
          supports={[
            {
              id: "s",
              type: "memo",
              titre: "Mémo",
              sessionTitre: "Formation IA",
              version: 1,
              remisLe: new Date("2027-03-01"),
              vuLe: null,
            },
          ]}
        />,
      ),
    ],
    ["compte", stag(<Compte2027 nom="Prénom Nom" adaptation={<form />} droits={<form />} />)],
  ];
}

describe("interrupteur", () => {
  it("la clé « portail » est posée et éteinte", () => {
    expect(REFONTE.pages.portail).toBe("ancienne");
  });

  it("chaque page branche le nouveau corps APRÈS pageNouvelle (ancien code gardé)", () => {
    for (const f of [
      "acces-invalide/page.tsx",
      "demander-acces/page.tsx",
      "emarger/[token]/page.tsx",
      "presence/[token]/page.tsx",
      "enquete/[token]/page.tsx",
      "enquete/[token]/not-found.tsx",
      "signer/[token]/page.tsx",
      "mon-espace/_coquille.tsx",
      "mon-espace/page.tsx",
      "mon-espace/formations/page.tsx",
      "mon-espace/documents/page.tsx",
      "mon-espace/supports/page.tsx",
      "mon-espace/mon-compte/page.tsx",
    ]) {
      expect(lire(`${P}/${f}`), f).toContain('pageNouvelle("portail"');
    }
  });

  it("les pages restent noindex (métadonnées d'origine conservées)", () => {
    for (const f of [
      "acces-invalide/page.tsx",
      "demander-acces/page.tsx",
      "emarger/[token]/page.tsx",
      "layout.tsx",
      "mon-espace/layout.tsx",
    ]) {
      expect(lire(`${P}/${f}`), f).toMatch(/index: false/);
    }
  });
});

describe("rendu", () => {
  it("un seul h1 par écran, aucune valeur interdite, aucun lien sans libellé", () => {
    for (const [nom, html] of ecrans()) {
      const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
      expect(h1, `${nom} : ${h1} h1`).toBe(1);
      const t = texteDe(html);
      expect(trouverInterdits(t), nom).toEqual([]);
      for (const [n, m] of INTERDITS_LOT) expect(m.test(t), `${nom} : ${n}`).toBe(false);
      expect(html, nom).toContain('data-refonte="2027"');
      expect(html, nom).toContain("/refonte/pages/espaces-connectes.css");
    }
  });

  it("l'espace stagiaire porte la navigation haute et les onglets du bas, page courante marquée", () => {
    const html = ecrans().find(([n]) => n === "formations")![1];
    expect(html).toContain('class="nav-d"');
    expect(html).toContain('class="tabs-m"');
    expect(html).toContain('aria-current="page"');
  });
});

describe("0 Ko de JavaScript ajouté", () => {
  it("aucun fichier de présentation ne déclare « use client »", () => {
    for (const f of readdirSync(resolve(RACINE, P, "_v2027")))
      expect(lire(`${P}/_v2027/${f}`), f).not.toMatch(/["']use client["']/);
  });
});
