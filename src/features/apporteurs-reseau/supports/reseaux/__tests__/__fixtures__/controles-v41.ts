import type { ReactElement, ReactNode } from "react";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { construireArbre, rendreVisuel } from "../../rendu/rendu";
import { garderVocabulaire } from "../../textes/vocabulaire";
import type { CleReseau, PersonneKit, SpecVisuel } from "../../types";
import { specVisuel } from "../../zones";
import { PERSONNES_REF } from "./personnes";

/**
 * Photo « neutre » des tests, rendue à la place de la photo publique (aucun accès disque ni base) : bruit GRIS (aucune
 * teinte, donc ni bleu ni couleur de famille parasite) assez dense pour passer le plancher de poids de Google.
 */
let neutre: Promise<string> | null = null;
export function photoFictive(): Promise<string> {
  neutre ??= sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 3,
      background: 128,
      noise: { type: "gaussian", mean: 128, sigma: 24 },
    },
  })
    .greyscale()
    .toColourspace("srgb")
    .png()
    .toBuffer()
    .then((b) => `data:image/png;base64,${b.toString("base64")}`);
  return neutre;
}

/** Un rendu complet (satori + sharp) est lent sous couverture en CI : délai large pour tout le fichier. */
export const delaiRendu = (): void => {
  vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
};

/** Les couleurs de chaque famille (SPEC § 2) : celles de l'AUTRE ne doivent figurer nulle part. */
export const COULEURS = {
  collaboratrice: { vif: "#8c1d5e", solaire: "#e5a419", tendre: "#ffcfb0" },
  collaborateur: { vif: "#1c5b38", solaire: "#bcc93c", tendre: "#d4efb4" },
} as const;
const autre = (p: PersonneKit) =>
  COULEURS[p.palette === "collaboratrice" ? "collaborateur" : "collaboratrice"];

/** Nombre de pixels de la couleur `hex` (à ±3 par canal). */
export function compter(data: Buffer, hex: string, tol = 3): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  let n = 0;
  for (let i = 0; i < data.length; i += 3)
    if (
      Math.abs(data[i]! - r!) <= tol &&
      Math.abs(data[i + 1]! - g!) <= tol &&
      Math.abs(data[i + 2]! - b!) <= tol
    )
      n++;
  return n;
}

/** Tous les textes d'un arbre JSX (avant satori). */
export function textesDe(noeud: ReactNode): string[] {
  if (noeud === null || noeud === undefined || typeof noeud === "boolean") return [];
  if (typeof noeud === "string" || typeof noeud === "number") return [String(noeud)];
  if (Array.isArray(noeud)) return noeud.flatMap(textesDe);
  const el = noeud as ReactElement<{ children?: ReactNode }>;
  return textesDe(el.props?.children);
}

export const MOTS_INTERDITS: readonly RegExp[] = [
  /!/,
  /ind[ée]pendan/i,
  /apporteu(r|se)/i,
  /freelance/i,
  /mise en relation/i,
  /depuis 2023/i,
  /garanti/i,
  /l.IA utile/i,
];

const donnees = async (png: Buffer) =>
  sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });

/** Teinte (degrés) d'un pixel saturé : le bleu est entre 170° et 260°. */
function aDuBleu(data: Buffer, largeur: number): string | null {
  for (let i = 0; i < data.length; i += 3 * 7) {
    const [R, G, B] = [data[i]!, data[i + 1]!, data[i + 2]!];
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    if (max - min < 40) continue;
    const h =
      max === R
        ? (60 * ((G - B) / (max - min)) + 360) % 360
        : max === G
          ? 60 * ((B - R) / (max - min)) + 120
          : 60 * ((R - G) / (max - min)) + 240;
    if (h >= 170 && h <= 260) return `pixel ${i / 3} (x ${(i / 3) % largeur})`;
  }
  return null;
}

/**
 * Les contrôles de la SPEC v4.1 pour chaque visuel d'un réseau, pour les deux personnes de référence (ELLE : prune +
 * or, LUI : vert + anis) : dimensions et poids, couleurs de la famille sans celles de l'autre, aucun bleu, logo
 * officiel (pastille #F03000) sauf là où la SPEC n'en veut pas, textes sans « ! », « indépendant » ni « apporteur »,
 * carte « ans de métier » seulement si la donnée existe.
 */
