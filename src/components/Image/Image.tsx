import type { ImgHTMLAttributes } from 'react'

type ImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'alt' | 'width' | 'height'> & {
  /**
   * Required. Describe the image's content and purpose.
   * Use alt="" only for purely decorative images.
   */
  alt: string
  /** Required intrinsic width in px, to prevent layout shift. */
  width: number
  /** Required intrinsic height in px, to prevent layout shift. */
  height: number
}

/**
 * The only way to render images in this project.
 * Lazy-loads and decodes asynchronously by default. For above-the-fold
 * images (e.g. a hero), pass loading="eager" and fetchPriority="high".
 */
export function Image({
  alt,
  width,
  height,
  loading = 'lazy',
  decoding = 'async',
  ...rest
}: ImageProps) {
  return (
    <img alt={alt} width={width} height={height} loading={loading} decoding={decoding} {...rest} />
  )
}
