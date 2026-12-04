import { expect, test } from "@playwright/test";
import { logado, me, mockApi, semRolagemLateral } from "./mock-api";

const assinatura = { id: 1, plano: "pro", valorCentavos: 9700, formaPagamento: null, status: "sem_assinatura", cartaoFinal: null, cartaoBandeira: null, proximaCobranca: null, tentativasFalhaCartao: 0 };
const fatura = (extra: Record<string, unknown> = {}) => ({
  id: 5,
  competencia: "2026-12",
  valorCentavos: 9700,
  descontoCentavos: 0,
  formaPagamento: "pix",
  status: "pendente",
  pixQrCode: null,
  pixCopiaCola: "00020101-codigo-pix",
  pixExpiraEm: new Date(Date.now() + 3_600_000).toISOString(),
  pagoEm: null,
  createdAt: new Date().toISOString(),
  ...extra,
});
const status = (faturas: unknown[]) => ({
  assinatura,
  faturas,
  planoEfetivo: "free",
  bloqueada: false,
  limites: { usuarios: { atual: 1, maximo: 1 }, projetos: { atual: 0, maximo: 1 } },
  cupom: null,
});

test.describe("Assinatura — PIX", () => {
  test("PIX válido mostra o código copia-e-cola", async ({ page }) => {
    await logado(page);
    await mockApi(page, { "GET /me": { body: me() }, "GET /assinatura": { body: status([fatura()]) } });
    await page.goto("/assinatura");
    await expect(page.getByText("00020101-codigo-pix")).toBeVisible();
    await expect(page.getByRole("button", { name: "Gerar novo PIX" })).toHaveCount(0);
  });

  test("PIX vencido some da tela e oferece gerar outro", async ({ page }) => {
    await logado(page);
    let faturas = [fatura({ pixExpiraEm: new Date(Date.now() - 60_000).toISOString() })];
    const chamadas = await mockApi(page, {
      "GET /me": { body: me() },
      "GET /assinatura": () => ({ body: status(faturas) }),
      "POST /assinatura/pix": () => {
        faturas = [fatura({ id: 6, pixCopiaCola: "00020101-codigo-novo" })];
        return { body: faturas[0] };
      },
    });
    await page.goto("/assinatura");
    await expect(page.getByText("Este PIX expirou")).toBeVisible();
    await expect(page.getByText("00020101-codigo-pix")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Já paguei, verificar" })).toBeVisible();
    await semRolagemLateral(page);

    await page.getByRole("button", { name: "Gerar novo PIX" }).click();
    await expect(page.getByText("00020101-codigo-novo")).toBeVisible();
    expect(chamadas).toContain("POST /assinatura/pix");
  });
});
