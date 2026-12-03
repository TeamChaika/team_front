import { Button } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useWorkspace } from "./App";
import { type Column, type Row, csv, dateText } from "./api";
import { chartAmount } from "./chartFolders";
import { Feedback } from "./pages";
import { useData } from "./useData";
import "./chartRecipe.css";

type ChartDetail = {
  header: Row;
  items: Row[];
  columns: Column[];
};

const amounts = [
  { key: "amount_in", label: "Брутто" },
  { key: "amount_middle", label: "Нетто" },
  { key: "amount_out", label: "Выход" },
] as const;

function present(value: unknown): value is string | number {
  return (
    (typeof value === "string" && value.trim() !== "") ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

export function ChartRecipe({ id, query }: { id: string; query: string }) {
  const workspace = useWorkspace();
  const state = useData<ChartDetail>(
    `/resources/charts/${encodeURIComponent(id)}?${query}`,
  );
  const productsAllowed =
    (workspace.meta.sections?.includes("products") ??
      workspace.meta.user.role !== "deposits") &&
    !workspace.meta.warehouse_capabilities?.unsupported_sections.includes(
      "products",
    );

  return (
    <Feedback state={state}>
      {state.data && (
        <div className="chart-recipe">
          {present(state.data.header.num) && (
            <p className="chart-recipe-article">
              Арт. {String(state.data.header.num)}
            </p>
          )}
          <h2>{String(state.data.header.title ?? "Технологическая карта")}</h2>
          <dl className="chart-recipe-facts">
            <div>
              <dt>Выход</dt>
              <dd>{chartAmount(state.data.header.amount)}</dd>
            </div>
            <div>
              <dt>Действует с</dt>
              <dd>{dateText(state.data.header.date_from)}</dd>
            </div>
            {present(state.data.header.date_to) && (
              <div>
                <dt>Действует до</dt>
                <dd>{dateText(state.data.header.date_to)}</dd>
              </div>
            )}
          </dl>

          <section aria-labelledby="chart-recipe-composition">
            <div className="chart-recipe-section-head">
              <h3 id="chart-recipe-composition">
                Состав · {state.data.items.length}
              </h3>
              <Button
                size="xs"
                variant="default"
                leftSection={<IconDownload size={14} />}
                disabled={state.data.items.length === 0}
                onClick={() =>
                  csv(
                    `Состав-${String(state.data?.header.num ?? id)}`,
                    state.data!.columns,
                    state.data!.items,
                    amounts.map(({ key }) => key),
                  )
                }
              >
                CSV состава
              </Button>
            </div>
            {state.data.items.length ? (
              <table className="chart-recipe-table">
                <thead>
                  <tr>
                    <th scope="col">Номенклатура</th>
                    {amounts.map(({ key, label }) => (
                      <th scope="col" key={key}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {state.data.items.map((item, index) => {
                    const product = String(
                      item.product ?? item.product_id ?? "—",
                    );
                    const productId = present(item.product_id)
                      ? String(item.product_id)
                      : null;
                    return (
                      <tr key={`${productId ?? product}-${index}`}>
                        <th scope="row">
                          {productsAllowed && productId ? (
                            <Link
                              to={`/products/${encodeURIComponent(productId)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Открыть номенклатуру «${product}» в новой вкладке`}
                            >
                              {product}
                            </Link>
                          ) : (
                            product
                          )}
                        </th>
                        {amounts.map(({ key, label }) => (
                          <td key={key} data-label={label}>
                            {chartAmount(item[key])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="chart-recipe-empty">Состав не указан.</p>
            )}
          </section>

          {typeof state.data.header.technology === "string" &&
            state.data.header.technology.trim() && (
              <section
                className="chart-recipe-technology"
                aria-labelledby="chart-recipe-technology"
              >
                <h3 id="chart-recipe-technology">Технология приготовления</h3>
                <p>{state.data.header.technology}</p>
              </section>
            )}
        </div>
      )}
    </Feedback>
  );
}
