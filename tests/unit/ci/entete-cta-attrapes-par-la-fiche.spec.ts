/**
 * La page d'un collaborateur actif masque les contacts d'Axion-IA.com de l'en-tête et du pied par une règle
 * CSS qui cite des `data-cta` (voir `CTA_MASQUES_PAGE_APPORTEUR`, `src/lib/equipe/cta-masques.ts`).
 * Deux gardes : (1) chaque repère cité existe dans un en-tête ou un pied ; (2) tout lien de ces fichiers vers
 * la réservation, le contact ou un `mailto:` porte un repère cité : un bouton ajouté plus tard sans repère
 * ferait réapparaître un contact d'Axion-IA.com sur la page d'un collaborateur, donc rougit ici.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CTA_MASQUES_PAGE_APPORTEUR } from "@/lib/equipe/cta-masques";

const FICHIERS = [
  "src/components/nav/Header.tsx",
  "src/components/nav/v2027/HeaderV2027.tsx",
  "src/components/nav/Footer.tsx",
  "src/components/nav/v2027/FooterV2027.tsx",
] as const;

/** Exception nommée : `FooterV2027` (zone d'une autre session) porte un `mailto:` sans repère. À demander. */
const EXCEPTIONS = new Set(["src/components/nav/v2027/FooterV2027.tsx|mailto"]);

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

/** Liens vers la réservation, le contact ou une adresse de messagerie, avec la balise ouvrante qui les porte. */
export function liensDeContact(src: string): Array<{ nature: string; balise: string }> {
  const trouves: Array<{ nature: string; balise: string }> = [];
  const motif = /(ROUTES\.appel|ROUTES\.contact|["'`]\/appel\b|["'`]\/contact\b|mailto:)/g;
  for (const m of src.matchAll(motif)) {
    const i = m.index ?? 0;
    const debut = Math.max(
      src.lastIndexOf("<Link", i),
      src.lastIndexOf("<a ", i),
      src.lastIndexOf("<NavLink", i),
    );
    const fin = src.indexOf("\n", src.indexOf(">", i));
    // Une entrée de liste (`{ href: "/contact", …, cta: "…" }`) : l'objet entier fait la balise.
    const objetDebut = src.lastIndexOf("{", i);
    const objetFin = src.indexOf("}", i);
    const estObjet =
      objetDebut > debut && objetFin > i && src.slice(objetDebut, i).includes("href:");
    const balise = estObjet
      ? src.slice(objetDebut, objetFin + 1)
      : src.slice(debut < 0 ? i : debut, fin < 0 ? undefined : fin);
    trouves.push({ nature: m[1]!.includes("mailto") ? "mailto" : m[1]!, balise });
  }
  return trouves;
}

function reperes(balise: string): string[] {
  return [...balise.matchAll(/data-cta="([^"]+)"|cta:\s*"([^"]+)"/g)].map((m) => m[1] ?? m[2]!);
}

describe("règle de masquage des contacts d'Axion-IA.com sur la page d'un collaborateur", () => {
  it("chaque repère cité par la règle existe dans un en-tête ou un pied", () => {
    const tout = FICHIERS.map(lire).join("\n");
    for (const c of CTA_MASQUES_PAGE_APPORTEUR) {
      if (c === "footer-email") {
        // posé dans Footer.tsx ; absent de FooterV2027 (exception nommée plus bas)
        expect(lire("src/components/nav/Footer.tsx")).toContain(`data-cta="${c}"`);
        continue;
      }
      const ici = tout.includes(`data-cta="${c}"`) || tout.includes(`cta: "${c}"`);
      expect(ici, c).toBe(true);
    }
  });

  it("tout lien vers /appel, /contact ou mailto: d'un en-tête ou d'un pied porte un repère de la règle", () => {
    const cites = new Set<string>(CTA_MASQUES_PAGE_APPORTEUR);
    let total = 0;
    for (const f of FICHIERS) {
      for (const lien of liensDeContact(lire(f))) {
        total++;
        if (EXCEPTIONS.has(`${f}|${lien.nature}`)) continue;
        const r = reperes(lien.balise);
        expect(
          r.some((x) => cites.has(x)),
          `${f} : ${lien.nature} sans repère masqué\n${lien.balise}`,
        ).toBe(true);
      }
    }
    expect(total).toBeGreaterThanOrEqual(10);
  });

  it("témoin : un lien sans repère est bien attrapé", () => {
    const [lien] = liensDeContact('<Link href={ROUTES.appel} className="x">Réserver</Link>');
    expect(lien?.balise).toContain("ROUTES.appel");
    expect(reperes(lien!.balise)).toEqual([]);
  });
});
