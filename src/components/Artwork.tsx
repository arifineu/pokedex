import { clsx } from 'clsx';
import type { ImgHTMLAttributes } from 'react';
import { useImageStatus } from '../hooks/useImageStatus';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'onLoad' | 'onError' | 'src' | 'alt' | 'width' | 'height'> & {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Position/size (and hover effects) of the Poké Ball watermark behind the image. */
  watermarkClassName?: string;
};

/**
 * Official artwork over a faint Poké Ball watermark. While the image is still
 * downloading, the Poké Ball spins (motion-safe only) and shows a little
 * stronger. It's an image-loading cue only; data loading uses skeletons.
 *
 * The server and the first client render never spin (status "idle"), so the
 * markup is identical and hydration can't mismatch. Without JS, it's a static watermark.
 */
export function Artwork({ watermarkClassName, className, ...img }: Props) {
  const { ref, status, onLoad, onError } = useImageStatus(img.src);
  const loading = status === 'loading';

  return (
    <>
      <span
        aria-hidden="true"
        data-loading={loading ? 'true' : undefined}
        className={clsx('pokeball absolute', watermarkClassName, loading && 'motion-safe:animate-pokeball-load')}
      />
      <img ref={ref} {...img} onLoad={onLoad} onError={onError} className={clsx('relative', className)} />
    </>
  );
}
