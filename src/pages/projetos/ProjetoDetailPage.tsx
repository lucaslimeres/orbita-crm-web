import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { toast } from "sonner";
import { ImageUp, Pencil, Trash2 } from "lucide-react";
import { GastosSection } from "@/pages/financeiro/GastosSection";
import { ReceitasSection } from "./ReceitasSection";
import { authApi } from "@/api/auth";
import { projetosApi, type Projeto, type ProjetoStatus } from "@/api/projetos";
import { textoCnpjProjeto } from "@/lib/cnpj";
import { ProjetoLogo } from "@/components/projetos/ProjetoLogo";
import { erroArquivoLogo } from "@/lib/logo";
import { ApiError } from "@/lib/api";
import { formatDateOnly, formatMoney } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const STATUS: { value: ProjetoStatus; label: string }[] = [
  { value: "em_desenvolvimento", label: "Em desenvolvimento" },
  { value: "em_producao", label: "Em produção" },
  { value: "pausado", label: "Pausado" },
  { value: "encerrado", label: "Encerrado" },
];

/** Mesmo padrão de abas do Financeiro (Gastos / Aportes / Retiradas). */
const TABS = [
  { key: "receitas", label: "Receitas" },
  { key: "gastos", label: "Gastos" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export function ProjetoDetailPage() {
  const { projetoId } = useParams({ from: "/_authenticated/projetos/$projetoId" });
  const id = Number(projetoId);
  const [tab, setTab] = useState<TabKey>("receitas");
  const [editando, setEditando] = useState(false);

  const { data: projeto } = useQuery({ queryKey: ["projetos", id], queryFn: () => projetosApi.get(id) });
  const { data: dashboard } = useQuery({ queryKey: ["projetos", id, "dashboard"], queryFn: () => projetosApi.dashboard(id) });
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => authApi.me(), staleTime: 30_000 });
  // Cosmético — a API confere `projetos.manage` de qualquer jeito.
  const podeGerenciar = !!me?.permissoes.includes("projetos.manage");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logoInput = useRef<HTMLInputElement>(null);
  const logoMutation = useMutation({
    mutationFn: (arquivo: File | null) => (arquivo ? projetosApi.uploadLogo(id, arquivo) : projetosApi.removerLogo(id)),
    onSuccess: (_, arquivo) => {
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
      toast.success(arquivo ? "Logo atualizado." : "Logo removido.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Não foi possível atualizar o logo."),
  });
  const excluirMutation = useMutation({
    mutationFn: () => projetosApi.remove(id),
    onSuccess: () => {
      toast.success("Projeto excluído.");
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
      navigate({ to: "/projetos" });
    },
    // Com receitas ou gastos, a API recusa e explica que dá para encerrar o projeto.
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Não foi possível excluir o projeto."),
  });

  if (!projeto) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
        <ProjetoLogo nome={projeto.nome} logoUrl={projeto.logoUrl} className="size-14" />
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">{projeto.nome}</h1>
            <Badge variant="outline">{STATUS.find((s) => s.value === projeto.status)?.label}</Badge>
          </div>
          {projeto.descricao && <p className="text-sm text-muted-foreground">{projeto.descricao}</p>}
          <p className="text-sm text-muted-foreground">Início: {formatDateOnly(projeto.dataInicio)}</p>
          <p className="text-sm text-muted-foreground">{textoCnpjProjeto(projeto.cnpj, me?.empresa.nomeFantasia || me?.empresa.razaoSocial || "mãe")}</p>
        </div>
        </div>
        {podeGerenciar && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditando(true)}>
              <Pencil className="size-4" />
              Editar projeto
            </Button>
            <input
              ref={logoInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              aria-label="Arquivo do logo"
              onChange={(e) => {
                const arquivo = e.target.files?.[0];
                e.target.value = "";
                if (!arquivo) return;
                const erro = erroArquivoLogo(arquivo);
                if (erro) return void toast.error(erro);
                logoMutation.mutate(arquivo);
              }}
            />
            <Button variant="secondary" disabled={logoMutation.isPending} onClick={() => logoInput.current?.click()}>
              <ImageUp className="size-4" />
              {projeto.logoUrl ? "Trocar logo" : "Enviar logo"}
            </Button>
            {projeto.logoUrl && (
              <Button variant="secondary" disabled={logoMutation.isPending} onClick={() => logoMutation.mutate(null)}>
                Remover logo
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={excluirMutation.isPending}
              onClick={() => {
                if (window.confirm(`Excluir o projeto "${projeto.nome}"? Essa ação não pode ser desfeita.`)) excluirMutation.mutate();
              }}
            >
              <Trash2 className="size-4" />
              Excluir projeto
            </Button>
          </div>
        )}
      </div>

      {projeto.status === "encerrado" && (
        <Card className="border-border bg-muted/40">
          <CardContent className="pt-5 text-sm text-muted-foreground">
            <strong className="text-foreground">Projeto encerrado.</strong> Fica só para consulta: receitas e gastos não podem ser lançados,
            alterados nem excluídos. Para lançar de novo, reabra o projeto em "Editar projeto" (status).
          </CardContent>
        </Card>
      )}

      {projeto.congelado && (
        <Card className="border-warning/30 bg-warning/10">
          <CardContent className="pt-5 text-sm text-warning">
            <strong>Projeto congelado.</strong> A conta está no plano Free, que permite 1 projeto ativo: este fica só para consulta (não aceita
            novas receitas, gastos nem edições) até ser escolhido como o projeto ativo, na tela de Projetos, ou até o PRO ser reativado. Nada foi
            apagado.
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <CardDescription>Receita total</CardDescription>
            <CardTitle className="mt-1 font-numeric text-2xl text-positive">{formatMoney(dashboard?.receitaTotalCentavos ?? 0)}</CardTitle>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <CardDescription>Gasto total</CardDescription>
            <CardTitle className="mt-1 font-numeric text-2xl text-negative">{formatMoney(dashboard?.gastoTotalCentavos ?? 0)}</CardTitle>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <CardDescription>Margem</CardDescription>
            <CardTitle className={cn("mt-1 font-numeric text-2xl", (dashboard?.margemCentavos ?? 0) < 0 && "text-negative")}>
              {formatMoney(dashboard?.margemCentavos ?? 0)}
            </CardTitle>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn("px-3 py-2 text-sm font-medium text-muted-foreground transition-colors", tab === t.key && "border-b-2 border-primary text-foreground")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "receitas" && <ReceitasSection projetoId={id} />}
      {tab === "gastos" && <GastosSection projetoId={id} />}

      <EditarProjetoDialog projeto={projeto} open={editando} onOpenChange={setEditando} />
    </div>
  );
}

/** Editar nome, descrição e status do projeto (PATCH /projetos/:id — permissão `projetos.manage`). */
function EditarProjetoDialog({ projeto, open, onOpenChange }: { projeto: Projeto; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar projeto</DialogTitle>
          <DialogDescription>Nome, descrição e status. Projeto encerrado não conta no limite de projetos ativos do plano Free.</DialogDescription>
        </DialogHeader>
        {/* `key` recria o formulário com os dados atuais a cada abertura. */}
        {open && <FormProjeto key={`${projeto.id}-${projeto.nome}-${projeto.status}`} projeto={projeto} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function FormProjeto({ projeto, onClose }: { projeto: Projeto; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(projeto.nome);
  const [descricao, setDescricao] = useState(projeto.descricao ?? "");
  const [status, setStatus] = useState<ProjetoStatus>(projeto.status);

  const mutation = useMutation({
    mutationFn: () => projetosApi.update(projeto.id, { nome: nome.trim(), descricao: descricao.trim() || null, status }),
    onSuccess: (atualizado) => {
      queryClient.setQueryData(["projetos", projeto.id], atualizado);
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
      // Status muda o contador de projetos ativos (limite do Free) e a margem no Dashboard.
      queryClient.invalidateQueries({ queryKey: ["assinatura"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Projeto atualizado.");
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Não foi possível atualizar o projeto."),
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (nome.trim().length < 2) return toast.error("O nome deve ter pelo menos 2 caracteres.");
        mutation.mutate();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="projeto-nome">Nome</Label>
        <Input id="projeto-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="projeto-descricao">Descrição</Label>
        <Input id="projeto-descricao" placeholder="Opcional" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="projeto-status">Status</Label>
        <Select id="projeto-status" value={status} onChange={(e) => setStatus(e.target.value as ProjetoStatus)}>
          {STATUS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
