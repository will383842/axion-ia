// 2FA setup V2 — AdminPageShell + AdminPageHeader + AdminCard.
//
// Trois étapes courtes : installer l'application, scanner le QR code, saisir
// le code. Le QR code est un SVG produit côté serveur (aucun import client) ;
// la clé à saisir à la main reste affichée dessous.

import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { Setup2FAForm } from "../Setup2FAForm";

interface StartResult {
  ok: boolean;
  error?: string;
  secret?: string;
  otpauthUrl?: string;
  qrSvg?: string;
}

interface Props {
  start: StartResult;
}

export function Setup2FAV2({ start }: Props): React.ReactElement {
  const qrSrc = start.qrSvg
    ? `data:image/svg+xml;utf8,${encodeURIComponent(start.qrSvg)}`
    : undefined;
  return (
    <AdminPageShell width="narrow">
      <AdminPageHeader
        title="Activer la double authentification"
        description="Trois étapes, environ une minute."
      />

      {!start.ok ? (
        <AdminCard className="border-l-4 border-l-[color:var(--color-admin-destructive)]">
          <p role="alert" className="admin-meta-block">
            {start.error}
          </p>
        </AdminCard>
      ) : (
        <>
          <AdminCard className="mb-[var(--space-admin-5)]">
            <h2 className="admin-card-label">1. Installez une application</h2>
            <p>Google Authenticator, Authy, 1Password ou Bitwarden, sur votre téléphone.</p>
          </AdminCard>

          <AdminCard className="mb-[var(--space-admin-5)]">
            <h2 className="admin-card-label">2. Scannez ce code</h2>
            {qrSrc ? (
              // eslint-disable-next-line @next/next/no-img-element -- SVG en data URI produit par le serveur
              <img
                src={qrSrc}
                alt="QR code d'activation à scanner avec votre application d'authentification. Si vous ne pouvez pas le scanner, utilisez la clé écrite sous l'image."
                width={224}
                height={224}
                className="mx-auto my-[var(--space-admin-3)] h-auto w-full max-w-[224px] bg-white"
              />
            ) : null}
            <p className="admin-meta-small">
              Astuce : scannez aussi ce code avec un second appareil (ou gardez la clé ci-dessous en
              lieu sûr) pour ne pas être bloqué(e) si vous perdez votre téléphone.
            </p>
            <p className="admin-card-label mt-[var(--space-admin-3)]">
              Pas de caméra ? Saisissez cette clé
            </p>
            <code className="admin-2fa-code">{start.secret}</code>
            <p className="admin-meta-small mt-[var(--space-admin-3)]">
              Cette clé vaut un mot de passe : ne la partagez pas et ne la laissez pas affichée
              pendant un partage d&apos;écran.
            </p>
          </AdminCard>

          <AdminCard>
            <h2 className="admin-card-label">3. Saisissez le code</h2>
            <Setup2FAForm />
          </AdminCard>
        </>
      )}
    </AdminPageShell>
  );
}
