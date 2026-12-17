import { expect, test } from "@playwright/test";
import { mockApi } from "./mock-api";

// O painel admin tem tema escuro fixo: mesmo com o app no tema claro, o menu não pode herdar
// o texto escuro do `body` (nome do admin, botão Sair) e mostra a logo oficial.
test("menu do painel admin com texto claro e logo, mesmo com o app no tema claro", async ({ page }) => {
  const state = { admin: { id: "a-1", nome: "Admin Teste", email: "admin@orbita.test", ativo: true, confirmado: true }, accessToken: "token" };
  await page.addInitScript((s) => {
    localStorage.setItem("orbita-admin-auth", JSON.stringify({ state: s, version: 0 }));
    localStorage.setItem("theme", "light");
  }, state);
  await mockApi(page, { "GET /admin/cupons": { body: [] } });
  await page.goto("/admin/cupons");

  await expect(page.getByRole("img", { name: "Órbita" }).first()).toBeVisible();

  const elementos = [page.getByRole("button", { name: "Sair" }).first()];
  if (test.info().project.name !== "celular") elementos.push(page.getByText("Admin Teste"));
  for (const el of elementos) {
    await expect(el).toBeVisible();
    const cor = await el.evaluate((e) => getComputedStyle(e).color);
    const [r, g, b] = (cor.match(/[\d.]+/g) ?? []).map(Number);
    expect((r + g + b) / 3, `cor ${cor}`).toBeGreaterThan(150);
  }
});
