// @vitest-environment node
/** La page fabriquée (PR 1a) : elle passe les contrôles de `html.ts` et reste sûre. */

import { describe, expect, it } from "vitest";

import { fabriquerHtml, fabriquerHtmlDepuisTexte } from "../definition/fabriquer-html";
import { JE_NE_SAIS_PAS, MOTEUR_CSS, MOTEUR_JS, PORTE_DECIDEUR } from "../definition/moteur";
import { HTML_MAX_OCTETS, pagePourClient, validerHtml } from "../html";
import { squeletteDuHtml } from "../squelette";
import { lireFixture } from "./definition.harnais";

function page(def: unknown = lireFixture()): string {
  const r = fabriquerHtml(def);
  if (!r.ok) throw new Error(r.erreurs.join(" | "));
  return r.html;
}

describe("page fabriquée", () => {
  it("passe validerHtml et pèse moins de 800 Ko", () => {
    const html = page();
    expect(validerHtml(html)).toEqual({ ok: true });
    expect(Buffer.byteLength(html, "utf8")).toBeLessThan(HTML_MAX_OCTETS);
  });

  it("ne contient qu'une seule fermeture de script, même si la définition en porte une", () => {
    const d = structuredClone(lireFixture()) as { titre: string; intro: string };
    d.titre = "Titre </script><script>alert(1)</script>";
    d.intro = "<!-- piège --> \u2028 </SCRIPT>";
    const html = page(d);
    expect(html.match(/<\/script>/gi)).toHaveLength(1);
    expect(html).not.toContain("<script>alert");
    expect(validerHtml(html)).toEqual({ ok: true });
  });

  it("reçoit la configuration du site comme le fichier de Will (pagePourClient)", () => {
    const servie = pagePourClient(page(), {
      endpoint: "/api/x",
      client: "Mon client",
      contact: "c@exemple.test",
      conservation: "5 ans",
      essai: true,
    });
    expect(servie).toContain('Object.assign(CONFIG, {"endpoint":"/api/x"');
    expect(servie).toContain("ESSAI");
    expect(validerHtml(servie)).toEqual({ ok: true });
  });

  it("refuse une définition invalide avec la liste des fautes", () => {
    const r = fabriquerHtml({ version: 1 });
    expect(r.ok).toBe(false);
    const j = fabriquerHtmlDepuisTexte("pas du json");
    expect(j.ok).toBe(false);
  });

  it("garde le texte exact de la porte décideur", () => {
    expect(PORTE_DECIDEUR).toBe(
      "Êtes-vous la personne qui décide, ou avez-vous reçu mandat du Bureau ou de la présidence pour ce projet ?",
    );
    expect(JE_NE_SAIS_PAS).toBe("Je ne sais pas");
  });

  it("n'embarque rien d'externe : ni ressource distante, ni accent grave, ni innerHTML", () => {
    expect(MOTEUR_JS).not.toContain("`");
    expect(MOTEUR_JS).not.toContain("${");
    expect(MOTEUR_JS).not.toMatch(/<\/script/i);
    expect(MOTEUR_JS).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function/);
    expect(MOTEUR_CSS).not.toMatch(/url\(|@import|@font-face/);
    expect(MOTEUR_JS).not.toMatch(/https?:\/\//);
  });

  it("n'utilise que des couleurs de la charte (jamais l'ancien orange en aplat, aucun bleu)", () => {
    expect(MOTEUR_CSS).toContain("#b23f16");
    expect(MOTEUR_CSS).not.toContain("#c24a1b");
  });

  it("ne fait pas planter le lecteur de squelette du suivi (il rend un taux estimé ou rien)", () => {
    expect(() => squeletteDuHtml(page())).not.toThrow();
  });
});
