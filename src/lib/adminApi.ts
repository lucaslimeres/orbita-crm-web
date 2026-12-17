import { useAdminAuthStore } from "@/stores/useAdminAuthStore";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export class AdminApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown,
  ) {
    super(message);
    this.name = "AdminApiError";
  }
}

/**
 * Client HTTP próprio do painel admin — lê o token de `orbita-admin-auth`, nunca de
 * `orbita-auth` (sessão de usuário comum, ver `lib/api.ts`). Deliberadamente um arquivo
 * separado, não uma opção no client existente, pra não ter nenhum caminho de código
 * onde os dois tokens possam se misturar por engano. Ver docs/admin.md.
 */
function getAdminAccessToken(): string | null {
  try {
    const raw = localStorage.getItem("orbita-admin-auth");
    if (!raw) return null;
    return JSON.parse(raw)?.state?.accessToken ?? null;
  } catch {
    return null;
  }
}

export const ADMIN_AVISO_LOGIN_KEY = "orbita-admin-aviso-login";

const ROTAS_PUBLICAS = ["/admin/login", "/admin/confirmar-convite", "/admin/esqueci-senha", "/admin/redefinir-senha"];

async function request<T>(method: HttpMethod, path: string, body?: unknown): Promise<T> {
  const token = getAdminAccessToken();
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // Token vencido (12 h) ou inválido: desloga e volta para o login do painel, com o aviso —
  // antes a tela ficava aberta e só mostrava "Não autorizado." (QA, 2026-12-09). As rotas
  // públicas do painel (login, convite, senha) não têm sessão para encerrar.
  // Admin excluído ou desativado com a sessão aberta: a API responde ADMIN_INATIVO com a mensagem
  // própria ("Seu acesso ao painel foi removido…"), que vira o aviso no login.
  if (res.status === 401 && token && !ROTAS_PUBLICAS.some((p) => path.startsWith(p))) {
    useAdminAuthStore.getState().logout();
    let aviso = "Sua sessão do painel expirou. Entre de novo para continuar.";
    try {
      const body = (await res.clone().json()) as { code?: string; message?: string };
      if (body?.code === "ADMIN_INATIVO" && body.message) aviso = body.message;
    } catch {
      // corpo vazio ou não-JSON: fica o aviso de sessão expirada
    }
    try {
      sessionStorage.setItem(ADMIN_AVISO_LOGIN_KEY, aviso);
    } catch {
      // sessionStorage indisponível: só desloga
    }
    if (window.location.pathname !== "/admin/login") window.location.assign("/admin/login");
  }

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    let data: unknown;
    try {
      data = await res.json();
      const body = data as { message?: string; errors?: Array<{ message?: string; path?: (string | number)[] }> };
      if (body?.message) {
        message = body.message;
      } else if (Array.isArray(body?.errors) && body.errors.length > 0) {
        message = body.errors.map((e) => (e.path?.length ? `${e.path.join(".")}: ${e.message}` : e.message)).filter(Boolean).join(" | ");
      }
    } catch {
      // corpo vazio ou não-JSON
    }
    throw new AdminApiError(res.status, message, data);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const adminApi = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
