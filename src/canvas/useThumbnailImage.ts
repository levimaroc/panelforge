import { useEffect, useState } from 'react';

const imageCache = new Map<string, HTMLImageElement>();

/**
 * Loads and caches a downscaled HTMLImageElement from a thumbnailDataUrl
 * for smooth 60fps Konva rendering.
 */
export function useThumbnailImage(
  assetId: string | undefined,
  thumbnailDataUrl: string | undefined
): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(() => {
    if (!assetId || !thumbnailDataUrl) return null;
    return imageCache.get(assetId) ?? null;
  });

  useEffect(() => {
    if (!assetId || !thumbnailDataUrl) {
      setImg(null);
      return;
    }

    const cached = imageCache.get(assetId);
    if (cached && cached.src === thumbnailDataUrl) {
      setImg(cached);
      return;
    }

    let cancelled = false;
    const el = new Image();
    el.onload = () => {
      if (cancelled) return;
      imageCache.set(assetId, el);
      setImg(el);
    };
    el.src = thumbnailDataUrl;

    return () => {
      cancelled = true;
    };
  }, [assetId, thumbnailDataUrl]);

  return img;
}
