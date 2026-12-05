// Sous-menu commun des écrans « Avis » : toutes les fonctions du chantier à un clic, avec les
// compteurs « à valider ». Composant serveur, liens simples, qui passent à la ligne sur mobile.

import Link from "next/link";
import { prisma } from "@/lib/prisma";

async function compter(): Promise<{ clients: number | null; collaborateurs: number | null }> {
  const [c, k] = await Promise.all([
    prisma.customerReview.count({ where: { status: "pending" } }).catch(() => null),
    prisma.collaboratorReview.count({ where: { status: "pending" } }).catch(() => null),
  ]);
  return { clients: c, collaborateurs: k };
}

export async function AvisSousMenu({
  adminPrefix,
  role,
}: {
  adminPrefix: string;
  role: string;
}): Promise<React.ReactElement> {
  const n = await compter();
  const base = `/fr/${adminPrefix}`;
  const liens: Array<{
    href: string;
    texte: string;
    pastille?: number | null;
    superAdmin?: boolean;
  }> = [
    { href: `${base}/avis`, texte: "Avis clients", pastille: n.clients },
    {
      href: `${base}/avis/collaborateurs`,
      texte: "Avis collaborateurs",
      pastille: n.collaborateurs,
    },
    { href: `${base}/avis/demandes/clients`, texte: "Demandes clients" },
    { href: `${base}/avis/demandes/collaborateurs`, texte: "Demandes collaborateurs" },
    { href: `${base}/avis/sans-demande`, texte: "Prestations sans demande" },
    { href: `${base}/qr-codes/avis`, texte: "QR code" },
    { href: `${base}/avis/reglages`, texte: "Réglages", superAdmin: true },
    { href: `${base}/avis/effacement`, texte: "Effacement", superAdmin: true },
  ];
  return (
    <nav aria-label="Avis" className="mb-4">
      <ul className="flex flex-wrap gap-2 text-sm">
        {liens
          .filter((l) => !l.superAdmin || role === "super_admin")
          .map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="admin-button-ghost inline-block px-3 py-2">
                {l.texte}
                {l.pastille ? (
                  <span className="ml-2 rounded-full bg-[color:var(--color-admin-error)] px-2 text-xs text-white">
                    {l.pastille}
                    <span className="sr-only"> à valider</span>
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
