import type { KitchenStation, MenuCategory, MenuItem } from "../types";
import type { StarterMenuTemplate } from "./types";

interface TemplateDish {
  category: string;
  stationHint: number;
  name: string;
  description: string;
  priceHalfInr: number | null;
  priceFullInr: number;
  priceHalfUsd: number | null;
  priceFullUsd: number;
  allergens: string[];
  spiceOptions: string[];
  isDeal?: boolean;
}

const TEMPLATE_DISHES: Record<Exclude<StarterMenuTemplate, "blank">, TemplateDish[]> = {
  indian: [
    {
      category: "Tandoor Starters",
      stationHint: 0,
      name: "Tandoori Paneer Tikka",
      description: "Char-grilled cottage cheese marinated in hung curd and Kashmiri chili.",
      priceHalfInr: 210,
      priceFullInr: 360,
      priceHalfUsd: 9,
      priceFullUsd: 15,
      allergens: ["Dairy"],
      spiceOptions: ["Mild", "Medium", "Fiery"],
    },
    {
      category: "Signature Curries",
      stationHint: 1,
      name: "Paneer Makhani",
      description: "Silky heirloom tomato & cashew makhani gravy with fenugreek.",
      priceHalfInr: 240,
      priceFullInr: 395,
      priceHalfUsd: 11,
      priceFullUsd: 18,
      allergens: ["Dairy", "Nuts"],
      spiceOptions: ["Mild", "Medium", "Spicy"],
      isDeal: true,
    },
    {
      category: "Signature Curries",
      stationHint: 1,
      name: "Dal Makhani",
      description: "24-hour slow-simmered black urad lentils finished with white butter.",
      priceHalfInr: 195,
      priceFullInr: 345,
      priceHalfUsd: 10,
      priceFullUsd: 16,
      allergens: ["Dairy"],
      spiceOptions: ["Mild", "Medium"],
    },
    {
      category: "Artisan Breads",
      stationHint: 0,
      name: "Garlic Naan",
      description: "Blistered sourdough naan brushed with roasted garlic butter.",
      priceHalfInr: null,
      priceFullInr: 95,
      priceHalfUsd: null,
      priceFullUsd: 4.5,
      allergens: ["Gluten", "Dairy"],
      spiceOptions: [],
    },
    {
      category: "Drinks & Desserts",
      stationHint: 2,
      name: "Mango Lassi",
      description: "Alphonso mango churned with house-set yogurt and saffron.",
      priceHalfInr: null,
      priceFullInr: 165,
      priceHalfUsd: null,
      priceFullUsd: 6,
      allergens: ["Dairy"],
      spiceOptions: [],
      isDeal: true,
    },
    {
      category: "Drinks & Desserts",
      stationHint: 2,
      name: "Gulab Jamun",
      description: "Warm khoya dumplings steeped in rose-cardamom syrup.",
      priceHalfInr: null,
      priceFullInr: 145,
      priceHalfUsd: null,
      priceFullUsd: 6.5,
      allergens: ["Dairy", "Gluten", "Nuts"],
      spiceOptions: [],
    },
  ],
  cafe: [
    {
      category: "Specialty Coffee",
      stationHint: 2,
      name: "Flat White",
      description: "Double ristretto poured over velvety micro-foamed milk.",
      priceHalfInr: null,
      priceFullInr: 210,
      priceHalfUsd: null,
      priceFullUsd: 5,
      allergens: ["Dairy"],
      spiceOptions: [],
    },
    {
      category: "Specialty Coffee",
      stationHint: 2,
      name: "Iced Vietnamese Cold Brew",
      description: "18-hour cold brew layered over sweetened condensed milk.",
      priceHalfInr: null,
      priceFullInr: 240,
      priceHalfUsd: null,
      priceFullUsd: 5.5,
      allergens: ["Dairy"],
      spiceOptions: [],
      isDeal: true,
    },
    {
      category: "All-Day Brunch",
      stationHint: 0,
      name: "Smashed Avocado Sourdough",
      description: "Country sourdough, hass avocado, chili flakes, poached eggs & dukkah.",
      priceHalfInr: null,
      priceFullInr: 360,
      priceHalfUsd: null,
      priceFullUsd: 13,
      allergens: ["Gluten", "Eggs"],
      spiceOptions: ["Mild", "Chili Flakes"],
    },
    {
      category: "All-Day Brunch",
      stationHint: 1,
      name: "Truffle Mushroom Melt",
      description: "Wild roasted mushrooms, aged cheddar & caramelized onions on brioche.",
      priceHalfInr: null,
      priceFullInr: 340,
      priceHalfUsd: null,
      priceFullUsd: 12.5,
      allergens: ["Gluten", "Dairy"],
      spiceOptions: [],
    },
    {
      category: "Bakery & Sweets",
      stationHint: 0,
      name: "Almond Croissant",
      description: "Twice-baked laminated pastry filled with roasted almond frangipane.",
      priceHalfInr: null,
      priceFullInr: 190,
      priceHalfUsd: null,
      priceFullUsd: 5.5,
      allergens: ["Gluten", "Dairy", "Nuts"],
      spiceOptions: [],
    },
  ],
  italian: [
    {
      category: "Antipasti",
      stationHint: 0,
      name: "Burrata & Heirloom Bruschetta",
      description: "Wood-charred sourdough with Pugliese burrata and basil oil.",
      priceHalfInr: null,
      priceFullInr: 420,
      priceHalfUsd: null,
      priceFullUsd: 14,
      allergens: ["Gluten", "Dairy"],
      spiceOptions: [],
    },
    {
      category: "Neapolitan Pizza",
      stationHint: 0,
      name: "Margherita Verace DOP",
      description: "San Marzano tomatoes, fior di latte mozzarella & fresh basil.",
      priceHalfInr: null,
      priceFullInr: 540,
      priceHalfUsd: null,
      priceFullUsd: 18,
      allergens: ["Gluten", "Dairy"],
      spiceOptions: ["Classic", "Chili Oil"],
      isDeal: true,
    },
    {
      category: "Handmade Pasta",
      stationHint: 1,
      name: "Cacio e Pepe",
      description: "Bronze-die tonnarelli with 24-month Pecorino Romano & cracked pepper.",
      priceHalfInr: 380,
      priceFullInr: 590,
      priceHalfUsd: 13,
      priceFullUsd: 20,
      allergens: ["Gluten", "Dairy"],
      spiceOptions: ["Classic", "Extra Pepper"],
    },
    {
      category: "Dolci & Bar",
      stationHint: 2,
      name: "Classic Tiramisu",
      description: "Espresso-soaked savoiardi layered with whipped mascarpone.",
      priceHalfInr: null,
      priceFullInr: 340,
      priceHalfUsd: null,
      priceFullUsd: 11,
      allergens: ["Gluten", "Dairy", "Eggs"],
      spiceOptions: [],
    },
    {
      category: "Dolci & Bar",
      stationHint: 2,
      name: "Aperol Spritz",
      description: "Venetian Aperol, Prosecco, splash of soda & blood orange.",
      priceHalfInr: null,
      priceFullInr: 490,
      priceHalfUsd: null,
      priceFullUsd: 13,
      allergens: [],
      spiceOptions: [],
      isDeal: true,
    },
  ],
};

