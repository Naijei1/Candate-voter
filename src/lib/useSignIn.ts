"use client";
import { useState, type FormEvent } from "react";
import { withBasePath } from "./site";
type Mode = "sign-in" | "create" | "confirm";

async function readJson(response: Response): Promise<{ message?: string; }> { try { const body = await response.json(); return body && typeof body === "object" ? (body as { message?: string; }) : {}; } catch { return {}; } }
export function useSignIn(returnTo?: string | null) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const endpoint = mode === "sign-in" ? "sign-in" : "sign-up";
      const response = await fetch(withBasePath(`/api/auth/${endpoint}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(mode === "confirm" ? { email, code } : { email, password }),
      });
      const body = await readJson(response);
      if (!response.ok) {
        const fallback = { confirm: "That code does not match.", create: "Could not create the account.", "sign-in": "Email or password is incorrect." };
        setMessage(body.message ?? fallback[mode]);
        return;
      }
      if (mode !== "sign-in") {
        setMode(mode === "create" ? "confirm" : "sign-in");
        setMessage(mode === "create" ? "Enter the code sent to your email." : "Email confirmed. Sign in.");
        return;
      }
      window.location.assign(withBasePath(returnTo ?? "/account"));
    } catch { setMessage("Sign-in is unavailable."); } finally { setBusy(false); }
  }

  return { mode, setMode, email, setEmail, password, setPassword, code, setCode, message, busy, onSubmit };
}
