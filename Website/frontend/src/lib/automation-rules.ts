/**
 * The business automations enforced by the backend services, described for the
 * user interface. The rules themselves live in the API (the services modules in backend/apps);
 * this list only explains them on screen.
 */
export interface AutomationRule {
  trigger: string;
  effect: string;
  module: "Production" | "Inventory" | "Sales" | "Finance";
}

export const AUTOMATION_RULES: AutomationRule[] = [
  { module: "Production", trigger: "Upper Making is logged", effect: "Adds the dozens to that product's upper pool." },
  { module: "Production", trigger: "Sole Fixing is logged", effect: "Uses uppers from the pool; blocked if not enough uppers exist." },
  { module: "Production", trigger: "Finishing & Packing is logged", effect: "Adds the finished dozens to Pakistan Ready stock." },
  { module: "Production", trigger: "Any production entry", effect: "Adds quantity × rate to the worker's earnings." },
  { module: "Inventory", trigger: "A shipment is dispatched", effect: "Moves stock from Pakistan Ready to In Transit and locks the transport rate." },
  { module: "Inventory", trigger: "A shipment is received", effect: "Moves the unsold dozens from In Transit to KSA Ready." },
  { module: "Sales", trigger: "An invoice is created", effect: "Takes stock from KSA first, then In Transit, then Pakistan (Smart Skip)." },
  { module: "Sales", trigger: "An invoice is cancelled", effect: "Returns every dozen to the exact location it came from." },
  { module: "Finance", trigger: "Any payment or purchase", effect: "Balances are recalculated from the transactions; nothing is typed in twice." },
];
