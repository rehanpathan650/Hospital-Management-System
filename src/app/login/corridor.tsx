import * as React from "react";

/**
 * Original illustration: a sunlit hospital corridor in one-point perspective with wayfinding signs.
 * Drawn as inline SVG so the login's single GSAP moment can sweep the sunlight (group [data-sun]).
 * Generated geometry; no photographs or third-party artwork.
 */
export const Corridor = React.forwardRef<SVGSVGElement, { className?: string }>(function Corridor({ className }, ref) {
  return (
    <svg ref={ref} viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <linearGradient id="ceil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e4e9e6" /><stop offset="1" stopColor="#f1f3ef" /></linearGradient>
        <linearGradient id="wallL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#c3cdc9" /><stop offset="1" stopColor="#dde3df" /></linearGradient>
        <linearGradient id="wallR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#cdd6d2" /><stop offset="1" stopColor="#e3e8e4" /></linearGradient>
        <linearGradient id="floor" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#8d9c99" /><stop offset="0.6" stopColor="#b7c2bf" /><stop offset="1" stopColor="#d6ddd9" /></linearGradient>
        <radialGradient id="endGlow" cx="0.5" cy="0.6" r="0.7"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#ffe9bd" stopOpacity="0.4" /></radialGradient>
        <linearGradient id="winGlow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity="0.9" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0.35" /></linearGradient>
        <linearGradient id="doorShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1a2e" stopOpacity="0" /><stop offset="1" stopColor="#0d1a2e" stopOpacity="0.28" /></linearGradient>
      </defs>
      <g>
        <polygon points="0.0,0.0 800.0,0.0 470.0,360.0 330.0,360.0" fill="url(#ceil)" />
        <polygon points="0.0,0.0 330.0,360.0 330.0,500.0 0.0,1000.0" fill="url(#wallL)" />
        <polygon points="800.0,0.0 470.0,360.0 470.0,500.0 800.0,1000.0" fill="url(#wallR)" />
        <polygon points="0.0,1000.0 800.0,1000.0 470.0,500.0 330.0,500.0" fill="url(#floor)" />
        <rect x="330" y="360" width="140" height="140" fill="#e7ece8" />
        <rect x="368" y="390" width="64" height="110" fill="#fff7e6" />
        <rect x="368" y="390" width="64" height="110" fill="url(#endGlow)" />
        <line x1="400" y1="390" x2="400" y2="500" stroke="#c9d2ce" strokeWidth="2" />
        <line x1="0.0" y1="930.0" x2="330.0" y2="490.2" stroke="#9fb0aa" strokeWidth="3" />
        <line x1="800.0" y1="930.0" x2="470.0" y2="490.2" stroke="#9fb0aa" strokeWidth="3" />
        <line x1="800.0" y1="620.0" x2="470.0" y2="446.8" stroke="#8fa29c" strokeWidth="5" strokeLinecap="round" />
        <polygon points="310.3,28.8 489.7,28.8 486.5,43.3 313.5,43.3" fill="#fbfcf8" />
        <polygon points="327.8,108.0 472.2,108.0 469.7,119.7 330.3,119.7" fill="#fbfcf8" />
        <polygon points="343.6,180.0 456.4,180.0 454.4,189.2 345.6,189.2" fill="#fbfcf8" />
        <polygon points="356.3,237.6 443.7,237.6 442.2,244.8 357.8,244.8" fill="#fbfcf8" />
        <polygon points="365.8,280.8 434.2,280.8 433.0,286.5 367.0,286.5" fill="#fbfcf8" />
        <polygon points="372.9,313.2 427.1,313.2 426.1,317.7 373.9,317.7" fill="#fbfcf8" />
        <polygon points="0.0,140.0 52.8,178.3 52.8,695.8 0.0,740.0" fill="#fff3d6" />
        <polygon points="0.0,140.0 52.8,178.3 52.8,695.8 0.0,740.0" fill="url(#winGlow)" />
        <line x1="26.4" y1="159.2" x2="26.4" y2="717.9" stroke="#d9d2bd" strokeWidth="3.8" />
        <polygon points="79.2,197.5 125.4,231.0 125.4,635.0 79.2,673.7" fill="#fff3d6" />
        <polygon points="79.2,197.5 125.4,231.0 125.4,635.0 79.2,673.7" fill="url(#winGlow)" />
        <line x1="102.3" y1="214.3" x2="102.3" y2="654.3" stroke="#d9d2bd" strokeWidth="3.1" />
        <polygon points="151.8,250.2 184.8,274.2 184.8,585.2 151.8,612.9" fill="#fff3d6" />
        <polygon points="151.8,250.2 184.8,274.2 184.8,585.2 151.8,612.9" fill="url(#winGlow)" />
        <line x1="168.3" y1="262.2" x2="168.3" y2="599.0" stroke="#d9d2bd" strokeWidth="2.5" />
        <polygon points="204.6,288.6 227.7,305.3 227.7,549.3 204.6,568.6" fill="#fff3d6" />
        <polygon points="204.6,288.6 227.7,305.3 227.7,549.3 204.6,568.6" fill="url(#winGlow)" />
        <line x1="216.2" y1="296.9" x2="216.2" y2="559.0" stroke="#d9d2bd" strokeWidth="2.0" />
        <polygon points="244.2,317.3 260.7,329.3 260.7,521.6 244.2,535.5" fill="#fff3d6" />
        <polygon points="244.2,317.3 260.7,329.3 260.7,521.6 244.2,535.5" fill="url(#winGlow)" />
        <line x1="252.5" y1="323.3" x2="252.5" y2="528.6" stroke="#d9d2bd" strokeWidth="1.7" />
        <polygon points="273.9,338.9 283.8,346.1 283.8,502.3 273.9,510.6" fill="#fff3d6" />
        <polygon points="273.9,338.9 283.8,346.1 283.8,502.3 273.9,510.6" fill="url(#winGlow)" />
        <line x1="278.8" y1="342.5" x2="278.8" y2="506.4" stroke="#d9d2bd" strokeWidth="1.5" />
        <polygon points="783.5,362.5 743.9,368.6 743.9,915.0 783.5,975.0" fill="#3f8f84" />
        <polygon points="783.5,362.5 743.9,368.6 743.9,915.0 783.5,975.0" fill="url(#doorShade)" />
        <polygon points="773.6,438.5 753.8,437.4 753.8,578.2 773.6,587.5" fill="#bfe0d8" opacity="0.85" />
        <polygon points="687.8,377.1 661.4,381.2 661.4,790.0 687.8,830.0" fill="#3f8f84" />
        <polygon points="687.8,377.1 661.4,381.2 661.4,790.0 687.8,830.0" fill="url(#doorShade)" />
        <polygon points="681.2,433.4 668.0,432.6 668.0,537.6 681.2,543.8" fill="#bfe0d8" opacity="0.85" />
        <polygon points="615.2,388.2 598.7,390.7 598.7,695.0 615.2,720.0" fill="#3f8f84" />
        <polygon points="615.2,388.2 598.7,390.7 598.7,695.0 615.2,720.0" fill="url(#doorShade)" />
        <polygon points="611.1,429.5 602.8,429.0 602.8,506.8 611.1,510.7" fill="#bfe0d8" opacity="0.85" />
        <polygon points="565.7,395.8 554.1,397.5 554.1,627.5 565.7,645.0" fill="#3f8f84" />
        <polygon points="565.7,395.8 554.1,397.5 554.1,627.5 565.7,645.0" fill="url(#doorShade)" />
        <polygon points="562.8,426.8 557.0,426.5 557.0,485.1 562.8,487.9" fill="#bfe0d8" opacity="0.85" />
        <polygon points="532.7,400.8 526.1,401.8 526.1,585.0 532.7,595.0" fill="#3f8f84" />
        <polygon points="532.7,400.8 526.1,401.8 526.1,585.0 532.7,595.0" fill="url(#doorShade)" />
        <polygon points="531.0,425.0 527.8,424.8 527.8,471.3 531.0,472.9" fill="#bfe0d8" opacity="0.85" />
      </g>
      <g data-sun style={{ mixBlendMode: "multiply" }}>
          <polygon points="16.5,975.0 69.3,895.0 563.0,835.0 592.6,915.0" fill="#ffe7b0" opacity="0.75" />
          <polygon points="734.0,527.4 681.2,509.3 681.2,820.0 734.0,900.0" fill="#ffe2a6" opacity="0.35" />
          <polygon points="95.7,855.0 141.9,785.0 522.4,725.0 548.2,795.0" fill="#ffe7b0" opacity="0.75" />
          <polygon points="654.8,500.3 608.6,484.5 608.6,710.0 654.8,780.0" fill="#ffe2a6" opacity="0.35" />
          <polygon points="168.3,745.0 201.3,695.0 489.1,635.0 507.6,685.0" fill="#ffe7b0" opacity="0.75" />
          <polygon points="582.2,475.4 549.2,464.1 549.2,620.0 582.2,670.0" fill="#ffe2a6" opacity="0.35" />
          <polygon points="221.1,665.0 244.2,630.0 465.1,570.0 478.0,605.0" fill="#ffe7b0" opacity="0.75" />
          <polygon points="529.4,457.3 506.3,449.4 506.3,555.0 529.4,590.0" fill="#ffe2a6" opacity="0.35" />
          <polygon points="260.7,605.0 277.2,580.0 446.6,520.0 455.8,545.0" fill="#ffe7b0" opacity="0.75" />
          <polygon points="489.8,443.8 473.3,438.1 473.3,505.0 489.8,530.0" fill="#ffe2a6" opacity="0.35" />
          <polygon points="290.4,560.0 300.3,545.0 439.2,500.0 439.2,500.0" fill="#ffe7b0" opacity="0.75" />
          <polygon points="470.0,437.0 470.0,437.0 470.0,500.0 470.0,500.0" fill="#ffe2a6" opacity="0.35" />
      </g>
      <g><line x1="304.2" y1="57.6" x2="304.2" y2="92.5" stroke="#7f8e9a" strokeWidth="2" /><line x1="495.8" y1="57.6" x2="495.8" y2="92.5" stroke="#7f8e9a" strokeWidth="2" /><rect x="240.3" y="92.5" width="319.4" height="47.1" rx="3.6" fill="#0d1a2e" /><text x="262.6" y="123.6" fontSize="22.7" fill="#ffffff" style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>OPD 1–9 →</text><text x="537.4" y="123.6" fontSize="18.1" fill="#9fd1c7" textAnchor="end" style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>Wards ↑</text><line x1="339.7" y1="198.0" x2="339.7" y2="220.4" stroke="#7f8e9a" strokeWidth="2" /><line x1="460.3" y1="198.0" x2="460.3" y2="220.4" stroke="#7f8e9a" strokeWidth="2" /><rect x="299.5" y="220.4" width="201.0" height="30.2" rx="2.5" fill="#0d1a2e" /><text x="313.6" y="240.4" fontSize="14.6" fill="#ffffff" style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>Lab</text><text x="486.4" y="240.4" fontSize="11.6" fill="#9fd1c7" textAnchor="end" style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>Pharmacy</text></g>
    </svg>
  );
});
