// Which sign-in options are switched on (the login page hides the Google button otherwise).
import { json } from "../../../lib/http.js";
export const onRequestGet = ({ env }) => json({ google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
