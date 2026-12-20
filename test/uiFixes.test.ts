import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync,readdirSync} from "node:fs"
import React from "react"
import {renderToStaticMarkup} from "react-dom/server"
import {Input} from "../src/components/ui"
Object.assign(globalThis,{React})
const read=(file:string)=>readFileSync("src/"+file,"utf8")
test("layout regressions",()=>{
  const css=read("app/globals.css")
  const people=read("app/officeholders/Officeholders.tsx")
  assert.match(people,/oh-card flex/)
  assert.doesNotMatch(people,/md:grid-cols-2/)
  assert.doesNotMatch(read("components/tv/home/HomeMoney.tsx"),/font-semibold p-3/)
  assert.doesNotMatch(read("app/search/Search.tsx"),/md:grid-cols-2/)
  assert.match(read("components/GeoExplorer.tsx"),/items-start/)
  for(const rule of [/\.belt\{mask-image/,/\.compare-fields\{display:grid;grid-template-columns:1fr auto 1fr/,/\.compare-fields\{grid-template-columns:1fr\}/,/\.soon\{white-space:nowrap/,/--cta:#3C5AA6/]) assert.match(css,rule)
  assert.match(renderToStaticMarkup(React.createElement(Input,{id:"zip",label:"ZIP",leadingIcon:"pin"})),/class="ic[^]*<input/)
})
test("source contains no comments",()=>{
  for(const file of readdirSync("src",{recursive:true,encoding:"utf8"})){
    if(/\.(tsx?|css)$/.test(file)) assert.doesNotMatch(read(file),/(^|\s)\/\/(?!\S*:)|\/\*/m,file)
  }
})
