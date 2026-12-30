/** Linha miúda de tendência. Dia sem dado (null) vira buraco, nunca zero. Decorativa: o número vem em texto ao lado. */
export function Sparkline({ values, color = "#257de0", width = 96, height = 28 }: { values: (number | null)[]; color?: string; width?: number; height?: number }) {
    const known = values.filter((v): v is number => v !== null);
    if (known.length < 2) return <span aria-hidden className="inline-block" style={{ width, height }} />;
    const min = Math.min(...known);
    const max = Math.max(...known);
    const span = max - min || 1;
    const step = values.length > 1 ? width / (values.length - 1) : width;
    const pad = 3;
    const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
    const segments: string[] = [];
    let current: string[] = [];
    values.forEach((v, i) => {
        if (v === null) {
            if (current.length) segments.push(current.join(" "));
            current = [];
        } else current.push(`${(i * step).toFixed(1)},${y(v).toFixed(1)}`);
    });
    if (current.length) segments.push(current.join(" "));
    const lastIndex = values.map((v) => v !== null).lastIndexOf(true);
    const lastValue = values[lastIndex]!;
    return (
        <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block max-w-full overflow-visible">
            {segments.map((points, index) => (
                <polyline key={index} points={points} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
            ))}
            <circle cx={lastIndex * step} cy={y(lastValue)} r={2.5} fill={color} />
        </svg>
    );
}
