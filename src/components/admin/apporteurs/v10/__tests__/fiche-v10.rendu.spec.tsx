/**
 * Console V10, lot DS-22 : les blocs de la fiche d'un apporteur (écran C-04).
 * Composants SERVEUR purs : on lit le HTML statique, sans base ni session.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  EnvoiLienDossier: (p: { apporteurId: string; lienEspace?: boolean }) => (
    <span>{`[[EnvoiLienDossier ${p.apporteurId} lienEspace=${String(p.lienEspace)}]]`}</span>
  ),
}));
vi.mock("@/components/admin/apporteurs/fiche/PhotoApporteur", () => ({
  PhotoApporteur: () => <span>[[PhotoApporteur]]</span>,
}));
vi.mock("@/components/admin/apporteurs/espace/LienVoirEspace", () => ({
  LienVoirEspace: ({ apporteurId }: { apporteurId: string }) => (
    <a href={`/espace/${apporteurId}`}>Voir son espace</a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/suivi-envoi-contrat", () => ({
  lireSuiviEnvoiContrat: async () => ({ envoiDossier: null, envoiEspace: null, relances: [] }),
}));

import { BienDemarrerLecture } from "../fiche/BienDemarrerLecture";
import { douzeDerniersMois } from "@/features/apporteurs-reseau/design-v10/douze-derniers-mois";
import { CourbeDouzeMois } from "../fiche/CourbeDouzeMois";
import { EnTeteFicheApporteur } from "../fiche/EnTeteFicheApporteur";
import { OngletActiviteV10 } from "../fiche/OngletActiviteV10";
import { RenvoyerLien } from "../fiche/RenvoyerLien";

const MAINTENANT = new Date("2026-12-10T10:00:00Z");
const texte = (h: string): string =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const commission = (statut: string, cents: number, verseeAt: string | null) => ({
  id: `c-${statut}-${cents}`,
  activite: "Journée IA",
  palier: null,
  factureHtCents: cents * 4,
  montantCents: cents,
  statut,
  parrainage: false,
  creeAt: new Date("2026-06-01T10:00:00Z"),
  verseeAt: verseeAt ? new Date(verseeAt) : null,
  releveMois: null,
  autofactureAttenteMotif: null,
});

const COMMISSIONS = [
  commission("versee", 50000, "2026-10-12T10:00:00Z"),
  commission("versee", 100000, "2026-11-12T10:00:00Z"),
  commission("due", 150000, null),
];

const fiche = (over: Record<string, unknown> = {}) =>
  ({
    dossier: { id: "a1", statut: "signe" },
    creeAt: new Date("2026-03-14T10:00:00Z"),
    entreprises: [
      { id: "e1", statut: "confirmee" },
      { id: "e2", statut: "terminee" },
      { id: "e3", statut: "reservee" },
    ],
    commissions: COMMISSIONS,
    commissionsDuesCents: 150000,
    commissionsVerseesCents: 150000,
    ...over,
  }) as never;

describe("douzeDerniersMois", () => {
  it("rend douze mois, le dernier est le mois courant, et somme les commissions versées par mois", () => {
    const mois = douzeDerniersMois(COMMISSIONS, null, MAINTENANT);
    expect(mois).toHaveLength(12);
    expect(mois[11]?.cle).toBe("2026-12");
    expect(mois[0]?.cle).toBe("2026-01");
    expect(mois.find((m) => m.cle === "2026-10")?.cents).toBe(50000);
    expect(mois.find((m) => m.cle === "2026-11")?.cents).toBe(100000);
    // « à verser » n'est jamais compté comme versé
    expect(mois.reduce((s, m) => s + (m.cents ?? 0), 0)).toBe(150000);
  });

  it("les mois d'avant l'arrivée de la personne n'ont pas de valeur", () => {
    const mois = douzeDerniersMois([], new Date("2026-03-14T10:00:00Z"), MAINTENANT);
    expect(mois.find((m) => m.cle === "2026-02")?.cents).toBeNull();
    expect(mois.find((m) => m.cle === "2026-03")?.cents).toBe(0);
  });

  it("date un versement au mois de Paris, pas au mois UTC", () => {
    const mois = douzeDerniersMois(
      [commission("versee", 700, "2026-10-31T23:30:00Z")],
      null,
      MAINTENANT,
    );
    expect(mois.find((m) => m.cle === "2026-11")?.cents).toBe(700);
  });
});

describe("CourbeDouzeMois", () => {
  const mois = douzeDerniersMois(COMMISSIONS, null, MAINTENANT);
  const h = renderToStaticMarkup(<CourbeDouzeMois titre="Commissions versées" mois={mois} />);

  it("dessine une aire en SVG serveur, avec un point focalisable par mois", () => {
    expect(h).toContain("<svg");
    expect(h).toContain("<path");
    expect((h.match(/<circle/g) ?? []).length).toBe(12);
    expect((h.match(/tabindex="0"/g) ?? []).length).toBe(12);
  });

  it("un mois négatif reste dans le dessin et se lit dans le tableau", () => {
    const negatif = renderToStaticMarkup(
      <CourbeDouzeMois
        titre="Commissions versées"
        mois={mois.map((m) => (m.cle === "2026-12" ? { ...m, cents: -12000 } : m))}
      />,
    );
    const hauteurs = [...negatif.matchAll(/cy="([\d.-]+)"/g)].map((m) => Number(m[1]));
    expect(hauteurs).toHaveLength(12);
    expect(Math.min(...hauteurs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...hauteurs)).toBeLessThanOrEqual(180);
    expect(texte(negatif)).toContain("-120 €");
  });

  it("offre le tableau équivalent dans un <details>", () => {
    expect(h).toContain("<details");
    expect(h).toContain("Voir les chiffres en tableau");
    expect((h.match(/<tr/g) ?? []).length).toBe(13);
    expect(texte(h)).toContain("1 000");
  });

  it("n'écrit aucun pourcentage, aucune couleur en dur, aucun bleu", () => {
    expect(h).not.toContain("%");
    expect(h).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(h).not.toMatch(/color-primary|blue|bleu/i);
  });

  it("sans aucun versement : un état vide en mots, pas d'axe nu", () => {
    const vide = renderToStaticMarkup(
      <CourbeDouzeMois
        titre="Commissions versées"
        mois={douzeDerniersMois([], null, MAINTENANT)}
      />,
    );
    expect(vide).not.toContain("<svg");
    expect(texte(vide)).toContain("Aucune commission versée sur ces douze mois");
  });
});

describe("BienDemarrerLecture", () => {
  const etapes = [
    { cle: "photo", libelle: "Photo et profil", etat: "fait" as const },
    { cle: "google", libelle: "Fiche Google Business Profile", etat: "deja" as const },
    { cle: "linkedin", libelle: "Page LinkedIn", etat: "pas_encore" as const },
    { cle: "tiktok", libelle: "Compte TikTok", etat: "pas_pour_moi" as const },
  ];

  it("sans étape lue, ne rend rien", () => {
    expect(renderToStaticMarkup(<BienDemarrerLecture etapes={[]} />)).toBe("");
  });

  it("dit l'état de chaque étape en mots, sans chiffre, sans relance ni jugement", () => {
    const t = texte(renderToStaticMarkup(<BienDemarrerLecture etapes={etapes} />));
    expect(t).toContain("Photo et profil");
    expect(t).toContain("Fait");
    expect(t).toContain("Déjà en place");
    expect(t).toContain("Pas encore");
    expect(t).toContain("Mis de côté");
    expect(t).toContain("Aucun message n'en part");
    expect(t).not.toMatch(/\d/);
    expect(t).not.toMatch(/relanc|retard|en avance|bravo/i);
  });
});

describe("RenvoyerLien", () => {
  it("réemploie l'action existante pour un dossier signé, sans rien d'autre", () => {
    const h = renderToStaticMarkup(
      <RenvoyerLien
        apporteurId="a1"
        statut="signe"
        retire={false}
        suivi={{ envoiDossier: null, envoiEspace: null, relances: [] }}
        baseEmailsEnvoyes={null}
      />,
    );
    expect(h).toContain("[[EnvoiLienDossier a1 lienEspace=true]]");
    expect(texte(h)).toContain("Renvoyer le lien de son espace");
    expect(h).toContain("<details");
  });

  it.each(["dossier_en_cours", "refuse", "resilie", "a_completer"])(
    "statut %s : rien (le bloc existant de l'onglet Contrat reste le seul)",
    (statut) => {
      const h = renderToStaticMarkup(
        <RenvoyerLien
          apporteurId="a1"
          statut={statut}
          retire={false}
          suivi={{ envoiDossier: null, envoiEspace: null, relances: [] }}
          baseEmailsEnvoyes={null}
        />,
      );
      expect(h).toBe("");
    },
  );

  it("une fiche retirée du réseau : rien", () => {
    const h = renderToStaticMarkup(
      <RenvoyerLien
        apporteurId="a1"
        statut="signe"
        retire
        suivi={{ envoiDossier: null, envoiEspace: null, relances: [] }}
        baseEmailsEnvoyes={null}
      />,
    );
    expect(h).toBe("");
  });
});

describe("EnTeteFicheApporteur", () => {
  const props = {
    fiche: fiche({
      dossier: {
        id: "a1",
        statut: "signe",
        prenom: "Camille",
        nom: "Roux",
        denomination: "Roux Conseil",
        siren: "123456782",
        signeParSocieteAt: new Date("2026-03-14T10:00:00Z"),
      },
    }),
    statut: { libelle: "Signé", ton: "success" as const },
    retire: false,
    voitPii: true,
    lienPhoto: null,
    peutPhoto: true,
    voitEspace: true,
    adminPrefix: "console",
    principale: {
      libelle: "Voir les commissions",
      href: "/fr/console/apporteurs/a1?onglet=activite",
    },
    derniereConnexion: <span>[[DerniereConnexion]]</span>,
    baseEmailsEnvoyes: null,
  };

  it("nom, état, photo, « Voir son espace » et UNE seule action pleine", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur(props));
    expect(h).toContain("Camille Roux");
    expect(h).toContain("Signé");
    expect(h).toContain("[[PhotoApporteur]]");
    expect(h).toContain("Voir son espace");
    expect((h.match(/admin-button-cta/g) ?? []).length).toBe(1);
    expect(h).toContain("Voir les commissions");
    expect(texte(h)).toContain("Contresignée le");
    expect(h).toContain("[[DerniereConnexion]]");
    expect(h).toContain("[[EnvoiLienDossier a1 lienEspace=true]]");
  });

  it("sans droit sur les données personnelles : ni photo ni envoi de lien", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur({ ...props, voitPii: false }));
    expect(h).not.toContain("[[PhotoApporteur]]");
    expect(h).not.toContain("EnvoiLienDossier");
  });

  it("sans action principale : aucun bouton plein", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur({ ...props, principale: null }));
    expect(h).not.toContain("admin-button-cta");
  });

  it("sans action principale ni droit sur l'espace : aucune zone d'actions, pas de div vide", async () => {
    const h = renderToStaticMarkup(
      await EnTeteFicheApporteur({ ...props, principale: null, voitEspace: false }),
    );
    expect(h).not.toContain("Voir son espace");
    expect(h).not.toContain("admin-button-cta");
    expect(h).not.toMatch(
      /<div class="flex flex-wrap items-center gap-\[var\(--space-admin-2\)\]"><\/div>/,
    );
  });

  it("l'espace seul (sans action principale) : « Voir son espace » est là", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur({ ...props, principale: null }));
    expect(h).toContain("Voir son espace");
    expect(h).toContain("/fr/console/apporteurs/a1/espace");
  });

  it("l'action principale sans droit sur l'espace : le bouton plein, pas « Voir son espace »", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur({ ...props, voitEspace: false }));
    expect(h).toContain("Voir les commissions");
    expect(h).not.toContain("Voir son espace");
  });

  it("onglet Contrat : « Renvoyer le lien » n'est pas répété (le bloc de l'onglet l'a déjà)", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur({ ...props, onglet: "contrat" }));
    expect(h).not.toContain("Renvoyer le lien de son espace");
    expect(h).not.toContain("EnvoiLienDossier");
  });

  it("onglet Activité : « Renvoyer le lien » reste dans l'en-tête", async () => {
    const h = renderToStaticMarkup(await EnTeteFicheApporteur({ ...props, onglet: "activite" }));
    expect(h).toContain("Renvoyer le lien de son espace");
    expect(h).toContain("[[EnvoiLienDossier a1 lienEspace=true]]");
  });
});

describe("OngletActiviteV10", () => {
  it("rend la courbe, les chiffres et le contenu existant de l'onglet, dans cet ordre", () => {
    const h = renderToStaticMarkup(
      <OngletActiviteV10 fiche={fiche()} maintenant={MAINTENANT}>
        <p>[[ancien contenu]]</p>
      </OngletActiviteV10>,
    );
    const t = texte(h);
    expect(t).toContain("Commissions versées sur douze mois");
    expect(t).toContain("Entreprises présentées");
    expect(t).toContain("Versé");
    expect(t).toContain("À verser (dues et suspendues)");
    expect(t).toContain("Versé (HT)");
    expect(t).toContain("Commissions versées sur douze mois (HT)");
    expect(h.indexOf("<svg")).toBeLessThan(h.indexOf("[[ancien contenu]]"));
  });

  it("définit « Versé » sous les tuiles", () => {
    const h = renderToStaticMarkup(
      <OngletActiviteV10 fiche={fiche()} maintenant={MAINTENANT}>
        <p>[[ancien contenu]]</p>
      </OngletActiviteV10>,
    );
    expect(texte(h)).toContain("Versé : total depuis le début, hors taxes, déductions faites.");
  });

  it("« Versé (HT) » et « À verser (dues et suspendues) » reprennent les totaux du serveur, sans resommer", () => {
    // Les totaux serveur diffèrent volontairement de la somme des lignes : si le composant resommait,
    // il afficherait 1 500 et non 7 777 / 3 333.
    const h = renderToStaticMarkup(
      <OngletActiviteV10
        fiche={fiche({ commissionsVerseesCents: 777700, commissionsDuesCents: 333300 })}
        maintenant={MAINTENANT}
      >
        <p>x</p>
      </OngletActiviteV10>,
    );
    const t = texte(h);
    expect(t).toMatch(/Versé \(HT\)\s+7\s?777/);
    expect(t).toMatch(/À verser \(dues et suspendues\)\s+3\s?333/);
  });

  it("aucune trace de challenge ni de prime, aucune place de « Pourquoi ce montant ? » encore vide", () => {
    const t = texte(
      renderToStaticMarkup(
        <OngletActiviteV10 fiche={fiche()} maintenant={MAINTENANT}>
          <p>x</p>
        </OngletActiviteV10>,
      ),
    );
    expect(t).not.toMatch(/prime|challenge|palier|présenter un contact/i);
  });

  it("Bien démarrer n'apparaît que si des étapes sont données", () => {
    const sans = renderToStaticMarkup(
      <OngletActiviteV10 fiche={fiche()} maintenant={MAINTENANT}>
        <p>x</p>
      </OngletActiviteV10>,
    );
    expect(sans).not.toContain("Bien démarrer");
    const avec = renderToStaticMarkup(
      <OngletActiviteV10
        fiche={fiche()}
        maintenant={MAINTENANT}
        bienDemarrer={[{ cle: "photo", libelle: "Photo et profil", etat: "fait" }]}
      >
        <p>x</p>
      </OngletActiviteV10>,
    );
    expect(avec).toContain("Bien démarrer");
  });
});

describe("garde : dossier admin/apporteurs/v10/fiche", () => {
  const dossier = path.join(__dirname, "..", "fiche");
  const fichiers = readdirSync(dossier).filter((f) => f.endsWith(".tsx"));

  it("contient les cinq blocs du lot DS-22 et les deux du lot DS-24", () => {
    expect(fichiers.sort()).toEqual([
      "BienDemarrerLecture.tsx",
      "CourbeDouzeMois.tsx",
      "EnTeteFicheApporteur.tsx",
      "OngletActiviteV10.tsx",
      "PourquoiMontantDeLaCommission.tsx", // lot DS-24
      "RenvoyerLien.tsx",
      "TiroirPourquoiMontant.tsx", // lot DS-24
    ]);
  });

  it.each(fichiers)("%s : serveur, sans couleur en dur, sans formule interdite", (f) => {
    const src = readFileSync(path.join(dossier, f), "utf8");
    expect(src).not.toMatch(/["']use client["']/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![\w-])/);
    expect(src).not.toMatch(/color-primary/);
    expect(src).not.toMatch(/depuis 2023|Grenoble|Aucun gain garanti|il vous reste|bravo/i);
    expect(src).not.toMatch(/Axion-IA(?!\.com)/);
    // aucun point d'exclamation dans un texte visible (hors `!==`, `!x`, `!=`)
    expect(src).not.toMatch(/[A-Za-zÀ-ÿ»)]\s?!(?![=\w(])/);
  });
});
