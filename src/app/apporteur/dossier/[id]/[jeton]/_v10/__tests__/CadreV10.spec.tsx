// DS-2 : le cadre V10 (5 entrées actuelles). Rendu serveur, sans navigateur.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: false, carte: false, fiches: true }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.carte,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { EspaceCadre, ongletsVisibles } from "../../EspaceCadre";
import type { Onglet } from "../../textes-espace";
import { CadreV10 } from "../CadreV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const BASE_CONSOLE = "/fr/console/apporteurs/x/espace";

const SUFFIXES: Record<Onglet, string> = {
  accueil: "",
  entreprises: "/entreprises",
  mapage: "/ma-page",
  commissions: "/mes-commissions",
  stats: "/stats",
  challenge: "/challenge",
  documents: "/documents",
  supports: "/supports",
  factures: "/factures",
  aide: "/aide",
};

function cadre(
  actif: Onglet = "accueil",
  extra: Partial<React.ComponentProps<typeof CadreV10>> = {},
): string {
  return renderToStaticMarkup(
    <CadreV10
      actif={actif}
      base={BASE}
      id={ID}
      jeton={JETON}
      prenom="Camille"
      titre="Titre"
      {...extra}
    >
      <p>Contenu</p>
    </CadreV10>,
  );
}

const console_ = { contexte: { mode: "console" as const, id: ID, base: BASE_CONSOLE } };

