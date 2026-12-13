/**
 * Import GSC (V2-5) : déroulé complet d'un dépôt, sans framework (testable). L'action serveur
 * (`actions/content-gen/pilotage-import-gsc.ts`) n'ajoute que le rôle, le débit et la redirection.
 *
 * ORDRE : interrupteur → taille (AVANT toute lecture du fichier) → dézippage → lecture → écriture.
 * Aucun appel à Google. Rien n'est écrit si une étape refuse.
 */
import { empreinteDepot, ecrireImport, type PrismaImport } from "./ecrire";
import { estRefus, lireExport, OCTETS_MAX } from "./lecture";
import { lireDepot } from "./zip";

export type CodeResultat =
  "import_fait" | "import_deja" | "import_refuse" | "import_indisponible" | "import_eteint";

export interface Depot {
  readonly nom: string;
  readonly taille: number;
  readonly octets: () => Promise<Uint8Array>;
}

export const importGscActif = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env["SEO_IMPORT_GSC_ENABLED"] === "true";

const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d);

export async function executerImport(
  depot: Depot | null,
  deps: {
    readonly prisma: PrismaImport;
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly maintenant?: () => Date;
    readonly importePar?: string | null;
  },
): Promise<CodeResultat> {
  if (!importGscActif(deps.env)) return "import_eteint";
  if (!depot || depot.taille <= 0 || depot.taille > OCTETS_MAX) return "import_refuse";
  const brut = await lireDepot(depot.nom, await depot.octets());
  if ("refus" in brut) return "import_refuse";
  const lecture = lireExport(brut.fichiers);
  if (estRefus(lecture)) return "import_refuse";
  const issue = await ecrireImport(deps.prisma, lecture, {
    empreinte: empreinteDepot(brut.fichiers),
    jour: jourParis((deps.maintenant ?? (() => new Date()))()),
    importePar: deps.importePar ?? null,
  });
  if (issue.issue === "deja_importe") return "import_deja";
  if (issue.issue === "indisponible") return "import_indisponible";
  return "import_fait";
}
