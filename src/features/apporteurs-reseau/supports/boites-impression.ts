/**
 * Boîtes d'impression d'un PDF déjà rendu : TrimBox (format fini) et BleedBox (avec le fond perdu), que
 * l'imprimeur lit pour couper. Aucune page n'est redessinée : seuls les dictionnaires « page » changent, les autres
 * octets sont recopiés et la table `xref` recalculée (une seule version du fichier). Lit la table unique que pdfkit
 * (react-pdf) écrit ; un PDF d'une autre forme est rendu tel quel.
 */

const PT_PAR_MM = 72 / 25.4;

/** « imprimeur » : la page garde son fond perdu. « fini » : la page est réduite au format fini. */
export type BoitesPdf = "imprimeur" | "fini";

const nombre = (n: number): string => String(Math.round(n * 1000) / 1000);
const boite = (b: readonly number[]): string => `[${b.map(nombre).join(" ")}]`;

export function poserBoitesImpression(
  pdf: Buffer,
  fondPerduMm: number,
  mode: BoitesPdf = "imprimeur",
): Buffer {
  const s = pdf.toString("latin1");
  const debut = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s);
  if (!debut) return pdf;
  const xref = Number(debut[1]);
  const table =
    /^xref\s+0 (\d+)\s+((?:\d{10} \d{5} [nf]\s+)+)trailer\s*<<([\s\S]*?)>>\s*startxref/.exec(
      s.slice(xref),
    );
  if (!table) return pdf;
  const entrees = table[2]!.trim().split(/\r?\n/);
  const objets = entrees
    .map((ligne, n) => ({ n, position: /n\s*$/.test(ligne) ? Number(ligne.slice(0, 10)) : -1 }))
    .filter((o) => o.position >= 0)
    .sort((a, b) => a.position - b.position);
  if (!objets.length) return pdf;

  const rogne = fondPerduMm * PT_PAR_MM;
  let pages = 0;
  let corps = s.slice(0, objets[0]!.position);
  const positions = new Map<number, number>();
  for (const [i, { n, position }] of objets.entries()) {
    let objet = s.slice(position, objets[i + 1]?.position ?? xref);
    positions.set(n, corps.length);
    // Un flux n'est jamais une page : on ne relit pas des octets compressés.
    if (!objet.includes("stream") && /\/Type\s*\/Page(?![A-Za-z])/.test(objet)) {
      const media = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(objet);
      if (!media) return pdf;
      const [x0, y0, x1, y1] = media.slice(1).map(Number) as [number, number, number, number];
      const fini = [x0 + rogne, y0 + rogne, x1 - rogne, y1 - rogne];
      objet = objet.replace(
        media[0],
        mode === "fini"
          ? `/MediaBox ${boite(fini)}\n/TrimBox ${boite(fini)}`
          : `${media[0]}\n/BleedBox ${boite([x0, y0, x1, y1])}\n/TrimBox ${boite(fini)}`,
      );
      pages++;
    }
    corps += objet;
  }
  if (!pages) return pdf;
  const lignes = entrees.map((ligne, n) => {
    const p = positions.get(n);
    return p === undefined ? ligne.trimEnd() + " " : `${String(p).padStart(10, "0")} 00000 n `;
  });
  const fin = `xref\n0 ${table[1]}\n${lignes.join("\n")}\ntrailer\n<<${table[3]}>>\nstartxref\n${corps.length}\n%%EOF\n`;
  return Buffer.from(corps + fin, "latin1");
}
