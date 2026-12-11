import type { ReactNode } from "react";

// Minimal table primitives so pages share consistent styling.

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, align = "left" }: { children?: ReactNode; align?: "left" | "right" }) {
  return (
    <th
      className={`bg-brand-green-dark/5 px-4 py-2.5 font-semibold text-brand-green-dark ${align === "right" ? "text-right" : "text-left"}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, align = "left" }: { children?: ReactNode; align?: "left" | "right" }) {
  return (
    <td className={`whitespace-nowrap px-4 py-2.5 ${align === "right" ? "text-right tabular-nums" : ""}`}>
      {children}
    </td>
  );
}
