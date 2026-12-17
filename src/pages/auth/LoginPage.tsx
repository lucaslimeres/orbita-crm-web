import { useEffect, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { authApi } from "@/api/auth";
import { ApiError, AVISO_LOGIN_KEY } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { destinoSeguro } from "@/lib/redirect";
import logo from "@/assets/orbita-lockup-branco.svg";

export function LoginPage() {
  const navigate = useNavigate();
  // Confere de novo aqui: o router entrega a query original mesmo quando `validateSearch` a descarta.
  const redirect = destinoSeguro(useSearch({ from: "/login" }).redirect);
  const setSession = useAuthStore((s) => s.setSession);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);

  // Ex.: "Seu acesso foi desativado…", quando a sessão é encerrada pela API (ver lib/api.ts).
  useEffect(() => {
    try {
      const aviso = sessionStorage.getItem(AVISO_LOGIN_KEY);
      if (aviso) {
        sessionStorage.removeItem(AVISO_LOGIN_KEY);
        toast.error(aviso);
      }
    } catch {
      // sessionStorage indisponível
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { usuario, accessToken } = await authApi.login(email, senha);
      setSession({ usuario, accessToken });
      // E-mail ainda não confirmado: o sistema fica bloqueado até digitar o código.
      if (!usuario.emailVerificadoEm) navigate({ to: "/verificar-email" });
      // Veio de um link (ex.: e-mail de falha no cartão → Assinatura): volta para ele.
      else if (redirect) navigate({ href: redirect });
      else navigate({ to: "/dashboard" });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível entrar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b1220] px-4">
      <div className="w-full max-w-sm">
        <img src={logo} alt="Órbita" className="mx-auto mb-8 h-7 w-auto" />

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-lg border border-[#1e2740] bg-[#12192b] p-6">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="senha">Senha</Label>
              <Link to="/esqueci-senha" className="text-xs text-[#8b77ff] hover:underline">
                Esqueci minha senha
              </Link>
            </div>
            <Input id="senha" type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" />
          </div>
          <Button type="submit" disabled={loading} className="mt-2">
            {loading ? "Entrando..." : "Entrar"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-[#9aa0b0]">
          Ainda não tem conta?{" "}
          <Link to="/cadastro" className="text-[#8b77ff] hover:underline">
            Criar empresa
          </Link>
        </p>
      </div>
    </div>
  );
}
