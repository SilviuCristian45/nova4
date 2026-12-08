"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { AuthShell } from "@/app/components/auth-shell";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Button, Field, Input, Message } from "@/app/components/ui";
import { loginUser } from "./action";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleAction(formData: FormData) {
    setIsPending(true);
    setError(null);

    const result = await loginUser(formData);

    if (result?.error) {
      setError(result.error);
      setIsPending(false);
    } else {
      router.push(safeNextPath(searchParams.get("next")));
    }
  }

  return (
    <AuthShell
      mode="login"
      eyebrowRo="RepLog OS · Acces cont"
      eyebrowEn="RepLog OS · Account access"
      titleRo="Bine ai revenit"
      titleEn="Welcome back"
      subtitleRo="Introdu e-mailul și parola pentru a intra în dashboard."
      subtitleEn="Enter your email and password to open your dashboard."
    >
      <form action={handleAction} className="flex flex-col gap-4">
        <Field label={<Text ro="E-mail" en="Email" />} htmlFor="email">
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            />
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@example.com"
              className="pl-10"
            />
          </div>
        </Field>

        <Field label={<Text ro="Parolă" en="Password" />} htmlFor="password">
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            />
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className="pr-11 pl-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t("Ascunde parola", "Hide password") : t("Arată parola", "Show password")}
              className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted transition-colors hover:bg-control hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>

        {error && <Message>{error}</Message>}

        <Button type="submit" large busy={isPending} className="mt-1 w-full">
          {isPending ? (
            <Text ro="Se autentifică..." en="Signing in..." />
          ) : (
            <>
              <Text ro="Autentificare" en="Sign in" />
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>

        <p className="pt-1 text-center text-[13px] text-muted">
          <Text ro="Nu ai încă un cont?" en="Don't have an account yet?" />{" "}
          <Link href="/register" className="font-semibold text-lime-text transition-opacity hover:opacity-80">
            <Text ro="Creează unul gratuit" en="Create one free" />
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
