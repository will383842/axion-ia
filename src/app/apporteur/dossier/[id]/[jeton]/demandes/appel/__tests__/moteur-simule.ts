// Moteur SIMULÉ des gestes de la carte « appel réel » : réservé aux tests. N'écrit nulle part.
import type { GestesAppel, ResultatGeste } from "../contrat-appel";

export function moteurSimule() {
  const appels: Array<{ geste: string; entree: Record<string, unknown> }> = [];
  const vues = new Set<string>();
  let reponse: ResultatGeste | null = null;
  const rendre = (
    geste: string,
    entree: Record<string, unknown>,
    fait: "pris" | "essai" | "contact" | "message",
  ): ResultatGeste => {
    appels.push({ geste, entree });
    if (reponse) return reponse;
    const cle = typeof entree.cleEnvoi === "string" ? entree.cleEnvoi : null;
    if (cle) {
      if (vues.has(cle)) return { ok: true, fait, deja: true };
      vues.add(cle);
    }
    return { ok: true, fait, deja: false };
  };
  const gestes: GestesAppel = {
    prendre: async (e) => rendre("prendre", e, "pris"),
    noterEssai: async (e) => rendre("noterEssai", e, "essai"),
    noterContact: async (e) => rendre("noterContact", e, "contact"),
    demanderMessage: async (e) => rendre("demanderMessage", e, "message"),
  };
  return {
    gestes,
    appels,
    repondre: (r: ResultatGeste | null) => (reponse = r),
    vider: () => {
      appels.length = 0;
      vues.clear();
      reponse = null;
    },
  };
}
