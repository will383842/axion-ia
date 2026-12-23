// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { FICHIERS_LOGO, LOGO_SHA256, chargerLogo, sha256, type VarianteLogo } from "../logo";
import { parcourir, textesDeArbre } from "../contraste";

import { arbresDeToutes } from "./aide";

const lire = (v: VarianteLogo) => readFileSync(join(process.cwd(), "public", FICHIERS_LOGO[v]));

describe("logo officiel : embarqué tel quel, jamais redessiné", () => {
  it.each(["clair", "sombre"] as const)(
    "sha256 du PNG rectangle embarqué (%s) = fichier officiel",
    async (v) => {
      expect(sha256(lire(v))).toBe(LOGO_SHA256[v]);
      const uri = await chargerLogo(v);
      expect(uri.startsWith("data:image/png;base64,")).toBe(true);
      expect(sha256(Buffer.from(uri.split(",")[1]!, "base64"))).toBe(LOGO_SHA256[v]);
    },
  );

  it("chaque image : un seul logo, le PNG rectangle officiel, à la même place (haut gauche)", async () => {
    const officiel = await chargerLogo("sombre");
    const places = new Set<string>();
    for (const r of await arbresDeToutes()) {
      const logos: Array<{ style: Record<string, unknown>; enfants: unknown }> = [];
      parcourir(r.arbre, (n) => {
        if (n.props?.["data-zone"] === "logo")
          logos.push({ style: n.props.style ?? {}, enfants: n.props.children });
      });
      expect(logos, `${r.role}/${r.nom}`).toHaveLength(1);
      const enfant = logos[0]!.enfants as { type: string; props: { src: string; alt: string } };
      expect(enfant.type).toBe("img");
      expect(enfant.props.src).toBe(officiel);
      expect(enfant.props.alt).toBe("Axion-IA.com");
      places.add(`${logos[0]!.style.left},${logos[0]!.style.top},${logos[0]!.style.width}`);
    }
    expect(places.size).toBe(1);
  });

  it("aucun texte « Axion » dessiné à côté du logo (le logo est une image seule)", async () => {
    for (const r of await arbresDeToutes()) {
      parcourir(r.arbre, (n) => {
        if (n.props?.["data-zone"] === "logo")
          expect(textesDeArbre(n.props.children as never), `${r.role}/${r.nom}`).toEqual([]);
      });
    }
  });

  it("le logo ne porte ni ombre, ni rotation, ni filtre", async () => {
    for (const r of await arbresDeToutes()) {
      parcourir(r.arbre, (n, ancetres) => {
        const sousLogo = [n, ...ancetres].some((x) => x.props?.["data-zone"] === "logo");
        if (!sousLogo) return;
        const s = JSON.stringify(n.props?.style ?? {});
        expect(s, `${r.role}/${r.nom}`).not.toMatch(/transform|shadow|filter|opacity/i);
      });
    }
  });
});
