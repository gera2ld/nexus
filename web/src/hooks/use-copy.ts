import { toast } from "sonner";
import { t } from "@/i18n";

export function copy(text: string, what: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success(what),
    () => toast.error(t.copyFailed),
  );
}
