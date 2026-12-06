import { beforeEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  rpc: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("../src/lib/auth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
import { setConversationAutomation } from "../src/app/actions/whatsapp-automation";
const id = randomUUID();
function form() {
  const f = new FormData();
  f.set("conversation_id", id);
  f.set("mode", "HUMAN");
  f.set("expected_revision", "0");
  return f;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.createClient.mockResolvedValue({ rpc: mocks.rpc });
  mocks.rpc.mockResolvedValue({ data: { mode: "HUMAN" }, error: null });
});
it("auth precedes RPC and payload cannot supply actor, revision or transport flags", async () => {
  const f = form();
  f.set("actor_id", randomUUID());
  f.set("revision", "20");
  f.set("transport_mode", "LIVE");
  expect(await setConversationAutomation({}, f)).toEqual({
    success: "Automação pausada.",
  });
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
    "set_whatsapp_conversation_automation",
    {
      p_conversation_id: id,
      p_mode: "HUMAN",
      p_expected_revision: 0,
    },
  );
  expect(mocks.requireAdmin).toHaveBeenCalledOnce();
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
});
it("AGENT rejection never creates database client", async () => {
  mocks.requireAdmin.mockRejectedValue(new Error("Negado"));
  await expect(setConversationAutomation({}, form())).rejects.toThrow("Negado");
  expect(mocks.createClient).not.toHaveBeenCalled();
});
it.each(["", "-1", "1.5", "NaN", "2147483647", "0x1", "1e1"])(
  "invalid revision %s does not reach RPC",
  async (value) => {
    const f = form();
    f.set("expected_revision", value);
    expect(await setConversationAutomation({}, f)).toHaveProperty("error");
    expect(mocks.rpc).not.toHaveBeenCalled();
  },
);
it.each(["conversation_id", "mode"])(
  "invalid %s does not reach RPC",
  async (key) => {
    const f = form();
    f.set(key, "bad");
    expect(await setConversationAutomation({}, f)).toHaveProperty("error");
    expect(mocks.rpc).not.toHaveBeenCalled();
  },
);
it.each(["PT409", "40001", "22023", "42501", "XX000"])(
  "sanitizes %s and does not revalidate on failure",
  async (code) => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code, message: "private driver details" },
    });
    const r = await setConversationAutomation({}, form());
    expect(r).toHaveProperty("error");
    expect(r.error).not.toContain("private");
    if (code === "PT409" || code === "40001")
      expect(r.error).toContain("outra operação");
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  },
);
it("does not report success without confirmed state", async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  expect(await setConversationAutomation({}, form())).toHaveProperty("error");
});
