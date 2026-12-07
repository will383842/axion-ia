// Feu d'état de la console « Visibilité » (maquette v2).
//
// Règle d'accessibilité : un état n'est JAMAIS porté par la couleur seule.
// Chaque état = une FORME (● ▲ ■ ○, décorative) + un MOT (lu par les lecteurs
// d'écran). Les couleurs viennent des jetons de ton d'AdminBadge
// (`--color-admin-*` de admin.css). Composant serveur, zéro JavaScript client.

import { AdminBadge, type AdminBadgeForme } from "./AdminBadge";

export type AdminFeuEtat = "ok" | "attention" | "alerte" | "perime" | "indisponible";

type Ton = "success" | "warning" | "destructive" | "neutral";

const FEUX: Record<AdminFeuEtat, { forme: AdminBadgeForme; ton: Ton; mot: string }> = {
  ok: { forme: "rond", ton: "success", mot: "En règle" },
  attention: { forme: "triangle", ton: "warning", mot: "À surveiller" },
  alerte: { forme: "carre", ton: "destructive", mot: "En panne" },
  perime: { forme: "triangle", ton: "warning", mot: "Périmé" },
  // « Indisponible » n'est jamais un zéro : cercle vide, ton neutre.
  indisponible: { forme: "cercle", ton: "neutral", mot: "Indisponible" },
};

interface AdminFeuProps {
  etat: AdminFeuEtat;
  /** Remplace le mot par défaut (ex. « 3 nouvelles »), qui reste obligatoire : jamais vide. */
  libelle?: string;
  className?: string;
}

export function AdminFeu({ etat, libelle, className }: AdminFeuProps): React.ReactElement {
  const feu = FEUX[etat];
  const mot = libelle !== undefined && libelle.trim() !== "" ? libelle : feu.mot;
  return (
    <AdminBadge tone={feu.ton} forme={feu.forme} {...(className ? { className } : {})}>
      {mot}
    </AdminBadge>
  );
}
