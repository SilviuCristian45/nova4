"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { AuthShell } from "@/app/components/auth-shell";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Button, Field, Input, Message, Segmented } from "@/app/components/ui";
import type { UserRole } from "@/lib/coach/types";
import { registerUser } from "./actions";

export function RegisterForm({ allowCoachSignup }: { allowCoachSignup: boolean }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [role, setRole] = useState<UserRole>("client");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleAction(formData: FormData) {
    setIsPending(true);
    setError(null);
    setInfo(null);

    const result = await registerUser(formData);

    if (result?.error) {
      setError(result.error);
      setIsPending(false);
    } else if (result?.info) {
      setInfo(result.info);
      setIsPending(false);
    } else {
      router.push(result?.role === "coach" ? "/coach" : "/");
    }
  }

  return (
    <AuthShell
      mode="register"
      eyebrowRo="RepLog OS · Cont nou"
      eyebrowEn="RepLog OS · New account"
      titleRo="Creează-ți contul"
      titleEn="Create your account"
      subtitleRo="Antrenamente, nutriție, poze criptate și coaching într-un singur loc."
      subtitleEn="Training, nutrition, encrypted progress photos, and coaching in one place."
    >
      <form action={handleAction} className="flex flex-col gap-4">
        {allowCoachSignup && (
          <div className="flex flex-col gap-1.5">
            <span className="pl-0.5 text-[12.5px] font-medium text-muted">
              <Text ro="Tip cont" en="Account type" />
            </span>
            <input type="hidden" name="role" value={role} />
            <Segmented
              inCard
              label={t("Tip cont", "Account type")}
              value={role}
              onChange={setRole}
              options={[
                { value: "client", label: t("Client", "Client") },
                { value: "coach", label: t("Antrenor", "Coach") },
              ]}
            />
          </div>
        )}

        {allowCoachSignup && role === "coach" && (
          <Field label={<Text ro="Nume afișat (antrenor)" en="Display name (coach)" />} htmlFor="displayName">
            <div className="relative">
              <User
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
              />
              <Input
                id="displayName"
                name="displayName"
                type="text"
                maxLength={80}
                placeholder={t("ex. Alex Popescu", "e.g. Alex Smith")}
                className="pl-10"
              />
            </div>
          </Field>
        )}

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

        <Field
          label={<Text ro="Parolă" en="Password" />}
          htmlFor="password"
        >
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
              minLength={6}
              autoComplete="new-password"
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
          <p className="pl-0.5 text-[11.5px] text-muted">
            <Text ro="Minim 6 caractere" en="At least 6 characters" />
          </p>
        </Field>

        {error && <Message>{error}</Message>}
        {info && <Message tone="lime">{info}</Message>}

        <Button type="submit" large busy={isPending} className="mt-1 w-full">
          {isPending ? (
            <Text ro="Se creează contul..." en="Creating account..." />
          ) : (
            <>
              <Text ro="Creează cont gratuit" en="Create free account" />
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>

        <p className="pt-1 text-center text-[13px] text-muted">
          <Text ro="Ai deja un cont?" en="Already have an account?" />{" "}
          <Link href="/login" className="font-semibold text-lime-text transition-opacity hover:opacity-80">
            <Text ro="Autentificare" en="Sign in" />
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
