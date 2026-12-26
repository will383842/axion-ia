/**
 * Lot B2 : formulaires et pages isolées v2027 (diagnostic, demande de devis + confirmation, podcast, mémo Isère,
 * visibilité entreprise, confirmation de la lettre, questionnaire du baromètre). Garde des valeurs interdites, un seul H1,
 * formulaires RÉELS réutilisés (mêmes composants), « En bref » citable, FAQ visible = FAQPage, liens sur disque, aucun JS
 * client nouveau, interrupteur (import dynamique).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";

import { lienResolu } from "./outils/liens";
import { sansCommentaires, textesDe, trouverInterdits } from "./outils/garde-valeurs";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-test="formulaire-reel-devis" />,
}));
vi.mock("@/components/forms/PodcastRequestForm", () => ({
  PodcastRequestForm: () => <form data-test="formulaire-reel-podcast" />,
}));
vi.mock("@/components/score-ia-pme/RetraitBloc", () => ({
  RetraitBloc: () => <form data-test="retrait-reel" />,
}));
vi.mock("@/components/lp/LandingViewTracker", () => ({ LandingViewTracker: () => null }));
vi.mock("@/components/recrutement/landings/SuiviClicsLanding", () => ({
  SuiviClicsLanding: () => null,
}));

import * as devis from "../../../src/app/[locale]/demande-devis/_v2027/contenu-2027";
import * as podcast from "../../../src/app/[locale]/podcast/_v2027/contenu-2027";
import * as diag from "../../../src/app/[locale]/diagnostic/_v2027/contenu-2027";
import * as memo from "../../../src/app/[locale]/memo-isere/_v2027/contenu-2027";
import * as visi from "../../../src/app/[locale]/visibilite-entreprise/_v2027/contenu-2027";
import * as news from "../../../src/app/[locale]/confirmation/newsletter/_v2027/contenu-2027";
import * as quest from "../../../src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/contenu-2027";
import {
  CorpsConfirmationDevis2027,
  CorpsDemandeDevis2027,
} from "../../../src/app/[locale]/demande-devis/_v2027/Corps";
import { CorpsPodcast2027 } from "../../../src/app/[locale]/podcast/_v2027/Corps";
import { CorpsDiagnostic2027 } from "../../../src/app/[locale]/diagnostic/_v2027/Corps";
import { CorpsMemoIsere2027 } from "../../../src/app/[locale]/memo-isere/_v2027/Corps";
import { CorpsVisibilite2027 } from "../../../src/app/[locale]/visibilite-entreprise/_v2027/Corps";
import { CorpsConfirmationNewsletter2027 } from "../../../src/app/[locale]/confirmation/newsletter/_v2027/Corps";
import { CorpsQuestionnaire2027 } from "../../../src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/Corps";
import { metaQuestionnaire2027 } from "../../../src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/meta-2027";
import { TEXTE_CONSENTEMENT as CONSENTEMENT_BAROMETRE } from "@/content/barometre-questionnaire/textes";
import { PREMIER_CONTACT, prixJourneeIa } from "@/content/offre";
import { TEXTE_CONSENTEMENT as CONSENTEMENT_SCORE } from "@/lib/score-ia-pme/constantes";

const RACINE = resolve(__dirname, "../../..");
const APP = resolve(RACINE, "src/app/[locale]");
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
const rendre = (el: ReactElement) => renderToStaticMarkup(el);

interface Cas {
  nom: string;
  cle: string;
  dossier: string;
  contenu: Record<string, unknown>;
  rendu: () => string;
  /** Feuille propre à la page (passe « grille qualité » du 22/12) ; absente = feuille de la famille. */
  feuille?: string;
}

