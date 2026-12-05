import React, { useEffect, useId, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export type PennyMood =
  | 'happy'
  | 'wave'
  | 'thinking'
  | 'worried'
  | 'curious'
  | 'celebrate'
  | 'sleep';

interface PennyBotProps {
  size?: number;
  mood?: PennyMood;
  /** Eyes gently follow the mouse pointer. */
  follow?: boolean;
  /** Turn off the floating idle motion (e.g. for tiny avatars). */
  still?: boolean;
  className?: string;
}

const PINE = '#0D211B';
const LIME = '#C8F94E';
const MINT = '#00C875';
const CHEEK = '#FF9FB2';

/**
 * Penny — the PennyWise robot.
 * One SVG, a handful of moods, built from the app's own palette so it feels native.
 */
export default function PennyBot({
  size = 120,
  mood = 'happy',
  follow = false,
  still = false,
  className,
}: PennyBotProps) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const [look, setLook] = useState({ x: 0, y: 0 });
  const animated = !reduce;

  useEffect(() => {
    if (!follow || reduce) return;
    const onMove = (e: PointerEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const dx = (e.clientX - cx) / cx;
      const dy = (e.clientY - cy) / cy;
      setLook({
        x: Math.max(-1, Math.min(1, dx)) * 4,
        y: Math.max(-1, Math.min(1, dy)) * 3,
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [follow, reduce]);

  const eyesClosed = mood === 'sleep';
  const eyesHappyArc = mood === 'celebrate';
  const eyeRy = mood === 'curious' ? 13 : 11;
  const waving = mood === 'wave' || mood === 'celebrate';

  const label =
    mood === 'worried'
      ? 'Penny the robot looking concerned'
      : mood === 'celebrate'
        ? 'Penny the robot celebrating'
        : mood === 'thinking'
          ? 'Penny the robot thinking'
          : 'Penny the PennyWise robot';

  const blink = animated && !eyesClosed && !eyesHappyArc;

  return (
    <motion.svg
      viewBox="0 0 200 224"
      width={size}
      height={(size * 224) / 200}
      role="img"
      aria-label={label}
      className={className}
      style={{ overflow: 'visible' }}
      animate={
        animated && !still
          ? mood === 'celebrate'
            ? { y: [0, -14, 0, -8, 0] }
            : mood === 'worried'
              ? { x: [0, -1.5, 1.5, -1, 0] }
              : { y: [0, -6, 0] }
          : undefined
      }
      transition={
        mood === 'celebrate'
          ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' }
          : mood === 'worried'
            ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut', repeatDelay: 1.6 }
            : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
      }
    >
      <defs>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={LIME} stopOpacity="0.9" />
          <stop offset="100%" stopColor={LIME} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ground shadow */}
      <ellipse cx="100" cy="216" rx="38" ry="5" fill={PINE} opacity="0.12" />

      {/* Antenna */}
      <line x1="100" y1="42" x2="100" y2="24" stroke={PINE} strokeWidth="4" strokeLinecap="round" />
      <motion.circle
        cx="100"
        cy="18"
        r="14"
        fill={`url(#${uid}-glow)`}
        animate={animated ? { opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] } : undefined}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
      />
      <circle cx="100" cy="18" r="6.5" fill={LIME} stroke={PINE} strokeWidth="3.5" />

      {/* Ears */}
      <rect x="26" y="80" width="16" height="30" rx="8" fill={MINT} stroke={PINE} strokeWidth="4" />
      <rect x="158" y="80" width="16" height="30" rx="8" fill={MINT} stroke={PINE} strokeWidth="4" />

      {/* Left arm (rests) */}
      <path
        d="M64 168 Q42 176 40 194"
        fill="none"
        stroke={PINE}
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="40" cy="196" r="7" fill={LIME} stroke={PINE} strokeWidth="3.5" />

      {/* Body */}
      <rect x="62" y="150" width="76" height="54" rx="24" fill={LIME} stroke={PINE} strokeWidth="4.5" />
      <circle cx="100" cy="176" r="14" fill={PINE} />
      <text
        x="100"
        y="182"
        textAnchor="middle"
        fontSize="17"
        fontWeight="800"
        fill={LIME}
        style={{ fontFamily: 'Bricolage Grotesque, system-ui, sans-serif' }}
      >
        ₹
      </text>

      {/* Feet */}
      <rect x="72" y="200" width="22" height="12" rx="6" fill={PINE} />
      <rect x="106" y="200" width="22" height="12" rx="6" fill={PINE} />

      {/* Right arm (waves) */}
      <motion.g
        style={{ transformOrigin: '136px 168px' }}
        animate={animated && waving ? { rotate: [0, -28, 8, -28, 0] } : { rotate: 0 }}
        transition={
          waving
            ? { duration: 1.3, repeat: Infinity, ease: 'easeInOut', repeatDelay: mood === 'wave' ? 0.6 : 0 }
            : { duration: 0.3 }
        }
      >
        <path
          d="M136 168 Q160 172 162 192"
          fill="none"
          stroke={PINE}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="162" cy="194" r="7" fill={LIME} stroke={PINE} strokeWidth="3.5" />
      </motion.g>

      {/* Head */}
      <rect x="38" y="42" width="124" height="108" rx="40" fill="#FFFFFF" stroke={PINE} strokeWidth="4.5" />
      {/* Shine */}
      <path d="M58 64 Q64 54 78 52" fill="none" stroke="#E9F0EC" strokeWidth="5" strokeLinecap="round" />

      {/* Screen face */}
      <rect x="52" y="56" width="96" height="78" rx="28" fill={PINE} />

      {/* Eyes */}
      <motion.g animate={{ x: look.x, y: look.y }} transition={{ type: 'spring', stiffness: 220, damping: 20 }}>
        {eyesClosed ? (
          <>
            <path d="M70 92 Q80 100 90 92" fill="none" stroke={LIME} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M110 92 Q120 100 130 92" fill="none" stroke={LIME} strokeWidth="4.5" strokeLinecap="round" />
          </>
        ) : eyesHappyArc ? (
          <>
            <path d="M70 96 Q80 80 90 96" fill="none" stroke={LIME} strokeWidth="5" strokeLinecap="round" />
            <path d="M110 96 Q120 80 130 96" fill="none" stroke={LIME} strokeWidth="5" strokeLinecap="round" />
          </>
        ) : (
          <motion.g
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            animate={blink ? { scaleY: [1, 1, 0.08, 1, 1] } : undefined}
            transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.46, 0.5, 0.54, 1], ease: 'easeInOut' }}
          >
            <ellipse
              cx="80"
              cy={mood === 'thinking' ? 86 : 90}
              rx="8.5"
              ry={mood === 'thinking' ? 9 : eyeRy}
              fill={LIME}
            />
            <ellipse
              cx="120"
              cy={mood === 'thinking' ? 86 : 90}
              rx="8.5"
              ry={mood === 'thinking' ? 13 : eyeRy}
              fill={LIME}
            />
            {/* sparkle highlights */}
            <circle cx="83" cy={mood === 'thinking' ? 82 : 85} r="2.6" fill={PINE} opacity="0.55" />
            <circle cx="123" cy={mood === 'thinking' ? 80 : 85} r="2.6" fill={PINE} opacity="0.55" />
          </motion.g>
        )}

        {mood === 'worried' && (
          <>
            <path d="M68 74 L90 68" stroke={LIME} strokeWidth="3.5" strokeLinecap="round" />
            <path d="M132 74 L110 68" stroke={LIME} strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}
      </motion.g>

      {/* Cheeks */}
      <circle cx="66" cy="110" r="6" fill={CHEEK} opacity={mood === 'worried' ? 0.25 : 0.8} />
      <circle cx="134" cy="110" r="6" fill={CHEEK} opacity={mood === 'worried' ? 0.25 : 0.8} />

      {/* Mouth */}
      {mood === 'celebrate' ? (
        <path d="M86 108 Q100 128 114 108 Z" fill={LIME} stroke={LIME} strokeWidth="3" strokeLinejoin="round" />
      ) : mood === 'worried' ? (
        <path d="M88 118 Q94 112 100 118 T112 118" fill="none" stroke={LIME} strokeWidth="4" strokeLinecap="round" />
      ) : mood === 'curious' ? (
        <ellipse cx="100" cy="116" rx="5" ry="6" fill="none" stroke={LIME} strokeWidth="4" />
      ) : mood === 'thinking' ? (
        <path d="M92 116 L108 116" stroke={LIME} strokeWidth="4" strokeLinecap="round" />
      ) : mood === 'sleep' ? (
        <path d="M94 114 Q100 119 106 114" fill="none" stroke={LIME} strokeWidth="4" strokeLinecap="round" />
      ) : (
        <path d="M88 108 Q100 122 112 108" fill="none" stroke={LIME} strokeWidth="4.5" strokeLinecap="round" />
      )}

      {/* Thinking dots */}
      {mood === 'thinking' && (
        <g>
          {[0, 1, 2].map((i) => (
            <motion.circle
              key={i}
              cx={150 + i * 11}
              cy={36 - i * 6}
              r={3 + i}
              fill={MINT}
              stroke={PINE}
              strokeWidth="2"
              animate={animated ? { opacity: [0.2, 1, 0.2] } : undefined}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.25 }}
            />
          ))}
        </g>
      )}

      {/* Zzz */}
      {mood === 'sleep' && (
        <motion.text
          x="152"
          y="40"
          fontSize="20"
          fontWeight="800"
          fill={MINT}
          animate={animated ? { opacity: [0, 1, 0], y: [44, 30, 18] } : undefined}
          transition={{ duration: 2.4, repeat: Infinity }}
        >
          z
        </motion.text>
      )}

      {/* Confetti */}
      {mood === 'celebrate' && animated && (
        <g>
          {[
            { x: 20, c: LIME },
            { x: 176, c: MINT },
            { x: 36, c: MINT },
            { x: 160, c: LIME },
          ].map((p, i) => (
            <motion.rect
              key={i}
              x={p.x}
              y={30}
              width="7"
              height="7"
              rx="1.5"
              fill={p.c}
              animate={{ y: [30, 0, 30], rotate: [0, 160, 320], opacity: [1, 0.2, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.2 }}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            />
          ))}
        </g>
      )}
    </motion.svg>
  );
}
