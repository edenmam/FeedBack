import { siInstagram, siTiktok, siYoutube } from 'simple-icons'

// Official app logos (glyphs from the simple-icons set), drawn in each brand's own colours
export default function AppIcon({ app, size = 26 }) {
  if (app === 'youtube')
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <rect x="3" y="7" width="18" height="10" fill="#fff" />
        <path d={siYoutube.path} fill="#FF0000" />
      </svg>
    )
  if (app === 'instagram')
    return (
      <span className="grid place-items-center rounded-[8px]" aria-hidden="true"
        style={{ width: size, height: size, background: 'radial-gradient(circle at 30% 107%, #fdf497 0%, #fd5949 45%, #d6249f 60%, #285AEB 90%)' }}>
        <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62}><path d={siInstagram.path} fill="#fff" /></svg>
      </span>
    )
  return (
    <span className="grid place-items-center rounded-[8px] bg-black" aria-hidden="true" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62}>
        {/* the TikTok note with its cyan and red offset shadows */}
        <path d={siTiktok.path} fill="#25F4EE" transform="translate(-0.9 -0.6)" />
        <path d={siTiktok.path} fill="#FE2C55" transform="translate(0.9 0.6)" />
        <path d={siTiktok.path} fill="#fff" />
      </svg>
    </span>
  )
}
