import { t } from "./i18n.mjs";
import { soundProfile, nextSoundProfile } from "./typing-sounds.mjs";
import { Lifetime } from "./lifetime.mjs";
export function createSoundControls({
  audio,
  isWriting,
  storageKey,
  root = document,
}) {
  const $ = (s) => root.querySelector(s);
  const lifetime = new Lifetime();
  const listen = lifetime.listen.bind(lifetime);
  function soundUI() {
    $(".sound-settings").dataset.muted = String(!audio.desired);
    $(".sound-settings summary").setAttribute(
      "aria-label",
      `${t("Sound settings")} · ${t(audio.desired ? "Sound on" : "Sound off")}`,
    );
    $("#sound").setAttribute("aria-pressed", String(!audio.desired));
    $("#sound").setAttribute(
      "aria-label",
      audio.desired ? t("Mute keyboard sound") : t("Enable keyboard sound"),
    );
    $("#sound").title = audio.desired
      ? t(
          "Keyboard sound is on; your browser may need a click or keypress to enable audio.",
        )
      : t("Keyboard sound is off.");
    $("#sound-label").textContent = audio.desired
      ? t("Sound on")
      : t("Sound off");
  }
  listen($("#sound"), "click", () => {
    audio.toggle();
    soundUI();
  });
  function profileUI() {
    const profile = soundProfile(audio.profile),
      next = nextSoundProfile(audio.profile);
    $("#keyboard-profile").dataset.profile = profile.id;
    $("#keyboard-profile").setAttribute(
      "aria-label",
      t("Typing sound: {current}. Switch to {next}", {
        current: profile.label,
        next: next.label,
      }),
    );
    $("#keyboard-profile").title = t(
      "{label} — {description}. Click for {next}.",
      {
        label: profile.label,
        description: t(profile.description),
        next: next.label,
      },
    );
    $("#keyboard-profile-label").textContent = profile.label;
  }
  listen($("#keyboard-profile"), "click", async () => {
    const profile = audio.cycleProfile();
    try {
      localStorage.setItem(storageKey, profile.id);
    } catch {
      /* Selection still works without storage. */
    }
    profileUI();
    await audio.unlock();
    // A single idle preview makes the selector audible without restarting the thought.
    if (!isWriting() && audio.profile === profile.id)
      audio.tap({ strength: 0.36, hand: 0, finger: 1 });
  });
  listen(document, "pointerdown", (event) => {
    if (!event.target.closest(".sound-settings"))
      $(".sound-settings").open = false;
  });
  listen(document, "keydown", (event) => {
    if (event.key === "Escape" && $(".sound-settings").open) {
      $(".sound-settings").open = false;
      $(".sound-settings summary").focus();
    }
  });

  return {
    refresh() {
      soundUI();
      profileUI();
    },
    dispose() {
      lifetime.dispose();
    },
  };
}
