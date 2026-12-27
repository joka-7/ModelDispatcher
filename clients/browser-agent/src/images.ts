/** Turning a browser's data URL into the form every provider's request is built from. */

import type { ImageInput } from "./types.js";

const IMAGE_DATA_URL = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i;

/**
 * Read an {@link ImageInput} from a base64 data URL, as `canvas.toDataURL()`
 * and `FileReader.readAsDataURL()` return.
 *
 * Raises:
 *   TypeError: it isn't a base64 image data URL.
 */
export function imageFromDataUrl(dataUrl: string): ImageInput {
  const [, mimeType, data] = IMAGE_DATA_URL.exec(dataUrl) ?? [];
  if (!mimeType || !data) throw new TypeError("Expected a base64 image data URL");
  return { mimeType: mimeType.toLowerCase(), data };
}
