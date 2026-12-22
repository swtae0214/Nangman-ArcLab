import type { CSSProperties } from "react";

/**
 * 히어로와 스크롤리텔링(#how) 무대가 공유하는 샘플 3-Tier 구성도. 데이터(NODES/EDGES)를 한 곳에
 * 두고 두 군데에서 그대로 재사용해서, 두 다이어그램이 서로 다른 모양으로 어긋나지 않게 한다.
 */
interface DiagramNodeDef {
  id: string;
  x: number;
  y: number;
  title: string;
  sub: string;
  order: number;
  color: string;
  price?: string;
}

interface DiagramEdgeDef {
  path: string;
  length: number;
  order: number;
  dashed?: boolean;
}

export const DIAGRAM_NODES: readonly DiagramNodeDef[] = [
  { id: "user", x: 20, y: 144, title: "사용자", sub: "User", order: 0, color: "#9AA4B2" },
  { id: "cdn", x: 140, y: 144, title: "CDN", sub: "CloudFront", order: 1, color: "#B48CFF", price: "$1,457" },
  { id: "alb", x: 270, y: 144, title: "로드밸런서", sub: "ALB", order: 2, color: "#B48CFF", price: "$33" },
  { id: "web1", x: 410, y: 80, title: "웹 서버 1", sub: "EC2", order: 3, color: "#FF9F43", price: "$30" },
  { id: "web2", x: 410, y: 208, title: "웹 서버 2", sub: "EC2", order: 3, color: "#FF9F43", price: "$30" },
  { id: "cache", x: 580, y: 40, title: "캐시", sub: "ElastiCache", order: 4, color: "#E86AFF", price: "$91" },
  { id: "db", x: 580, y: 144, title: "DB Primary", sub: "RDS", order: 5, color: "#5B9DFF", price: "$125" },
  { id: "rep", x: 580, y: 248, title: "DB Replica", sub: "RDS", order: 6, color: "#5B9DFF", price: "$125" },
];

export const DIAGRAM_EDGES: readonly DiagramEdgeDef[] = [
  { path: "M116,170 H140", length: 24, order: 1 },
  { path: "M236,170 H270", length: 34, order: 2 },
  { path: "M366,170 C388,170 388,106 410,106", length: 90, order: 3 },
  { path: "M366,170 C388,170 388,234 410,234", length: 90, order: 3 },
  { path: "M506,106 C543,106 543,66 580,66", length: 110, order: 4 },
  { path: "M506,106 C543,106 543,170 580,170", length: 110, order: 5 },
  { path: "M506,234 C543,234 543,170 580,170", length: 110, order: 5 },
  { path: "M628,196 V248", length: 52, order: 6, dashed: true },
];

/** 요청이 지나가는 경로 3가지(사용자 → CDN → ALB → 웹서버 → 캐시/DB)를 번갈아 흘려보낸다. */
const REQUEST_PATHS = [
  "M68,170 L318,170 C388,170 388,106 458,106 C543,106 543,170 628,170",
  "M68,170 L318,170 C388,170 388,234 458,234 C543,234 543,170 628,170",
  "M68,170 L318,170 C388,170 388,106 458,106 C543,106 543,66 628,66",
];

interface ArchitectureDiagramProps {
  /** "intro" = 히어로(등장 애니메이션 1회 재생). "stage" = 스크롤리 무대(단계별로 켜짐). */
  variant: "intro" | "stage";
  /** variant="stage"일 때만 의미 있음 — 0~3단계. */
  step?: number;
  /** variant="stage"일 때, 다이어그램이 화면에 한 번이라도 들어와서 노드/엣지가 그려졌는지. */
  drawn?: boolean;
  reducedMotion: boolean;
  idPrefix: string;
}

export function ArchitectureDiagram({ variant, step = 0, drawn = false, reducedMotion, idPrefix }: Readonly<ArchitectureDiagramProps>) {
  const showRequestDots = !reducedMotion && (variant === "intro" || drawn);
  const requestDotDelayOffset = variant === "intro" ? 2.6 : 0;

  return (
    <svg
      viewBox="0 0 700 330"
      role="img"
      aria-label="샘플 3-Tier 구성도: 사용자, CDN, 로드밸런서, 웹 서버 2대(Auto Scaling), 캐시, DB Primary/Replica(Multi-AZ)"
      className={`bp-dia block h-auto w-full ${variant === "intro" ? "bp-dia-intro" : "bp-stage-dia"} ${drawn ? "bp-drawn" : ""}`}
      data-step={variant === "stage" ? step : undefined}
    >
      <rect className="bp-grp" x="398" y="56" width="124" height="226" rx="10" fill="none" stroke="rgb(255 255 255 / 0.22)" strokeDasharray="5 5" strokeWidth="1.2" />
      <text className="bp-grplbl" x="408" y="72" fill="#8a8f98" fontSize="10" fontWeight={500} fontFamily="var(--font-jetbrains, monospace)">
        Auto Scaling
      </text>
      <rect className="bp-grp" x="566" y="22" width="124" height="296" rx="10" fill="none" stroke="rgb(255 255 255 / 0.22)" strokeDasharray="5 5" strokeWidth="1.2" />
      <text className="bp-grplbl" x="576" y="38" fill="#8a8f98" fontSize="10" fontWeight={500} fontFamily="var(--font-jetbrains, monospace)">
        Multi-AZ
      </text>

      {DIAGRAM_EDGES.map((edge, index) => (
        <path
          key={`${idPrefix}-edge-${index}`}
          className={`bp-edge ${edge.dashed ? "bp-edge-dash" : ""}`}
          style={{ "--len": edge.length, "--o": edge.order } as CSSProperties}
          d={edge.path}
          fill="none"
          stroke="#566072"
          strokeWidth={1.6}
          strokeDasharray={edge.dashed ? "4 4" : undefined}
        />
      ))}

      {DIAGRAM_NODES.map((node) => (
        <g key={`${idPrefix}-node-${node.id}`} className="bp-node" style={{ "--o": node.order } as CSSProperties}>
          <rect className="bp-node-box" x={node.x} y={node.y} width={96} height={52} rx={9} />
          <rect x={node.x + 40} y={node.y + 8} width={16} height={16} rx={4} fill={node.color} stroke="none" />
          <text x={node.x + 48} y={node.y + 37}>
            {node.title}
          </text>
          <text className="bp-node-sub" x={node.x + 48} y={node.y + 48}>
            {node.sub}
          </text>
          {node.price ? (
            <text className="bp-price" x={node.x + 48} y={node.y + 70}>
              {node.price}
            </text>
          ) : null}
        </g>
      ))}

      <rect className="bp-halo" id={`${idPrefix}-halo-cdn`} x="136" y="140" width="104" height="60" rx="12" />
      <g className="bp-warnlbl">
        <rect x="124" y="104" width="128" height="22" rx="6" />
        <text x="188" y="119" textAnchor="middle">
          WAF 없음 · 경고 1
        </text>
      </g>

      {showRequestDots &&
        REQUEST_PATHS.concat(REQUEST_PATHS.slice(0, 2)).map((path, index) => (
          <circle key={`${idPrefix}-req-${index}`} className="bp-req" r={3.6}>
            <animateMotion
              dur="5.4s"
              begin={`${index * 1.1 + requestDotDelayOffset}s`}
              repeatCount="indefinite"
              path={path}
            />
          </circle>
        ))}
    </svg>
  );
}
