import { cn } from "@/lib/utils";

// Los tres lugares donde corre algo. El color se repite en toda la página.
export type Sitio = "servidor" | "supabase" | "anthropic";

const NOMBRE: Record<Sitio, string> = {
  servidor: "Tu servidor",
  supabase: "Supabase",
  anthropic: "API de Anthropic",
};

const FONDO: Record<Sitio, string> = {
  servidor: "bg-servidor",
  supabase: "bg-supabase",
  anthropic: "bg-anthropic",
};

export const BORDE: Record<Sitio, string> = {
  servidor: "border-l-servidor",
  supabase: "border-l-supabase",
  anthropic: "border-l-anthropic",
};

export function Lugar({ sitio, className }: { sitio: Sitio; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-white",
        FONDO[sitio],
        className,
      )}
    >
      {NOMBRE[sitio]}
    </span>
  );
}

export function Codigo({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.8rem]">{children}</code>;
}
