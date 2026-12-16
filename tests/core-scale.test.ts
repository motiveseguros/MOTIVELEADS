import { expect, it, vi } from "vitest";
import { team, catalog } from "../src/lib/data";
const from = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({ from }),
}));
function simulatedApi(fail = false) {
  from.mockImplementation((table: string) => {
    const order: string[] = [];
    const total =
      table === "employee_products" ? 1068 : table === "products" ? 356 : 3;
    return {
      select() {
        return this;
      },
      order(field: string) {
        order.push(field);
        return this;
      },
      async range(start: number, end: number) {
        expect(order).toEqual(
          table === "employee_products"
            ? ["employee_id", "product_id"]
            : ["name", "id"],
        );
        if (fail && start > 0) return { data: null, error: {}, count: null };
        return {
          data: Array.from(
            { length: Math.min(250, end - start + 1, total - start) },
            (_, i) => ({ id: i + start }),
          ),
          count: total,
          error: null,
        };
      },
    };
  });
}
it("mantém vínculos e catálogo completos mesmo com teto menor que a página", async () => {
  simulatedApi();
  const { employees, specialties } = await team();
  expect(employees).toHaveLength(3);
  expect(specialties).toEqual(
    Array.from({ length: 1068 }, (_, id) => ({ id })),
  );
  expect(await catalog()).toHaveLength(356);
});
it("falha sem apresentar uma equipe parcial quando outra página fica indisponível", async () => {
  simulatedApi(true);
  await expect(team()).rejects.toThrow("lista completa");
});
