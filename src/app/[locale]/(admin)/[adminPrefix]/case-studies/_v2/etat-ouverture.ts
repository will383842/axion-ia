import {
  CLE_CONTROLE,
  CLE_OUVERTURE_AUTO,
  PREFIXE_CLES_CAS_CONCRETS,
  auPlusTot,
  fusionner,
  lireControle,
  lireMode,
  type Controle,
  type LigneReglage,
  type ModeOuverture,
} from "@/lib/cas-concrets/ouverture-etat";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";
import { prisma } from "@/lib/prisma";

export interface EtatOuverture {
  /** `false` : la base n'a pas répondu, seul le bouton d'arrêt reste utile. */
  lu: boolean;
  mode: ModeOuverture;
  ouvertes: ReadonlyArray<{ nom: string; date: string }>;
  total: number;
  /** `date` : le premier jour où elle peut s'ouvrir. */
  prochaine: { nom: string; date: string } | null;
  controle: Controle | null;
}

/** Ne lève jamais : le panneau s'affiche même si la base est vide ou un réglage illisible. */
export async function lireEtatOuverture(): Promise<EtatOuverture> {
  let lignes: LigneReglage[] = [];
  let lu = true;
  try {
    lignes = await prisma.setting.findMany({
      where: { key: { startsWith: PREFIXE_CLES_CAS_CONCRETS } },
      select: { key: true, value: true },
    });
  } catch {
    lu = false;
  }
  const valeur = (cle: string) => lignes.find((l) => l.key === cle)?.value;
  const vagues = fusionner(VAGUES, lignes, () => {});
  const prochaine = vagues.find((v) => !v.publiee);
  const date = auPlusTot(vagues, new Date());
  return {
    lu,
    mode: lireMode(valeur(CLE_OUVERTURE_AUTO)),
    ouvertes: vagues.filter((v) => v.publiee).map((v) => ({ nom: v.nom, date: v.date })),
    total: vagues.length,
    prochaine: prochaine && date ? { nom: prochaine.nom, date } : null,
    controle: lireControle(valeur(CLE_CONTROLE)),
  };
}
