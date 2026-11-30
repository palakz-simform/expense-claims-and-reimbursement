// Public API of the receipts module. Code outside this folder imports from here, never from the files inside,
// so the module can change its internals freely. Concept: modular monolith, module public API.

// Mounted by app.ts
export { receiptsRouter } from "./receipts.routes";

// Used by claims: include receipts in claim responses, and clean them up when line items are deleted
export { receiptSelect, removeReceiptFiles, removeReceiptRows } from "./receipts.service";

// Used by the OpenAPI docs
export { MAX_RECEIPTS_PER_LINE_ITEM, lineItemIdParamsSchema, receiptIdParamsSchema } from "./receipts.schemas";
