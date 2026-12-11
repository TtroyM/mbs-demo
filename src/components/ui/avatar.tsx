/**
 * A person's initials in a colored circle. The color comes from the name, so
 * the same person always gets the same color on every page and every device.
 * Decorative: the name is always written next to it.
 */
const COLORS = [
  "bg-brand-green text-white",
  "bg-brand-brown text-white",
  "bg-brand-yellow text-brand-green-deep",
  "bg-brand-green-dark text-brand-yellow",
  "bg-[#9c5524] text-white",
  "bg-[#3d74c4] text-white",
  "bg-[#0e7c86] text-white",
  "bg-[#6b4fa0] text-white",
];

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function colorFor(name: string): string {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${colorFor(name)} ${
        size === "sm" ? "h-7 w-7 text-[11px]" : "h-9 w-9 text-xs"
      }`}
    >
      {initials(name) || "?"}
    </span>
  );
}
