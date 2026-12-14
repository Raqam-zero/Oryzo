import Image from "next/image";

export function HeroSection() {
  return (
    <div id="hero" className="section">
      <div className="section__inner o-container">
        <div id="hero-top" className="sub1">
          <div id="hero-top-tagline">Made for mugs. Built for tables.</div>
          <div id="hero-logo-ref" />
        </div>
        <div id="hero-copy" className="body1">
          Designed to lift, insulate, and grip in all the right ways. Oryzo makes the simplest moment
          feel considered.
        </div>
        <div id="hero-card">
          <div id="hero-card-inner">
            <h4 id="hero-card-header">
              Designed
              <br /> by Lusion,
              <br /> the award-winning
              <br /> design studio.
            </h4>
            <div className="o-dashline desktop-only" />
            <div id="hero-card-desc" className="body2">
              <span>The world&apos;s most</span>
              <span> unnecessarily</span>
              <span> sophisticated cork coaster.</span>
            </div>
          </div>
        </div>
        <div id="hero-video-wrapper">
          <span className="hero-video__glow" />
          <span className="hero-video__border" />
          <div id="hero-video-thumbnail-wrapper">
            <Image
              id="hero-video-thumbnail"
              width={320}
              height={180}
              src="/images/video_thumb.webp"
              priority
              alt="Video thumbnail"
            />
          </div>
          <div id="hero-video-play">PLAY</div>
        </div>
      </div>
    </div>
  );
}
