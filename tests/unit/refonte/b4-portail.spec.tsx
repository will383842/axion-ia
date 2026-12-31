import type { ComponentProps } from "react";
/**
 * Portail stagiaire v2027 (B4) : interrupteur allumé, branchement APRÈS `pageNouvelle`, un seul h1 par écran,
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
vi.mock("@/server/actions/qualiopi/portail", () => ({ demanderAccesPortailAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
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
  Formations2027,
  Supports2027,
  formationAMontrer,
} from "@/app/[locale]/portail/_v2027/Espace";
import { ChassisStagiaire } from "@/app/[locale]/portail/_v2027/pieces";
import { DemanderAccesForm } from "@/components/portail/DemanderAccesForm";
import { EmargementForm } from "@/components/portail/EmargementForm";
import { PieceSignatureForm } from "@/components/portail/PieceSignatureForm";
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
  it("la clé « portail » est posée et allumée", () => {
    expect(REFONTE.pages.portail).toBe("nouvelle");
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

  it("l'accueil 2027 dit le délai de réponse aux réclamations, lu dans la source unique", () => {
    // `{" "}` : coupure de ligne posée par Prettier, sans effet sur le texte rendu.
    const page = lire(`${P}/mon-espace/page.tsx`)
      .replace(/\{" "\}/g, " ")
      .replace(/\s+/g, " ");
    expect(page).toContain(
      "Déposez-la ici : réponse écrite sous {DELAI_REPONSE_JOURS_OUVRES} jours ouvrés.",
    );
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

/* Recette à l'écran du 26/12/2026 (défauts D1 à D17) : ce qui se prouve sans navigateur. */
describe("défauts de la recette", () => {
  const css = lire("public/refonte/pages/espaces-connectes.css");
  const creneau = (id: string, demiJourneeLisible: string) => ({
    id,
    jourLisible: "11 mars 2027",
    demiJourneeLisible,
    horaires: "9h00-17h00",
    formateurNom: "Formateur Exemple",
    etat: "signable" as const,
    mentions: ["Mention."],
    mentionVersion: "v3",
  });
  const emarger = (n: number) =>
    renderToStaticMarkup(
      <FeuilleEmargement2027>
        <EmargementForm
          token="t"
          stagiaireNom="Prénom Nom"
          formationIntitule="Formation IA"
          organisme="Organisme Exemple"
          creneaux={[creneau("a", "la matinée"), creneau("b", "l'après-midi")].slice(0, n)}
          signerAction={vi.fn()}
        />
      </FeuilleEmargement2027>,
    );
  const signer = (pieceLibelle: string) =>
    renderToStaticMarkup(
      <PieceASigner2027>
        <PieceSignatureForm
          token="t"
          numero="AXI-DOC-2027-001"
          pieceLibelle={pieceLibelle}
          dateValiditeLisible={null}
          organismeNom="Organisme Exemple"
          clientRaisonSociale="Entreprise Exemple"
          signataireNom="Prénom Nom"
          signataireQualite={null}
          pdfUrl={null}
          mentions={["J'accepte."]}
          signerAction={vi.fn()}
        />
      </PieceASigner2027>,
    );

  // REFONTE-516 (Will, 29/12) : le menu en haut a disparu ; il est à gauche à l'ordinateur (`chassis-barre.css`).
  it("D1 : à l'ordinateur, le menu de l'espace stagiaire est une barre latérale, hors de l'en-tête du haut", () => {
    const barre = lire("public/refonte/pages/chassis-barre.css");
    expect(barre).toContain(".esp .sh.sh-barre{display:grid;grid-template-columns:240px");
    expect(barre).toContain(".esp .sh-barre .nav-d{display:grid");
    expect(css).not.toContain(".sh-stag .hd-in");
    expect(css).not.toContain(".sh-stag .nav-d");
  });

  it("D2 : la remise à zéro des marges épargne les formulaires repris", () => {
    const zeros = css.split("\n").filter((l) => l.includes("{margin:0;padding:0}"));
    expect(zeros).toHaveLength(1);
    expect(zeros[0]).toContain(":where(:not(.reprise *))");
  });

  it("D3 : émarger et signer portent la carte, la scène et un mot d'accent, sans noir bleuté", () => {
    for (const html of [emarger(2), signer("devis")]) {
      expect(html).toContain('class="card reprise feuille"');
      expect(html).toContain("feuille-vis");
      expect(html).toMatch(/<h1[^>]*>[^<]+<em/);
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html.replace(/<style[\s\S]*?<\/style>/g, "")).not.toMatch(
        /bg-gray-900|bg-blue|bg-primary/,
      );
    }
    expect(lire("src/components/portail/EmargementForm.tsx")).not.toContain("bg-gray-900");
  });

  it("D4 : « Accès impossible » mène à un nouveau lien, ou au contact si le profil est introuvable", () => {
    const lien = 'href="/fr/portail/demander-acces"';
    const expire = renderToStaticMarkup(<AccesRefuse2027 message="Lien expiré." nouveauLien />);
    expect(expire).toContain(lien);
    const introuvable = renderToStaticMarkup(
      <AccesRefuse2027 message="Introuvable." nouveauLien={false} />,
    );
    expect(introuvable).not.toContain(lien);
    expect(introuvable).toContain('href="/fr/contact"');
  });

  describe("D5 : les dates disent où en est la formation", () => {
    const f = (titre: string, debut: string, fin: string, statut = "presente") => ({
      titre,
      statut,
      dateDebut: new Date(debut),
      dateFin: new Date(fin),
    });
    const maintenant = new Date("2027-03-12T15:00:00Z");
    const finie = f("finie", "2026-11-15", "2026-11-16");
    const enCours = f("en cours", "2027-03-11", "2027-03-12");
    const prochaine = f("prochaine", "2027-04-01", "2027-04-02", "planifiee");
    const lointaine = f("lointaine", "2027-06-01", "2027-06-02", "planifiee");
    const interrompue = f("interrompue", "2027-03-11", "2027-03-12", "abandon");

    it("étiquette : « Terminée » le lendemain, « En cours » jusqu'au dernier jour inclus", () => {
      const rendu = (x: typeof finie) =>
        texteDe(
          renderToStaticMarkup(
            <Formations2027
              espace={{ ...espace, formations: [x] } as typeof espace}
              maintenant={maintenant}
            />,
          ),
        );
      expect(rendu(finie)).toContain("Terminée");
      expect(rendu(finie)).not.toContain("En cours");
      expect(rendu(enCours)).toContain("En cours");
      expect(rendu(prochaine)).toContain("Inscrit(e)");
      expect(rendu(interrompue)).toContain("Interrompue");
    });

    it("carte : en cours, sinon la prochaine, sinon la dernière finie, l'interrompue en dernier", () => {
      const choix = (...l: (typeof finie)[]) => formationAMontrer(l, maintenant)?.titre;
      expect(choix(interrompue, lointaine, finie, enCours)).toBe("en cours");
      expect(choix(interrompue, lointaine, finie, prochaine)).toBe("prochaine");
      expect(choix(interrompue, finie)).toBe("finie");
      expect(choix(interrompue)).toBe("interrompue");
      expect(choix()).toBeUndefined();
    });
  });

  it("D7 et D16 : ni tiret long, ni « (s) », ni accord faux", () => {
    expect(texteDe(emarger(2))).toContain("2 demi-journées à signer.");
    expect(texteDe(emarger(1))).toContain("1 demi-journée à signer.");
    for (const p of ["devis", "convention de formation"]) {
      expect(texteDe(signer(p))).toContain("Document établi par Organisme Exemple");
    }
    const enquete = ecrans().find(([n]) => n === "enquête")![1];
    for (const html of [emarger(2), signer("devis"), enquete])
      expect(texteDe(html)).not.toMatch(/—/);
  });

  it("D9 : la phrase de tête a sa version « envoyé », choisie par la feuille de style", () => {
    const html = ecrans().find(([n]) => n === "à faire")![1];
    for (const c of ["af-avant", "af-suite", "af-fini"]) {
      expect(html).toContain(`class="${c}"`);
      expect(css).toContain(`.${c}`);
    }
  });

  it("D9 : après un envoi, « À faire (n) » montre ce qui reste au lieu de disparaître", () => {
    const html = renderToStaticMarkup(
      <ChassisStagiaire
        actif="accueil"
        nom="Prénom Nom"
        sortie={null}
        enAttente={3}
        navigation={[
          { cle: "accueil", href: "/a", libelle: "À faire", court: "À faire", icone: "home" },
        ]}
      >
        <p>contenu</p>
      </ChassisStagiaire>,
    );
    expect(texteDe(html)).toContain("À faire (3)");
    expect(html).toMatch(/class="pastille" style="--n:3"><span class="total">/);

    // Seul le total périmé est masqué tant qu'il reste un formulaire ; le compteur entier, seulement à zéro.
    const regles = css.split("\n").filter((l) => l.includes(".ni .pastille"));
    const masque = regles.filter((l) => l.endsWith("{display:none}"));
    expect(masque).toHaveLength(2);
    expect(masque[0]).toContain(".ni .pastille .total)");
    expect(masque[1]).toContain(":not(:has(.ouvert .formu>form)) .ni .pastille,");

    // Chaque carte décomptée une fois, et une seule ; au-delà, le compteur se tait.
    const reste = regles.find((l) => l.includes("counter-reset:reste"))!;
    expect(reste).toContain(":has(.ouvert .formu>form) .ni .pastille::after");
    const poses = [...css.matchAll(/\.ouvert:nth-child\((\d+)\) [^{]+\{--f(\d+):1\}/g)];
    const retires = [...reste.matchAll(/ - var\(--f(\d+),0\)/g)].map((m) => m[1]);
    expect(poses.map((m) => m[1])).toEqual(poses.map((m) => m[2]));
    expect(retires).toEqual(poses.map((m) => m[1]));
    expect(masque[1]).toContain(`.ouvert:nth-child(n+${poses.length + 1})`);
  });

  it("D11 : au téléphone, les lignes du devis sont empilées et une valeur longue passe à la ligne", () => {
    const html = renderToStaticMarkup(
      <PieceASigner2027>
        <PieceSignatureForm
          token="t"
          numero="AXI-DOC-2027-001"
          pieceLibelle="devis"
          dateValiditeLisible={null}
          organismeNom="Organisme Exemple"
          clientRaisonSociale="Entreprise Exemple"
          signataireNom="Prénom Nom"
          signataireQualite={null}
          pdfUrl={null}
          mentions={["J'accepte."]}
          signerAction={vi.fn()}
          lignes={[
            {
              designation: "Prestation",
              quantite: 2,
              prixUnitaireHtLisible: "PU",
              totalHtLisible: "TOTAL",
            },
          ]}
        />
      </PieceASigner2027>,
    );
    expect(html).toMatch(/<table[^>]*max-sm:block/);
    expect(html.match(/<td[^>]*data-label="(?:Qté|PU HT|Total HT)"[^>]*max-sm:flex/g)).toHaveLength(
      3,
    );
    expect(css).toMatch(
      /@media \(max-width:639px\)\{\n\.esp \.reprise td:not\(:first-child\)\{[^}]*white-space:normal;overflow-wrap:anywhere\}/,
    );
  });

  it("D16 : « e-mail » partout sur la page de demande d'accès", () => {
    expect(texteDe(renderToStaticMarkup(<DemanderAccesForm />))).toContain("Votre adresse e-mail");
    for (const f of [
      "src/components/portail/DemanderAccesForm.tsx",
      `${P}/demander-acces/page.tsx`,
    ])
      expect(lire(f), f).not.toMatch(/(?:adresse|un) email/);
  });

  it("D14 et D15 : cibles de 44 px, cases et ronds en orange brique", () => {
    expect(css).toMatch(/\[type=checkbox\],\[type=radio\]\)\{accent-color:var\(--tc\)\}/);
    expect(css).toMatch(/\.reprise label:has\([^{]+\{min-height:44px\}/);
    expect(css).toMatch(/\.reprise a\.underline\{[^}]*min-height:44px/);
  });

  it("D17 : l'enquête et la déclaration disent ce qui manque", () => {
    const enquete = ecrans().find(([n]) => n === "enquête")![1];
    expect(texteDe(enquete)).toContain("choisissez d’abord une note");
    expect(ecrans().find(([n]) => n === "compte")![1]).toContain("manque-besoin");
  });
});
