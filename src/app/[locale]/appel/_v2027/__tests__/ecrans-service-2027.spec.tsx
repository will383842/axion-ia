/**
 * Écrans de service du rendez-vous v2027 (confirmé, annuler, déplacer) : non-régression de la reprise « qualité ».
 * Chaque écran garde un seul H1, charge SA feuille, porte SON visuel (billet, page d'agenda, deux dates, lien coupé),
 * et les feuilles n'emploient que des jetons, sous `.p27`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

import { trouverInterdits } from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: string; children: ReactNode }) => (
    <a href={`/fr${String(href) === "/" ? "" : String(href)}`} {...r}>
      {children}
    </a>
  ),
}));
vi.mock("../../annuler/actions", () => ({ annulerDepuisLeLien: async () => {} }));
vi.mock("../../reporter/actions", () => ({ reporterDepuisLeLien: async () => {} }));

import * as A from "../EcransAnnuler";
import * as R from "../EcransReporter";
import { CorpsConfirme2027, FEUILLE_CONFIRME } from "../EcranConfirme";
import { FEUILLE_JETON } from "../jeton";

const RACINE = resolve(__dirname, "../../../../../..");
const feuille = (cle: string) =>
  readFileSync(resolve(RACINE, `public/refonte/pages/${cle}.css`), "utf8");
const rendre = (n: ReactNode) => renderToStaticMarkup(<>{n}</>);
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

const DEBUT = new Date("2027-01-12T13:30:00Z");
const NOUVEAU = new Date("2027-01-14T09:00:00Z");

describe("confirmé : le billet de rendez-vous", () => {
  const html = rendre(
    CorpsConfirme2027({
      creneau: "Jeudi 14 janvier, 10\u00a0h",
      format: "visio",
      lienReunion: "https://meet.google.com/abc",
    }),
  );
  const texte = texteDe(html);

  it("un seul H1, sa feuille, plus la feuille de la page mère", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texte).toContain("Votre échange est réservé");
    expect(html).toContain(`/refonte/pages/${FEUILLE_CONFIRME}.css`);
    expect(html).not.toContain("/refonte/pages/appel.css");
  });

  it("dit quoi, quand, avec qui, quoi préparer et comment déplacer ; un seul bouton principal", () => {
    expect(html).toContain('class="cf-billet"');
    for (const t of [
      "Jeudi 14 janvier, 10 h",
      "Heure de Paris · En visio",
      "Un membre de l’équipe Axion-IA.com vous répond.",
      "Un e-mail de confirmation arrive",
      "Deux rappels vous préviennent",
      "À préparer",
      "Pour déplacer ou annuler, utilisez les liens de l’e-mail de confirmation.",
    ])
      expect(texte, t).toContain(t);
    expect(html.match(/class="p27-btn/g)).toHaveLength(1);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(trouverInterdits(texte)).toEqual([]);
    expect(html).not.toMatch(/<script/);
  });

  it("sans lien de visio : aucun bouton forgé, renvoi à l'e-mail", () => {
    const h = rendre(
      CorpsConfirme2027({ creneau: "Jeudi 14 janvier, 10 h", format: "visio", lienReunion: null }),
    );
    expect(h).not.toContain('class="p27-btn');
    expect(texteDe(h)).toContain("Le lien de la visio est dans l’e-mail de confirmation.");
  });
});

describe("annuler et déplacer : un visuel par geste", () => {
  it("annuler : le créneau est posé sur la page d'agenda, avant le bouton", () => {
    const html = rendre(
      <A.EcranAnnulerConfirmer
        debut={DEBUT}
        format="visio"
        libelleAutre={undefined}
        echec=""
        jeton="jeton-x"
        locale="fr"
        lienDeplacer={null}
        hrefReprise="/appel"
      />,
    );
    expect(html).toContain(`/refonte/pages/${FEUILLE_JETON}.css`);
    expect(html).toContain('class="jt-ag" data-etat="reserve"');
    expect(html.indexOf("jt-recap")).toBeLessThan(html.indexOf("<form"));
    expect(html.match(/type="submit"/g)).toHaveLength(1);
  });

  it("annulé : le créneau est libéré ; lien illisible : le lien coupé", () => {
    expect(rendre(<A.EcranAnnulerAccompli deja={false} hrefReprise="/appel" />)).toContain(
      'data-etat="libere"',
    );
    expect(rendre(<A.EcranAnnulerRefuse raison="invalide" />)).toContain('data-motif="coupe"');
    expect(rendre(<R.EcranReporterRefuse raison="expire" />)).toContain('data-motif="expire"');
  });

  it("déplacer : deux dates reliées par une flèche, mois compris, puis le bouton", () => {
    const html = rendre(
      <R.EcranReporterConfirmer
        actuel={DEBUT}
        nouveau={NOUVEAU}
        format="visio"
        libelleAutre={undefined}
        libelleFormat="en visioconférence"
        echec=""
        lienCalendly={null}
        jeton="jeton-x"
        locale="fr"
        nouveauDebut="2027-01-14T09:00:00Z"
        hrefAutreCreneau="/fr/appel/reporter?t=jeton-x"
      />,
    );
    expect(html).toContain('class="jt-dd"');
    expect(html).toContain('class="jt-dd-f"');
    expect(texteDe(html)).toMatch(/Actuellement\s+janv\.?\s+12\s+mardi/);
    expect(texteDe(html)).toMatch(/Nouveau\s+janv\.?\s+14\s+jeudi\s+10 h 00/);
    expect(html.match(/type="submit"/g)).toHaveLength(1);
  });

  it("écran du calendrier : la classe de la grille large est bien séparée", () => {
    const html = rendre(
      <R.EcranReporterChoisir
        debut={DEBUT}
        format="telephone"
        libelleAutre={undefined}
        echec=""
        lienCalendly={null}
      >
        <p>sélecteur</p>
      </R.EcranReporterChoisir>,
    );
    expect(html).toContain('class="jt-g jt-g--large"');
  });
});

describe("feuilles : jetons seulement, tout sous .p27", () => {
  it.each([FEUILLE_JETON, FEUILLE_CONFIRME])("%s", (cle) => {
    const css = feuille(cle);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    const nu = css.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const sel of nu.matchAll(/^([^{}@\s][^{}]*)\{/gm))
      for (const s of sel[1]!.split(",")) expect(s.trim(), s).toMatch(/^\.p27\b/);
    expect(nu).toContain("prefers-reduced-motion");
  });
});

describe("/fr/appel/<type> : l'onglet ne porte plus le nom interne du type", () => {
  it("titre « Réserver un appel » pour un rendez-vous public, toujours noindex", () => {
    const p = readFileSync(resolve(__dirname, "../../[type]/page.tsx"), "utf8");
    expect(p).toContain("estUnChoixPublic(choix)");
    expect(p).toContain("TITRE_META");
    expect(p.match(/robots: \{ index: false, follow: false \}/g)!.length).toBeGreaterThanOrEqual(3);
  });
});
