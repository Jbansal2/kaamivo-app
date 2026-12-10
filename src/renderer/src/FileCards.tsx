import { useEffect, useState } from "react";
import { findFilePaths, type FileInfo } from "@shared/files";
import { api } from "./api";

const KINDS: Record<string, { label: string; color: string }> = {
  pptx: { label: "PowerPoint", color: "#d35230" },
  ppt: { label: "PowerPoint", color: "#d35230" },
  docx: { label: "Word", color: "#2b7cd3" },
  doc: { label: "Word", color: "#2b7cd3" },
  xlsx: { label: "Excel", color: "#1d8f4e" },
  xls: { label: "Excel", color: "#1d8f4e" },
  csv: { label: "CSV", color: "#1d8f4e" },
  pdf: { label: "PDF", color: "#d93025" },
  md: { label: "Markdown", color: "#71717a" },
  txt: { label: "Text", color: "#71717a" },
  html: { label: "Web page", color: "#e8710a" },
  png: { label: "Image", color: "#8b5cf6" },
  jpg: { label: "Image", color: "#8b5cf6" },
  jpeg: { label: "Image", color: "#8b5cf6" },
};

const size = (n: number) =>
  n >= 1e6
    ? `${(n / 1e6).toFixed(1)} MB`
    : n >= 1e3
      ? `${Math.round(n / 1e3)} KB`
      : `${n} B`;

/**
 * Files an agent made, as cards under its reply (not just a path): the
 * file's type, name and size, with Open and Show in folder.
 */
export default function FileCards({ text }: { text: string }) {
  const [files, setFiles] = useState<FileInfo[]>([]);
  useEffect(() => {
    const paths = findFilePaths(text);
    if (!paths.length) return setFiles([]);
    let live = true;
    void api()
      .files.info(paths)
      .then((list) => live && setFiles(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [text]);
  if (!files.length) return null;
  return (
    <ul className="file-cards" aria-label="Files">
      {files.map((f) => {
        const kind = KINDS[f.ext] ?? {
          label: f.ext.toUpperCase(),
          color: "#71717a",
        };
        return (
          <li key={f.path} className="file-card">
            <span
              className="file-badge"
              style={{ background: kind.color }}
              aria-hidden="true"
            >
              {f.ext.slice(0, 4).toUpperCase()}
            </span>
            <span className="file-text">
              <strong title={f.path}>{f.name}</strong>
              <small>
                {kind.label} · {size(f.size)}
              </small>
            </span>
            <button
              type="button"
              className="btn btn-primary"
              aria-label={`Open ${f.name}`}
              onClick={() => void api().files.open(f.path)}
            >
              Open
            </button>
            <button
              type="button"
              className="btn"
              aria-label={`Show ${f.name} in folder`}
              onClick={() => void api().files.reveal(f.path)}
            >
              Show in folder
            </button>
          </li>
        );
      })}
    </ul>
  );
}
