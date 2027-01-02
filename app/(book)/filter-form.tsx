"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type FormEvent } from "react";
import { categories } from "#lib/categories.ts";
import { filterQuery, longestSearch, readFilters } from "#lib/filters.ts";
import type { PersonName } from "#lib/queries/people.ts";
import styles from "./filter-form.module.css";
import { useFilters } from "./use-filters.ts";

/**
 * Search and filters. With no action, the form reloads the open page with the filters in its
 * address, so it works before scripts load. Scripts only save the reload and the button press.
 */
export function FilterForm({ people, hasFavorites }: { people: PersonName[]; hasFavorites: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const { filters, query } = useFilters();
  const search = useRef<HTMLInputElement>(null);
  const person = useRef<HTMLSelectElement>(null);
  const category = useRef<HTMLSelectElement>(null);
  const sort = useRef<HTMLSelectElement>(null);
  const favorites = useRef<HTMLInputElement>(null);

  // Going back, or showing all recipes, changes the address without the form.
  // Only then: on the first load, someone may have typed before the scripts were ready.
  const shown = useRef(query);
  useEffect(() => {
    if (shown.current === query) return;
    shown.current = query;
    if (search.current) search.current.value = filters.q ?? "";
    if (person.current) person.current.value = String(filters.person ?? "");
    if (category.current) category.current.value = filters.category ?? "";
    if (sort.current) sort.current.value = filters.sort ?? "";
    if (favorites.current) favorites.current.checked = filters.favorites === "yes";
  }, [query, filters]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget);
    const values = [...typed].map(([name, value]) => [name, String(value)]);
    router.push(`${pathname}${filterQuery(readFilters(new URLSearchParams(values)))}`, { scroll: false });
  }

  return (
    // Browsers would otherwise put old choices back after a reload, whatever the address says.
    <form role="search" autoComplete="off" className={styles.form} onSubmit={apply}>
      <div className={styles.search}>
        <label htmlFor="filter-q">Search</label>
        <input
          ref={search}
          id="filter-q"
          name="q"
          type="search"
          dir="auto"
          enterKeyHint="search"
          maxLength={longestSearch}
          placeholder="Recipe or ingredient"
          defaultValue={filters.q}
        />
        <button type="submit">Search</button>
      </div>
      <div>
        <label htmlFor="filter-person">Person</label>
        <select
          ref={person}
          id="filter-person"
          name="person"
          defaultValue={filters.person}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          <option value="">Everyone</option>
          {people.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="filter-category">Category</label>
        <select
          ref={category}
          id="filter-category"
          name="category"
          defaultValue={filters.category}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          <option value="">All</option>
          {categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="filter-sort">Sort by</label>
        <select
          ref={sort}
          id="filter-sort"
          name="sort"
          defaultValue={filters.sort}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          <option value="">Category</option>
          <option value="rating">Highest rated</option>
        </select>
      </div>
      {hasFavorites && (
        <label className={styles.favorites}>
          <input
            ref={favorites}
            name="favorites"
            type="checkbox"
            value="yes"
            defaultChecked={filters.favorites === "yes"}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          />
          Only my favorites
        </label>
      )}
    </form>
  );
}
