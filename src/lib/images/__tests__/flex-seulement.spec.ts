// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { parcourir } from "../contraste";

import { arbresDeToutes } from "./aide";

const RACINE = join(process.cwd(), "src", "lib", "images");
const fichiers = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const c = join(d, n);
    if (statSync(c).isDirectory()) return n === "__tests__" ? [] : fichiers(c);
    return /\.tsx?$/.test(n) ? [c] : [];
  });

describe("que du flex : jamais inline-flex ni grid (cause du 502 précédent)", () => {
  it("aucune source du module n'écrit inline-flex ou grid", () => {
    for (const f of fichiers(RACINE)) {
      const code = readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code, relative(RACINE, f)).not.toMatch(
        /inline-flex|["'`]grid["'`]|gridTemplate|display:\s*["']?grid/i,
      );
    }
  });

  it("dans chaque arbre rendu, tout `display` est « flex » et tout bloc à plusieurs enfants a display flex", async () => {
    for (const r of await arbresDeToutes()) {
      parcourir(r.arbre, (n) => {
        const d = n.props?.style?.display;
        if (d !== undefined) expect(d, `${r.role}/${r.nom}`).toBe("flex");
        if (n.type === "div") {
          const e = n.props?.children;
          if (Array.isArray(e) && e.filter(Boolean).length > 1)
            expect(d, `${r.role}/${r.nom} : div à plusieurs enfants`).toBe("flex");
        }
      });
    }
  });
});