export function buildStarterMenu(
  restaurantId: string,
  currency: string,
  stations: KitchenStation[],
  template: StarterMenuTemplate,
  makeId: () => string
): { categories: MenuCategory[]; menuItems: MenuItem[] } {
  if (template === "blank") {
    return { categories: [], menuItems: [] };
  }

  const dishes = TEMPLATE_DISHES[template];
  const useInr = currency === "₹";
  const categoryMap = new Map<string, MenuCategory>();
  const categories: MenuCategory[] = [];

  for (const dish of dishes) {
    if (!categoryMap.has(dish.category)) {
      const cat: MenuCategory = {
        id: makeId(),
        restaurant_id: restaurantId,
        name: dish.category,
        sort_order: categories.length + 1,
      };
      categoryMap.set(dish.category, cat);
      categories.push(cat);
    }
  }

  const menuItems: MenuItem[] = dishes.map((dish) => {
    const category = categoryMap.get(dish.category)!;
    const station =
      stations.length > 0
        ? stations[dish.stationHint % stations.length]
        : null;

    return {
      id: makeId(),
      restaurant_id: restaurantId,
      category_id: category.id,
      station_id: station?.id ?? null,
      name: dish.name,
      description: dish.description,
      price_half: useInr ? dish.priceHalfInr : dish.priceHalfUsd,
      price_full: useInr ? dish.priceFullInr : dish.priceFullUsd,
      allergens: dish.allergens,
      spice_options: dish.spiceOptions,
      image_url: null,
      is_deal: Boolean(dish.isDeal),
      is_available: true,
    };
  });

  return { categories, menuItems };
}
