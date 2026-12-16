"use client";

import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { tasksIn, type Task, type TaskMoves } from "@/lib/tasks";
import { describeList } from "./MoveSheet";
import { useTaskPanels } from "./TaskPanels";
import { CatEars, CatTail, DoneMark, isCatTask } from "./TaskList";
import styles from "./TaskList.module.css";
import edgeStyles from "./TaskDnd.module.css";

// Droppables are a task row, a whole list (for empty lines), or a day in
// the month calendar (drop there to move the task to the end of that day).
export type DropData =
  | { type: "task"; listKey: string }
  | { type: "list"; listKey: string }
  | { type: "day"; listKey: string };

// Prefer the task row under the pointer; fall back to the list it is in.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const task = hits.find(
    (h) => h.data?.droppableContainer.data.current?.type === "task",
  );
  return task ? [task] : hits.slice(0, 1);
};

function clientPoint(e: Event): { x: number; y: number } {
  const p = "touches" in e ? (e as TouchEvent).touches[0] : (e as MouseEvent);
  return { x: p?.clientX ?? 0, y: p?.clientY ?? 0 };
}

/** How long a task is held at a screen edge before the page flips. */
const EDGE_DELAY = 600;
/** While still held there, flip again this often. */
const EDGE_REPEAT = 1000;
/** Width of the edge zones: 10% of the window, at most 64px. */
const edgeWidth = () => Math.min(64, window.innerWidth * 0.1);

/**
 * Drag-and-drop for tasks. While dragging, the task is moved in local state
 * (so lists open a gap where it will land); on drop its new list and
 * position are saved, and Escape puts everything back.
 */
export default function TaskDnd({
  tasks,
  moves,
  onDraggingChange,
  onEdge,
  unit = "week",
  moveTo,
  children,
}: {
  tasks: Task[];
  moves: TaskMoves;
  /** Told when a drag starts and ends (e.g. to ignore swipes meanwhile). */
  onDraggingChange?: (dragging: boolean) => void;
  /** Flip to the previous (-1) or next (1) page while dragging. */
  onEdge?: (dir: -1 | 1) => void;
  /** What a flip moves by, for the edge labels. */
  unit?: "week" | "day";
  /** Moves a task to the end of a list (for drops on the month calendar). */
  moveTo?: (id: string, listKey: string) => void;
  children: React.ReactNode;
}) {
  const sensors = useSensors(
    // A small move starts a drag, so a plain click still edits the task.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // On touch, press and hold to drag; a quick swipe still scrolls.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
  );
  const [dragging, setDragging] = useState<Task | null>(null);
  const { notify } = useTaskPanels();
  const start = useRef<{
    task: Task;
    snapshot: Task[];
    x: number;
    y: number;
    flipped: boolean;
  } | null>(null);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // Holding the task at the left/right edge flips to the previous/next week
  // (or day), so it can be dropped there.
  const [edge, setEdge] = useState<-1 | 1 | null>(null);
  const edgeRef = useRef<-1 | 1 | null>(null);
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onEdgeRef = useRef(onEdge);
  onEdgeRef.current = onEdge;
  const stopEdge = () => {
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    edgeTimer.current = null;
  };
  const enterEdge = (dir: -1 | 1 | null) => {
    if (dir === edgeRef.current) return;
    stopEdge();
    edgeRef.current = dir;
    setEdge(dir);
    if (!dir) return;
    const flip = (delay: number) => {
      edgeTimer.current = setTimeout(() => {
        if (start.current) start.current.flipped = true;
        onEdgeRef.current?.(dir);
        flip(EDGE_REPEAT);
      }, delay);
    };
    flip(EDGE_DELAY);
  };
  useEffect(() => stopEdge, []);

  function onDragStart(e: DragStartEvent) {
    const task = tasksRef.current.find((t) => t.id === e.active.id);
    if (!task) return;
    start.current = {
      task,
      snapshot: tasksRef.current,
      ...clientPoint(e.activatorEvent),
      flipped: false,
    };
    moves.pin(task.id);
    setDragging(task);
    onDraggingChange?.(true);
  }

  function onDragMove(e: DragMoveEvent) {
    const { over, active } = e;
    if (!start.current) return;
    if (onEdge) {
      const x = start.current.x + e.delta.x;
      const w = edgeWidth();
      const dir = x < w ? -1 : x > window.innerWidth - w ? 1 : null;
      enterEdge(dir);
      if (dir) return; // over an edge: don't preview a spot under it
    }
    if (!over || over.id === active.id) return;
    const data = over.data.current as DropData | undefined;
    if (!data || data.type === "day") return; // calendar days: handled on drop

    const current = tasksRef.current;
    const self = current.find((t) => t.id === active.id);
    if (!self) return;
    const others = tasksIn(
      current.filter((t) => t.id !== active.id),
      data.listKey,
    );

    let index = others.length; // over a list's empty lines: append
    if (data.type === "task") {
      const i = others.findIndex((t) => t.id === over.id);
      const pointerY = start.current.y + e.delta.y;
      const below = pointerY > over.rect.top + over.rect.height / 2;
      index = i + (below ? 1 : 0);
    }

    const currentIndex = tasksIn(current, self.list_key).findIndex(
      (t) => t.id === self.id,
    );
    if (self.list_key === data.listKey && currentIndex === index) return;
    moves.previewMove(self.id, data.listKey, index);
  }

  function finish() {
    start.current = null;
    stopEdge();
    edgeRef.current = null;
    setEdge(null);
    moves.pin(null);
    setDragging(null);
    // Cleared after the touchend that ended the drag has been seen.
    setTimeout(() => onDraggingChange?.(false), 0);
  }

  function onDragEnd(e: DragEndEvent) {
    const from = start.current?.task;
    const data = e.over?.data.current as DropData | undefined;
    if (from && data?.type === "day") {
      // Dropped on a calendar day: to the end of that day, which may not be loaded.
      const now = tasksRef.current.find((t) => t.id === from.id);
      if (now?.list_key === data.listKey) moves.saveMove(from.id, from);
      else moveTo?.(from.id, data.listKey);
      if (from.list_key !== data.listKey)
        notify(`Moved to ${describeList(data.listKey, [])}`);
    } else if (from) moves.saveMove(from.id, from);
    finish();
  }

  function onDragCancel() {
    if (start.current) {
      // After flipping pages the snapshot is of another week: reload instead.
      if (start.current.flipped) {
        moves.pin(null);
        moves.reload();
      } else moves.restore(start.current.snapshot);
    }
    finish();
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div
            className={`${styles.row} ${styles.overlay} ${dragging.done ? styles.done : ""} ${
              dragging.color ? styles.colored : ""
            } ${isCatTask(dragging.text) ? styles.cat : ""}`}
            data-color={dragging.color ?? undefined}
          >
            {isCatTask(dragging.text) && <CatEars />}
            {dragging.done && <DoneMark />}
            <span className={styles.text}>
              {dragging.text}
              {isCatTask(dragging.text) && <CatTail />}
            </span>
          </div>
        )}
      </DragOverlay>
      {dragging && onEdge && (
        <>
          <div
            className={`${edgeStyles.edge} ${edgeStyles.prev} ${edge === -1 ? edgeStyles.active : ""}`}
            aria-hidden
          >
            <span>‹ Previous {unit}</span>
          </div>
          <div
            className={`${edgeStyles.edge} ${edgeStyles.next} ${edge === 1 ? edgeStyles.active : ""}`}
            aria-hidden
          >
            <span>Next {unit} ›</span>
          </div>
        </>
      )}
    </DndContext>
  );
}
