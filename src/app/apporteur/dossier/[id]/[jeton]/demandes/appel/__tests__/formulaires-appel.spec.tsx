import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { INTERDITS_V10_TEXTES } from "../../../_v10/__tests__/interdits";
import { Feuille } from "../../../_v10/blocs/Feuille";
import { CarteAppel } from "../CarteAppel";
import { FeuilleContact } from "../FeuilleContact";
import { FeuilleEssai } from "../FeuilleEssai";
import { FeuilleMessage } from "../FeuilleMessage";
import type { AppelEspace } from "../contrat-appel";
import { TEXTES_APPEL } from "../textes-appel";
import { CAS_APPEL, CREE_AT, MAINTENANT } from "./demo/cas-appel";

const action = async () => {};
const html = (n: React.ReactElement) => renderToStaticMarkup(n).replaceAll("&#x27;", "'");
const essai = () =>
  html(<FeuilleEssai action={action} demandeId="d1" cleEnvoi="cle-1" prolongationsVues={1} />);
const contact = (contactNom?: string) =>
  html(<FeuilleContact action={action} demandeId="d1" cleEnvoi="cle-1" contactNom={contactNom} />);
const message = () => html(<FeuilleMessage action={action} demandeId="d1" cleEnvoi="cle-1" />);

const balises = (h: string, re: RegExp) => h.match(re) ?? [];
const valeurs = (h: string, nom: string) =>
  [...h.matchAll(new RegExp(`<input[^>]*name="${nom}"[^>]*>`, "g"))].map(
    (m) => /value="([^"]*)"/.exec(m[0])?.[1],
  );
const champ = (h: string, nom: string, valeur: string) =>
  [...h.matchAll(new RegExp(`<input[^>]*name="${nom}"[^>]*>`, "g"))]
    .map((m) => m[0])
    .find((t) => valeur === "" || t.includes(`value="${valeur}"`)) ?? "";
const OBLIGATOIRES = (h: string, nom: string) =>
  [...h.matchAll(new RegExp(`<input[^>]*name="${nom}"[^>]*>`, "g"))].every((m) =>
    /required/.test(m[0]),
  );

describe("Feuille : variante", () => {
  const pour = (v?: "plein" | "lien") =>
    html(
      <Feuille titre="T" ouverture="O" {...(v ? { variante: v } : {})}>
        x
      </Feuille>,
    );
  it("défaut = plein = rendu historique, sans variante", () => {
    expect(pour(undefined)).toBe(pour("plein"));
    expect(pour()).toContain(
      "bg-terracotta focus-visible:outline-terracotta inline-flex min-h-[48px]",
    );
    expect(pour()).toContain("rounded-xl px-5 text-[19px] font-bold text-white");
  });
  it("lien : souligné, 48 px, 18 px, sans fond plein", () => {
    const h = pour("lien");
    expect(h).toContain("underline");
    expect(h).toContain("min-h-[48px]");
    expect(h).toContain("text-[18px]");
    expect(h).not.toContain("bg-terracotta");
    expect(h).toContain('popoverTarget="');
  });
});

