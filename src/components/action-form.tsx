"use client";
import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import type { ActionState } from "@/domain/validation";
import { Button } from "./ui/button";
export type FormAction = (
  state: ActionState,
  form: FormData,
) => Promise<ActionState>;
function Submit({
  label,
  destructive,
}: {
  label: string;
  destructive?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      variant={destructive ? "destructive" : "default"}
    >
      {pending && <LoaderCircle className="animate-spin" />}
      {pending ? "Salvando…" : label}
    </Button>
  );
}
export function ActionForm({
  action,
  children,
  label = "Salvar",
  className = "",
  destructive = false,
  requestId,
  preserveValues = false,
}: {
  action: FormAction;
  children: ReactNode;
  label?: string;
  className?: string;
  destructive?: boolean;
  requestId?: string;
  preserveValues?: boolean;
}) {
  // Keep one identity and the typed fields across failed submissions.
  const [initialId] = useState(requestId);
  const [state, formAction] = useActionState<ActionState, FormData>(
    async (previous, data) => {
      const next = await action(previous, data);
      if (typeof window !== "undefined" && next.success && data.has("lead_id"))
        window.dispatchEvent(new Event("motive:notifications-changed"));
      return next;
    },
    {},
  );
  const operation = state.nextRequestId ?? initialId;
  return (
    <form
      key={operation}
      action={formAction}
      onReset={
        operation || preserveValues
          ? (event) => event.preventDefault()
          : undefined
      }
      className={"space-y-4 " + className}
    >
      {operation && <input type="hidden" name="request_id" value={operation} />}
      {children}
      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="notice error">
            {state.error}
          </p>
        )}
        {state.success && (
          <p role="status" className="notice success">
            {state.success}
          </p>
        )}
      </div>
      <Submit label={label} destructive={destructive} />
    </form>
  );
}
