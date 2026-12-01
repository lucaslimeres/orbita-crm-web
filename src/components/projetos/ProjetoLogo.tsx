import { urlArquivo } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Logo do projeto, ou as iniciais do nome quando não há logo. */
export function ProjetoLogo({ nome, logoUrl, className }: { nome: string; logoUrl: string | null | undefined; className?: string }) {
  const src = urlArquivo(logoUrl);
  const base = "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted";
  if (src) {
    return (
      <span className={cn(base, "bg-white", className)}>
        <img src={src} alt={`Logo de ${nome}`} className="size-full object-contain" />
      </span>
    );
  }
  const iniciais = nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span className={cn(base, "text-xs font-semibold text-muted-foreground", className)} aria-hidden="true">
      {iniciais || "?"}
    </span>
  );
}
