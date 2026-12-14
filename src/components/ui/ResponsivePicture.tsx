import { getImageProps } from "next/image";

interface ResponsivePictureProps {
  desktopSrc: string;
  desktopWidth: number;
  desktopHeight: number;
  mobileSrc: string;
  mobileWidth: number;
  mobileHeight: number;
  alt: string;
  className?: string;
  priority?: boolean;
}

export function ResponsivePicture({
  desktopSrc,
  desktopWidth,
  desktopHeight,
  mobileSrc,
  mobileWidth,
  mobileHeight,
  alt,
  className,
  priority = false,
}: ResponsivePictureProps) {
  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({
    alt,
    width: desktopWidth,
    height: desktopHeight,
    src: desktopSrc,
    priority,
  });

  const { props: mobileProps } = getImageProps({
    alt,
    width: mobileWidth,
    height: mobileHeight,
    src: mobileSrc,
    priority,
  });

  return (
    <picture className={className}>
      <source media="(min-width: 768px)" srcSet={desktopSrcSet} width={desktopWidth} height={desktopHeight} />
      <img {...mobileProps} alt={alt} decoding="async" />
    </picture>
  );
}
