"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTournamentStream } from "@/hooks/use-tournament-stream";
import type { TournamentEvent } from "@/server/realtime/events";
import { LiveStatus } from "./live-status";

interface LiveUpdatesProps {
  slug: string;
}

const REFRESH_DEBOUNCE_MS = 300;
const NOTICE_MS = 4_000;

type Timer = ReturnType<typeof setTimeout>;

const isReschedule = (event: TournamentEvent) =>
  event.type === "tournament.updated" && event.reason === "schedule";

/**
 * Re-renders the page (server data) when the tournament changes; shows the connection state,
 * and a short "Schedule updated" notice when the upcoming rounds were redrawn.
 */
export function LiveUpdates({ slug }: LiveUpdatesProps) {
  const router = useRouter();
  const refreshTimer = useRef<Timer | null>(null);
  const noticeTimer = useRef<Timer | null>(null);
  const [isNoticeShown, setIsNoticeShown] = useState(false);

  const refresh = () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => router.refresh(), REFRESH_DEBOUNCE_MS);
  };
  const showNotice = () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setIsNoticeShown(true);
    noticeTimer.current = setTimeout(() => setIsNoticeShown(false), NOTICE_MS);
  };
  useEffect(
    () => () => {
      for (const timer of [refreshTimer.current, noticeTimer.current]) {
        if (timer) clearTimeout(timer);
      }
    },
    [],
  );

  const status = useTournamentStream(slug, {
    onEvent: (event) => {
      refresh();
      if (isReschedule(event)) showNotice();
    },
    onResync: refresh,
  });
  return (
    <>
      <LiveStatus status={status} />
      {isNoticeShown && (
        <p
          role="status"
          className="bg-foreground text-background fixed inset-x-4 bottom-28 z-50 mx-auto max-w-sm rounded-xl px-4 py-3 text-center font-bold shadow-lg"
        >
          Schedule updated
        </p>
      )}
    </>
  );
}
