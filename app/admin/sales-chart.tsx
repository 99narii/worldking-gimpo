"use client";
import { useState } from "react";

export type ChartPoint = { key: string; label: string; value: number; detail?: string };

// 단일 계열 차트 색(검증 통과: 밝기·채도·배경 대비). 텍스트는 이 색이 아니라 글자색을 씁니다.
const SERIES = "#7a52c7";
const GRID = "#ece8f2";
const AXIS_TEXT = "#7d7590";
const W = 720;
const H = 260;
const PAD = { top: 28, right: 16, bottom: 34, left: 60 };

/** 축 눈금용 금액 표시: 12,000 → 1.2만, 1,500,000 → 150만 */
export function shortWon(value: number) {
  const abs = Math.abs(value);
  if (abs >= 100_000_000) return `${+(value / 100_000_000).toFixed(1)}억`;
  if (abs >= 10_000) return `${+(value / 10_000).toFixed(abs >= 1_000_000 ? 0 : 1)}만`;
  return value.toLocaleString("ko-KR");
}
const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;

/** 보기 좋은 눈금(1·2·5 단위)으로 0~최대값을 4칸 정도로 나눕니다. */
function niceTicks(min: number, max: number) {
  const span = Math.max(1, max - min);
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((value) => value >= raw) ?? raw;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step || step;
  const ticks: number[] = [];
  for (let value = low; value <= high + step / 2; value += step) ticks.push(Math.round(value));
  return { low, high, ticks };
}

/**
 * 순매출 막대/선 그래프 (계열 1개 → 범례 없이 제목이 계열 이름).
 * 마우스를 올리면 해당 값 툴팁, 최고값만 숫자를 바로 표시합니다. 숫자 전체는 아래 표에 있습니다.
 */
export default function SalesChart({ kind, points, title }: { kind: "bar" | "line"; points: ChartPoint[]; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length) return null;
  const values = points.map((point) => point.value);
  const { low, high, ticks } = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / points.length;
  const x = (index: number) => PAD.left + band * index + band / 2;
  const y = (value: number) => PAD.top + plotH - ((value - low) / (high - low || 1)) * plotH;
  const zero = y(0);
  const peak = values.indexOf(Math.max(...values));
  const barWidth = Math.min(24, band * 0.6);
  const linePath = points.map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point.value)}`).join(" ");
  const areaPath = `${linePath} L${x(points.length - 1)},${zero} L${x(0)},${zero} Z`;
  // 막대: 끝(값 쪽)만 4px 둥글게, 기준선 쪽은 각지게
  const barPath = (index: number, value: number) => {
    const left = x(index) - barWidth / 2;
    const top = y(Math.max(value, 0));
    const bottom = y(Math.min(value, 0));
    const height = Math.max(0, bottom - top);
    const r = Math.min(4, height, barWidth / 2);
    if (value >= 0)
      return `M${left},${bottom} V${top + r} Q${left},${top} ${left + r},${top} H${left + barWidth - r} Q${left + barWidth},${top} ${left + barWidth},${top + r} V${bottom} Z`;
    return `M${left},${top} V${bottom - r} Q${left},${bottom} ${left + r},${bottom} H${left + barWidth - r} Q${left + barWidth},${bottom} ${left + barWidth},${bottom - r} V${top} Z`;
  };
  const active = hover === null ? null : points[hover];
  const tooltipLeft = hover === null ? 0 : (x(hover) / W) * 100;

  return (
    <figure className="sales-svg-chart">
      <figcaption className="sr-only">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? "#cfc8db" : GRID} strokeWidth={1} />
            <text x={PAD.left - 10} y={y(tick)} dy="0.35em" textAnchor="end" fontSize={12} fill={AXIS_TEXT}>
              {shortWon(tick)}
            </text>
          </g>
        ))}
        {points.map((point, index) => (
          <text key={point.key} x={x(index)} y={H - 10} textAnchor="middle" fontSize={12} fill={hover === index ? "#3c354d" : AXIS_TEXT} fontWeight={hover === index ? 700 : 400}>
            {point.label}
          </text>
        ))}

        {kind === "bar" &&
          points.map((point, index) => (
            <path key={point.key} d={barPath(index, point.value)} fill={SERIES} opacity={hover === null || hover === index ? 1 : 0.55} />
          ))}

        {kind === "line" && (
          <>
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="#cfc8db" strokeWidth={1} />}
            <path d={areaPath} fill={SERIES} opacity={0.1} />
            <path d={linePath} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {points.map((point, index) => (
              <circle key={point.key} cx={x(index)} cy={y(point.value)} r={hover === index ? 6 : 4} fill={SERIES} stroke="#fff" strokeWidth={2} />
            ))}
          </>
        )}

        {/* 최고값만 숫자 표시 */}
        {values[peak] > 0 && hover === null && (
          <text x={x(peak)} y={y(values[peak]) - 10} textAnchor="middle" fontSize={12} fontWeight={700} fill="#3c354d">
            {shortWon(values[peak])}
          </text>
        )}

        {/* 마우스 감지 영역(칸 전체) */}
        {points.map((point, index) => (
          <rect
            key={point.key}
            x={PAD.left + band * index}
            y={PAD.top}
            width={band}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHover(index)}
            onFocus={() => setHover(index)}
            onBlur={() => setHover(null)}
            tabIndex={0}
            aria-label={`${point.label} ${won(point.value)}`}
          />
        ))}
      </svg>
      {active && (
        <div className="sales-chart-tooltip" style={{ left: `${tooltipLeft}%` }} role="status">
          <span>{active.detail ?? active.label}</span>
          <strong>{won(active.value)}</strong>
        </div>
      )}
    </figure>
  );
}
