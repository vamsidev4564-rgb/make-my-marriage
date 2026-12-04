"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, type GuestSummary, type User, type Wedding, type WeddingEvent } from "@/lib/api";

function daysUntil(dateValue: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateValue.slice(0, 10)}T00:00:00`);
  return Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
}

function formatDate(dateValue: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${dateValue.slice(0, 10)}T12:00:00`));
}

function localDateString() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [wedding, setWedding] = useState<Wedding | null>(null);
  const [guestSummary, setGuestSummary] = useState<GuestSummary | null>(null);
  const [events, setEvents] = useState<WeddingEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.currentUser(), api.weddings()]).then(([currentUser, weddings]) => {
      setUser(currentUser);
      if (weddings.length === 0) router.replace("/setup");
      else setWedding(weddings[0]);
    }).catch(() => router.replace("/login?next=%2Fdashboard")).finally(() => setLoading(false));
  }, [router]);

  useEffect(() => {
    if (!wedding?.id) return;
    let active = true;
    api.guests(wedding.id).then(({ summary }) => {
      if (active) setGuestSummary(summary);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [wedding?.id]);

  useEffect(() => {
    if (!wedding?.id) return;
    let active = true;
    api.events(wedding.id).then((weddingEvents) => {
      if (active) setEvents(weddingEvents);
    }).catch(() => {
      if (active) setEventsError(true);
    }).finally(() => {
      if (active) setEventsLoading(false);
    });
    return () => { active = false; };
  }, [wedding?.id]);

  const countdown = useMemo(() => wedding ? daysUntil(wedding.wedding_date) : null, [wedding]);
  const upcomingEvents = useMemo(
    () => events.filter((event) => event.event_date >= localDateString()).slice(0, 3),
    [events],
  );
  const hasPartner = wedding?.members.filter((member) => member.role === "owner" && member.status === "active").length === 2;

  async function invitePartner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!wedding) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const invitation = await api.invitePartner(wedding.id, inviteEmail.trim());
      setInviteUrl(invitation.invitation_url);
      setFeedback(`A private invitation is ready for ${invitation.email}. Copy the link and send it to them.`);
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Could not create the invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setFeedback("Invitation link copied. Send it to your partner to finish joining.");
    } catch {
      setFeedback("Select and copy the invitation link below, then send it to your partner.");
    }
  }

  async function signOut() {
    await api.logout().catch(() => undefined);
    router.replace("/");
  }

  if (loading || !wedding) {
    return <main className="workspace-page"><div className="workspace-loading workspace-loading-screen"><span className="loading-dot" /> {loading ? "Opening your wedding workspace…" : "Taking you to your setup…"}</div></main>;
  }

  return (
    <main className="workspace-page">
      <header className="dashboard-topbar">
        <Link className="account-brand" href="/" aria-label="Make My Marriage home"><span className="account-brand-mark">✦</span><span>Make My Marriage</span></Link>
        <nav className="dashboard-nav" aria-label="Workspace navigation"><span className="dashboard-nav-active">Overview</span><Link className="dashboard-nav-link" href="/dashboard/events">Events</Link><Link className="dashboard-nav-link" href="/dashboard/guests">Guests</Link><span className="dashboard-nav-muted">Your wedding</span></nav>
        <div className="dashboard-user"><span className="dashboard-avatar">{user?.email.slice(0, 1).toUpperCase()}</span><span>{user?.email}</span><button className="account-text-button" onClick={signOut} type="button">Sign out</button></div>
      </header>
      <div className="dashboard-main">
        <div className="dashboard-welcome"><div><p className="eyebrow">YOUR SHARED WEDDING WORKSPACE</p><h1>{wedding.bride_name} <em>&amp;</em> {wedding.groom_name}</h1><p className="dashboard-location">{wedding.location} <span>·</span> {formatDate(wedding.wedding_date)}</p></div><span className="planning-pill"><i /> Planning together</span></div>
        <section className="dashboard-summary-grid" aria-label="Wedding overview">
          <article className="summary-card summary-countdown"><span className="summary-card-label">THE BIG DAY</span><strong>{countdown !== null && countdown > 0 ? countdown : countdown === 0 ? "Today" : "Celebrated"}</strong><span>{typeof countdown === "number" && countdown > 0 ? "days to go" : "your celebration"}</span><span className="summary-card-decoration">✦</span></article>
          <article className="summary-card"><span className="summary-card-label">CELEBRATION</span><strong>{wedding.location}</strong><span>{formatDate(wedding.wedding_date)}</span><span className="summary-card-icon">⌖</span></article>
          <article className="summary-card"><span className="summary-card-label">YOUR PEOPLE</span><strong>{wedding.members.length} owner{wedding.members.length === 1 ? "" : "s"}</strong><span>{hasPartner ? "Both of you are here" : "Your partner is not here yet"}</span><span className="summary-card-icon">♡</span></article>
          <Link className="summary-card summary-card-link" href="/dashboard/guests" aria-label="Open guest list and RSVP tracker"><span className="summary-card-label">GUESTS</span><strong>{guestSummary?.total ?? "—"}</strong><span>{guestSummary ? `${guestSummary.attending} attending · ${guestSummary.pending} awaiting` : "Open your guest list"}</span><span className="summary-card-icon">♧</span></Link>
        </section>
        <div className="dashboard-content-grid">
          <section className="dashboard-panel welcome-panel">
            <div className="panel-heading"><div><p className="eyebrow">A GOOD PLACE TO START</p><h2>Your plan, at your pace.</h2></div><span className="panel-flower">✦</span></div>
            <p className="panel-copy">Your wedding workspace is ready. Start by bringing your partner in, then add the celebrations and details as they take shape.</p>
            <div className="next-step-row"><span className="next-step-number">01</span><span className="next-step-check">♡</span><div><strong>{hasPartner ? "You’re planning together" : "Invite your partner"}</strong><small>{hasPartner ? "Both owners have access to this wedding." : "Share ownership of this workspace and plan as a team."}</small></div><span className="next-step-status">{hasPartner ? "DONE" : "NEXT"}</span></div>
            <Link className="next-step-row next-step-link" href="/dashboard/events"><span className="next-step-number">02</span><span className="next-step-check">⌖</span><div><strong>{events.length > 0 ? "Shape your celebrations" : "Add your celebrations"}</strong><small>{events.length > 0 ? `${events.length} event${events.length === 1 ? "" : "s"} on your wedding timeline.` : "Add the moments you’re bringing everyone together for."}</small></div><span className="next-step-status">{events.length > 0 ? "OPEN" : "NEXT"}</span></Link>
            <Link className="next-step-row next-step-link" href="/dashboard/guests"><span className="next-step-number">03</span><span className="next-step-check">✓</span><div><strong>Bring your family in</strong><small>{guestSummary?.total ? `${guestSummary.attending} attending, ${guestSummary.pending} awaiting replies.` : "Start your guest list and keep every reply together."}</small></div><span className="next-step-status">{guestSummary?.total ? "OPEN" : "NEXT"}</span></Link>
            <section className="dashboard-upcoming" aria-labelledby="upcoming-events-title">
              <div className="dashboard-upcoming-heading"><div><p className="eyebrow">ON THE HORIZON</p><h3 id="upcoming-events-title">Upcoming celebrations</h3></div><Link href="/dashboard/events">Manage events <span aria-hidden="true">→</span></Link></div>
              {eventsLoading ? <p className="dashboard-upcoming-message">Loading your celebrations…</p> : eventsError ? <p className="dashboard-upcoming-message">Your celebrations couldn’t be loaded. <Link href="/dashboard/events">Open events</Link></p> : upcomingEvents.length === 0 ? <p className="dashboard-upcoming-message">No upcoming events yet. <Link href="/dashboard/events">Add your first celebration</Link></p> : (
                <div className="dashboard-upcoming-list">{upcomingEvents.map((event) => (
                  <Link className="dashboard-upcoming-event" href="/dashboard/events" key={event.id}>
                    <span className="dashboard-upcoming-icon">⌖</span><span><strong>{event.name}</strong><small>{formatDate(event.event_date)}{event.start_time ? ` · ${event.start_time}` : ""}{event.venue ? ` · ${event.venue}` : ""}</small></span><span className="dashboard-upcoming-arrow" aria-hidden="true">→</span>
                  </Link>
                ))}</div>
              )}
            </section>
          </section>
          <section className="dashboard-panel invite-panel">
            <span className="invite-illustration">♡</span>
            <p className="eyebrow">TWO OWNERS, ONE JOURNEY</p>
            <h2>{hasPartner ? "You’re in this together." : "Invite your partner."}</h2>
            <p className="panel-copy">{hasPartner ? "Your partner has joined this private wedding workspace." : "They’ll sign in with this email and become an equal owner when they accept."}</p>
            {!hasPartner && <form className="invite-form" onSubmit={invitePartner}><label htmlFor="partner-email">Partner’s email</label><input id="partner-email" autoComplete="email" required type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="partner@example.com" /><button className="workspace-button workspace-button-dark" disabled={busy} type="submit">{busy ? "Creating invitation…" : "Create invitation link"}<span aria-hidden="true">→</span></button></form>}
            {inviteUrl && <div className="invite-link-wrap"><label htmlFor="invite-link">Private invitation link</label><input id="invite-link" readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} /><button className="workspace-button workspace-button-light" onClick={copyInvite} type="button">Copy invitation link<span aria-hidden="true">↗</span></button></div>}
            {(feedback || error) && <p className={error ? "account-feedback account-error" : "account-feedback"} role={error ? "alert" : "status"}>{error || feedback}</p>}
            <p className="invite-expiry">Invitation links expire after 7 days.</p>
          </section>
        </div>
        <footer className="dashboard-footer"><span>Made for two of you, and everyone you love.</span><span>Only invited people can see this workspace.</span></footer>
      </div>
    </main>
  );
}
