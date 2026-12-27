import { useEffect, useMemo, useState } from "react";
import { Modal, TextInput } from "@mantine/core";
import { IconBuildingStore, IconSearch } from "@tabler/icons-react";

type SectionItem = {
  path: string;
  title: string;
  group: string;
};

type RestaurantItem = {
  id: string;
  name: string;
};

type Entry =
  | { kind: "section"; id: string; title: string; subtitle: string; path: string }
  | {
      kind: "restaurant";
      id: string;
      title: string;
      subtitle: string;
      restaurantId: string | null;
    };

const normalize = (value: string) =>
  value.toLocaleLowerCase("ru-RU").replaceAll("ё", "е");

export function CommandPalette({
  opened,
  onClose,
  sections,
  restaurants,
  onNavigate,
  onSelectRestaurant,
}: {
  opened: boolean;
  onClose: () => void;
  sections: readonly SectionItem[];
  restaurants: readonly RestaurantItem[];
  onNavigate: (path: string) => void;
  onSelectRestaurant: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (opened) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [opened]);

  const items = useMemo<Entry[]>(() => {
    const q = normalize(query.trim());
    const sectionEntries: Entry[] = sections
      .filter(
        (item) =>
          !q ||
          normalize(item.title).includes(q) ||
          normalize(item.group).includes(q),
      )
      .map((item) => ({
        kind: "section",
        id: `sec:${item.path}`,
        title: item.title,
        subtitle: item.group,
        path: item.path,
      }));
    const restaurantEntries: Entry[] = restaurants.length
      ? [
          ...(restaurants.length > 1 &&
          (!q || normalize("Все рестораны").includes(q))
            ? [
                {
                  kind: "restaurant" as const,
                  id: "rest:all",
                  title: "Все рестораны",
                  subtitle: "Сбросить фильтр по заведениям",
                  restaurantId: null,
                },
              ]
            : []),
          ...restaurants
            .filter((venue) => !q || normalize(venue.name).includes(q))
            .slice(0, 12)
            .map((venue) => ({
              kind: "restaurant" as const,
              id: `rest:${venue.id}`,
              title: venue.name,
              subtitle: "Выбрать ресторан",
              restaurantId: venue.id,
            })),
        ]
      : [];
    return [...sectionEntries, ...restaurantEntries];
  }, [query, sections, restaurants]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function select(entry: Entry) {
    onClose();
    if (entry.kind === "section") {
      onNavigate(entry.path);
    } else {
      onSelectRestaurant(entry.restaurantId ?? "");
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withCloseButton={false}
      padding="sm"
      radius="md"
      size="md"
      aria-label="Быстрый переход"
    >
      <div className="command-palette">
        <TextInput
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder="Перейти в раздел или выбрать ресторан…"
          leftSection={<IconSearch size={16} />}
          data-autofocus
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveIndex((index) =>
                items.length ? (index + 1) % items.length : 0,
              );
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) =>
                items.length ? (index - 1 + items.length) % items.length : 0,
              );
            } else if (event.key === "Enter" && items[activeIndex]) {
              event.preventDefault();
              select(items[activeIndex]);
            }
          }}
        />
        <div className="command-palette-list" role="listbox">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={
                "command-palette-item" +
                (index === activeIndex ? " is-active" : "")
              }
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => select(item)}
            >
              <span className="command-palette-title">
                {item.kind === "restaurant" && <IconBuildingStore size={14} />}
                {item.title}
              </span>
              <span className="command-palette-sub">{item.subtitle}</span>
            </button>
          ))}
          {!items.length && (
            <p className="muted command-palette-empty">Ничего не найдено</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
