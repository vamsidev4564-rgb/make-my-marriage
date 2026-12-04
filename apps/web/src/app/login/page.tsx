"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

function safeNextPath(value: string | null) {
  if (!value) return "/setup";
  try {
    const destination = new URL(value, window.location.origin);
    if (destination.origin !== window.location.origin) return "/setup";
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/setup";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [developmentCode, setDevelopmentCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const destination = safeNextPath(new URLSearchParams(window.location.search).get("next"));
    api.currentUser().then(() => {
      router.replace(destination);
    }).catch(() => undefined);
  }, [router]);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await api.requestCode(email);
      setDevelopmentCode(response.development_code ?? "");
      setMessage(response.message);
      setStep("code");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not request a code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.verifyCode(email, code);
      const destination = safeNextPath(new URLSearchParams(window.location.search).get("next"));
      router.replace(destination);
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Could not verify the code.");
      setBusy(false);
    }
  }

  return (
    <main className="account-page">
      <header className="account-topbar">
        <Link className="account-brand" href="/" aria-label="Make My Marriage home">
          <span className="account-brand-mark">✦</span>
          <span>Make My Marriage</span>
        </Link>
        <Link className="account-back-link" href="/">Back to home</Link>
      </header>
      <div className="account-layout">
        <section className="account-story">
          <p className="eyebrow">A CALMER WAY TO PLAN</p>
          <h1>Bring your<br /><em>people together.</em></h1>
          <p>One private workspace for the plans, people, and little details that make your celebration yours.</p>
          <div className="account-story-note"><span>01</span><span>Start with the two of you.<br />Invite your people when you’re ready.</span></div>
        </section>
        <section className="account-card" aria-labelledby="login-title">
          <div className="account-card-heading">
            <span className="account-card-icon">♡</span>
            <p className="eyebrow">YOUR WEDDING WORKSPACE</p>
            <h2 id="login-title">{step === "email" ? "Welcome in" : "Check your email"}</h2>
            <p>{step === "email" ? "Enter your email and we’ll send you a secure sign-in code." : `We sent a 6-digit code to ${email}.`}</p>
          </div>
          {step === "email" ? (
            <form className="account-form" onSubmit={requestCode}>
              <label htmlFor="email">Email address</label>
              <input id="email" autoComplete="email" autoFocus required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
              <button className="workspace-button workspace-button-dark" disabled={busy} type="submit">{busy ? "Sending code…" : "Continue with email"}<span aria-hidden="true">→</span></button>
            </form>
          ) : (
            <form className="account-form" onSubmit={verifyCode}>
              <label htmlFor="code">6-digit sign-in code</label>
              <input id="code" autoComplete="one-time-code" autoFocus inputMode="numeric" maxLength={6} pattern="[0-9]{6}" required type="text" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" />
              {developmentCode && <p className="dev-code-note">Local development code <strong>{developmentCode}</strong></p>}
              <button className="workspace-button workspace-button-dark" disabled={busy || code.length !== 6} type="submit">{busy ? "Checking…" : "Verify and continue"}<span aria-hidden="true">→</span></button>
              <button className="account-text-button" disabled={busy} type="button" onClick={() => { setStep("email"); setCode(""); setDevelopmentCode(""); setError(""); }}>Use a different email</button>
            </form>
          )}
          {(message || error) && <p className={error ? "account-feedback account-error" : "account-feedback"} role={error ? "alert" : "status"}>{error || message}</p>}
          <p className="account-legal">By continuing, you agree to use this workspace for your wedding plans and invited collaborators.</p>
        </section>
      </div>
    </main>
  );
}
