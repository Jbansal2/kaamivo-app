import type { MouseEvent } from "react";

/**
 * The Windows app is not released yet, so every "Download for Windows" button
 * goes nowhere for now. When the installer is ready,
 * point these props at it again (for example a GitHub Releases link).
 */
export const downloadProps = {
  href: "#",
  "aria-disabled": true,
  title: "Kaamivo for Windows",
  onClick: (event: MouseEvent<HTMLAnchorElement>) => event.preventDefault(),
} as const;

export function WindowsLogo({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M3 5.6 10.4 4.6v6.9H3zm0 12.8 7.4 1v-6.8H3zm8.4 1.1L21 21v-8.4h-9.6zM11.4 4.5 21 3v8.5h-9.6z" />
    </svg>
  );
}
