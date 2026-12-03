export const planAmount = 10_000;
export const planCurrency = "COP";
export type BillingStatus = {
  enabled: boolean;
  test: boolean;
  canStart: boolean;
  state: "preview" | "inactive" | "awaiting" | "active";
  through: number | null;
  canCancel: boolean;
};
