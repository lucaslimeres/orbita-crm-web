// Regras do logo de projeto, iguais às da API (que confere o tipo pelo conteúdo).
export const LOGO_TIPOS = ["image/png", "image/jpeg", "image/webp"];
export const LOGO_MAX_BYTES = 1024 * 1024;

/** Mesma regra da API, só para avisar antes do envio. */
export function erroArquivoLogo(arquivo: File): string | null {
  if (!LOGO_TIPOS.includes(arquivo.type)) return "Use uma imagem PNG, JPG ou WebP para o logo.";
  if (arquivo.size > LOGO_MAX_BYTES) return "O logo pode ter no máximo 1 MB.";
  return null;
}
