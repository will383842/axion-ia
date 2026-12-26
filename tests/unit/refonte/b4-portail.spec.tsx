import type { ComponentProps } from "react";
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
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/portail", () => ({ demanderAccesPortailAction: vi.fn() }));
vi.mock("@/server/actions/qualiopi/enquete-public", () => ({
  soumettreEnqueteEntrepriseAction: vi.fn(),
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
  AccesRefuse2027,
  AFaire2027,
  Compte2027,
  Documents2027,
  etatFormation,
  formationAMontrer,
  Formations2027,
  Supports2027,
} from "@/app/[locale]/portail/_v2027/Espace";
import { ChassisStagiaire } from "@/app/[locale]/portail/_v2027/pieces";
import { DemanderAccesForm } from "@/components/portail/DemanderAccesForm";
import { EmargementForm } from "@/components/portail/EmargementForm";
import { EnqueteEntrepriseForm } from "@/components/portail/EnqueteEntrepriseForm";
import { PieceSignatureForm } from "@/components/portail/PieceSignatureForm";
import { PositionnementPortailForm } from "@/components/portail/PositionnementPortailForm";
import { REFONTE } from "@/lib/refonte/pages";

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
} as unknown as ComponentProps<typeof Formations2027>["espace"];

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

describe("défauts de la recette du 26/12/2026", () => {
  const css = lire("public/refonte/pages/espaces-connectes.css");
  const rien = vi.fn() as never;
  const le = (j: string) => new Date(`${j}T00:00:00Z`);
  const f = (titre: string, statut: string, debut: string, fin: string) =>
    ({ titre, statut, dateDebut: le(debut), dateFin: le(fin) }) as never as Parameters<
      typeof etatFormation
    >[0] & { titre: string };
  const creneau = (id: string, etat: "signable" | "clos") => ({
    id,
    jourLisible: "vendredi 25 décembre 2026",
    demiJourneeLisible: "l'après-midi",
    horaires: "09:00–17:00",
    formateurNom: "Camille Exemple",
    etat,
    mentions: [],
  });
  const emargement = (...etats: Array<"signable" | "clos">) =>
    renderToStaticMarkup(
      <EmargementForm
        token="t"
        stagiaireNom="Prénom Nom"
        formationIntitule="Formation IA"
        organisme="Organisme"
        creneaux={etats.map((e, i) => creneau(String(i), e))}
        signerAction={rien}
      />,
    );
  const devis = renderToStaticMarkup(
    <PieceSignatureForm
      token="t"
      numero="AXI-DOC-1"
      numeroDevis="AXI-DEV-1"
      dateValiditeLisible={null}
      organismeNom="Organisme"
      clientRaisonSociale="Client Exemple"
      signataireNom="Prénom Nom"
      signataireQualite={null}
      pieceLibelle="devis"
      pdfUrl={null}
      mentions={["J'accepte."]}
      signerAction={rien}
    />,
  );

  it("D1 : le nom se raccourcit, et l'en-tête se resserre entre 1024 et 1279 px", () => {
    expect(css).toMatch(/\.esp \.hd-nom\{display:block;flex:0 1 auto;min-width:0\}/);
    expect(css).not.toMatch(/\.hd-user\{flex:none\}/);
    expect(css).toContain("@media (min-width:1024px) and (max-width:1279px)");
  });

  it("D2 : la remise à zéro des marges épargne les formulaires repris", () => {
    const regle = css.split("\n").find((l) => l.endsWith("{margin:0;padding:0}"))!;
    for (const selecteur of regle.split("{")[0]!.split(", "))
      expect(selecteur).toContain(":where(:not(.reprise *))");
  });

  it("D3 : titre à mot d'accent, scène, carte ; ni noir bleuté ni bleu", () => {
    const feuille = renderToStaticMarkup(<FeuilleEmargement2027>x</FeuilleEmargement2027>);
    const piece = renderToStaticMarkup(<PieceASigner2027>x</PieceASigner2027>);
    expect(feuille).toMatch(/class="reprise piece"><svg/);
    expect(piece).toMatch(/class="card reprise piece"><svg/);
    for (const html of [emargement("signable"), devis]) {
      expect(html).toMatch(/<h1[^>]*>[^<]+<em/);
      expect(html).toContain("bg-terracotta");
      expect(html).not.toMatch(/gray-|bg-primary|text-primary/);
    }
  });

  it("D4 : « Accès impossible » mène à un nouveau lien, ou au contact si le profil est introuvable", () => {
    const lien = renderToStaticMarkup(<AccesRefuse2027 message="m" nouveauLien />);
    expect(lien).toContain('class="btn" href="/fr/portail/demander-acces"');
    const sans = renderToStaticMarkup(<AccesRefuse2027 message="m" nouveauLien={false} />);
    expect(sans).not.toContain("demander-acces");
    expect(sans).toContain('class="btn" href="/fr/contact"');
  });

  it("D5 : l'étiquette suit les dates, le dernier jour compris", () => {
    const s = f("s", "presente", "2026-11-15", "2026-11-16");
    expect(etatFormation(s, new Date("2026-11-14T10:00:00Z")).libelle).toBe("Inscrit(e)");
    expect(etatFormation(s, new Date("2026-11-16T20:00:00Z")).libelle).toBe("En cours");
    expect(etatFormation(s, new Date("2026-11-17T10:00:00Z")).libelle).toBe("Terminée");
    const arretee = f("a", "abandon", "2026-11-15", "2026-11-16");
    expect(etatFormation(arretee, new Date("2026-12-26")).libelle).toBe("Interrompue");
  });

  it("D5 : la carte montre la formation en cours, puis la prochaine, puis la dernière finie", () => {
    const m = new Date("2026-12-26T10:00:00Z");
    const interrompue = f("interrompue", "abandon", "2026-12-20", "2026-12-30");
    const finie = f("finie", "presente", "2026-11-15", "2026-11-16");
    const enCours = f("en cours", "presente", "2026-12-25", "2026-12-27");
    const future = f("future", "planifiee", "2027-02-01", "2027-02-02");
    const titre = (...l: (typeof finie)[]) => formationAMontrer(l, m)?.titre;
    expect(titre(interrompue, future, finie, enCours)).toBe("en cours");
    expect(titre(interrompue, finie, future)).toBe("future");
    expect(titre(interrompue, finie)).toBe("finie");
    expect(titre(interrompue)).toBe("interrompue");
    expect(titre()).toBeUndefined();
  });

  it("D7 : aucun tiret long dans les formulaires ni dans l'enquête", () => {
    const htmls = [
      emargement("signable", "clos"),
      devis,
      renderToStaticMarkup(<EnqueteEntrepriseForm token="t" />),
      renderToStaticMarkup(
        <PositionnementPortailForm questionnaireId="q" objectifs={["o"]} soumettreAction={rien} />,
      ),
      ...ecrans().map(([, h]) => h),
    ];
    for (const html of htmls) expect(html).not.toContain("—");
  });

  it("D9 : l'annonce et le compteur cèdent la place dès qu'un formulaire est remplacé par un merci", () => {
    const html = ecrans().find(([n]) => n === "à faire")![1];
    expect(html).toContain('<span class="af-attend">Une chose vous attend.</span>');
    expect(html).toContain('class="af-fait"');
    // Le sélecteur tient à cette structure : `.ouvert > .formu > form`, devenu `p` après l'envoi.
    expect(html).toMatch(/class="card ouvert"[\s\S]*class="reprise formu"><form/);
    expect(css).toContain(".esp:has(.ouvert>.formu>p) :is(.af-attend,.ni .pastille){display:none}");
    for (const c of [
      "PositionnementPortailForm",
      "SatisfactionPortailForm",
      "SatisfactionV2PortailForm",
    ])
      expect(lire(`src/components/portail/${c}.tsx`), c).toMatch(
        /if \(success\) \{\s*return \(\s*<p /,
      );
  });

  it("D10 à D15 : règles de présentation posées dans la feuille", () => {
    expect(css).toContain(".esp .grid2{display:grid;gap:18px}");
    expect(css).toContain(".esp .reprise :is(th,td:not(:first-child)){white-space:nowrap}");
    expect(css).toContain(".esp .item>.row.grow{flex-basis:100%}");
    expect(css).toContain(".esp .item .grow span:where(:not(.pic)){display:block");
    expect(css).toContain(
      ".esp .reprise a.underline{display:inline-flex;align-items:center;min-height:44px",
    );
    expect(css).toContain(".esp input:is([type=checkbox],[type=radio]){accent-color:var(--tc)}");
  });

  it("D16 : accords, pluriels, « e-mail », titre d'onglet, « après-midi » d'un seul tenant", () => {
    expect(devis).toContain("Document établi par Organisme");
    expect(emargement("signable")).toContain("1 demi-journée à signer.");
    expect(emargement("signable", "signable")).toContain("2 demi-journées à signer.");
    expect(emargement("signable")).toMatch(/whitespace-nowrap">l&#x27;après-midi</);
    expect(texteDe(renderToStaticMarkup(<DemanderAccesForm />))).not.toMatch(/\bemail\b/);
    expect(lire(`${P}/signer/[token]/page.tsx`)).toContain('title: "Signature de votre document"');
    expect(css).toContain(".esp .ni .pastille{margin-left:5px}");
  });

  it("D17 : le bouton d'envoi reste actif et dit ce qui manque", () => {
    expect(renderToStaticMarkup(<EnqueteEntrepriseForm token="t" />)).not.toContain(" disabled=");
    const source = lire("src/components/portail/DeclarationBesoinAdaptationForm.tsx");
    expect(source).not.toContain("nature === null}");
  });
});
