/**
 * LOT A13 — les anciens aperçus de flyers (`public/images/apporteurs/flyers-2027/`) sont publics et
 * s'affichent dans l'espace apporteur, mais ne doivent pas concurrencer la galerie publique des
 * affiches dans les moteurs : `X-Robots-Tag: noindex`, et rien d'autre ne change pour eux. Les
 * autres images (`guide-flyers/` compris) gardent leurs en-têtes.
 */
import { readdirSync } from "node:fs";
import { modifyRouteRegex } from "next/dist/lib/redirect-status";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";

import config from "../../../next.config";

type Regle = { source: string; headers: Array<{ key: string; value: string }> };

function correspond(source: string, chemin: string): boolean {
  return (
    getPathMatch(source, {
      removeUnnamedParams: true,
      strict: true,
      regexModifier: (regex: string) => modifyRouteRegex(regex),
    })(chemin) !== false
  );
}

/** En-têtes effectifs, comme Next : la dernière règle qui pose une clé l'emporte. */
async function entetes(chemin: string): Promise<Record<string, string>> {
  const regles = (await config.headers?.()) as Regle[];
  const finals: Record<string, string> = {};
  for (const r of regles) {
    if (!correspond(r.source, chemin)) continue;
    for (const h of r.headers) finals[h.key.toLowerCase()] = h.value;
  }
  return finals;
}

const dossier = (nom: string): string[] =>
  readdirSync(`public/images/apporteurs/${nom}`).map((f) => `/images/apporteurs/${nom}/${f}`);

describe("A13 : anciens aperçus de flyers hors des moteurs", () => {
  it("chaque fichier de flyers-2027 est servi avec noindex, et rien d'autre ne change", async () => {
    const apercus = dossier("flyers-2027");
    expect(apercus.length).toBeGreaterThan(0);
    // Témoin : une image voisine de même forme, hors des deux dossiers.
    const temoin = await entetes("/images/apporteurs/supports/x.webp");
    for (const chemin of apercus) {
      expect(await entetes(chemin), chemin).toEqual({ ...temoin, "x-robots-tag": "noindex" });
    }
  });

  it("guide-flyers : aucun X-Robots-Tag", async () => {
    const guides = dossier("guide-flyers");
    expect(guides.length).toBeGreaterThan(0);
    for (const chemin of guides) {
      expect((await entetes(chemin))["x-robots-tag"], chemin).toBeUndefined();
    }
  });

  it("les autres images : aucun X-Robots-Tag", async () => {
    for (const chemin of [
      "/images/apporteurs/supports/x.webp",
      "/images/apporteurs/flyers-2027-autre/x.webp",
      "/images/affiches/x.webp",
      "/images/x.webp",
    ]) {
      expect((await entetes(chemin))["x-robots-tag"], chemin).toBeUndefined();
    }
  });
});
