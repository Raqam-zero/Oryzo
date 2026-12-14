import Link from "next/link";

export function SiteHeader() {
  return (
    <header id="site-header" className="link-header">
      <Link id="site-header-logo" data-width="94" href="#hero" aria-label="ORYZO Home">
        <div>
          <svg viewBox="0 0 94 21">
            <use href="#logo-tmpl" />
          </svg>
        </div>
      </Link>

      <nav id="site-header-nav" className="desktop-only" aria-label="Primary">
        <ul>
          <li className="is-flipper" data-id="hero">
            <Link className="is-flipper-target" href="#hero">
              Intro
            </Link>
          </li>
          <li className="is-flipper" data-id="features">
            <Link className="is-flipper-target" href="#features">
              Features
            </Link>
          </li>
          <li className="is-flipper" data-id="testimonies">
            <Link className="is-flipper-target" href="#testimonies">
              Product
            </Link>
          </li>
          <li className="is-flipper" data-id="footer">
            <Link className="is-flipper-target" href="#contact">
              Contact
            </Link>
          </li>
        </ul>
        <div id="site-header-line" className="o-dashline" />
      </nav>

      <div id="site-header-mobile-menu" className="mobile-only">
        <div />
        <ul>
          <li data-id="hero">
            <Link href="#hero">Intro</Link>
          </li>
          <li data-id="features">
            <Link href="#features">Features</Link>
          </li>
          <li data-id="testimonies">
            <Link href="#testimonies">Product</Link>
          </li>
          <li data-id="footer">
            <Link href="#contact">Contact</Link>
          </li>
        </ul>
        <div id="site-header-mobile-bottom">
          <div className="sub2">general enquires:</div>
          <a className="sub1" href="mailto:hello@lusion.co" target="_blank" rel="noreferrer">
            hello@lusion.co
          </a>
        </div>
      </div>

      <div id="site-header-mobile-btn" className="mobile-only" role="button" tabIndex={0}>
        <span>Menu</span>
        <span>Close</span>
      </div>
      <div id="site-header-blocker" />
    </header>
  );
}
