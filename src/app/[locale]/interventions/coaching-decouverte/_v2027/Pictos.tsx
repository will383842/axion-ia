import {
  ArrowRight,
  ClipboardCheck,
  Cog,
  FileText,
  Globe,
  LineChart,
  Mail,
  Package,
  PenLine,
  Search,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

const PICTOS: Readonly<Record<string, LucideIcon>> = {
  recherche: Search,
  equipe: Users,
  document: FileText,
  globe: Globe,
  engrenage: Cog,
  audit: ClipboardCheck,
  courbe: LineChart,
  eclair: Zap,
  boite: Package,
  crayon: PenLine,
  courrier: Mail,
};

/** Pictogramme décoratif des pages d'interventions (le libellé est toujours porté par le texte voisin). */
export function Picto({ nom }: { nom: string }) {
  const Composant = PICTOS[nom] ?? Sparkles;
  return <Composant aria-hidden="true" focusable="false" strokeWidth={2} />;
}

export function Fleche() {
  return <ArrowRight aria-hidden="true" focusable="false" strokeWidth={2.5} />;
}
