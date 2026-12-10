/** A file an agent made, shown as a card under its reply. */
export type FileInfo = {
  path: string;
  name: string;
  size: number;
  /** lower-case extension without the dot, e.g. "pptx" */
  ext: string;
};

const WIN_PATH =
  /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n`]+\\)*[^\\/:*?"<>|\r\n`]+?\.[A-Za-z0-9]{1,6}(?![A-Za-z0-9])/g;

/** Windows file paths mentioned in a reply, e.g. C:\Users\me\Desktop\deck.pptx */
export function findFilePaths(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(WIN_PATH)) {
    const path = m[0].replace(/[.,;:!?)\]]+$/, "").trim();
    if (path) found.add(path);
  }
  return [...found].slice(0, 8);
}
