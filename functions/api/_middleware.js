// Runs before every /api request: blocks cross-site writes, loads the logged-in user,
// keeps /api/admin for admins, and turns thrown errors into JSON responses.
import { sessionUser } from "../../lib/session.js";
import { fail, sameOrigin, HttpError } from "../../lib/http.js";

export async function onRequest(ctx) {
  const { request, env, data } = ctx;
  try {
    if (!sameOrigin(request)) return fail(403, "Cross-site request blocked.");
    const user = await sessionUser(env, request);
    data.user = user && user.status !== "blocked" ? user : null;
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/admin/")) {
      if (!data.user) return fail(401, "Please log in.");
      if (data.user.role !== "admin") return fail(403, "Admins only.");
    }
    const res = await ctx.next();
    return res;
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.message);
    console.error(e);
    return fail(500, "Something went wrong. Please try again.");
  }
}
