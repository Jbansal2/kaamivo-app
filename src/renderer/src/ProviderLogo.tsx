import { providerById } from "@shared/models";

/**
 * A provider's own logo (see public/provider-logos/LICENSE.md). The path is
 * relative to index.html so it works in dev and in the installed app.
 */
export default function ProviderLogo({
  id,
  className = "",
  title,
}: {
  id: string;
  className?: string;
  title?: string;
}) {
  const known = providerById(id);
  if (!known) return null;
  return (
    <img
      className={`provider-logo-img ${className}`.trim()}
      src={`provider-logos/${known.id}.svg`}
      alt=""
      title={title}
      aria-hidden={title ? undefined : true}
      draggable={false}
    />
  );
}
