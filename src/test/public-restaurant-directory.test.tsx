import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/contexts/locale-context";
import { PublicRestaurantDirectory } from "@/components/marketplace/public-restaurant-directory";
import type { PublicRestaurantRecord } from "@/lib/supabase-public";

const mocks = vi.hoisted(() => ({
  fetchPublishedRestaurants: vi.fn(),
  isPublicCatalogConfigured: vi.fn(),
}));

vi.mock("@/lib/supabase-public", () => ({
  fetchPublishedRestaurants: mocks.fetchPublishedRestaurants,
  isPublicCatalogConfigured: mocks.isPublicCatalogConfigured,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    className,
  }: {
    to: string;
    params?: { slug?: string };
    children: ReactNode;
    className?: string;
  }) => (
    <a href={params?.slug ? to.replace("$slug", params.slug) : to} className={className}>
      {children}
    </a>
  ),
}));

function restaurant(
  id: string,
  slug: string,
  nameAr: string,
  nameEn: string,
): PublicRestaurantRecord {
  return {
    id,
    slug,
    name_ar: nameAr,
    name_en: nameEn,
    description_ar: "",
    description_en: "",
    currency_code: "ILS",
    cover_image_path: null,
    is_published: true,
  };
}

const firstPage = Array.from({ length: 50 }, (_, index) =>
  restaurant(
    "10000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
    "falafel-house-" + String(index + 1),
    index === 0 ? "أَطْبَاق مشوية" : "مطعم الفلافل " + String(index + 1),
    "Falafel House " + String(index + 1),
  ),
);

const secondPage = [
  restaurant("10000000-0000-4000-8000-000000000051", "pizza-house", "بيتزا هاوس", "Pizza House"),
];

