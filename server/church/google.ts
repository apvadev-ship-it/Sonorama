import { createHash, randomBytes } from "node:crypto";
import { HttpError } from "./store";

export type GoogleConfig = { clientId: string; clientSecret: string };
const token = () => randomBytes(32).toString("base64url");
const callbackPath = "/api/church/google/callback";

export function googleAccounts(config?: GoogleConfig, transport = fetch) {
  const attempts = new Map<
    string,
    {
      browser: string;
      verifier: string;
      returnTo: string;
      linkSession?: string;
      expires: number;
    }
  >();

  return {
    begin(origin: string, returnTo: string, linkSession?: string) {
      if (!config)
        throw new HttpError(
          503,
          "Google aún no está configurado en este servidor.",
        );
      const now = Date.now();
      for (const [key, value] of attempts)
        if (value.expires <= now) attempts.delete(key);
      if (attempts.size >= 512)
        throw new HttpError(429, "Vuelve a intentarlo en unos minutos.");
      const state = token(),
        browser = token(),
        verifier = token();
      attempts.set(state, {
        browser,
        verifier,
        returnTo,
        linkSession,
        expires: now + 600_000,
      });
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: origin + callbackPath,
        response_type: "code",
        scope: "openid profile",
        state,
        prompt: "select_account",
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      }).toString();
      return { url: url.href, browser };
    },
    consume(state: string, browser: string) {
      const attempt = attempts.get(state);
      if (
        !attempt ||
        attempt.browser !== browser ||
        attempt.expires <= Date.now()
      )
        throw new HttpError(403, "Vuelve a iniciar la vinculación con Google.");
      attempts.delete(state);
      return attempt;
    },
    async identity(origin: string, code: string, verifier: string) {
      if (!config) throw new HttpError(503, "Google aún no está configurado.");
      try {
        const exchange = await transport(
          "https://oauth2.googleapis.com/token",
          {
            method: "POST",
            redirect: "error",
            body: new URLSearchParams({
              code,
              client_id: config.clientId,
              client_secret: config.clientSecret,
              redirect_uri: origin + callbackPath,
              grant_type: "authorization_code",
              code_verifier: verifier,
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (!exchange.ok) throw Error();
        const tokens = (await exchange.json()) as { access_token?: string };
        if (typeof tokens.access_token !== "string") throw Error();
        const info = await transport(
          "https://openidconnect.googleapis.com/v1/userinfo",
          {
            headers: { Authorization: "Bearer " + tokens.access_token },
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (!info.ok) throw Error();
        const profile = (await info.json()) as { sub?: string; name?: unknown };
        if (!profile.sub || !/^[a-z0-9_-]{1,255}$/i.test(profile.sub))
          throw Error();
        return {
          subject: profile.sub,
          name:
            (typeof profile.name === "string" &&
              profile.name.trim().slice(0, 80)) ||
            "Usuario de Google",
        };
      } catch {
        throw new HttpError(
          502,
          "Google no pudo validar la cuenta. Intenta de nuevo.",
        );
      }
    },
  };
}