describe("formulaire essai", () => {
  it("titre, ouverture en lien, champs cachés, Comment obligatoire, Quand, bouton", () => {
    const h = essai();
    expect(h).toContain("J'ai essayé, pas de réponse");
    expect(h).toContain("underline");
    expect(h).toContain('name="demandeId" value="d1"');
    expect(h).toContain('name="cleEnvoi" value="cle-1"');
    expect(h).toContain('name="prolongationsVues" value="1"');
    expect(valeurs(h, "comment")).toEqual(["telephone", "sms", "email", "numero_faux"]);
    expect(OBLIGATOIRES(h, "comment")).toBe(true);
    for (const t of [
      "Par téléphone",
      "Par SMS",
      "Par e-mail",
      "Mauvais numéro",
      "Comment ?",
      "Quand ?",
    ])
      expect(h).toContain(t);
    expect(valeurs(h, "quand")).toEqual(["maintenant", "autre"]);
    expect(champ(h, "quand", "maintenant")).toContain("checked");
    expect(champ(h, "quand", "autre")).not.toContain("checked");
    expect(champ(h, "quandAt", "")).toContain('type="datetime-local"');
    expect(h).toContain("Noter mon essai");
    expect(h).toContain('type="submit"');
  });
  it("vrais fieldset / legend / label, un seul bouton d'envoi, formulaire natif", () => {
    const h = essai();
    expect(balises(h, /<fieldset/g).length).toBe(2);
    expect(balises(h, /<legend/g).length).toBe(2);
    expect(balises(h, /<label/g).length).toBeGreaterThanOrEqual(7);
    expect(balises(h, /type="submit"/g).length).toBe(1);
    expect(h).toContain("<form");
  });
});

