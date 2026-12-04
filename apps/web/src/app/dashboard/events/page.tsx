"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, type User, type Wedding, type WeddingEvent } from "@/lib/api";

function localDateString() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function sortEvents(events: WeddingEvent[]) {
  return [...events].sort((left, right) =>
    left.event_date.localeCompare(right.event_date)
    || (left.start_time ?? "").localeCompare(right.start_time ?? "")
    || left.name.localeCompare(right.name),
  );
}

function formatEventDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00`));
}

function formatEventTime(value: string | null) {
  if (!value) return "Time to be decided";
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
    .format(new Date(`2000-01-01T${value}:00`));
}

export default function EventsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [wedding, setWedding] = useState<Wedding | null>(null);
  const [events, setEvents] = useState<WeddingEvent[]>([]);
  const [name, setName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [venue, setVenue] = useState("");
  const [notes, setNotes] = useState("");
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [eventsLoadFailed, setEventsLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let active = true;

    async function loadWorkspace() {
      let currentWedding: Wedding | undefined;
      try {
        const [currentUser, weddings] = await Promise.all([api.currentUser(), api.weddings()]);
        if (!active) return;
        setUser(currentUser);
        if (weddings.length === 0) {
          router.replace("/setup");
          return;
        }
        currentWedding = weddings[0];
        setWedding(currentWedding);
      } catch {
        if (active) router.replace("/login?next=%2Fdashboard%2Fevents");
        return;
      }

      if (!currentWedding) return;
      try {
        const weddingEvents = await api.events(currentWedding.id);
        if (active) {
          setEvents(sortEvents(weddingEvents));
          setEventsLoadFailed(false);
        }
      } catch (loadError) {
        if (active) {
          setEventsLoadFailed(true);
          setError(loadError instanceof Error ? loadError.message : "Could not load your celebrations.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspace();
    return () => { active = false; };
  }, [router]);

  const today = localDateString();
  const upcomingEvents = useMemo(
    () => sortEvents(events.filter((event) => event.event_date >= today)),
    [events, today],
  );
  const pastEvents = useMemo(
    () => sortEvents(events.filter((event) => event.event_date < today)).reverse(),
    [events, today],
  );

  function resetForm() {
    setName("");
    setEventDate("");
    setStartTime("");
    setVenue("");
    setNotes("");
    setEditingEventId(null);
  }

  function editEvent(event: WeddingEvent) {
    setEditingEventId(event.id);
    setName(event.name);
    setEventDate(event.event_date.slice(0, 10));
    setStartTime(event.start_time ?? "");
    setVenue(event.venue);
    setNotes(event.notes);
    setError("");
    setFeedback("");
    document.getElementById("event-name")?.focus();
  }

  async function saveEvent(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!wedding || eventsLoadFailed) return;
    setSaving(true);
    setError("");
    setFeedback("");
    const values = {
      name: name.trim(),
      event_date: eventDate,
      start_time: startTime || null,
      venue: venue.trim(),
      notes: notes.trim(),
    };
    try {
      if (editingEventId) {
        const updatedEvent = await api.updateEvent(wedding.id, editingEventId, values);
        setEvents((current) => sortEvents(current.map((event) => event.id === editingEventId ? updatedEvent : event)));
        setFeedback(`${updatedEvent.name} was updated.`);
      } else {
        const createdEvent = await api.createEvent(wedding.id, values);
        setEvents((current) => sortEvents([...current, createdEvent]));
        setFeedback(`${createdEvent.name} was added to your celebrations.`);
      }
      resetForm();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this celebration.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(event: WeddingEvent) {
    if (!wedding || !window.confirm(`Remove ${event.name} from your celebrations?`)) return;
    setBusyEventId(event.id);
    setError("");
    setFeedback("");
    try {
      await api.removeEvent(wedding.id, event.id);
      setEvents((current) => current.filter((item) => item.id !== event.id));
      if (editingEventId === event.id) resetForm();
      setFeedback(`${event.name} was removed.`);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove this celebration.");
    } finally {
      setBusyEventId(null);
    }
  }

  async function signOut() {
    await api.logout().catch(() => undefined);
    router.replace("/");
  }

  if (loading || !wedding) {
    return <main className="workspace-page"><div className="workspace-loading workspace-loading-screen"><span className="loading-dot" /> {loading ? "Opening your celebrations…" : "Taking you to your setup…"}</div></main>;
  }

  function renderEvent(event: WeddingEvent) {
    return (
      <article className="event-card" key={event.id}>
        <div className="event-date-mark"><span>{new Intl.DateTimeFormat(undefined, { month: "short" }).format(new Date(`${event.event_date.slice(0, 10)}T12:00:00`))}</span><strong>{new Date(`${event.event_date.slice(0, 10)}T12:00:00`).getDate()}</strong></div>
        <div className="event-card-details">
          <h3>{event.name}</h3>
          <p>{formatEventDate(event.event_date)} <span>·</span> {formatEventTime(event.start_time)}</p>
          {event.venue && <p className="event-card-venue">⌖ {event.venue}</p>}
          {event.notes && <p className="event-card-notes">{event.notes}</p>}
        </div>
        <div className="event-card-actions">
          <button className="account-text-button" disabled={busyEventId === event.id || saving} onClick={() => editEvent(event)} type="button">Edit</button>
          <button className="guest-remove-button" disabled={busyEventId === event.id || saving} onClick={() => void removeEvent(event)} type="button">{busyEventId === event.id ? "Removing…" : "Remove"}</button>
        </div>
      </article>
    );
  }

  return (
    <main className="workspace-page">
      <header className="dashboard-topbar">
        <Link className="account-brand" href="/" aria-label="Make My Marriage home"><span className="account-brand-mark">✦</span><span>Make My Marriage</span></Link>
        <nav className="dashboard-nav" aria-label="Workspace navigation"><Link className="dashboard-nav-link" href="/dashboard">Overview</Link><span className="dashboard-nav-active">Events</span><Link className="dashboard-nav-link" href="/dashboard/guests">Guests</Link><span className="dashboard-nav-muted">Your wedding</span></nav>
        <div className="dashboard-user"><span className="dashboard-avatar">{user?.email.slice(0, 1).toUpperCase()}</span><span>{user?.email}</span><button className="account-text-button" onClick={signOut} type="button">Sign out</button></div>
      </header>

      <div className="dashboard-main events-main">
        <div className="guest-page-heading">
          <div><p className="eyebrow">THE DAYS THAT MAKE IT YOURS</p><h1>Your celebrations</h1><p className="dashboard-location">{wedding.bride_name} &amp; {wedding.groom_name} <span>·</span> Keep every wedding event in one place.</p></div>
          <Link className="workspace-button workspace-button-light guest-back-link" href="/dashboard">← Back to overview</Link>
        </div>

        <div className="events-workspace-grid">
          <section className="dashboard-panel event-form-panel">
            <div className="guest-panel-heading"><span className="invite-illustration">⌖</span><div><p className="eyebrow">PLAN THE MOMENTS</p><h2>{editingEventId ? "Edit celebration" : "Add a celebration"}</h2></div></div>
            <p className="panel-copy">Add the moments you’re bringing everyone together for. You can fill in the details as they take shape.</p>
            <form className="event-form" onSubmit={saveEvent}>
              <div><label htmlFor="event-name">Celebration name</label><input id="event-name" autoComplete="off" maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="e.g. Mehendi" required value={name} /></div>
              <div className="event-form-pair">
                <div><label htmlFor="event-date">Date</label><input id="event-date" onChange={(event) => setEventDate(event.target.value)} required type="date" value={eventDate} /></div>
                <div><label htmlFor="event-time">Start time <span className="optional-label">OPTIONAL</span></label><input id="event-time" onChange={(event) => setStartTime(event.target.value)} type="time" value={startTime} /></div>
              </div>
              <div><label htmlFor="event-venue">Venue <span className="optional-label">OPTIONAL</span></label><input id="event-venue" autoComplete="street-address" maxLength={160} onChange={(event) => setVenue(event.target.value)} placeholder="City or venue" value={venue} /></div>
              <div><label htmlFor="event-notes">Notes <span className="optional-label">OPTIONAL</span></label><textarea id="event-notes" maxLength={500} onChange={(event) => setNotes(event.target.value)} placeholder="Anything you’d like to remember about this event…" rows={3} value={notes} /></div>
              <button className="workspace-button workspace-button-dark" disabled={saving || eventsLoadFailed} type="submit">{saving ? "Saving celebration…" : editingEventId ? "Save changes" : "Add celebration"}<span aria-hidden="true">→</span></button>
              {editingEventId && <button className="account-text-button event-cancel-button" disabled={saving} onClick={resetForm} type="button">Cancel editing</button>}
            </form>
            <p className="guest-form-note">Celebration details are shared with the people invited to this wedding workspace.</p>
          </section>

          <section className="dashboard-panel event-list-panel" aria-labelledby="events-list-title">
            <div className="guest-list-heading"><div><p className="eyebrow">YOUR WEDDING DAYS</p><h2 id="events-list-title">Celebrations <span>{events.length}</span></h2></div></div>
            {eventsLoadFailed ? (
              <div className="guest-empty"><strong>Your celebrations couldn’t be loaded.</strong><p>Try again before making changes so your event list stays up to date.</p><button className="account-text-button" onClick={() => window.location.reload()} type="button">Retry loading celebrations</button></div>
            ) : events.length === 0 ? (
              <div className="guest-empty"><span>⌖</span><strong>Your celebrations start here.</strong><p>Add a date for Mehendi, Sangeet, the wedding, or any moment you’re planning together.</p></div>
            ) : (
              <div className="event-groups">
                {upcomingEvents.length > 0 && <section className="event-group" aria-label="Upcoming celebrations"><div className="event-group-heading"><h3>Upcoming</h3><span>{upcomingEvents.length}</span></div>{upcomingEvents.map(renderEvent)}</section>}
                {pastEvents.length > 0 && <section className="event-group event-past-group" aria-label="Past celebrations"><div className="event-group-heading"><h3>Past</h3><span>{pastEvents.length}</span></div>{pastEvents.map(renderEvent)}</section>}
                {upcomingEvents.length === 0 && <p className="event-past-note">You’ve planned all your current celebrations. Add another whenever something new takes shape.</p>}
              </div>
            )}
            {(feedback || error) && <p className={error ? "account-feedback account-error" : "account-feedback"} role={error ? "alert" : "status"}>{error || feedback}</p>}
            {events.length > 0 && <p className="guest-list-note">Event dates and details are shared with everyone in this wedding workspace.</p>}
          </section>
        </div>

        <footer className="dashboard-footer"><span>Made for two of you, and everyone you love.</span><span>Only invited people can see this workspace.</span></footer>
      </div>
    </main>
  );
}
