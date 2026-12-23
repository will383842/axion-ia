// B4 — la page A4 : parité avec le composant de l'espace, échappement, aucun script ni jeton.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AfficheChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/AfficheChallenge";

import { modeleAffiche, type RegleAffiche } from "../challenge-affiche";
import { LIBELLES_AFFICHE } from "../challenge-affiche-libelles";
import { afficheHtml } from "../challenge-affiche-html";

const BASE: RegleAffiche = {
  titre: "Challenge de décembre",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: "2027-03-31",
  affiche: null,
};
const CAS: Record<string, RegleAffiche> = {
  décembre: BASE,
  "fictif avec cartes": {
    ...BASE,
    titre: "Février",
    seuil: 3,
    primeHtCents: 50_000,
    debutLe: "2027-02-15",
    finLe: "2027-03-15",
    paiementJusquAu: "2027-05-20",
    affiche: {
      cartes: [
        { cle: "virement", params: { jours: 45, repere: "verification" } },
        { cle: "registre" },
      ],
    },
  },
  "seuil 40": { ...BASE, seuil: 40 },
};

const mots = (h: string): string =>
  h
    .replace(/<(style|title)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

describe("parité : la page A4 dit ce que dit le composant", () => {
  it.each(Object.entries(CAS))("%s", (_n, regle) => {
    const m = modeleAffiche(regle);
    const composant = mots(
      renderToStaticMarkup(<AfficheChallenge modele={m} liens={{ reglement: null, a4: null }} />),
    )
      .replace(/ \(lien non ouvert[^)]*\)/g, "")
      .replace(LIBELLES_AFFICHE.lienReglement, "")
      .replace(LIBELLES_AFFICHE.lienA4, "");
    const page = mots(afficheHtml(m)).replace(LIBELLES_AFFICHE.aideImpression, "");
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    // Les liens inertes ajoutent une mention : on compare les phrases une à une.
    for (const phrase of page.split(/(?<=[.:?])\s+/)) {
      expect(norm(composant), phrase).toContain(norm(phrase));
    }
    for (const c of m.cartes) expect(page).toContain(c.texte);
  });
});

describe("sûreté du HTML", () => {
  it("un titre avec <script> ou un guillemet est échappé", () => {
    const h = afficheHtml(modeleAffiche({ ...BASE, titre: `<script>alert("x")</script> "oui"` }));
    expect(h).not.toContain("<script");
    expect(h).toContain("&lt;script&gt;");
    expect(h).toContain("&quot;oui&quot;");
  });

  it("ni script, ni jeton, ni identifiant d'apporteur ; une page A4", () => {
    const h = afficheHtml(modeleAffiche(BASE));
    expect(h).not.toMatch(/<script|jeton|apporteur\/dossier|href=/i);
    expect(h).toContain("size: A4");
    expect(h).toContain("margin: 0");
    expect(h).toContain("height: 297mm");
    expect(h).toContain("contact@axion-ia.com");
  });
});
