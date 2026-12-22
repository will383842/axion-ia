/** « Confirmation » v2027 : variantes par ?type= (liste fermée), aucune donnée saisie relue, noindex, pas de JSON-LD Order. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

import * as contenu from "../contenu-2027";
import { CorpsConfirmation2027 } from "../Corps";
import { metaConfirmation2027 } from "../meta-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const texteDe = (h: string) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/\s+/g, " ");

describe("confirmation v2027", () => {
  it("aucune valeur interdite dans le contenu", () => {
    for (const c of textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    )) {
      expect(trouverInterdits(c), c).toEqual([]);
    }
  });
  it("un seul H1 par type ; variantes lues dans une liste fermée", () => {
    for (const t of contenu.TYPES) {
      const html = renderToStaticMarkup(<CorpsConfirmation2027 type={t} />);
      expect(html.match(/<h1[\s>]/g), t).toHaveLength(1);
      expect(html).toContain('data-page="confirmation"');
      expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])).toContain(contenu.VARIANTES[t].b);
    }
  });
  it("un type inconnu ou hostile retombe sur « contact » et n'est JAMAIS recopié", () => {
    const hostile = "<img src=x onerror=alert(1)>jean@exemple.fr";
    const html = renderToStaticMarkup(<CorpsConfirmation2027 type={hostile} />);
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("jean@exemple.fr");
    expect(texteDe(html)).toMatch(/Merci, votre demande est bien arrivée\s?\./);
    expect(contenu.typeSur(undefined)).toBe("contact");
  });
  it("texte de la maquette : titre, spécialiste, « Envie d'en parler ? », pictos, héros dédié", () => {
    const html = renderToStaticMarkup(<CorpsConfirmation2027 type="contact" />);
    const t = texteDe(html);
    expect(t).toMatch(/Merci, votre demande est bien arrivée\s?\./);
    expect(t).toContain("Un spécialiste de l’équipe Axion-IA.com vous répond par e-mail.");
    expect(t).toContain("Réponse par e-mail");
    expect(t).toContain(
      "Envie d’en parler ? Un échange, en visio ou par téléphone, gratuit et sans engagement.",
    );
    expect(t).not.toContain("Pressé");
    expect(html).toContain('class="cr-hero"');
    expect(html).toContain("/refonte/pages/confirmation.css");
  });
  it("pas de JSON-LD (l'ancien `Order` est retiré), pas de frise pour la lettre", () => {
    const ctc = renderToStaticMarkup(<CorpsConfirmation2027 type="contact" />);
    expect(ctc).not.toContain(
      'application/ld+json">{"@context":"https://schema.org","@type":"Order',
    );
    expect(ctc).not.toMatch(/"@type":"(Order|Reservation)"/);
    expect(ctc).not.toContain("application/ld+json");
    expect(renderToStaticMarkup(<CorpsConfirmation2027 type="newsletter" />)).not.toContain(
      "La suite de votre demande",
    );
  });
  it("noindex, follow ; liens sur disque ; aucun « use client »", async () => {
    expect((await metaConfirmation2027()).robots).toEqual({ index: false, follow: true });
    expect(JSON.stringify((await metaConfirmation2027("newsletter")).title)).toContain(
      "Inscription reçue",
    );
    const hrefs = [
      ...renderToStaticMarkup(<CorpsConfirmation2027 />).matchAll(/<a [^>]*href="(\/[^"]*)"/g),
    ].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(4);
    for (const h of hrefs) expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
    for (const f of ["Corps.tsx", "contenu-2027.ts", "meta-2027.ts"]) {
      expect(readFileSync(resolve(DOSSIER, f), "utf8")).not.toMatch(/["']use client["']/);
    }
  });
  it('page.tsx : deux blocs pageNouvelle("confirmation"…), aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("confirmation"/g)).toHaveLength(2);
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });
  it("la sous-route /confirmation/newsletter n'est pas touchée", () => {
    const n = readFileSync(resolve(DOSSIER, "../newsletter/page.tsx"), "utf8");
    // La sous-route a sa PROPRE version v2027 (`./_v2027`, lot B2) : elle ne doit pas toucher celle de /confirmation.
    expect(n).not.toContain("confirmation/_v2027");
    expect(n).not.toContain("../_v2027");
  });
});
