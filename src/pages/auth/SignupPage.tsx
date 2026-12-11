import { useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { authApi } from "@/api/auth";
import { ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ArrowLeft, Check, X } from "lucide-react";
import { isCpfValido, mascararCpf } from "@/lib/cpf";
import { isCnpjValido, limparCnpj, mascararCnpj } from "@/lib/cnpj";
import { isTelefoneValido, mascararTelefone, soDigitosTelefone } from "@/lib/telefone";
import logo from "@/assets/orbita-lockup-branco.svg";

const PLANOS = [
  { id: "free" as const, nome: "Free", preco: "Grátis", descricao: "1 usuário · 1 projeto" },
  { id: "pro" as const, nome: "PRO", preco: "R$ 97/mês", descricao: "Usuários e projetos ilimitados" },
];

export function SignupPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [loading, setLoading] = useState(false);
  const search = useSearch({ from: "/cadastro" });
  const [plano, setPlano] = useState<"free" | "pro">(search.plano ?? "free");
  const [form, setForm] = useState({
    razaoSocial: "",
    nomeFantasia: "",
    cnpj: "",
    empresaEmail: "",
    nome: "",
    cpf: "",
    telefone: "",
    email: "",
    senha: "",
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.cnpj && !isCnpjValido(form.cnpj)) {
      toast.error(
        limparCnpj(form.cnpj).length < 14
          ? "CNPJ incompleto — são 14 caracteres (00.000.000/0000-00)."
          : "CNPJ inválido. Confira os caracteres digitados.",
      );
      return;
    }
    if (!isCpfValido(form.cpf)) {
      toast.error("CPF inválido. Confira os números digitados.");
      return;
    }
    if (!soDigitosTelefone(form.telefone)) {
      toast.error("Informe seu telefone com DDD.");
      return;
    }
    if (!isTelefoneValido(form.telefone)) {
      toast.error("Telefone inválido — informe DDD + número.");
      return;
    }
    setLoading(true);
    try {
      const result = await authApi.signup({
        empresa: {
          razaoSocial: form.razaoSocial,
          nomeFantasia: form.nomeFantasia,
          cnpj: form.cnpj || null,
          email: form.empresaEmail,
        },
        responsavel: {
          nome: form.nome,
          cpf: form.cpf,
          telefone: soDigitosTelefone(form.telefone),
          email: form.email,
          senha: form.senha,
        },
        plano,
      });
      setSession({
        usuario: result.usuario,
        empresa: result.empresa,
        assinatura: { plano: result.plano, status: result.plano === "pro" ? "sem_assinatura" : "ativa", bloqueada: false },
        accessToken: result.accessToken,
      });
      toast.success("Empresa criada com sucesso! Enviamos um código de verificação para o seu e-mail.");
      navigate({ to: "/verificar-email" });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível criar a conta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b1220] px-4 py-10">
      <div className="w-full max-w-md">
        <Link
          to="/"
          hash="precos"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-[#9aa0b0] transition-colors hover:text-white"
        >
          <ArrowLeft className="size-4" />
          Voltar para a página inicial
        </Link>

        <img src={logo} alt="Órbita" className="mx-auto mb-8 h-7 w-auto" />

        <form onSubmit={handleSubmit} className="flex flex-col gap-5 rounded-lg border border-[#1e2740] bg-[#12192b] p-6">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium tracking-[0.12em] text-[#9aa0b0] uppercase">Escolha seu plano</p>
              {/* Fecha o cadastro e volta pra seção de preços da landing, onde ficam os recursos de cada plano. */}
              <Link
                to="/"
                hash="precos"
                aria-label="Fechar e voltar para a página inicial"
                title="Fechar e voltar para a página inicial"
                className="-m-1 rounded-md p-1 text-[#9aa0b0] transition-colors hover:bg-[#1e2740] hover:text-white"
              >
                <X className="size-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {PLANOS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlano(p.id)}
                  className={cn(
                    "flex flex-col gap-1 rounded-md border p-3 text-left transition-colors",
                    plano === p.id ? "border-[#8b77ff] bg-[#8b77ff]/10" : "border-[#1e2740] hover:border-[#2a3550]",
                  )}
                >
                  <span className="flex items-center justify-between text-sm font-semibold text-white">
                    {p.nome}
                    {plano === p.id && <Check className="size-4 text-[#8b77ff]" />}
                  </span>
                  <span className="text-sm font-medium text-[#8b77ff]">{p.preco}</span>
                  <span className="text-xs text-[#9aa0b0]">{p.descricao}</span>
                </button>
              ))}
            </div>
            {plano === "pro" && (
              <p className="text-xs text-[#9aa0b0]">
                Depois de criar a conta, você vai para a tela de assinatura para concluir o pagamento (cartão ou PIX).
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-[#1e2740] pt-4">
            <p className="text-xs font-medium tracking-[0.12em] text-[#9aa0b0] uppercase">Empresa</p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="razaoSocial">Razão social</Label>
              <Input id="razaoSocial" required value={form.razaoSocial} onChange={(e) => set("razaoSocial", e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nomeFantasia">Nome fantasia</Label>
              <Input id="nomeFantasia" required value={form.nomeFantasia} onChange={(e) => set("nomeFantasia", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cnpj">CNPJ (opcional)</Label>
                <Input
                  id="cnpj"
                  placeholder="00.000.000/0000-00"
                  autoCapitalize="characters"
                  value={form.cnpj}
                  onChange={(e) => set("cnpj", mascararCnpj(e.target.value))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="empresaEmail">E-mail da empresa</Label>
                <Input id="empresaEmail" type="email" required value={form.empresaEmail} onChange={(e) => set("empresaEmail", e.target.value)} />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#1e2740] pt-4">
            <p className="text-xs font-medium tracking-[0.12em] text-[#9aa0b0] uppercase">Responsável (você)</p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nome">Nome completo</Label>
              <Input id="nome" required value={form.nome} onChange={(e) => set("nome", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cpf">CPF</Label>
                <Input
                  id="cpf"
                  required
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  value={form.cpf}
                  onChange={(e) => set("cpf", mascararCpf(e.target.value))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="telefone">Telefone</Label>
              <Input
                id="telefone"
                type="tel"
                required
                inputMode="numeric"
                autoComplete="tel"
                placeholder="(00) 00000-0000"
                value={form.telefone}
                onChange={(e) => set("telefone", mascararTelefone(e.target.value))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="senha">Senha</Label>
              <Input id="senha" type="password" required minLength={8} value={form.senha} onChange={(e) => set("senha", e.target.value)} />
            </div>
          </div>

          <Button type="submit" disabled={loading}>
            {loading ? "Criando..." : "Criar empresa"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-[#9aa0b0]">
          Já tem conta?{" "}
          <Link to="/login" className="text-[#8b77ff] hover:underline">
            Entrar
          </Link>
        </p>
      </div>
    </div>
  );
}
