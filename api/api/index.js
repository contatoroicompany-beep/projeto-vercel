// Vercel function entry: every request is rewritten here (vercel.json) and handed to Fastify.
// The TypeScript sources are compiled to dist/ by the build command before functions are bundled.
export { default } from "../dist/app/api/vercel.js";
