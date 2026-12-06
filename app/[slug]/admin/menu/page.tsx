"use client";

import { use, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChefHat,
  Edit3,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { formatMoney } from "@/lib/store";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { MenuItem } from "@/lib/types";

const ALLERGEN_OPTIONS = ["Dairy", "Nuts", "Gluten", "Soy", "Vegan"] as const;
const SPICE_OPTIONS = ["Mild", "Medium", "Spicy"] as const;

interface DishFormState {
  id?: string;
  name: string;
  description: string;
  image_url: string;
  category_id: string;
  station_id: string;
  price_full: string;
  price_half: string;
  allergens: string[];
  spice_options: string[];
  is_deal: boolean;
  is_available: boolean;
}

export default function AdminMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { snapshot, loading, client, refresh } = useTenantSnapshot(slug);
  const { toast } = useToast();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");

  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [savingDish, setSavingDish] = useState(false);
  const [dishForm, setDishForm] = useState<DishFormState>({
    name: "",
    description: "",
    image_url: "",
    category_id: "",
    station_id: "",
    price_full: "",
    price_half: "",
    allergens: [],
    spice_options: [],
    is_deal: false,
    is_available: true,
  });

  if (loading || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading Menu Builder...
      </div>
    );
  }

  const { restaurant, categories, menuItems, stations } = snapshot;
  const sortedCategories = [...categories].sort((a, b) => a.sort_order - b.sort_order);

  const visibleItems =
    selectedCategoryId === "all"
      ? menuItems
      : menuItems.filter((item) => item.category_id === selectedCategoryId);

  // Category CRUD
  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const catName = newCategoryName.trim();
    await client.createMenuCategory({
      restaurant_id: restaurant.id,
      name: catName,
      sort_order: sortedCategories.length + 1,
    });
    setNewCategoryName("");
    await refresh();
    toast(`Category "${catName}" created`);
  };

  const handleRenameCategory = async (categoryId: string) => {
    if (!editingCatName.trim()) return;
    await client.updateMenuCategory(restaurant.id, categoryId, {
      name: editingCatName.trim(),
    });
    setEditingCatId(null);
    await refresh();
    toast("Category renamed");
  };

  const handleMoveCategory = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sortedCategories.length) return;
    const ids = sortedCategories.map((c) => c.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIndex, 0, moved);
    await client.reorderMenuCategories(restaurant.id, ids);
    await refresh();
    toast("Category order updated", "info");
  };

  const handleDeleteCategory = async (categoryId: string) => {
    await client.deleteMenuCategory(restaurant.id, categoryId);
    if (selectedCategoryId === categoryId) setSelectedCategoryId("all");
    await refresh();
    toast("Category deleted", "info");
  };

  // Dish CRUD
  const openCreateDish = () => {
    setDishForm({
      name: "",
      description: "",
      image_url: "",
      category_id:
        selectedCategoryId !== "all"
          ? selectedCategoryId
          : sortedCategories[0]?.id ?? "",
      station_id: stations[0]?.id ?? "",
      price_full: "",
      price_half: "",
      allergens: [],
      spice_options: [],
      is_deal: false,
      is_available: true,
    });
    setDishModalOpen(true);
  };

  const openEditDish = (item: MenuItem) => {
    setDishForm({
      id: item.id,
      name: item.name,
      description: item.description,
      image_url: item.image_url ?? "",
      category_id: item.category_id,
      station_id: item.station_id ?? "",
      price_full: String(item.price_full),
      price_half: item.price_half !== null ? String(item.price_half) : "",
      allergens: [...item.allergens],
      spice_options: [...item.spice_options],
      is_deal: item.is_deal,
      is_available: item.is_available,
    });
    setDishModalOpen(true);
  };

  const toggleMultiValue = (field: "allergens" | "spice_options", value: string) => {
    setDishForm((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((v) => v !== value)
          : [...prev[field], value],
      };
    });
  };

  const handleSaveDish = async (e: FormEvent) => {
    e.preventDefault();
    if (!dishForm.name.trim() || !dishForm.category_id) return;
    setSavingDish(true);
    try {
      const priceFull = Number(dishForm.price_full) || 0;
      const priceHalf =
        dishForm.price_half.trim() !== "" ? Number(dishForm.price_half) : null;

      if (dishForm.id) {
        await client.updateMenuItem(restaurant.id, dishForm.id, {
          name: dishForm.name.trim(),
          description: dishForm.description.trim(),
          image_url: dishForm.image_url.trim() || null,
          category_id: dishForm.category_id,
          station_id: dishForm.station_id || null,
          price_full: priceFull,
          price_half: priceHalf,
          allergens: dishForm.allergens,
          spice_options: dishForm.spice_options,
          is_deal: dishForm.is_deal,
          is_available: dishForm.is_available,
        });
      } else {
        await client.createMenuItem({
          restaurant_id: restaurant.id,
          name: dishForm.name.trim(),
          description: dishForm.description.trim(),
          image_url: dishForm.image_url.trim() || null,
          category_id: dishForm.category_id,
          station_id: dishForm.station_id || null,
          price_full: priceFull,
          price_half: priceHalf,
          allergens: dishForm.allergens,
          spice_options: dishForm.spice_options,
          is_deal: dishForm.is_deal,
          is_available: dishForm.is_available,
        });
      }

      setDishModalOpen(false);
      await refresh();
      toast(
        dishForm.id
          ? `Saved "${dishForm.name.trim()}"`
          : `Added "${dishForm.name.trim()}" to menu`
      );
    } finally {
      setSavingDish(false);
    }
  };

  const handleDeleteDish = async (menuItemId: string) => {
    await client.deleteMenuItem(restaurant.id, menuItemId);
    await refresh();
    toast("Dish removed from menu", "info");
  };

  const handleToggleStock = async (item: MenuItem) => {
    const nextAvailable = !item.is_available;
    await client.toggleMenuItemAvailability(restaurant.id, item.id, nextAvailable);
    await refresh();
    toast(
      nextAvailable
        ? `"${item.name}" marked In Stock`
        : `"${item.name}" marked Sold Out`,
      nextAvailable ? "success" : "info"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
            Menu Builder
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            Categories &amp; Live Dishes
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Every stock toggle and menu edit syncs instantly to Guest QR menus.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateDish}
          disabled={sortedCategories.length === 0}
          className="inline-flex items-center gap-2 rounded-2xl bg-brand-accent px-5 py-2.5 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Menu Item
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Categories Manager */}
        <section className="space-y-4 rounded-3xl border border-surface-border bg-surface-card p-5 shadow-card-light lg:col-span-4">
          <div>
            <h2 className="text-sm font-extrabold">Categories ({sortedCategories.length})</h2>
            <p className="text-[11px] text-ink-secondary">
              Create, rename, or reorder menu sections
            </p>
          </div>

          <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category..."
              className="flex-1 rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-xs outline-none focus:border-brand-accent"
            />
            <button
              type="submit"
              className="rounded-xl bg-brand-accent px-3 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                selectedCategoryId === "all"
                  ? "bg-brand-accent-soft text-brand-accent"
                  : "text-ink-secondary hover:bg-surface-muted"
              }`}
            >
              <span>All Dishes</span>
              <span className="tabular-mono">{menuItems.length}</span>
            </button>

            {sortedCategories.map((cat, idx) => {
              const count = menuItems.filter((m) => m.category_id === cat.id).length;
              const isSelected = selectedCategoryId === cat.id;
              const isEditing = editingCatId === cat.id;

              return (
                <div
                  key={cat.id}
                  className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 transition ${
                    isSelected
                      ? "border-brand-accent bg-brand-accent-soft/50"
                      : "border-transparent bg-surface-canvas hover:border-surface-border"
                  }`}
                >
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-1">
                      <input
                        type="text"
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleRenameCategory(cat.id);
                        }}
                        className="w-full rounded-lg border border-brand-accent bg-surface-card px-2 py-1 text-xs outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameCategory(cat.id)}
                        className="rounded-lg bg-status-live/15 p-1 text-status-live"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className="flex flex-1 items-center justify-between text-left text-xs font-semibold"
                    >
                      <span className="truncate">{cat.name}</span>
                      <span className="ml-2 tabular-mono text-[11px] text-ink-muted">
                        {count}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveCategory(idx, -1)}
                      className="rounded p-1 text-ink-muted hover:text-ink-primary disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedCategories.length - 1}
                      onClick={() => void handleMoveCategory(idx, 1)}
                      className="rounded p-1 text-ink-muted hover:text-ink-primary disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setEditingCatName(cat.name);
                      }}
                      className="rounded p-1 text-ink-muted hover:text-ink-primary"
                      title="Rename"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCategory(cat.id)}
                      className="rounded p-1 text-ink-muted hover:text-status-alert"
                      title="Delete category"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Dishes List */}
        <section className="space-y-3 lg:col-span-8">
          {visibleItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-surface-border bg-surface-card p-12 text-center">
              <p className="text-sm font-bold">No dishes in this category yet</p>
              <p className="mt-1 text-xs text-ink-secondary">
                {sortedCategories.length === 0
                  ? "Create your first category on the left, then add dishes."
                  : "Add your first dish to start receiving guest QR orders."}
              </p>
              {sortedCategories.length > 0 && (
                <button
                  type="button"
                  onClick={openCreateDish}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Menu Item
                </button>
              )}
            </div>
          ) : (
            visibleItems.map((item) => {
              const station = stations.find((s) => s.id === item.station_id);
              const category = categories.find((c) => c.id === item.category_id);

              return (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-surface-card p-4 transition ${
                    item.is_available
                      ? "border-surface-border"
                      : "border-surface-border opacity-65"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-surface-border bg-surface-canvas">
                      {item.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="h-5 w-5 text-ink-muted" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold">{item.name}</h3>
                        {item.is_deal && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-brand-accent-soft px-2 py-0.5 text-[10px] font-bold text-brand-accent">
                            <Sparkles className="h-3 w-3" />
                            Deal
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                        {item.description || "No description"}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {category && (
                          <span className="rounded-md bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                            {category.name}
                          </span>
                        )}
                        {station && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                            <ChefHat className="h-3 w-3 text-brand-accent" />
                            {station.name}
                          </span>
                        )}
                        {item.allergens.map((a) => (
                          <span
                            key={a}
                            className="rounded-md border border-surface-border px-1.5 py-0.5 text-[10px] text-ink-muted"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Price + Live Stock Toggle + Actions */}
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="tabular-mono text-sm font-extrabold text-brand-accent">
                        {formatMoney(item.price_full, restaurant.currency)}
                      </p>
                      {item.price_half !== null && (
                        <p className="tabular-mono text-[11px] text-ink-muted">
                          Half: {formatMoney(item.price_half, restaurant.currency)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleStock(item)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                        item.is_available
                          ? "bg-status-live/15 text-status-live hover:bg-status-live/25"
                          : "bg-status-alert/15 text-status-alert hover:bg-status-alert/25"
                      }`}
                    >
                      {item.is_available ? "In Stock" : "Sold Out"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditDish(item)}
                      className="rounded-xl border border-surface-border p-2 text-ink-secondary hover:border-brand-accent hover:text-ink-primary"
                      title="Edit dish"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDish(item.id)}
                      className="rounded-xl border border-surface-border p-2 text-ink-secondary hover:border-status-alert hover:text-status-alert"
                      title="Delete dish"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>

      {/* Create / Edit Dish Modal */}
      {dishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-surface-border bg-surface-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">
                {dishForm.id ? "Edit Menu Item" : "Add Menu Item"}
              </h2>
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="rounded-xl p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveDish(e)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Dish Name
                  </label>
                  <input
                    type="text"
                    required
                    value={dishForm.name}
                    onChange={(e) => setDishForm({ ...dishForm, name: e.target.value })}
                    placeholder="e.g. Paneer Makhani"
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={dishForm.description}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, description: e.target.value })
                    }
                    placeholder="Short appetizing description..."
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2 text-sm outline-none focus:border-brand-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Image URL (Optional)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="url"
                      value={dishForm.image_url}
                      onChange={(e) =>
                        setDishForm({ ...dishForm, image_url: e.target.value })
                      }
                      placeholder="https://images.unsplash.com/..."
                      className="flex-1 rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2 text-sm outline-none focus:border-brand-accent"
                    />
                    {dishForm.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={dishForm.image_url}
                        alt="Preview"
                        className="h-10 w-10 rounded-lg border border-surface-border object-cover"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Category
                  </label>
                  <select
                    required
                    value={dishForm.category_id}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, category_id: e.target.value })
                    }
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-sm outline-none focus:border-brand-accent"
                  >
                    {sortedCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Kitchen Station
                  </label>
                  <select
                    value={dishForm.station_id}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, station_id: e.target.value })
                    }
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-sm outline-none focus:border-brand-accent"
                  >
                    <option value="">Unassigned</option>
                    {stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Full Price ({restaurant.currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={dishForm.price_full}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, price_full: e.target.value })
                    }
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 tabular-mono text-sm outline-none focus:border-brand-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Half Price ({restaurant.currency}, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={dishForm.price_half}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, price_half: e.target.value })
                    }
                    placeholder="Leave blank if N/A"
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 tabular-mono text-sm outline-none focus:border-brand-accent"
                  />
                </div>
              </div>

              {/* Allergens */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                  Allergens &amp; Dietary Tags
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_OPTIONS.map((tag) => {
                    const active = dishForm.allergens.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleMultiValue("allergens", tag)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                            : "border-surface-border bg-surface-canvas text-ink-secondary"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Spice Levels */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                  Spice Level Options
                </label>
                <div className="flex flex-wrap gap-2">
                  {SPICE_OPTIONS.map((lvl) => {
                    const active = dishForm.spice_options.includes(lvl);
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => toggleMultiValue("spice_options", lvl)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                            : "border-surface-border bg-surface-canvas text-ink-secondary"
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Combo/Deal + Stock */}
              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={dishForm.is_deal}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, is_deal: e.target.checked })
                    }
                    className="h-4 w-4 accent-[var(--brand-accent)]"
                  />
                  Highlight as Combo / Chef Deal
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={dishForm.is_available}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, is_available: e.target.checked })
                    }
                    className="h-4 w-4 accent-[var(--brand-accent)]"
                  />
                  In Stock
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setDishModalOpen(false)}
                  className="rounded-xl border border-surface-border px-4 py-2 text-xs font-semibold text-ink-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDish}
                  className="rounded-xl bg-brand-accent px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {savingDish ? "Saving..." : dishForm.id ? "Save Changes" : "Create Dish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
