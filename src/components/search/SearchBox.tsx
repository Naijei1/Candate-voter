"use client"
import {Button,Input} from "@/components/ui"
import {withBasePath} from "@/lib/client-core"
import {useSearchBox,type Props} from "./useSearchBox"
import {SearchResults} from "./SearchResults"

export function SearchBox(props:Props){
  const {id,mode,autoFocus}=props
  const box=useSearchBox(props)
  return <div className={"sb sb-"+mode} onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget)) box.close()
  }}>
    <form className="search-form" role="search" action={withBasePath("/search")} method="get"
      onSubmit={event=>{event.preventDefault();box.select()}} onPointerEnter={box.onPointerEnter}>
      <Input leadingIcon="search" label="Search" hideLabel id={id} name="q" value={box.query}
        autoComplete="off" autoFocus={autoFocus} data-autofocus={autoFocus} maxLength={120}
        placeholder="Name, district or state" onFocus={box.onFocus} onKeyDown={box.onKeyDown}
        onChange={e=>box.change(e.target.value)} role="combobox" aria-autocomplete="list"
        aria-expanded={box.expanded} aria-controls={id+"-lb"}
        aria-activedescendant={box.expanded && box.active>=0?id+"-opt-"+box.active:undefined}/>
      {mode==="page" && <Button type="submit" variant="secondary" size="md">Search</Button>}
    </form>
    <p role="status" className={box.expanded?"sr":undefined}>{box.open && (box.status==="loading" ? "Loading…" :
      box.status==="error" ? "Search is unavailable. Press Enter to search." : box.expanded ? (box.options.length-1)+" results" : "")}</p>
    <SearchResults id={id} box={box}/>
  </div>
}