const CAS: Cas[] = [
  {
    nom: "demande de devis",
    cle: "demande-devis",
    dossier: "demande-devis",
    contenu: devis,
    rendu: () => rendre(<CorpsDemandeDevis2027 />),
  },
  {
    nom: "confirmation du devis",
    cle: "demande-devis",
    dossier: "demande-devis",
    contenu: devis.CONFIRMATION,
    rendu: () => rendre(<CorpsConfirmationDevis2027 />),
  },
  {
    nom: "podcast",
    cle: "podcast",
    dossier: "podcast",
    contenu: podcast,
    rendu: () => rendre(<CorpsPodcast2027 />),
    feuille: "podcast",
  },
  {
    nom: "score",
    cle: "diagnostic",
    dossier: "diagnostic",
    contenu: diag,
    rendu: () =>
      rendre(
        <CorpsDiagnostic2027 dateMaj="19 décembre 2026" flux={<div data-test="flux-reel" />} />,
      ),
  },
  {
    nom: "mémo Isère",
    cle: "memo-isere",
    dossier: "memo-isere",
    contenu: memo,
    rendu: () => rendre(<CorpsMemoIsere2027 />),
    feuille: "memo-isere",
  },
  {
    nom: "visibilité entreprise",
    cle: "visibilite-entreprise",
    dossier: "visibilite-entreprise",
    contenu: visi,
    rendu: () => rendre(<CorpsVisibilite2027 />),
  },
  {
    nom: "confirmation de la lettre (à confirmer)",
    cle: "confirmation-newsletter",
    dossier: "confirmation/newsletter",
    contenu: news,
    rendu: () => rendre(<CorpsConfirmationNewsletter2027 token="jeton-test" />),
  },
  {
    nom: "questionnaire du baromètre",
    cle: "questionnaire-barometre",
    dossier: "questionnaire-barometre-ia-2027",
    contenu: quest,
    rendu: () =>
      rendre(
        <CorpsQuestionnaire2027
          formulaire={<form data-test="formulaire-reel-barometre" />}
          ferme={null}
          retrait={<form data-test="retrait-reel" />}
        />,
      ),
  },
];

describe.each(CAS)("$nom", (cas) => {
  it("aucune valeur interdite dans le contenu ni dans le rendu", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(cas.contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(5);
    // « Score IA TPE-PME » est le nom public de l'outil (maquette et registre) : seul cas où « TPE-PME » est permis.
    // Exemptions étroites, une par raison : le nom public de l'outil ; le prix de la Journée IA, lu de pricing.ts (la garde
    // vise le prix TAPÉ, vérifié plus bas dans les sources) ; « à partir de N répondants » (un seuil statistique, pas un
    // prix) ; « TPE et PME » dans la mention d'information du questionnaire, qui accompagne le texte de consentement : le
    // changer impose une nouvelle version du consentement, décision de Williams (voir la PR).
    const net = (t: string) =>
      t
        .replace(/Score IA TPE-PME/g, "Score IA")
        .replaceAll(prixJourneeIa("fr"), "le prix")
        .replaceAll(prixJourneeIa("fr").replace(/\s+/g, " "), "le prix")
        .replace(/à partir de \d+ (?:répondants|réponses)/g, "dès un seuil")
        .replace(cas.cle === "questionnaire-barometre" ? /TPE et PME/g : /$^/g, "entreprises");
    for (const c of chaines) expect(trouverInterdits(net(c)), c).toEqual([]);
    expect(trouverInterdits(net(texteDe(cas.rendu())))).toEqual([]);
  });
  it("« Axion-IA » n'apparaît jamais sans « .com » dans le texte rendu", () => {
    expect(texteDe(cas.rendu())).not.toMatch(/Axion-IA(?!\.com)/);
  });
  it("un seul H1, marqueur data-refonte, feuilles de la famille, pas de <main>", () => {
    const html = cas.rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain(`/refonte/pages/${cas.feuille ?? "formulaires"}.css`);
    if (cas.feuille) {
      const css = readFileSync(resolve(RACINE, `public/refonte/pages/${cas.feuille}.css`), "utf8");
      expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    }
    expect(html).not.toContain("<main");
  });
  it("aucun « use client », aucun prix ni durée tapés dans les sources de la version v2027", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "meta-2027.ts"]) {
      const chemin = resolve(APP, cas.dossier, "_v2027", f);
      let src: string;
      try {
        src = sansCommentaires(readFileSync(chemin, "utf8"));
      } catch {
        continue;
      }
      expect(src, chemin).not.toMatch(/["']use client["']/);
      expect(src, chemin).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
      expect(src, chemin).not.toMatch(/\b(?:30|45)\s?min(?:utes?)?\b/i);
    }
  });
  it("chaque lien interne est une page sur disque ou une redirection", () => {
    const hrefs = [...cas.rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter(
      (h) => h.startsWith("/") && !h.startsWith("//") && !h.startsWith("/imprimes/"),
    );
    for (const h of internes) {
      const sans = h.replace(/^\/fr(?=\/|$)/, "") || "/";
      expect(lienResolu(sans), h).toBe(true);
    }
  });
});

