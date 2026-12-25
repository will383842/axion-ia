/**
 * Écrans à jeton v2027 (annuler, déplacer) : habillage seulement. Le geste reste un `<form>` (jamais un lien), les phrases
 * du code sont conservées, chaque écran a un seul H1 et une sortie, aucune valeur interdite, aucun JavaScript ajouté,
 * les deux clés sont éteintes et les pages gardent leur logique.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

import { REFONTE } from "@/lib/refonte/pages";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: string; children: ReactNode }) => (
    <a href={`/fr${String(href) === "/" ? "" : String(href)}`} {...r}>
      {children}
    </a>
  ),
}));
vi.mock("../../annuler/actions", () => ({ annulerDepuisLeLien: async () => {} }));
vi.mock("../../reporter/actions", () => ({ reporterDepuisLeLien: async () => {} }));

import { heureDeParis } from "../jeton";
import * as A from "../EcransAnnuler";
import * as R from "../EcransReporter";

const DOSSIER = resolve(__dirname, "..");
const APPEL = resolve(DOSSIER, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const rendre = (n: ReactNode) => renderToStaticMarkup(<>{n}</>);
const texteDe = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
const h1 = (html: string) => texteDe(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]!).trim();

// 12 janvier 2027, 14 h 30 à Paris (UTC+1).
const DEBUT = new Date("2027-01-12T13:30:00Z");
const NOUVEAU = new Date("2027-01-14T13:30:00Z");

const ECRANS: Array<[string, ReactNode, string]> = [
  [
    "annuler : confirmer",
    <A.EcranAnnulerConfirmer
      key="1"
      debut={DEBUT}
      format="visio"
      libelleAutre={undefined}
      echec=""
      jeton="jeton-x"
      locale="fr"
      lienDeplacer="/fr/appel/reporter?t=jeton-y"
    />,
    "Annuler ce rendez-vous ?",
  ],
  [
    "annuler : accompli",
    <A.EcranAnnulerAccompli key="2" deja={false} hrefReprise="/appel" />,
    "C’est annulé.",
  ],
  [
    "annuler : déjà annulé",
    <A.EcranAnnulerAccompli key="3" deja hrefReprise="/appel" />,
    "Ce rendez-vous est déjà annulé.",
  ],
  ["annuler : expiré", <A.EcranAnnulerRefuse key="4" raison="expire" />, "Ce lien a expiré."],
  [
    "annuler : illisible",
    <A.EcranAnnulerRefuse key="5" raison="invalide" />,
    "Ce lien n’est pas lisible.",
  ],
  [
    "annuler : mauvais geste",
    <A.EcranAnnulerRefuse key="6" raison="mauvais_geste" />,
    "Ce lien ne sert pas à annuler.",
  ],
  ["annuler : introuvable", <A.EcranAnnulerIntrouvable key="7" />, "Ce rendez-vous n’existe plus."],
  [
    "reporter : choisir",
    <R.EcranReporterChoisir
      key="8"
      debut={DEBUT}
      format="telephone"
      libelleAutre={undefined}
      echec=""
      lienCalendly={null}
    >
      <p>sélecteur</p>
    </R.EcranReporterChoisir>,
    "Déplacer votre rendez-vous",
  ],
  [
    "reporter : confirmer",
    <R.EcranReporterConfirmer
      key="9"
      actuel={DEBUT}
      nouveau={NOUVEAU}
      format="visio"
      libelleAutre={undefined}
      libelleFormat="en visioconférence"
      echec="creneau_pris"
      lienCalendly={null}
      jeton="jeton-x"
      locale="fr"
      nouveauDebut="2027-01-14T13:30:00Z"
      hrefAutreCreneau="/fr/appel/reporter?t=jeton-x"
    />,
    "Confirmer le déplacement ?",
  ],
  ["reporter : fait", <R.EcranReporterFait key="10" />, "C’est déplacé."],
  [
    "reporter : annulé",
    <R.EcranReporterDejaAnnule key="11" hrefReprise="/appel" />,
    "Ce rendez-vous est annulé.",
  ],
  ["reporter : expiré", <R.EcranReporterRefuse key="12" raison="expire" />, "Ce lien a expiré."],
  [
    "reporter : mauvais geste",
    <R.EcranReporterRefuse key="13" raison="mauvais_geste" />,
    "Ce lien ne sert pas à déplacer un rendez-vous.",
  ],
  [
    "reporter : introuvable",
    <R.EcranReporterIntrouvable key="14" />,
    "Ce rendez-vous n’existe plus.",
  ],
];

describe("écrans à jeton v2027 : un H1, une sortie, aucune valeur interdite", () => {
  it.each(ECRANS)("%s", (_nom, ecran, titre) => {
    const html = rendre(ecran);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(h1(html)).toBe(titre);
    expect(html).toContain("Page personnelle : le lien reçu par e-mail est le seul accès.");
    expect(html).toMatch(/<a [^>]*href=|<form|<button|<p>sélecteur/); // jamais de cul-de-sac
    expect(trouverInterdits(texteDe(html))).toEqual([]);
    expect(texteDe(html).replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
    expect(html.replace(/<script>addEventListener\("submit"[\s\S]*?<\/script>/, "")).not.toMatch(
      /<script/,
    );
  });
});

describe("le geste reste un formulaire", () => {
  it("annuler : un <form> avec le jeton et la langue en champs cachés, un bouton d'envoi, aucun lien d'annulation", () => {
    const html = rendre(ECRANS[0]![1]);
    expect(html).toContain("<form");
    expect(html).toMatch(/<input type="hidden" name="[^"]+" value="jeton-x"/);
    expect(html).toContain('type="submit"');
    expect(html).toContain('data-cta="appel_annuler_confirmer"');
    expect(html).toContain("Oui, annuler ce rendez-vous");
    expect(html).toContain("Vous préférez le déplacer");
    expect(html).toContain('<a href="/fr/appel/reporter?t=jeton-y">Choisir un autre créneau</a>');
  });

  it("reporter : les deux horaires côte à côte, puis un <form> avec le nouveau début en champ caché", () => {
    const html = rendre(ECRANS[8]![1]);
    expect(html).toContain("Actuellement");
    expect(html).toContain("Nouveau");
    expect(html).toContain('value="2027-01-14T13:30:00Z"');
    expect(html).toContain('data-cta="appel_reporter_confirmer"');
    expect(html).toContain(
      "Le rendez-vous reste en visioconférence. Pour en changer, annulez et reprenez un créneau.",
    );
    expect(html).toContain("Ce créneau vient d’être pris par quelqu’un d’autre");
  });

  it("l'échec « silence » dit de NE PAS réessayer tout de suite", () => {
    const html = rendre(<R.MessageEchecReporter raison="silence" lienCalendly={null} />);
    expect(texteDe(html)).toContain("Ne réessayez pas tout de suite");
  });
});

describe("récapitulatif", () => {
  it("heure de Paris, jour en grand", () => {
    expect(heureDeParis(DEBUT).replace(/\u00a0/g, " ")).toBe("14 h 30");
    const html = rendre(ECRANS[0]![1]);
    expect(texteDe(html)).toMatch(
      /janv\.?\s+12\s+mardi\s+14 h 30\s+Heure de Paris\s+En visioconférence/,
    );
  });
  it("horaire absent : « Horaire indisponible », sans casser la page", () => {
    const html = rendre(
      <R.EcranReporterChoisir
        debut={null}
        format={null}
        libelleAutre={undefined}
        echec=""
        lienCalendly={null}
      >
        {null}
      </R.EcranReporterChoisir>,
    );
    expect(html).toContain("Horaire indisponible");
  });
});

describe("branchement : logique inchangée, interrupteur allumé", () => {
  it("les deux clés sont à « nouvelle »", () => {
    expect(REFONTE.pages["appel-annuler"]).toBe("nouvelle");
    expect(REFONTE.pages["appel-reporter"]).toBe("nouvelle");
  });

  it("annuler/page.tsx garde son jeton, ses états et son action ; l'ancien rendu reste", () => {
    const p = readFileSync(resolve(APPEL, "annuler/page.tsx"), "utf8");
    expect(p).toContain('pageNouvelle("appel-annuler"');
    for (const m of [
      'lireLeLien(jeton, "cancel")',
      "annulerDepuisLeLien",
      "force-dynamic",
      "index: false",
      "function Accompli",
      "function LienRefuse",
    ])
      expect(p, m).toContain(m);
  });

  it("reporter/page.tsx garde son jeton, ses états, son sélecteur et son action ; l'ancien rendu reste", () => {
    const p = readFileSync(resolve(APPEL, "reporter/page.tsx"), "utf8");
    expect(p).toContain('pageNouvelle("appel-reporter"');
    for (const m of [
      'lireLeLien(jeton, "reschedule")',
      "reporterDepuisLeLien",
      "CalendlySlotPicker",
      "creneauExploitable",
      "force-dynamic",
      "index: false",
      "function Deplace",
      "ReportSurPlace",
    ])
      expect(p, m).toContain(m);
  });

  it("aucun composant client atteint : pas de RemonterAuMessage dans la version v2027", () => {
    for (const f of ["EcransAnnuler.tsx", "EcransReporter.tsx", "jeton.tsx"])
      expect(sansCommentaires(lire(f)), f).not.toContain("RemonterAuMessage");
  });

  it("aucun « use client » dans les nouveaux fichiers ; les liens internes existent", () => {
    for (const f of ["jeton.tsx", "EcransAnnuler.tsx", "EcransReporter.tsx"])
      expect(sansCommentaires(lire(f)), f).not.toMatch(/["']use client["']/);
    for (const h of ["/appel", "/"]) expect(lienResolu(h), h).toBe(true);
  });
});
