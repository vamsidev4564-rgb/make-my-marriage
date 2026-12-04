"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function InvitationPage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [signedIn, setSignedIn] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.currentUser().then((user) => {
      setSignedIn(true);
      setSignedInEmail(user.email);
    }).catch(() => setSignedIn(false)).finally(() => setLoading(false));
  }, []);

  async function acceptInvitation() {
    setBusy(true);
    setError("");
    try {
      await api.acceptInvitation(token);
      router.replace("/dashboard");
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : "Could not accept this invitation.");
      setBusy(false);
    }
  }

  async function switchAccount() {
    await api.logout().catch(() => undefined);
    router.replace(loginHref);
  }

  const loginHref = `/login?next=${encodeURIComponent(`/invitations/${token}`)}`;

  return (
    <main className="account-page invitation-page">
      <header className="account-topbar"><Link className="account-brand" href="/" aria-label="Make My Marriage home"><span className="account-brand-mark">✦</span><span>Make My Marriage</span></Link><Link className="account-back-link" href="/">Back to home</Link></header>
      <section className="invitation-card">
        <span className="account-card-icon">♡</span>
        <p className="eyebrow">A PLACE IN THE CELEBRATION</p>
        <h1>You’re invited<br /><em>to plan together.</em></h1>
        <p className="invitation-description">Join your partner’s private wedding workspace as an equal owner. Sign in with the email address the invitation was sent to.</p>
        {loading ? <div className="workspace-loading"><span className="loading-dot" /> Checking your invitation…</div> : signedIn ? <button className="workspace-button workspace-button-dark" disabled={busy} onClick={acceptInvitation} type="button">{busy ? "Joining the workspace…" : "Accept invitation"}<span aria-hidden="true">→</span></button> : <Link className="workspace-button workspace-button-dark" href={loginHref}>Sign in to accept<span aria-hidden="true">→</span></Link>}
        {signedIn && <div className="invitation-account"><span>Signed in as <strong>{signedInEmail}</strong></span><button className="account-text-button" disabled={busy} onClick={switchAccount} type="button">Use another email</button></div>}
        {error && <p className="account-feedback account-error" role="alert">{error}</p>}
        <p className="account-legal">Invitation links are private and expire after 7 days.</p>
      </section>
    </main>
  );
}
