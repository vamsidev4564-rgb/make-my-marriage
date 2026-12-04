"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, type Guest, type GuestRSVPStatus, type User, type Wedding } from "@/lib/api";

type GuestFilter = "all" | GuestRSVPStatus;

const statusLabels: Record<GuestRSVPStatus, string> = {
  pending: "Awaiting RSVP",
  attending: "Attending",
  declined: "Can't attend",
};

export default function GuestsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [wedding, setWedding] = useState<Wedding | null>(null);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<GuestFilter>("all");
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [busyGuestId, setBusyGuestId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [listLoadFailed, setListLoadFailed] = useState(false);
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
        if (active) router.replace("/login?next=%2Fdashboard%2Fguests");
        return;
      }

      if (!currentWedding) return;
      try {
        const guestList = await api.guests(currentWedding.id);
        if (active) {
          setGuests(guestList.guests);
          setListLoadFailed(false);
          setError("");
        }
      } catch (loadError) {
        if (active) {
          setListLoadFailed(true);
          setError(loadError instanceof Error ? loadError.message : "Could not load the guest list.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspace();
    return () => { active = false; };
  }, [router]);

  const summary = useMemo(() => ({
    total: guests.length,
    attending: guests.filter((guest) => guest.rsvp_status === "attending").length,
    pending: guests.filter((guest) => guest.rsvp_status === "pending").length,
    declined: guests.filter((guest) => guest.rsvp_status === "declined").length,
  }), [guests]);

  const visibleGuests = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return guests.filter((guest) => {
      const matchesStatus = filter === "all" || guest.rsvp_status === filter;
      const matchesSearch = !normalizedSearch
        || guest.name.toLocaleLowerCase().includes(normalizedSearch)
        || Boolean(guest.email?.toLocaleLowerCase().includes(normalizedSearch));
      return matchesStatus && matchesSearch;
    });
  }, [filter, guests, search]);

  async function addGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!wedding || listLoadFailed) return;
    setAdding(true);
    setError("");
    setFeedback("");
    try {
      const guest = await api.addGuest(wedding.id, { name: name.trim(), email: email.trim() || undefined });
      setGuests((current) => [...current, guest].sort((left, right) => left.name.localeCompare(right.name)));
      setName("");
      setEmail("");
      setFeedback(`${guest.name} was added to your guest list.`);
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Could not add this guest.");
    } finally {
      setAdding(false);
    }
  }

  async function updateRSVP(guest: Guest, rsvpStatus: GuestRSVPStatus) {
    if (!wedding || guest.rsvp_status === rsvpStatus) return;
    setBusyGuestId(guest.id);
    setError("");
    setFeedback("");
    try {
      const updatedGuest = await api.updateGuestRSVP(wedding.id, guest.id, rsvpStatus);
      setGuests((current) => current.map((item) => item.id === guest.id ? updatedGuest : item));
      setFeedback(`${guest.name}’s RSVP was updated.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update this RSVP.");
    } finally {
      setBusyGuestId(null);
    }
  }

  async function removeGuest(guest: Guest) {
    if (!wedding || !window.confirm(`Remove ${guest.name} from your guest list?`)) return;
    setBusyGuestId(guest.id);
    setError("");
    setFeedback("");
    try {
      await api.removeGuest(wedding.id, guest.id);
      setGuests((current) => current.filter((item) => item.id !== guest.id));
      setFeedback(`${guest.name} was removed from your guest list.`);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove this guest.");
    } finally {
      setBusyGuestId(null);
    }
  }

  async function signOut() {
    await api.logout().catch(() => undefined);
    router.replace("/");
  }

  if (loading || !wedding) {
    return <main className="workspace-page"><div className="workspace-loading workspace-loading-screen"><span className="loading-dot" /> {loading ? "Opening your guest list…" : "Taking you to your setup…"}</div></main>;
  }

  return (
    <main className="workspace-page">
      <header className="dashboard-topbar">
        <Link className="account-brand" href="/" aria-label="Make My Marriage home"><span className="account-brand-mark">✦</span><span>Make My Marriage</span></Link>
        <nav className="dashboard-nav" aria-label="Workspace navigation"><Link className="dashboard-nav-link" href="/dashboard">Overview</Link><Link className="dashboard-nav-link" href="/dashboard/events">Events</Link><span className="dashboard-nav-active">Guests</span><span className="dashboard-nav-muted">Your wedding</span></nav>
        <div className="dashboard-user"><span className="dashboard-avatar">{user?.email.slice(0, 1).toUpperCase()}</span><span>{user?.email}</span><button className="account-text-button" onClick={signOut} type="button">Sign out</button></div>
      </header>

      <div className="dashboard-main guest-main">
        <div className="guest-page-heading">
          <div><p className="eyebrow">THE PEOPLE AROUND YOU</p><h1>Your guest list</h1><p className="dashboard-location">{wedding.bride_name} &amp; {wedding.groom_name} <span>·</span> Keep every RSVP in one place.</p></div>
          <Link className="workspace-button workspace-button-light guest-back-link" href="/dashboard">← Back to overview</Link>
        </div>

        <section className="guest-summary-grid" aria-label="RSVP summary">
          <article className="guest-summary-card guest-summary-total"><span>ON YOUR LIST</span><strong>{summary.total}</strong><small>guests</small></article>
          <article className="guest-summary-card"><span>ATTENDING</span><strong>{summary.attending}</strong><small>confirmed</small></article>
          <article className="guest-summary-card"><span>AWAITING RSVP</span><strong>{summary.pending}</strong><small>still to hear from</small></article>
          <article className="guest-summary-card"><span>CAN’T ATTEND</span><strong>{summary.declined}</strong><small>declined</small></article>
        </section>

        <div className="guest-workspace-grid">
          <section className="dashboard-panel guest-form-panel">
            <div className="guest-panel-heading"><span className="invite-illustration">♡</span><div><p className="eyebrow">GROW YOUR LIST</p><h2>Add a guest</h2></div></div>
            <p className="panel-copy">Add someone you’d love to celebrate with. Their RSVP starts as awaiting.</p>
            <form className="guest-form" onSubmit={addGuest}>
              <div><label htmlFor="guest-name">Guest name</label><input id="guest-name" autoComplete="name" maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="e.g. Aisha Sharma" required value={name} /></div>
              <div><label htmlFor="guest-email">Email <span className="optional-label">OPTIONAL</span></label><input id="guest-email" autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder="guest@example.com" type="email" value={email} /></div>
              <button className="workspace-button workspace-button-dark" disabled={adding || listLoadFailed} type="submit">{adding ? "Adding guest…" : "Add to guest list"}<span aria-hidden="true">→</span></button>
            </form>
            <p className="guest-form-note">Guest details are only visible to the people invited to this wedding workspace.</p>
          </section>

          <section className="dashboard-panel guest-list-panel" aria-labelledby="guest-list-title">
            <div className="guest-list-heading"><div><p className="eyebrow">YOUR PEOPLE</p><h2 id="guest-list-title">Guest list <span>{summary.total}</span></h2></div><div className="guest-filters"><label className="visually-hidden" htmlFor="guest-search">Search guests</label><input id="guest-search" onChange={(event) => setSearch(event.target.value)} placeholder="Search guests" type="search" value={search} /><label className="visually-hidden" htmlFor="guest-filter">Filter by RSVP</label><select id="guest-filter" onChange={(event) => setFilter(event.target.value as GuestFilter)} value={filter}><option value="all">All RSVPs</option><option value="pending">Awaiting RSVP</option><option value="attending">Attending</option><option value="declined">Can’t attend</option></select></div></div>

            {listLoadFailed ? (
              <div className="guest-empty"><strong>Your guest list couldn’t be loaded.</strong><p>Try again before making changes so the list and totals stay up to date.</p><button className="account-text-button" onClick={() => window.location.reload()} type="button">Retry loading guest list</button></div>
            ) : guests.length === 0 ? (
              <div className="guest-empty"><span>♡</span><strong>Your list starts here.</strong><p>Add the first guest, then update their RSVP as replies come in.</p></div>
            ) : visibleGuests.length === 0 ? (
              <div className="guest-empty"><strong>No guests match this view.</strong><p>Try another search or RSVP filter.</p></div>
            ) : (
              <div className="guest-table-scroll"><table className="guest-table"><thead><tr><th scope="col">Guest</th><th scope="col">RSVP</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
                {visibleGuests.map((guest) => (
                  <tr key={guest.id}>
                    <td><div className="guest-name-cell"><span className="guest-avatar">{guest.name.slice(0, 1).toUpperCase()}</span><span><strong>{guest.name}</strong><small>{guest.email || "Email not added"}</small></span></div></td>
                    <td><label className="visually-hidden" htmlFor={`rsvp-${guest.id}`}>RSVP for {guest.name}</label><select className={`guest-status-select guest-status-${guest.rsvp_status}`} disabled={busyGuestId === guest.id} id={`rsvp-${guest.id}`} onChange={(event) => void updateRSVP(guest, event.target.value as GuestRSVPStatus)} value={guest.rsvp_status}><option value="pending">{statusLabels.pending}</option><option value="attending">{statusLabels.attending}</option><option value="declined">{statusLabels.declined}</option></select></td>
                    <td><button aria-label={`Remove ${guest.name}`} className="guest-remove-button" disabled={busyGuestId === guest.id} onClick={() => void removeGuest(guest)} type="button">Remove</button></td>
                  </tr>
                ))}
              </tbody></table></div>
            )}

            {(feedback || error) && <p className={error ? "account-feedback account-error" : "account-feedback"} role={error ? "alert" : "status"}>{error || feedback}</p>}
            {guests.length > 0 && <p className="guest-list-note">RSVP changes are shared with everyone in this wedding workspace.</p>}
          </section>
        </div>

        <footer className="dashboard-footer"><span>Made for two of you, and everyone you love.</span><span>Only invited people can see this workspace.</span></footer>
      </div>
    </main>
  );
}
