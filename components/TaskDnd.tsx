"use client";

import { useRef, useState } from "react";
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
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { tasksIn, type Task, type TaskMoves } from "@/lib/tasks";
import styles from "./TaskList.module.css";

// Droppables are either a task row or a whole list (for empty lines).
export type DropData = { type: "task"; listKey: string } | { type: "list"; listKey: string };

// Prefer the task row under the pointer; fall back to the list it is in.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const task = hits.find((h) => h.data?.droppableContainer.data.current?.type === "task");
  return task ? [task] : hits.slice(0, 1);
};

function clientY(e: Event): number {
  if ("touches" in e) return (e as TouchEvent).touches[0]?.clientY ?? 0;
  return (e as MouseEvent).clientY;
}

/**
 * Drag-and-drop for tasks. While dragging, the task is moved in local state
 * (so lists open a gap where it will land); on drop its new list and
 * position are saved, and Escape puts everything back.
 */
export default function TaskDnd({
  tasks,
  moves,
  onDraggingChange,
  children,
}: {
  tasks: Task[];
  moves: TaskMoves;
  /** Told when a drag starts and ends (e.g. to ignore swipes meanwhile). */
  onDraggingChange?: (dragging: boolean) => void;
  children: React.ReactNode;
}) {
  const sensors = useSensors(
    // A small move starts a drag, so a plain click still edits the task.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // On touch, press and hold to drag; a quick swipe still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );
  const [dragging, setDragging] = useState<Task | null>(null);
  const start = useRef<{ task: Task; snapshot: Task[]; y: number } | null>(null);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  function onDragStart(e: DragStartEvent) {
    const task = tasksRef.current.find((t) => t.id === e.active.id);
    if (!task) return;
    start.current = { task, snapshot: tasksRef.current, y: clientY(e.activatorEvent) };
    setDragging(task);
    onDraggingChange?.(true);
  }

  function onDragMove(e: DragMoveEvent) {
    const { over, active } = e;
    if (!over || !start.current || over.id === active.id) return;
    const data = over.data.current as DropData | undefined;
    if (!data) return;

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

    const currentIndex = tasksIn(current, self.list_key).findIndex((t) => t.id === self.id);
    if (self.list_key === data.listKey && currentIndex === index) return;
    moves.previewMove(self.id, data.listKey, index);
  }

  function finish() {
    start.current = null;
    setDragging(null);
    // Cleared after the touchend that ended the drag has been seen.
    setTimeout(() => onDraggingChange?.(false), 0);
  }

  function onDragEnd() {
    if (start.current) moves.saveMove(start.current.task.id, start.current.task);
    finish();
  }

  function onDragCancel() {
    if (start.current) moves.restore(start.current.snapshot);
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
            }`}
            data-color={dragging.color ?? undefined}
          >
            <span className={styles.text}>{dragging.text}</span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