export function testsVisuelsV41(
  reseau: CleReseau,
  ids: readonly string[],
  { variantesSansMetier = true }: { variantesSansMetier?: boolean } = {},
): void {
  describe.each(PERSONNES_REF.map((p) => [p.nom, p] as const))("%s", (_nom, p) => {
    it.each(ids.map((id) => [id] as const))("%s : rendu conforme", async (id) => {
      const spec = specVisuel(reseau, id) as SpecVisuel;
      const f = await rendreVisuel(p, reseau, id);
      expect(f, `${reseau}/${id}`).not.toBeNull();
      const { data, info } = await donnees(f!.octets);
      expect([info.width, info.height]).toEqual([spec.largeur, spec.hauteur]);
      expect(f!.type).toBe("image/png");
      expect(f!.octets.length).toBeLessThanOrEqual(spec.octetsMax);
      expect(f!.nomFichier).toBe(spec.nomFichier(p.nom));
      expect(f!.nomFichier).not.toMatch(/[^a-z0-9.-]/);

      // Couleurs : au moins l'une des deux de la famille, aucune de l'autre, aucun bleu.
      const propres = COULEURS[p.palette as keyof typeof COULEURS];
      expect(
        Math.max(compter(data, propres.vif), compter(data, propres.solaire)),
        `${id} : couleurs de la famille`,
      ).toBeGreaterThan(300);
      // Aucune couleur de l'autre famille (le crénelage des bords peut en fabriquer une poignée de pixels par hasard).
      for (const [nom, hex] of Object.entries(autre(p)))
        expect(compter(data, hex, 1), `${id} : ${nom} de l'autre famille`).toBeLessThanOrEqual(10);
      expect(aDuBleu(data, info.width), `${id} : bleu`).toBeNull();

      // Logo officiel : la pastille #F03000, sauf photo réelle sans repère (Google couverture et photo d'équipe).
      const pastille = compter(data, "#f03000");
      if (spec.repere === "aucun") expect(pastille).toBe(0);
      else expect(pastille, `${id} : logo officiel`).toBeGreaterThan(30);
    });

    it.each(ids.map((id) => [id] as const))("%s : textes", async (id) => {
      const spec = specVisuel(reseau, id) as SpecVisuel;
      const arbre = await construireArbre(p, spec);
      expect(arbre).not.toBeNull();
      const texte = textesDe(arbre).join(" ");
      for (const m of MOTS_INTERDITS) expect(texte, String(m)).not.toMatch(m);
      expect(garderVocabulaire(texte)).toEqual([]);
      if (spec.repere === "aucun") expect(texte.trim(), "aucun mot sur la photo").toBe("");
      // L'accord et la ville ne viennent jamais de l'autre personne.
      expect(texte).not.toContain(
        p.palette === "collaboratrice" ? "collaborateur " : "collaboratrice ",
      );
    });

    const idMetier = ids.findLast((id) =>
      ["banniere", "publication-epinglee"].includes(specVisuel(reseau, id)!.nature),
    );
    // Bannières et publications ÉPURÉES : ni carte « ans de métier », ni chiffre de métier, quelle que soit la donnée.
    if (variantesSansMetier && idMetier)
      it("épuré : jamais de carte « ans de métier »", async () => {
        const spec = specVisuel(reseau, idMetier) as SpecVisuel;
        for (const q of [p, { ...p, metier: null }]) {
          const texte = textesDe(await construireArbre(q, spec)).join(" ");
          expect(texte).not.toContain("ans de métier");
          expect(texte).not.toMatch(/\b(12|9)\b/);
        }
      });
  });

  it("sans photo : monogramme de l'initiale (jamais un faux visage), photo réelle seule pour Google", async () => {
    for (const p of PERSONNES_REF) {
      for (const id of ids) {
        const spec = specVisuel(reseau, id)!;
        const r = await rendreVisuel({ ...p, jetonPhoto: null }, reseau, id);
        if (spec.gabarit === "gbp-couverture" || spec.gabarit === "gbp-photo") {
          expect(r, `${reseau}/${id}`).toBeNull();
          continue;
        }
        expect(r, `${reseau}/${id}`).not.toBeNull();
        expect([r!.largeur, r!.hauteur]).toEqual([spec.largeur, spec.hauteur]);
        const { data } = await donnees(r!.octets);
        const propres = COULEURS[p.palette as keyof typeof COULEURS];
        expect(
          Math.max(compter(data, propres.vif), compter(data, propres.solaire)),
          `${id} : couleurs de la famille`,
        ).toBeGreaterThan(300);
      }
    }
  });
}
