import "@leafen/shared-web/uprightPicture.js";

/** A file's bytes as the base64 the engines take one in — written by the browser's own reader, aside from the page's work. */
export function base64Of(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/u, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** A picture's bytes as the engines take one in: the right way up, as they take its pixels and not the mark a camera leaves beside them. */
export const pictureBase64 = async (picture: Blob): Promise<string> => base64Of(await leafenUpright.picture(picture));
