"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Printer,
  RefreshCw,
  Share2,
  Trash2,
} from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Badge, Button, Card, Message, buttonClass } from "@/app/components/ui";
import { formatMealPlanAsText, type MealPlanDocument } from "@/lib/coach/meal-plans";
import { renderMealPlanPdf } from "@/lib/coach/meal-plan-pdf-renderer";
import { shareImageFile } from "@/lib/share-image";

export type ShareLinkControls = {
  token: string | null;
  onEnable: () => Promise<{ shareToken?: string | null; error?: string }>;
  onDisable: () => Promise<{ shareToken?: string | null; error?: string }>;
  onRegenerate: () => Promise<{ shareToken?: string | null; error?: string }>;
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function MealPlanExportBar({
  plan,
  shareLink,
  compact = false,
}: {
  plan: MealPlanDocument;
  shareLink?: ShareLinkControls;
  compact?: boolean;
}) {
  const { t, locale } = useLanguage();
  const [busy, setBusy] = useState<"download" | "share" | "link" | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "accent" | "red" | "ice"; text: string } | null>(null);
  const [token, setToken] = useState<string | null>(shareLink?.token ?? plan.shareToken ?? null);

  async function handleDownloadPdf() {
    setBusy("download");
    setFeedback(null);
    try {
      const rendered = await renderMealPlanPdf(plan, { t, locale });
      triggerBlobDownload(rendered.blob, rendered.filename);
      setFeedback({
        tone: "accent",
        text: t(
          `PDF descărcat (${rendered.pageCount} ${rendered.pageCount === 1 ? "pagină" : "pagini"}).`,
          `PDF downloaded (${rendered.pageCount} ${rendered.pageCount === 1 ? "page" : "pages"}).`,
        ),
      });
    } catch (err) {
      setFeedback({
        tone: "red",
        text: err instanceof Error ? err.message : t("Nu s-a putut genera PDF-ul.", "Could not generate the PDF."),
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleSharePdf() {
    setBusy("share");
    setFeedback(null);
    try {
      const rendered = await renderMealPlanPdf(plan, { t, locale });
      const nav = typeof navigator !== "undefined" ? navigator : undefined;
      const result = await shareImageFile(nav, rendered.file, plan.title);
      if (result === "shared") {
        setFeedback({ tone: "accent", text: t("Planul PDF a fost partajat.", "PDF plan shared.") });
      } else if (result === "cancelled") {
        // User dismissed share sheet
      } else {
        triggerBlobDownload(rendered.blob, rendered.filename);
        setFeedback({
          tone: "ice",
          text: t(
            "Partajarea directă de fișiere nu e suportată pe acest browser — am descărcat PDF-ul ca să îl poți trimite.",
            "Direct file sharing is not supported in this browser — downloaded the PDF so you can send it.",
          ),
        });
      }
    } catch (err) {
      setFeedback({
        tone: "red",
        text: err instanceof Error ? err.message : t("Eroare la partajarea PDF-ului.", "Failed to share PDF."),
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleCopyText() {
    setFeedback(null);
    try {
      const text = formatMealPlanAsText(plan, t);
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      setFeedback({
        tone: "red",
        text: t("Nu am putut copia textul în clipboard.", "Could not copy text to clipboard."),
      });
    }
  }

  function handlePrint() {
    if (typeof window !== "undefined") window.print();
  }

  function buildPublicUrl(activeToken: string) {
    if (typeof window === "undefined") return `/plan/${activeToken}`;
    return `${window.location.origin}/plan/${activeToken}`;
  }

  async function handleCopyLink() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(buildPublicUrl(token));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setFeedback({
        tone: "red",
        text: t("Nu am putut copia linkul.", "Could not copy the link."),
      });
    }
  }

  async function handleShareLinkAction(action: "enable" | "disable" | "regenerate") {
    if (!shareLink) return;
    setBusy("link");
    setFeedback(null);
    try {
      const res =
        action === "enable"
          ? await shareLink.onEnable()
          : action === "disable"
            ? await shareLink.onDisable()
            : await shareLink.onRegenerate();
      if (res.error) {
        setFeedback({ tone: "red", text: res.error });
        return;
      }
      setToken(res.shareToken ?? null);
      if (action === "enable") {
        setFeedback({ tone: "accent", text: t("Linkul public de partajare a fost activat.", "Public share link enabled.") });
      } else if (action === "regenerate") {
        setFeedback({
          tone: "accent",
          text: t("Linkul a fost regenerat. Linkul vechi nu mai funcționează.", "Link regenerated. The previous link is now invalid."),
        });
      } else {
        setFeedback({ tone: "ice", text: t("Linkul public a fost dezactivat.", "Public share link revoked.") });
      }
    } finally {
      setBusy(null);
    }
  }

  const actionButtons = (
    <div className="flex flex-wrap gap-2 no-print">
      <Button
        variant="secondary"
        size="sm"
        icon={Download}
        loading={busy === "download"}
        disabled={busy !== null}
        onClick={() => void handleDownloadPdf()}
      >
        <Text ro="Descarcă PDF" en="Download PDF" />
      </Button>
      <Button
        variant="secondary"
        size="sm"
        icon={Share2}
        loading={busy === "share"}
        disabled={busy !== null}
        onClick={() => void handleSharePdf()}
      >
        <Text ro="Partajează PDF" en="Share PDF" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        icon={copiedText ? Check : Copy}
        onClick={() => void handleCopyText()}
      >
        {copiedText ? <Text ro="Text copiat" en="Text copied" /> : <Text ro="Copiază text" en="Copy text" />}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        icon={Printer}
        onClick={handlePrint}
      >
        <Text ro="Printează" en="Print" />
      </Button>
    </div>
  );

  if (compact && !shareLink) {
    return (
      <div className="flex flex-col gap-2 no-print">
        {actionButtons}
        {feedback && <Message tone={feedback.tone}>{feedback.text}</Message>}
      </div>
    );
  }

  return (
    <Card
      variant="plate"
      pad="md"
      header={{
        title: (
          <span className="flex items-center gap-2">
            <FileText className="size-4.5 text-accent-text" strokeWidth={1.75} />
            <Text ro="Export & Partajare" en="Export & Share" />
          </span>
        ),
        meta: (
          <Badge tone="neutral">
            <Text ro="LAB PAPER PDF" en="LAB PAPER PDF" />
          </Badge>
        ),
      }}
      className="no-print"
    >
      {actionButtons}

      {shareLink && (
        <Card variant="well" pad="md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="type-body-s flex items-center gap-1.5 font-medium text-text">
              <Globe className="size-4 text-ice" strokeWidth={1.75} />
              <Text ro="Link public (fără cont)" en="Public read-only link (no login)" />
            </span>
            <Badge tone={token ? "accent" : "neutral"}>
              {token ? <Text ro="ACTIV" en="ACTIVE" /> : <Text ro="INACTIV" en="DISABLED" />}
            </Badge>
          </div>

          {token ? (
            <div className="flex flex-col gap-2.5 pt-2">
              <div className="flex items-center gap-2 rounded-sm border border-line bg-plate px-3 py-2">
                <Link2 className="size-3.5 shrink-0 text-text-3" strokeWidth={1.75} />
                <span className="type-readout-s min-w-0 flex-1 truncate text-text-2">{`/plan/${token}`}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={copiedLink ? Check : Copy}
                  onClick={() => void handleCopyLink()}
                >
                  {copiedLink ? <Text ro="Link copiat" en="Link copied" /> : <Text ro="Copiază link" en="Copy link" />}
                </Button>
                <a
                  href={`/plan/${token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "secondary", size: "sm" })}
                >
                  <ExternalLink className="size-4" strokeWidth={1.75} />
                  <span><Text ro="Deschide" en="Open" /></span>
                </a>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={RefreshCw}
                  loading={busy === "link"}
                  disabled={busy !== null}
                  onClick={() => void handleShareLinkAction("regenerate")}
                >
                  <Text ro="Regenerează" en="Regenerate" />
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={Trash2}
                  loading={busy === "link"}
                  disabled={busy !== null}
                  onClick={() => void handleShareLinkAction("disable")}
                >
                  <Text ro="Revocă link" en="Revoke link" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="type-body-s max-w-md text-text-2">
                <Text
                  ro="Oricine are linkul va putea vizualiza și descărca PDF-ul acestui plan."
                  en="Anyone with the link can view and download this plan as PDF."
                />
              </p>
              <Button
                variant="secondary"
                size="sm"
                icon={Link2}
                loading={busy === "link"}
                disabled={busy !== null}
                onClick={() => void handleShareLinkAction("enable")}
              >
                <Text ro="Activează link public" en="Enable public link" />
              </Button>
            </div>
          )}
        </Card>
      )}

      {feedback && <Message tone={feedback.tone}>{feedback.text}</Message>}
    </Card>
  );
}
