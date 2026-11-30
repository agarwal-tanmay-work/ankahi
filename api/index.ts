// Vercel serverless entry: the same /api routes the Docker server uses.
// The web app itself is served as static files from dist/ (see vercel.json).
import { createApi, jsonErrors } from "../server/app.js";

export default jsonErrors(createApi());
