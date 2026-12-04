"use client";

import { createClient } from "@supabase/supabase-js";
import { useActionState, useEffect, useRef, useState } from "react";
import { updateSubLuck, updateMaxTickets, type EntrantActionState } from "./actions";

const initialState: EntrantActionState = {};

function asSubLuck(value: unknown): number | null {
  const luck = Number(value);
  if (!Number.isInteger(luck) || luck < 1 || luck > 10) {
    return null;
  }
  return luck;
}

function asMaxTickets(value: unknown): number | null {
  const tickets = Number(value);
  if (!Number.isInteger(tickets) || tickets < 1 || tickets > 999) {
    return null;
  }
  return tickets;
}

export function SettingsPanel({
  subLuck,
  maxTickets,
}: {
  subLuck: number;
  maxTickets: number;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [luck, setLuck] = useState({ saved: subLuck, draft: subLuck });
  const [tickets, setTickets] = useState({ saved: maxTickets, draft: String(maxTickets) });
  const [synced, setSynced] = useState({ subLuck, maxTickets });
  const [confirmingTickets, setConfirmingTickets] = useState(false);
  const ticketsSubmitReady = useRef(false);

  // Sync when server-side props change (e.g. after save + revalidation)
  if (subLuck !== synced.subLuck || maxTickets !== synced.maxTickets) {
    setSynced({ subLuck, maxTickets });
    setLuck({ saved: subLuck, draft: subLuck });
    setTickets({ saved: maxTickets, draft: String(maxTickets) });
    setConfirmingTickets(false);
  }

  const [luckState, luckAction, luckPending] = useActionState(updateSubLuck, initialState);
  const [ticketsState, ticketsAction, ticketsPending] = useActionState(updateMaxTickets, initialState);

  useEffect(() => {
    if (ticketsPending) {
      return;
    }
    ticketsSubmitReady.current = false;
    setConfirmingTickets(false);
  }, [ticketsPending]);

  // Realtime subscription to keep values live
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return;
    }

    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const channel = supabase
      .channel("raffle-state-settings")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "raffle_state" },
        (payload) => {
          const row = payload.new;
          const nextLuck = asSubLuck(row.sub_luck);
          if (nextLuck) {
            setLuck((current) => ({
              saved: nextLuck,
              draft: current.draft === current.saved ? nextLuck : current.draft,
            }));
          }
          const nextTickets = asMaxTickets(row.max_tickets);
          if (nextTickets) {
            setTickets((current) => ({
              saved: nextTickets,
              draft:
                current.draft === String(current.saved)
                  ? String(nextTickets)
                  : current.draft,
            }));
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  function openModal() {
    setConfirmingTickets(false);
    dialogRef.current?.showModal();
  }

  function closeModal() {
    dialogRef.current?.close();
  }

  const draftTickets = asMaxTickets(tickets.draft);
  const ticketsDirty = draftTickets !== null && draftTickets !== tickets.saved;

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="h-9 rounded-lg border border-zinc-300 px-3 text-sm cursor-pointer transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      >
        Settings
      </button>

      <dialog
        ref={dialogRef}
        className="m-0 h-screen w-screen max-h-screen max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent sm:w-auto sm:max-w-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeModal();
          }
        }}
        onClose={() => setConfirmingTickets(false)}
      >
        <div className="fixed right-0 top-0 h-screen w-full max-w-96 flex flex-col overflow-hidden rounded-l-xl border-l border-zinc-200 bg-background shadow-lg dark:border-zinc-800">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/50 px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <h2 className="text-lg font-medium">Settings</h2>
            <button
              type="button"
              onClick={closeModal}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-800"
              aria-label="Close"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-5 w-5"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-auto px-5 py-5 flex flex-col gap-6">

            {/* Subscriber luck */}
            <section className="flex flex-col gap-3">
              <div>
                <h3 className="text-sm font-medium">Subscriber luck</h3>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                  Subscribers&apos; tickets are multiplied by this value when drawing.
                </p>
              </div>
              <form action={luckAction} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm" htmlFor="settings-sub-luck">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    {luck.draft}×
                  </span>
                  <input
                    id="settings-sub-luck"
                    name="sub_luck"
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={luck.draft}
                    disabled={luckPending}
                    onChange={(event) => {
                      const next = asSubLuck(event.currentTarget.value);
                      if (next) {
                        setLuck((current) => ({ ...current, draft: next }));
                      }
                    }}
                    className="w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </label>
                <button
                  type="submit"
                  disabled={luckPending || luck.draft === luck.saved}
                  className="h-9 w-fit rounded-lg border border-zinc-300 px-3 text-sm cursor-pointer transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent dark:border-zinc-700 dark:hover:bg-zinc-800 dark:disabled:hover:bg-transparent"
                >
                  {luckPending ? "Saving…" : "Save"}
                </button>
                {luckState.error ? (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {luckState.error}
                  </p>
                ) : luckState.message && luck.draft === luck.saved && !luckPending ? (
                  <p role="status" className="text-xs text-green-700 dark:text-green-400">
                    {luckState.message}
                  </p>
                ) : null}
              </form>
            </section>

            <div className="border-t border-zinc-200 dark:border-zinc-800" />

            {/* Max tickets */}
            <section className="flex flex-col gap-3">
              <div>
                <h3 className="text-sm font-medium">Max tickets</h3>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                  The highest ticket count any entrant can hold. Saving a lower
                  value immediately reduces everyone above the cap to match.
                </p>
              </div>
              <form
                action={ticketsAction}
                onSubmit={(event) => {
                  if (!draftTickets || draftTickets === tickets.saved) {
                    event.preventDefault();
                    return;
                  }
                  if (draftTickets < tickets.saved && !ticketsSubmitReady.current) {
                    event.preventDefault();
                    setConfirmingTickets(true);
                    return;
                  }
                  ticketsSubmitReady.current = false;
                }}
                className="flex flex-col gap-3"
              >
                <div className="flex flex-col gap-1">
                  <label htmlFor="settings-max-tickets" className="text-sm text-zinc-600 dark:text-zinc-400">
                    Ticket cap (1–999)
                  </label>
                  <input
                    id="settings-max-tickets"
                    name="max_tickets"
                    type="number"
                    min={1}
                    max={999}
                    step={1}
                    value={tickets.draft}
                    disabled={ticketsPending}
                    onChange={(event) => {
                      setTickets((current) => ({ ...current, draft: event.target.value }));
                      setConfirmingTickets(false);
                    }}
                    className="h-9 w-32 rounded-lg border border-zinc-300 px-3 text-sm outline-none focus:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:focus:border-zinc-400"
                  />
                </div>

                {confirmingTickets && draftTickets !== null ? (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    <p className="font-medium">Are you sure?</p>
                    <p className="mt-0.5">
                      Anyone with more than {draftTickets} ticket
                      {draftTickets === 1 ? "" : "s"} will be immediately reduced
                      to {draftTickets}.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="submit"
                        disabled={ticketsPending}
                        onClick={() => {
                          ticketsSubmitReady.current = true;
                        }}
                        className="h-8 rounded-md bg-amber-700 px-3 text-xs font-medium text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-700 dark:hover:bg-amber-600"
                      >
                        {ticketsPending ? "Saving…" : "Confirm"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingTickets(false)}
                        className="h-8 rounded-md border border-zinc-300 px-3 text-xs transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={ticketsPending || !ticketsDirty}
                    className="h-9 w-fit rounded-lg border border-zinc-300 px-3 text-sm cursor-pointer transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent dark:border-zinc-700 dark:hover:bg-zinc-800 dark:disabled:hover:bg-transparent"
                  >
                    {ticketsPending ? "Saving…" : "Save"}
                  </button>
                )}

                {ticketsState.error ? (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {ticketsState.error}
                  </p>
                ) : ticketsState.message && !ticketsDirty && !ticketsPending && !confirmingTickets ? (
                  <p role="status" className="text-xs text-green-700 dark:text-green-400">
                    {ticketsState.message}
                  </p>
                ) : null}
              </form>
            </section>

          </div>
        </div>
      </dialog>
    </>
  );
}
