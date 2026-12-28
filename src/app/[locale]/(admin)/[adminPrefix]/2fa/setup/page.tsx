// Page setup 2FA (Sprint 15 step 5).
//
// Flow :
// 1. Server Action setup2FAStartAction génère un secret + URI otpauth
// 2. La page affiche un QR code (SVG produit côté serveur) et la clé à saisir
//    à la main. Le secret en attente est réutilisé à la réouverture.
// 3. User entre le 1er code TOTP → setup2FAConfirmAction valide + active.

import { auth, authActivation } from "@/auth";
import { redirect } from "next/navigation";
import { setup2FAStartAction, signOutAction } from "@/features/admin-auth/actions";
import { Setup2FAV2 } from "./_v2/Setup2FAV2";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function AdminSetup2FAPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  // Session ordinaire, ou session limitée à cet écran (`auth()` la refuse).
  const session = (await auth()) ?? (await authActivation());
  if (!session?.user) {
    redirect(`/fr/${adminPrefix}/login`);
  }

  const start = await setup2FAStartAction();

  return (
    <>
      <Setup2FAV2 start={start} />
      {process.env["ADMIN_2FA_OBLIGATOIRE"] === "true" ? (
        <form action={signOutAction} className="mx-auto mt-[var(--space-admin-5)] w-fit">
          <button type="submit" className="admin-button">
            Se déconnecter
          </button>
        </form>
      ) : null}
    </>
  );
}
