"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/app/components/auth-shell";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Button, Field, IconButton, Input, Message } from "@/app/components/ui";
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
      eyebrowRo="ACCES CONT"
      eyebrowEn="ACCOUNT ACCESS"
      titleRo="Autentificare"
      titleEn="Sign in"
      subtitleRo="Introdu e-mailul și parola pentru a continua."
      subtitleEn="Enter your email and password to continue."
    >
      <form action={handleAction} className="flex flex-col gap-4">
        <Field label={<Text ro="E-MAIL" en="EMAIL" />} htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            tall
            required
            autoComplete="email"
            placeholder="name@example.com"
          />
        </Field>

        <Field label={<Text ro="PAROLĂ" en="PASSWORD" />} htmlFor="password">
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              tall
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className="pr-12"
            />
            <div className="absolute top-1/2 right-2 -translate-y-1/2">
              <IconButton
                size="sm"
                variant="ghost"
                icon={showPassword ? EyeOff : Eye}
                label={showPassword ? t("Ascunde parola", "Hide password") : t("Arată parola", "Show password")}
                onClick={() => setShowPassword((prev) => !prev)}
              />
            </div>
          </div>
        </Field>

        {error && <Message tone="red">{error}</Message>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={isPending}
          iconRight={isPending ? undefined : ArrowRight}
          className="mt-2"
        >
          {isPending ? <Text ro="Se autentifică..." en="Signing in..." /> : <Text ro="Autentificare" en="Sign in" />}
        </Button>

        <p className="type-body-s pt-2 text-center text-text-2">
          <Text ro="Nu ai încă un cont?" en="Don't have an account yet?" />{" "}
          <Link href="/register" className="font-medium text-accent-text transition-opacity dur-fast hover:opacity-80">
            <Text ro="Creează cont" en="Create account" />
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
