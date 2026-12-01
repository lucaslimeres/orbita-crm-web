import { useAuthStore } from "@/stores/useAuthStore";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getAccessToken(): string | null {
  try {
    const raw = localStorage.getItem("orbita-auth");
    if (!raw) return null;
    return JSON.parse(raw)?.state?.accessToken ?? null;
  } catch {
    return null;
  }
}

export const AVISO_LOGIN_KEY = "orbita-aviso-login";

/**
 * Sessão inválida, expirada ou de usuário desativado/removido (a API confere a cada
 * requisição): desloga e vai para o login. No caso de desativado, o login mostra o aviso.
 */
async function encerrarSessao(res: Response) {
  try {
    const body = (await res.clone().json()) as { code?: string; message?: string };
    if (body?.code === "USUARIO_INATIVO" && body.message) sessionStorage.setItem(AVISO_LOGIN_KEY, body.message);
  } catch {
    // corpo vazio/não-JSON ou sessionStorage indisponível: só desloga
  }
  useAuthStore.getState().logout();
  if (window.location.pathname !== "/login") window.location.assign("/login");
}

/**
 * Sem refresh token na v1 (ver api/README.md — "Simplificações desta v1"): um 401 aqui
 * significa sessão expirada/inválida, então só desloga.
 */
async function request<T>(method: HttpMethod, path: string, body?: unknown): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {};
  // FormData (upload): o navegador monta o Content-Type multipart com o boundary.
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });

  if (res.status === 401 && !path.startsWith("/auth/")) {
    await encerrarSessao(res);
  }

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    let data: unknown;
    try {
      data = await res.json();
      // Erro de negócio (`throw new Error(...)` nos services): `{ message }`.
      // Falha de validação Zod (`schema.parse`): `{ errors: [{ message, path, ... }] }`,
      // sem `message` no topo — sem isso, cai no fallback genérico "HTTP 400".
      // Só o texto de cada erro (os schemas trazem mensagens em pt-BR): o nome técnico do
      // campo ("valorCentavos: ...") não ajuda o usuário final.
      const body = data as { message?: string; errors?: Array<{ message?: string; path?: (string | number)[] }> };
      if (body?.message) {
        message = body.message;
      } else if (Array.isArray(body?.errors) && body.errors.length > 0) {
        message = [...new Set(body.errors.map((e) => e.message).filter(Boolean))].join(" | ");
      }
    } catch {
      // corpo vazio ou não-JSON
    }
    throw new ApiError(res.status, message, data);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Caminho de arquivo enviado (ex.: `/uploads/projetos/...`) → URL servida pela API. */
export function urlArquivo(caminho: string | null | undefined): string | null {
  if (!caminho) return null;
  return caminho.startsWith("/") ? `${BASE_URL}${caminho}` : caminho;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
