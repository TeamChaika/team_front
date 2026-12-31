export type MenuQuadrant = "star" | "plowhorse" | "puzzle" | "dog" | "unknown";

export type MenuDishRow = {
  dish_id: string | null;
  dish_name: string;
  quantity: string;
  revenue: string;
  cost: string | null;
  gross_profit: string | null;
  avg_price: string;
  unit_profit: string | null;
  margin_pct: string | null;
  markup_pct: string | null;
  revenue_share_pct: string;
  popularity_pct: string;
  days_sold: number;
  abc_revenue: string;
  abc_profit: string;
  xyz: string;
  cv_pct: string | null;
  quadrant: MenuQuadrant;
};

export type MenuEngineeringReport = {
  start: string;
  end: string;
  loaded_days: number;
  expected_days: number;
  complete: boolean;
  missing_dates: string[];
  summary: {
    dish_count: number;
    total_revenue: string;
    total_cost: string | null;
    total_profit: string | null;
    total_quantity: string;
    popularity_threshold_pct: string;
    avg_unit_profit: string | null;
    quadrants: Record<MenuQuadrant, number>;
  };
  rows: MenuDishRow[];
};

export function menuCoverage(data: Pick<MenuEngineeringReport, "complete" | "loaded_days" | "expected_days">) {
  const incomplete = !data.complete || data.loaded_days < data.expected_days;
  return {
    available: data.loaded_days > 0,
    incomplete,
    xyz: !incomplete && data.loaded_days >= 3,
  };
}

export const QUADRANT_META: Record<
  Exclude<MenuQuadrant, "unknown">,
  { label: string; badgeColor: string; hint: string }
> = {
  star: {
    label: "Звёзды",
    badgeColor: "teal",
    hint: "Высокий спрос и высокая маржа — флагманы меню, держите стабильное качество",
  },
  plowhorse: {
    label: "Рабочие лошадки",
    badgeColor: "blue",
    hint: "Высокий спрос, низкая маржа — пересмотрите цену или себестоимость",
  },
  puzzle: {
    label: "Загадки",
    badgeColor: "violet",
    hint: "Высокая маржа, низкий спрос — продвигайте в зале и рекомендациях официантов",
  },
  dog: {
    label: "Аутсайдеры",
    badgeColor: "orange",
    hint: "Низкий спрос и низкая маржа — кандидаты на переработку или вывод из меню",
  },
};

export function filterMenuRows(
  rows: readonly MenuDishRow[],
  quadrant: string,
  abc: string,
  xyz: string,
  search: string,
): MenuDishRow[] {
  const q = search.trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
  return rows.filter((row) => {
    if (quadrant !== "all" && row.quadrant !== quadrant) return false;
    if (abc !== "all" && row.abc_revenue !== abc) return false;
    if (xyz !== "all" && row.xyz !== xyz) return false;
    if (q && !row.dish_name.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").includes(q))
      return false;
    return true;
  });
}
