// Argent : le nouveau design de l'espace n'écrit jamais « reprise » ni « prorata » (décision du fondateur).
// Deux gardes : les vues rendues sur tous les jeux de commissions, et les textes sources sous `_v10`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import {
  TEXTES_ANCIENS,
  TEXTES_COMMISSIONS_V10,
  TEXTES_FACTURES_V10,
  TEXTES_GRILLE_V10,
  texteEtat,
} from "../textes-v10/commissions";
import { ID, JETON, JEUX, JEU_MIXTE } from "./commissions-jeux";

const INTERDIT = /\breprises?\b|\breprendre\b|prorata/i;
const PHRASE_FONDATEUR =
  "Dans presque tous les cas, rien ne change : votre prime est versée à la date écrite. Seule exception, rare : le client demande à être remboursé dans les 30 jours qui suivent la remise de son rapport, et Axion-IA.com accepte. Cette Journée ne compte alors plus.";

beforeEach(() => {
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});

const rendu = (vue: Parameters<typeof VueMesCommissionsV10>[0]["vue"]) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={{ id: ID, prenom: "Marie" }}
      contexte={{
        mode: "apporteur",
        id: ID,
        jeton: JETON,
        base: `/apporteur/dossier/${ID}/${JETON}`,
      }}
      vue={vue}
      releves={[]}
      sousContrat
    />,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("V10 : ni « reprise » ni « prorata » dans un texte rendu", () => {
  for (const [nom, vue] of [...Object.entries(JEUX), ["JEU_MIXTE", JEU_MIXTE] as const])
    it(`${nom}`, () => {
      expect(rendu(vue)).not.toMatch(INTERDIT);
    });

  it("« Comment lire cette page » porte la phrase exacte du fondateur", () => {
    expect(TEXTES_ANCIENS.comment).toContain(PHRASE_FONDATEUR);
    expect(rendu(JEU_MIXTE)).toContain(PHRASE_FONDATEUR);
  });

  it("une ligne déjà déduite ne reste pas sous « À venir » avec la pastille « En cours »", () => {
    const t = rendu(JEUX["D-APP-07"]);
    const apresAVenir = t.split("À venir")[1] ?? "";
    expect(apresAVenir.split("Versé")[0]).not.toContain("Montant qui ne compte plus");
    expect(t).toContain("Montant qui ne compte plus : 200,00 € hors taxes");
  });
});

describe("V10 : textes d'argent (lot 3-E)", () => {
  it("deux phrases distinctes : les commissions (art. 4.5) et les primes", () => {
    const t = rendu(JEU_MIXTE);
    // La phrase ENTIÈRE : une règle inversée doit rougir.
    expect(t).toContain(
      "Pour vos commissions : si le client est remboursé en totalité, la commission est annulée si elle n'a pas encore été versée ; sinon, elle est déduite de vos commissions suivantes. Si le remboursement est partiel, la commission est réduite dans la même proportion.",
    );
    expect(t).toContain("Pour vos primes :");
    expect(t).toContain(PHRASE_FONDATEUR);
  });

  it("« Journée » est réservé aux Journées IA : une ligne à déduire ne l'emploie pas", () => {
    expect(rendu(JEUX["D-APP-07"]).replace(PHRASE_FONDATEUR, "")).not.toContain("Journée");
  });

  it("une liste coupée est annoncée", () => {
    expect(rendu({ ...JEU_MIXTE, tronque: true })).toContain("ne sont pas affichés ici");
    expect(rendu(JEU_MIXTE)).not.toContain("ne sont pas affichés ici");
  });

  it("challenges éteints : la prime dont le virement s'affiche garde sa ligne", () => {
    const prime = JEUX["D-APP-05"].horsEntreprise[0]!;
    const virement = JEUX["D-APP-08"].virements[0]!;
    const due = { ...prime, etat: "facturee" as const, numeroFacture: virement.numero };
    const t = rendu({ ...JEUX["D-APP-05"], horsEntreprise: [due], virements: [virement] });
    expect(t).toContain("Prime exceptionnelle");
    expect(t).toContain("Prime due");
  });

  it("la prestation est « apportée », et le solde négatif ne parle pas de Journée", () => {
    expect(TEXTES_COMMISSIONS_V10.prestationDe(null, "X")).toBe("Prestation apportée pour X");
    const d = { facture: null, factureLe: null, echeanceLe: null, verseeLe: null, avoir: null };
    expect(texteEtat("en_attente_fiche_solde_negatif", { ...d, montant: null })).toBe(
      "Un montant qui ne compte plus reste à déduire avant le prochain versement.",
    );
  });

  it("les seuils de vigilance de la grille sont dits TTC", () => {
    expect(TEXTES_GRILLE_V10.versementLignes.join(" ").match(/€ TTC/g)).toHaveLength(2);
  });

  it("aucun jour fixe de virement, nulle part dans les textes", () => {
    const tout = JSON.stringify([
      TEXTES_ANCIENS.comment,
      TEXTES_COMMISSIONS_V10,
      TEXTES_GRILLE_V10,
      TEXTES_FACTURES_V10,
    ]);
    expect(tout).not.toMatch(/\ble \d{1,2}(er)? (du|de chaque) mois|chaque \d{1,2} du mois/i);
  });
});

describe("V10 : les sources des textes", () => {
  const RACINE = join(__dirname, "..");
  const fichiers = (d: string): string[] =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      if (f === "__tests__") return [];
      return statSync(p).isDirectory() ? fichiers(p) : /\.tsx?$/.test(f) ? [p] : [];
    });
  it("aucun fichier de `_v10` n'écrit « reprise » ou « prorata » entre guillemets ou en texte", () => {
    // Écrans d'accès sortis de `_v10` (lot 0-C1) : toujours soumis à la même règle.
    const sortis = ["LienDiscret.tsx", "LienEnvoye.tsx", "PasDeMessage.tsx", "textes-acces.ts"].map(
      (f) => join(RACINE, "..", "_communs", f),
    );
    for (const f of [...fichiers(RACINE), ...sortis]) {
      const sansCommentaires = readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      // `reprise_a_deduire` / `reprise_deduite` / `reprise:` sont des identifiants d'état, pas des textes.
      const textes = sansCommentaires.match(/(["'`])(?:(?!\1).)*\1/g) ?? [];
      const fautifs = textes.filter(
        (t) => INTERDIT.test(t) && !/^["'`]reprise(?:_a_deduire|_deduite)?["'`]$/.test(t),
      );
      expect({ f, fautifs }).toEqual({ f, fautifs: [] });
    }
  });
});
