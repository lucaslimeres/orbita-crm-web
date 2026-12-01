import { expect, test } from "@playwright/test";
import { logado, me, mockApi } from "./mock-api";

test.describe("Sessão e permissões", () => {
  test("usuário desativado com a sessão aberta vai para o login com o aviso", async ({ page }) => {
    await logado(page);
    const aviso = "Seu acesso foi desativado. Fale com o responsável pela conta.";
    await mockApi(page, { "GET /me": { status: 401, body: { message: aviso, code: "USUARIO_INATIVO" } } });

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(aviso)).toBeVisible();
  });

  test("o menu só mostra o que o perfil pode ver e a tela sem permissão leva à permitida", async ({ page, isMobile }) => {
    await logado(page);
    await mockApi(page, {
      "GET /me": { body: me({ permissoes: ["projetos.view"] }) },
      "GET /projetos": { body: [] },
    });

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/projetos$/);
    const nav = isMobile ? page.locator("nav").last() : page.locator("aside");
    await expect(nav.getByRole("link", { name: "Projetos" })).toBeVisible();
    for (const nome of ["Dashboard", "Financeiro", "Usuários", "Assinatura"]) {
      await expect(nav.getByRole("link", { name: nome })).toHaveCount(0);
    }
  });
});
