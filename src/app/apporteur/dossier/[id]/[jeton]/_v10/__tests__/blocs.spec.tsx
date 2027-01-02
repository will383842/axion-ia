import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { EtatErreur } from "../blocs/EtatErreur";
import { EtiquetteEtat } from "../blocs/EtiquetteEtat";
import { EtatVide } from "../blocs/EtatVide";
import { Feuille } from "../../_communs/Feuille";
import { OngletsSoulignes } from "../blocs/OngletsSoulignes";
import { PastilleInitiales } from "../blocs/PastilleInitiales";
import { TuilesResume } from "../blocs/TuilesResume";
import { ICONES, Icone } from "../icones";
import { TEXTES_COMMUNS } from "../../_communs/textes-communs";

const html = (n: React.ReactElement) => renderToStaticMarkup(n);

describe("blocs V10", () => {
  it("Carte : papier, ombre, rounded-2xl", () => {
    const h = html(<Carte>contenu</Carte>);
    expect(h).toContain("bg-paper");
    expect(h).toContain("rounded-2xl");
    expect(h).toContain("contenu");
  });

  it("EnTeteSection : un H2, une phrase, une action", () => {
    const h = html(
      <EnTeteSection
        titre="Mes entreprises"
        phrase="Une phrase."
        action={<a href="?x=1">Agir</a>}
      />,
    );
    expect(h).toMatch(/<h2[^>]*>Mes entreprises<\/h2>/);
    expect(h).toContain("Une phrase.");
    expect(h).toContain('href="?x=1"');
  });

  it("OngletsSoulignes : nav, aria-current sur l'actif seul, cibles 48 px, aucun onglet retiré", () => {
    const h = html(
      <OngletsSoulignes
        etiquette="Sections"
        onglets={[
          { href: "/a", libelle: "Un", actif: true },
          { href: "/b", libelle: "Deux" },
        ]}
      />,
    );
    expect(h).toContain("<nav");
    expect(h).toContain('aria-label="Sections"');
    expect(h.match(/aria-current="page"/g)).toHaveLength(1);
    expect(h).toContain("min-h-[48px]");
    expect(h).toContain("flex flex-wrap");
    // Corrections E (audit I9) : la ligne ne glisse qu'au téléphone ; ailleurs, tout passe à la ligne.
    expect(h).not.toMatch(/[" ](overflow-x-auto|flex-nowrap)/);
    expect(h).toContain("whitespace-nowrap");
  });

  it("TuilesResume : chaque tuile est un lien GET avec icône, nombre et libellé", () => {
    const h = html(
      <TuilesResume
        tuiles={[
          { href: "?etat=suivre", icone: "horloge", nombre: 3, libelle: "À suivre" },
          { href: "?etat=terminees", icone: "coche", nombre: 0, libelle: "Terminées" },
        ]}
      />,
    );
    expect(h.match(/<a /g)).toHaveLength(2);
    expect(h).toContain('href="?etat=suivre"');
    expect(h).toContain(">3<");
    expect(h).toContain("<svg");
    expect(h).toContain("min-h-[48px]");
  });

  it("EtatVide : visuel, une phrase, une action", () => {
    const h = html(
      <EtatVide
        icone="entreprises"
        phrase="Rien pour l'instant."
        action={{ href: "/d", libelle: "Déclarer" }}
      />,
    );
    expect(h).toContain("<svg");
    expect(h).toContain("Rien pour l&#x27;instant.");
    expect(h).toContain('href="/d"');
  });

  it("EtatErreur : phrase fixe et « Réessayer » = lien vers la même adresse", () => {
    const h = html(<EtatErreur href="/apporteur/dossier/x/y" />);
    expect(h).toContain("Un problème est survenu.");
    expect(h).toContain('href="/apporteur/dossier/x/y"');
    expect(h).toContain("Réessayer");
    expect(h).toContain('role="alert"');
  });

  it("Feuille sans popover (vieux navigateurs) : panneau dans la page, boutons d'ouverture et de fermeture masqués", () => {
    const h = html(
      <Feuille titre="Déclarer" ouverture="Déclarer une entreprise">
        <p>corps</p>
      </Feuille>,
    );
    const S = "supports-[not_selector(:popover-open)]:";
    const classes = (balise: RegExp) => balise.exec(h)![1]!.split(" ");
    const panneau = classes(/<div[^>]*popover="auto"[^>]*class="([^"]*)"/i);
    for (const c of [
      "static",
      "w-full",
      "h-auto",
      "max-h-none",
      "overflow-visible",
      "shadow-none",
    ]) {
      expect(panneau).toContain(S + c);
    }
    for (const c of ["static", "w-full", "h-auto", "max-h-none", "rounded-2xl"]) {
      expect(panneau).toContain(`md:${S}${c}`);
    }
    for (const action of ["show", "hide"]) {
      const bouton = new RegExp(
        `<button[^>]*popovertargetaction="${action}"[^>]*class="([^"]*)"`,
        "i",
      );
      expect(classes(bouton)).toContain(S + "hidden");
    }
  });

  it("Feuille : popover natif, Fermer DANS le panneau, fond cliquable, focus sur Fermer, sans JavaScript", () => {
    // Les noms d'attributs HTML sont insensibles à la casse : on normalise la sortie du rendu.
    const h = html(
      <Feuille titre="Déclarer" ouverture="Déclarer une entreprise">
        <p>corps</p>
      </Feuille>,
    ).replace(/popovertarget(action)?=/gi, (m) => m.toLowerCase());
    expect(h).toContain('popover="auto"');
    expect(h).toContain('popovertargetaction="show"');
    expect(h).toContain("Déclarer une entreprise");
    expect(h).toContain("md:w-[480px]");
    expect(h).toContain("corps");
    expect(h).toContain("min-h-[48px]");
    // Fond semi-opaque : le clic hors panneau ferme (light dismiss natif).
    expect(h).toContain("backdrop:bg-[color-mix");
    // Le bouton Fermer est dans le panneau, avant le corps, et reçoit le focus à l'ouverture.
    const panneau = h.slice(h.indexOf('popover="auto"'));
    const posFermer = panneau.indexOf("Fermer");
    expect(posFermer).toBeGreaterThan(-1);
    expect(posFermer).toBeLessThan(panneau.indexOf("corps"));
    expect(h).toContain('popovertargetaction="hide"');
    expect(h).toContain("autofocus");
    // Le bouton d'ouverture et le panneau partagent le même identifiant.
    const ids = [...h.matchAll(/popovertarget="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(1);
    expect(h).toContain(`id="${ids[0]}"`);
    expect(h).toContain('role="dialog"');
    expect(h).not.toContain("<details");
  });

  it("BoutonPrincipal : brique, 56 px, 19 px, lien", () => {
    const h = html(<BoutonPrincipal href="/go">Aller</BoutonPrincipal>);
    expect(h).toContain("bg-terracotta");
    expect(h).toContain("min-h-[56px]");
    expect(h).toContain("text-[19px]");
    expect(h).toContain('href="/go"');
  });

  it("PastilleInitiales : initiales, couleur stable tirée des jetons pep, masquée aux lecteurs d'écran", () => {
    const a = html(<PastilleInitiales nom="Camille Durand" />);
    const b = html(<PastilleInitiales nom="Camille Durand" />);
    expect(a).toBe(b);
    expect(a).toContain(">CD<");
    expect(a).toContain("rounded-full");
    expect(a).toMatch(/--color-pep-/);
    expect(a).toContain('aria-hidden="true"');
    expect(html(<PastilleInitiales nom="  " />)).toContain(">?<");
  });

  it("icônes : les 28 tracés demandés, 24 × 24, trait 2 px, currentColor, aucun emoji", () => {
    const attendues = [
      "accueil",
      "entreprises",
      "commissions",
      "clients",
      "moi",
      "compte",
      "globe",
      "bouee",
      "aide",
      "deconnexion",
      "declarer",
      "imprimer",
      "telecharger",
      "deposer",
      "copier",
      "partager",
      "recherche",
      "photo",
      "activite",
      "carte",
      "fiche",
      "reseaux",
      "cadenas",
      "coche",
      "horloge",
      "journee",
      "plus",
      "telephone",
    ];
    expect(Object.keys(ICONES).sort()).toEqual([...attendues].sort());
    const h = html(<Icone nom="coche" />);
    expect(h).toContain('viewBox="0 0 24 24"');
    expect(h).toContain('stroke-width="2"');
    expect(h).toContain('stroke="currentColor"');
    expect(h).toContain('stroke-linecap="round"');
    for (const d of Object.values(ICONES)) expect(d).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("EtiquetteEtat : une icône ET un mot, 18 px", () => {
    for (const ton of ["fait", "attente", "action", "neutre"] as const) {
      const h = html(<EtiquetteEtat ton={ton} mot="Versée" />);
      expect(h).toContain("<svg");
      expect(h).toContain("Versée");
      expect(h).toContain("text-[18px]");
    }
  });

  it("BoutonPrincipal safran : texte encre", () => {
    const h = html(
      <BoutonPrincipal href="/go" variante="safran">
        Aller
      </BoutonPrincipal>,
    );
    expect(h).toContain("bg-[var(--color-pep-safran)]");
    expect(h).toContain("text-ink");
  });

  it("textes communs", () => {
    expect(TEXTES_COMMUNS.reessayer).toBe("Réessayer");
    expect(TEXTES_COMMUNS.problemeSurvenu).toBe("Un problème est survenu.");
  });
});
