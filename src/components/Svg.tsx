/** The parts of a Font Awesome icon definition that drawing it needs: its size and its path. */
interface IconData {
  icon: readonly [width: number, height: number, ligatures: unknown, unicode: unknown, path: string | readonly string[]]
}

/**
 * Draws an icon from the Font Awesome icon packages.
 *
 * The packages hold each icon's official path, so this draws exactly what FontAwesomeIcon would,
 * without its rendering library, which cost more to download than the rest of the app's code.
 * The sizing matches Font Awesome's: as tall as the text, a little wider, sitting on the baseline.
 */
export function Svg({ icon, className = 'w-[1.25em]' }: { icon: IconData; className?: string }) {
  const [width, height, , , path] = icon.icon
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
      className={`inline-block h-[1em] overflow-visible align-[-0.125em] ${className}`}
    >
      {(typeof path === 'string' ? [path] : path).map((d) => <path key={d} fill="currentColor" d={d} />)}
    </svg>
  )
}
