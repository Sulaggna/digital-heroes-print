'use client';
import { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Group, Transformer } from 'react-konva';
import type Konva from 'konva';
import { fitText, PT_TO_MM } from '@/lib/fit';
import { clampElement, isInside } from '@/lib/design';
import type { DesignDocument, DesignElement } from '@/lib/types';
import { cssFamily, measureEmClient } from './fonts-client';

interface Props {
  doc: DesignDocument;
  width: number; // px available
  selectedId: string | null;
  imageUrls: Record<string, string>;
  fontsReady: boolean;
  cornerRadius: number;
  onSelect: (id: string | null) => void;
  onChange: (el: DesignElement) => void;
}

function useHtmlImage(url: string | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) return;
    const i = new window.Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => setImg(i);
    i.src = url;
  }, [url]);
  return img;
}

function ImageNode({ url, w, h }: { url?: string; w: number; h: number }) {
  const img = useHtmlImage(url);
  if (!img) return <Rect width={w} height={h} fill="#E9EAE6" />;
  // Contain within the box, like the server renderer.
  const k = Math.min(w / img.width, h / img.height);
  const iw = img.width * k;
  const ih = img.height * k;
  return <KImage image={img} x={(w - iw) / 2} y={(h - ih) / 2} width={iw} height={ih} />;
}

export default function CanvasStage({ doc, width, selectedId, imageUrls, fontsReady, cornerRadius, onSelect, onChange }: Props) {
  const b = doc.bleed_mm;
  const W = doc.width_mm + 2 * b;
  const H = doc.height_mm + 2 * b;
  const scale = width / W;
  const height = H * scale;
  const s = (mm: number) => mm * scale;
  const area = doc.printArea;
  const trRef = useRef<Konva.Transformer>(null);
  const nodes = useRef<Record<string, Konva.Group | null>>({});

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selectedId ? nodes.current[selectedId] : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, doc]);

  // Area in absolute stage px (stage origin = bleed corner).
  const areaPx = { x: s(area.x + b), y: s(area.y + b), w: s(area.w), h: s(area.h) };

  function commitFromNode(el: DesignElement, node: Konva.Group) {
    const sx = node.scaleX();
    const sy = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    const next = clampElement(
      {
        ...el,
        cx: node.x() / scale - b,
        cy: node.y() / scale - b,
        w: Math.max(1, el.w * sx),
        h: Math.max(1, el.h * sy),
        rotation: Math.round(node.rotation() * 10) / 10,
      },
      area,
    );
    node.position({ x: s(next.cx + b), y: s(next.cy + b) });
    onChange(next);
  }

  return (
    <Stage width={width} height={height} onMouseDown={(e) => { if (e.target === e.target.getStage() || e.target.name() === 'bg') onSelect(null); }}
      onTouchStart={(e) => { if (e.target === e.target.getStage() || e.target.name() === 'bg') onSelect(null); }} style={{ touchAction: 'none' }}>
      <Layer>
        {/* Background runs into the bleed */}
        <Rect name="bg" x={0} y={0} width={s(W)} height={s(H)} fill={doc.background} />
        <Group x={s(b)} y={s(b)}>
          {doc.elements.map((el) => {
            const w = s(el.w);
            const h = s(el.h);
            const common = {
              ref: (n: Konva.Group | null) => { nodes.current[el.id] = n; },
              x: s(el.cx), y: s(el.cy), offsetX: w / 2, offsetY: h / 2, rotation: el.rotation,
              draggable: !el.locked,
              onMouseDown: () => onSelect(el.id),
              onTap: () => onSelect(el.id),
              dragBoundFunc: function (this: Konva.Node, pos: Konva.Vector2d) {
                // pos is absolute; convert to mm centre, clamp, convert back.
                const c = clampElement({ ...el, cx: pos.x / scale - b, cy: pos.y / scale - b }, area);
                return { x: s(c.cx + b), y: s(c.cy + b) };
              },
              onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => commitFromNode(el, e.target as unknown as Konva.Group),
              onTransformEnd: (e: Konva.KonvaEventObject<Event>) => commitFromNode(el, e.target as unknown as Konva.Group),
            };
            if (el.type === 'rect') return <Group key={el.id} {...common}><Rect width={w} height={h} fill={el.fill} cornerRadius={el.radius ? s(el.radius) : 0} /></Group>;
            if (el.type === 'image') return <Group key={el.id} {...common}><ImageNode url={imageUrls[el.src]} w={w} h={h} /></Group>;
            const fit = fontsReady ? fitText(el.text, el.fontFamily, el.w, el.h, el.fit, measureEmClient) : null;
            const sizeMm = (fit?.sizePt ?? 12) * PT_TO_MM;
            return (
              <Group key={el.id} {...common}>
                <Rect width={w} height={h} fill="transparent" />
                <Text text={el.text} width={w} height={h} align={el.align} verticalAlign="middle" wrap="none"
                  fontFamily={`"${cssFamily(el.fontFamily)}"`} fontSize={s(sizeMm)} letterSpacing={s((fit?.tracking ?? 0) * sizeMm)} fill={el.color} listening={false} />
                {fit?.overflow && <Rect width={w} height={h} stroke="#C8261E" strokeWidth={1} dash={[4, 3]} listening={false} />}
              </Group>
            );
          })}
        </Group>
        {/* Guides: bleed zone shading, trim, printable area */}
        <Rect x={0} y={0} width={s(W)} height={s(b)} fill="rgba(35,39,46,0.12)" listening={false} />
        <Rect x={0} y={s(H - b)} width={s(W)} height={s(b)} fill="rgba(35,39,46,0.12)" listening={false} />
        <Rect x={0} y={s(b)} width={s(b)} height={s(H - 2 * b)} fill="rgba(35,39,46,0.12)" listening={false} />
        <Rect x={s(W - b)} y={s(b)} width={s(b)} height={s(H - 2 * b)} fill="rgba(35,39,46,0.12)" listening={false} />
        <Rect x={s(b)} y={s(b)} width={s(doc.width_mm)} height={s(doc.height_mm)} cornerRadius={s(cornerRadius)} stroke="#23272E" strokeWidth={1} listening={false} />
        <Rect x={areaPx.x} y={areaPx.y} width={areaPx.w} height={areaPx.h} stroke="#009FE3" strokeWidth={1} dash={[6, 4]} listening={false} />
        <Transformer ref={trRef} rotateEnabled keepRatio={false} rotationSnaps={[0, 90, 180, 270]} anchorSize={9} borderStroke="#E6007E" anchorStroke="#E6007E"
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 4 || newBox.height < 4) return oldBox;
            // newBox: absolute px, x/y = rotated top-left corner. Reject boxes that leave the print area.
            const r = newBox.rotation; // Konva box rotation is in radians
            const cx = newBox.x + (newBox.width / 2) * Math.cos(r) - (newBox.height / 2) * Math.sin(r);
            const cy = newBox.y + (newBox.width / 2) * Math.sin(r) + (newBox.height / 2) * Math.cos(r);
            const probe = { cx: cx / scale - b, cy: cy / scale - b, w: newBox.width / scale, h: newBox.height / scale, rotation: newBox.rotation * 180 / Math.PI };
            return isInside(probe, area) ? newBox : oldBox;
          }} />
      </Layer>
    </Stage>
  );
}
