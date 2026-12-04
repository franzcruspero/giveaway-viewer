"use client";

import { createClient } from "@supabase/supabase-js";
import { useActionState, useEffect, useState } from "react";
import { endRaffle, resetEntries, type EntrantActionState } from "./actions";
import { ClearAllButton } from "./clear-all-button";
import { ConfirmButton } from "./confirm-button";
import type { RaffleStatus } from "@/lib/supabase";

const initialState: EntrantActionState = {};

function asStatus(value: unknown): RaffleStatus | null {
  if (value === "open" || value === "closed" || value === "ended") {
    return value;
  }
  return null;
}

function asSubLuck(value: unknown): number | null {
  const luck = Number(value);
  if (!Number.isInteger(luck) || luck < 1 || luck > 10) {
    return null;
  }
  return luck;
}

function asMaxTickets(value: unknown): number | null {
  const tickets = Number(value);
  if (!Number.isInteger(tickets) || tickets < 1) {
    return null;
  }
  return tickets;
}

export function RaffleControls({
  status,
  winnerCount,
  subLuck,
  maxTickets,
}: {
  status: RaffleStatus;
  winnerCount: number;
  subLuck: number;
  maxTickets: number;
}) {
  const [liveStatus, setLiveStatus] = useState(status);
  const [liveCount, setLiveCount] = useState(winnerCount);
  const [liveLuck, setLiveLuck] = useState(subLuck);
  const [liveMaxTickets, setLiveMaxTickets] = useState(maxTickets);
  const [synced, setSynced] = useState({ status, winnerCount, subLuck, maxTickets });
  if (
    status !== synced.status ||
    winnerCount !== synced.winnerCount ||
    subLuck !== synced.subLuck ||
    maxTickets !== synced.maxTickets
  ) {
    setSynced({ status, winnerCount, subLuck, maxTickets });
    setLiveStatus(status);
    setLiveCount(winnerCount);
    setLiveLuck(subLuck);
    setLiveMaxTickets(maxTickets);
  }

  const [endState, endAction, endPending] = useActionState(
    endRaffle,
    initialState,
  );
  const [resetState, resetAction, resetPending] = useActionState(
    resetEntries,
    initialState,
  );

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
      .channel("raffle-state-controls")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "raffle_state" },
        (payload) => {
          const row = payload.new;
          const nextStatus = asStatus(row.status);
          if (nextStatus) {
            setLiveStatus(nextStatus);
          }
          const count = Number(row.winner_count);
          if (Number.isInteger(count) && count >= 1) {
            setLiveCount(count);
          }
          const nextLuck = asSubLuck(row.sub_luck);
          if (nextLuck) {
            setLiveLuck(nextLuck);
          }
          const nextMaxTickets = asMaxTickets(row.max_tickets);
          if (nextMaxTickets) {
            setLiveMaxTickets(nextMaxTickets);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const winnerLabel = `${liveCount} ${liveCount === 1 ? "winner" : "winners"}`;
  const statusLabel =
    liveStatus === "open"
      ? "Raffle is open"
      : liveStatus === "closed"
        ? "Entries are closed"
        : "Raffle is ended";

  return (
    <div className="flex flex-col gap-2">
      {liveStatus === "ended" ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{statusLabel}</p>
      ) : (
        <>
          <form action={endAction} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">
                {statusLabel}
                <span className="text-zinc-600 dark:text-zinc-400">
                  {" "}
                  · {winnerLabel} · Subscriber luck {liveLuck}× · Max tickets {liveMaxTickets}
                </span>
              </p>
              <ConfirmButton
                title="End the raffle"
                description="Drawn winners are removed and everyone else is marked as a loser."
                confirmLabel="End raffle"
                tone="danger"
                disabled={endPending}
                className="h-9 rounded-lg border border-zinc-300 px-3 text-sm cursor-pointer transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent dark:border-zinc-700 dark:hover:bg-zinc-800 dark:disabled:hover:bg-transparent"
              >
                {endPending ? "Ending…" : "End raffle"}
              </ConfirmButton>
            </div>
          </form>
          <form action={resetAction}>
            <ConfirmButton
              title="Reset entries"
              description="New entrants with 1 ticket are removed. Returning entrants have 1 ticket removed and are moved back to previous losers. The raffle is reset to ended."
              confirmLabel="Reset entries"
              tone="danger"
              disabled={resetPending}
              className="h-9 rounded-lg border border-zinc-300 px-3 text-sm cursor-pointer transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent dark:border-zinc-700 dark:hover:bg-zinc-800 dark:disabled:hover:bg-transparent"
            >
              {resetPending ? "Resetting…" : "Reset entries"}
            </ConfirmButton>
          </form>
        </>
      )}
      {endState.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {endState.error}
        </p>
      ) : null}
      {resetState.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {resetState.error}
        </p>
      ) : null}
      <div className="mt-1 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <ClearAllButton />
      </div>
    </div>
  );
}
