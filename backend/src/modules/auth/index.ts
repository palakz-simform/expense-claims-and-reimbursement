// Public API of the auth module. Code outside this folder imports from here, never from the files inside,
// so the module can change its internals freely. Concept: modular monolith, module public API.

// Mounted by app.ts: the public router (login) goes before `authenticate`, the protected one (me) after it
export { authProtectedRouter, authPublicRouter } from "./auth.routes";

// Used by the OpenAPI docs
export { loginSchema } from "./auth.schemas";
