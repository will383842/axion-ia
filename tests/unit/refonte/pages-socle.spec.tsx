/**
 * Socle des pages v2027 (PR 1) : le MÉCANISME ne change rien pour le visiteur.
 * - interrupteur : toutes les clés posées, seules les clés allumées à « nouvelle », fichier sans import ;
 * - `choix.ts` : faux hors « fr », ne charge `apercu.ts` (donc `@/auth`) qu'à la demande ;
 * - aucun `"use client"` dans le socle ni dans `_v2027/`, aucun import STATIQUE de `_v2027` dans un `page.tsx` ;
 * - tout module client importé par `_v2027/` l'est déjà par l'ancienne page de la même route ;
 * - feuille statique : aucun hex, aucun rgba, toutes les règles sous `.p27` ;
 * - garde commune des valeurs interdites.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FeuilleEnLigne } from "@/components/pages-2027/socle/feuille-en-ligne";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { sansCommentaires, textesDe, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";
import { atteints, estClient, fichiersSous } from "./outils/imports";

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const SOCLE = resolve(RACINE, "src/components/pages-2027");
const v2027 = fichiersSous(resolve(RACINE, "src/app"), (f) =>
  /[\\/]_v2027[\\/].+\.(tsx?|jsx?)$/.test(f),
);
const pagesApp = fichiersSous(resolve(RACINE, "src/app"), (f) => /[\\/]page\.tsx$/.test(f));
const socleFichiers = fichiersSous(SOCLE, (f) => /\.(tsx?)$/.test(f));

// Même graphe que `atteints`, mais chaque fichier n'est lu qu'une fois : plus de cent routes partagent les
// mêmes modules, et les relire bloquait le fil assez longtemps pour que Vitest perde son rapport en CI.
const directs = new Map<string, string[]>();
/** Imports directs d'un fichier, vus par `atteints` : chaque enfant est noté puis exclu, donc non suivi. */
function importsDirects(f: string): string[] {
  let enfants = directs.get(f);
  if (!enfants) {
    const trouves: string[] = [];
    atteints(RACINE, [f], (g) => g !== f && trouves.push(g) > 0);
    directs.set(f, (enfants = trouves));
  }
  return enfants;
}
function clientsAtteints(entrees: string[], exclure: (f: string) => boolean = () => false) {
  const vus = new Set<string>();
  const pile = [...entrees];
  while (pile.length) {
    const f = pile.pop() as string;
    if (vus.has(f) || exclure(f)) continue;
    vus.add(f);
    pile.push(...importsDirects(f));
  }
  return [...vus].filter(clientUneFois);
}
const clients = new Map<string, boolean>();
function clientUneFois(f: string): boolean {
  let c = clients.get(f);
  if (c === undefined) clients.set(f, (c = estClient(f)));
  return c;
}

