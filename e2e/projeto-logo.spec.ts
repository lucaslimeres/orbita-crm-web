import { expect, test } from "@playwright/test";
import { API_URL } from "../playwright.config";
import { logado, me, mockApi, semRolagemLateral, usuario } from "./mock-api";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");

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
const LOGO = "/uploads/projetos/e-1/7-abc.png";

test.describe("Logo do projeto", () => {
  test("enviar logo na página do projeto", async ({ page }) => {
    await logado(page);
    let atual = projeto();
    const chamadas = await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos/7": () => ({ body: atual }),
      "GET /projetos/7/dashboard": { body: dashboard },
      "GET /projetos/7/receitas": { body: [] },
      "POST /projetos/7/logo": () => {
        atual = projeto({ logoUrl: LOGO });
        return { body: atual };
      },
    });
    await page.route(`${API_URL}${LOGO}`, (r) => r.fulfill({ contentType: "image/png", body: PNG }));

    await page.goto("/projetos/7");
    await expect(page.getByText("PA", { exact: true })).toBeVisible();
    await page.getByLabel("Arquivo do logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });

    await expect(page.getByText("Logo atualizado.")).toBeVisible();
    expect(chamadas).toContain("POST /projetos/7/logo");
    await expect(page.getByAltText("Logo de Palpite Arena")).toHaveAttribute("src", `${API_URL}${LOGO}`);
    await expect(page.getByRole("button", { name: "Trocar logo" })).toBeVisible();
    await semRolagemLateral(page);
  });

  test("arquivo que não é imagem é recusado antes de enviar", async ({ page }) => {
    await logado(page);
    const chamadas = await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos/7": { body: projeto() },
      "GET /projetos/7/dashboard": { body: dashboard },
      "GET /projetos/7/receitas": { body: [] },
    });
    await page.goto("/projetos/7");
    await page.getByLabel("Arquivo do logo").setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
    await expect(page.getByText("Use uma imagem PNG, JPG ou WebP para o logo.")).toBeVisible();
    expect(chamadas).not.toContain("POST /projetos/7/logo");
  });

  test("criar projeto com logo envia o logo depois de criar", async ({ page }) => {
    await logado(page);
    const chamadas = await mockApi(page, {
      "GET /me": { body: me() },
      "GET /projetos": { body: [] },
      "GET /usuarios": { body: [{ ...usuario(), role: { id: 1, nome: "Owner" } }] },
      "GET /assinatura": { body: { limites: { projetos: { atual: 0, maximo: null }, usuarios: { atual: 1, maximo: null } } } },
      "POST /projetos": { status: 201, body: projeto({ id: 9, nome: "Meu Bolso" }) },
      "POST /projetos/9/logo": { body: projeto({ id: 9, nome: "Meu Bolso", logoUrl: LOGO }) },
    });
    await page.goto("/projetos");
    await page.getByRole("button", { name: "Novo projeto" }).click();
    await page.locator("form input").first().fill("Meu Bolso");
    await page.getByRole("button", { name: "Site", exact: true }).click();
    await page.getByLabel(/^Logo \(opcional/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Criar projeto" }).click();

    await expect(page.getByText("Projeto criado.")).toBeVisible();
    expect(chamadas.indexOf("POST /projetos")).toBeGreaterThanOrEqual(0);
    expect(chamadas.indexOf("POST /projetos/9/logo")).toBeGreaterThan(chamadas.indexOf("POST /projetos"));
  });
});
