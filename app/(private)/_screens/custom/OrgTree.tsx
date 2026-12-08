"use client";

import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Building, ChevronRight, FolderTree, GripVertical, Move, Plus, Store, Warehouse } from "lucide-react";
import { cn } from "@/shared/lib/cn";
import { useMemo, useState } from "react";
import { describeError } from "@/shared/api/client";
import { useApiList, useApiMutation } from "@/shared/api/hooks";
import { AccessGuard } from "@/shared/auth/session";
import { buildBody, FormField, initialValues, validate, type Values } from "@/shared/screens/form";
import type { FieldDef, Row } from "@/shared/screens/types";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Dialog } from "@/shared/ui/Dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Select } from "@/shared/ui/Select";
import { useAppToast } from "@/shared/ui/ToastContainer";

type Node = Row & { children: Node[] };

const ICONS: Record<string, typeof Store> = { store: Store, warehouse: Warehouse, legal_entity: Building };

const FIELDS: FieldDef[] = [
	{ name: "name", label: "Name", required: true },
	{ name: "code", label: "Code", required: true },
	{ name: "unit_type", label: "Type", type: "select", required: true, default: "region", options: ["company", "region", "area", "legal_entity", "store", "warehouse"].map((v) => ({ value: v, label: v.replace("_", " ") })) },
];

function descendants(n: Node): Set<string> {
	const s = new Set<string>([String(n.id)]);
	n.children.forEach((c) => descendants(c).forEach((x) => s.add(x)));
	return s;
}

function Branch({ node, depth, onMove, canMove, dragging }: { node: Node; depth: number; onMove: (n: Node) => void; canMove: boolean; dragging?: string }) {
	const [open, setOpen] = useState(depth < 2);
	const Icon = ICONS[String(node.unit_type)] ?? FolderTree;
	const { setNodeRef: setDragRef, listeners, attributes, isDragging } = useDraggable({ id: String(node.id), disabled: !canMove || !node.parent_id });
	const { setNodeRef: setDropRef, isOver } = useDroppable({ id: String(node.id) });
	return (
		<li>
			<div
				ref={setDropRef}
				className={cn("group flex items-center gap-2 rounded-lg py-1.5 pr-2 hover:bg-text-50", isOver && dragging !== String(node.id) && "bg-brand-subtle ring-2 ring-brand", isDragging && "opacity-40")}
				style={{ paddingLeft: depth * 20 + 4 }}
			>
				{canMove && node.parent_id ? (
					<button type="button" ref={setDragRef} {...listeners} {...attributes} aria-label={`Drag ${node.name} to a new parent`} className="flex size-6 cursor-grab touch-none items-center justify-center rounded text-text-400 hover:text-text-700 focus-visible:outline-2 focus-visible:outline-brand active:cursor-grabbing">
						<GripVertical className="size-4" />
					</button>
				) : (
					<span className="size-6" aria-hidden />
				)}
				<button type="button" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} disabled={!node.children.length} onClick={() => setOpen((o) => !o)} className="flex size-6 cursor-pointer items-center justify-center rounded text-text-500 disabled:invisible">
					<ChevronRight className={`size-4 transition-transform ${open ? "rotate-90" : ""}`} />
				</button>
				<Icon className="size-4 shrink-0 text-brand-fg" aria-hidden />
				<span className="min-w-0 truncate text-sm font-medium text-text-900">{node.name}</span>
				<span className="font-mono text-xs text-text-400">{node.code}</span>
				<Badge size="sm">{String(node.unit_type ?? "").replace("_", " ")}</Badge>
				{canMove && node.parent_id && (
					<Button variant="ghost" size="xs" leftIcon={<Move />} className="ml-auto opacity-0 focus-visible:opacity-100 group-hover:opacity-100" onClick={() => onMove(node)}>
						Move
					</Button>
				)}
			</div>
			{open && node.children.length > 0 && (
				<ul>
					{node.children.map((c) => (
						<Branch key={String(c.id)} node={c} depth={depth + 1} onMove={onMove} canMove={canMove} dragging={dragging} />
					))}
				</ul>
			)}
		</li>
	);
}