describe("textes sensibles", () => {
  it("devis : plus de « Williams vous recontactera », d'IA Custom, de packs annuels ni d'Order", () => {
    const tout = [rendre(<CorpsDemandeDevis2027 />), rendre(<CorpsConfirmationDevis2027 />)].join(
      " ",
    );
    expect(tout).not.toMatch(/Williams|IA Custom|packs? annuels?|"Order(?:Action)?"/);
    expect(texteDe(tout)).toContain("Une personne de l’équipe");
  });
  it("devis : le prix de la Journée IA vient de pricing.ts (aucun montant tapé)", () => {
    expect(devis.FAQ.some((f) => /\d\s?\d{3}\s?€|HT/.test(f.r))).toBe(true);
    const src = sansCommentaires(
      readFileSync(resolve(APP, "demande-devis/_v2027/contenu-2027.ts"), "utf8"),
    );
    expect(src).toContain("prixJourneeIa");
    expect(src).not.toMatch(/\d\s?\d{3}\s?€/);
  });
  it("devis : formulaire réel, mêmes props (type devis, source, sous-type), aucune logique d'envoi recopiée", () => {
    const corps = sansCommentaires(
      readFileSync(resolve(APP, "demande-devis/_v2027/Corps.tsx"), "utf8"),
    );
    expect(corps).toContain(
      'import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm"',
    );
    expect(corps).toContain('defaultType="devis"');
    expect(corps).toContain('source="/demande-devis"');
    expect(corps).not.toMatch(/action=|honeypot|siteweb|turnstile/i);
    expect(rendre(<CorpsDemandeDevis2027 />)).toContain('data-test="formulaire-reel-devis"');
  });
  it("podcast : formulaire réel réutilisé, rien d'achat ni de zone promise", () => {
    const html = rendre(<CorpsPodcast2027 />);
    expect(html).toContain('data-test="formulaire-reel-podcast"');
    expect(texteDe(html)).toContain("Aucun achat");
    expect(texteDe(html)).not.toMatch(/partout en France/i);
  });
  it("score : jamais « Diagnostic IA », questionnaire réel (flux), retrait réel, ancre #retrait et #methode", () => {
    const html = rendre(
      <CorpsDiagnostic2027 dateMaj="19 décembre 2026" flux={<div data-test="flux-reel" />} />,
    );
    expect(html).toContain('data-test="flux-reel"');
    expect(html).toContain('data-test="retrait-reel"');
    expect(html).toContain('id="retrait"');
    expect(html).toContain('id="methode"');
    expect(html).toContain('id="questionnaire"');
    expect(texteDe(html)).not.toMatch(/diagnostic ia/i);
    expect(html).toContain('"@type":"WebApplication"');
    expect(html).toContain('"isAccessibleForFree":true');
  });
  it("mémo : aucun montant, ancre #postuler, mesure conservée, aucune ville", () => {
    const html = rendre(<CorpsMemoIsere2027 />);
    expect(html).toContain('id="postuler"');
    expect(texteDe(html)).not.toMatch(/\d[\s\u00a0]?€|Grenoble|Lyon/);
    expect(html).toContain("depuis=memo-isere");
    expect(html).toContain("/devenir-commercial-ia/candidature?depuis=memo-isere");
  });
  it("visibilité : rien n'est publié sans accord écrit, aucun logo ni avis", () => {
    const t = texteDe(rendre(<CorpsVisibilite2027 />));
    expect(t).toContain("accord écrit");
    expect(rendre(<CorpsVisibilite2027 />)).not.toMatch(/aggregateRating|logo/i);
  });
  it("lettre : l'état à confirmer reste un FORMULAIRE POST (jamais un lien) avec jeton et locale", () => {
    const html = rendre(<CorpsConfirmationNewsletter2027 token="abc" />);
    expect(html).toContain('<form action="/api/newsletter/confirmer" method="POST">');
    expect(html).toContain('name="token" value="abc"');
    expect(html).toContain('name="locale" value="fr"');
    expect(html).not.toMatch(/"@type":"(Order|Reservation)"/);
  });
  it("lettre : réussi (ok, déjà) et erreur", () => {
    const ok = texteDe(rendre(<CorpsConfirmationNewsletter2027 statut="ok" />));
    expect(ok).toContain("Inscription confirmée");
    const deja = texteDe(rendre(<CorpsConfirmationNewsletter2027 statut="deja" />));
    expect(deja).toContain("déjà enregistrée");
    const err = rendre(<CorpsConfirmationNewsletter2027 statut="invalid_token" />);
    expect(err).toContain('role="alert"');
    expect(texteDe(err)).toContain("Lien expiré ou déjà utilisé.");
    expect(rendre(<CorpsConfirmationNewsletter2027 />)).toContain("Lien invalide.");
  });
  it("consentements du score et du baromètre : « Axion-IA.com », jamais la marque seule", () => {
    for (const t of [CONSENTEMENT_SCORE, CONSENTEMENT_BAROMETRE]) {
      expect(t).toContain("d'Axion-IA.com. Je peux les retirer avec mon code.");
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });
  it("questionnaire : canonical vers elle-même, toujours noindex", () => {
    const m = metaQuestionnaire2027();
    expect(m.alternates).toEqual({ canonical: "/fr/questionnaire-barometre-ia-2027" });
    expect(m.robots).toEqual({ index: false, follow: false });
  });
  it("questionnaire : #retrait toujours présent, ouvert comme fermé", () => {
    const ferme = rendre(
      <CorpsQuestionnaire2027
        formulaire={null}
        ferme={{ titre: "Pas ouvert.", texte: "Retrait possible." }}
        retrait={<form data-test="retrait-reel" />}
      />,
    );
    expect(ferme).toContain('id="retrait"');
    expect(ferme).toContain("Pas ouvert.");
    expect(ferme).not.toContain("formulaire-reel-barometre");
  });
  it("le premier échange est celui d'offre.ts, partout où il est dit", () => {
    const t = texteDe(rendre(<CorpsDiagnostic2027 dateMaj="x" flux={null} />)).toLowerCase();
    expect(t).toContain("gratuit et sans engagement");
    expect(PREMIER_CONTACT).toContain("gratuit");
  });
});

describe("« En bref » et FAQ", () => {
  it.each([
    ["devis", devis.EN_BREF],
    ["podcast", podcast.EN_BREF],
    ["score", diag.EN_BREF],
    ["mémo", memo.EN_BREF],
    ["visibilité", visi.EN_BREF],
    ["questionnaire", quest.EN_BREF],
  ])("%s : 60 mots au plus", (_n, texte) => {
    expect(texte.split(/\s+/).length).toBeLessThanOrEqual(60);
  });
  it.each([
    ["devis", () => rendre(<CorpsDemandeDevis2027 />), devis.FAQ.map((f) => f.q)],
    ["podcast", () => rendre(<CorpsPodcast2027 />), podcast.FAQ.map((f) => f.q)],
    ["mémo", () => rendre(<CorpsMemoIsere2027 />), memo.FAQ.map((f) => f.q)],
    ["visibilité", () => rendre(<CorpsVisibilite2027 />), visi.FAQ.map((f) => f.q)],
  ])("%s : la FAQ visible est exactement le FAQPage", (_n, rendu, questions) => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).trim(),
    );
    expect(visibles).toEqual(questions);
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => m[1]!)
      .join(" ");
    for (const q of questions) expect(ld).toContain(JSON.stringify(q).slice(1, -1));
    expect(ld.match(/"@type":"FAQPage"/g)).toHaveLength(1);
  });
});

