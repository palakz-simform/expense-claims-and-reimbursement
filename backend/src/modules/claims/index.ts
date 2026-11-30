// Public API of the claims module. Code outside this folder imports from here, never from the files inside,
// so the module can change its internals freely. Concept: modular monolith, module public API.

// Mounted by app.ts
export { claimsRouter } from "./claims.routes";

// Used by the OpenAPI docs
export {
  claimHistoryQuerySchema,
  claimIdParamsSchema,
  createClaimSchema,
  lineItemParamsSchema,
  lineItemSchema,
  listClaimsQuerySchema,
  updateClaimSchema,
  updateLineItemSchema,
} from "./claims.schemas";
