import { useEffect, useRef, useState } from "react";

/**
 * useIdleTimer Hook
 * 
 * @param {number} timeoutMs Total idle time before action is triggered (default 15 minutes)
 * @param {number} warningMs Time before timeout to show warning/start countdown (default 2 minutes)
 * @param {function} onTimeout Callback triggered when the total idle time is reached
 */
export function useIdleTimer({
  timeoutMs: rawTimeoutMs = 15 * 60 * 1000,
  warningMs: rawWarningMs = 2 * 60 * 1000,
  onTimeout,
  enabled = true,
}) {
  // Callers derive these from server-provided session settings, so a 0, negative,
  // or non-numeric value must not be trusted into the scheduling maths below.
  const timeoutMs =
    Number.isFinite(rawTimeoutMs) && rawTimeoutMs > 0 ? rawTimeoutMs : 15 * 60 * 1000;
  const warningMs =
    Number.isFinite(rawWarningMs) && rawWarningMs > 0 && rawWarningMs < timeoutMs
      ? rawWarningMs
      : Math.min(2 * 60 * 1000, Math.floor(timeoutMs / 2));

  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(Math.floor(warningMs / 1000));

  const timeoutTimerRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const onTimeoutRef = useRef(onTimeout);

  // Keep callback updated to avoid closure issues
  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  const showWarningRef = useRef(showWarning);
  useEffect(() => {
    showWarningRef.current = showWarning;
  }, [showWarning]);

  const resetTimer = () => {
    // Clear existing timers
    if (timeoutTimerRef.current) clearTimeout(timeoutTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

    setShowWarning(false);
    setCountdown(Math.floor(warningMs / 1000));

    if (!enabled) {
      return;
    }

    // A timeout shorter than the warning window yields a negative delay, which
    // setTimeout treats as 0: the warning fires instantly, the countdown drains and
    // logs the user straight out, and after signing back in it repeats — a logout
    // loop that looks like the page refreshing by itself. Never schedule below 1s.
    const warningTriggerDelay = Math.max(timeoutMs - warningMs, 1000);

    timeoutTimerRef.current = setTimeout(() => {
      setShowWarning(true);
      startCountdown();
    }, warningTriggerDelay);
  };

  const startCountdown = () => {
    let remaining = Math.floor(warningMs / 1000);
    setCountdown(remaining);

    countdownIntervalRef.current = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);

      if (remaining <= 0) {
        clearInterval(countdownIntervalRef.current);
        if (onTimeoutRef.current) {
          onTimeoutRef.current();
        }
      }
    }, 1000);
  };

  // Keep resetTimer function updated in a ref so useEffect listeners use a stable callback
  const resetTimerRef = useRef(resetTimer);
  useEffect(() => {
    resetTimerRef.current = resetTimer;
  }, [resetTimer]);

  useEffect(() => {
    // List of events that define user activity
    const activityEvents = [
      "mousemove",
      "keydown",
      "mousedown",
      "touchstart",
      "scroll",
      "click",
    ];

    const handleActivity = () => {
      // If warning modal is already showing, we don't automatically reset the timer 
      // on trivial movement, requiring the user to explicitly interact with the modal.
      if (!showWarningRef.current) {
        resetTimerRef.current();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleActivity();
      }
    };

    // Bind event listeners
    activityEvents.forEach((event) => {
      window.addEventListener(event, handleActivity);
    });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Initial start
    resetTimerRef.current();

    // Cleanup
    return () => {
      if (timeoutTimerRef.current) clearTimeout(timeoutTimerRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

      activityEvents.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [timeoutMs, warningMs, enabled]);

  return {
    showWarning,
    countdown,
    resetTimer,
  };
}
