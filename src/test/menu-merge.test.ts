import { describe, expect, it } from "vitest";
import type { Category } from "@/data/menu";
import { allItems, publicMenu, type MenuRow } from "@/lib/menu-merge";

const MENU: Category[] = [
  { id: "h", name: "H", img: "/h.jpg", items: [
    { id: "h-a", name: "A", price: 10000 },
    { id: "h-b", name: "B", price: 20000, priceLarge: 28000 },
  ] },
];
const row = (p: Partial<MenuRow>): MenuRow => ({ id: "h-a", category_id: "h", name: "A", price: 10000, price_large: null, cost: null, cost_large: null, description: null, tag: null, serves: null, img: null, visible: true, sold_out: false, deleted: false, is_custom: false, sort: 0, ...p });

describe("menu sync", () => {
  it("hidden dish does not show on the public menu but stays in admin", () => {
    const rows = [row({ visible: false })];
    expect(publicMenu(MENU, rows)[0]!.items.map((i) => i.id)).toEqual(["h-b"]);
    expect(allItems(MENU, rows).map((i) => i.id)).toEqual(["h-a", "h-b"]);
  });
  it("deleted dish disappears everywhere", () => {
    expect(allItems(MENU, [row({ deleted: true })]).map((i) => i.id)).toEqual(["h-b"]);
  });
  it("sold-out dish is flagged and edited price is used", () => {
    const i = publicMenu(MENU, [row({ sold_out: true, price: 12000 })])[0]!.items[0]!;
    expect(i.soldOut).toBe(true);
    expect(i.price).toBe(12000);
  });
  it("ingredient cost stays in admin and never reaches the public menu", () => {
    const rows = [row({ cost: 4000 })];
    expect(allItems(MENU, rows)[0]!.cost).toBe(4000);
    expect(publicMenu(MENU, rows)[0]!.items[0]).not.toHaveProperty("cost");
  });
  it("keeps both sizes and hides the large-size cost from the public menu", () => {
    const rows = [row({ id: "h-b", name: "B", price: 21000, price_large: 30000, cost: 9000, cost_large: 12000, sort: 1 })];
    const admin = allItems(MENU, rows).find((i) => i.id === "h-b")!;
    expect([admin.price, admin.priceLarge, admin.cost, admin.costLarge]).toEqual([21000, 30000, 9000, 12000]);
    const pub = publicMenu(MENU, rows)[0]!.items.find((i) => i.id === "h-b")!;
    expect(pub.priceLarge).toBe(30000);
    expect(pub).not.toHaveProperty("costLarge");
  });
  it("base dish keeps its bundled sizes without a database row", () => {
    expect(publicMenu(MENU, [])[0]!.items[1]!.priceLarge).toBe(28000);
  });
  it("dish created in admin appears in its category", () => {
    const items = publicMenu(MENU, [row({ id: "c-1", name: "Nueva", is_custom: true, sort: 999 })])[0]!.items;
    expect(items.at(-1)!.name).toBe("Nueva");
  });
});