function renderDirectory(initialQuery = "") {
  return render(
    <LocaleProvider>
      <PublicRestaurantDirectory initialQuery={initialQuery} />
    </LocaleProvider>,
  );
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function requestSignal(callIndex: number): AbortSignal {
  const options = mocks.fetchPublishedRestaurants.mock.calls[callIndex]?.[0] as
    { signal?: AbortSignal } | undefined;
  if (!options?.signal)
    throw new Error(`Request ${callIndex + 1} did not receive an abort signal.`);
  return options.signal;
}

beforeEach(() => {
  mocks.isPublicCatalogConfigured.mockReturnValue(true);
  mocks.fetchPublishedRestaurants.mockReset();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("PublicRestaurantDirectory pagination", () => {
  it("normalizes Arabic hamza and diacritics in live directory search", async () => {
    mocks.fetchPublishedRestaurants.mockResolvedValueOnce(firstPage);

    renderDirectory("إطباق مشوية");

    await waitFor(() => {
      expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    });

    expect(screen.queryByText("لا توجد نتائج تطابق البحث.")).not.toBeInTheDocument();
  });

  it("allows search to load later pages even when the current page has no match", async () => {
    mocks.fetchPublishedRestaurants
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage);

    renderDirectory("pizza");

    await waitFor(() => {
      expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledTimes(1);
    });

    expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledWith(
      expect.objectContaining({ serviceArea: "gaza" }),
    );
    expect(screen.getByText("لا توجد نتائج تطابق البحث.")).toBeInTheDocument();

    const loadMore = screen.getByRole("button", { name: "عرض المزيد" });
    expect(loadMore).toBeInTheDocument();

    fireEvent.click(loadMore);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /بيتزا هاوس/ })).toBeInTheDocument();
    });

    expect(mocks.fetchPublishedRestaurants).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ page: 0, pageSize: 50 }),
    );
    expect(mocks.fetchPublishedRestaurants).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 1, pageSize: 50 }),
    );
    expect(screen.queryByRole("button", { name: "عرض المزيد" })).not.toBeInTheDocument();
  });

  it("keeps the search result set scoped to pages loaded by the user", async () => {
    mocks.fetchPublishedRestaurants
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce([
        ...secondPage,
        restaurant(
          "10000000-0000-4000-8000-000000000052",
          "pizza-corner",
          "ركن البيتزا",
          "Pizza Corner",
        ),
      ]);

    renderDirectory();

    await waitFor(() => {
      expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "pizza" },
    });

    expect(screen.getByText("لا توجد نتائج تطابق البحث.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "عرض المزيد" }));

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /بيتزا هاوس/ })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /ركن البيتزا/ })).toBeInTheDocument();
    });

    expect(
      document.querySelector('a[href="/restaurants/falafel-house-1"]'),
    ).not.toBeInTheDocument();
  });

  it("updates the search text when the route query changes while mounted", async () => {
    mocks.fetchPublishedRestaurants.mockResolvedValueOnce(firstPage);
    const view = renderDirectory("falafel");

    await waitFor(() => {
      expect(screen.getByRole("searchbox")).toHaveValue("falafel");
    });

    view.rerender(
      <LocaleProvider>
        <PublicRestaurantDirectory initialQuery="pizza" />
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("searchbox")).toHaveValue("pizza");
    });
  });

  it("aborts an in-flight load-more request when the directory unmounts", async () => {
    mocks.fetchPublishedRestaurants.mockResolvedValueOnce(firstPage);
    mocks.fetchPublishedRestaurants.mockImplementationOnce(
      (options: { signal?: AbortSignal }) =>
        new Promise<PublicRestaurantRecord[]>((resolve) => {
          options.signal?.addEventListener("abort", () => resolve([]), { once: true });
        }),
    );

    const view = renderDirectory();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "عرض المزيد" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "عرض المزيد" }));
    await waitFor(() => {
      expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledTimes(2);
    });

    const pageSignal = mocks.fetchPublishedRestaurants.mock.calls[1]?.[0]?.signal;
    expect(pageSignal).toBeInstanceOf(AbortSignal);
    view.unmount();
    expect(pageSignal?.aborted).toBe(true);
  });

  it("blocks overlapping load-more calls before the disabled state renders", async () => {
    const nextPage = deferred<PublicRestaurantRecord[]>();
    mocks.fetchPublishedRestaurants
      .mockResolvedValueOnce(firstPage)
      .mockReturnValueOnce(nextPage.promise);

    renderDirectory();

    await waitFor(() => {
      expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    });

    const loadMore = screen.getByRole("button", { name: "عرض المزيد" });
    act(() => {
      loadMore.click();
      loadMore.click();
    });

    expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledTimes(2);
    expect(mocks.fetchPublishedRestaurants).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 1, pageSize: 50, signal: expect.any(AbortSignal) }),
    );
    expect(loadMore).toBeDisabled();

    await act(async () => {
      nextPage.resolve(secondPage);
      await nextPage.promise;
    });

    expect(screen.getByRole("link", { name: /بيتزا هاوس/ })).toBeInTheDocument();
    expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledTimes(2);
  });

  it("aborts a pending page on retry and ignores its stale resolution", async () => {
    const stalePage = deferred<PublicRestaurantRecord[]>();
    mocks.fetchPublishedRestaurants
      .mockResolvedValueOnce(firstPage)
      .mockRejectedValueOnce(new Error("temporary page failure"))
      .mockReturnValueOnce(stalePage.promise)
      .mockResolvedValueOnce(firstPage);

    renderDirectory();

    await waitFor(() => {
      expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "عرض المزيد" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("تعذر تحميل الكتالوج");
    });

    const loadMore = screen.getByRole("button", { name: "عرض المزيد" });
    const retry = screen.getByRole("button", { name: "إعادة المحاولة" });
    act(() => {
      loadMore.click();
      retry.click();
    });

    await waitFor(() => {
      expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledTimes(4);
    });
    expect(requestSignal(2).aborted).toBe(true);
    expect(mocks.fetchPublishedRestaurants).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({ page: 0, pageSize: 50, signal: expect.any(AbortSignal) }),
    );

    await act(async () => {
      stalePage.resolve(secondPage);
      await stalePage.promise;
    });

    expect(screen.queryByRole("link", { name: /بيتزا هاوس/ })).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "عرض المزيد" })).toBeEnabled();
  });

  it("suppresses an expected abort rejection after retry restarts the directory", async () => {
    const abortedPage = deferred<PublicRestaurantRecord[]>();
    mocks.fetchPublishedRestaurants
      .mockResolvedValueOnce(firstPage)
      .mockRejectedValueOnce(new Error("temporary page failure"))
      .mockReturnValueOnce(abortedPage.promise)
      .mockResolvedValueOnce(firstPage);

    renderDirectory();

    await waitFor(() => {
      expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "عرض المزيد" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("تعذر تحميل الكتالوج");
    });

    const loadMore = screen.getByRole("button", { name: "عرض المزيد" });
    const retry = screen.getByRole("button", { name: "إعادة المحاولة" });
    act(() => {
      loadMore.click();
      retry.click();
    });

    await waitFor(() => {
      expect(mocks.fetchPublishedRestaurants).toHaveBeenCalledTimes(4);
    });
    expect(requestSignal(2).aborted).toBe(true);

    await act(async () => {
      abortedPage.reject(new DOMException("Request aborted", "AbortError"));
      await abortedPage.promise.catch(() => {});
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/restaurants/falafel-house-1"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "عرض المزيد" })).toBeEnabled();
  });
});
