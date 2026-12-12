import React from 'react';
import { Circle, Group, Rect, Shape, Text } from 'react-konva';
import type { TextElement } from '../types/comic';
import { useEditorStore } from '../store/useEditorStore';

interface TextBalloonNodeProps {
  element: TextElement;
  isSelected: boolean;
  zoom: number;
}

export const TextBalloonNode: React.FC<TextBalloonNodeProps> = ({
  element,
  isSelected,
  zoom,
}) => {
  const tool = useEditorStore((s) => s.tool);
  const selectText = useEditorStore((s) => s.selectText);
  const setEditingTextId = useEditorStore((s) => s.setEditingTextId);
  const checkpoint = useEditorStore((s) => s.checkpoint);
  const updateTextElementLive = useEditorStore((s) => s.updateTextElementLive);

  if (element.hidden) return null;

  const { x, y, w, h, kind, style, tail } = element;
  const cx = w / 2;
  const cy = h / 2;
  const invZoom = 1 / Math.max(0.2, zoom);

  const relTail = tail ? { x: tail.x - x, y: tail.y - y } : null;

  return (
    <Group
      x={x}
      y={y}
      draggable={tool === 'select' && !element.locked}
      onMouseDown={(e) => {
        if (tool !== 'select') return;
        e.cancelBubble = true;
        selectText(element.id);
      }}
      onDblClick={(e) => {
        if (tool !== 'select') return;
        e.cancelBubble = true;
        selectText(element.id);
        setEditingTextId(element.id);
      }}
      onDragStart={(e) => {
        e.cancelBubble = true;
        checkpoint();
      }}
      onDragMove={(e) => {
        e.cancelBubble = true;
        const nx = Math.round(e.target.x());
        const ny = Math.round(e.target.y());
        const dx = nx - element.x;
        const dy = ny - element.y;
        updateTextElementLive(element.id, {
          x: nx,
          y: ny,
          tail: element.tail
            ? { x: element.tail.x + dx, y: element.tail.y + dy }
            : undefined,
        });
      }}
    >
      {/* Balloon vector geometry */}
      {kind !== 'sfx' && (
        <Shape
          sceneFunc={(ctx, shape) => {
            if (kind === 'caption') {
              ctx.beginPath();
              ctx.rect(0, 0, w, h);
              ctx.closePath();
              ctx.fillStrokeShape(shape);
              return;
            }

            // Draw tail first
            if (relTail && kind !== 'thought') {
              const dx = relTail.x - cx;
              const dy = relTail.y - cy;
              const len = Math.hypot(dx, dy) || 1;
              const nx = -dy / len;
              const ny = dx / len;
              const baseHalf = Math.min(18, Math.max(8, Math.min(w, h) * 0.14));

              ctx.beginPath();
              ctx.moveTo(cx + nx * baseHalf, cy + ny * baseHalf);
              ctx.lineTo(relTail.x, relTail.y);
              ctx.lineTo(cx - nx * baseHalf, cy - ny * baseHalf);
              ctx.closePath();
              ctx.fillStrokeShape(shape);
            }

            if (relTail && kind === 'thought') {
              for (const t of [0.68, 0.85]) {
                const bx = cx + (relTail.x - cx) * t;
                const by = cy + (relTail.y - cy) * t;
                const r = t < 0.75 ? 7 : 4.5;
                ctx.beginPath();
                ctx.arc(bx, by, r, 0, Math.PI * 2);
                ctx.closePath();
                ctx.fillStrokeShape(shape);
              }
            }

            if (kind === 'shout') {
              const spikes = 16;
              ctx.beginPath();
              for (let i = 0; i < spikes * 2; i++) {
                const angle = (Math.PI * i) / spikes;
                const isOuter = i % 2 === 0;
                const rx = (w / 2) * (isOuter ? 1.06 : 0.84);
                const ry = (h / 2) * (isOuter ? 1.08 : 0.82);
                const px = cx + Math.cos(angle) * rx;
                const py = cy + Math.sin(angle) * ry;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.fillStrokeShape(shape);
            } else if (kind === 'thought') {
              const bumps = 12;
              ctx.beginPath();
              for (let i = 0; i < bumps; i++) {
                const a0 = (Math.PI * 2 * i) / bumps;
                const a1 = (Math.PI * 2 * (i + 1)) / bumps;
                const am = (a0 + a1) / 2;
                const x1 = cx + Math.cos(a1) * (w / 2) * 0.94;
                const y1 = cy + Math.sin(a1) * (h / 2) * 0.94;
                const cpx = cx + Math.cos(am) * (w / 2) * 1.16;
                const cpy = cy + Math.sin(am) * (h / 2) * 1.16;
                if (i === 0) {
                  ctx.moveTo(
                    cx + Math.cos(a0) * (w / 2) * 0.94,
                    cy + Math.sin(a0) * (h / 2) * 0.94
                  );
                }
                ctx.quadraticCurveTo(cpx, cpy, x1, y1);
              }
              ctx.closePath();
              ctx.fillStrokeShape(shape);
            } else {
              // Standard speech or whisper ellipse
              ctx.beginPath();
              ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
              ctx.closePath();
              ctx.fillStrokeShape(shape);
            }
          }}
          fill={style.fillColor}
          stroke={style.strokeColor}
          strokeWidth={style.strokeWidth}
          lineJoin="round"
          dash={kind === 'whisper' ? [6, 5] : undefined}
        />
      )}

      {/* Mask the inner tail seam for speech/whisper */}
      {(kind === 'speech' || kind === 'whisper') && relTail && (
        <Shape
          listening={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath();
            ctx.ellipse(
              cx,
              cy,
              Math.max(1, w / 2 - style.strokeWidth * 0.6),
              Math.max(1, h / 2 - style.strokeWidth * 0.6),
              0,
              0,
              Math.PI * 2
            );
            ctx.closePath();
            ctx.fillStrokeShape(shape);
          }}
          fill={style.fillColor}
        />
      )}

      {/* Text content */}
      <Text
        x={kind === 'caption' ? 12 : 16}
        y={8}
        width={Math.max(20, w - (kind === 'caption' ? 24 : 32))}
        height={Math.max(20, h - 16)}
        text={element.text}
        fontFamily={style.fontFamily}
        fontSize={style.fontSize}
        fontStyle={`${style.fontStyle === 'italic' ? 'italic ' : ''}${style.fontWeight === 'bold' ? 'bold' : 'normal'}`.trim()}
        align={style.align}
        verticalAlign="middle"
        fill={style.textColor}
        stroke={kind === 'sfx' && style.strokeWidth > 0 ? style.strokeColor : undefined}
        strokeWidth={kind === 'sfx' ? style.strokeWidth : 0}
        lineHeight={1.2}
      />

      {/* Selection box + Resize handle + Draggable tail handle */}
      {isSelected && tool === 'select' && !element.locked && (
        <Group>
          <Rect
            x={0}
            y={0}
            width={w}
            height={h}
            stroke="#3B82F6"
            strokeWidth={1.5 * invZoom}
            dash={[5 * invZoom, 4 * invZoom]}
            listening={false}
          />

          {/* Bottom-right resize handle */}
          <Rect
            x={w - 5 * invZoom}
            y={h - 5 * invZoom}
            width={10 * invZoom}
            height={10 * invZoom}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={2 * invZoom}
            draggable
            onDragStart={(e) => {
              e.cancelBubble = true;
              checkpoint();
            }}
            onDragMove={(e) => {
              e.cancelBubble = true;
              const nextW = Math.max(70, Math.round(e.target.x() + 5 * invZoom));
              const nextH = Math.max(44, Math.round(e.target.y() + 5 * invZoom));
              updateTextElementLive(element.id, { w: nextW, h: nextH });
            }}
          />

          {/* Draggable tail tip handle */}
          {relTail && (
            <Circle
              x={relTail.x}
              y={relTail.y}
              radius={6 * invZoom}
              fill="#F59E0B"
              stroke="#0F172A"
              strokeWidth={1.8 * invZoom}
              draggable
              onDragStart={(e) => {
                e.cancelBubble = true;
                checkpoint();
              }}
              onDragMove={(e) => {
                e.cancelBubble = true;
                updateTextElementLive(element.id, {
                  tail: {
                    x: Math.round(element.x + e.target.x()),
                    y: Math.round(element.y + e.target.y()),
                  },
                });
              }}
            />
          )}
        </Group>
      )}
    </Group>
  );
};
