declare module "heic-convert" {
  export default function convert(options: {
    buffer: Buffer | Uint8Array;
    format: "JPEG" | "PNG";
    /** 0 à 1 (JPEG seulement). */
    quality?: number;
  }): Promise<ArrayBuffer>;
}
