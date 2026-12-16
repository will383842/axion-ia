// Lot L5b : le fil affiché — lecture seule, texte seul, lisible, vocabulaire simple.
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { EntreeFil, Fil } from "@/features/echanges/fil-conversation";
import { FilConversation } from "../FilConversation";

const e = (
  p: Partial<EntreeFil> & Pick<EntreeFil, "cle" | "source" | "sens" | "date">,
): EntreeFil => ({
  titre: "Votre demande",
  texte: null,
  citation: null,
  automatique: false,
  autreExpediteur: false,
  pieceJointe: false,
  lienZoho: null,
  ...p,
});

const fil: Fil = {
  enPanne: [],
  entrees: [
    e({
      cle: "d",
      source: "demande",
      sens: "recu",
      date: new Date("2026-12-01T09:00:00Z"),
      texte: "Bonjour",
    }),
    e({
      cle: "c",
      source: "console",
      sens: "envoye",
      date: new Date("2026-12-02T09:00:00Z"),
      recue: true,
    }),
    e({
      cle: "r",
      source: "recues",
      sens: "recu",
      date: new Date("2026-12-03T09:00:00Z"),
      texte: "Oui, jeudi. <script>alert(1)</script>",
      citation: "> notre message",
      pieceJointe: true,
      autreExpediteur: true,
      lienZoho: "https://mail.zoho.eu/zm/#mail/folder/inbox/p/1",
    }),
    e({
      cle: "a",
      source: "recues",
      sens: "recu",
      date: new Date("2026-12-04T09:00:00Z"),
      automatique: true,
      texte: "Absent",
    }),
  ],
};

describe("FilConversation", () => {
  const html = renderToStaticMarkup(<FilConversation fil={fil} />);

  it("dit le sens en toutes lettres, avec l'heure de Paris", () => {
    expect(html).toContain("Réponse reçue de la personne");
    expect(html).toContain("Envoyé depuis la console");
    expect(html).toContain("Message de la personne");
    // 09:00 UTC un jour d'hiver = 10:00 à Paris
    expect(html).toMatch(/3 décembre 2026[^<]*10:00/);
  });

  it("texte seul : un script dans un message est affiché comme du texte, jamais exécuté", () => {
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });

  it("replie la citation, signale l'autre adresse, la pièce jointe, la réponse automatique et « Reçue »", () => {
    expect(html).toMatch(/<details[^>]*>\s*<summary[^>]*>Voir le message cité/);
    expect(html).toContain("autre adresse que celle de la personne");
    expect(html).toContain("Pièce jointe : à ouvrir dans Zoho");
    expect(html).toContain("Réponse automatique de la messagerie");
    expect(html).toContain("Reçue : la personne a répondu");
    expect(html).toContain('href="https://mail.zoho.eu/zm/#mail/folder/inbox/p/1"');
  });

  it("annonce une source illisible plutôt que de la taire", () => {
    const h = renderToStaticMarkup(<FilConversation fil={{ ...fil, enPanne: ["recues"] }} />);
    expect(h).toContain("les réponses reçues");
    expect(h).toContain("Le fil ci-dessous est incomplet");
  });

  it("dit que le texte est réservé quand l'appelant n'a pas le droit de le lire", () => {
    const h = renderToStaticMarkup(
      <FilConversation
        fil={{
          enPanne: [],
          entrees: [
            e({ cle: "r", source: "recues", sens: "recu", date: new Date(), texteReserve: true }),
          ],
        }}
      />,
    );
    expect(h).toContain("réservé aux administrateurs");
  });

  it("lecture seule : aucun formulaire, bouton ni champ", () => {
    expect(html).not.toMatch(/<(form|button|input|textarea)\b/);
  });
});

describe("lisibilité (police ≥ 14 px, vocabulaire simple)", () => {
  const source = readFileSync(
    join(process.cwd(), "src/components/admin/echanges/FilConversation.tsx"),
    "utf8",
  );
  it("aucune taille inférieure à 14 px", () => {
    expect(source).not.toMatch(/--text-admin-(xs|sm)/);
    const px = [...source.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(px.length).toBeGreaterThan(0);
    expect(Math.min(...px)).toBeGreaterThanOrEqual(14);
  });
  it("aucun mot de messagerie ni de métier réservé (apporteur, prospect, empreinte, hash)", () => {
    const visible = renderToStaticMarkup(<FilConversation fil={fil} />);
    expect(visible).not.toMatch(/apporteur|prospect|empreinte|hash|SMTP|header/i);
  });
});
