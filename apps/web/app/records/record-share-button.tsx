"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import type { PrShareCardInput } from "@replog/shared";
import { useLanguage } from "@/app/components/language-provider";
import { ShareCardDialog } from "@/app/components/share-card-dialog";
import { IconButton } from "@/app/components/ui";

export function RecordShareButton({ record }: { record: PrShareCardInput }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      <IconButton
        size="sm"
        variant="ghost"
        icon={Share2}
        label={t("Generează PR Card PNG", "Generate PR Card PNG")}
        onClick={() => setOpen(true)}
      />
      {open && (
        <ShareCardDialog
          payload={{ kind: "pr", data: record }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
