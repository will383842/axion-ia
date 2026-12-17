import {
  ArrowRight,
  Building2,
  Calculator,
  ConciergeBell,
  Euro,
  FileSignature,
  Handshake,
  HardHat,
  Headset,
  Megaphone,
  Monitor,
  PenLine,
  ShieldPlus,
  ShoppingCart,
  Sparkles,
  Truck,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICONES: Readonly<Record<string, LucideIcon>> = {
  etincelle: Sparkles,
  crayon: PenLine,
  equipe: Users,
  eclair: Zap,
  megaphone: Megaphone,
  poignee: Handshake,
  calcul: Calculator,
  contrat: FileSignature,
  casque: HardHat,
  panier: ShoppingCart,
  "casque-audio": Headset,
  ecran: Monitor,
  bouclier: ShieldPlus,
  batiment: Building2,
  cloche: ConciergeBell,
  camion: Truck,
  euro: Euro,
};

/** Pictogramme décoratif (le libellé est toujours porté par le texte voisin). */
export function Icone({ nom }: { nom: string }) {
  const Composant = ICONES[nom] ?? Sparkles;
  return <Composant aria-hidden="true" focusable="false" strokeWidth={2} />;
}

export function Fleche() {
  return <ArrowRight aria-hidden="true" focusable="false" strokeWidth={2.5} />;
}
