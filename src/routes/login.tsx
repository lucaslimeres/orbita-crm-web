import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/pages/auth/LoginPage";
import { destinoSeguro } from "@/lib/redirect";

type LoginSearch = { redirect?: string };

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const redirect = destinoSeguro(search.redirect);
    return redirect ? { redirect } : {};
  },
  component: LoginPage,
});
