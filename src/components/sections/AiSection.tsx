export function AiSection() {
  return (
    <div id="ai" className="section">
      <div className="section__inner o-container">
        <div id="ai-pre">
          <h2>
            isn&rsquo;t just <br />a coaster.
          </h2>
          <div className="body1">
            <span>Oryzo isn&rsquo;t just a </span>
            <span>coaster. It&rsquo;s the result </span>
            <span>of unprecedented AI* </span>
            <span>breakthroughs.</span>
          </div>
        </div>
        <div id="ai-header">
          <h1 id="ai-title">
            Powered by AI<sup>*</sup>
          </h1>
          <h4 id="ai-tagline">Oryzo-1</h4>
        </div>
        <div id="ai-instruction" className="sub2 desktop-only">
          <svg id="ai-instruction-icon" aria-hidden="true">
            <use href="#hand-tmpl" />
          </svg>
          <div className="o-dashline" />
          <div id="ai-instruction-text">Try to hover hand</div>
        </div>
        <div id="ai-desc" className="sub1">
          <span>AI fills in the gaps.</span>
          <span> We said high five.</span>
          <span> It heard six.</span>
        </div>
        <div id="ai-disclaimer-wrapper">
          <div className="o-dashline" />
          <div id="ai-disclaimer" className="sub2">
            <span>* Adobe</span>
            <span> Illustrator</span>
          </div>
        </div>
      </div>
    </div>
  );
}
