"use client";
import { Button, Input } from "@/components/ui";

import { useState, type FormEvent } from "react";
import { withBasePath } from "@/lib/base-path";

type Mode = "sign-in" | "create" | "confirm";

export function SignInForm({ configured, googleError, googleUrl = null, returnTo }: { configured: boolean; googleError?: boolean; googleUrl?: string | null; returnTo?: string | null; }) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const banner = googleError && <p role="alert" className="notice [padding:12px_16px] rounded-[12px] [background:var(--surface)] text-(--text) [&_p]:max-w-[none]">Google sign-in didn&apos;t finish. Please try again.</p>;

  if (!configured) {
    return <>{banner}<p className="notice [padding:12px_16px] rounded-[12px] [background:var(--surface)] text-(--text) [&_p]:max-w-[none]">Sign-in unavailable.</p></>;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "confirm") {
        const response = await fetch(withBasePath("/api/auth/sign-up"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, code }),
        });
        const body = await readJson(response);
        if (!response.ok) {
          setMessage(body.message ?? "That code does not match.");
          return;
        }
        setMode("sign-in");
        setMessage("Email confirmed. Sign in.");
        return;
      }
      if (mode === "create") {
        const response = await fetch(withBasePath("/api/auth/sign-up"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const body = await readJson(response);
        if (!response.ok) {
          setMessage(body.message ?? "Could not create the account.");
          return;
        }
        setMode("confirm");
        setMessage("Enter the code sent to your email.");
        return;
      }
      const response = await fetch(withBasePath("/api/auth/sign-in"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await readJson(response);
      if (!response.ok) {
        setMessage(body.message ?? "Email or password is incorrect.");
        return;
      }
      window.location.assign(withBasePath(returnTo ?? "/account"));
    } catch {
      setMessage("Sign-in is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "create" ? "Create account" : mode === "confirm" ? "Confirm email" : "Sign in";

  return (
    <form className="finder" onSubmit={onSubmit}>
      {banner}
      {googleUrl ? (
        <p>
          <Button variant="primary" href={googleUrl} reloadDocument>
            Continue with Google
          </Button>
        </p>
      ) : null}
      <p>Use your email and a password.</p>
      <Input
        label="Email"
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      {mode === "confirm" ? (
        <Input
          label="Code"
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      ) : (
        <Input
          label="Password"
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "create" ? "new-password" : "current-password"}
          required
          minLength={12}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      )}
      <Button variant="primary" type="submit" loading={busy} fullWidth>
        {title}
      </Button>
      {message ? (
        <p role="status" className="notice [padding:12px_16px] rounded-[12px] [background:var(--surface)] text-(--text) [&_p]:max-w-[none]">
          {message}
        </p>
      ) : null}
      {mode === "sign-in" ? (
        <Button variant="ghost" type="button" onClick={() => setMode("create")}>
          Create an account
        </Button>
      ) : (
        <Button variant="ghost" type="button" onClick={() => setMode("sign-in")}>
          Back to sign in
        </Button>
      )}
    </form>
  );
}

async function readJson(response: Response): Promise<{ message?: string; }> {
  try {
    const body = await response.json();
    return body && typeof body === "object" ? (body as { message?: string; }) : {};
  } catch {
    return {};
  }
}
