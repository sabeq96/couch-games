export type Platform = "ios" | "android";

/** Which phone's install steps to show; null on a computer, which gets none. */
export function platformOf(userAgent: string, touchPoints: number): Platform | null {
  if (/Android/.test(userAgent)) {
    return "android";
  }
  // An iPad asks for desktop pages, so only its touch screen tells it from a Mac.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) {
    return "ios";
  }
  return null;
}
