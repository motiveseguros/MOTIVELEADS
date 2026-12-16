import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  user: vi.fn(),
  profile: vi.fn(),
  employee: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Error(url);
  },
}));
vi.mock("../src/lib/supabase/config", () => ({ isConfigured: () => true }));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({
    auth: { getUser: m.user },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: table === "profiles" ? m.profile : m.employee,
        }),
      }),
    }),
  }),
}));
import { requireActor } from "../src/lib/auth";
beforeEach(() => {
  m.user.mockResolvedValue({ data: { user: { id: "fixture" } } });
  m.profile.mockResolvedValue({ data: { role: "AGENT" } });
  m.employee.mockResolvedValue({ data: { active: true } });
});
it("perfil ativo entra", async () => {
  expect((await requireActor()).employee.active).toBe(true);
});
it("inativo recebe orientação", async () => {
  m.employee.mockResolvedValue({ data: { active: false } });
  await expect(requireActor()).rejects.toThrow("/login?disabled=1");
});
it.each(["user", "profile", "employee"] as const)(
  "falha de %s bloqueia sem acusar desativação",
  async (key) => {
    m[key].mockRejectedValueOnce(Error("interno"));
    await expect(requireActor()).rejects.toThrow("/login?unavailable=1");
    m[key].mockResolvedValueOnce({
      data: { user: null },
      error: { status: 503 },
    });
    await expect(requireActor()).rejects.toThrow("/login?unavailable=1");
  },
);
