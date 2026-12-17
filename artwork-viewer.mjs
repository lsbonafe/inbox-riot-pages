import { locale, t } from "./i18n.mjs";
import { Lifetime } from "./lifetime.mjs";
import { artworkInfo } from "./artwork-info.mjs";
import { placeArtworkLabel } from "./artwork-label.mjs";
const element = (tag, className) => {
  const el = document.createElement(tag);
  el.className = className;
  return el;
};

function setCaption(title, detail, prop) {
  title.textContent = t(artworkInfo(prop).title);
  const listening = prop.listening;
  detail.hidden = !listening;
  detail.textContent = "";
  if (!listening) return;

  const dates = new Intl.DateTimeFormat(locale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(new Date(listening.from), new Date(listening.through));
  detail.textContent = t(
    "My most-played track on Last.fm · {plays} · {dates}",
    {
      plays: t(listening.plays === 1 ? "{count} play" : "{count} plays", {
        count: String(listening.plays),
      }),
      dates,
    },
  );
}
export class ArtworkViewer {
  constructor({ host, menu, resolve, fallbackFocus, settings }) {
    this.resolve = resolve;
    this.fallbackFocus = fallbackFocus;
    this.settings = settings;
    this.life = new Lifetime();
    this.anchor = null;
    this.opener = null;
    this.timer = 0;
    this.hideTimer = 0;
    this.card = element("div", "artwork-hover");
    this.card.popover = "manual";
    this.card.setAttribute("role", "tooltip");
    this.cardCopy = element("div", "artwork-hover-copy");
    this.cardCopy.id = "artwork-hover-copy";
    this.cardTitle = element("p", "artwork-hover-title");
    this.cardDetail = element("p", "artwork-hover-detail");
    this.cardDetail.hidden = true;
    this.cardCopy.append(this.cardTitle, this.cardDetail);
    this.card.append(this.cardCopy);
    this.dialog = element("dialog", "artwork-dialog");
    this.dialog.setAttribute("aria-labelledby", "artwork-viewer-title");
    this.closeButton = element("button", "artwork-close");
    this.closeButton.type = "button";
    this.closeButton.textContent = "×";
    this.figure = element("figure", "artwork-figure");
    this.image = element("img", "artwork-image");
    const caption = element("figcaption", "artwork-caption");
    this.title = element("h2", "artwork-title");
    this.title.id = "artwork-viewer-title";
    this.detail = element("p", "artwork-detail");
    this.detail.id = "artwork-viewer-detail";
    this.detail.hidden = true;
    caption.append(this.title, this.detail);
    this.figure.append(this.image, caption);
    this.dialog.append(this.closeButton, this.figure);
    document.body.append(this.card, this.dialog);
    const listen = this.life.listen.bind(this.life);
    for (const root of [host, menu].filter(Boolean)) {
      listen(root, "pointerover", (e) => {
        const button = this.trigger(e.target);
        if (
          button &&
          e.pointerType !== "touch" &&
          !button.contains(e.relatedTarget)
        )
          this.schedule(button);
      });
      listen(root, "pointerout", (e) => {
        if (
          this.trigger(e.target) &&
          !this.card.contains(e.relatedTarget) &&
          !this.anchor?.contains(e.relatedTarget)
        )
          this.scheduleHide();
      });
      listen(root, "focusin", (e) => {
        const button = this.trigger(e.target);
        if (button) this.schedule(button, true);
      });
      listen(root, "focusout", (e) => {
        if (!this.card.contains(e.relatedTarget)) this.scheduleHide();
      });
      listen(root, "click", (e) => {
        const button = this.trigger(e.target);
        if (button) {
          e.preventDefault();
          this.open(button.dataset.artworkId, button);
        }
      });
    }
    listen(this.card, "pointerenter", () => clearTimeout(this.hideTimer));
    listen(this.card, "pointerleave", (e) => {
      if (!this.anchor?.contains(e.relatedTarget)) this.scheduleHide();
    });
    listen(this.card, "focusout", (e) => {
      if (!this.card.contains(e.relatedTarget)) this.scheduleHide();
    });
    listen(this.closeButton, "click", () => this.close());
    listen(this.dialog, "cancel", (e) => {
      e.preventDefault();
      this.close();
    });
    listen(this.dialog, "click", (e) => {
      if (e.target !== this.dialog) return;
      const r = this.dialog.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        this.close();
    });
    listen(document, "keydown", (e) => {
      if (e.key === "Escape" && !this.dialog.open) this.hideCard();
    });
    listen(window, "resize", () => this.hideCard());
    listen(window, "scroll", () => this.hideCard(), { passive: true });
    this.refresh();
  }
  trigger(target) {
    const button =
      target instanceof Element ? target.closest("[data-artwork-id]") : null;
    return button && button.dataset.available !== "false" && !button.inert
      ? button
      : null;
  }
  refresh() {
    this.closeButton.setAttribute("aria-label", t("Close artwork"));
    this.card.setAttribute("aria-label", t("Artwork details"));
    this.hideCard();
  }
  schedule(button, immediate = false) {
    clearTimeout(this.hideTimer);
    if (
      this.dialog.open ||
      (this.anchor === button && this.card.matches(":popover-open"))
    )
      return;
    this.hideCard();
    this.anchor = button;
    this.timer = setTimeout(
      () => {
        if (
          !this.anchor?.isConnected ||
          this.anchor.dataset.available === "false"
        )
          return this.hideCard();
        const prop = this.resolve(button.dataset.artworkId);
        if (!prop) return;
        setCaption(this.cardTitle, this.cardDetail, prop);
        button.setAttribute("aria-describedby", this.cardCopy.id);
        this.card.showPopover();
        this.position();
      },
      immediate ? 0 : this.settings.hoverDelayMs,
    );
  }
  scheduleHide() {
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(
      () => this.hideCard(),
      this.settings.hideDelayMs,
    );
  }
  position() {
    if (!this.card.matches(":popover-open")) return;
    if (!this.anchor?.isConnected || this.anchor.dataset.available === "false")
      return this.hideCard();
    const matrix = new DOMMatrixReadOnly(
      getComputedStyle(this.anchor).transform,
    );
    const angle = Math.atan2(matrix.b, matrix.a);
    const placement = placeArtworkLabel(
      this.anchor.getBoundingClientRect(),
      { width: this.anchor.offsetWidth, height: this.anchor.offsetHeight },
      { width: this.card.offsetWidth, height: this.card.offsetHeight },
      angle,
      { width: innerWidth, height: innerHeight },
    );
    this.card.style.left = placement.left + "px";
    this.card.style.top = placement.top + "px";
    this.card.style.transform = `rotate(${angle}rad)`;
  }
  hideCard() {
    clearTimeout(this.timer);
    clearTimeout(this.hideTimer);
    this.anchor?.removeAttribute("aria-describedby");
    this.anchor = null;
    if (this.card.matches(":popover-open")) this.card.hidePopover();
  }
  open(id, opener) {
    const prop = this.resolve(id);
    if (!prop) return;
    this.hideCard();
    const collection = opener.closest("details");
    this.opener = collection ? this.fallbackFocus() : opener;
    if (collection) collection.open = false;
    setCaption(this.title, this.detail, prop);
    if (prop.listening) {
      const { artist, name } = prop.listening;
      const search = new URL("https://www.google.com/search");
      search.searchParams.set("q", `${artist} ${name}`);
      const link = document.createElement("a");
      link.href = search.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = this.title.textContent;
      this.title.replaceChildren(link);
      this.dialog.setAttribute("aria-describedby", this.detail.id);
    } else this.dialog.removeAttribute("aria-describedby");
    this.image.src = prop.viewerSrc || prop.src;
    this.image.alt = t(prop.listening ? prop.credit : artworkInfo(prop).title);
    this.image.width = prop.viewerWidth || prop.imageWidth;
    this.image.height = prop.viewerHeight || prop.imageHeight;
    this.dialog.dataset.artworkId = id;
    if (!this.dialog.open) this.dialog.showModal();
    this.closeButton.focus({ preventScroll: true });
  }
  close(restoreFocus = true) {
    if (!this.dialog.open) return;
    const opener = this.opener;
    this.opener = null;
    this.dialog.close();
    this.image.removeAttribute("src");
    if (restoreFocus) {
      const target =
        opener?.isConnected && !opener.inert ? opener : this.fallbackFocus();
      target?.focus({ preventScroll: true });
    }
  }
  reset() {
    this.close(false);
    this.hideCard();
  }
  dispose() {
    this.reset();
    this.life.dispose();
    this.card.remove();
    this.dialog.remove();
  }
}
