// Corps de la fenêtre AuditCapabilitiesDialog, chargé à son ouverture (voir CorpsDiffere).
import type { ReactNode } from "react";
import {
  Rocket,
  Headset,
  TrendingUp,
  ShoppingCart,
  Megaphone,
  FileStack,
  Calculator,
  Users,
  Scale,
  PackageSearch,
  Truck,
  Factory,
  Code2,
  LayoutDashboard,
  Network,
  BrainCircuit,
  Lightbulb,
  type LucideIcon,
} from "lucide-react";
import { AUDIT_CAPABILITIES, type CapabilityIconName } from "@/content/audit-capabilities";

const ICONS: Record<CapabilityIconName, LucideIcon> = {
  Rocket,
  Headset,
  TrendingUp,
  ShoppingCart,
  Megaphone,
  FileStack,
  Calculator,
  Users,
  Scale,
  PackageSearch,
  Truck,
  Factory,
  Code2,
  LayoutDashboard,
  Network,
  BrainCircuit,
  Lightbulb,
};

export function AuditCapabilitiesContenu({ isFr }: { readonly isFr: boolean }): ReactNode {
  return (
    <>
      <ul className="mt-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {AUDIT_CAPABILITIES.map((domain) => {
          const Icon = ICONS[domain.icon];
          return (
            <li
              key={domain.title}
              className="bg-paper border-border flex h-full flex-col rounded-2xl border p-5"
            >
              <div className="mb-3 flex items-center gap-3">
                <span className="bg-terracotta-soft text-terracotta-deep flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <h3 className="text-fg text-[15px] leading-tight font-semibold tracking-tight">
                  {domain.title}
                </h3>
              </div>
              <p className="text-terracotta-deep mb-3 text-[13px] leading-snug font-medium">
                {domain.intro}
              </p>
              <ul className="text-fg-soft space-y-1.5 p-0 text-[13px] leading-snug">
                {domain.items.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span aria-hidden="true" className="text-terracotta mt-[3px] leading-none">
                      ·
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>

      <p className="text-fg-muted mx-auto mt-6 max-w-2xl text-center text-sm leading-relaxed">
        {isFr
          ? "… et tout le reste. L'audit cartographie précisément ce qui s'applique à votre cas, et le chiffre."
          : "… and everything else. The audit maps exactly what fits your case, and costs it."}
      </p>
    </>
  );
}
