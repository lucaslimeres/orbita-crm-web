import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { projetosApi, type CreateProjetoRequest, type ProjetoTipo } from "@/api/projetos";
import { usuariosApi } from "@/api/usuarios";
import { assinaturaApi } from "@/api/assinatura";
import { authApi } from "@/api/auth";
import { ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { isCnpjValido, limparCnpj, mascararCnpj, textoCnpjProjeto } from "@/lib/cnpj";
import { formatDateOnly, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProjetoLogo } from "@/components/projetos/ProjetoLogo";
import { erroArquivoLogo } from "@/lib/logo";
import { Plus } from "lucide-react";

const TIPOS: { value: ProjetoTipo; label: string }[] = [
  { value: "landing_page", label: "Landing Page" },
  { value: "site", label: "Site" },
  { value: "aplicativo", label: "Aplicativo" },
  { value: "api", label: "API" },
  { value: "banco_de_dados", label: "Banco de Dados" },
  { value: "sistema", label: "Sistema" },
  { value: "outro", label: "Outro" },
];

const STATUS_LABEL: Record<string, string> = {
  em_desenvolvimento: "Em desenvolvimento",
  em_producao: "Em produção",
  pausado: "Pausado",
  encerrado: "Encerrado",
};

export function ProjetosPage() {
  const queryClient = useQueryClient();
  const usuario = useAuthStore((s) => s.usuario);
  const [showForm, setShowForm] = useState(false);
  const formVazio = () => ({
    nome: "",
    descricao: "",
    cnpj: "",
    dataInicio: new Date().toISOString().slice(0, 10),
    tipos: [] as ProjetoTipo[],
    responsavelUsuarioId: usuario?.id ?? "",
  });
  // Logo escolhido no cadastro: enviado logo depois de o projeto ser criado (precisa do id).
  const [logo, setLogo] = useState<File | null>(null);
  const [form, setForm] = useState<Omit<CreateProjetoRequest, "tipos" | "responsavelUsuarioId"> & { tipos: ProjetoTipo[]; responsavelUsuarioId: string }>(formVazio);

  const { data: projetos = [], isLoading } = useQuery({ queryKey: ["projetos"], queryFn: () => projetosApi.list() });
  const { data: usuarios = [] } = useQuery({ queryKey: ["usuarios"], queryFn: () => usuariosApi.list() });
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => authApi.me(), staleTime: 30_000 });
  const podeGerenciar = !!me?.permissoes.includes("projetos.manage");
  // Visão consolidada (status + receita recorrente + margem por projeto) — só com permissão de
  // ver o financeiro dos projetos; os números vêm calculados da API.
  const podeVerFinanceiro = !!me?.permissoes.includes("projetos.financeiro.view");
  const { data: resumo = [] } = useQuery({
    queryKey: ["projetos", "resumo-financeiro"],
    queryFn: () => projetosApi.resumoFinanceiro(),
    enabled: podeVerFinanceiro,
  });
  const resumoPorProjeto = new Map(resumo.map((r) => [r.projetoId, r]));
  const empresa = useAuthStore((s) => s.empresa);
  const nomeEmpresa = me?.empresa.nomeFantasia || me?.empresa.razaoSocial || empresa?.nomeFantasia || empresa?.razaoSocial || "mãe";
  const temCongelados = projetos.some((p) => p.congelado);

  const manterAtivoMutation = useMutation({
    mutationFn: (id: number) => projetosApi.manterAtivo(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
      toast.success("Pronto! Este é o projeto ativo do plano Free.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Não foi possível trocar o projeto ativo."),
  });
  const { data: assinaturaData } = useQuery({ queryKey: ["assinatura"], queryFn: () => assinaturaApi.status() });

  const limiteProjetos = assinaturaData?.limites.projetos;
  const limiteAtingido = limiteProjetos?.maximo != null && limiteProjetos.atual >= limiteProjetos.maximo;

  const createMutation = useMutation({
    mutationFn: async (data: CreateProjetoRequest) => {
      const projeto = await projetosApi.create(data);
      if (logo) {
        try {
          await projetosApi.uploadLogo(projeto.id, logo);
        } catch (error) {
          // O projeto foi criado; só o logo falhou — dá para enviar de novo na página dele.
          toast.error(`Projeto criado, mas o logo não foi enviado: ${error instanceof ApiError ? error.message : "tente de novo na página do projeto."}`);
        }
      }
      return projeto;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
      // O contador "Plano Free · x/1" e o bloqueio vêm de GET /assinatura — sem isso, a tela
      // só via o limite atingido depois de recarregar ou trocar de aba.
      queryClient.invalidateQueries({ queryKey: ["assinatura"] });
      setShowForm(false);
      setForm(formVazio());
      setLogo(null);
      toast.success("Projeto criado.");
    },
    onError: (error) => {
      // Recusa por limite (ex.: criado em outra aba) — atualiza o contador para a tela bloquear.
      queryClient.invalidateQueries({ queryKey: ["assinatura"] });
      toast.error(error instanceof ApiError ? error.message : "Não foi possível criar o projeto.");
    },
  });

  function toggleTipo(tipo: ProjetoTipo) {
    setForm((f) => ({ ...f, tipos: f.tipos.includes(tipo) ? f.tipos.filter((t) => t !== tipo) : [...f.tipos, tipo] }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.tipos.length === 0) return toast.error("Selecione ao menos um tipo de entrega.");
    if (!form.responsavelUsuarioId) return toast.error("Selecione um responsável.");
    if (form.cnpj && !isCnpjValido(form.cnpj)) {
      return toast.error(
        limparCnpj(form.cnpj).length < 14
          ? "CNPJ incompleto — são 14 caracteres (00.000.000/0000-00)."
          : "CNPJ inválido. Confira os caracteres digitados.",
      );
    }
    createMutation.mutate({ ...form, cnpj: form.cnpj || null });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Projetos</h1>
          <p className="text-sm text-muted-foreground">Todos os produtos e projetos da empresa.</p>
        </div>
        <div className="flex items-center gap-2">
          {limiteProjetos?.maximo != null && (
            <Badge variant={limiteAtingido ? "warning" : "outline"}>
              Plano Free · {limiteProjetos.atual}/{limiteProjetos.maximo} projeto{limiteProjetos.maximo > 1 ? "s" : ""}
            </Badge>
          )}
          {limiteAtingido ? (
            <Button asChild>
              <Link to="/assinatura">Fazer upgrade para o PRO</Link>
            </Button>
          ) : (
            <Button onClick={() => setShowForm((v) => !v)}>
              <Plus className="size-4" /> Novo projeto
            </Button>
          )}
        </div>
      </div>

      {temCongelados && (
        <Card className="border-warning/30 bg-warning/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <p className="text-sm text-warning">
              A conta está no plano Free, que permite 1 projeto ativo. Os projetos marcados como <strong>Congelado</strong> ficam só para consulta até você
              reativar o PRO{podeGerenciar ? " — ou escolha qual projeto continua ativo." : "."} Nada foi apagado.
            </p>
            <Button asChild size="sm">
              <Link to="/assinatura">Reativar o PRO</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {showForm && !limiteAtingido && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label>Nome</Label>
                  <Input required value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Responsável</Label>
                  <Select value={form.responsavelUsuarioId} onChange={(e) => setForm((f) => ({ ...f, responsavelUsuarioId: e.target.value }))}>
                    <option value="">Selecione</option>
                    {usuarios.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nome}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>CNPJ (opcional — projeto autoral não precisa)</Label>
                  <Input
                    placeholder="00.000.000/0000-00"
                    autoCapitalize="characters"
                    value={form.cnpj ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, cnpj: mascararCnpj(e.target.value) }))}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="projeto-logo">Logo (opcional — PNG, JPG ou WebP até 1 MB)</Label>
                  <Input
                    id="projeto-logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const arquivo = e.target.files?.[0] ?? null;
                      const erro = arquivo && erroArquivoLogo(arquivo);
                      if (erro) {
                        toast.error(erro);
                        e.target.value = "";
                        return setLogo(null);
                      }
                      setLogo(arquivo);
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Data de início</Label>
                  <Input type="date" value={form.dataInicio} onChange={(e) => setForm((f) => ({ ...f, dataInicio: e.target.value }))} />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Descrição</Label>
                <Input value={form.descricao ?? ""} onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Tipos de entrega</Label>
                <div className="flex flex-wrap gap-2">
                  {TIPOS.map((t) => (
                    <button
                      type="button"
                      key={t.value}
                      onClick={() => toggleTipo(t.value)}
                      className={
                        form.tipos.includes(t.value)
                          ? "rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                          : "rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground"
                      }
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Button type="submit" disabled={createMutation.isPending}>
                  Criar projeto
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
        {!isLoading && projetos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum projeto cadastrado ainda.</p>}
        {projetos.map((projeto) => (
          <Link key={projeto.id} to="/projetos/$projetoId" params={{ projetoId: String(projeto.id) }}>
            <Card className="h-full transition-colors hover:border-primary">
              <CardContent className="flex flex-col gap-3 pt-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProjetoLogo nome={projeto.nome} logoUrl={projeto.logoUrl} />
                    <h3 className="font-semibold">{projeto.nome}</h3>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {projeto.congelado && <Badge variant="warning">Congelado</Badge>}
                    <Badge variant="outline">{STATUS_LABEL[projeto.status]}</Badge>
                  </div>
                </div>
                {projeto.descricao && <p className="line-clamp-2 text-sm text-muted-foreground">{projeto.descricao}</p>}
                {resumoPorProjeto.has(projeto.id) && (
                  <div className="grid grid-cols-2 gap-2 rounded-md border border-border px-3 py-2">
                    <div className="flex flex-col">
                      <span className="text-xs text-muted-foreground">Receita recorrente</span>
                      <span className="font-numeric text-sm font-medium text-positive">
                        {formatMoney(resumoPorProjeto.get(projeto.id)!.receitaRecorrenteAtivaCentavos)}/mês
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs text-muted-foreground">Margem</span>
                      <span className={cn("font-numeric text-sm font-medium", resumoPorProjeto.get(projeto.id)!.margemCentavos < 0 && "text-negative")}>
                        {formatMoney(resumoPorProjeto.get(projeto.id)!.margemCentavos)}
                      </span>
                    </div>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">Início: {formatDateOnly(projeto.dataInicio)}</p>
                <p className="text-xs text-muted-foreground">{textoCnpjProjeto(projeto.cnpj, nomeEmpresa)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {projeto.tipos.map((tipo) => (
                    <Badge key={tipo} variant="default">
                      {TIPOS.find((t) => t.value === tipo)?.label}
                    </Badge>
                  ))}
                </div>
                {projeto.congelado && podeGerenciar && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="self-start"
                    disabled={manterAtivoMutation.isPending}
                    onClick={(e) => {
                      // O card inteiro é um link para o projeto.
                      e.preventDefault();
                      e.stopPropagation();
                      if (window.confirm(`Manter "${projeto.nome}" como o projeto ativo? O projeto ativo atual passa a ficar congelado.`)) {
                        manterAtivoMutation.mutate(projeto.id);
                      }
                    }}
                  >
                    Manter este ativo
                  </Button>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
