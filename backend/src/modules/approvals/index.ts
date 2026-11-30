// Public API of the approvals module. Code outside this folder imports from here, never from the files inside,
// so the module can change its internals freely. Concept: modular monolith, module public API.

// Mounted by app.ts
export { approvalsRouter } from "./approvals.routes";

// Used by claims: build the approval chain on submit, and reset it when the amount changes mid-chain
export { buildChain, resetChain } from "./approvals.service";

// Used by the OpenAPI docs
export { approvalIdParamsSchema, listApprovalsQuerySchema, rejectApprovalSchema } from "./approvals.schemas";
