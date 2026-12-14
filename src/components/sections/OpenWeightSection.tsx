export function OpenWeightSection() {
  return (
    <section id="open-weight" className="section">
      <div className="section__inner body2">
        <div id="open-weight-header">
          <h5 id="open-weight-tagline" className="sub2">Our SOTA Open Weight model</h5>
          <h2 id="open-weight-title">
            <svg viewBox="0 0 809 174">
              <use href="#logo-tmpl" />
            </svg>
            <svg viewBox="0 0 66 62">
              <path
                fill="currentColor"
                d="M65.132 0v61.077H52.22v-48.82h-.358l-13.986 8.768V9.573L52.994 0zM27.854 25.498v10.08H0v-10.08z"
              />
            </svg>
          </h2>
          <div id="open-weight-btns-wrapper">
            <a
              href="https://github.com/lusionltd/ORYZO-1/tree/main/paper.pdf"
              target="_blank"
              rel="noreferrer"
              className="btn is-dark is-flipper"
            >
              <svg viewBox="0 0 15 20">
                <path d="M3 0h2.228c1.093 0 2.245.393 3.327.987 1.09.598 2.159 1.428 3.098 2.368.94.94 1.767 2.006 2.364 3.092.591 1.077.983 2.221.983 3.303v6.75a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3Zm7.592 4.415a12.928 12.928 0 0 0-2.38-1.894c.025.156.038.316.038.479v2.25a1.5 1.5 0 0 0 1.5 1.5H12c.164 0 .325.013.481.038a12.956 12.956 0 0 0-1.889-2.373ZM4.5 10.5a.75.75 0 1 0 0 1.5h4a.75.75 0 1 0 0-1.5h-4Zm0 3a.75.75 0 1 0 0 1.5h6a.75.75 0 1 0 0-1.5h-6Z" />
              </svg>
              <span className="is-flipper-target">Paper</span>
            </a>
            <a
              href="https://github.com/lusionltd/ORYZO-1/tree/main/checkpoints"
              target="_blank"
              rel="noreferrer"
              className="btn is-dark is-flipper"
            >
              <svg viewBox="0 0 18 20">
                <path d="M2.84.888C4.387.33 6.477 0 8.75 0c2.272 0 4.362.33 5.91.888.772.277 1.449.626 1.947 1.05.496.421.893.99.893 1.692l-.001.077.001.043v12.165c0 .772-.418 1.38-.965 1.823-.54.438-1.265.768-2.06 1.019-1.597.503-3.679.743-5.725.743s-4.128-.24-5.725-.743c-.795-.25-1.52-.581-2.06-1.019C.418 17.295 0 16.687 0 15.915V3.75l.001-.043L0 3.63c0-.702.397-1.27.893-1.692.498-.424 1.176-.773 1.947-1.05ZM1.5 5.976V9.5c0 .664.574 1.363 2.022 1.926 1.386.54 3.287.824 5.228.824 1.941 0 3.842-.285 5.228-.824C15.426 10.863 16 10.164 16 9.5V5.976a7.22 7.22 0 0 1-1.504.703c-1.605.556-3.694.821-5.746.821-2.052 0-4.141-.265-5.746-.821A7.22 7.22 0 0 1 1.5 5.976Z" />
              </svg>
              <span className="is-flipper-target">MODEL (.OBJ)</span>
            </a>
            <a
              href="https://github.com/lusionltd/ORYZO-1"
              target="_blank"
              rel="noreferrer"
              className="btn is-dark is-flipper"
            >
              <svg viewBox="0 0 19 20">
                <path d="M17.206 3.783a2.664 2.664 0 0 1 .018-.356c.024-.23.063-.472.104-.736.024-.154.05-.316.073-.487.056-.397.12-.907.049-1.298-.034-.185-.133-.554-.49-.77-.39-.234-.79-.118-1.016-.013-.546.254-1.19.536-1.79.725-.3.094-.572.16-.8.188-.238.03-.382.016-.454-.005-.98-.29-2.042-.447-3.15-.447-.961 0-1.89.12-2.757.34-.394.1-.811.05-1.31-.115A10.72 10.72 0 0 1 4.629.373c-.182-.083-.374-.17-.582-.26-.285-.12-.65-.168-1.001.022-.314.17-.472.457-.553.662-.161.402-.2.93-.214 1.355-.008.255-.008.56-.01.83l-.001.452c-.001.137-.01.274-.023.41v.004C1.465 4.848 1 6.036 1 7.322c0 1.917 1.03 3.803 2.644 5.011.789.59 1.71 1.015 2.709 1.294a2.83 2.83 0 0 0-.352 1.327v.858H4.664c-.347 0-.801-.275-1.296-.817-.462-.506-.814-1.082-.976-1.348-.347-.572-.894-.894-1.55-.974a.75.75 0 0 0-.182 1.49c.243.03.363.12.45.263l.002.004c.166.272.58.956 1.148 1.576.535.587 1.375 1.306 2.404 1.306H6v1.438c0 .414.337.75.75.75h6.497a.75.75 0 0 0 .748-.75v-3.765c0-.492-.142-.983-.388-1.468.886-.275 1.708-.663 2.404-1.184 1.65-1.235 2.488-3.139 2.488-5.01 0-1.316-.485-2.527-1.294-3.54Z" />
              </svg>
              <span className="is-flipper-target">Code coming soon</span>
            </a>
          </div>
        </div>

        <div className="open-weight-article">
          <h5 className="open-weight-cat">Abstract</h5>
          <div className="open-weight-desc">
            We present <span>Oryzo-1</span>, an open-weight 3D model of a cork coaster for
            rendering, simulation, and gloriously unnecessary research. Oryzo-1 faithfully reproduces
            key coaster behaviors - table protection, perfect circularity, and passive thermal
            moderation under everyday beverage conditions. Released in clean OBJ format with baseline
            results on our own WoodenBench (a standardized evaluation suite conducted on a single
            desk and very possibly rigged by us). Limitations include heavy dependency on gravity,
            mugs, and human deployment.
          </div>
        </div>

        <div className="open-weight-article">
          <h5 className="open-weight-cat">Acknowledgements</h5>
          <div className="open-weight-desc">
            This website was single-shot espresso’d into existence by the creative team at Lusion.
          </div>
        </div>

        <div className="open-weight-article">
          <h5 className="open-weight-cat">Peer Review</h5>
          <div className="open-weight-desc">
            &quot;Oryzo-1 A0B is the best model out there. <span>Trust me bro</span>.&quot;
            <br />
            <span className="open-weight-article-small">- Anonymous LocalLLaMA Reddit user</span>
          </div>
        </div>

        <div className="open-weight-article">
          <h5 className="open-weight-cat">BibTeX</h5>
          <pre id="open-weight-bibtex">
            {`@misc{oryzo2026,
  title        = {Oryzo-1: Open-Weight Coaster Model},
  author       = {Lusion},
  year         = {2026},
  howpublished = {OBJ release},
  note         = {A high-fidelity 3D model of a cork coaster. Code: coming soon.
}`}
          </pre>
        </div>
      </div>
    </section>
  );
}
