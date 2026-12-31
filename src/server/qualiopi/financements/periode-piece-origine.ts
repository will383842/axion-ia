/**
 * Période de réalisation FIGÉE à l'émission d'une facture, lue dans l'instantané de sa pièce
 * d'origine (`documents_generes.metadata.renderData.data.periodePrestation`).
 *
 * Une pièce émise ne change pas parce que la session est annulée ou déplacée ensuite. La pièce
 * d'origine est le PREMIER PDF `facture` portant ce numéro : `FactureFormation.documentId` désigne
 * le dernier, qui peut déjà être une régénération recalculée.
 *
 * `undefined` sans instantané ou sans période : l'appelant calcule, rien n'est inventé ici.
 */
import { prisma } from "@/lib/prisma";

function objet(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

export async function periodeFigeePieceOrigine(factureNumero: string): Promise<string | undefined> {
  const origine = await prisma.documentGenere.findFirst({
    where: {
      type: "facture",
      metadata: { path: ["renderData", "data", "numero"], equals: factureNumero },
    },
    orderBy: { createdAt: "asc" },
    select: { metadata: true },
  });
  const data = objet(objet(objet(origine?.metadata)?.["renderData"])?.["data"]);
  const periode = data?.["periodePrestation"];
  return typeof periode === "string" && periode !== "" ? periode : undefined;
}
