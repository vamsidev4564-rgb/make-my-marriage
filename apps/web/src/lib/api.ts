// Requests stay on the web origin; next.config.ts proxies them to the API.
const API_BASE_URL = "/api/v1";

export type User = { id: string; email: string };

export type Wedding = {
  id: string;
  bride_name: string;
  groom_name: string;
  wedding_date: string;
  location: string;
  description: string;
  members: { email: string; role: string; status: string }[];
  created_at: string;
};

export type GuestRSVPStatus = "pending" | "attending" | "declined";

export type Guest = {
  id: string;
  name: string;
  email: string | null;
  rsvp_status: GuestRSVPStatus;
  created_at: string;
  updated_at: string;
};

export type GuestSummary = {
  total: number;
  attending: number;
  pending: number;
  declined: number;
};

export type GuestList = { guests: Guest[]; summary: GuestSummary };

export type WeddingEvent = {
  id: string;
  name: string;
  event_date: string;
  start_time: string | null;
  venue: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type WeddingEventInput = {
  name: string;
  event_date: string;
  start_time: string | null;
  venue: string;
  notes: string;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new Error("We couldn’t reach the planning service. Make sure the API is running.");
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof body.detail === "string" ? body.detail : "Something went wrong. Please try again.");
  }
  return body as T;
}

export const api = {
  requestCode: (email: string) =>
    request<{ message: string; development_code?: string }>("/auth/request-otp", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  verifyCode: (email: string, code: string) =>
    request<User>("/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ email, otp: code, purpose: "login" }),
    }),
  currentUser: () => request<User>("/auth/me"),
  logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }),
  weddings: () => request<Wedding[]>("/weddings"),
  createWedding: (values: {
    bride_name: string;
    groom_name: string;
    wedding_date: string;
    location: string;
    description: string;
  }) => request<Wedding>("/weddings", { method: "POST", body: JSON.stringify(values) }),
  events: (weddingId: string) =>
    request<WeddingEvent[]>(`/weddings/${encodeURIComponent(weddingId)}/events`),
  createEvent: (weddingId: string, values: WeddingEventInput) =>
    request<WeddingEvent>(`/weddings/${encodeURIComponent(weddingId)}/events`, {
      method: "POST",
      body: JSON.stringify(values),
    }),
  updateEvent: (weddingId: string, eventId: string, values: WeddingEventInput) =>
    request<WeddingEvent>(
      `/weddings/${encodeURIComponent(weddingId)}/events/${encodeURIComponent(eventId)}`,
      { method: "PATCH", body: JSON.stringify(values) },
    ),
  removeEvent: (weddingId: string, eventId: string) =>
    request<void>(
      `/weddings/${encodeURIComponent(weddingId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE" },
    ),
  guests: (weddingId: string) =>
    request<GuestList>(`/weddings/${encodeURIComponent(weddingId)}/guests`),
  addGuest: (weddingId: string, values: { name: string; email?: string }) =>
    request<Guest>(`/weddings/${encodeURIComponent(weddingId)}/guests`, {
      method: "POST",
      body: JSON.stringify(values),
    }),
  updateGuestRSVP: (weddingId: string, guestId: string, rsvpStatus: GuestRSVPStatus) =>
    request<Guest>(
      `/weddings/${encodeURIComponent(weddingId)}/guests/${encodeURIComponent(guestId)}`,
      { method: "PATCH", body: JSON.stringify({ rsvp_status: rsvpStatus }) },
    ),
  removeGuest: (weddingId: string, guestId: string) =>
    request<void>(
      `/weddings/${encodeURIComponent(weddingId)}/guests/${encodeURIComponent(guestId)}`,
      { method: "DELETE" },
    ),
  invitePartner: (weddingId: string, email: string) =>
    request<{ email: string; invitation_url: string; expires_at: string }>(
      `/weddings/${encodeURIComponent(weddingId)}/partner-invitation`,
      { method: "POST", body: JSON.stringify({ email }) },
    ),
  acceptInvitation: (token: string) =>
    request<{ wedding_id: string }>(`/weddings/invitations/${encodeURIComponent(token)}/accept`, {
      method: "POST",
    }),
};
