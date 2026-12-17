import { createFileRoute, redirect, Outlet } from "@tanstack/react-router";
import { getStoredAccessToken } from "@/lib/auth";
import { AppLayout } from "@/components/layout/AppLayout";
import { ThemeProvider } from "@/components/theme-provider";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ location }) => {
    if (!getStoredAccessToken()) {
      // Link aberto sem sessão (ex.: "Ir para Assinatura" do e-mail): depois do login, volta para ele.
      throw redirect({ to: "/login", search: location.href === "/" ? {} : { redirect: location.href } });
    }
  },
  component: AuthenticatedRoot,
});

function AuthenticatedRoot() {
  return (
    <ThemeProvider>
      <AppLayout>
        <Outlet />
      </AppLayout>
    </ThemeProvider>
  );
}
