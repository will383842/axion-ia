import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";

/** JSON-LD d'une page v2027 : un `<script>` en `@graph` par appel, rendu dans le HTML servi (jamais différé). */
export function JsonLd({
  graphe,
}: {
  graphe: ReadonlyArray<Record<string, unknown> | null | undefined | false>;
}) {
  return <JsonLdGraph schemas={graphe} />;
}
