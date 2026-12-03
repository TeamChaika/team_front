import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button, CloseButton, TextInput } from "@mantine/core";
import {
  IconArrowUpRight,
  IconChevronDown,
  IconChevronRight,
  IconFolder,
  IconFolderOpen,
  IconFolders,
  IconSearch,
} from "@tabler/icons-react";
import { useWorkspace } from "./App";
import { type PageData, type Row, dateText, number } from "./api";
import { Feedback, PageTitle, ExportButton, ResourcePage } from "./pages";
import { useData } from "./useData";
import {
  ALL_CHARTS,
  NO_FOLDER,
  UNGROUPED,
  folderIndex,
  folderPath,
  matchFolders,
  listParams,
  selectionFrom,
  type FolderList,
  type Folders,
} from "./chartFolders";
import "./chartCatalog.css";

function folderUrl(id: string) {
  return id ? "/charts?" + listParams(id, "") : "/charts";
}

function FolderPicker({
  folders,
  selected,
}: {
  folders: Folders;
  selected: string;
}) {
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(new Set<string>());
  const [mobile, setMobile] = useState(false);
  const pane = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const found = useMemo(() => matchFolders(folders, filter), [folders, filter]);
  // Restore the branch on deep links and browser Back without expanding the whole tree.
  useEffect(() => {
    setFilter("");
    setOpen(
      (old) =>
        new Set([...old, ...folderPath(folders, selected).map((x) => x.id)]),
    );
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
  }, [folders, selected, mobile]);

  function choose(id: string) {
    setFilter("");
    setOpen((old) => new Set([...old, id]));
    if (mobile) toggle.current?.focus();
    setMobile(false);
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
    <aside className="panel chart-picker" data-open={mobile}>
      <button
        className="chart-mobile-picker"
        ref={toggle}
        type="button"
        aria-expanded={mobile}
        aria-controls="chart-tree"
        onClick={() => setMobile(!mobile)}
      >
        <IconFolders size={18} />
        {mobile ? "Скрыть папки" : "Выбрать папку"}
        <IconChevronDown size={18} />
      </button>
      <div id="chart-tree">
        <TextInput
          label="Папки iiko"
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
    </aside>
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
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [folder, q]);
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
      <div className="chart-catalog">
        <Feedback state={directory}>
          {folders && <FolderPicker folders={folders} selected={folder} />}
        </Feedback>
        <section className="panel chart-list" aria-label="Список техкарт">
          {folder && directory.data && !folders?.byId.has(folder) ? (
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
              <ChartResults
                key={base + list}
                url={base + list}
                folders={folders}
              />
            </>
          )}
        </section>
      </div>
    </>
  );
}

// Remount when the query changes so old rows never appear under a new folder.
function ChartResults({
  url,
  folders,
}: {
  url: string;
  folders: Folders | null;
}) {
  const [params, setParams] = useSearchParams();
  const { folder, q, offset } = selectionFrom(params);
  const list = listParams(folder, q, offset);
  const items = useData<PageData>(url);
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

  return (
    <Feedback state={items}>
      {page && (
        <>
          <div className="chart-result-count">
            <span aria-live="polite">
              {q ? "Найдено" : "Техкарты"} · {number(page.total)}
            </span>
            <ExportButton
              name="Техкарты"
              label="CSV страницы"
              columns={[
                ...page.columns,
                { key: "folder_path", label: "Папка" },
              ]}
              rows={folders ? rows : []}
            />
          </div>
          {rows.length > 0 ? (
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
                  <tr key={String(row.id)}>
                    <td>
                      <Link
                        className="chart-name"
                        to={"/charts/" + row.id}
                        state={{ chartsSearch: list.toString() }}
                      >
                        {String(row.title)} <IconArrowUpRight size={14} />
                      </Link>
                      {row.num != null && row.num !== "" && (
                        <small>Арт. {String(row.num)}</small>
                      )}
                      {row.group !== folder && folders?.byId.has(row.group) && (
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
                      {number(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
  );
}
