(() => {
  const pageDataEl = document.getElementById("page-data");
  const rankingList = document.getElementById("ranking-list");
  const rankedIdsInput = document.getElementById("ranked-ids");
  const votersCountEl = document.getElementById("voters-count");
  const progressFillEl = document.getElementById("progress-fill");
  const submitBtn = document.querySelector(".voting-actions button[type='submit']");

  if (!pageDataEl || !rankingList || !rankedIdsInput) return;

  let pageData = {};
  try {
    pageData = JSON.parse(pageDataEl.textContent);
  } catch (error) {
    console.warn("[WTM] Could not parse page data:", error);
    return;
  }

  const ROOM_CODE = pageData.roomCode || "";
  const POLL_MS = 3000;

  // ── Countdown timer ────────────────────────────────────────────
  let deadline = pageData.phaseDeadline ? new Date(pageData.phaseDeadline) : null;
  let serverOffset = pageData.serverNow ? new Date(pageData.serverNow) - Date.now() : 0;
  const timerEl = document.getElementById("phase-timer");

  function updateTimer() {
    if (!deadline || !timerEl) return;
    const nowServer = Date.now() + serverOffset;
    const remaining = Math.max(0, Math.floor((deadline - nowServer) / 1000));
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    timerEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    timerEl.classList.toggle("timer--urgent", remaining <= 30 && remaining > 0);
    if (remaining === 0) {
      timerEl.textContent = "00:00";
      autoSubmitRanking();
      pollStatus();
    }
  }

  setInterval(updateTimer, 1000);
  updateTimer();

  // When the timer hits zero, submit whatever order is on screen, unless the
  // current order has already been saved ("Submitted!" state).
  var autoSubmitted = false; // var: updateTimer() runs once before this line
  function autoSubmitRanking() {
    if (autoSubmitted || !submitBtn) return;
    if (submitBtn.classList.contains("btn--submitted") || submitBtn.disabled) return;
    autoSubmitted = true;
    syncRankingState();
    submitBtn.closest("form").requestSubmit();
  }

  function getRankItems() {
    return Array.from(rankingList.querySelectorAll(".rank-item"));
  }

  function syncRankingState() {
    const items = getRankItems();

    items.forEach((item, index) => {
      const numberEl = item.querySelector(".rank-number");
      if (numberEl) {
        numberEl.textContent = String(index + 1);
      }
    });

    rankedIdsInput.value = items.map((item) => item.dataset.id).join(",");
  }

  // ── Draft autosave ─────────────────────────────────────────────
  // Sends the current order to the server shortly after every change, so the
  // order still counts if this tab is closed or the phone is locked when the
  // timer ends. Drafts only become ballots if the person never presses Submit.
  let draftTimer = null;
  function sendDraft() {
    if (!ROOM_CODE) return;
    syncRankingState();
    fetch(`/room/${ROOM_CODE}/voting/draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ranked_ids: rankedIdsInput.value }),
      keepalive: true,
    }).catch(() => {});
  }
  function scheduleDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(sendDraft, 600);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && draftTimer) {
      clearTimeout(draftTimer);
      draftTimer = null;
      sendDraft();
    }
  });

  function resetSubmitButton() {
    // Called after every user reorder (arrows and drag-and-drop).
    scheduleDraft();
    if (!submitBtn || !submitBtn.classList.contains("btn--submitted")) return;
    submitBtn.classList.replace("btn--submitted", "btn--primary");
    submitBtn.textContent = "Submit Ranking";
  }

  function animateSwap(a, aRect, b, bRect) {
    const aDelta = aRect.top - a.getBoundingClientRect().top;
    const bDelta = bRect.top - b.getBoundingClientRect().top;
    const opts = { duration: 200, easing: "ease-out" };
    a.style.position = "relative";
    a.style.zIndex = "1";
    const anim = a.animate([{ transform: `translateY(${aDelta}px)` }, { transform: "translateY(0)" }], opts);
    b.animate([{ transform: `translateY(${bDelta}px)` }, { transform: "translateY(0)" }], opts);
    anim.onfinish = () => {
      a.style.position = "";
      a.style.zIndex = "";
    };
  }

  function moveItem(item, direction) {
    if (!item) return;

    if (direction === "up") {
      const prev = item.previousElementSibling;
      if (prev) {
        const itemRect = item.getBoundingClientRect();
        const prevRect = prev.getBoundingClientRect();
        rankingList.insertBefore(item, prev);
        syncRankingState();
        animateSwap(item, itemRect, prev, prevRect);
        resetSubmitButton();
      }
      return;
    }

    if (direction === "down") {
      const next = item.nextElementSibling;
      if (next) {
        const itemRect = item.getBoundingClientRect();
        const nextRect = next.getBoundingClientRect();
        rankingList.insertBefore(next, item);
        syncRankingState();
        animateSwap(item, itemRect, next, nextRect);
        resetSubmitButton();
      }
    }
  }

  rankingList.addEventListener("click", (event) => {
    const button = event.target.closest(".rank-arrow");
    if (!button) return;

    const item = button.closest(".rank-item");
    if (!item) return;

    const isUp = button.textContent.trim() === "▲";
    moveItem(item, isUp ? "up" : "down");
  });

  // ── Drag to reorder ────────────────────────────────────────────
  // Sortable handles mouse and touch alike. This replaced the HTML5
  // dragstart/dragover/drop handlers, which fire on no touch device at all —
  // phone users could only ever use the arrows below.
  //
  // delayOnTouchOnly + delay is what keeps the page scrollable: a quick
  // vertical swipe scrolls, a long press picks the row up. A mouse drag stays
  // immediate.
  if (window.Sortable) {
    window.Sortable.create(rankingList, {
      animation:           180,
      delay:               120,
      delayOnTouchOnly:    true,
      touchStartThreshold: 5,
      ghostClass:          "sortable-ghost",
      dragClass:           "dragging",
      onEnd() {
        syncRankingState();
        resetSubmitButton();
        // The native shell listens for this to fire a haptic tap.
        document.dispatchEvent(new CustomEvent("wtm:reordered"));
      },
    });
  } else {
    console.warn("[WTM] Sortable failed to load — reorder with the arrows.");
  }

  async function pollStatus() {
    if (!ROOM_CODE) return;

    try {
      const response = await fetch(`/api/room/${ROOM_CODE}/participants`, {
        headers: { Accept: "application/json" }
      });

      if (!response.ok) return;

      const data = await response.json();

      if (data.server_now) serverOffset = new Date(data.server_now) - Date.now();
      if (data.phase_deadline) deadline = new Date(data.phase_deadline);

      if (data.phase === "results") {
        window.location.href = `/room/${ROOM_CODE}/results`;
        return;
      }

      if (
        typeof data.voters_count === "number" &&
        typeof data.participants_count === "number"
      ) {
        if (votersCountEl) {
          votersCountEl.textContent = String(data.voters_count);
        }

        if (progressFillEl) {
          const pct = data.participants_count > 0
            ? Math.round((data.voters_count / data.participants_count) * 100)
            : 0;

          progressFillEl.style.width = `${pct}%`;
        }
      }
    } catch (error) {
      console.warn("[WTM] Poll failed:", error);
    }
  }

  if (progressFillEl) {
    progressFillEl.style.width = `${progressFillEl.dataset.pct || 0}%`;
  }

  // The button turns to "Submitted!" only when the server renders the page
  // after a successful save (has_voted), never optimistically on click.
  if (submitBtn) {
    submitBtn.closest("form").addEventListener("submit", () => {
      submitBtn.disabled = true;
      submitBtn.textContent = "Submitting…";
    });
  }

  syncRankingState();
  setInterval(pollStatus, POLL_MS);
})();