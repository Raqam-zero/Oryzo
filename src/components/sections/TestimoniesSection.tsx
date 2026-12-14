import { ResponsivePicture } from "@/components/ui/ResponsivePicture";

const TESTIMONIES = [
  {
    id: "astronut",
    rating: "[ 5/5 ]",
    halfStar: false,
    quote: (
      <>
        &quot;This is the <span>best coaster</span> that I&apos;ve <br />
        ever used. I can&apos;t go to the space
        <br />
        without it&quot;
      </>
    ),
    author: "Edan K.",
    role: "NASA astronaut wannabe",
    alt: "Oryzo used by astronaut",
  },
  {
    id: "pirate_king",
    rating: "[ 4.5/5 ]",
    halfStar: true,
    quote: (
      <>
        &quot;My coaster? If you want it, I&apos;ll let you have it. Look for it! I left
        everything I gathered together in <span>one place!</span>&quot;
      </>
    ),
    author: "Gol D. Roger",
    role: "Old-school Pirate",
    alt: "Oryzo used by pirate king",
  },
  {
    id: "youtuber",
    rating: "[ 5/5 ]",
    halfStar: false,
    quote: (
      <>
        &quot;<span>We are so cooked</span>. Hollywood is not ready for a coaster this
        cinematic.&quot;
      </>
    ),
    author: "Jamie R.",
    role: "AI influencer, Ex-Web3 influencer",
    alt: "Oryzo used by creator",
  },
  {
    id: "attention",
    rating: "[ 5/5 ]",
    halfStar: false,
    quote: (
      <>
        &quot;I tried the wearable mode. I achieved… <span>attention</span>.&quot;
      </>
    ),
    author: "Jules M.",
    role: "Minimalist",
    alt: "Oryzo used in wearable mode",
  },
  {
    id: "flat_earth",
    rating: "[ 5/5 ]",
    halfStar: false,
    quote: (
      <>
        &quot;My table hasn&apos;t been this protected since I stopped trusting{" "}
        <span>gravity</span>.&quot;
      </>
    ),
    author: "Priya K.",
    role: "Flat Earth believer",
    alt: "Oryzo protecting table surface",
  },
] as const;

export function TestimoniesSection() {
  return (
    <section id="testimonies" className="section">
      <div className="section__inner o-container">
        <div id="testimonies-hero">
          <h2 id="testimonies-hero-title">People all around the world love Oryzo</h2>
          <div id="testimonies-hero-desc" className="body1">
            Do not take our word for it, see what people say after living with Oryzo.
          </div>
        </div>
        <div id="testimonies-table">
          <svg style={{ display: "none" }} aria-hidden="true">
            <symbol id="star-half">
              <path
                d="M6.9907.9943c.1811-.464.8376-.464,1.0187,0l1.5153,3.8817c.0777.1991.2643.3347.4776.347l4.1599.2415c.4972.0289.7001.6533.3148.9689l-3.2234,2.6405c-.1654.1355-.2366.3548-.1825.5616l1.0558,4.0309c.1262.4818-.405.8677-.8242.5988l-3.5074-2.2497c-.1799-.1154-.4105-.1154-.5904,0l-3.5074,2.2497c-.4192.2689-.9504-.117-.8242-.5988l1.0558-4.0309c.0542-.2068-.0171-.4261-.1825-.5616L.523,6.4334c-.3853-.3156-.1824-.94.3148-.9689l4.1599-.2415c.2134-.0124.4-.1479.4777-.347l1.5152-3.8817Z"
                style={{ fill: "#ffedd6", opacity: 0.5 }}
              />
              <path
                d="M7.4709.6548c-.199.0107-.3942.1188-.4803.3395l-1.5152,3.8817c-.0778.1991-.2643.3347-.4777.347l-4.1599.2415c-.4972.0289-.7001.6533-.3148.9689l3.2234,2.6406c.1653.1355.2366.3548.1824.5616l-1.0557,4.0309c-.1262.4818.4049.8677.8242.5988l3.5074-2.2497c.0811-.052.1738-.0729.2662-.078V.6548Z"
                style={{ fill: "#ffedd6" }}
              />
            </symbol>
            <symbol id="star">
              <path
                d="M6.9604.9533c.1811-.464.8376-.464,1.0187,0l1.5153,3.8817c.0777.1991.2643.3347.4776.347l4.1599.2415c.4972.0289.7001.6533.3148.9689l-3.2234,2.6405c-.1654.1355-.2366.3548-.1825.5616l1.0558,4.0309c.1262.4818-.405.8677-.8242.5988l-3.5074-2.2497c-.1799-.1154-.4105-.1154-.5904,0l-3.5074,2.2497c-.4192.2689-.9504-.117-.8242-.5988l1.0558-4.0309c.0542-.2068-.0171-.4261-.1825-.5616L.4928,6.3925c-.3853-.3156-.1824-.94.3148-.9689l4.1599-.2415c.2134-.0124.4-.1479.4777-.347l1.5152-3.8817Z"
                style={{ fill: "#ffedd7" }}
              />
            </symbol>
          </svg>
          <div id="testimonies-table-header" className="sub2">
            <div id="testimonies-table-header-title">Rating &amp; Reviews</div>
            <div id="testimonies-table-header-center">
              <div id="testimonies-table-header-reviews">Custom reviews [ 364 ]</div>
              <div className="testimonies-table-rating">
                <svg width="96" height="15">
                  <use href="#star" />
                  <use href="#star" x="19" />
                  <use href="#star" x="38" />
                  <use href="#star" x="57" />
                  <use href="#star" x="76" />
                </svg>
                <div className="testimonies-table-rating-text">[ 4.9/5 ]</div>
              </div>
            </div>
            <div id="testimonies-table-header-right">ORYZO in use</div>
          </div>
          <div className="o-dashline" />
          <div id="testimonies-table-list">
            {TESTIMONIES.map((item) => (
              <div key={item.id}>
                <div className="testimonies-table-item">
                  <div className="testimonies-table-item-content">
                    <div className="testimonies-table-rating">
                      <svg width="96" height="15">
                        <use href="#star" />
                        <use href="#star" x="19" />
                        <use href="#star" x="38" />
                        <use href="#star" x="57" />
                        <use href={item.halfStar ? "#star-half" : "#star"} x="76" />
                      </svg>
                      <div className="testimonies-table-rating-text sub2">{item.rating}</div>
                    </div>
                    <div className="testimonies-table-item-content-title quote">{item.quote}</div>
                    <div className="testimonies-table-item-content-author sub2">
                      <div className="testimonies-table-item-content-author-name">
                        {item.author}
                      </div>
                      <div className="testimonies-table-item-content-author-desc">
                        {item.role}
                      </div>
                    </div>
                  </div>
                  <div className="testimonies-table-item-image-wrapper">
                    <ResponsivePicture
                      desktopSrc={`/images/testimonies/${item.id}.webp`}
                      desktopWidth={640}
                      desktopHeight={480}
                      mobileSrc={`/images/testimonies/${item.id}_MOBILE.webp`}
                      mobileWidth={64}
                      mobileHeight={64}
                      alt={item.alt}
                    />
                  </div>
                </div>
                <div className="o-dashline" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
