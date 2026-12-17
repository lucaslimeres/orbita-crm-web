/**
 * Destino depois do login (`/login?redirect=/assinatura`), vindo de um link de e-mail ou de
 * uma página aberta sem sessão. Só aceita caminho interno do próprio app — nunca outro site
 * (`//site.com`, `https://…`), para o link não servir de redirecionamento aberto.
 */
export function destinoSeguro(valor: unknown): string | undefined {
  if (typeof valor !== "string") return undefined;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.startsWith("/\\")) return undefined;
  if (valor === "/login" || valor.startsWith("/login?") || valor.startsWith("/admin")) return undefined;
  return valor;
}