describe("interrupteur", () => {
  const PAGES: Array<[string, string, number]> = [
    ["demande-devis/page.tsx", "demande-devis", 2],
    ["demande-devis/confirmation/page.tsx", "demande-devis", 2],
    ["podcast/page.tsx", "podcast", 2],
    ["diagnostic/page.tsx", "diagnostic", 2],
    ["memo-isere/page.tsx", "memo-isere", 2],
    ["visibilite-entreprise/page.tsx", "visibilite-entreprise", 2],
    ["confirmation/newsletter/page.tsx", "confirmation-newsletter", 2],
    ["questionnaire-barometre-ia-2027/page.tsx", "questionnaire-barometre", 2],
  ];
  it.each(PAGES)(
    "%s : %s, deux blocs, import dynamique, aucun import statique de _v2027",
    (f, cle, n) => {
      const src = sansCommentaires(readFileSync(resolve(APP, f), "utf8"));
      expect(src.match(new RegExp(`pageNouvelle\\("${cle}"`, "g"))).toHaveLength(n);
      expect(src).toMatch(/await import\("(\.|\.\.)\/_v2027\/(Corps|meta-2027)"\)/);
      expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    },
  );
  it("les sept clés du lot B2 sont allumées (cinq au lot 3, « diagnostic » et « questionnaire-barometre » au lot 7)", () => {
    const src = readFileSync(resolve(RACINE, "src/lib/refonte/pages.ts"), "utf8");
    for (const cle of [
      "diagnostic",
      "demande-devis",
      "podcast",
      "memo-isere",
      "visibilite-entreprise",
      "confirmation-newsletter",
      "questionnaire-barometre",
    ]) {
      expect(src, cle).toMatch(new RegExp(`(?:"${cle}"|\\b${cle}):\\s*"nouvelle"`));
    }
  });
});
