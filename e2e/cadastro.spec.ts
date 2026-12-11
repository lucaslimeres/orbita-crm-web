import { expect, test } from "@playwright/test";
import { empresa, me, mockApi, semRolagemLateral, usuario } from "./mock-api";

test.describe("Cadastro", () => {
  test("exige telefone com DDD e envia só os dígitos", async ({ page }) => {
    let corpo: { responsavel?: { telefone?: string } } = {};
    const naoVerificado = usuario({ emailVerificadoEm: null });
    await mockApi(page, {
      "POST /auth/signup": (route) => {
        corpo = route.request().postDataJSON();
        return { status: 201, body: { empresa, usuario: naoVerificado, roleId: 1, plano: "free", accessToken: "token-e2e" } };
      },
      "GET /me": { body: me({ usuario: naoVerificado }) },
    });
    await page.goto("/cadastro");
    await semRolagemLateral(page);

    await page.getByLabel("Razão social").fill("Empresa Teste LTDA");
    await page.getByLabel("Nome fantasia").fill("Empresa Teste");
    await page.getByLabel("E-mail da empresa").fill("contato@teste.dev");
    await page.getByLabel("Nome completo").fill("Lucas Teste");
    await page.getByLabel("CPF").fill("52998224725");
    await page.getByLabel("E-mail", { exact: true }).fill("lucas@teste.dev");
    await page.getByLabel("Senha").fill("senha-forte");

    // Campo obrigatório: sem telefone, o formulário nem chega a enviar.
    const telefone = page.getByLabel("Telefone");
    await expect(telefone).toHaveAttribute("required", "");

    // Telefone incompleto é recusado antes de chamar a API.
    await telefone.fill("119888");
    await page.getByRole("button", { name: "Criar empresa" }).click();
    await expect(page.getByText("Telefone inválido — informe DDD + número.")).toBeVisible();
    expect(corpo.responsavel).toBeUndefined();

    // Letras são descartadas pela máscara.
    await telefone.fill("(11) 98888-7777abc");
    await expect(telefone).toHaveValue("(11) 98888-7777");
    await page.getByRole("button", { name: "Criar empresa" }).click();

    await expect(page).toHaveURL(/\/verificar-email$/);
    expect(corpo.responsavel?.telefone).toBe("11988887777");
  });
});
