// DS-2 : le cadre V10 (5 entrées actuelles). Rendu serveur, sans navigateur.
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
  /<nav aria-label="Navigation de l&#x27;espace" class="bg-paper[\s\S]*?<\/nav>/.exec(html)?.[0] ??
  "";

beforeEach(() =>
  Object.assign(h, { commissions: true, challenges: false, carte: false, fiches: true }),
);

describe("CadreV10 : « La Journée IA »", () => {
  const adresse = `${BASE}/supports?vue=journee-ia`;
  afterEach(() => vi.unstubAllEnvs());

  it("allumé : juste après « Accueil », en tête de « Plus », seul actif sur sa page", () => {
    vi.stubEnv("APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "true");
    const html = cadre("supports", { surJourneeIa: true });
    const colonne = [...aside(html).matchAll(/<a href="([^"]*)"/g)].map((m) => m[1]);
    expect(colonne[colonne.indexOf(BASE) + 1]).toBe(adresse);
    expect(barre(html)).toContain("<details");
    expect(
      barre(html)
        .split("<details")[1]!
        .match(/<li><a href="([^"]*)"/)?.[1],
    ).toBe(adresse);
    expect(aside(html).match(/aria-current="page"/g)).toHaveLength(1);
    expect(aside(html)).toContain(`href="${adresse}" aria-current="page"`);
  });

  it("éteint, ou en console même allumé : absent", () => {
    expect(cadre()).not.toContain("journee-ia");
    vi.stubEnv("APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "true");
    expect(cadre("accueil", console_)).not.toContain("journee-ia");
  });
});

describe("CadreV10 : les entrées sont celles de ongletsVisibles()", () => {
  for (const fiches of [false, true])
    for (const commissions of [false, true])
      for (const carte of [false, true]) {
        it(`fiches=${fiches} commissions=${commissions} carte=${carte} : mêmes adresses, même nombre`, () => {
          Object.assign(h, { fiches, commissions, carte });
          const attendus = ongletsVisibles();
          const colonne = aside(cadre());
          // Le lien de la photo (AC-B05) n'est pas une entrée du menu.
          const liens = [...colonne.matchAll(/<a href="([^"]*)"[^>]*>/g)]
            .filter((m) => !m[0].includes('aria-label="Ma photo'))
            .map((m) => m[1]);
          for (const o of attendus) expect(liens).toContain(`${BASE}${SUFFIXES[o]}`);
          // Un lien par entrée (+ « Déclarer une entreprise », qui mène à /entreprises#declarer).
          const entrees = liens.filter((l) => !l!.endsWith("#declarer"));
          // Lot 2-G : « Aide » reste atteignable même quand le menu simplifié ne la liste pas.
          expect(entrees.length).toBe(attendus.length + (attendus.includes("aide") ? 0 : 1));
        });
      }

  it("menu de 5 entrées : « Mes documents » au pied, deux groupes titrés", () => {
    const colonne = aside(cadre());
    expect(colonne).toContain("Mon travail");
    expect(colonne).toContain("Mes ressources");
    for (const l of [
      "Accueil",
      "Mes entreprises",
      "Mes commissions",
      "Mes supports",
      "Mes documents",
    ])
      expect(colonne).toContain(l);
    expect(colonne.indexOf("Mon travail")).toBeLessThan(colonne.indexOf("Mes ressources"));
    expect(colonne.indexOf("Mes ressources")).toBeLessThan(colonne.indexOf("Mes documents"));
    expect(colonne.indexOf("Mes documents")).toBeLessThan(colonne.indexOf("Se déconnecter"));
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
    expect(avec.replace(/<[^>]+>/g, "")).toContain("avec Axion-IA.com depuis mars 2026");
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
  it("barre du bas : 18 px, quatre cases (Accueil, Entreprises, Commissions, Plus), nowrap, lettres non resserrées", () => {
    const bas = barre(cadre());
    const cases = [...bas.matchAll(/<a [^>]*>[\s\S]*?<\/a>|<summary[^>]*>[\s\S]*?<\/summary>/g)];
    const libelles = cases
      .slice(0, 4)
      .map((m) => />([^<>]+)<\/span><\/(?:a|summary)>/.exec(m[0])?.[1]);
    expect(libelles).toEqual(["Accueil", "Entreprises", "Commissions", "Plus"]);
    expect(bas).toContain("text-[1.125rem]");
    expect(bas).toContain("font-semibold");
    expect(bas).toContain("whitespace-nowrap");
    expect(bas).toContain("tracking-normal");
    expect(bas).not.toMatch(/text-\[1[0-7]px\]|text-\[13px\]|condensed|tracking-\[-/i);
    expect(bas).toContain("env(safe-area-inset-bottom)");
    expect(bas).not.toContain("Argent");
  });

  it("zoom 200 % (écran de 195 px) : barre du bas en une colonne, en-tête qui peut passer à la ligne, aucun débordement prévu", () => {
    const html = cadre();
    const bas = barre(html);
    // Une colonne et une hauteur libre sous 240 px ; les 18 px et le nowrap restent.
    expect(bas).toContain("max-[239px]:grid-cols-1");
    expect(bas).toContain("max-[239px]:h-auto");
    expect(bas).toContain("max-[239px]:flex-row");
    expect(bas).toContain("whitespace-nowrap");
    expect(bas).toContain("text-[1.125rem]");
    // L'en-tête : unités en pixels (un texte agrandi ne double plus les cases), titre à 18 px.
    const entete = /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
    expect(entete).toContain("h-[56px]");
    expect(entete).toContain("px-[16px]");
    expect(entete).not.toMatch(/\bh-14\b|\bsize-12\b|\bpx-4\b/);
    expect(entete).toContain("text-[18px]");
    // Le contenu laisse la place de la barre empilée.
    expect(html).toContain("max-[239px]:pb-6");
  });

  it("« Plus » : un <details> dans le HTML du serveur, avec les autres rubriques et la déconnexion", () => {
    const bas = cadre();
    expect(barre(bas)).toContain("<details");
    expect(barre(bas)).not.toContain("<dialog");
    for (const adresse of ["/ma-page", "/supports", "/documents"])
      expect(bas).toContain(`href="${BASE}${adresse}"`);
    expect(bas).toContain("Mes documents");
    expect(cadre()).toMatch(/<details[\s\S]*Se déconnecter \?[\s\S]*<\/details>/);
  });

  it("Mes supports n'est plus dans la barre (18 px : 4 cases) : un seul lien, dans la feuille « Plus »", () => {
    const bas = barre(cadre());
    expect(bas).not.toContain("Journée");
    expect((bas.match(new RegExp(`href="${BASE}/supports"`, "g")) ?? []).length).toBe(1);
  });

  it("« Plus » est actif quand la page est hors barre ; « Commissions » quand c'est « factures »", () => {
    expect(barre(cadre("documents"))).toMatch(/aria-current="page"[^>]*>[\s\S]*?Plus/);
    expect(barre(cadre("factures"))).toMatch(/aria-current="page"[^>]*>[\s\S]*?Commissions/);
  });

  it("sur Mes supports, « Plus » est la seule case allumée", () => {
    const bas = barre(cadre("supports"));
    expect((bas.match(/aria-current="page"[^>]*>[\s\S]*?Plus/g) ?? []).length).toBeGreaterThan(0);
    expect(bas).not.toMatch(/aria-current="page"[^>]*>[\s\S]*?Accueil/);
  });

  it("console : « Plus » est un <details> natif, sans bouton, sans déconnexion ni formulaire", () => {
    const bas = barre(cadre("accueil", console_));
    expect(bas).toContain("<details");
    expect(bas).not.toContain("<dialog");
    expect(bas).not.toMatch(/<button|<form|Se déconnecter/);
  });

  it("en-tête : la photo mène à « Ma photo », « Aide » dans les deux menus", () => {
    const html = cadre();
    const entete = /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
    expect(entete).toContain(`href="${BASE}/photo"`);
    // Lot 2-G : « Aide » est aussi dans l'en-tête du menu simplifié.
    expect(entete).toContain(">Aide<");
    h.fiches = false;
    const ancien = /<header[\s\S]*?<\/header>/.exec(cadre())?.[0] ?? "";
    expect(ancien).toContain(`href="${BASE}/aide"`);
    expect(ancien).toContain(">Aide<");
  });

  it("menu non simplifié : les pages hors barre du bas restent atteignables, dans « Plus »", () => {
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

  it("interrupteur challenges allumé : l'onglet « Challenge » est sous « Mes commissions »", () => {
    h.challenges = true;
    expect(cadre("factures")).toContain(">Challenge<");
    expect(cadre("documents")).not.toContain(">Challenge<");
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
    expect(html).toMatch(/<h1[^>]*><em data-accent=""[^>]*>Titre<\/em><\/h1>/);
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

describe("CadreV10 : la charte (lot DESIGN 1)", () => {
  const h1 = (titre: string) =>
    /<h1[^>]*>([\s\S]*?)<\/h1>/
      .exec(cadre("accueil", { titre }))?.[1]
      ?.replace(/ class="[^"]*"/, "");

  it("le logo officiel (fichier du site) : panneau et en-tête du téléphone", () => {
    const html = cadre();
    const logo = /<img src="\/images\/axion-ia-logo-vectoriel-couleur\.svg" alt="Axion-IA\.com"/g;
    expect(html.match(logo)).toHaveLength(2);
    expect(aside(html)).toMatch(logo);
    // Seul sur le panneau, 108 px de large : pas de pastille claire autour.
    expect(aside(html)).toMatch(/w-\[108px\]/);
    expect(aside(html)).not.toContain("bg-bg");
  });

  it("sans photo : l'initiale blanche sur dégradé brique, quel que soit le prénom", () => {
    for (const prenom of ["Camille", "Hugo", "Zoé"]) {
      const cercle = /<span aria-hidden="true" class="([^"]*)">\p{L}<\/span>/u.exec(
        aside(cadre("accueil", { prenom })),
      )?.[1];
      expect(cercle).toContain("text-white");
      expect(cercle).toContain("var(--color-terracotta-deep)");
      expect(cercle).not.toMatch(/-soft\)|abricot/);
    }
  });

  it("« Mes documents », « Aide » et « Se déconnecter » : dans le pied collé en bas du panneau", () => {
    for (const fiches of [true, false]) {
      h.fiches = fiches;
      const colonne = aside(cadre());
      const pied = colonne.slice(colonne.indexOf("sticky bottom-0"));
      for (const l of ["Mes documents", "Aide", "Se déconnecter"]) expect(pied).toContain(l);
      expect(colonne.match(/>Aide</g)).toHaveLength(1);
    }
  });

  it("les styles du nouveau dessin ne touchent jamais l'espace actuel : tous sous [data-cadre-v10]", () => {
    const css = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");
    const neuf = css.slice(css.indexOf("NOUVEL espace : le dessin")).replace(/^[\s\S]*?\*\//, "");
    // Une règle « @media » n'est pas un sélecteur : on l'ouvre et on contrôle ce qu'elle contient.
    const regles = neuf.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "");
    const selecteurs = [...regles.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim());
    expect(selecteurs.length).toBeGreaterThan(5);
    for (const s of selecteurs) expect(s).toMatch(/^(@font-face$|\[data-cadre-v10\]\s)/);
  });

  it("bouton désactivé : jamais le dégradé brique (le texte y serait illisible)", () => {
    const css = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");
    expect(css).toContain(
      ":is(.bg-terracotta, .bg-terracotta-deep):not(:disabled, :hover, [aria-current]) {",
    );
    expect(css).not.toMatch(/\.bg-terracotta\s*\{/);
  });

  it("le dernier mot du titre, et lui seul, est accentué ; la ponctuation reste dehors", () => {
    expect(h1("Mes commissions")).toBe('Mes <em data-accent="">commissions</em>');
    expect(h1("Une question ?")).toBe('Une <em data-accent="">question</em> ?');
    expect(h1("…")).toBe("…");
  });

  it("« Déclarer une entreprise » : safran, texte encre, signe plus", () => {
    const lienDeclarer = /<a href="[^"]*#declarer"[\s\S]*?<\/a>/.exec(aside(cadre()))?.[0] ?? "";
    expect(lienDeclarer).toContain("bg-[var(--color-pep-safran)]");
    expect(lienDeclarer).toContain("text-ink");
    expect(lienDeclarer).toContain("M12 5v14M5 12h14");
  });

  it("chaque rubrique a sa tuile de couleur ; l'active, le dégradé brique et le repère safran", () => {
    const colonne = aside(cadre("entreprises"));
    const actif = /<a [^>]*aria-current="page"[^>]*>/.exec(colonne)?.[0] ?? "";
    expect(actif).toContain("linear-gradient");
    expect(actif).toContain("before:bg-[var(--color-pep-safran)]");
    expect(colonne).toContain("text-[var(--color-pep-jaune-clair)]");
  });
});

// Écran bas : le bas fixe du menu recouvrait « Mes commissions ». Les hauteurs elles-mêmes se mesurent au
// navigateur ; cet essai tient la règle de hauteur, les cibles de 44 px et la taille du texte du menu.
describe("menu de gauche sur écran bas", () => {
  const BAS = "[@media(max-height:800px)]:";

  it("profil sur une ligne, lignes et déconnexion à 44 px, texte du menu à 18 px", () => {
    const html = cadre("commissions");
    const panneau = html.slice(html.indexOf("<aside"), html.indexOf("</aside>"));
    expect(panneau).toContain(`${BAS}flex-row`);
    const lignes = [...panneau.matchAll(/<a [^>]*class="(relative flex [^"]*)"/g)];
    expect(lignes.length).toBeGreaterThanOrEqual(5);
    for (const [, classe] of lignes) {
      expect(classe).toContain(`${BAS}min-h-[44px]`);
      expect(classe).toContain("text-[18px]");
    }
    expect(panneau).toMatch(/<summary class="[^"]*\[@media\(max-height:800px\)\]:min-h-\[44px\]/);
  });

  it("très bas : les titres de groupe restent lus, sans prendre de place", () => {
    expect(cadre("accueil")).toContain("[@media(max-height:700px)]:sr-only");
  });
});

describe("menu de gauche : lisible à 18 px", () => {
  const panneauDe = (html: string) => html.slice(html.indexOf("<aside"), html.indexOf("</aside>"));

  it("tout le texte à 18 px (hors l'initiale de la photo) ; colonne de 312 px", () => {
    const html = cadre("commissions", { signeLe: new Date("2026-12-01T10:00:00Z") });
    const panneau = panneauDe(html);
    // Le bouton « Déclarer » porte 19 px de son gabarit, remplacés par « text-[18px]! » (mesuré au navigateur).
    expect(panneau).toMatch(
      /<a [^>]*class="[^"]*text-\[18px\]![^"]*"[^>]*href="[^"]*#declarer"|<a [^>]*href="[^"]*#declarer"[^>]*class="[^"]*text-\[18px\]!/,
    );
    const tailles = [...panneau.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect([...new Set(tailles)].filter((t) => t !== 19).sort()).toEqual([18, 26]);
    expect(html).toContain("min-[900px]:grid-cols-[312px_minmax(0,1fr)]");
  });

  it("le contenu suit : la ligne d'information du bas se range après la même largeur", () => {
    const css = readFileSync(join(process.cwd(), "src/app/apporteur/information-crm.css"), "utf8");
    expect(css).toContain("--menu: 312px;");
  });

  it("« Axion-IA.com » d'un seul tenant sous le prénom", () => {
    const panneau = panneauDe(cadre("accueil", { signeLe: new Date("2026-12-01T10:00:00Z") }));
    expect(panneau).toContain('<span class="whitespace-nowrap">Axion-IA.com</span>');
  });

  it("« Se déconnecter » : la question à côté du menu, avec « Annuler », sans JavaScript", () => {
    const panneau = panneauDe(cadre());
    const bloc = /<details[\s\S]*?<\/details>/.exec(panneau)![0];
    const resume = /<summary[\s\S]*?<\/summary>/.exec(bloc)![0];
    // Ouvert, le même bouton s'appelle « Annuler » et se range dans la question.
    expect(resume).toMatch(/group-open:hidden[^>]*>[\s\S]*Se déconnecter/);
    expect(resume).toMatch(/hidden group-open:inline[^>]*>Annuler/);
    expect(resume).toContain("group-open:fixed");
    // La question sort du panneau, à sa droite ; la ligne du menu garde sa place.
    expect(bloc).toMatch(/<div class="[^"]*\bfixed bottom-4 left-\[316px\]/);
    expect(bloc).toMatch(/<details class="group min-h-\[48px\]/);
    expect(bloc).not.toContain("<script");
    // Le panneau passe devant la page : la question n'est pas recouverte.
    expect(panneau).toContain("sticky top-3 z-30");
  });

  it("téléphone : la question de la feuille « Plus » est inchangée", () => {
    const html = cadre();
    const hors = html.slice(html.indexOf("</aside>"));
    expect(hors).not.toContain("Annuler");
  });

  it("le téléphone garde 18 px : barre du bas et feuille « Plus »", () => {
    const html = cadre("accueil");
    const hors = html.slice(html.indexOf("</aside>"));
    expect(hors).toContain("text-[1.125rem]");
    expect(hors).toContain("text-[18px]");
    expect(hors).not.toMatch(/text-\[1[0-7]px\]/);
  });
});
