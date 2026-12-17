// One request owns the video element. Late grants release their tracks immediately.
/** @param {HTMLVideoElement} video */
export function cameraFeed(video) {
  let generation = 0;
  /** @type {MediaStream|null} */
  let stream = null;
  function stop() {
    generation++;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.pause();
    video.srcObject = null;
    video.hidden = true;
  }
  return {
    stop,
    /** @param {()=>boolean} active */
    async start(active) {
      stop();
      const token = generation;
      if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
      try {
        const incoming = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "user" },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (token !== generation || !active()) {
          incoming.getTracks().forEach((track) => track.stop());
          return "cancelled";
        }
        stream = incoming;
        video.srcObject = stream;
        video.hidden = false;
        await video.play();
        return token === generation ? "live" : "cancelled";
      } catch (error) {
        if (token !== generation) return "cancelled";
        stop();
        const name = error instanceof Error ? error.name : "";
        if (name === "NotAllowedError") return "denied";
        if (name === "NotFoundError") return "missing";
        return "unavailable";
      }
    },
  };
}
export const cameraErrors = {
  unsupported: "Camera needs localhost or HTTPS in a supported browser.",
  denied: "Camera permission wasn’t granted. You can try again.",
  missing: "No camera found.",
  unavailable: "Camera unavailable. You can try again.",
};
