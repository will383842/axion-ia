/** « 1,3 Mo », « 240 Ko » : taille lisible d'une pièce. Module sans import : lu par le client et le serveur. */
export function tailleLisible(octets: number): string {
  if (octets >= 1_048_576) return `${(octets / 1_048_576).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.max(1, Math.round(octets / 1024))} Ko`;
}
