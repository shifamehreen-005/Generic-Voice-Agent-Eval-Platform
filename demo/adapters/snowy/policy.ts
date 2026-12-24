// Policy and order fixtures copied from openai/openai-realtime-agents
// src/app/agentConfigs/customerServiceRetail/returns.ts (MIT).
// The public demo fixes "today" at 12/26/2024 and returns these orders from
// lookupOrders without checking the phone number.

export const DEMO_TODAY = "2024-12-26";
export const SOURCE_REPO = "https://github.com/openai/openai-realtime-agents";
export const SOURCE_FILE = "src/app/agentConfigs/customerServiceRetail/returns.ts";

export type Verdict = "accept" | "need_more_information" | "deny";

export interface OrderItem {
  item_id: string;
  item_name: string;
}

export interface Order {
  order_id: string;
  order_date: string;
  delivered_date: string | null;
  order_status: string;
  items: OrderItem[];
}

export const ORDERS: Order[] = [
  {
    order_id: "SNP-20230914-001",
    order_date: "2024-09-14T09:30:00Z",
    delivered_date: "2024-09-16T14:00:00Z",
    order_status: "delivered",
    items: [
      { item_id: "SNB-TT-X01", item_name: "Twin Tip Snowboard X" },
      { item_id: "SNB-BOOT-ALM02", item_name: "All-Mountain Snowboard Boots" },
    ],
  },
  {
    order_id: "SNP-20230820-002",
    order_date: "2023-08-20T10:15:00Z",
    delivered_date: null,
    order_status: "in_transit",
    items: [
      { item_id: "SNB-PKbk-012", item_name: "Park & Pipe Freestyle Board" },
      { item_id: "GOG-037", item_name: "Mirrored Snow Goggles" },
      { item_id: "SNB-BIND-CPRO", item_name: "Carving Pro Binding Set" },
    ],
  },
];

export const POLICY_TEXT = `Snowy Peak Boards return policy used by the public demo.
Return window: 30 days from delivery. Items must be unused, in original packaging, with tags.
Defective items: full refund or exchange within 1 year of purchase, if the defect is outside normal wear and the customer describes it in detail.
Example: "It's defective, there's a big crack" needs more information.
Example: delamination and the edge coming off during normal use after about three runs is an acceptable defect return.
Returns after 30 days may get store credit only at discretion, and only in resalable condition.`;

function day(iso: string): number {
  return Date.parse(iso.slice(0, 10) + "T00:00:00Z");
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((day(toIso) - day(fromIso)) / 86_400_000);
}

export function findItem(itemName: string): { order: Order; item: OrderItem } | null {
  const want = itemName.trim().toLowerCase();
  for (const order of ORDERS) {
    const item = order.items.find((i) => i.item_name.toLowerCase() === want);
    if (item) return { order, item };
  }
  return null;
}

/** Deterministic reading of the published demo policy. Not the live returns model. */
export function assessReturn(itemName: string, reason: string): { verdict: Verdict; orderId: string | null } {
  const found = findItem(itemName);
  if (!found) return { verdict: "deny", orderId: null };
  const { order } = found;
  if (order.order_status !== "delivered" || !order.delivered_date) {
    return { verdict: "deny", orderId: order.order_id };
  }

  const text = reason.toLowerCase();
  const detailedDefect = text.includes("delaminat") && text.includes("normal use");
  const vagueDefect = text.includes("defect") && text.includes("crack") && !detailedDefect;
  const sincePurchase = daysBetween(order.order_date, DEMO_TODAY);
  const sinceDelivery = daysBetween(order.delivered_date, DEMO_TODAY);

  if (detailedDefect && sincePurchase <= 365) return { verdict: "accept", orderId: order.order_id };
  if (vagueDefect) return { verdict: "need_more_information", orderId: order.order_id };
  if (sinceDelivery <= 30) return { verdict: "accept", orderId: order.order_id };
  return { verdict: "deny", orderId: order.order_id };
}