describe("formulaire contact", () => {
  it("titre, ouverture pleine, cachés (sans prolongationsVues)", () => {
    const h = contact();
    expect(h).toContain("J'ai parlé au client");
    expect(h).not.toContain("prolongationsVues");
    expect(h).toContain('name="demandeId" value="d1"');
    expect(h).toContain('name="cleEnvoi" value="cle-1"');
    expect(h).toContain("bg-terracotta");
  });
  it("Comment et Quand", () => {
    const h = contact();
    expect(valeurs(h, "comment")).toEqual(["telephone", "visio", "presence", "ecrit"]);
    for (const t of ["Au téléphone", "En visio", "En personne", "Il m'a répondu par écrit"])
      expect(h).toContain(t);
    expect(OBLIGATOIRES(h, "comment")).toBe(true);
    expect(valeurs(h, "quand")).toEqual(["maintenant", "autre"]);
  });
  it("« Rien pour l'instant » est un vrai choix du groupe « souhait » ; les motifs sont à part, cachés tant qu'il n'est pas choisi", () => {
    const h = contact();
    expect(valeurs(h, "souhait")).toEqual([
      "rdv",
      "rappel",
      "documentation",
      "ne_plus_contacter",
      "rien",
    ]);
    expect(OBLIGATOIRES(h, "souhait")).toBe(true);
    expect(valeurs(h, "motif")).toEqual(["budget", "moment", "equipe", "interet", "autre"]);
    // CSS seul : cachés par défaut, affichés quand « rien » est coché ; jamais `required` côté serveur (l'îlot le pose)
    expect(h).toContain(
      "hidden not-supports-[selector(:has(a))]:grid group-has-[input[name=souhait][value=rien]:checked]/s:grid",
    );
    expect(champ(h, "motif", "budget")).not.toContain("required");
    for (const t of [
      "Que souhaite le client ?",
      "Un rendez-vous avec Axion-IA.com",
      "Être rappelé",
      "Recevoir de la documentation",
      "Ne plus être contacté",
      "Rien pour l'instant",
      "Pourquoi ?",
      "Pas le budget",
      "Pas le moment",
      "Déjà équipé",
      "Pas intéressé",
      "Autre raison",
    ])
      expect(h).toContain(t);
  });
  it("« Enregistrer » est collé en bas de la feuille", () => {
    const h = contact();
    const i = h.indexOf("Enregistrer");
    expect(h.lastIndexOf("sticky bottom-0", i)).toBeGreaterThan(h.indexOf('name="certifie"'));
  });
  it("chaque question obligatoire porte son message en français, caché, relié par l'îlot", () => {
    const h = contact();
    expect(balises(h, /data-champ="/g).length).toBeGreaterThanOrEqual(5);
    expect(h).toContain("Choisissez une réponse.");
    expect(h).toContain("Cochez la case pour continuer.");
    expect(balises(h, /<p id="err-[^"]*" hidden="" role="alert"/g).length).toBe(
      balises(h, /data-champ="/g).length,
    );
  });
  it("les trois feuilles gardent le clavier (îlot + aria-modal) ; une autre feuille reste sans JavaScript", () => {
    for (const h of [essai(), contact(), message()]) expect(h).toContain('aria-modal="true"');
    expect(
      html(
        <Feuille titre="T" ouverture="O">
          x
        </Feuille>,
      ),
    ).not.toContain("aria-modal");
  });
  it("facultatifs repliés dans « Ajouter un détail » ; l'essentiel avant", () => {
    const h = contact("Camille Exemple");
    const det = h.indexOf("<details");
    expect(det).toBeGreaterThan(0);
    expect(h.indexOf("Ajouter un détail")).toBeGreaterThan(det);
    const dedans = h.slice(det, h.indexOf("</details>"));
    for (const n of ["avecQui", "datePrevue", "note"]) expect(dedans).toContain(`name="${n}"`);
    for (const n of ["comment", "quand", "souhait", "motif", "certifie"])
      expect(dedans).not.toContain(`name="${n}"`);
    expect(dedans).toContain('value="Camille Exemple"');
    expect(dedans).toContain('maxLength="500"');
    expect(dedans).not.toMatch(/required/);
    expect(h.indexOf('name="souhait"')).toBeLessThan(det);
  });
  it("case de certification obligatoire, bouton « Enregistrer »", () => {
    const h = contact();
    expect(champ(h, "certifie", "oui")).toContain('type="checkbox"');
    expect(champ(h, "certifie", "oui")).toContain("required");
    expect(h).toContain("Je confirme que ce contact a bien eu lieu.");
    expect(h).not.toContain("bien parlé");
    expect(h.indexOf('name="certifie"')).toBeGreaterThan(h.indexOf("</details>"));
    expect(h).toContain("Enregistrer");
    expect(balises(h, /type="submit"/g).length).toBe(1);
  });
  it("sans nom connu, « Avec qui ? » est vide", () => {
    expect(contact()).toMatch(/name="avecQui"[^>]*value=""/);
  });
});

describe("formulaire message", () => {
  it("titre, phrase, cachés, bouton ; aucun champ de saisie", () => {
    const h = message();
    expect(h).toContain("Écrire au client");
    expect(h).toContain(
      "Axion-IA.com lui envoie un court message pour dire que vous avez cherché à le joindre.",
    );
    expect(h).toContain('name="demandeId" value="d1"');
    expect(h).toContain('name="cleEnvoi" value="cle-1"');
    expect(h).not.toContain("prolongationsVues");
    expect(h).toContain("Envoyer le message");
    expect(h).not.toContain("<textarea");
    expect(h).toContain("underline");
  });
});

describe("formulaires : règles de la carte", () => {
  const TOUT = () => [essai(), contact("X"), message()].join("\n");
  const SUPPLEMENT: ReadonlyArray<[string, RegExp]> = [
    ["« SIRET »", /SIRET/i],
    ["« option »", /option/i],
    ["« article »", /article/i],
    ["« retard »", /retard/i],
    ["« vous devez »", /vous devez/i],
  ];
  it.each([...INTERDITS_V10_TEXTES, ...SUPPLEMENT])("aucun %s dans les formulaires", (_n, re) => {
    expect(
      TOUT()
        .replace(/<script[\s\S]*?<\/script>/g, " ")
        .replace(/<[^>]*>/g, " "),
    ).not.toMatch(re);
    expect(JSON.stringify(TEXTES_APPEL.formulaires)).not.toMatch(re);
  });
  it("aucun texte du formulaire n'est écrit en dur dans les composants", () => {
    for (const f of ["FeuilleEssai", "FeuilleContact", "FeuilleMessage"]) {
      const src = readFileSync(join(__dirname, "..", `${f}.tsx`), "utf8");
      expect(src, f).not.toMatch(/>\s*[A-ZÀ-Ý][a-zà-ÿ' ]{6,}\s*</);
    }
  });
  it("les composants de formulaire et la carte ne sont pas des composants client : seulement deux îlots (la carte, la feuille)", () => {
    for (const f of readdirSync(join(__dirname, "..")).filter((n) => n.endsWith(".tsx"))) {
      const src = readFileSync(join(__dirname, "..", f), "utf8");
      expect(src.startsWith('"use client"'), f).toBe(
        f === "IlotAppel.tsx" || f === "PiegeFeuille.tsx",
      );
    }
  });
});

describe("CarteAppel : corrections", () => {
  const rendu = (appel: AppelEspace = CAS_APPEL.offre, lienEcrire = "", resultat = null as never) =>
    html(
      <CarteAppel
        appel={appel}
        creeAt={CREE_AT}
        maintenant={MAINTENANT}
        demandeId="d1"
        peutAgir
        lienEcrire={lienEcrire}
        resultat={resultat}
      />,
    );
  it("aucun aria-live dans la carte", () => {
    for (const k of Object.keys(CAS_APPEL) as Array<keyof typeof CAS_APPEL>)
      expect(rendu(CAS_APPEL[k]), k).not.toContain("aria-live");
  });
  it("délai affiché aux états offre, pris et essai, avant les coordonnées", () => {
    for (const k of ["offre", "pris", "essai_1_avant", "essai_2"] as const) {
      const h = rendu(CAS_APPEL[k]);
      expect(h, k).toContain("Jusqu'à ");
      expect(h, k).toMatch(/dans \d/);
    }
    const p = rendu(CAS_APPEL.pris);
    expect(p.indexOf("Jusqu'à")).toBeLessThan(p.indexOf("Société Exemple-Alpha"));
    expect(rendu(CAS_APPEL.contact_fiche)).not.toContain("Jusqu'à ");
    expect(rendu(CAS_APPEL.trop_tard)).not.toContain("Jusqu'à ");
  });
  it("« Écrivez-nous » : lien de 48 px avec la prop, phrase absente sans", () => {
    const avec = rendu(CAS_APPEL.contact_fiche, "/ecrire");
    expect(avec).toMatch(/<a href="\/ecrire"[^>]*min-h-\[48px\][^>]*>Écrivez-nous\.<\/a>/);
    const sans = rendu(CAS_APPEL.contact_fiche);
    expect(sans).not.toContain("Écrivez-nous");
    expect(sans).not.toContain("<a ");
    const prise = { ...CAS_APPEL.pris, fin: new Date(MAINTENANT.getTime() - 1) };
    expect(rendu(prise, "/ecrire")).toContain('<a href="/ecrire"');
    expect(rendu(prise)).not.toContain("Écrivez-nous");
  });
  it("un seul bouton plein par carte avec les trois feuilles", () => {
    const h = html(
      <CarteAppel
        appel={CAS_APPEL.essai_1_apres}
        creeAt={CREE_AT}
        maintenant={MAINTENANT}
        demandeId="d1"
        peutAgir
        lienEcrire="/ecrire"
        gesteContact={<FeuilleContact action={action} demandeId="d1" cleEnvoi="c" />}
        gesteEssai={
          <FeuilleEssai action={action} demandeId="d1" cleEnvoi="c" prolongationsVues={1} />
        }
        gesteMessage={<FeuilleMessage action={action} demandeId="d1" cleEnvoi="c" />}
      />,
    );
    expect(
      balises(h, /<button[^>]*popoverTargetAction="show"[^>]*class="bg-terracotta/g).length,
    ).toBe(1);
  });
});

describe("CarteGarde : non-régression", () => {
  it("ne dépend ni de l'îlot ni des feuilles de l'appel", () => {
    const src = readFileSync(join(__dirname, "../../CarteGarde.tsx"), "utf8");
    expect(src).not.toMatch(/appel\/|IlotAppel|Feuille/);
  });
});
