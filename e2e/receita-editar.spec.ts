import { expect, test } from "@playwright/test";
import { logado, me, mockApi, semRolagemLateral } from "./mock-api";

const projeto = {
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
};
const dashboard = { receitaTotalCentavos: 15000, receitaRecorrenteAtivaCentavos: 0, gastoTotalCentavos: 0, margemCentavos: 15000 };
const receita = {
  id: 31,
  projetoId: 7,
  clienteNome: null,
  tipo: "pagamento_unico",
  valorCentavos: 15000,
  recorrencia: null,
  dataInicio: "2026-11-20",
  dataFim: null,
  proximaOcorrencia: null,
  status: "recebido",
  descricao: "Landing page",
  recorrenteOrigemId: null,
  serie: null,
};

test("editar receita do projeto manda os campos corrigidos", async ({ page }) => {
  await logado(page);
  let enviado: unknown = null;
  await mockApi(page, {
    "GET /me": { body: me() },
    "GET /projetos/7": { body: projeto },
    "GET /projetos/7/dashboard": { body: dashboard },
    "GET /projetos/7/receitas": { body: [receita] },
    "PATCH /projetos/receitas/31": (route) => {
      enviado = route.request().postDataJSON();
      return { status: 204 };
    },
  });
  await page.goto("/projetos/7");
  await page.getByRole("button", { name: "Editar", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Editar receita" })).toBeVisible();
  await expect(dialog.getByLabel("Valor (R$)")).toHaveValue("150,00");
  await dialog.getByLabel("Descrição").fill("Landing page + manutenção");
  await dialog.getByLabel("Valor (R$)").fill("180,50");
  await dialog.getByLabel("Status").selectOption("pendente");
  await semRolagemLateral(page);
  await dialog.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Receita atualizada.")).toBeVisible();
  expect(enviado).toEqual({
    valorCentavos: 18050,
    dataInicio: "2026-11-20",
    status: "pendente",
    descricao: "Landing page + manutenção",
    tipo: "pagamento_unico",
  });
});
