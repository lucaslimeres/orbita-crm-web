import { expect, test } from "@playwright/test";
import { logado, me, mockApi, semRolagemLateral } from "./mock-api";

const projeto = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  empresaId: "e-1",
  nome: "Palpite Arena",
  logoUrl: null,
  responsavelUsuarioId: "u-1",
  descricao: null,
  cnpj: null,
  status: "em_producao",
  dataInicio: "2026-01-10",
  tipos: ["site"],
  congelado: false,
  ...extra,
});
const dashboard = { receitaTotalCentavos: 0, receitaRecorrenteAtivaCentavos: 0, gastoTotalCentavos: 0, margemCentavos: 0 };

test.describe("Projeto: CNPJ e excluir", () => {
  test("sem CNPJ mostra que fica sob a empresa; com CNPJ mostra o CNPJ", async ({ page }) => {
    await logado(page);
    await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos": { body: [projeto(), projeto({ id: 8, nome: "Meu Bolso", cnpj: "11222333000181" })] },
    });
    await page.goto("/projetos");
    await expect(page.getByText("Sem CNPJ próprio — fica sob a empresa Empresa Teste")).toBeVisible();
    await expect(page.getByText("CNPJ próprio: 11.222.333/0001-81")).toBeVisible();
    await expect(page.getByText("Início: 10/01/2026")).toHaveCount(2);
    await semRolagemLateral(page);
  });

  test("excluir recusado mostra a orientação de encerrar", async ({ page }) => {
    await logado(page);
    const msg = "Este projeto tem receitas ou gastos lançados e não pode ser excluído. Para tirá-lo de uso sem perder o histórico, mude o status para Encerrado.";
    await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos/7": { body: projeto() },
      "GET /projetos/7/dashboard": { body: dashboard },
      "GET /projetos/7/receitas": { body: [] },
      "DELETE /projetos/7": { status: 400, body: { message: msg } },
    });
    await page.goto("/projetos/7");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Excluir projeto" }).click();
    await expect(page.getByText(msg)).toBeVisible();
    await expect(page).toHaveURL(/\/projetos\/7$/);
  });

  test("excluir aceito volta para a lista", async ({ page }) => {
    await logado(page);
    await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos": { body: [] },
      "GET /projetos/7": { body: projeto() },
      "GET /projetos/7/dashboard": { body: dashboard },
      "GET /projetos/7/receitas": { body: [] },
      "DELETE /projetos/7": { status: 204 },
    });
    await page.goto("/projetos/7");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Excluir projeto" }).click();
    await expect(page).toHaveURL(/\/projetos$/);
  });

  test("sem projetos.manage não aparecem Editar nem Excluir", async ({ page }) => {
    await logado(page);
    await mockApi(page, {
      "GET /me": { body: me({ permissoes: ["projetos.view"] }) },
      "GET /projetos/7": { body: projeto() },
      "GET /projetos/7/dashboard": { body: dashboard },
      "GET /projetos/7/receitas": { body: [] },
    });
    await page.goto("/projetos/7");
    await expect(page.getByRole("heading", { name: "Palpite Arena" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Excluir projeto" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Editar projeto" })).toHaveCount(0);
  });

  test("página do projeto mostra a data de início e o aviso de projeto encerrado", async ({ page }) => {
    await logado(page);
    await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos/7": { body: projeto({ status: "encerrado" }) },
      "GET /projetos/7/dashboard": { body: dashboard },
      "GET /projetos/7/receitas": { body: [] },
    });
    await page.goto("/projetos/7");
    await expect(page.getByText("Início: 10/01/2026")).toBeVisible();
    await expect(page.getByText("Projeto encerrado.")).toBeVisible();
    await semRolagemLateral(page);
  });

  test("lista mostra receita recorrente e margem de cada projeto (visão consolidada)", async ({ page }) => {
    await logado(page);
    await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos": { body: [projeto(), projeto({ id: 8, nome: "Meu Bolso" })] },
      "GET /projetos/resumo-financeiro": {
        body: [
          { projetoId: 7, receitaTotalCentavos: 150_000, receitaRecorrenteAtivaCentavos: 50_000, gastoTotalCentavos: 20_000, margemCentavos: 130_000 },
          { projetoId: 8, receitaTotalCentavos: 0, receitaRecorrenteAtivaCentavos: 0, gastoTotalCentavos: 4_000, margemCentavos: -4_000 },
        ],
      },
    });
    await page.goto("/projetos");
    await expect(page.getByText(/R\$\s*500,00\/mês/)).toBeVisible();
    await expect(page.getByText(/R\$\s*1\.300,00/)).toBeVisible();
    await expect(page.getByText(/-R\$\s*40,00/)).toBeVisible();
    await semRolagemLateral(page);
  });

  test("sem permissão de ver o financeiro, a lista não mostra os valores", async ({ page }) => {
    await logado(page);
    const chamadas = await mockApi(page, {
      "GET /me": { body: me({ permissoes: ["projetos.view"] }) },
      "GET /projetos": { body: [projeto()] },
    });
    await page.goto("/projetos");
    await expect(page.getByRole("heading", { name: "Palpite Arena" })).toBeVisible();
    await expect(page.getByText("Receita recorrente")).toHaveCount(0);
    expect(chamadas).not.toContain("GET /projetos/resumo-financeiro");
  });
});
