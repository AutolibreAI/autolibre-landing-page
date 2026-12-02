/**
 * Redimensiona y comprime una foto en el browser antes de subirla: una foto
 * de celular sin tocar pesa varios MB, y eso es lento en 4G y cerca del
 * límite de subida del backend. 1600px de lado más largo y JPEG ya alcanza
 * para que el operador vea el problema del auto.
 *
 * Si algo falla (navegador viejo, `canvas` bloqueado), devuelve el archivo
 * original tal cual: la compresión es una mejora, nunca un requisito para
 * poder subir la foto.
 */
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;

export async function prepareQuotePhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!blob) return file;

    const name = `${file.name.replace(/\.[^./\\]+$/, "")}.jpg`;
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    return file;
  }
}
