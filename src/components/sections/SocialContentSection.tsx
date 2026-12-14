import { getImageProps } from "next/image";
import { ResponsivePicture } from "@/components/ui/ResponsivePicture";

function DesktopCoverPicture({
  src,
  width,
  height,
  alt,
}: {
  src: string;
  width: number;
  height: number;
  alt: string;
}) {
  const {
    props: { srcSet },
  } = getImageProps({ src, width, height, alt });

  return (
    <picture className="social-content-item-cover desktop-only">
      <source media="(min-width: 768px)" srcSet={srcSet} width={width} height={height} />
      <img
        src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="
        alt=""
        width={1}
        height={1}
        loading="lazy"
        decoding="async"
      />
    </picture>
  );
}

export function SocialContentSection() {
  return (
    <section id="social-content" className="section">
      <div className="section__inner">
        <div id="social-content-items-wrapper">
          <div className="social-content-item" data-id="edge" data-offset="0.49">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/edge.webp"
                  desktopWidth={1700}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/edge_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Runs on the edge"
                />
                <h5 className="social-content-item-title">
                  Runs on the edge
                  <br />
                  Refuses the cloud
                </h5>
                <div className="social-content-item-note">On-device.</div>
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="sticker_1" data-offset="0">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/sticker_1.webp"
                  desktopWidth={900}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/sticker_1_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Oryzo sticker"
                />
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="always_on" data-offset="0.825">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/always_on.webp"
                  desktopWidth={1920}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/always_on_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Always On"
                />
                <h5 className="social-content-item-title">Always On</h5>
                <div className="social-content-item-note">24/7 UPTIME. No power required.</div>
                <DesktopCoverPicture
                  src="/images/social-content/always_on_cover.webp"
                  width={398}
                  height={283}
                  alt="Always On overlay"
                />
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="color" data-offset="0">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/color.webp"
                  desktopWidth={900}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/color_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Natural cork color"
                />
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="3090" data-offset="0.47">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/3090.webp"
                  desktopWidth={2250}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/3090_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Runs on RTX 3090"
                />
                <h5 className="social-content-item-title">Runs on RTX 3090</h5>
                <div className="social-content-item-note">No More OOM on any consumer GPUs</div>
                <DesktopCoverPicture
                  src="/images/social-content/3090_cover.webp"
                  width={588}
                  height={154}
                  alt="RTX 3090 overlay"
                />
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="perfect" data-offset="0">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/perfect.webp"
                  desktopWidth={900}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/perfect_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Perfect By Design"
                />
                <div className="social-content-item-note">Perfect By Design</div>
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="drop_test" data-offset="0.5">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/drop_test.webp"
                  desktopWidth={2135}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/drop_test_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Drop-Tested"
                />
                <h5 className="social-content-item-title">Drop-Tested</h5>
                <div className="social-content-item-note">
                  <span>Test conditions: hard surface</span>
                  <span>DATE: 02/29/2026</span>
                  <span>Damage: The Floor ;)</span>
                </div>
                <DesktopCoverPicture
                  src="/images/social-content/drop_test_cover.webp"
                  width={528}
                  height={176}
                  alt="Drop-Tested overlay"
                />
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="sticker_2" data-offset="0">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/sticker_2.webp"
                  desktopWidth={900}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/sticker_2_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Oryzo sticker"
                />
              </div>
            </div>
          </div>

          <div className="social-content-item" data-id="legacy_support" data-offset="0.61">
            <div className="social-content-item-clipper">
              <div className="social-content-item-inner">
                <ResponsivePicture
                  className="social-content-item-bg"
                  desktopSrc="/images/social-content/legacy_support.webp"
                  desktopWidth={2250}
                  desktopHeight={1080}
                  mobileSrc="/images/social-content/legacy_support_MOBILE.webp"
                  mobileWidth={600}
                  mobileHeight={800}
                  alt="Legacy Support"
                />
                <h5 className="social-content-item-title">Legacy Support</h5>
                <div className="social-content-item-note">
                  Supporting backward compatibility since the 5th millennium BCE
                </div>
              </div>
            </div>
          </div>
        </div>

        <div id="social-content-progress" className="mobile-only">
          <div className="social-content-progress-item is-active" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
          <div className="social-content-progress-item" />
        </div>
      </div>
    </section>
  );
}
