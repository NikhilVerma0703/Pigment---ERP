"use client";

import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * "Download PDF": runs `onDownload` (which builds the PDF in the browser and
 * saves it), showing a spinner meanwhile and a message if it fails.
 */
export function DownloadPdfButton({
  onDownload,
  label = "Download PDF",
  className,
}: {
  onDownload: () => Promise<void> | void;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      await onDownload();
    } catch (err) {
      console.error("PDF download failed", err);
      toast.error("The PDF could not be created. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={run} disabled={busy} className={cn("btn-secondary", className)}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4 text-red-600" aria-hidden />}
      {busy ? "Preparing PDF…" : label}
    </button>
  );
}
