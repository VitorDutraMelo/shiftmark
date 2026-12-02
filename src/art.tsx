// ShiftMark brand marks and the GPS range diagram.
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size * 1.24} height={size} viewBox="0 0 133 107" aria-hidden="true" strokeLinejoin="round" strokeWidth="5">
      <path d="M92 4 H129 L101 53 H66Z" fill="#14B8B0" stroke="#14B8B0" />
      <path d="M30 40 H65 L37 90 H4Z" fill="#2BC4AE" stroke="#2BC4AE" />
      <path d="M63 64 H100 L76 103 H43Z" fill="#F59E0B" stroke="#F59E0B" />
    </svg>
  );
}

export function Logo({ size = 32, slogan = false, light = false }: { size?: number; slogan?: boolean; light?: boolean }) {
  return (
    <div className={'logo' + (light ? ' light' : '')} style={{ gap: size * 0.25 }}>
      <LogoMark size={size} />
      <div>
        <div className="logo-word" style={{ fontSize: size * 0.72 }}>ShiftMark</div>
        {slogan && <div className="logo-slogan">Clock in. Track time. Get paid.</div>}
      </div>
    </div>
  );
}

/** Distance from the work location, drawn to scale against the allowed radius. */
export function Radar({ dist, radius }: { dist: number | null; radius: number }) {
  const R = 52, far = 74;
  const r = dist == null ? null : Math.min((dist * R) / radius, far);
  const inside = dist != null && dist <= radius;
  const a = (52 * Math.PI) / 180;
  const x = r == null ? 0 : 85 + r * Math.sin(a), y = r == null ? 0 : 85 - r * Math.cos(a);
  return (
    <svg className="radar-map" viewBox="0 0 170 170" aria-hidden="true">
      <circle cx="85" cy="85" r="80" fill="#F8FAFC" stroke="#CBD5E1" />
      <path d="M85 5 V165 M5 85 H165" stroke="#E2E8F0" />
      <circle cx="85" cy="85" r={R} fill="rgba(14,165,160,.12)" stroke="#0EA5A0" strokeWidth="1.5" strokeDasharray="4 4" />
      <text x="85" y={85 - R - 6} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0A7F7B">{radius} m</text>
      <rect x="79" y="79" width="12" height="12" rx="3" fill="#0B1F3B" />
      {r != null && <circle cx={x} cy={y} r="7" fill={inside ? '#16A34A' : '#DC2626'} stroke="#fff" strokeWidth="2.5" />}
    </svg>
  );
}
