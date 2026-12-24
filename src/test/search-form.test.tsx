import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/contexts/locale-context";
import { SearchForm } from "@/components/marketplace/search-form";

describe("SearchForm", () => {
  it("submits the trimmed search query through the visible button", () => {
    const onSearch = vi.fn();

    render(
      <LocaleProvider>
        <SearchForm onSearch={onSearch} />
      </LocaleProvider>,
    );

    const form = screen.getByRole("search");
    fireEvent.change(within(form).getByRole("searchbox"), {
      target: { value: "  بيتزا غزة  " },
    });
    fireEvent.click(within(form).getByRole("button"));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("بيتزا غزة");
  });

  it("submits an empty query when the search field is cleared", () => {
    const onSearch = vi.fn();

    render(
      <LocaleProvider>
        <SearchForm initialQuery="بيتزا" onSearch={onSearch} />
      </LocaleProvider>,
    );

    const form = screen.getByRole("search");
    fireEvent.change(within(form).getByRole("searchbox"), {
      target: { value: "   " },
    });
    fireEvent.submit(form);

    expect(onSearch).toHaveBeenCalledWith("");
  });
});
