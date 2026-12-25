import {
  ArrowRight,
  Building2,
  Calculator,
  CalendarCheck,
  ChevronRight,
  ConciergeBell,
  Euro,
  FileSignature,
  FolderCheck,
  Handshake,
  HardHat,
  Headset,
  Megaphone,
  MessageSquare,
  Monitor,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Truck,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

const PICTOS: Readonly<Record<string, LucideIcon>> = {
  equipe: Users,
  megaphone: Megaphone,
  poignee: Handshake,
  calcul: Calculator,
  contrat: FileSignature,
  casque: HardHat,
  panier: ShoppingCart,
  "casque-audio": Headset,
  ecran: Monitor,
  bouclier: ShieldCheck,
  batiment: Building2,
  cloche: ConciergeBell,
  eclair: Zap,
  camion: Truck,
  euro: Euro,
  dossiers: FolderCheck,
  echange: MessageSquare,
  agenda: CalendarCheck,
};

/** Pictogramme décoratif des listes de formations (le libellé est toujours porté par le texte voisin). */
export function Picto({ nom }: { nom: string }) {
  const Composant = PICTOS[nom] ?? Sparkles;
  return <Composant aria-hidden="true" focusable="false" strokeWidth={2} />;
}

export function Fleche() {
  return <ArrowRight aria-hidden="true" focusable="false" strokeWidth={2.5} />;
}

export function Chevron() {
  return <ChevronRight aria-hidden="true" focusable="false" strokeWidth={2.5} />;
}
