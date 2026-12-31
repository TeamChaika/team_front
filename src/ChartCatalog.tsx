import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Button, CloseButton, TextInput } from "@mantine/core";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBook2,
  IconChevronDown,
  IconChevronRight,
  IconExternalLink,
  IconFolder,
  IconFolderOpen,
  IconFolders,
  IconList,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { useWorkspace } from "./App";
import { type PageData, type Row, dateText, number } from "./api";
import { Feedback, PageTitle, ExportButton, ResourcePage } from "./pages";
import { useData } from "./useData";
import { ChartRecipe } from "./ChartRecipe";
import {
  ALL_CHARTS,
  NO_FOLDER,
  UNGROUPED,
  folderIndex,
  folderPath,
  matchFolders,
  listParams,
  selectionFrom,
  selectedChart,
  chartAmount,
  chartParams,
  type FolderList,
  type Folders,
} from "./chartFolders";
import "./chartCatalog.css";

const panels = {
  folders: "Папки",
  list: "Номенклатура",
  recipe: "Техкарта",
} as const;
type Panel = keyof typeof panels;

function folderUrl(id: string) {
  return id ? "/charts?" + listParams(id, "") : "/charts";
}

function FolderPicker({
  folders,
  selected,
  visible,
}: {
  folders: Folders;
  selected: string;
  visible: boolean;
}) {
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(new Set<string>());
  const pane = useRef<HTMLElement>(null);
  const found = useMemo(() => matchFolders(folders, filter), [folders, filter]);
  // Restore the branch on deep links and browser Back without expanding the whole tree.
  useEffect(() => {
    setFilter("");
    setOpen(
      (old) =>
        new Set([...old, ...folderPath(folders, selected).map((x) => x.id)]),
    );
  }, [folders, selected]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const list = pane.current;
      const a = list?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!list || !a) return;
      const relative =
        a.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (relative < 0 || relative + a.offsetHeight > list.clientHeight)
        list.scrollTop += relative - 24;
    });
    return () => cancelAnimationFrame(frame);
  }, [folders, selected, visible]);

  function choose(id: string) {
    setFilter("");
    setOpen((old) => new Set([...old, id]));
  }
  function branch(parent: string): ReactNode {
    const ids = (folders.children.get(parent) ?? []).filter(
      (id) => !found || found.has(id),
    );
    if (!ids.length) return null;
    return (
      <ul>
        {ids.map((id) => {
          const item = folders.byId.get(id)!;
          const nested = folders.children.has(id);
          const expanded = nested && (found !== null || open.has(id));
          return (
            <li key={id}>
              <div className="chart-folder" data-current={selected === id}>
                {nested && !found ? (
                  <button
                    type="button"
                    aria-label={
                      (expanded ? "Свернуть " : "Раскрыть ") + item.name
                    }
                    aria-expanded={expanded}
                    onClick={() =>
                      setOpen((old) => {
                        const next = new Set(old);
                        if (!next.delete(id)) next.add(id);
                        return next;
                      })
                    }
                  >
                    {expanded ? (
                      <IconChevronDown size={16} />
                    ) : (
                      <IconChevronRight size={16} />
                    )}
                  </button>
                ) : (
                  <span className="chart-branch-space" />
                )}
                <Link
                  to={folderUrl(id)}
                  onClick={() => choose(id)}
                  title={item.name}
                  aria-current={selected === id ? "page" : undefined}
                >
                  {expanded ? (
                    <IconFolderOpen size={17} />
                  ) : (
                    <IconFolder size={17} />
                  )}
                  <span>{item.name}</span>
                  <small>{number(item.count)}</small>
                </Link>
              </div>
              {expanded && branch(id)}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div id="chart-tree">
      <TextInput
        aria-label="Поиск папки iiko"
        placeholder="Найти папку"
        value={filter}
        onChange={(e) => setFilter(e.currentTarget.value)}
        leftSection={<IconSearch size={16} />}
        rightSection={
          filter && (
            <CloseButton
              aria-label="Очистить поиск папки"
              onClick={() => setFilter("")}
            />
          )
        }
      />
      <nav aria-label="Папки техкарт" ref={pane}>
        <div className="chart-folder chart-root" data-current={!selected}>
          <Link
            to="/charts"
            onClick={() => choose("")}
            aria-current={!selected ? "page" : undefined}
          >
            <IconFolders size={18} />
            <span>{ALL_CHARTS}</span>
            <small>{number(folders.total)}</small>
          </Link>
        </div>
        {found?.size === 0 ? (
          <p className="muted">Папка не найдена</p>
        ) : (
          branch("")
        )}
      </nav>
    </div>
  );
}

function Breadcrumbs({ folders, id }: { folders: Folders; id: string }) {
  const path = [{ name: ALL_CHARTS, id: "" }, ...folderPath(folders, id)];
  return (
    <nav aria-label="Путь к папке" className="chart-breadcrumbs">
      {path.map((item) => (
        <span key={item.id}>
          {item.id && <IconChevronRight size={15} />}
          {item.id === id ? (
            <strong aria-current="page">{item.name}</strong>
          ) : (
            <Link to={folderUrl(item.id)}>{item.name}</Link>
          )}
        </span>
      ))}
    </nav>
  );
}

export default function ChartCatalog() {
  const w = useWorkspace();
  const base = "/resources/charts?" + w.query(false) + "&";
  const [params, setParams] = useSearchParams();
  const { folder, q, offset } = selectionFrom(params);
  const version = selectedChart(params);
  const location = useLocation();
  const navigate = useNavigate();
  const tabs = useRef<HTMLDivElement>(null);
  // Switching panes is local. A different catalogue URL opens its own selection.
  const [manual, setManual] = useState<{ key: string; panel: Panel }>();
  const panel =
    manual?.key === location.key ? manual.panel : version ? "recipe" : "list";
  useEffect(() => {
    const nav = tabs.current;
    if (nav && nav.offsetHeight && !nav.contains(document.activeElement))
      nav
        .querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true });
  }, [panel]);
  function closePreview() {
    // Back undoes the first selection. Switching between recipes replaces it.
    if (location.state?.chartList === list.toString()) navigate(-1);
    else setParams(list, { replace: true });
    requestAnimationFrame(() => {
      document
        .getElementById("chart-row-" + version)
        ?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [folder]);
  const directory = useData<FolderList>(base + "view=folders");
  const list = listParams(folder, q, offset);
  const folders = useMemo(
    () => (directory.data?.folders ? folderIndex(directory.data) : null),
    [directory.data],
  );
  // A server on the previous release ignores view=folders. Preserve its list.
  if (directory.data && !folders && !folder)
    return <ResourcePage resource="charts" title="Технологические карты" />;
  return (
    <>
      <PageTitle
        title="Технологические карты"
        subtitle="Папки из iiko. Счётчики включают все версии техкарт в папке и её подпапках."
      />
      <div
        className="chart-tabs"
        role="group"
        aria-label="Панели каталога"
        ref={tabs}
      >
        {(Object.keys(panels) as Panel[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-controls={"chart-" + name}
            aria-pressed={name === panel}
            disabled={name === "recipe" && !version}
            onClick={() => setManual({ key: location.key, panel: name })}
          >
            {panels[name]}
          </button>
        ))}
      </div>
      <div
        className="chart-catalog"
        data-visible={panel}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" &&
            version &&
            !event.defaultPrevented &&
            !(event.target instanceof HTMLInputElement)
          ) {
            event.preventDefault();
            closePreview();
          }
        }}
      >
        <aside id="chart-folders" className="panel chart-picker">
          <div className="chart-heading">
            <h2>
              <IconFolders size={18} /> Папки iiko
            </h2>
          </div>
          <Feedback state={directory}>
            {folders && (
              <FolderPicker
                folders={folders}
                selected={folder}
                visible={panel === "folders"}
              />
            )}
          </Feedback>
        </aside>
        <ChartResults
          key={base + list}
          url={base + list}
          query={w.query(false).toString()}
          folders={folders}
          unavailable={Boolean(
            folder && directory.data && !folders?.byId.has(folder),
          )}
          visible={panel === "list"}
          closePreview={closePreview}
        />
      </div>
    </>
  );
}

// A chart change leaves both the folders and results mounted, with their scroll
// positions and search intact. Only changing the list remounts this component.
function ChartResults({
  url,
  query,
  folders,
  unavailable,
  visible,
  closePreview,
}: {
  url: string;
  query: string;
  folders: Folders | null;
  unavailable: boolean;
  visible: boolean;
  closePreview: () => void;
}) {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { folder, q, offset } = selectionFrom(params);
  const list = listParams(folder, q, offset);
  const id = selectedChart(params);
  const [search, setSearch] = useState(q);
  const items = useData<PageData>(url);
  const scroller = useRef<HTMLDivElement>(null);
  const page = items.data;
  const rows =
    page?.rows.map<Row & { group: string; folder_path: string }>((r) => {
      const group = String(r.group_id ?? UNGROUPED);
      const path =
        folders &&
        folderPath(folders, group)
          .map((x) => x.name)
          .join(" › ");
      return {
        ...r,
        group,
        folder_path: path || (group === UNGROUPED ? NO_FOLDER : ""),
      };
    }) ?? [];
  const move = (start: number) => {
    setParams(listParams(folder, q, start));
    window.scrollTo({ top: 0 });
  };

  const index = rows.findIndex((row) => String(row.id) === id);
  const step = (pos: number) => {
    const row = rows[pos];
    if (row)
      setParams(chartParams(list, String(row.id)), {
        replace: true,
        state: location.state,
      });
  };
  useEffect(() => {
    // Reveal the active row after using an arrow or following a shared link.
    // Adjust only the table scroller, never the page or the folder tree.
    const box = scroller.current;
    const active = box?.querySelector('[data-selected="true"]');
    if (!active || !box?.clientHeight) return;
    const rect = active.getBoundingClientRect();
    const windowRect = box.getBoundingClientRect();
    const top =
      windowRect.top + (box.querySelector("thead")?.offsetHeight ?? 0);
    if (rect.top < top) box.scrollTop += rect.top - top;
    else if (rect.bottom > windowRect.bottom)
      box.scrollTop += rect.bottom - windowRect.bottom;
  }, [id, page, folders, visible]);

  return (
    <>
      <section
        id="chart-list"
        className="panel chart-list"
        aria-label="Список техкарт"
      >
        <div className="chart-heading">
          <h2>
            <IconList size={18} /> Номенклатура
          </h2>
        </div>
        {unavailable ? (
          <p className="chart-empty">
            Папка недоступна. <Link to="/charts">Все техкарты</Link>
          </p>
        ) : (
          <>
            <div className="chart-toolbar">
              {folders && <Breadcrumbs folders={folders} id={folder} />}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setParams(listParams(folder, search));
                }}
              >
                <TextInput
                  aria-label="Поиск техкарт"
                  maxLength={150}
                  placeholder="Название или артикул"
                  value={search}
                  onChange={(e) => setSearch(e.currentTarget.value)}
                  leftSection={<IconSearch size={16} />}
                  rightSection={
                    (search || q) && (
                      <CloseButton
                        aria-label="Очистить поиск техкарт"
                        onClick={() => {
                          setSearch("");
                          if (q) setParams(listParams(folder, ""));
                        }}
                      />
                    )
                  }
                />
                <Button type="submit" variant="light">
                  Найти
                </Button>
              </form>
            </div>
            <Feedback state={items}>
              {page && (
                <>
                  <div className="chart-result-count">
                    <span aria-live="polite">
                      {q ? "Найдено" : "Техкарты"} · {number(page.total)}
                    </span>
                    <ExportButton
                      name="Техкарты"
                      label="Excel страницы"
                      columns={[
                        ...page.columns,
                        { key: "folder_path", label: "Папка" },
                      ]}
                      rows={folders ? rows : []}
                    />
                  </div>
                  {rows.length > 0 ? (
                    <div className="chart-rows" ref={scroller}>
                      <table className="chart-table">
                        <thead>
                          <tr>
                            <th>Блюдо / полуфабрикат</th>
                            <th>Действует с</th>
                            <th>Действует до</th>
                            <th className="numeric">Выход</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr
                              key={String(row.id)}
                              data-selected={String(row.id) === id}
                            >
                              <td>
                                <Link
                                  className="chart-name"
                                  id={"chart-row-" + row.id}
                                  aria-current={
                                    String(row.id) === id ? "true" : undefined
                                  }
                                  aria-controls="chart-recipe"
                                  to={
                                    "/charts?" +
                                    chartParams(list, String(row.id))
                                  }
                                  replace={Boolean(id)}
                                  state={
                                    id
                                      ? location.state
                                      : { chartList: list.toString() }
                                  }
                                >
                                  <span>{String(row.title)}</span>
                                  {row.num != null && row.num !== "" && (
                                    <small>Арт. {String(row.num)}</small>
                                  )}
                                </Link>
                                {row.group !== folder &&
                                  folders?.byId.has(row.group) && (
                                    <Link
                                      className="chart-row-path"
                                      to={folderUrl(row.group)}
                                    >
                                      {row.folder_path}
                                    </Link>
                                  )}
                              </td>
                              <td data-label="С">{dateText(row.date_from)}</td>
                              <td data-label="До">{dateText(row.date_to)}</td>
                              <td className="numeric" data-label="Выход">
                                {chartAmount(row.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="chart-empty">
                      {offset ? (
                        <button className="inline-link" onClick={() => move(0)}>
                          Вернуться на первую страницу
                        </button>
                      ) : (
                        <>
                          Техкарты не найдены.{" "}
                          {folder && q && (
                            <Link to={"/charts?" + listParams("", q)}>
                              Искать во всех папках
                            </Link>
                          )}
                        </>
                      )}
                    </p>
                  )}
                  {rows.length > 0 && page.total > page.limit && (
                    <div className="table-footer">
                      <span>
                        {number(offset + 1)}–{number(offset + rows.length)} из{" "}
                        {number(page.total)}
                      </span>
                      <div>
                        <Button
                          size="xs"
                          variant="default"
                          disabled={!offset}
                          onClick={() => move(Math.max(0, offset - page.limit))}
                        >
                          Назад
                        </Button>{" "}
                        <Button
                          size="xs"
                          variant="default"
                          disabled={offset + page.limit >= page.total}
                          onClick={() => move(offset + page.limit)}
                        >
                          Далее
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Feedback>
          </>
        )}
      </section>
      <aside
        id="chart-recipe"
        className="panel chart-preview"
        data-open={Boolean(id)}
        aria-label="Просмотр техкарты"
      >
        <div className="chart-heading">
          <h2>
            <IconBook2 size={18} />
            Техкарта
          </h2>
          {id && (
            <div className="chart-actions">
              <Link
                className="chart-icon-btn"
                to={"/charts/" + id}
                target="_blank"
                rel="noopener noreferrer"
                title="Открыть полную техкарту в новой вкладке"
                aria-label="Открыть полную техкарту в новой вкладке"
              >
                <IconExternalLink size={18} />
              </Link>
              <button
                type="button"
                className="chart-icon-btn"
                onClick={closePreview}
                aria-label="Закрыть техкарту"
                title="Закрыть техкарту"
              >
                <IconX size={19} />
              </button>
            </div>
          )}
        </div>
        {id ? (
          <>
            <div
              className="chart-preview-body"
              key={query + id}
              aria-live="polite"
            >
              <ChartRecipe id={id} query={query} />
            </div>
            {index >= 0 && rows.length > 1 && (
              <div className="chart-step">
                <button
                  type="button"
                  className="chart-icon-btn"
                  aria-label="Предыдущая техкарта"
                  title="Предыдущая техкарта"
                  disabled={index === 0}
                  onClick={() => step(index - 1)}
                >
                  <IconArrowLeft size={19} />
                </button>
                <span>
                  {index + 1} из {rows.length}
                  {page && page.total > rows.length ? " на странице" : ""}
                </span>
                <button
                  type="button"
                  className="chart-icon-btn"
                  aria-label="Следующая техкарта"
                  title="Следующая техкарта"
                  disabled={index + 1 === rows.length}
                  onClick={() => step(index + 1)}
                >
                  <IconArrowRight size={19} />
                </button>
              </div>
            )}
            {page && index < 0 && (
              <p className="chart-empty">
                Этой версии нет на текущей странице.
              </p>
            )}
          </>
        ) : (
          <p className="chart-preview-hint">
            Выберите блюдо или полуфабрикат в списке.
          </p>
        )}
      </aside>
    </>
  );
}
