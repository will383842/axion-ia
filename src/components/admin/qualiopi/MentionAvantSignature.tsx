/** La mention exacte que la signature scelle, affichée juste avant le bouton qui signe. */
import type { MentionASigner } from "@/server/qualiopi/documents/signature/mention-contresignature";

export function MentionAvantSignature({
  mention,
}: {
  mention: MentionASigner | null;
}): React.ReactElement | null {
  if (mention === null) return null;
  return (
    <div
      data-testid="mention-avant-signature"
      className="my-[var(--space-admin-3)] w-full space-y-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
    >
      {mention.textes.map((t) => (
        <p key={t}>{t}</p>
      ))}
    </div>
  );
}
