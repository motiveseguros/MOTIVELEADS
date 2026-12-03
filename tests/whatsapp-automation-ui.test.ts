import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { ConversationAutomation } from "../src/domain/whatsapp-automation";
vi.mock("../src/app/actions/whatsapp-automation", () => ({
  setConversationAutomation: vi.fn(),
}));
// Render the server panel without executing a server action; ActionForm is tested separately.
vi.mock("../src/components/action-form", () => ({
  ActionForm: ({
    children,
    label,
  }: {
    children: import("react").ReactNode;
    label: string;
  }) =>
    createElement("form", null, children, createElement("button", null, label)),
}));
import { WhatsAppAutomationPanel } from "../src/components/whatsapp-automation-panel";
const id = randomUUID();
const state: ConversationAutomation = {
  conversation_id: id,
  mode: "HUMAN",
  revision: 1,
  draft_boundary: 10,
  resume_pending: false,
  changed_by: randomUUID(),
  changed_at: "2026-12-02T12:00:00Z",
};
const props = {
  conversationId: id,
  open: true,
  hasLead: false,
  intakeActive: true,
  state: null as ConversationAutomation | null,
  events: [],
  pendingDispatch: false,
};
it("default automation offers only ADMIN pause with optimistic revision", () => {
  const html = renderToStaticMarkup(
    createElement(WhatsAppAutomationPanel, props),
  );
  expect(html).toContain("Pausar para atendimento humano");
  expect(html).toContain('name="expected_revision" value="0"');
  expect(html).toContain("não inicia envios");
});
it("paused offers resume and explains no replay", () => {
  const html = renderToStaticMarkup(
    createElement(WhatsAppAutomationPanel, { ...props, state }),
  );
  expect(html).toContain("Retomar automação");
  expect(html).toContain("não reenviará perguntas antigas");
  expect(html).toContain('name="expected_revision" value="1"');
});
it.each([
  { hasLead: true },
  { open: false },
  { intakeActive: false },
  { pendingDispatch: true },
])("ineligible resume has no form: %j", (extra) => {
  const html = renderToStaticMarkup(
    createElement(WhatsAppAutomationPanel, { ...props, state, ...extra }),
  );
  expect(html).not.toContain("<form");
});
it("in-flight warning still permits pause, without promising to undo dispatch", () => {
  const html = renderToStaticMarkup(
    createElement(WhatsAppAutomationPanel, { ...props, pendingDispatch: true }),
  );
  expect(html).toContain("Pausar para atendimento humano");
  expect(html).toContain("não desfaz um envio já iniciado");
});
it("resume pending explicitly waits for new inbound", () => {
  const html = renderToStaticMarkup(
    createElement(WhatsAppAutomationPanel, {
      ...props,
      state: {
        ...state,
        mode: "AUTOMATION",
        resume_pending: true,
        revision: 2,
      },
    }),
  );
  expect(html).toContain("Aguardando nova mensagem");
  expect(html).toContain("não serão usadas como respostas");
});
