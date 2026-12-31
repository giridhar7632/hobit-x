import React from 'react';
import Svg, { Circle } from 'react-native-svg';

/** Timer helpers used by the habit detail screen. */

export function formatDurationLabel(totalSeconds: number) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;

    const secondsLabel = s > 0 ? ` ${s} s` : '';

    if (h > 0) {
        if (m === 0) return `${h} h${secondsLabel}`;
        return `${h} h ${m} m${secondsLabel}`;
    }
    if (m > 0) return `${m} m${secondsLabel}`;
    return `${s} s`;
}

export function formatCountdown(remainingSeconds: number) {
    const h = Math.floor(remainingSeconds / 3600);
    const m = Math.floor((remainingSeconds % 3600) / 60);
    const s = remainingSeconds % 60;

    const paddedM = m.toString().padStart(2, '0');
    const paddedS = s.toString().padStart(2, '0');

    if (h > 0) return `${h}:${paddedM}:${paddedS}`;
    return `${paddedM}:${paddedS}`;
}

export function formatEndTime(remainingSeconds: number) {
    const end = new Date(Date.now() + remainingSeconds * 1000);
    return end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function SmoothProgressRing({
    size = 148,
    strokeWidth = 5,
    progress,
    color,
    trackColor,
}: {
    size?: number;
    strokeWidth?: number;
    progress: number;
    color: string;
    trackColor: string;
}) {
    const center = size / 2;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - Math.min(Math.max(progress, 0), 1));

    return (
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle
                cx={center}
                cy={center}
                r={radius}
                stroke={trackColor}
                strokeWidth={strokeWidth}
                fill="none"
            />
            <Circle
                cx={center}
                cy={center}
                r={radius}
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
            />
        </Svg>
    );
}
