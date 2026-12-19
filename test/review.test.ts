import { equal, ok } from "node:assert/strict";
import test from "node:test";
import React, { createElement, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { postAuthSignIn, postFollows, putAdminCopy, postCorrection } from "../src/lib/api/handlers";
import { Select } from "../src/components/ui/Select";
import { CorrectionForm } from "../src/components/ui/CorrectionForm";

const request = (headers = {}) => new Request("https://vote.example/", { method: "POST", headers, body: JSON.stringify({ note: "Check date" }) });
test("writes require same origin and JSON before authentication", async () => {
  for (const write of [postAuthSignIn, postFollows, putAdminCopy]) {
    for (const origin of ["https://evil.example", ""]) {
      const response = await write(request({ "content-type": "application/json", ...origin && { origin } }));
      equal(response.status, 403);
      equal(response.headers.get("set-cookie"), null);
    }
    equal((await write(request({ origin: "https://vote.example" }))).status, 415);
  }
});
test("corrections use a named daily bucket and fail closed on limiter errors", async () => {
  const perIp = { take: () => ({ ok: true as const }) };
  const daily = { take(key: string) { equal(key, "corrections-daily"); return perIp.take(); } };
  const broken = { take() { throw Error(); } };
  const save = async () => undefined;
  equal((await (await postCorrection(request(), { perIp, daily, save })).json()).stored, true);
  for (const limits of [{ perIp: broken, daily }, { perIp, daily: broken }]) {
    const response = await postCorrection(request(), { ...limits, save });
    equal(response.status, 503);
    ok((await response.json()).error);
  }
});
test("ArrowDown leaves a disabled list closed", () => {
  function Probe() {
    const pressed = useRef(false);
    const select = Select({ label: "Race", options: [{ value: "a", label: "A", disabled: true }] });
    const button = select.props.children[1].props.children[0];
    if (!pressed.current) {
      pressed.current = true;
      button.props.onKeyDown({ key: "ArrowDown", preventDefault() {} });
    }
    equal(button.props["aria-expanded"], false);
    equal(button.props["aria-activedescendant"], undefined);
    return select;
  }
  renderToStaticMarkup(createElement(Probe));
});
test("long correction source leaves room for input and forwards race ID", async t => {
  const raceId = "2026-senate-KY";
  let submit!: React.FormEventHandler<HTMLFormElement>;
  function Probe() {
    const form = CorrectionForm({ source: "x".repeat(2100), raceId });
    submit = form.props.onSubmit;
    return form;
  }
  const html = renderToStaticMarkup(createElement(Probe));
  ok(/maxlength="1"/i.test(html));
  const data = new FormData();
  data.set("note", "X");
  t.mock.method(globalThis, "FormData", function () { return data; });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ stored: true }));
  await submit({ preventDefault() {}, currentTarget: { reset() {} } } as React.FormEvent<HTMLFormElement>);
  const body = JSON.parse(String(fetch.mock.calls[0].arguments[1]?.body));
  equal(body.raceId, raceId);
  equal(body.note, "X");
});