/** Company → region → area → legal entity → store/warehouse. */
export function OrgTree() {
	const toast = useAppToast();
	const units = useApiList("/org/units", { limit: 200 });
	const [adding, setAdding] = useState(false);
	const [moving, setMoving] = useState<Node>();
	const [newParent, setNewParent] = useState("");
	const [confirm, setConfirm] = useState(false);
	const [parentFor, setParentFor] = useState("");
	const [values, setValues] = useState<Values>(() => initialValues(FIELDS));
	const [errors, setErrors] = useState<Record<string, string>>({});

	const { roots, byId } = useMemo(() => {
		const map = new Map<string, Node>();
		(units.data?.items ?? []).forEach((u) => map.set(String(u.id), { ...u, children: [] }));
		const roots: Node[] = [];
		map.forEach((n) => {
			const p = n.parent_id ? map.get(String(n.parent_id)) : undefined;
			(p ? p.children : roots).push(n);
		});
		return { roots, byId: map };
	}, [units.data]);

	const create = useApiMutation<Row, Row>({ method: "POST", path: "/org/units", invalidate: ["/org/units"], onSuccess: () => { setAdding(false); setValues(initialValues(FIELDS)); toast.success("Unit added."); } });
	const move = useApiMutation<Row, Row>({ method: "POST", invalidate: ["/org/units", "/org/locations"], onSuccess: () => { setMoving(undefined); setConfirm(false); toast.success("Moved."); } });

	const [dragging, setDragging] = useState<string>();
	const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
	function onDragEnd(e: DragEndEvent) {
		setDragging(undefined);
		const from = byId.get(String(e.active.id));
		const to = e.over ? byId.get(String(e.over.id)) : undefined;
		if (!from || !to || from.id === to.id || to.id === from.parent_id) return;
		// A unit can't go under itself or its own descendants.
		if (descendants(from).has(String(to.id))) return toast.error("A unit can't be moved under one of its own branches.");
		setMoving(from);
		setNewParent(String(to.id));
		setConfirm(true); // the same confirmation as the Move button: moving changes which roles cover these stores
	}

	const blocked = moving ? descendants(moving) : new Set<string>();
	const options = [...byId.values()].filter((n) => !blocked.has(String(n.id))).map((n) => ({ value: String(n.id), label: `${n.name} (${String(n.unit_type ?? "").replace("_", " ")})` }));

	return (
		<AccessGuard perm="org.manage">
			<div className="space-y-5">
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div className="space-y-1">
						<h2 className="text-2xl font-semibold tracking-tight text-text-900">Org tree</h2>
						<p className="max-w-2xl text-sm text-text-500">Drag a unit onto its new parent (or use Move). Roles are assigned to a branch of this tree, so moving a unit changes who can see its stores.</p>
					</div>
					<Button leftIcon={<Plus />} onClick={() => setAdding(true)}>Add unit</Button>
				</div>
				<section className="rounded-xl border border-text-200 bg-surface p-3 sm:p-4">
					{units.isLoading ? <p className="p-6 text-center text-sm text-text-500">Loading…</p> : roots.length === 0 ? <EmptyState title="No org units yet" description="Add the company first, then regions and stores beneath it." /> : <DndContext sensors={sensors} onDragStart={(e) => setDragging(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setDragging(undefined)}><ul>{roots.map((r) => <Branch key={String(r.id)} node={r} depth={0} onMove={(n) => { setMoving(n); setNewParent(""); }} canMove dragging={dragging} />)}</ul></DndContext>}
				</section>
			</div>

			<Dialog open={adding} onClose={() => setAdding(false)} size="md" title="Add org unit"
				footer={<><Button variant="neutral" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit" form="unit-form" loading={create.isPending}>Add unit</Button></>}>
				<form id="unit-form" noValidate className="flex flex-col gap-4" onSubmit={(e) => {
					e.preventDefault();
					const errs = validate(FIELDS, values);
					setErrors(errs);
					if (Object.keys(errs).length) return;
					create.mutate({ body: { ...buildBody(FIELDS, values), ...(parentFor && { parent_id: parentFor }) } }, { onError: (err) => (err.fields.length ? setErrors(err.fieldMap()) : toast.error(describeError(err))) });
				}}>
					{FIELDS.map((f) => <FormField key={f.name} def={f} value={values[f.name]} error={errors[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />)}
					<FormField def={{ name: "parent_id", label: "Parent unit", type: "select", options: [...byId.values()].map((n) => ({ value: String(n.id), label: String(n.name) })), helper: "Leave blank only for the company root." }} value={parentFor} onChange={(v) => setParentFor(String(v))} />
				</form>
			</Dialog>

			<Dialog open={!!moving && !confirm} onClose={() => setMoving(undefined)} size="sm" title={`Move ${moving?.name ?? ""}`} description="Choose the new parent."
				footer={<><Button variant="neutral" onClick={() => setMoving(undefined)}>Cancel</Button><Button disabled={!newParent} onClick={() => setConfirm(true)}>Continue</Button></>}>
				<Select aria-label="New parent" value={newParent} onChange={(e) => setNewParent(e.target.value)} placeholder="Select a parent…" options={options} />
			</Dialog>

			<ConfirmDialog open={confirm} onCancel={() => setConfirm(false)} tone="warning" title="Move this unit?"
				description={`“${moving?.name}” and everything under it will move to “${byId.get(newParent)?.name}”.`}
				notice="Roles assigned to the old branch no longer cover these stores, and roles on the new branch start covering them."
				confirmLabel="Move"
				onConfirm={async () => { await move.mutateAsync({ path: `/org/units/${moving!.id}/move`, body: { parent_id: newParent } }).catch((e) => { toast.error(describeError(e)); throw e; }); }} />
		</AccessGuard>
	);
}
