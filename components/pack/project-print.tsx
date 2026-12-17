import { artSrc } from "@/lib/cards";
import type { ProjectItem } from "@/lib/content";

/** Tiny original illustrations to accompany the links, using the colours of the set. */
export function ProjectPrint({ kind }: { kind: ProjectItem["art"] }) {
  if (kind === "pack")
    return (
      <span className="project-print project-fan" aria-hidden="true">
        {(["desk", "trail", "stack"] as const).map((id) => (
          // The same prints as the small pack. No video or WebGL on the work page.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={id}
            alt=""
            src={artSrc(id).small}
            width={56}
            height={70}
            loading="lazy"
            decoding="async"
          />
        ))}
      </span>
    );

  return (
    <svg className="project-print" viewBox="0 0 160 112" fill="none" aria-hidden="true">
      {kind === "city" ? (
        <g shapeRendering="crispEdges">
          <path fill="#264888" d="M5 6h150v100H5z" />
          <path fill="#71c7df" d="M5 6h150v64H5z" />
          <path fill="#ffe39a" d="M5 43h150v18H5z" />
          <path fill="#fff2d7" d="M103 22h6v-5h17v5h6v7h4v14h-4v5h-29v-5h-4V29h4z" />
          <path stroke="#fff9e9" strokeWidth="3" d="M24 18h22m-15 4h26m35 10h20m18 3h15M8 33h12" />
          <path fill="#557aab" d="M55 61V45h24v3h9v4h15v5h11v4zm73 0v-5h9v-4h10v-3h8v12z" />
          <path fill="#1d87ae" d="M5 61h150v45H5z" />
          <path fill="#52c5c7" d="M5 61h76v6h14v4h17v4h9v5h-9v5H96v5H86v6h-9v10H5z" />
          <path fill="#ffda8d" d="M5 61h62v6h16v4h16v4h9v5H96v4H80v5H70v6H59v11H5z" />
          <path fill="#358775" d="M5 60h59v7h8v5h10v6H68v5H56v5H44v7H33v11H5z" />
          {[
            [12, 33, 38],
            [28, 39, 37],
            [45, 23, 46],
            [61, 41, 29],
            [76, 55, 21],
            [35, 58, 22],
            [17, 49, 41],
          ].map(([x, y, h]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path fill="#2e457b" d={`M0 0h13v${h}H0z`} />
              <path fill={x % 2 ? "#ee9365" : "#ffe7b0"} d={`M5 0h8v${h}H5z`} />
              <path stroke="#fdf2d2" strokeWidth="3" d="M0 1h13" />
              <path stroke="#91676a" strokeWidth="4" strokeDasharray="2 4" d={`M9 6v${h - 8}`} />
            </g>
          ))}
          <path
            stroke="#fff0b5"
            strokeWidth="2"
            d="M113 65h11m-7 5h13m-5 10h14M81 95h12m6-5h8m-2 11h21"
          />
          <path fill="#183e5a" d="M5 81h8v-6h9v4h10v5h13v-6h15v6h-6v7H40v5H27v10H5z" />
        </g>
      ) : (
        <g>
          <rect x="5" y="6" width="150" height="100" rx="2" fill="#373268" />
          <g transform="rotate(-9 70 54)">
            <path fill="#c7c1e0" d="M35 15h71v77H35z" />
            <path fill="#fffaf0" d="M41 20h71v77H41z" />
            <path stroke="#373268" strokeWidth="3" d="M51 32h25" />
            <path stroke="#ffd54c" strokeWidth="7" d="M49 50h39m-33 22h46" />
            <path
              stroke="#746a92"
              strokeWidth="1.8"
              d="M51 43h50m-50 7h45M51 57h47m-47 9h45m-45 7h49m-49 8h37"
            />
          </g>
          <path d="m113 71 19 20" stroke="#ffbd55" strokeWidth="8" strokeLinecap="round" />
          <circle
            cx="102"
            cy="58"
            r="21"
            fill="#eff9fa"
            fillOpacity=".85"
            stroke="#1c224d"
            strokeWidth="5"
          />
          <circle cx="102" cy="58" r="21" stroke="#f5ac44" strokeWidth="2" />
          <path
            d="m94 53 16-2m-16 11 16-2m-12 8 8-19"
            stroke="#373268"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
}