/** Le HTML d'un bloc <nav> ou <aside> donné par son aria-label / sa balise. */
const aside = (html: string) => /<aside[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
const barre = (html: string) =>
  /<nav aria-label="Navigation de l&#x27;espace" class="bg-mocha[\s\S]*?<\/nav>/.exec(html)?.[0] ??
  "";

beforeEach(() =>
  Object.assign(h, { commissions: true, challenges: false, carte: false, fiches: true }),
);

describe("CadreV10 : les entrées sont celles de ongletsVisibles()", () => {
  for (const fiches of [false, true])
    for (const commissions of [false, true])
      for (const carte of [false, true]) {
        it(`fiches=${fiches} commissions=${commissions} carte=${carte} : mêmes adresses, même nombre`, () => {
          Object.assign(h, { fiches, commissions, carte });
          const attendus = ongletsVisibles();
          const colonne = aside(cadre());
          const liens = [...colonne.matchAll(/<a href="([^"]*)"[^>]*>/g)].map((m) => m[1]);
          for (const o of attendus) expect(liens).toContain(`${BASE}${SUFFIXES[o]}`);
          // Un lien par entrée (+ « Déclarer une entreprise », qui mène à /entreprises#declarer).
          const entrees = liens.filter((l) => !l!.endsWith("#declarer"));
          expect(entrees.length).toBe(attendus.length);
        });
      }

  it("menu de 5 entrées : « Mon compte » au pied, deux groupes titrés", () => {
    const colonne = aside(cadre());
    expect(colonne).toContain("Mon travail");
    expect(colonne).toContain("Mes ressources");
    for (const l of ["Accueil", "Mes entreprises", "Mes commissions", "Mes supports", "Mon compte"])
      expect(colonne).toContain(l);
    expect(colonne.indexOf("Mon travail")).toBeLessThan(colonne.indexOf("Mes ressources"));
    expect(colonne.indexOf("Mes ressources")).toBeLessThan(colonne.indexOf("Mon compte"));
    expect(colonne.indexOf("Mon compte")).toBeLessThan(colonne.indexOf("Se déconnecter"));
  });

  it("l'entrée active porte aria-current ; « stats » allume « Mes commissions »", () => {
    const colonne = aside(cadre("stats"));
    expect(colonne.match(/aria-current="page"/g)?.length).toBe(1);
    expect(colonne).toMatch(/aria-current="page"[^>]*>(?:(?!<\/a>)[\s\S])*Mes commissions/);
  });
});

describe("CadreV10 : carte d'identité", () => {
  it("prénom, initiales, « Déclarer une entreprise » vers /entreprises#declarer", () => {
    const colonne = aside(cadre());
    expect(colonne).toContain("Camille");
    expect(colonne).toContain(">C<");
    expect(colonne).toContain(`href="${BASE}/entreprises#declarer"`);
    expect(colonne).toContain("Déclarer une entreprise");
  });

  it("« avec Axion-IA.com depuis <mois année> » seulement si la date existe", () => {
    expect(aside(cadre())).not.toContain("depuis");
    const avec = aside(cadre("accueil", { signeLe: new Date("2026-03-14T10:00:00Z") }));
    expect(avec).toContain("avec Axion-IA.com depuis mars 2026");
  });

  it("une date invalide ou vide : ligne absente, pas d'erreur", () => {
    expect(aside(cadre("accueil", { signeLe: "pas une date" }))).not.toContain("depuis");
    expect(aside(cadre("accueil", { signeLe: null }))).not.toContain("depuis");
  });

  it("pas d'entrée « entreprises » : pas de bouton « Déclarer une entreprise »", () => {
    expect(
      aside(
        cadre("accueil", {
          contexte: { mode: "console", id: ID, base: BASE_CONSOLE },
          ongletsSansLien: ["entreprises"],
        }),
      ),
    ).not.toContain("Déclarer une entreprise");
  });
});

describe("CadreV10 : téléphone", () => {
  it("barre du bas : 18 px, mêmes entrées que l'actuelle (sans « Mon compte » en menu à 5 entrées)", () => {
    const bas = barre(cadre());
    expect((bas.match(/<a /g) ?? []).length).toBe(4);
    expect(bas).toContain("1.125rem");
    expect(bas).toContain("env(safe-area-inset-bottom)");
    expect(bas).toContain("Commissions");
    expect(bas).not.toContain("Compte");
  });

  it("en-tête : initiales vers Mon compte, « Aide » seulement si l'onglet aide existe", () => {
    const html = cadre();
    const entete = /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
    expect(entete).toContain(`href="${BASE}/documents"`);
    expect(entete).not.toContain(">Aide<");
    h.fiches = false;
    const ancien = /<header[\s\S]*?<\/header>/.exec(cadre())?.[0] ?? "";
    expect(ancien).toContain(`href="${BASE}/aide"`);
    expect(ancien).toContain(">Aide<");
  });

  it("menu non simplifié : les pages hors barre du bas restent atteignables au pied de page", () => {
    h.fiches = false;
    const html = cadre();
    for (const adresse of ["/factures", "/ma-page", "/aide"])
      expect(html).toContain(`href="${BASE}${adresse}"`);
  });
});

describe("CadreV10 : sous-onglets et challenges", () => {
  it("« Mes commissions » : sous-onglets soulignés, aria-current sur la page", () => {
    const html = cadre("factures");
    expect(html).toContain("Dans cette rubrique");
    for (const l of ["À venir et versé", "Mes factures", "Mon année en chiffres"])
      expect(html).toContain(l);
    expect(html).toContain(`href="${BASE}/factures"`);
  });

  it("aucune mention de challenge interrupteur éteint", () => {
    for (const actif of ["accueil", "documents", "commissions"] as const) {
      const html = cadre(actif);
      expect(html).not.toMatch(/challenge/i);
    }
  });

  it("interrupteur challenges allumé : l'onglet « Challenge du mois » apparaît sous « Mon compte »", () => {
    h.challenges = true;
    expect(cadre("documents")).toContain("Challenge du mois");
  });
});

describe("CadreV10 : déconnexion", () => {
  it("un <details> « Se déconnecter ? » + formulaire actuel (id et jeton cachés)", () => {
    const html = cadre();
    expect(html).toContain("<details");
    expect(html).toContain("Se déconnecter ?");
    expect(html).toContain("Tous vos liens d&#x27;accès seront coupés.");
    expect(html).toContain('action="/__se-deconnecter"');
    expect(html).toContain(`name="id" value="${ID}"`);
    expect(html).toContain(`name="jeton" value="${JETON}"`);
  });
});

describe("CadreV10 : mode console (lecture seule)", () => {
  it("aucun formulaire, aucune déconnexion, liens sous contexte.base", () => {
    const html = cadre("accueil", console_);
    expect(html).not.toContain("<form");
    expect(html).not.toContain("Se déconnecter");
    expect(html).not.toContain(JETON);
    expect(html).toContain(`href="${BASE_CONSOLE}/entreprises"`);
    expect(html).not.toContain(`href="${BASE}`);
    expect(cadre("accueil", console_)).not.toContain("Déclarer une entreprise");
  });

  it("onglets sans page console : rendus sans lien", () => {
    const html = cadre("accueil", { ...console_, ongletsSansLien: ["supports"] });
    expect(html).not.toContain(`${BASE_CONSOLE}/supports`);
    expect(aside(html)).toContain("Mes supports");
  });
});

describe("CadreV10 : contenu et accessibilité", () => {
  it("lien d'évitement, titre H1, contenu, corps 18 px", () => {
    const html = cadre();
    expect(html).toContain("Aller au contenu");
    expect(html).toMatch(/<h1[^>]*>Titre<\/h1>/);
    expect(html).toContain("<p>Contenu</p>");
    expect(html).toContain("clamp(1.125rem,1.05rem+0.3vw,1.25rem)");
  });

  it("n'a pas la même sortie que l'ancien cadre (le dessin change)", () => {
    const ancien = renderToStaticMarkup(
      <EspaceCadre actif="accueil" base={BASE} id={ID} jeton={JETON} prenom="Camille" titre="Titre">
        <p>Contenu</p>
      </EspaceCadre>,
    );
    expect(cadre()).not.toBe(ancien);
  });
});

describe("aiguillage de EspaceCadre", () => {
  afterEach(() => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  });
  const ancien = () =>
    renderToStaticMarkup(
      <EspaceCadre actif="accueil" base={BASE} id={ID} jeton={JETON} prenom="Camille" titre="Titre">
        <p>Contenu</p>
      </EspaceCadre>,
    );

  it("éteint : l'ancien cadre (pas de groupe « Mon travail »)", () => {
    expect(ancien()).not.toContain("Mon travail");
  });
  it("allumé pour tous ou pilote listé : le cadre V10 ; pilote d'un autre : l'ancien", () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    expect(ancien()).toBe(cadre());
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ` autre , ${ID} `;
    expect(ancien()).toBe(cadre());
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "autre";
    expect(ancien()).not.toContain("Mon travail");
  });
});