describe("interrupteur des pages", () => {
  it("pages.ts : aucune importation, au moins 65 clés, seules les clés listées (groupes 1 à 3) à « nouvelle »", () => {
    const src = sansCommentaires(lire("src/lib/refonte/pages.ts"));
    expect(src).not.toMatch(/^\s*import\s/m);
    expect(Object.keys(REFONTE.pages).length).toBeGreaterThanOrEqual(65);
    const allumees = [
      "accueil",
      "tarifs",
      "catalogue",
      "journee-ia",
      "audit",
      "prix-audit-ia",
      "formations",
      "formation-fiche",
      "coaching",
      "mise-en-place",
      "mise-en-place-fonction",
      "mise-en-place-index",
      "sites-web",
      "sites-web-gabarit",
      "contact",
      "presse",
      "appel",
      "faq",
      "faq-thematique",
      "faq-fiche",
      "ai-act",
      "secteurs",
      "secteur",
      "blog",
      "blog-article",
      "glossaire",
      "glossaire-fiche",
      "ressources",
      "galerie",
      "galerie-fiche",
      "guides",
      "guide",
      "stack-ia",
      "stack-ia-outil",
      "cartographie",
      "pour-tpe",
      "pour-pme",
      "pour-associations",
      "pour-administrations",
      "pour-federations",
      "preferences-cookies",
      // Allumage lot 5 : annonces (Indeed, Le Bon Coin) et page « Retrouvez Axion-IA.com ».
      "landing-annonce",
      "retrouvez",
      "affiches",
      "espace-ressources",
      "espace-client",
      "verifier-attestation",
      "questionnaire-client",
      "desabonnement",
      "mes-donnees",
      "vivier-opposition",
      "robot",
      "appel-annuler",
      "appel-reporter",
      "legal",
      "aide",
      "aide-article",
      "plan-du-site",
      "recherche",
      "confirmation",
      "methodologie",
      "transparence",
      "corrections",
      "accessibilite",
      "sous-processeurs",
      "charte-editoriale",
      "a-propos",
      "guide-ia",
      "avis",
      "avis-charte",
      "audit-niveau",
      "audit-demande",
      "mise-en-place-brique",
      "formations-metiers",
      "interventions-demande",
      "simulateur",
      "landing-apporteurs",
      "avis-fiche",
      "avis-facette",
      "avis-deposer",
      "avis-donner",
      "avis-collaborateur",
      // Lot 3 :
      "formations-secteurs",
      "barometre",
      "comparatifs",
      "comparatif-fiche",
      "observatoire",
      "erreur",
      "cas-usage-hub",
      "cas-usage",
      "cas-concrets",
      "demande-devis",
      "podcast",
      "memo-isere",
      "visibilite-entreprise",
      "confirmation-newsletter",
      // Lot 7 :
      "diagnostic",
      "questionnaire-barometre",
      "simulateur-tunnel",
      // Lot 8 :
      "connaissances",
      "implantations",
      "actualite",
      "presse-communique",
      // Lot 9 :
      "livres",
      "livre-fiche",
      // Lot 10 :
      "blog-rubrique",
      "blog-facette",
      "porte-formateur",
      "espace-formateur",
      // Lot 11 :
      "porte-apporteur",
      // Lot 12 :
      "landing-qr",
      // Lot 13 :
      "portail",
      // Allumage lot 4 : carrières et candidatures, apporteurs, départements.
      "carrieres",
      "carriere-offre",
      "carriere-postuler",
      "candidature-spontanee",
      "carrieres-widget",
      "carrieres-widget-builder",
      "completer-candidature",
      "candidature-supprimer",
      "apporteur-dossier",
      "apporteur-commissions",
      "apporteur-video",
      "apporteur-video-merci",
      "departement",
      // Lot 6 :
      "interventions",
      "actualites",
      // Dernier allumage : régions, villes et prestations par ville.
      "region",
      "ville",
      "prestation-ville",
    ];
    // Les clés « ancienne » ne sont pas figées ici : elles se dérivent de pages.ts (toute clé hors liste).
    const cles = Object.keys(REFONTE.pages);
    expect(
      cles.filter(
        (c) =>
          !allumees.includes(c) && REFONTE.pages[c as keyof typeof REFONTE.pages] !== "ancienne",
      ),
    ).toEqual([]);
    expect(allumees.filter((c) => !cles.includes(c))).toEqual([]);
    for (const [cle, valeur] of Object.entries(REFONTE.pages))
      expect([cle, valeur]).toEqual([cle, allumees.includes(cle) ? "nouvelle" : "ancienne"]);
  });

  it("choix.ts : apercu.ts n'est importé qu'à la demande, jamais statiquement", () => {
    const src = sansCommentaires(lire("src/lib/refonte/choix.ts"));
    expect(src).not.toMatch(/^import .*["']\.\/apercu["']/m);
    expect(src).not.toMatch(/@\/auth|next\/headers/);
    expect(src).toContain('await import("./apercu")');
  });
});

describe("choix.ts (sans mock de @/auth)", () => {
  it("faux hors locale « fr », sans toucher à l'aperçu", async () => {
    expect(await pageNouvelle("accueil", "en")).toBe(false);
  });

  it("« ancienne » : sans aperçu faux, avec aperçu vrai (lireApercu simulé) ; noindex seulement en aperçu", async () => {
    for (const apercu of [false, true]) {
      vi.resetModules();
      vi.doMock("@/lib/refonte/apercu", () => ({ lireApercu: async () => apercu }));
      const { pageNouvelle: pn } = await import("@/lib/refonte/choix");
      expect(await pn("landing-tour", "fr")).toBe(apercu);
      expect(await pn("tarifs", "fr")).toBe(true);
    }
    vi.doUnmock("@/lib/refonte/apercu");
    const m = avecApercu("landing-tour", { title: "x" });
    expect(m.robots).toEqual({ index: false, follow: false });
    expect(m.title).toBe("x");
    // page allumée : métadonnées telles quelles, aucun noindex
    expect(avecApercu("tarifs", { title: "x" }).robots).toBeUndefined();
  });
});

describe("aucun JavaScript client ajouté", () => {
  it("aucun « use client » dans le socle ni dans _v2027/", () => {
    for (const f of [...socleFichiers, ...v2027]) expect(estClient(f), f).toBe(false);
  });

  it("aucun module « use client » atteint depuis le socle (hors paquets npm)", () => {
    const clients = [...atteints(RACINE, socleFichiers)].filter(estClient);
    expect(clients).toEqual([]);
  });

  it("aucun page.tsx n'importe _v2027 statiquement (seulement await import)", () => {
    for (const f of pagesApp) {
      const src = sansCommentaires(readFileSync(f, "utf8"));
      expect(src, f).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
      expect(src, f).not.toMatch(/^\s*import\s*["'][^"']*_v2027/m);
    }
  });

  it("tout module client atteint par _v2027/ l'est déjà par l'ancienne page de la même route", () => {
    const parRoute = new Map<string, string[]>();
    for (const f of v2027) {
      const route = f.slice(0, f.search(/[\\/]_v2027[\\/]/));
      parRoute.set(route, [...(parRoute.get(route) ?? []), f]);
    }
    const fautes: string[] = [];
    for (const [route, fichiers] of parRoute) {
      // Une route sans page (gestionnaire de route, ex. `/qr/<slug>`) : son point d'entrée est `route.ts`.
      // Un `_v2027/` partagé par tout un segment (ex. `/portail`) : points d'entrée = toutes les pages et routes dessous.
      const entrees = existsSync(join(route, "page.tsx"))
        ? [join(route, "page.tsx")]
        : existsSync(join(route, "route.ts"))
          ? [join(route, "route.ts")]
          : fichiersSous(route, (f) => /[\\/](page\.tsx|route\.ts)$/.test(f));
      // Le `layout.tsx` du segment est déjà servi avec l'ancienne page : ses modules client sont « déjà présents ».
      if (existsSync(join(route, "layout.tsx"))) entrees.push(join(route, "layout.tsx"));
      const dejaPresents = new Set(clientsAtteints(entrees, (f) => /[\\/]_v2027[\\/]/.test(f)));
      for (const c of clientsAtteints(fichiers)) {
        // Exception voulue (allumage de /contact) : le formulaire court à 3 champs est un îlot client NOUVEAU ;
        // l'ancien formulaire complet reste intact pour l'ancienne page et ses autres usages.
        if (/[\\/]FormulaireContactCourt\.tsx$/.test(c)) continue;
        // Exception voulue (CARTE-6, zoom de la carte de France) : deux îlots clients NOUVEAUX, chargés à la demande
        // (arrivée dans l'écran ou première interaction), jamais dans le premier chargement.
        if (/carte-france[\\/](ChargeurZoom|ZoomCarte)\.tsx$/.test(c)) continue;
        // Exception voulue (vignettes en 502 passager) : îlot sans rendu, ≈ 0,3 Ko, sur la SEULE route de la galerie ;
        // une image en erreur ne peut être redemandée que par le navigateur.
        if (/[\\/]galerie$/.test(route) && /galerie[\\/]RelanceImages\.tsx$/.test(c)) continue;
        if (!dejaPresents.has(c)) fautes.push(`${route} : ${c}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it("l'outil de comparaison voit bien un module client introduit seulement par _v2027/", () => {
    const tmp = mkdtempSync(join(tmpdir(), "p27-"));
    const w = (rel: string, txt: string) => {
      mkdirSync(dirname(join(tmp, rel)), { recursive: true });
      writeFileSync(join(tmp, rel), txt);
    };
    w("r/page.tsx", 'import { A } from "./a";\nexport default A;\n');
    w("r/a.tsx", '"use client";\nexport const A = 1;\n');
    w(
      "r/_v2027/Corps.tsx",
      'import { A } from "../a";\nimport { B } from "../b";\nexport default [A, B];\n',
    );
    w("r/b.tsx", '"use client";\nexport const B = 1;\n');
    const dejaPresents = new Set(
      [...atteints(tmp, [join(tmp, "r/page.tsx")], (f) => /_v2027/.test(f))].filter(estClient),
    );
    const neufs = [...atteints(tmp, [join(tmp, "r/_v2027/Corps.tsx")])]
      .filter(estClient)
      .filter((c) => !dejaPresents.has(c));
    expect(neufs.map((c) => c.replace(tmp, ""))).toEqual(["/r/b.tsx"]);
  });
});

describe("feuille statique du socle", () => {
  const css = lire("public/refonte/socle-2027.css");
  const corps = css.replace(/\/\*[\s\S]*?\*\//g, "");

  it("aucun hex, aucun rgba", () => {
    expect(corps).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(/);
  });

  it("toutes les règles sont sous .p27 (aucun sélecteur global)", () => {
    const selecteurs = [...corps.matchAll(/([^{}@]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter(Boolean);
    const hors = selecteurs
      // `@font-face` ne se place pas sous un sélecteur ; sa famille « Manrope 2027 » est propre aux pages v2027.
      .filter((s) => !/^(?:from|to|\d+%|media\b.*|font-face)$/.test(s))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith(".p27"));
    expect(hors).toEqual([]);
  });

  it("n'est lue que par un <link precedence> : aucun import CSS dans le socle", () => {
    for (const f of socleFichiers)
      expect(readFileSync(f, "utf8"), f).not.toMatch(/import\s+["'][^"']+\.css["']/);
    // La feuille est écrite dans le HTML (`<style href precedence>`, repli `<link precedence>`) : jamais importée.
    expect(lire("src/components/pages-2027/socle/feuille-en-ligne.tsx")).toContain(
      'precedence="default"',
    );
    expect(lire("src/components/pages-2027/socle/FeuillePages2027.tsx")).toContain(
      "FeuilleEnLigne",
    );
  });

  it("feuille de PAGE : <style> ordinaire, ni href ni precedence (démontée avec la page) ; socle : remonté", () => {
    // Un `<style href precedence>` est remonté dans <head> par React 19 et n'en sort JAMAIS : après une navigation
    // côté client, la feuille de la page quittée (tout est sous `.p27`) déformait la page suivante.
    const page = renderToStaticMarkup(<FeuillePage2027 cle="accueil" />);
    const balise = /^<style\b[^>]*>/.exec(page)?.[0] ?? "";
    expect(balise).toBe('<style data-feuille="/refonte/pages/accueil.css">');
    expect(balise).not.toMatch(/\b(?:data-)?(?:href|precedence)=/);
    expect(page).toContain(".p27 .bras-v");
    expect(page).not.toContain("<link");

    // Le socle écrit d'abord le préchargement de la police v2027, puis sa feuille.
    const rendu = renderToStaticMarkup(<FeuillePages2027 />);
    const prechargement = /^<link rel="preload" [^>]*manrope-latin-var\.woff2[^>]*>/.exec(rendu);
    expect(prechargement).not.toBeNull();
    const socle = rendu.slice(prechargement![0].length);
    const baliseSocle = /^<style\b[^>]*>/.exec(socle)?.[0] ?? "";
    expect(baliseSocle).toMatch(/\bhref="\/refonte\/socle-2027\.css"/);
    expect(baliseSocle).toMatch(/\bprecedence="default"/);
    expect(baliseSocle).not.toContain("data-feuille");
  });

  it("FeuilleEnLigne : remontée par défaut ; repli <link> si le fichier est illisible, démontable pour une feuille de page", () => {
    const defaut = renderToStaticMarkup(
      <FeuilleEnLigne chemin="/refonte/nav-2027.css" versionnee="/refonte/nav-2027.css?v=t" />,
    );
    const baliseDefaut = /^<style\b[^>]*>/.exec(defaut)?.[0] ?? "";
    expect(baliseDefaut).toMatch(/\bhref="\/refonte\/nav-2027\.css"/);
    expect(baliseDefaut).toMatch(/\bprecedence="default"/);
    const repli = (remontee: boolean): string =>
      renderToStaticMarkup(
        <FeuilleEnLigne
          chemin="/refonte/pages/absente-du-disque.css"
          versionnee="/refonte/pages/absente-du-disque.css?v=t"
          remontee={remontee}
        />,
      );
    for (const remontee of [true, false]) {
      expect(repli(remontee)).toMatch(/^<link\b/);
      expect(repli(remontee)).toContain('rel="stylesheet"');
      expect(repli(remontee)).toContain('href="/refonte/pages/absente-du-disque.css?v=t"');
      expect(repli(remontee)).not.toContain("<style");
    }
    // Socle et nav : `precedence`, React remonte la balise dans <head> (elle vaut pour toutes les pages).
    expect(repli(true)).toMatch(/\bprecedence="default"/);
    expect(repli(true)).not.toContain("data-feuille");
    // Feuille de PAGE : AUCUN `precedence`. Avec lui, React remonte le <link> dans <head> et ne le retire jamais : la
    // feuille de la page quittée restait active sur la page suivante, par le repli. Sans lui, la balise reste dans la
    // page et se démonte avec elle. `data-feuille` : même repère que le <style> (tests e2e).
    expect(repli(false)).not.toMatch(/\bprecedence\b/);
    expect(repli(false)).toContain('data-feuille="/refonte/pages/absente-du-disque.css"');
  });

  it("aucune feuille de page ne peut être remontée : le seul `precedence` du repli est celui du mode remonté", () => {
    const source = sansCommentaires(lire("src/components/pages-2027/socle/feuille-en-ligne.tsx"));
    // Deux `precedence` en tout : le <link> de repli et le <style>, tous deux APRÈS le retour du mode non remonté.
    expect(source.match(/precedence=/g) ?? []).toHaveLength(2);
    const sortieNonRemontee = source.lastIndexOf("if (!remontee)");
    expect(sortieNonRemontee).toBeGreaterThan(-1);
    const branchePage = source.slice(source.indexOf("export function FeuilleEnLigne"));
    for (const m of branchePage.matchAll(/if \(!remontee\) return ([^;]+);/g))
      expect(m[1]).not.toContain("precedence");
    expect([...branchePage.matchAll(/if \(!remontee\) return /g)]).toHaveLength(2);
  });
});

describe("composants du socle (rendu serveur)", () => {
  it("CadrePage2027 + Section + Titre + BoutonAppel : un h1, marqueur data-refonte, adresse d'appel du registre", async () => {
    const { CadrePage2027 } = await import("@/components/pages-2027/socle/CadrePage2027");
    const { Section } = await import("@/components/pages-2027/socle/Section");
    const { Titre } = await import("@/components/pages-2027/socle/Titre");
    const { BoutonAppel } = await import("@/components/pages-2027/socle/BoutonAppel");
    const html = renderToStaticMarkup(
      <CadrePage2027 cle="tarifs">
        <Section fond="mocha" etiquette="t">
          <Titre niveau={1} id="t" texte={{ avant: "Un ", accent: "titre" }} />
          <BoutonAppel depuis="tarifs" micro />
        </Section>
      </CadrePage2027>,
    );
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('aria-labelledby="t"');
    expect(html.match(/<h1/g)).toHaveLength(1);
    // H10 : lien nu, l'emplacement part dans l'événement Plausible « Appel clic » (classe du lien).
    expect(html).toContain('href="/fr/appel"');
    expect(html).not.toContain("?depuis=");
    expect(html).toContain('plausible-event-name=Appel+clic plausible-event-depuis=tarifs"');
    expect(html).toContain("/refonte/socle-2027.css");
    expect(trouverInterdits(html.replace(/<[^>]+>/g, " "))).toEqual([]);
  });

  it("Faq : texte visible = FAQPage ; FilAriane : BreadcrumbList ; JSON-LD dans le HTML", async () => {
    const { Faq } = await import("@/components/pages-2027/socle/Faq");
    const { FilAriane } = await import("@/components/pages-2027/socle/FilAriane");
    const questions = [
      { q: "Première question ?", r: "Première réponse." },
      { q: "Seconde question ?", r: "Seconde réponse." },
    ];
    const faq = renderToStaticMarkup(<Faq id="faq" questions={questions} />);
    for (const x of questions) {
      expect(faq).toContain(x.q);
      expect(faq).toContain(`"name":"${x.q}"`);
      expect(faq).toContain(`"text":"${x.r}"`);
    }
    expect(faq).toContain('"@type":"FAQPage"');
    const fil = renderToStaticMarkup(
      <FilAriane
        items={[
          { nom: "Accueil", href: "/" },
          { nom: "Tarifs", href: "/tarifs" },
        ]}
      />,
    );
    expect(fil).toContain('"@type":"BreadcrumbList"');
    expect(fil).toContain('aria-current="page"');
    expect(fil).toContain('href="/fr"');
    expect(fil).not.toMatch(/href="\/(?!fr)/);
  });

  it("aucune valeur interdite ni prix en dur dans le texte du socle", () => {
    for (const f of socleFichiers) {
      expect(trouverInterdits(sansCommentaires(readFileSync(f, "utf8"))), f).toEqual([]);
    }
  });
});

describe("garde commune des valeurs interdites", () => {
  it("refuse chaque forme du registre", () => {
    const cas = [
      "Notre Diagnostic IA",
      "un échange de 45 min",
      "4 470 €",
      "7 fois plus",
      "prix ferme",
      "tout compris",
      "à partir de 990 €",
      "résultat garanti",
      "un cadeau",
      "une PME et TPE",
      "de 2 à 250 salariés",
      "des heures perdues",
      "le patron",
      "depuis 2023",
      "1 490 €",
      "Williams anime la Journée IA",
      "Les ressaisies, les devis et les relances.",
      "Le Bras droit IA rédige vos comptes rendus.",
    ];
    for (const c of cas) expect(trouverInterdits(c), c).not.toEqual([]);
  });

  it("laisse passer un texte conforme", () => {
    expect(
      trouverInterdits(
        "Veille réglementaire et factures fournisseurs. Un seul mot du trio : devis. Une journée pour votre équipe.",
      ),
    ).toEqual([]);
  });

  it("textesDe lit toutes les chaînes d'un objet", () => {
    expect(textesDe({ a: "x", b: [{ c: "y" }, 3] })).toEqual(["x", "y"]);
  });
});

describe("outil de liens", () => {
  it("reconnaît une page sur disque et refuse une adresse inventée", () => {
    expect(lienResolu("/appel")).toBe(true);
    expect(lienResolu("/page-qui-nexiste-pas")).toBe(false);
  });
});
