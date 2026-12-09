"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, X } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Badge, Button, Card, Message } from "@/app/components/ui";
import { respondToEnrollmentAction } from "./clients/actions";

export type PendingRequestItem = {
  id: string;
  clientId: string;
  clientName: string;
  programTitle: string;
  createdAt: string;
};

export function PendingRequestsCard({ requests }: { requests: PendingRequestItem[] }) {
  const router = useRouter();
  const { t, locale } = useLanguage();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (requests.length === 0) return null;

  async function respond(enrollmentId: string, decision: "active" | "rejected") {
    setBusyId(`${enrollmentId}-${decision}`);
    setError(null);
    try {
      const res = await respondToEnrollmentAction(enrollmentId, decision);
      if (res.error) {
        setError(res.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card
      variant="plate"
      pad="none"
      header={{
        title: (
          <span className="flex items-center gap-2">
            <Clock className="size-4.5 text-gold" strokeWidth={1.75} />
            <Text ro="Cereri noi de înscriere" en="Pending enrollment requests" />
          </span>
        ),
        meta: <Badge tone="gold">{requests.length} {t("ÎN AȘTEPTARE", "PENDING")}</Badge>,
      }}
      className="border-l-2 border-l-gold"
    >
      {error && (
        <div className="px-4 pt-3">
          <Message tone="red">{error}</Message>
        </div>
      )}

      <div className="divide-y divide-line">
        {requests.map((req) => {
          const dateLabel = new Date(req.createdAt).toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
          });
          return (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="type-heading truncate text-text">{req.clientName}</p>
                <p className="type-micro text-text-3">
                  {req.programTitle} · {dateLabel}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Check}
                  loading={busyId === `${req.id}-active`}
                  disabled={busyId !== null && busyId !== `${req.id}-active`}
                  onClick={() => void respond(req.id, "active")}
                >
                  <Text ro="Aprobă" en="Approve" />
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={X}
                  loading={busyId === `${req.id}-rejected`}
                  disabled={busyId !== null && busyId !== `${req.id}-rejected`}
                  onClick={() => void respond(req.id, "rejected")}
                >
                  <Text ro="Respinge" en="Reject" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
