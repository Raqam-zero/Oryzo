import { math } from "../core/math";
import { scrollManager } from "../core/scrollManager";
import { footerScene } from "../webgl/footerScene";
import { Section } from "../ui/sectionBase";
import { siteHeader } from "../ui/siteHeader";

const MAILCHIMP_URL =
  "https://lusion.us20.list-manage.com/subscribe/post?u=ea813c53ac6d7a0b76f2e36a1&id=44b41b41bf&v_id=4233&f_id=001e18e7f0";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let jpSeed = 0;

function jsonpRequest(
  url: string,
  cb: (err: Error | null, res?: { result?: string; msg?: string }) => void
) {
  const name = `__jp${jpSeed++}`;
  const timeoutId = window.setTimeout(() => {
    cleanup();
    cb(new Error("Timeout"));
  }, 60000);

  const script = document.createElement("script");
  const w = window as unknown as Record<string, unknown>;

  const cleanup = () => {
    if (script.parentNode) script.parentNode.removeChild(script);
    w[name] = () => {};
    window.clearTimeout(timeoutId);
  };

  w[name] = (data: { result?: string; msg?: string }) => {
    cleanup();
    cb(null, data);
  };

  const fullUrl = `${url}${url.includes("?") ? "&" : "?"}c=${encodeURIComponent(name)}`.replace(
    "?&",
    "?"
  );
  script.src = fullUrl;
  const firstScript = document.getElementsByTagName("script")[0] ?? document.head;
  firstScript.parentNode?.insertBefore(script, firstScript);
}

class NewsletterForm {
  isSendingRequest = false;
  domForm: HTMLFormElement;
  domInput: HTMLInputElement;
  domButton: HTMLButtonElement;
  domMessage: HTMLElement;
  private _onSubmitBound: (e: SubmitEvent) => void;

  constructor(
    form: HTMLFormElement,
    inputEl: HTMLInputElement,
    button: HTMLButtonElement,
    message: HTMLElement
  ) {
    this.domForm = form;
    this.domInput = inputEl;
    this.domButton = button;
    this.domMessage = message;
    this._onSubmitBound = this._onFormSubmit.bind(this);
    this.domForm.addEventListener("submit", this._onSubmitBound);
  }

  private _onFormSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (this.isSendingRequest) return;
    this._clearMessage();

    const email = String(new FormData(this.domForm).get("EMAIL") ?? "").trim();
    if (!EMAIL_REGEX.test(email)) {
      this._showError("Please enter a valid email address");
      this.domInput.setAttribute("aria-invalid", "true");
      return;
    }

    this.domInput.setAttribute("aria-invalid", "false");
    this.isSendingRequest = true;
    this._setLoadingState(true);

    const ajaxUrl = `${MAILCHIMP_URL.replace("/post?", "/post-json?")}&EMAIL=${encodeURIComponent(email)}`;
    jsonpRequest(ajaxUrl, (err, res) => {
      if (err || res?.result !== "success") {
        this._showError("Something went wrong, please try again");
      } else {
        if (res.msg?.includes("already subscribed")) {
          this._showSuccess("You are already subscribed!");
        } else {
          this._showSuccess("Almost there! Check your inbox");
        }
        this.domForm.reset();
        window.setTimeout(() => this._clearMessage(), 5000);
      }
      this.isSendingRequest = false;
      this._setLoadingState(false);
    });
  }

  private _setLoadingState(busy: boolean) {
    this.domButton.disabled = busy;
    this.domButton.setAttribute("aria-busy", busy ? "true" : "false");
  }

  private _showError(msg: string) {
    this.domMessage.textContent = msg;
    this.domMessage.classList.add("is-error");
    this.domMessage.classList.remove("is-success");
    this.domMessage.setAttribute("role", "alert");
  }

  private _showSuccess(msg: string) {
    this.domMessage.textContent = msg;
    this.domMessage.classList.add("is-success");
    this.domMessage.classList.remove("is-error");
    this.domMessage.setAttribute("role", "status");
  }

  private _clearMessage() {
    this.domMessage.textContent = "";
    this.domMessage.classList.remove("is-error", "is-success");
    this.domMessage.removeAttribute("role");
  }

  dispose() {
    this.domForm.removeEventListener("submit", this._onSubmitBound);
  }
}

class FooterSectionController extends Section {
  newsletterForm: NewsletterForm | null = null;
  domInner: HTMLElement | null = null;

  private _domLoveButton: HTMLButtonElement | null = null;
  private _domLoveButtonChildren: HTMLElement[] = [];
  private _domLoveCopiedSpan: HTMLSpanElement | null = null;
  private _onLoveClick?: () => void;

  override preInit(rootEl: HTMLElement) {
    super.preInit(rootEl, "footer");
    this.domInner = this.domContainer.querySelector(".section__inner");

    const form = document.getElementById("footer-newsletter-form") as HTMLFormElement | null;
    const emailInput = document.getElementById("footer-email-input") as HTMLInputElement | null;
    const submitBtn = document.getElementById("footer-email-btn") as HTMLButtonElement | null;
    const msgEl = document.getElementById("footer-newsletter-message");
    if (form && emailInput && submitBtn && msgEl) {
      this.newsletterForm = new NewsletterForm(form, emailInput, submitBtn, msgEl);
    }

    this._domLoveButton = document.querySelector<HTMLButtonElement>("#footer-love button");
    if (this._domLoveButton) {
      this._domLoveButtonChildren = Array.from(this._domLoveButton.children) as HTMLElement[];
      this._onLoveClick = () => {
        navigator.clipboard?.writeText("https://oryzo.ai/").catch(() => {});
        for (const child of this._domLoveButtonChildren) {
          child.style.display = "none";
        }
        if (this._domLoveCopiedSpan) this._domLoveCopiedSpan.style.display = "block";
        this._domLoveButton?.classList.add("copied");
        window.setTimeout(() => this._domLoveButton?.classList.remove("copied"), 500);
        window.setTimeout(() => {
          for (const child of this._domLoveButtonChildren) {
            child.style.display = "inline-block";
          }
          if (this._domLoveCopiedSpan) this._domLoveCopiedSpan.style.display = "none";
        }, 2000);
      };
      this._domLoveButton.addEventListener("click", this._onLoveClick);
    }
  }

  override init() {
    super.init();
    if (this._domLoveButton) {
      this._domLoveButtonChildren = Array.from(this._domLoveButton.children) as HTMLElement[];
      if (!this._domLoveCopiedSpan) {
        const span = document.createElement("span");
        span.textContent = "COPIED!";
        span.style.display = "none";
        this._domLoveButton.appendChild(span);
        this._domLoveCopiedSpan = span;
      }
    }
  }

  override resize(width: number, height: number) {
    super.resize(width, height);
  }

  override update(dt: number) {
    void dt;
    const r = scrollManager.getDomRange(this.domContainer);
    footerScene.activeRatio = math.fit(r.hideScreenOffset, -2, -1, 0, 1);
    if (r.showScreenOffset > 0) siteHeader.changeNav("footer");
  }

  dispose() {
    this.newsletterForm?.dispose();
    this._domLoveCopiedSpan?.remove();
    this._domLoveCopiedSpan = null;
    if (this._domLoveButton && this._onLoveClick) {
      this._domLoveButton.removeEventListener("click", this._onLoveClick);
    }
  }
}

export const footerSection = new FooterSectionController();
