export function EncryptionSection() {
  return (
    <div id="encryption" className="section">
      <div className="section__inner o-container">
        <div id="encryption-main">
          <div id="encryption-header">
            <div id="encryption-tagline" className="sub1">
              Secure communications simplified
            </div>
            <h2 id="encryption-title">
              Smart flip <br />
              encryption
            </h2>
            <div id="encryption-desc" className="body2">
              Write a message. Flip. Instantly secure - until <br />
              someone flips it back. Genius.
            </div>
          </div>
          <div id="encryption-field">
            <div className="encryption-field-line" />
            <div className="encryption-field-line" />
            <div className="encryption-field-line" />
            <div className="encryption-field-line" />
            <input
              type="text"
              id="encryption-field-input"
              defaultValue="ORYZO"
              maxLength={10}
              aria-label="Secret coaster message"
            />
          </div>
          <button type="button" id="encryption-field-flip-btn" className="btn is-active is-flipper">
            <span id="encryption-field-flip-btn-inner">
              <span className="is-flipper-target">Encode Message</span>
              <span className="is-flipper-target">Decode Message</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
