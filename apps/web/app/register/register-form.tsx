"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/app/components/auth-shell";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Button, Field, IconButton, Input, Message, Segmented } from "@/app/components/ui";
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
      eyebrowRo="CONT NOU"
      eyebrowEn="NEW ACCOUNT"
      titleRo="Creează-ți contul"
      titleEn="Create account"
      subtitleRo="Antrenamente, nutriție, poze criptate și coaching."
      subtitleEn="Training, nutrition, encrypted photos, and coaching."
    >
      <form action={handleAction} className="flex flex-col gap-4">
        {allowCoachSignup && (
          <div className="flex flex-col gap-1.5">
            <span className="type-micro text-text-3">
              <Text ro="TIP CONT" en="ACCOUNT TYPE" />
            </span>
            <input type="hidden" name="role" value={role} />
            <Segmented
              fit="equal"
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
          <Field label={<Text ro="NUME AFIȘAT (ANTRENOR)" en="DISPLAY NAME (COACH)" />} htmlFor="displayName">
            <Input
              id="displayName"
              name="displayName"
              type="text"
              tall
              maxLength={80}
              placeholder={t("ex. Alex Popescu", "e.g. Alex Smith")}
            />
          </Field>
        )}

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
              minLength={6}
              autoComplete="new-password"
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
          <p className="type-micro-s text-text-3">
            <Text ro="MINIM 6 CARACTERE" en="AT LEAST 6 CHARACTERS" />
          </p>
        </Field>

        {error && <Message tone="red">{error}</Message>}
        {info && <Message tone="accent">{info}</Message>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={isPending}
          iconRight={isPending ? undefined : ArrowRight}
          className="mt-2"
        >
          {isPending ? (
            <Text ro="Se creează contul..." en="Creating account..." />
          ) : (
            <Text ro="Creează cont" en="Create account" />
          )}
        </Button>

        <p className="type-body-s pt-2 text-center text-text-2">
          <Text ro="Ai deja un cont?" en="Already have an account?" />{" "}
          <Link href="/login" className="font-medium text-accent-text transition-opacity dur-fast hover:opacity-80">
            <Text ro="Autentificare" en="Sign in" />
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
