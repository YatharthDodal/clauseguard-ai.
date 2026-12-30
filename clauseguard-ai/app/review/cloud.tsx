"use client";
import { Cloud as CloudIcon } from "lucide-react";

import { createClient } from "@supabase/supabase-js";
import { useState, useEffect } from "react";
import type { RecordData } from "./desk";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createClient(url, key) : null;
export function Cloud({
  current,
  restore,
}: {
  current: RecordData;
  restore: (r: RecordData) => void;
}) {
  const [email, setEmail] = useState(""),
    [user, setUser] = useState(""),
    [message, M] = useState(""),
    [rows, R] = useState<{ id: string; payload: RecordData }[]>([]);
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_, session) => {
      setUser(session?.user.email || "");
      if (!session) R([]);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function load() {
    const { error, data } = await client!
      .from("clauseguard_reviews")
      .select("id,payload")
      .order("created_at", { ascending: false });
    if (error) M(error.message);
    else R(data);
  }
  useEffect(() => {
    if (user) void load();
  }, [user]);
  if (!client) return null;
  return (
    <section className="cloudPanel">
      <div className="cloudHeading">
        <CloudIcon />
        <div>
          <h2>Private cloud snapshots</h2>
          <p>Sign in to save and reopen your reviews across devices.</p>
        </div>
      </div>
      {!user ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const { error } = await client.auth.signInWithOtp({
              email,
              options: { emailRedirectTo: location.origin + "/review" },
            });
            M(error?.message || "Check your email for the sign-in link.");
          }}
        >
          <input
            type="email"
            placeholder="Work email"
            aria-label="Work email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="primary">Send sign-in link</button>
        </form>
      ) : (
        <>
          <p>
            {user} · Cloud copies include text, playbook, findings and decision
            history. Original attachments stay on this device.
          </p>
          <div className="actions">
            <button
              onClick={async () => {
                await client.auth.signOut();
                M("");
              }}
            >
              Sign out
            </button>
            <button
              disabled={!current.lines.length || !!current.demo}
              onClick={async () => {
                if (
                  !confirm(
                    "Upload the current review and its contract text to your account?",
                  )
                )
                  return;
                const { error } = await client
                  .from("clauseguard_reviews")
                  .insert({ payload: current });
                M(error?.message || "Snapshot saved.");
                await load();
              }}
            >
              Save current review to cloud
            </button>
          </div>
          {rows.map(({ id, payload }) => (
            <div key={id} className="record">
              <div>
                {payload.title} · {new Date(payload.date).toLocaleString()}
              </div>
              <button onClick={() => restore(payload)}>Restore</button>
              <button
                onClick={async () => {
                  if (!confirm("Permanently delete this cloud snapshot?"))
                    return;
                  const { error } = await client
                    .from("clauseguard_reviews")
                    .delete()
                    .eq("id", id);
                  M(error?.message || "Deleted.");
                  await load();
                }}
              >
                Delete
              </button>
            </div>
          ))}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

