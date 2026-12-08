// shared/pos/useCatalog.ts — the local catalog, joined and ready to sell from.
// Everything comes from the OfflineStore, so scanning and the product grid
// never wait for the network (scan-to-line target: < 100 ms).
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getMeta, getOfflineStore } from "@/shared/offline/store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export type CatalogItem = {
	variantId: string;
	productId: string;
	name: string;
	sku?: string;
	price?: string;
	uomId?: string;
	categoryId?: string;
	weighed: boolean;
	ageMin?: number | null;
	allowPriceOverride: boolean;
};

export type Category = { id: string; name: string };

export function useCatalog(version = 0) {
	const [items, setItems] = useState<CatalogItem[]>([]);
	const [barcodes, setBarcodes] = useState<Map<string, string>>(new Map());
	const [categories, setCategories] = useState<Category[]>([]);
	const [loading, setLoading] = useState(true);

	const load = useCallback(async () => {
		const s = getOfflineStore();
		const [products, variants, codes, prices, avail, cats] = await Promise.all([
			s.getAll<Row>("products"),
			s.getAll<Row>("variants"),
			s.getAll<Row>("barcodes"),
			s.getAll<Row>("prices"),
			s.getAll<Row>("availability"),
			getMeta<Row[]>("categories"),
		]);
		const pById = new Map(products.map((p) => [String(p.id), p]));
		const priceBy = new Map(prices.map((p) => [String(p.variant_id), p]));
		// Items the site does not carry are hidden; anything not listed is sellable.
		const unavailable = new Set(avail.filter((a) => a.is_available === false).map((a) => String(a.variant_id)));
		setItems(
			variants
				.map((v): CatalogItem | undefined => {
					const p = pById.get(String(v.product_id));
					if (!p || p.status === "inactive" || v.status === "inactive" || unavailable.has(String(v.id))) return undefined;
					const price = priceBy.get(String(v.id));
					return {
						variantId: String(v.id),
						productId: String(p.id),
						name: [p.name, v.label].filter(Boolean).join(" · "),
						sku: v.sku,
						price: price?.price,
						uomId: price?.uom_id ?? p.base_uom_id,
						categoryId: p.category_id ? String(p.category_id) : undefined,
						weighed: Boolean(p.is_weighed),
						ageMin: p.age_restricted_min ?? null,
						allowPriceOverride: Boolean(p.allow_price_override),
					};
				})
				.filter((x): x is CatalogItem => !!x)
				.sort((a, b) => a.name.localeCompare(b.name)),
		);
		setBarcodes(new Map(codes.map((b) => [String(b.barcode), String(b.variant_id)])));
		setCategories((cats ?? []).map((c) => ({ id: String(c.id), name: String(c.name) })));
		setLoading(false);
	}, []);

	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		void load();
	}, [load, version]);

	const byVariant = useMemo(() => new Map(items.map((i) => [i.variantId, i])), [items]);
	const findByCode = useCallback(
		(code: string): CatalogItem | undefined => {
			const id = barcodes.get(code);
			if (id) return byVariant.get(id);
			return items.find((i) => i.sku === code);
		},
		[barcodes, byVariant, items],
	);

	return { items, categories, loading, findByCode, byVariant, reload: load };
}
