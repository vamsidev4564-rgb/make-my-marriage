"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, type User } from "@/lib/api";

export default function SetupPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [brideName, setBrideName] = useState("");
  const [groomName, setGroomName] = useState("");
  const [weddingDate, setWeddingDate] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.currentUser(), api.weddings()]).then(([currentUser, weddings]) => {
      setUser(currentUser);
      if (weddings.length > 0) router.replace("/dashboard");
    }).catch(() => router.replace("/login?next=%2Fsetup")).finally(() => setLoading(false));
  }, [router]);

  async function createWedding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.createWedding({
        bride_name: brideName.trim(),
        groom_name: groomName.trim(),
        wedding_date: weddingDate,
        location: location.trim(),
        description: description.trim(),
      });
      router.push("/dashboard");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create your workspace.");
      setBusy(false);
    }
  }

  return (
    <main className="workspace-page">
      <header className="workspace-topbar">
        <Link className="account-brand" href="/" aria-label="Make My Marriage home"><span className="account-brand-mark">✦</span><span>Make My Marriage</span></Link>
        <span className="signed-in-label">{user?.email ?? "Your private workspace"}</span>
      </header>
      <div className="setup-layout">
        <div className="setup-intro">
          <p className="eyebrow">LET’S BEGIN WITH THE TWO OF YOU</p>
          <h1>Make room for<br /><em>the celebration.</em></h1>
          <p>Start with a few details. You can add events, invite family, and fill in the rest whenever you’re ready.</p>
          <div className="setup-step-line"><span>01</span><i /><span>Your wedding</span><i /><span>02</span><span>Invite your partner</span></div>
        </div>
        <section className="setup-card">
          <div className="setup-card-head"><span className="setup-step-badge">01</span><div><p className="eyebrow">A FEW LOVELY DETAILS</p><h2>Create your wedding</h2></div></div>
          {loading ? <div className="workspace-loading"><span className="loading-dot" /> Preparing your workspace…</div> : (
            <form className="setup-form" onSubmit={createWedding}>
              <div className="form-pair">
                <div><label htmlFor="bride-name">Bride’s name</label><input id="bride-name" autoComplete="given-name" maxLength={80} required value={brideName} onChange={(event) => setBrideName(event.target.value)} placeholder="First name" /></div>
                <div><label htmlFor="groom-name">Groom’s name</label><input id="groom-name" maxLength={80} required value={groomName} onChange={(event) => setGroomName(event.target.value)} placeholder="First name" /></div>
              </div>
              <div className="form-pair">
                <div><label htmlFor="wedding-date">Wedding date</label><input id="wedding-date" required type="date" value={weddingDate} onChange={(event) => setWeddingDate(event.target.value)} /></div>
                <div><label htmlFor="wedding-location">City or venue</label><input id="wedding-location" autoComplete="address-level2" maxLength={120} required value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Udaipur, Rajasthan" /></div>
              </div>
              <div><label htmlFor="description">A note about your celebration <span className="optional-label">Optional</span></label><textarea id="description" maxLength={500} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Anything you’d like your family to know…" /></div>
              {error && <p className="account-feedback account-error" role="alert">{error}</p>}
              <button className="workspace-button workspace-button-dark" disabled={busy || loading} type="submit">{busy ? "Creating your workspace…" : "Create my workspace"}<span aria-hidden="true">→</span></button>
              <p className="form-footnote">Your wedding details are private to you and the people you invite.</p>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
