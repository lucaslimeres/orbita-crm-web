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

  test("pagar o PRO vencido libera o menu na hora, sem recarregar a página", async ({ page }) => {
    await logado(page);
    let pago = false;
    const vencida = { ...assinatura, status: "atrasada", formaPagamento: "pix", proximaCobranca: "2026-12-01" };
    await mockApi(page, {
      "GET /me": () => ({ body: me({ assinatura: { plano: "pro", status: pago ? "ativa" : "atrasada", bloqueada: !pago } }) }),
      "GET /assinatura": () => ({
        body: { ...status(pago ? [fatura({ status: "paga" })] : [fatura()]), assinatura: { ...vencida, status: pago ? "ativa" : "atrasada" }, planoEfetivo: "pro", bloqueada: !pago },
      }),
      "POST /assinatura/faturas/5/verificar": () => {
        pago = true;
        return { body: fatura({ status: "paga" }) };
      },
      "GET /projetos": { body: [] },
      "GET /projetos/resumo-financeiro": { body: [] },
    });
    await page.goto("/assinatura");
    await page.getByRole("button", { name: "Já paguei, verificar" }).click();
    await expect(page.getByText("Pagamento confirmado!")).toBeVisible();

    await page.getByRole("link", { name: "Projetos" }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/projetos$/);
  });

  test("cartão em falha: paga o mês por PIX e o cartão continua", async ({ page }) => {
    await logado(page);
    let gerou = false;
    const noCartao = { ...assinatura, status: "ativa", formaPagamento: "cartao", cartaoFinal: "1234", cartaoBandeira: "visa", proximaCobranca: "2027-01-16", tentativasFalhaCartao: 1 };
    await mockApi(page, {
      "GET /me": { body: me({ assinatura: { plano: "pro", status: "ativa", bloqueada: false } }) },
      "GET /assinatura": () => ({ body: { ...status(gerou ? [fatura()] : []), assinatura: noCartao, planoEfetivo: "pro" } }),
      "POST /assinatura/pix": () => {
        gerou = true;
        return { body: fatura() };
      },
    });
    await page.goto("/assinatura");
    await semRolagemLateral(page);
    await expect(page.getByText("tentativa 1 de 3")).toBeVisible();

    await page.getByRole("button", { name: "Pagar com PIX" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Pagar esta mensalidade com PIX")).toBeVisible();
    await expect(dialog.getByText(/continua no cartão •••• 1234/)).toBeVisible();
    // Cupom novo não entra aqui (só ao assinar ou regularizar).
    await expect(dialog.getByLabel("Cupom de desconto (opcional)")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Gerar PIX" }).click();

    await expect(page.getByText("00020101-codigo-pix")).toBeVisible();
  });

  test("cartão em dia não oferece pagar com PIX", async ({ page }) => {
    await logado(page);
    const emDia = { ...assinatura, status: "ativa", formaPagamento: "cartao", cartaoFinal: "1234", proximaCobranca: "2027-01-16", tentativasFalhaCartao: 0 };
    await mockApi(page, {
      "GET /me": { body: me({ assinatura: { plano: "pro", status: "ativa", bloqueada: false } }) },
      "GET /assinatura": { body: { ...status([]), assinatura: emDia, planoEfetivo: "pro" } },
    });
    await page.goto("/assinatura");
    await expect(page.getByRole("button", { name: "Trocar cartão" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pagar com PIX" })).toHaveCount(0);
  });
});
