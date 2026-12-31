/**
 * La marque « à contrôler » en console : les fichiers reçus pendant une panne d'antivirus, ou
 * bloqués par lui. Rien à afficher : rien ne s'affiche.
 */
import { prisma } from "@/lib/prisma";
import {
  etatsControle,
  type CibleFichier,
  type EtatControle,
} from "@/server/securite/fichiers-a-controler";

export interface FichierMarque {
  readonly id: string;
  readonly libelle: string;
  readonly etat: EtatControle;
}

/** Les seuls fichiers encore « à contrôler » ou bloqués. Ne lève jamais (la page reste lisible). */
export async function lireFichiersMarques(
  cible: CibleFichier,
  fichiers: ReadonlyArray<{ id: string; libelle: string }>,
): Promise<FichierMarque[]> {
  try {
    const etats = await etatsControle(
      cible,
      fichiers.map((f) => f.id),
    );
    return fichiers.flatMap((f) => {
      const etat = etats.get(f.id);
      return etat === "a_controler" || etat === "infecte" || etat === "trop_gros"
        ? [{ ...f, etat }]
        : [];
    });
  } catch {
    // La marque illisible n'ouvre rien : chaque ouverture la relit et refuse.
    return [];
  }
}

/** Les accords joints à un dossier de financement (un par message de l'entreprise). */
export async function lireAccordsMarques(dossierId: string): Promise<FichierMarque[]> {
  try {
    const messages = await prisma.opcoSuiviMessage.findMany({
      where: { suivi: { dossierId } },
      select: { id: true },
      take: 100,
    });
    return await lireFichiersMarques(
      "OpcoSuiviMessage",
      messages.map((m) => ({ id: m.id, libelle: "accord joint par l'entreprise" })),
    );
  } catch {
    return [];
  }
}

const LIBELLE_ETAT: Partial<Record<EtatControle, string>> = {
  infecte: "Bloqué par l'antivirus",
  trop_gros: "Trop gros pour l'antivirus, demander un fichier plus léger",
};

export function FichiersAControler({ fichiers }: { fichiers: readonly FichierMarque[] }) {
  if (fichiers.length === 0) return null;
  return (
    <div className="admin-alert admin-alert-warning mb-[var(--space-admin-4)]" role="status">
      <ul>
        {fichiers.map((f) => (
          <li key={f.id}>
            <strong>{LIBELLE_ETAT[f.etat] ?? "À contrôler"}</strong> : {f.libelle}
          </li>
        ))}
      </ul>
      <p>
        Ces fichiers ne s&apos;ouvrent pas et ne servent à aucun paiement sans un verdict sain de
        l&apos;antivirus. La vérification est relancée à l&apos;ouverture et toutes les heures.
      </p>
    </div>
  );
}
