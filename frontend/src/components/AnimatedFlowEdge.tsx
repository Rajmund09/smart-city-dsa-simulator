import { BaseEdge, EdgeLabelRenderer, getStraightPath } from 'reactflow';
import type { EdgeProps } from 'reactflow';

export default function AnimatedFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style = {},
  data,
  markerEnd,
  label,
}: EdgeProps) {
  // Logical architectural straight transit lines (no tangled S-loops)
  const [edgePath, labelX, labelY] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });

  const isActive = Boolean(data?.isActive);
  const isReversed = Boolean(data?.isReversed);
  const isPath = Boolean(data?.isPath);
  const isVisited = Boolean(data?.isVisited);
  const edgeType: string = data?.edgeType || 'road';

  // Visual style per municipal infrastructure type
  const baseStroke = (() => {
    if (isPath) return '#7BC6A9';
    if (isActive) return '#9E91C7';
    if (isVisited) return '#D4B878';
    switch (edgeType) {
      case 'power_line':
        return 'rgba(229, 184, 96, 0.55)';
      case 'water_pipe':
        return 'rgba(110, 186, 204, 0.55)';
      case 'railway':
        return 'rgba(148, 204, 181, 0.65)';
      default:
        return 'rgba(232, 245, 238, 0.28)';
    }
  })();

  const strokeDasharray = (() => {
    if (isPath || isActive) return undefined;
    if (edgeType === 'power_line') return '6 5';
    if (edgeType === 'water_pipe') return '2 5';
    if (edgeType === 'railway') return '10 4';
    return undefined;
  })();

  const strokeWidth = isPath ? 4.5 : isActive ? 3.5 : edgeType === 'railway' ? 2.5 : 1.75;

  return (
    <>
      {/* Subtle dark casing behind roads/paths for crisp map readability */}
      {(isPath || isActive) && (
        <path
          d={edgePath}
          fill="none"
          stroke={isPath ? 'rgba(95, 141, 126, 0.35)' : 'rgba(217, 104, 70, 0.35)'}
          strokeWidth={isPath ? 12 : 10}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      )}

      {/* Primary infrastructure line */}
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          stroke: baseStroke,
          strokeWidth,
          strokeDasharray,
          strokeLinecap: 'round',
          transition: 'stroke 0.35s cubic-bezier(0.22, 1, 0.36, 1), stroke-width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {/* Distance weight pill badge */}
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'none',
            }}
            className={`px-1.5 py-0.5 rounded-full font-mono text-[9px] font-bold tracking-tight transition-all duration-300 select-none ${
              isPath
                ? 'bg-[#5F8D7E] text-[#FAF7F2] shadow-[0_4px_14px_rgba(95,141,126,0.55)] scale-110 ring-2 ring-[#EBF2EE]/30 z-30'
                : isActive
                ? 'bg-[#7668A6] text-[#FAF7F2] shadow-[0_4px_14px_rgba(118,104,166,0.55)] scale-105 z-30'
                : 'bg-[#122D25]/82 text-[#D5E9E0]/85 border border-[#E8FAF0]/12 opacity-75 hover:opacity-100'
            }`}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}

      {/* Smooth glowing traveling packets along the final optimal route */}
      {isPath && (
        <g>
          {[0, 0.33, 0.66].map((delay, i) => (
            <g key={i}>
              <circle r="5" fill="#7BC6A9" opacity="0.45" />
              <circle r="2.2" fill="#FFFFFF" />
              <animateMotion
                dur="1.8s"
                begin={`${delay * 1.8}s`}
                repeatCount="indefinite"
                path={edgePath}
                keyPoints={isReversed ? '1;0' : '0;1'}
                keyTimes="0;1"
                calcMode="linear"
              />
            </g>
          ))}
        </g>
      )}

      {/* Active scanning beacon pulse */}
      {isActive && (
        <g>
          <circle r="11" fill="#9E91C7" opacity="0.28" />
          <circle r="4" fill="#FFF8F4" />
          <animateMotion
            dur="0.7s"
            repeatCount="indefinite"
            path={edgePath}
            keyPoints={isReversed ? '1;0' : '0;1'}
            keyTimes="0;1"
            calcMode="linear"
          />
        </g>
      )}
    </>
  );
}
