import { images } from "@/assets/images";

/**
 * Local image component for the Vite build.
 * It accepts the same simple props used across the site (fill, sizes, priority)
 * and resolves /images/... paths to imported assets so every image is bundled.
 */
export default function Image({
  src,
  alt = "",
  fill = false,
  priority = false,
  sizes,
  className = "",
  style,
  ...rest
}) {
  const resolvedSrc = images[src] || src;
  const fillStyle = fill
    ? { position: "absolute", inset: 0, width: "100%", height: "100%" }
    : undefined;
  const mergedStyle = fillStyle ? { ...fillStyle, ...style } : style;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      sizes={sizes}
      style={mergedStyle}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      draggable={false}
      {...rest}
    />
  );
}
