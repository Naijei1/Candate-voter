import { deepEqual, equal } from "node:assert/strict";
import test from "node:test";
import React from "react";
import { NavigationLink, shouldPrefetch, __resetPrefetchCache } from "@/components/ui";

Object.assign(globalThis, { React });

test("intent prefetch excludes external, fragment, API and data saver requests", context => {
  for (const href of ["", "#", "#news", "mailto:a@example.org", "tel:123", "http://example.org", "https://example.org", "//example.org", "/api/v1/lookup/zip"]) {
    equal(shouldPrefetch(href), false, href);
  }
  for (const href of ["/", "/states/ky", "/news?page=2"]) equal(shouldPrefetch(href), true);
  Object.assign(navigator, { connection: { saveData: true } });
  context.after(() => Reflect.deleteProperty(navigator, "connection"));
  equal(shouldPrefetch("/news"), false);
});

test("link intent warms each route once until the cache resets", context => {
  const paths: string[] = [];
  context.mock.method(React, "useContext", () => ({ prefetch: (path: string) => paths.push(path) }));
  Object.assign(globalThis, { window: {} });
  context.after(() => {
    Reflect.deleteProperty(globalThis, "window");
    __resetPrefetchCache();
  });
  function link(href: string) {
    const intent = NavigationLink({ href });
    return intent.type(intent.props).props;
  }
  const news = link("/news");
  equal(news.prefetch, false);
  deepEqual(paths, []);
  news.onMouseEnter();
  link("/news").onFocus();
  link("/states").onTouchStart();
  link("/api/chat").onFocus();
  deepEqual(paths, ["/news", "/states"]);
  __resetPrefetchCache();
  news.onFocus();
  deepEqual(paths, ["/news", "/states", "/news"]);
});
