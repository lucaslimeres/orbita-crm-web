import { expect, test } from "@playwright/test";
import { mockApi } from "./mock-api";

test("sessão do admin vencida volta para o login do painel com o aviso", async ({ page }) => {
  const state = { admin: { id: "a-1", nome: "Admin", email: "admin@orbita.test", ativo: true, confirmado: true }, accessToken: "token-vencido" };
  await page.addInitScript((s) => localStorage.setItem("orbita-admin-auth", JSON.stringify({ state: s, version: 0 })), state);
  await mockApi(page, {
    "GET /admin/me": { status: 401, body: { message: "Não autorizado." } },
    "GET /admin/cupons": { status: 401, body: { message: "Não autorizado." } },
    "GET /admin/dashboard": { status: 401, body: { message: "Não autorizado." } },
  });
  await page.goto("/admin/cupons");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByText("Sua sessão do painel expirou. Entre de novo para continuar.")).toBeVisible();
});
