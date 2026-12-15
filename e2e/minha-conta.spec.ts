import { expect, test } from "@playwright/test";
import { logado, me, mockApi, semRolagemLateral, usuario } from "./mock-api";

test.describe("Minha conta", () => {
  test("mostra o telefone atual da API, não o da sessão salva no login", async ({ page }) => {
    // Sessão gravada no login com o telefone antigo; depois alguém mudou o telefone pela tela Usuários.
    await logado(page, { telefone: "11911112222" });
    await mockApi(page, { "GET /me": { body: me({ usuario: usuario({ telefone: "11933334444", nome: "Lucas Atualizado" }) }) } });
    await page.goto("/conta");
    await semRolagemLateral(page);

    await expect(page.getByLabel("Telefone")).toHaveValue("(11) 93333-4444");
    await expect(page.getByLabel("Nome completo")).toHaveValue("Lucas Atualizado");
    await expect(page.getByRole("button", { name: "Salvar dados" })).toBeDisabled();
  });
});
