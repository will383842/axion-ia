// Le QR de la carte de visite (aperçu ET PDF) et celui des fiches remises aux clients encode l'adresse de CETTE
// personne : `/c/<son code de carte>`, un code unique par apporteur. Le lien court mène à sa page en ligne, ou à
// l'accueil si sa page n'est pas en ligne. On DÉCODE les QR de deux apporteurs différents et on vérifie qu'ils
// diffèrent.
import QRCode from "qrcode";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { cibleDuScan } from "@/features/apporteurs-reseau/carte-resolution";
import { modeleCarte } from "@/features/apporteurs-reseau/carte-visite";
import { textesDeLaFiche } from "@/features/apporteurs-reseau/supports/fiches";
import { modeleFiche } from "@/features/apporteurs-reseau/supports/modele-fiche";

import { VueSupports } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueSupports";

import { decoderMatrice, decoderSvg } from "./decodeur-qr";

const ctx = { mode: "apporteur", id: "x", jeton: "y", base: "/apporteur/dossier/x/y" } as const;
const A = {
  code: "abcdefghjk",
  identite: { prenom: "Lea", nom: "Marchand", telephone: "0612345678", email: "lea@exemple.test" },
};
const B = {
  code: "mnpqrstv23",
  identite: { prenom: "Hugo", nom: "Essai", telephone: "0698765432", email: "hugo@exemple.test" },
};

/** Le QR de l'aperçu de la carte : le SVG `data:` que VueSupports pose dans la page. */
async function qrDeLApercu(p: typeof A): Promise<string> {
  const html = renderToStaticMarkup(
    await VueSupports({
      ctx,
      identite: p.identite,
      code: p.code,
      contexteCarte: { pageEnLigne: true, palette: null, accordPage: "n" },
      accord: "m",
    }),
  );
  const donnees = /src="data:image\/svg\+xml;base64,([^"]+)"/.exec(html)?.[1];
  if (!donnees) throw new Error("QR absent de l'aperçu");
  return decoderSvg(Buffer.from(donnees, "base64").toString("utf8"));
}

/** Le QR tel que le PDF le dessine : la matrice de `QRCode.create(url, { M })`. */
function qrDuPdf(url: string): string {
  const q = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = q.modules.size;
  return decoderMatrice(
    Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => q.modules.get(r, c) === 1),
    ),
  );
}

describe("QR propre à chaque apporteur", () => {
  it("aperçu de la carte : chaque QR décodé mène au lien court de SA personne, et les deux diffèrent", async () => {
    const qa = await qrDeLApercu(A);
    const qb = await qrDeLApercu(B);
    expect(qa).toBe(urlCarte(A.code));
    expect(qb).toBe(urlCarte(B.code));
    expect(qa).not.toBe(qb);
    expect(qa).toMatch(/\/c\/abcdefghjk$/);
  });

  it("PDF de la carte et fiches clients : même adresse personnelle, décodée", () => {
    const textes = textesDeLaFiche("services");
    expect(textes).not.toBeNull();
    const urls = [A, B].map((p) => {
      const carte = modeleCarte(p.identite, {
        palette: "neutre",
        accord: "m",
        pageEnLigne: false,
        urlQr: urlCarte(p.code),
      });
      const fiche = modeleFiche(textes!, p.identite, {
        palette: "neutre",
        accord: "m",
        urlQr: urlCarte(p.code),
      });
      expect(qrDuPdf(carte.urlQr)).toBe(urlCarte(p.code));
      expect(qrDuPdf(fiche.urlQr)).toBe(urlCarte(p.code));
      return qrDuPdf(fiche.urlQr);
    });
    expect(urls[0]).not.toBe(urls[1]);
  });

  it("le lien court mène à la page de la personne si elle est en ligne, sinon à l'accueil", () => {
    const enLigne = {
      apporteur: { statut: "signe", effaceLe: null, resilieAt: null },
      retrait: null,
      slug: "lea-marchand",
      fiche: { type: "membre", slug: "lea-marchand", category: "apporteur" },
    };
    expect(cibleDuScan(enLigne)).toBe("/fr/equipe/lea-marchand");
    expect(cibleDuScan({ ...enLigne, slug: null, fiche: null })).toBe("/fr");
    expect(cibleDuScan({ ...enLigne, retrait: new Date() })).toBe("/fr");
  });
});
