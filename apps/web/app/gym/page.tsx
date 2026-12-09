import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Clock, QrCode, ShieldCheck, Users } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { getSessionUser, serverApi } from "@/lib/api/server";
import type { ApiMyGymsResponse } from "@/lib/api/gym-types";
import {
  Badge,
  Card,
  Empty,
  Readout,
  Screen,
  buttonClass,
} from "@/app/components/ui";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatDate(iso: string | null, locale: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatDateTime(iso: string | null, locale: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(locale, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default async function MyGymPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { t, locale } = await getLanguage();
  const data = await serverApi<ApiMyGymsResponse>("/gym/my").catch(() => ({
    memberships: [],
    staffGyms: [],
  }));

  return (
    <Screen
      width="wide"
      eyebrow={t("ACCES QR SALĂ", "GYM QR PASS")}
      title={<Text ro="Cardul meu de sală" en="My Gym Pass" />}
      back="/"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {data.staffGyms.length > 0 && (
            <Link href="/gym/manage" className={buttonClass({ variant: "secondary", size: "md" })}>
              <ShieldCheck className="size-4.5" strokeWidth={1.75} />
              <span><Text ro="Recepție & Staff" en="Reception & Staff" /></span>
            </Link>
          )}
          <Link href="/gym/scan" className={buttonClass({ variant: "primary", size: "md" })}>
            <QrCode className="size-4.5" strokeWidth={2} />
            <span><Text ro="Scanează QR Intrare" en="Scan Check-in QR" /></span>
          </Link>
        </div>
      }
    >
      {data.memberships.length === 0 ? (
        <Empty
          icon={Building2}
          title={<Text ro="Niciun abonament activ" en="No gym membership" />}
          action={
            <Link href="/gym/scan" className={buttonClass({ variant: "secondary", size: "sm" })}>
              <QrCode className="size-4" strokeWidth={1.75} />
              <span><Text ro="Scanează cod QR" en="Scan QR code" /></span>
            </Link>
          }
        >
          <Text
            ro="Nu ești încă înregistrat ca membru la o sală parteneră. Cere la recepție să te adauge folosind adresa ta de email."
            en="You are not yet enrolled at a partner gym. Ask reception to add you using your RepLog email address."
          />
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {data.memberships.map((m) => {
            const sub = m.subscription;
            const isActive = sub?.status === "active";
            const isFrozen = sub?.status === "frozen";
            const expiringSoon =
              isActive &&
              ((sub.daysLeft !== null && sub.daysLeft <= 3) ||
                (sub.planType === "session_pack" &&
                  sub.sessionsRemaining !== null &&
                  sub.sessionsRemaining <= 2));

            const badgeTone = isActive ? (expiringSoon ? "gold" : "accent") : isFrozen ? "ice" : "red";
            const statusLabel = !sub
              ? t("Fără abonament", "No subscription")
              : sub.status === "active"
                ? expiringSoon
                  ? t("Expiră curând", "Expiring soon")
                  : t("Activ", "Active")
                : sub.status === "frozen"
                  ? t("Înghețat", "Frozen")
                  : sub.status === "exhausted"
                    ? t("Ședințe epuizate", "No sessions left")
                    : sub.status === "expired"
                      ? t("Expirat", "Expired")
                      : sub.status === "pending"
                        ? t("Programat", "Scheduled")
                        : t("Anulat", "Cancelled");

            return (
              <Card
                key={m.memberId}
                variant="plate"
                pad="lg"
                header={{
                  title: m.gymName,
                  meta: <span className="type-micro text-text-3">{m.memberCode}</span>,
                  action: (
                    <Badge tone={m.memberStatus === "suspended" ? "red" : badgeTone}>
                      {m.memberStatus === "suspended" ? t("Suspendat", "Suspended") : statusLabel}
                    </Badge>
                  ),
                }}
                footer={
                  <>
                    <span className="type-micro flex items-center gap-1.5 text-text-3">
                      <Users className="size-3.5 text-accent-text" strokeWidth={1.75} />
                      {m.activeInGymNow}
                      {m.gymCapacity ? ` / ${m.gymCapacity}` : ""}{" "}
                      {t("ÎN SALĂ ACUM", "IN GYM NOW")}
                    </span>
                    <Link href="/gym/scan" className={buttonClass({ variant: "secondary", size: "sm" })}>
                      <QrCode className="size-4" strokeWidth={1.75} />
                      <span><Text ro="Check-in QR" en="QR Check-in" /></span>
                    </Link>
                  </>
                }
              >
                {m.gymAddress && <p className="type-body-s text-text-2">{m.gymAddress}</p>}

                {sub ? (
                  <Card variant="well" pad="md">
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="type-heading text-text">{sub.planName}</span>
                        {sub.allowedFromTime && sub.allowedToTime && (
                          <Badge tone="ice">
                            <Clock className="size-3" strokeWidth={1.75} />
                            {sub.allowedFromTime.slice(0, 5)}–{sub.allowedToTime.slice(0, 5)}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-4">
                        {sub.planType === "session_pack" ? (
                          <Readout
                            label={t("ȘEDINȚE RĂMASE", "SESSIONS LEFT")}
                            value={sub.sessionsRemaining ?? 0}
                            unit={`/ ${sub.sessionsTotal ?? 0}`}
                            size="l"
                            tone={expiringSoon ? "gold" : undefined}
                          />
                        ) : (
                          <Readout
                            label={t("ZILE RĂMASE", "DAYS LEFT")}
                            value={sub.daysLeft ?? 0}
                            unit={sub.daysLeft === 1 ? t("ZI", "DAY") : t("ZILE", "DAYS")}
                            size="l"
                            tone={expiringSoon ? "gold" : undefined}
                          />
                        )}
                        <div className="type-micro text-right text-text-3">
                          {isFrozen && sub.frozenUntil ? (
                            <span>
                              {t("ÎNGHEȚAT PÂNĂ PE", "FROZEN UNTIL")} {formatDate(sub.frozenUntil, locale)}
                            </span>
                          ) : (
                            <span>
                              {t("VALABIL PÂNĂ PE", "VALID UNTIL")} {formatDate(sub.endsAt, locale)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                ) : (
                  <Card variant="well" pad="md">
                    <p className="type-body-s text-text-2">
                      <Text
                        ro="Nu ai un abonament activ momentan. Vorbește la recepție pentru activare."
                        en="You have no active subscription right now. Speak to reception to activate one."
                      />
                    </p>
                  </Card>
                )}

                {m.recentCheckins.length > 0 && (
                  <div className="flex flex-col gap-2 border-t border-line pt-3">
                    <span className="type-micro text-text-3">
                      <Text ro="ULTIMELE INTRĂRI" en="RECENT CHECK-INS" />
                    </span>
                    <div className="divide-y divide-line rounded-md border border-line bg-well">
                      {m.recentCheckins.slice(0, 6).map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between px-3 py-2"
                        >
                          <span className="type-readout-s text-text-2">
                            {formatDateTime(c.checkedInAt, locale)}
                          </span>
                          <Badge tone={c.outcome === "allowed" ? "accent" : "red"}>
                            {c.outcome === "allowed" ? t("PERMIS", "ALLOWED") : t("RESPINS", "DENIED")}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </Screen>
  );
}
